"use client";

/*
  내 정보 관리 — 기존 "계정 설정"(app/settings/account, 삭제됨)을 흡수해 하나로 통합.
  - 회원정보 조회(이름/이메일/휴대폰번호, 읽기 전용 — 수정 기능은 범위 밖. 특히 휴대폰번호
    변경은 별도로 진행 중인 휴대폰 인증 절차와 엮이는 게 자연스러워 그 작업에서 다룸)
  - 비밀번호 변경(이메일 provider 전용, 소셜 로그인 계정은 안내만)
  - 회원 탈퇴
*/

import { errMsg } from "../../components/errorMessage";
import Link from "next/link";
import { useEffect, useState, useRef } from "react";
import { supabase } from "../../../lib/supabaseClient";
import { deactivateCurrentAccount, clearLocalSessionAfterDeletion, resolveUnknownDeletion, readPendingWithdrawal, WITHDRAW_ACCOUNT_CHANGED_MESSAGE, classifyReauthFailure, AccountDeletionError, WITHDRAW_LOCAL_CLEAR_FAILED_MESSAGE, WITHDRAW_STATUS_UNCLEAR_MESSAGE, WITHDRAW_STILL_ACTIVE_MESSAGE } from "../../../lib/accountDeletion";
import { LOGIN_STORAGE_ERROR_MESSAGE } from "../../../lib/authStorageError";
import { fetchMyAccountInfo, logout, setMyMarketingConsent } from "../../../lib/mypage";
import { createAccountLinkCode, linkAccountsByCode } from "../../../lib/accountLinking";

const WITHDRAW_CONFIRM_PHRASE = "탈퇴합니다";
const SYNTHETIC_EMAIL_SUFFIX = ".socialauth.invalid";

// 네이버/카카오 로그인은 계정 병합 방지를 위해 실제 이메일 대신 합성 식별자
// (xxx@naver.socialauth.invalid 등, DEC-004)를 Auth 이메일로 쓴다 — 로그인 구조는
// 그대로 두고, 이 화면에 "보여주는 값"만 실제 이메일로 바꿔치기한다(있는 경우에 한해).
// 합성 이메일은 어떤 경우에도 화면에 노출하지 않는다.
function displayEmail(user: { email?: string | null; user_metadata?: Record<string, unknown> } | null | undefined): string | null {
  const rawEmail = user?.email ?? null;
  if (!rawEmail?.endsWith(SYNTHETIC_EMAIL_SUFFIX)) return rawEmail;
  const metaEmail = (user?.user_metadata?.naver_email ?? user?.user_metadata?.kakao_email) as string | undefined;
  return metaEmail ?? null;
}

export default function MyInfoPage() {
  const [email, setEmail] = useState<string | null>(null);
  const [isEmailProvider, setIsEmailProvider] = useState(true);
  const [loadingUser, setLoadingUser] = useState(true);

  const [name, setName] = useState<string | null>(null);
  const [phone, setPhone] = useState<string | null>(null);
  const [infoError, setInfoError] = useState<string | null>(null);

  // 마케팅 정보 수신 동의(선택) — 가입 시 체크한 값이 여기서 조회/철회된다(Privacy #1).
  const [marketingConsent, setMarketingConsentState] = useState(false);
  const [marketingBusy, setMarketingBusy] = useState(false);

  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "error" | "ok"; text: string } | null>(null);

  // 탈퇴 재인증(AUTH-08) — 이메일 계정은 현재 비밀번호로 실제 재인증한다. 소셜 계정(카카오/
  // 네이버/애플/구글)은 이 화면 범위에서 provider 재로그인 왕복까지 구현하지 않고(별도
  // 과제, docs/TODO.md P1-18) 확인 문구 입력으로 낮은 문턱만 둔다 — 실수/충동 클릭 방지가
  // 목적이며, 이미 이 앱의 비밀번호 변경(위 changePassword)도 재인증 없이 동작하므로 이
  // 정도로도 기존 대비 더 신중한 확인 절차다.
  const [withdrawPassword, setWithdrawPassword] = useState("");
  const [withdrawConfirmText, setWithdrawConfirmText] = useState("");
  const [withdrawing, setWithdrawing] = useState(false);
  const withdrawInflightRef = useRef(false);   // 동기 중복 요청 방지(state 는 렌더 후 반영)
  // idle: 일반 / local_pending: 서버 탈퇴 완료·이 기기 정리만 남음(탈퇴 API 재호출 금지) / unknown_lock: 탈퇴 여부 불명(상태 확인 전 탈퇴 재요청 금지)
  const [withdrawPhase, setWithdrawPhase] = useState<"idle" | "local_pending" | "unknown_lock" | "done">("idle");
  const withdrawUidRef = useRef<string | null>(null);   // 탈퇴를 요청했던 계정 — 정리·상태 확인은 이 계정에 대해서만
  const [withdrawMessage, setWithdrawMessage] = useState<{ type: "error" | "ok"; text: string } | null>(null);
  // 새로고침·재시작 후에도 결과 불명 표식이 현재 로그인 계정과 같으면 상태 확인 전까지 탈퇴 재요청을 잠근다(서버 결과를 대신 판단하지 않음)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const pending = readPendingWithdrawal();
      if (!pending) return;
      const { data } = await supabase.auth.getSession();
      if (cancelled || data.session?.user?.id !== pending) return;
      withdrawUidRef.current = pending;
      setWithdrawPhase("unknown_lock");
      setWithdrawMessage({ type: "error", text: WITHDRAW_STATUS_UNCLEAR_MESSAGE });
    })();
    return () => { cancelled = true; };
  }, []);

  // 계정 연동(Account Linking) — 코드를 만든 계정이 남고, 입력한 계정이 합쳐진다.
  const [linkCode, setLinkCode] = useState<string | null>(null);
  const [creatingCode, setCreatingCode] = useState(false);
  const [linkCodeMessage, setLinkCodeMessage] = useState<{ type: "error" | "ok"; text: string } | null>(null);
  const [linkInput, setLinkInput] = useState("");
  const [linking, setLinking] = useState(false);
  const [linkMessage, setLinkMessage] = useState<{ type: "error" | "ok"; text: string } | null>(null);
  const [linked, setLinked] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setEmail(displayEmail(data.user));
      setIsEmailProvider((data.user?.app_metadata?.provider ?? "email") === "email");
      setLoadingUser(false);
    });
    fetchMyAccountInfo()
      .then((info) => { setName(info.name); setPhone(info.phone); setMarketingConsentState(info.marketingConsent); })
      .catch((e: unknown) => setInfoError(errMsg(e) || "회원정보를 불러오지 못했어요"));
  }, []);

  async function toggleMarketingConsent() {
    if (marketingBusy) return;
    const next = !marketingConsent;
    setMarketingBusy(true);
    try {
      await setMyMarketingConsent(next);
      setMarketingConsentState(next);
    } catch (e) {
      setInfoError(errMsg(e) || "마케팅 동의 설정을 저장하지 못했어요");
    } finally {
      setMarketingBusy(false);
    }
  }

  async function changePassword() {
    if (saving) return;
    if (password.length < 6) {
      setMessage({ type: "error", text: "새 비밀번호는 6자 이상이어야 해요" });
      return;
    }
    if (password !== password2) {
      setMessage({ type: "error", text: "새 비밀번호가 서로 달라요" });
      return;
    }
    setSaving(true);
    setMessage(null);
    const { error } = await supabase.auth.updateUser({ password });
    setSaving(false);
    if (error) {
      setMessage({ type: "error", text: error.message });
      return;
    }
    setPassword("");
    setPassword2("");
    setMessage({ type: "ok", text: "비밀번호가 변경됐어요." });
  }

  // 이동이 시작되면 로딩을 유지해 재클릭을 막는다(성공 시 finally 에서 해제하지 않음).
  async function retryLocalClear() {
    if (withdrawInflightRef.current) return;
    withdrawInflightRef.current = true;
    setWithdrawing(true);
    let navigating = false;
    try {
      const uid = withdrawUidRef.current;
      const r = uid ? await clearLocalSessionAfterDeletion(uid) : "failed";
      if (r === "cleared") {
        navigating = true;
        window.location.href = "/login?withdrawn=1";
        return;
      }
      if (r === "changed") { setWithdrawPhase("done"); setWithdrawMessage({ type: "ok", text: "탈퇴는 완료됐어요. 지금은 다른 계정으로 로그인돼 있어 그 계정은 그대로 두었어요." }); return; }
      setWithdrawMessage({ type: "error", text: WITHDRAW_LOCAL_CLEAR_FAILED_MESSAGE });
    } finally {
      withdrawInflightRef.current = false;
      if (!navigating) setWithdrawing(false);
    }
  }

  // 탈퇴 요청은 보내지 않고 서버에 사용자 존재 여부만 확인한다.
  async function checkWithdrawStatus() {
    if (withdrawInflightRef.current) return;
    withdrawInflightRef.current = true;
    setWithdrawing(true);
    let navigating = false;
    try {
      const r = await resolveUnknownDeletion(withdrawUidRef.current);
      if (r === "cleared") {
        navigating = true;
        window.location.href = "/login?withdrawn=1";
        return;
      }
      if (r === "local_failed") {
        setWithdrawPhase("local_pending");
        setWithdrawMessage({ type: "error", text: WITHDRAW_LOCAL_CLEAR_FAILED_MESSAGE });
      } else if (r === "changed") {
        setWithdrawMessage({ type: "error", text: WITHDRAW_ACCOUNT_CHANGED_MESSAGE });
      } else if (r === "still_active") {
        setWithdrawPhase("idle");
        setWithdrawMessage({ type: "error", text: WITHDRAW_STILL_ACTIVE_MESSAGE });
      } else {
        setWithdrawMessage({ type: "error", text: WITHDRAW_STATUS_UNCLEAR_MESSAGE });
      }
    } finally {
      withdrawInflightRef.current = false;
      if (!navigating) setWithdrawing(false);
    }
  }

  async function withdraw() {
    if (withdrawInflightRef.current || withdrawPhase !== "idle") return;   // unknown_lock·local_pending·done 에서는 탈퇴 API 를 호출하지 않는다
    setWithdrawMessage(null);
    if (isEmailProvider) {
      if (!withdrawPassword) {
        setWithdrawMessage({ type: "error", text: "본인 확인을 위해 현재 비밀번호를 입력해주세요" });
        return;
      }
      if (!email) {
        setWithdrawMessage({ type: "error", text: "계정 정보를 불러오지 못했어요. 새로고침 후 다시 시도해주세요" });
        return;
      }
    } else if (withdrawConfirmText !== WITHDRAW_CONFIRM_PHRASE) {
      setWithdrawMessage({ type: "error", text: `확인을 위해 "${WITHDRAW_CONFIRM_PHRASE}"를 정확히 입력해주세요` });
      return;
    }
    withdrawInflightRef.current = true;
    setWithdrawing(true);
    let navigating = false;
    try {
      if (isEmailProvider) {
        let kind: ReturnType<typeof classifyReauthFailure> | "ok" = "ok";
        try {
          const { error: reauthErr } = await supabase.auth.signInWithPassword({ email: email!, password: withdrawPassword });
          if (reauthErr) kind = classifyReauthFailure(null, reauthErr as { status?: number; code?: string; message?: string; name?: string });
        } catch (e) {
          kind = classifyReauthFailure(e);
        }
        if (kind !== "ok") {
          const text = kind === "wrong_password" ? "비밀번호가 올바르지 않아요"
            : kind === "storage" ? LOGIN_STORAGE_ERROR_MESSAGE
            : kind === "network" ? "네트워크 문제로 본인 확인을 하지 못했어요. 연결을 확인한 뒤 다시 시도해주세요"
            : "본인 확인에 실패했어요. 잠시 후 다시 시도해주세요";
          setWithdrawMessage({ type: "error", text });
          return;
        }
      }
      try {
        const outcome = await deactivateCurrentAccount();
        withdrawUidRef.current = outcome.uid;
        if (outcome.otherAccountActive) {   // 탈퇴는 완료됐지만 이 기기에는 이미 다른 계정이 로그인돼 있다 — 그 세션은 건드리지 않고 화면을 잠근다
          setWithdrawPhase("done");
          setWithdrawMessage({ type: "ok", text: "탈퇴는 완료됐어요. 지금은 다른 계정으로 로그인돼 있어 그 계정은 그대로 두었어요." });
          return;
        }
        if (outcome.localCleared) {
          navigating = true;
          window.location.href = "/login?withdrawn=1";
          return;
        }
        // 탈퇴는 완료 — 탈퇴 요청은 다시 보내지 않고 로컬 정리만 재시도하게 한다.
        setWithdrawPhase("local_pending");
        setWithdrawMessage({ type: "error", text: WITHDRAW_LOCAL_CLEAR_FAILED_MESSAGE });
      } catch (e) {
        if (e instanceof AccountDeletionError) {
          if (e.state === "unknown") { withdrawUidRef.current = e.uid; setWithdrawPhase("unknown_lock"); }
          setWithdrawMessage({ type: "error", text: e.message });
        } else {
          setWithdrawMessage({ type: "error", text: "탈퇴 처리에 실패했어요" });
        }
      }
    } finally {
      withdrawInflightRef.current = false;
      if (!navigating) setWithdrawing(false);
    }
  }

  async function handleCreateLinkCode() {
    if (creatingCode) return;
    setCreatingCode(true);
    setLinkCodeMessage(null);
    try {
      const code = await createAccountLinkCode();
      setLinkCode(code);
    } catch (e) {
      setLinkCodeMessage({ type: "error", text: errMsg(e) || "코드 발급에 실패했어요" });
    } finally {
      setCreatingCode(false);
    }
  }

  async function handleLinkAccounts() {
    if (linking) return;
    if (!linkInput.trim()) {
      setLinkMessage({ type: "error", text: "코드를 입력해주세요" });
      return;
    }
    setLinking(true);
    setLinkMessage(null);
    try {
      const result = await linkAccountsByCode(linkInput.trim());
      setLinked(true);
      setLinkMessage({ type: "ok", text: `"${result.mergedAccountName}" 계정으로 합쳐졌어요. 다시 로그인해주세요.` });
    } catch (e) {
      setLinkMessage({ type: "error", text: errMsg(e) || "연동에 실패했어요" });
    } finally {
      setLinking(false);
    }
  }

  return (
    <main className="app-shell account-page-v2 settings-page-v2">
      <div className="back-header">
        <Link className="side" href="/mypage" prefetch={false}>‹</Link>
        <div className="title">내 정보 관리</div>
        <div className="side" />
      </div>

      {!loadingUser && (
        <>
          <div style={{ padding: "10px 20px 24px" }}>
            <div className="menu-section-label" style={{ padding: 0, marginBottom: 10 }}>회원정보</div>
            {infoError ? (
              <div className="auth-msg error">{infoError}</div>
            ) : (
              <div className="admin-card">
                <div className="admin-row"><span className="k">이름</span><span className="v">{name ?? "-"}</span></div>
                <div className="admin-row"><span className="k">이메일</span><span className="v">{email ?? "-"}</span></div>
                <div className="admin-row"><span className="k">휴대폰</span><span className="v">{phone ?? "-"}</span></div>
              </div>
            )}
          </div>

          <div className="menu-section-label">마케팅 정보 수신 동의</div>
          <div style={{ padding: "0 20px 24px" }}>
            <div className="noti-row">
              <div className="noti-info">
                <div className="noti-label">이벤트·혜택 정보 수신</div>
                <div className="noti-desc">쿠폰, 이벤트 등 마케팅 정보를 받아볼게요(선택, 언제든 철회할 수 있어요)</div>
              </div>
              <button
                role="switch" aria-label="이벤트·혜택 정보 수신" aria-checked={marketingConsent}
                className={`switch ${marketingConsent ? "on" : ""}`}
                onClick={toggleMarketingConsent}
                disabled={marketingBusy}
              >
                <span className="knob" />
              </button>
            </div>
          </div>

          <div className="menu-section-label">비밀번호 변경</div>
          {!isEmailProvider ? (
            <div className="perm-guide" style={{ margin: "0 20px 20px" }}>
              소셜 로그인 계정은 여기서 바꿀 비밀번호가 없어요. 로그인에 사용한 서비스(카카오/네이버/애플/구글)
              쪽에서 계정을 관리해주세요.
            </div>
          ) : (
            <div className="login-wrap" style={{ padding: "0 20px 40px", alignItems: "stretch" }}>
              <input aria-label="새 비밀번호 (6자 이상)"
                className="input-field"
                type="password"
                placeholder="새 비밀번호 (6자 이상)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <input aria-label="새 비밀번호 확인"
                className="input-field"
                type="password"
                placeholder="새 비밀번호 확인"
                value={password2}
                onChange={(e) => setPassword2(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && changePassword()}
              />
              {message && <div className={`auth-msg ${message.type}`}>{message.text}</div>}
              <button className="primary-btn" onClick={changePassword} disabled={saving}>
                {saving ? "변경 중..." : "비밀번호 변경"}
              </button>
            </div>
          )}

          <div className="menu-section-label">다른 계정과 연결</div>
          <div className="login-wrap" style={{ padding: "0 20px 40px", alignItems: "stretch" }}>
            <div className="perm-guide" style={{ margin: "0 0 8px" }}>
              <b>남길 계정에서 연동 코드를 만드세요.</b> 다른 계정으로 로그인한 뒤 코드를 입력하면
              두 계정이 합쳐져요. 연결 후에는 어느 로그인 방법으로든 남긴 계정을 이용할 수 있어요.
            </div>

            <button className="ghost-btn" onClick={handleCreateLinkCode} disabled={creatingCode}>
              {creatingCode ? "발급 중..." : "이 계정을 남기고 연동 코드 만들기"}
            </button>
            {linkCode && (
              <div className="perm-guide" style={{ margin: "12px 0 0", textAlign: "center" }}>
                코드 (10분 유효)
                <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: 2, color: "var(--ink)", marginTop: 4 }}>
                  {linkCode}
                </div>
              </div>
            )}
            {linkCodeMessage && <div className={`auth-msg ${linkCodeMessage.type}`}>{linkCodeMessage.text}</div>}
            {linkCode && (
              <div className="perm-guide" style={{ margin: "0 0 8px" }}>
                이 화면에서 로그아웃한 뒤, 합치고 싶은 다른 계정으로 로그인해서 &quot;내 정보 관리&quot;에서
                아래에 이 코드를 입력해주세요.
              </div>
            )}

            <div style={{ height: 1, background: "var(--line)", margin: "8px 0 16px" }} />

            <input aria-label="다른 계정에서 만든 연동 코드 입력"
              className="input-field"
              type="text"
              placeholder="다른 계정에서 만든 연동 코드 입력"
              value={linkInput}
              onChange={(e) => setLinkInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleLinkAccounts()}
              disabled={linked}
            />
            {linkMessage && <div className={`auth-msg ${linkMessage.type}`}>{linkMessage.text}</div>}
            {linked ? (
              <button
                className="primary-btn"
                onClick={async () => {
                  // 같은 기기에서 다른 계정으로 재로그인하는 흐름 — 푸시 토큰 해제 → signOut → /login 순서와 실패 처리는 lib/mypage.ts logout()과 같다(Issue #296 PR-2a).
                  const r = await logout();
                  if (!r.ok) setLinkMessage({ type: "error", text: r.message });
                }}
              >
                로그아웃하고 다시 로그인하기
              </button>
            ) : (
              <button className="primary-btn" onClick={handleLinkAccounts} disabled={linking}>
                {linking ? "연동 중..." : "이 코드로 연동하기"}
              </button>
            )}
          </div>

          <div className="menu-section-label account-danger-title">계정 탈퇴</div>
          <div className="login-wrap" style={{ padding: "0 20px 40px", alignItems: "stretch" }}>
            <div className="perm-guide" style={{ margin: "0 0 8px" }}>
              탈퇴하면 이름·전화번호 등 개인정보는 삭제되어 더 이상 알아볼 수 없게 처리돼요.
              예약·구매·결제 내역은 법적 보관 목적으로 남지만 더 이상 접근할 수 없고, 개인정보와도
              연결되지 않아요. 같은 전화번호·이메일로 나중에 다시 가입할 수 있어요.
            </div>

            {isEmailProvider ? (
              <input aria-label="본인 확인을 위한 현재 비밀번호"
                className="input-field"
                type="password"
                placeholder="본인 확인을 위한 현재 비밀번호"
                value={withdrawPassword}
                onChange={(e) => setWithdrawPassword(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && withdraw()}
              />
            ) : (
              <input aria-label={`확인을 위해 "${WITHDRAW_CONFIRM_PHRASE}" 입력`}
                className="input-field"
                type="text"
                placeholder={`확인을 위해 "${WITHDRAW_CONFIRM_PHRASE}" 입력`}
                value={withdrawConfirmText}
                onChange={(e) => setWithdrawConfirmText(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && withdraw()}
              />
            )}

            {withdrawMessage && <div className={`auth-msg ${withdrawMessage.type}`}>{withdrawMessage.text}</div>}
            <button className="danger-btn" onClick={withdrawPhase === "local_pending" ? retryLocalClear : withdrawPhase === "unknown_lock" ? checkWithdrawStatus : withdraw} disabled={withdrawing || withdrawPhase === "done"}>
              {withdrawing ? "탈퇴 처리 중..." : withdrawPhase === "local_pending" ? "로그아웃 다시 시도" : withdrawPhase === "unknown_lock" ? "상태 확인" : "탈퇴하기"}
            </button>
          </div>
        </>
      )}

    </main>
  );
}
