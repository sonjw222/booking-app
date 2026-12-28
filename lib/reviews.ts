/*
  센터 후기 + 포인트
  - 수강권 구매자만 후기 작성 → 센터 포인트 적립
  - 적립된 포인트는 그 센터 결제 시 사용
*/

import { supabase } from "./supabaseClient";
import { one, rowsOf } from "./embed";
import { sanitizeRichTextAsync, sanitizeRichTextForDisplay, preloadRichTextSanitizer } from "./security";
import { getMyAccountId } from "./authAccount";

export type Review = {
  id: string;
  profileId: string;
  writerName: string;
  rating: number;
  content: string;
  photos: string[] | null;
  reply: string | null;
  createdAt: string;
};

const KST_MD = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul", year: "2-digit", month: "2-digit", day: "2-digit",
});

async function myProfileId(): Promise<string> {
  const accountId = await getMyAccountId();
  if (!accountId) throw new Error("로그인이 필요해요");
  const { data: profs } = await supabase
    .from("profiles").select("id, is_primary, created_at")
    .eq("account_id", accountId)
    .is("deleted_at", null)
    .order("is_primary", { ascending: false })
    .order("created_at", { ascending: true })
    .limit(1);
  const prof = profs?.[0];
  if (!prof) throw new Error("프로필을 찾을 수 없어요");
  return prof.id;
}

// 센터 후기 목록
export async function fetchReviews(centerId: string): Promise<Review[]> {
  preloadRichTextSanitizer(); // [G-3] 네트워크 요청과 병렬로 dompurify 청크 선로드
  const { data, error } = await supabase
    .from("center_reviews")
    .select("id, profile_id, rating, content, photos, reply, created_at, profiles(name, nickname)")
    .eq("center_id", centerId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error("후기를 불러오지 못했어요: " + error.message);
  return Promise.all((data ?? []).map(async (r) => {
    const profile = one<{ name: string; nickname: string | null }>(r.profiles);
    const nm = profile?.nickname || profile?.name || "회원";
    // 이름 가운데 마스킹 (홍길동 → 홍*동)
    const masked = nm.length <= 1 ? nm
      : nm.length === 2 ? nm[0] + "*"
      : nm[0] + "*".repeat(nm.length - 2) + nm[nm.length - 1];
    return {
      id: r.id, profileId: r.profile_id,
      writerName: masked,
      rating: r.rating,
      // content는 UI-002 이전까지 dangerouslySetInnerHTML 대상이 아니었고(plain text
      // 렌더) 저장 시 sanitize도 없었다. 렌더 방식을 HTML로 바꾸면서 과거에 저장된,
      // 한 번도 정화된 적 없는 데이터를 안전하게 표시하기 위해 읽기 시점에도
      // sanitizeRichText()를 적용한다(reply/공지/센터소개는 원래부터 HTML 렌더
      // 대상이었어서 이 예외가 필요 없음 — content만의 특수 사정).
      content: await sanitizeRichTextForDisplay(r.content),
      photos: r.photos ?? null,
      reply: r.reply ?? null,
      createdAt: KST_MD.format(new Date(r.created_at)),
    };
  }));
}

// 내가 이 센터에 후기를 썼는지
export async function myReviewFor(centerId: string): Promise<Review | null> {
  preloadRichTextSanitizer();
  try {
    const profileId = await myProfileId();
    const { data } = await supabase
      .from("center_reviews")
      .select("id, profile_id, rating, content, photos, reply, created_at")
      .eq("center_id", centerId).eq("profile_id", profileId)
      .maybeSingle();
    if (!data) return null;
    return {
      id: data.id, profileId: data.profile_id, writerName: "나",
      rating: data.rating,
      content: await sanitizeRichTextForDisplay(data.content), // 위 fetchReviews와 동일한 이유
      photos: data.photos ?? null,
      reply: data.reply ?? null,
      createdAt: KST_MD.format(new Date(data.created_at)),
    };
  } catch { return null; }
}

// 후기 작성 (포인트 자동 적립 — 통합 원장). 수정은 updateMyReview 를 쓴다(같은 행 수정, 보상 없음).
export async function writeReview(centerId: string, rating: number, content: string, photos?: string[]): Promise<number> {
  const profileId = await myProfileId();
  const cleanContent = await sanitizeRichTextAsync(content);
  const { data, error } = await supabase.rpc("write_review", {
    p_center_id: centerId, p_profile_id: profileId,
    p_rating: rating, p_content: cleanContent,
    p_photos: photos && photos.length > 0 ? photos : null,
  });
  if (error) throw new Error(error.message.replace(/^.*?:\s*/, ""));
  return data?.point ?? 0;
}

// 후기 수정(F13): 같은 행을 수정한다 — 후기 ID·관리자 답변·작성일·보상 이력을 보존하고 보상을 다시 지급하지 않는다.
// 예전에는 기존 후기를 삭제하고 write_review 를 다시 호출해 답변이 사라지고 보상이 중복됐다.
export async function updateMyReview(reviewId: string, rating: number, content: string, photos?: string[]): Promise<void> {
  const cleanContent = await sanitizeRichTextAsync(content);
  const { error } = await supabase.rpc("update_my_review", {
    p_review_id: reviewId, p_rating: rating, p_content: cleanContent,
    p_photos: photos && photos.length > 0 ? photos : null,
  });
  if (error) throw new Error(error.message.replace(/^.*?:\s*/, ""));
}

export async function deleteReview(reviewId: string): Promise<void> {
  const { error } = await supabase.from("center_reviews").delete().eq("id", reviewId);
  if (error) throw new Error("후기 삭제에 실패했어요: " + error.message);
}

// 이 센터에서 내 포인트 잔액 (point_transactions 합계 — P1-1, lib/sales.ts와 같은 원장)
export async function fetchMyPoints(centerId: string): Promise<number> {
  try {
    const profileId = await myProfileId();
    const { data } = await supabase.rpc("my_point_balance", { p_center_id: centerId, p_profile_id: profileId });
    return typeof data === "number" ? data : Number(data ?? 0);
  } catch { return 0; }
}

// 포인트 사용 (결제 시)
// orderId: 이 포인트 사용이 어느 주문에 쓰이는지(SEC-118 — 서버가 주문 확정 시 실제로
//   이 주문번호로 차감된 point_transactions 행이 있는지 확인해 points_used 조작을 막는다).
//   결제와 무관한 용도로 쓸 경우에는 생략 가능.
export async function usePoints(centerId: string, amount: number, orderId?: string): Promise<void> {
  if (amount <= 0) return;
  const profileId = await myProfileId();
  const { error } = await supabase.rpc("use_points", {
    p_center_id: centerId, p_profile_id: profileId, p_amount: amount, p_order_id: orderId ?? null,
  });
  if (error) throw new Error(error.message.replace(/^.*?:\s*/, ""));
}

// 내 전체 포인트 (센터별)
export type PointBalance = { centerId: string; centerName: string; balance: number };

export async function fetchAllMyPoints(): Promise<PointBalance[]> {
  try {
    const profileId = await myProfileId();
    const { data, error } = await supabase.rpc("my_point_balances", { p_profile_id: profileId });
    if (error) return [];
    return rowsOf<{ center_id: string; center_name: string | null; balance: number }>(data)
      .filter((p) => p.balance > 0)
      .map((p) => ({
        centerId: p.center_id,
        centerName: p.center_name ?? "센터",
        balance: p.balance,
      }));
  } catch { return []; }
}

// 후기 사진 업로드 (avatars 버킷 재사용)
export async function uploadReviewPhoto(file: File): Promise<string> {
  const ext = file.name.split(".").pop() ?? "jpg";
  const path = `reviews/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("avatars").upload(path, file, { upsert: true });
  if (error) throw new Error("사진 업로드에 실패했어요: " + error.message);
  return path;
}

export function reviewPhotoUrl(path: string | null): string | null {
  if (!path) return null;
  const { data } = supabase.storage.from("avatars").getPublicUrl(path);
  return data.publicUrl;
}

/* ============================================================
   관리자 - 후기 관리
   ============================================================ */

export type ManagerReview = Review & {
  reply: string | null;
  repliedAt: string | null;
};

export type ReviewStats = { total: number; avgRating: number; noReply: number };

export async function fetchCenterReviewsForManager(centerId: string): Promise<ManagerReview[]> {
  preloadRichTextSanitizer();
  // egress 감사(2026-09-15) — 상한이 없어 센터가 오래 운영될수록(사진 포함 후기 전체
  // 이력) 계속 커지는 전체 조회였다. 최신순 정렬은 이미 있으니 안전판만 추가한다 —
  // 지금까지 이 상한에 걸릴 만큼 후기가 쌓인 센터는 없어 동작은 그대로다.
  const { data, error } = await supabase
    .from("center_reviews")
    .select("id, profile_id, rating, content, photos, reply, replied_at, created_at, profiles(name, nickname)")
    .eq("center_id", centerId)
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) throw new Error("후기를 불러오지 못했어요: " + error.message);
  return Promise.all((data ?? []).map(async (r) => ({
    id: r.id, profileId: r.profile_id,
    writerName: one<{ name: string; nickname: string | null }>(r.profiles)?.nickname || one<{ name: string; nickname: string | null }>(r.profiles)?.name || "회원",  // 관리자는 실명 확인
    rating: r.rating,
    content: await sanitizeRichTextForDisplay(r.content), // fetchReviews와 동일한 이유(위 주석 참고)
    photos: r.photos ?? null,
    createdAt: KST_MD.format(new Date(r.created_at)),
    reply: r.reply ?? null,
    repliedAt: r.replied_at ? KST_MD.format(new Date(r.replied_at)) : null,
  })));
}

export async function fetchReviewStats(centerId: string): Promise<ReviewStats> {
  const { data, error } = await supabase.rpc("center_review_stats", { p_center_id: centerId });
  if (error) return { total: 0, avgRating: 0, noReply: 0 };
  const r = (data ?? [])[0] as { total?: number | string; avg_rating?: number | string; no_reply?: number | string } | undefined;
  return {
    total: Number(r?.total ?? 0),
    avgRating: Number(r?.avg_rating ?? 0),
    noReply: Number(r?.no_reply ?? 0),
  };
}

export async function replyToReview(reviewId: string, reply: string): Promise<void> {
  const { error } = await supabase.rpc("reply_review", {
    p_review_id: reviewId,
    p_reply: await sanitizeRichTextAsync(reply),
  });
  if (error) throw new Error(error.message.replace(/^.*?:\s*/, ""));
}

// 매니저가 악성 후기 삭제
export async function deleteReviewAsManager(reviewId: string): Promise<void> {
  const { error } = await supabase.from("center_reviews").delete().eq("id", reviewId);
  if (error) throw new Error("후기 삭제에 실패했어요: " + error.message);
}

/* ============================================================
   후기 신고 (UGC Moderation, Release Blocker Cleanup Batch A)
   ============================================================ */

export type ReviewReportReason = "inappropriate" | "abuse" | "spam" | "misleading" | "privacy" | "other";

export const REVIEW_REPORT_REASON_LABELS: Record<ReviewReportReason, string> = {
  inappropriate: "부적절한 내용",
  abuse: "욕설/비방",
  spam: "광고/스팸",
  misleading: "허위 또는 오해를 유발하는 내용",
  privacy: "개인정보 노출",
  other: "기타",
};

// 회원이 후기를 신고한다. 같은 (review_id, reporter_account_id) 조합은 DB unique
// 제약(add_review_reports.sql)이 막으므로, 그 에러(23505)만 사람이 읽을 수 있는
// 문구로 바꿔준다 — 신고 여부를 미리 조회할 SELECT 권한을 회원에게 안 줬으므로
// (add_review_reports.sql 설계 참고) 이 방식이 유일한 중복 방지 확인 경로다.
export async function reportReview(reviewId: string, reason: ReviewReportReason, detail?: string): Promise<void> {
  const accountId = await getMyAccountId();
  if (!accountId) throw new Error("로그인이 필요해요");
  const { error } = await supabase.from("review_reports").insert({
    review_id: reviewId,
    reporter_account_id: accountId,
    reason,
    detail: detail?.trim() || null,
  });
  if (error) {
    if (error.code === "23505") throw new Error("이미 신고한 후기예요");
    throw new Error("신고 접수에 실패했어요: " + error.message);
  }
}

/* ============================================================
   운영자 - 후기 신고 관리
   ============================================================ */

export type ReviewReportStatus = "pending" | "reviewed" | "dismissed";

export type ReviewReportForAdmin = {
  id: string;
  reviewId: string;
  reason: ReviewReportReason;
  detail: string | null;
  status: ReviewReportStatus;
  createdAt: string;
  reviewContent: string;
  reviewRating: number;
  reviewWriterName: string;
  reporterName: string;
};

// 신고 목록 조회 행 — `accounts:reporter_account_id(...)` 별칭 힌트 때문에 select 결과 타입이 추론되지 않아 직접 선언.
interface ReviewReportRow {
  id: string;
  review_id: string;
  reason: ReviewReportReason;
  detail: string | null;
  status: ReviewReportStatus;
  created_at: string;
  center_reviews: { content: string; rating: number; profiles: { name: string; nickname: string | null } | null } | null;
  accounts: { name: string } | null;
}

export async function fetchReviewReportsForAdmin(status?: ReviewReportStatus): Promise<ReviewReportForAdmin[]> {
  preloadRichTextSanitizer();
  let q = supabase
    .from("review_reports")
    .select(
      "id, review_id, reason, detail, status, created_at, " +
      "center_reviews(content, rating, profiles(name, nickname)), " +
      "accounts:reporter_account_id(name)"
    )
    .order("created_at", { ascending: false });
  if (status) q = q.eq("status", status);
  const { data, error } = await q;
  if (error) throw new Error("신고 목록을 불러오지 못했어요: " + error.message);
  return Promise.all(rowsOf<ReviewReportRow>(data).map(async (r) => ({
    id: r.id,
    reviewId: r.review_id,
    reason: r.reason,
    detail: r.detail,
    status: r.status,
    createdAt: KST_MD.format(new Date(r.created_at)),
    reviewContent: await sanitizeRichTextForDisplay(r.center_reviews?.content ?? ""),
    reviewRating: r.center_reviews?.rating ?? 0,
    reviewWriterName: r.center_reviews?.profiles?.nickname || r.center_reviews?.profiles?.name || "회원",
    reporterName: r.accounts?.name ?? "알 수 없음",
  })));
}

// 신고를 "확인 완료" 또는 "기각"으로 처리(RLS: is_platform_admin()만 통과).
// 후기 자체를 지우려면 기존 deleteReviewAsManager()를 그대로 쓴다(새 삭제 경로
// 안 만듦 — 요청 A-4/A-6).
export async function resolveReviewReport(reportId: string, status: "reviewed" | "dismissed"): Promise<void> {
  const accountId = await getMyAccountId();
  const { error } = await supabase
    .from("review_reports")
    .update({ status, reviewed_at: new Date().toISOString(), reviewed_by: accountId })
    .eq("id", reportId);
  if (error) throw new Error("신고 처리에 실패했어요: " + error.message);
}
