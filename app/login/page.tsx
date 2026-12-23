"use client";

/*
  로그인 / 회원가입 화면 (Supabase Auth 연동)
  - 회원가입은 이메일 → 이름/휴대폰 인증·동의 순서로 진행
  - 센터 등록은 가입 완료 후 마이페이지에서 별도로 진행
  - 가입 성공 시:
      · 공통: accounts 행 생성
      · 일반: 본인 profiles 행 생성 (is_primary=true)
      · 센터 운영자: centers 행 + manager_centers(owner) 행 생성(lib/centers.ts 공용 로직)
  - 소셜 로그인: 카카오 / 네이버 / 애플
*/

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase, REMEMBER_ME_KEY } from "../../lib/supabaseClient";
import AppButton from "../components/AppButton";
import CategoryIcon from "../components/categoryIcons";
import { setBootstrapSuppressed, ensureAccountForCurrentUser } from "../../lib/authAccount";
import { startNaverLogin } from "../../lib/naverAuth";
import { startKakaoLogin } from "../../lib/kakaoAuth";
import {
  signInWithAppleNative,
  AppleSignInCancelledError,
  isAppleNativeSignInSupported,
  shouldShowAppleSignInButton,
} from "../../lib/appleAuth";
import { clearSocialNameStash } from "../../lib/socialName";
import { signInWithGoogleNative, GoogleSignInCancelledError, isGoogleNativeSignInSupported } from "../../lib/googleAuth";
import { stashPostLoginNext } from "../../lib/postLoginReturn";
import { LOGIN_STORAGE_ERROR_MESSAGE, OAUTH_STATE_STORAGE_ERROR_MESSAGE, isStorageError } from "../../lib/authStorageError";
import { sendPhoneOtp, verifyPhoneOtp } from "../../lib/phoneVerification";
import { toUserMessage } from "../../lib/userError";
import { createPrimaryProfileWithRecovery, SIGNUP_PROFILE_PENDING_MESSAGE, SIGNUP_ACCOUNT_PENDING_MESSAGE } from "../../lib/signupProfile";
import { signOutVerified } from "../../lib/signOutVerified";
import { SIGNUP_SIGNOUT_FAILED_MESSAGE } from "../../lib/authStorageError";
import { checkEmailAvailable } from "../../lib/emailSignupCheck";
import { SIGNUP_SUCCESS_MESSAGE } from "../../lib/signupMessages";

type Mode = "login" | "signup";
// 내부 키는 그대로 유지(회원=member/센터 운영자=manager) — UI-003은 화면 표시 문구만 바꾼다.

// 실제로는 이메일 인증(Confirm email)을 쓰지 않는데도 "확인 메일이 발송됐어요"라고 안내하던
// 문제(섹션 1) — signUp 직후 세션이 바로 확보되는 것 자체가 이 프로젝트에서 이메일 인증이
// 꺼져 있다는 증거이므로, 발송 여부를 거짓으로 안내하지 않는 문구로 고정한다.

// "로그인 상태 유지" 선택 저장 — 저장소 쓰기가 막힌 환경(Issue #296)에서 예외로 인증 요청 자체가 막히지 않게 한다.
// 실패하면 저장값이 없는 것과 같다(= 기본 정책, 로컬 저장소 기준). OAuth state 저장(lib/naverAuth·kakaoAuth)과는 별개이며 그쪽은 건드리지 않는다.
function saveRememberMe(on: boolean): boolean {
  try {
    localStorage.setItem(REMEMBER_ME_KEY, on ? "1" : "0");
    return localStorage.getItem(REMEMBER_ME_KEY) === (on ? "1" : "0");
  } catch {
    return false;
  }
}
// PR-2b — "로그인 상태 유지 OFF"를 저장하지 못했다면 세션이 영속 저장소(localStorage)에 남게 되므로 로그인을 시작하지 않는다(ON 쪽은 기본 정책과 같아 진행).
function rememberChoiceUnsafe(on: boolean): boolean {
  return !saveRememberMe(on) && !on;
}

export default function LoginPage() {
  const [mode, setMode] = useState<Mode>("login");
  const [signupStep, setSignupStep] = useState<"account" | "profile">("account");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState(""); // 일반·센터 운영자 공통 필수

  // 휴대폰 인증(OTP, 2026-09-05) — 다른 사람 번호로 가입하는 걸 막기 위해 전화번호
  // 소유만 확인한다(실명 확인 아님). 실제 강제는 서버(accounts INSERT 정책)가 하므로
  // 여기서는 UX일 뿐이고, 이 절차를 건너뛰어도 서버가 가입 자체를 막는다.
  const [otpCode, setOtpCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpVerified, setOtpVerified] = useState(false);
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [otpMessage, setOtpMessage] = useState<{ type: "error" | "ok"; text: string } | null>(null);
  const [otpDevCode, setOtpDevCode] = useState<string | null>(null); // 테스트 우회 응답에만 들어옴(운영에서는 항상 null)

  const [loading, setLoading] = useState(false);
  // 소셜 버튼 각각의 리다이렉트 진행 상태 — 성공하면 곧바로 provider 페이지로 페이지 전체가
  // 이동하므로 별도로 false로 되돌릴 필요는 없다(에러일 때만 되돌림).
  const [socialLoading, setSocialLoading] = useState<string | null>(null);
  // Apple 버튼은 대응 가능한 인증 수단이 없는 Android 네이티브 앱에서만 숨긴다.
  // iOS 앱은 네이티브 플러그인, 일반 웹(데스크톱/모바일 브라우저)은 Apple OAuth를 쓴다.
  // Capacitor.isNativePlatform()/getPlatform()은 window 참조라 SSR에서는 항상
  // false로 안전하게 평가되지만(하이드레이션 불일치 방지를 위해), 실제 네이티브 iOS
  // 여부는 클라이언트에서만 확정할 수 있어 마운트 후 useEffect에서 갱신한다 — 초기값
  // false(숨김)는 기존 로딩 상태 처리 관례(예: BottomNav의 hasUsable)와 동일하게
  // "판정 전엔 안전한 쪽"을 따른다.
  const [showAppleButton, setShowAppleButton] = useState(false);
  useEffect(() => {
    setShowAppleButton(shouldShowAppleSignInButton());
  }, []);

  // 소셜 버튼 영구 비활성화 사고 방어(2026-09-15, release blocker 대응 — 근본 원인은
  // Google을 네이티브로 전환해 구조적으로 없앴지만, 카카오/네이버는 여전히 브라우저
  // 리다이렉트 방식이라 같은 종류의 문제가 이론상 남아 있다). 리다이렉트로 나갔다가
  // provider 자체 페이지에서 실패/취소되면 우리 코드로 에러가 reject되지 않아
  // setSocialLoading(null)이 호출될 기회가 없는데, 그 상태에서 뒤로 돌아오면(이 탭이
  // 완전히 새로 로드되지 않고 WKWebView가 bfcache 유사 방식으로 기존 JS 컨텍스트를
  // 복원) socialLoading이 이전 provider 값으로 남아 모든 소셜 버튼이 disabled 상태로
  // 굳어버렸다. pageshow(persisted=true → bfcache 복원)와 visibilitychange(탭이 다시
  // 보이는 시점, 앱 전환 후 복귀 등)를 감시해 항상 안전하게 리셋한다 — 정상 흐름에서는
  // 이 시점에 이미 socialLoading이 null이라 사실상 비용이 없다.
  useEffect(() => {
    function resetStuckSocialLoading() {
      setSocialLoading((current) => (current ? null : current));
    }
    function handlePageShow(e: PageTransitionEvent) {
      if (e.persisted) resetStuckSocialLoading();
    }
    function handleVisibility() {
      if (document.visibilityState === "visible") resetStuckSocialLoading();
    }
    window.addEventListener("pageshow", handlePageShow);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("pageshow", handlePageShow);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);
  const [message, setMessage] = useState<{ type: "error" | "ok"; text: string } | null>(null);
  // "로그인 상태 유지"(remember me, P1) — 기본 체크(기존과 동일하게 localStorage에 세션 저장).
  // 해제하면 이 브라우저 탭/창을 닫을 때 세션도 같이 사라진다(sessionStorage로 저장, P1).
  const [rememberMe, setRememberMe] = useState(true);

  // 필수 동의(이용약관/개인정보처리방침) — 개인정보보호법상 회원가입 시 필수 동의 절차가
  // 이 화면에 아예 없었다(2026-09-02 발견). 마케팅 수신은 선택 동의라 별도로 분리한다.
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [agreePrivacy, setAgreePrivacy] = useState(false);
  const [agreeMarketing, setAgreeMarketing] = useState(false);

  // 세션 만료로 SessionWatcher(app/components/SessionWatcher.tsx)가 이 화면으로 보낸
  // 경우 안내 문구를 보여준다 — useSearchParams 대신 window.location으로 직접 읽어
  // Suspense 경계 없이도(이 파일의 다른 navigation과 동일한 방식) 동작하게 한다.
  // oauth_error는 app/page.tsx가 소셜 로그인 콜백 URL(#error=...)을 감지해 이 화면으로
  // 되돌려보낼 때 실어 보내는 값 — provider 거부/사용자 취소 등 실제 콜백 실패를 안내한다.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("expired") === "1") {
      setMessage({ type: "error", text: "세션이 만료됐어요. 다시 로그인해주세요." });
    } else if (params.get("withdrawn") === "1") {
      setMessage({ type: "ok", text: "탈퇴가 완료됐어요. 그동안 이용해주셔서 감사합니다." });
    } else if (params.get("oauth_error")) {
      setMessage({ type: "error", text: `소셜 로그인에 실패했어요: ${params.get("oauth_error")}` });
    }
    // 로그인이 필요해 여기로 온 경우("?next=/checkout?..." 등) — 로그인 성공 후 어느
    // 경로(이메일/구글/애플/카카오/네이버)로 완료되든 전부 홈에 도착하므로, 그 값을
    // 세션스토리지에 담아두고 실제 이동은 app/page.tsx가 한 곳에서 처리한다.
    // PR-2c — next 가 없거나 유효하지 않은 일반 진입은 과거에 저장된 복귀 경로를 정리한다(예전 /login?next=/mypage 를 이번 로그인에 재사용하지 않음).
    // 단 소셜 로그인 실패로 홈이 되돌려 보낸 재진입(oauth_error)은 원래 복귀 경로를 유지한다.
    if (params.get("next") !== null || !params.get("oauth_error")) stashPostLoginNext(params.get("next"));
  }, []);

  // 재전송 쿨다운 카운트다운(서버의 60초 제한과 별개로 화면에서도 버튼을 잠가 중복 클릭 방지)
  useEffect(() => {
    if (otpCooldown <= 0) return;
    const t = setTimeout(() => setOtpCooldown((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [otpCooldown]);

  function handlePhoneChange(value: string) {
    setPhone(value);
    // 번호를 바꾸면 이전 인증은 무효 — verify_phone_otp()는 정확히 이 문자열로 인증된
    // 기록만 인정하므로, 화면 상태도 같은 기준으로 맞춰야 한다.
    if (otpSent || otpVerified) {
      setOtpSent(false);
      setOtpVerified(false);
      setOtpCode("");
      setOtpMessage(null);
      setOtpDevCode(null);
    }
  }

  async function handleSendOtp() {
    if (otpSending || otpCooldown > 0) return;
    if (!phone.trim()) {
      setOtpMessage({ type: "error", text: "휴대폰 번호를 먼저 입력해주세요" });
      return;
    }
    setOtpSending(true);
    setOtpMessage(null);
    const res = await sendPhoneOtp(phone.trim());
    setOtpSending(false);
    if (!res.ok) {
      setOtpMessage({ type: "error", text: res.error ?? "인증번호 발송에 실패했어요" });
      setOtpCooldown(res.retryAfterSeconds ?? 0);
      return;
    }
    setOtpSent(true);
    setOtpCooldown(60);
    setOtpDevCode(res.devCode ?? null);
    setOtpMessage({ type: "ok", text: "인증번호를 보냈어요. 카카오톡 또는 문자를 확인해주세요." });
  }

  async function handleVerifyOtp() {
    if (otpVerifying) return;
    if (!otpCode.trim()) {
      setOtpMessage({ type: "error", text: "인증번호를 입력해주세요" });
      return;
    }
    setOtpVerifying(true);
    setOtpMessage(null);
    const res = await verifyPhoneOtp(phone.trim(), otpCode.trim());
    setOtpVerifying(false);
    if (!res.ok) {
      setOtpMessage({ type: "error", text: res.error ?? "인증번호가 일치하지 않아요" });
      return;
    }
    setOtpVerified(true);
    setOtpMessage({ type: "ok", text: "휴대폰 인증이 완료됐어요." });
  }

  async function handleLogin() {
    setLoading(true);
    setMessage(null);
    if (rememberChoiceUnsafe(rememberMe)) {
      setLoading(false);
      setMessage({ type: "error", text: LOGIN_STORAGE_ERROR_MESSAGE });
      return;
    }
    let result: Awaited<ReturnType<typeof supabase.auth.signInWithPassword>>;
    try {
      result = await supabase.auth.signInWithPassword({ email, password });
    } catch (e) {
      // Issue #296 PR-2a — 서버 인증이 성공해도 세션 저장(저장소 쓰기)이 실패하면 supabase-js 는 오류 객체가 아니라 예외를 던진다.
      // 로딩을 풀고 안내한다(로그인 성공으로 처리하지 않음, 다시 시도 가능). 네트워크·자격 증명 오류는 아래 error 분기가 그대로 처리한다.
      setLoading(false);
      setMessage({ type: "error", text: isStorageError(e) ? LOGIN_STORAGE_ERROR_MESSAGE : toUserMessage(e) });
      return;
    }
    const { error } = result;
    setLoading(false);
    if (error) {
      const msg = /load failed|failed to fetch|network/i.test(error.message)
        ? "로그인 서버에 연결하지 못했어요. 인터넷 연결과 Supabase 설정을 확인해주세요"
        : error.message.includes("Invalid login credentials")
        ? "이메일 또는 비밀번호가 올바르지 않아요"
        : error.message.includes("Email not confirmed")
        ? "이메일 인증이 아직 완료되지 않았어요. 메일함을 확인해주세요"
        : toUserMessage(error);
      setMessage({ type: "error", text: msg });
      return;
    }
    // 서버 인증 성공 ≠ 앱 로그인 성공 — 세션이 실제로 읽히는지 확인한 뒤에만 이동한다(읽기 실패·세션 없음이면 이동하지 않고 안내).
    const persisted = await supabase.auth.getSession().then((r) => !r.error && !!r.data.session, () => false);   // 오류 반환·예외·세션 없음은 모두 "확보 못 함"
    if (!persisted) {
      setMessage({ type: "error", text: LOGIN_STORAGE_ERROR_MESSAGE });
      return;
    }
    // 릴리스 폴리시 배치 8차(2026-09-17) — 로그인 성공 → 홈 이동은 replace로: push를 쓰면
    // WKWebView 뒤로가기 목록에 /login이 그대로 남아 로그인 성공 직후에도 뒤로가기(edge
    // swipe 포함)로 로그인 화면이 다시 보였다.
    window.location.replace("/");
  }

  async function handleSignup() {
    if (!name.trim()) {
      setMessage({ type: "error", text: "이름을 입력해주세요" });
      return;
    }
    if (!phone.trim()) {
      setMessage({ type: "error", text: "휴대폰 번호를 입력해주세요" });
      return;
    }
    if (!otpVerified) {
      setMessage({ type: "error", text: "휴대폰 인증을 완료해주세요" });
      return;
    }
    setLoading(true);
    setMessage(null);

    // signUp()도 SIGNED_IN 이벤트를 내보내는데, 앱 전체에 마운트된 SessionWatcher가 이걸 듣고
    // ensureAccountForCurrentUser()를 같이 호출하면 이 함수가 아래에서 만드는 accounts 행과
    // 경합해 auth_id unique 제약 위반으로 가입이 실패할 수 있다(lib/authAccount.ts 참고) —
    // 이 함수가 계정 생성을 끝내고 로그아웃할 때까지 그 전역 부트스트랩을 꺼둔다.
    setBootstrapSuppressed(true);
    let tempSession = false;   // 가입 중 확보한 임시 세션이 남아 있을 수 있는 구간(예외로 빠져나가도 정리·보고)
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { name } },
      });
      if (error) {
        const msg = error.message.includes("already registered")
          ? "이미 가입된 이메일이에요. 기존 계정으로 로그인해 주세요."
          : error.message.includes("Password should be")
          ? "비밀번호는 6자 이상이어야 해요"
          : toUserMessage(error);
        setMessage({ type: "error", text: msg });
        return;
      }

      if (data.user) {
        // 세션 확인: signUp 직후 세션이 없으면 이후 insert가 anon 권한으로 나가서
        // RLS에 막힙니다. (Supabase의 "Confirm email"이 켜져 있으면 세션이 안 생김)
        let session = data.session;
        if (!session) {
          // 이메일 인증이 꺼져 있는 경우 바로 로그인해서 세션 확보
          const { data: signInData, error: signInErr } =
            await supabase.auth.signInWithPassword({ email, password });
          session = signInData?.session ?? null;
          if (signInErr || !session) {
            setMessage({
              type: "error",
              text: "가입은 됐지만 자동 로그인이 안 됐어요. Supabase에서 Authentication → Providers → Email → 'Confirm email'을 꺼주세요.",
            });
            return;
          }
        }

        tempSession = true;
        // 1) accounts 행 생성 (회원+매니저 여부 표시)
        const { data: account, error: accErr } = await supabase
          .from("accounts")
          .insert({
            auth_id: data.user.id,
            name,
            phone,
            address: null,
            is_member: true,
            is_manager: false,
            // 마케팅 동의(선택)는 이 화면의 agreeMarketing 체크박스 값을 그대로 저장한다 —
            // marketing_consent_at은 "동의한 시각"이지 가입 시각이 아니므로, 동의 안 했으면
            // null로 둔다(add_marketing_consent.sql 참고).
            marketing_consent: agreeMarketing,
            marketing_consent_at: agreeMarketing ? new Date().toISOString() : null,
          })
          .select("id")
          .single();

        if (accErr || !account) {
          // auth 사용자는 이미 만들어졌다 — 같은 이메일로 다시 가입하면 "이미 가입" 이 되므로, 로그인하면 ensureAccountForCurrentUser 가 이어서 만든다고 안내한다.
          // 임시 세션은 아래와 같이 확인해서 정리한다(실패해도 안내는 유지).
          if (!(await signOutVerified())) {
            // 임시 세션 정리 실패를 숨기지 않는다 — 로그인 화면으로 가도 이 기기에 임시 세션이 남아 있을 수 있다.
            setMessage({ type: "error", text: `${SIGNUP_ACCOUNT_PENDING_MESSAGE} ${SIGNUP_SIGNOUT_FAILED_MESSAGE}` });
            return;
          }
          tempSession = false;
          setMode("login");   // 가입 폼에 남겨 두면 재가입을 시도해 "이미 가입"으로 막힌다 — 로그인으로 안내
          setMessage({ type: "error", text: SIGNUP_ACCOUNT_PENDING_MESSAGE });
          return;
        }

        // 2) 본인 대표 프로필 생성 (회원 역할) — 결과를 확인하고 필요 시 중복 없이 한 번 재시도한다.
        const profileResult = await createPrimaryProfileWithRecovery(account.id, name);

        // 위 단계까지 오면 session이 이미 확보돼 있다(= 이메일 인증이 꺼져 있어 확인 메일 자체가
        // 발송되지 않는 상태) — accounts/profiles/centers insert에만 필요했던 세션이므로, 로그인
        // 화면으로 돌아가려면 로그아웃해서 실제로 "로그인이 필요한" 상태로 되돌려야 한다.
        if (!(await signOutVerified())) {
          // 계정은 만들어졌지만 이 기기의 임시 세션을 지우지 못했다 — 가입 완료로만 안내하면 로그아웃된 것으로 오해하므로 구분해서 알린다.
          setMessage({ type: "error", text: SIGNUP_SIGNOUT_FAILED_MESSAGE });
          return;
        }
        tempSession = false;
        if (!profileResult.ok) {
          // 필수 데이터(대표 프로필)가 빠진 가입을 "정상 완료"로 표시하지 않는다 — 로그인 화면으로 돌려보내되 복구 방법을 안내(다음 로그인 때 자동 복구).
          setMode("login");
          setMessage({ type: "error", text: SIGNUP_PROFILE_PENDING_MESSAGE });
          return;
        }
      }

      setMessage({ type: "ok", text: SIGNUP_SUCCESS_MESSAGE });
      setMode("login");
    } catch (e) {
      // supabase-js 는 세션 저장(저장소 쓰기) 실패를 예외로 던진다 — 로딩 고착·무응답 대신 안내한다(로그인 핸들러와 동일 기준).
      // 계정 생성 단계에서 예외가 났다면(응답 유실 포함) 임시 세션을 정리하고, 정리 결과를 숨기지 않는다. 로그인하면 ensureAccountForCurrentUser 가 이어서 복구한다.
      if (tempSession) {
        const cleaned = await signOutVerified().catch(() => false);
        if (cleaned) setMode("login");
        setMessage({ type: "error", text: cleaned ? SIGNUP_ACCOUNT_PENDING_MESSAGE : `${SIGNUP_ACCOUNT_PENDING_MESSAGE} ${SIGNUP_SIGNOUT_FAILED_MESSAGE}` });
      } else {
        setMessage({ type: "error", text: isStorageError(e) ? LOGIN_STORAGE_ERROR_MESSAGE : toUserMessage(e) });
      }
    } finally {
      setBootstrapSuppressed(false);
      setLoading(false);
    }
  }

  async function handleSocial(provider: "kakao" | "apple" | "google" | "naver" | string) {
    if (socialLoading) return; // 중복 클릭/중복 콜백 실행 방지
    // 실기기 QA(2026-09-14, 4차) — 예전엔 "signup 모드 + 약관 미동의"면 소셜 버튼 자체를
    // 막았는데, 그 체크박스는 signup 모드에서만 보여서 기본값인 login 모드로 들어온 진짜
    // 신규 사용자는 애초에 체크박스를 본 적도 없이 계정이 만들어졌다(법적 동의 누락 위험).
    // provider 인증 자체는 이제 항상 먼저 진행하고, 인증 후 실제로 신규 가입인 경우에만
    // SessionWatcher의 소셜 가입 완료 모달(app/components/SessionWatcher.tsx)에서 약관
    // 동의를 최종적으로 받는다 — 기존 회원의 로그인은 그 모달 자체가 안 뜨므로 영향 없음.
    setMessage(null);
    // 새 소셜 로그인 시도는 항상 깨끗한 이름 stash에서 시작한다 — 이전 시도(같은 provider 포함)가 취소/실패로 남긴 후보가 10분 동안 다음 로그인에 소비되지 않게
    // (Apple/Google native 취소·플러그인 오류, 웹 OAuth 시작, Naver/Kakao redirect 시작 모두 이 지점 이후에 분기한다). 이름 값은 다루지 않는다.
    clearSocialNameStash();
    // 소셜 로그인도 "로그인 상태 유지" 설정을 그대로 따른다 — 이 탭에서 리다이렉트로
    // 나갔다가 돌아오므로, 세션이 실제로 만들어지기 전에 미리 저장해둬야 한다.
    if (rememberChoiceUnsafe(rememberMe)) {
      setMessage({ type: "error", text: LOGIN_STORAGE_ERROR_MESSAGE });
      return;
    }
    setSocialLoading(provider);

    // 네이버는 Supabase의 기본 제공 OAuth provider가 아니라 signInWithOAuth를 못 쓴다 —
    // 커스텀 authorize URL + Edge Function 흐름을 대신 쓴다(lib/naverAuth.ts,
    // app/login/naver-callback/page.tsx, AUTH_SETUP.md 3-3절).
    if (provider === "naver") {
      const clientId = process.env.NEXT_PUBLIC_NAVER_CLIENT_ID;
      if (!clientId) {
        setSocialLoading(null);
        setMessage({ type: "error", text: "네이버 로그인 설정이 아직 안 되어 있어요 (AUTH_SETUP.md 참고)" });
        return;
      }
      if (!startNaverLogin(clientId)) {   // state 저장 실패 — 인증 페이지로 이동하지 않고 로딩을 풀어 재시도할 수 있게 한다
        setSocialLoading(null);
        setMessage({ type: "error", text: OAUTH_STATE_STORAGE_ERROR_MESSAGE });
      }
      return;
    }

    // 카카오도 같은 이유로 signInWithOAuth를 못 쓴다 — Supabase 기본 제공 Kakao provider는
    // 서버 쪽에서 account_email 스코프를 무조건 같이 요청하는데, 이 프로젝트의 카카오
    // 앱은 이메일 항목이 "권한없음"(사업자 인증 필요) 상태라 "Invalid scope:
    // account_email"로 거부된다(AUTH_SETUP.md 3-1절). 네이버와 동일한 커스텀 흐름으로
    // 우회한다(lib/kakaoAuth.ts, app/login/kakao-callback/page.tsx).
    if (provider === "kakao") {
      const clientId = process.env.NEXT_PUBLIC_KAKAO_CLIENT_ID;
      if (!clientId) {
        setSocialLoading(null);
        setMessage({ type: "error", text: "카카오 로그인 설정이 아직 안 되어 있어요 (AUTH_SETUP.md 참고)" });
        return;
      }
      if (!startKakaoLogin(clientId)) {   // state 저장 실패 — 인증 페이지로 이동하지 않고 로딩을 풀어 재시도할 수 있게 한다
        setSocialLoading(null);
        setMessage({ type: "error", text: OAUTH_STATE_STORAGE_ERROR_MESSAGE });
      }
      return;
    }

    // iOS 네이티브 앱은 ASAuthorizationController를 사용한다. 일반 웹의 Apple 로그인은
    // 이 분기를 건너뛰고 아래 공용 signInWithOAuth 경로로 이어진다.
    if (provider === "apple" && isAppleNativeSignInSupported()) {
      // 실기기 QA(2026-09-14) — Apple 버튼 클릭이 정확히 이 분기로 들어오는지, 그리고
      // signInWithOAuth로는 절대 안 새는지 콘솔에서 바로 확인할 수 있게 로그를 남긴다.
      console.log("[login] Apple 버튼 클릭 — 네이티브 경로로 진입(signInWithOAuth 미사용)");
      try {
        await signInWithAppleNative();
        // 실기기 QA(2026-09-14, 4차) — 신규 Apple 계정으로 실기기 테스트 시 "프로필이
        // 없어요" 오류가 발생했다. 원인: signInWithIdToken() 성공 직후 세션이 생기면
        // SessionWatcher의 onAuthStateChange가 "따로" 비동기로 ensureAccountForCurrentUser()
        // 를 호출해 accounts/profiles를 만드는데, 바로 다음 줄에서 window.location.href로
        // 전체 페이지 이동을 시작해버리면 그 비동기 작업이 끝나기도 전에 현재 탭의 JS
        // 컨텍스트가 파괴될 수 있었다(구글/카카오/네이버는 브라우저 자체가 리다이렉트로
        // 나갔다 돌아오므로 이 레이스가 없음 — 애플 네이티브만의 문제). 이동하기 "전"에
        // 여기서 직접 한 번 더 기다린다 — 이미 SessionWatcher가 먼저 끝냈으면 즉시
        // 반환되는 멱등 함수라 중복 호출 비용은 거의 없다.
        await ensureAccountForCurrentUser();
        window.location.replace("/");
      } catch (e) {
        setSocialLoading(null);
        if (e instanceof AppleSignInCancelledError) return; // 사용자가 직접 취소 — 에러로 안 보여줌
        setMessage({ type: "error", text: toUserMessage(e, "애플 로그인에 실패했어요") });
      }
      return; // 이 return 이후로는 절대 아래의 공용 signInWithOAuth 호출에 도달하지 않는다.
    }

    // 구글 네이티브 앱(iOS/Android) 전용 경로(2026-09-15, release blocker 수정) —
    // 기존 signInWithOAuth("google")는 이 앱의 server.url 모드 WKWebView 안에서
    // accounts.google.com으로 직접 이동하는데, Google이 임베디드 WebView에서의 OAuth를
    // "disallowed_useragent" 정책으로 서버 단에서 차단해 로그인이 아예 끝나지 않았다
    // (lib/googleAuth.ts 상단 주석 참고). 네이티브 플랫폼에서만 이 분기로 들어가고,
    // 일반 웹 브라우저는 기존 아래의 공용 signInWithOAuth 경로를 그대로 쓴다(이 제품에
    // 웹 OAuth를 없애야 할 요구사항은 없음).
    if (provider === "google" && isGoogleNativeSignInSupported()) {
      console.log("[login] Google 버튼 클릭 — 네이티브 경로로 진입(signInWithOAuth 미사용)");
      try {
        await signInWithGoogleNative();
        // 애플 네이티브와 동일한 레이스 방지(윗 주석 참고) — signInWithIdToken() 성공
        // 직후 SessionWatcher의 비동기 계정 부트스트랩이 끝나기 전에 페이지 이동으로
        // JS 컨텍스트가 파괴되지 않도록 이동 전에 한 번 더 기다린다(멱등 함수).
        await ensureAccountForCurrentUser();
        window.location.replace("/");
      } catch (e) {
        setSocialLoading(null);
        if (e instanceof GoogleSignInCancelledError) return; // 사용자가 직접 취소 — 에러로 안 보여줌
        setMessage({ type: "error", text: toUserMessage(e, "구글 로그인에 실패했어요") });
      }
      return; // 이 return 이후로는 절대 아래의 공용 signInWithOAuth 호출에 도달하지 않는다.
    }

    const { error } = await supabase.auth.signInWithOAuth({
      provider: provider as any,
      options: { redirectTo: `${window.location.origin}/` },
    });
    if (error) {
      setSocialLoading(null);
      const label = provider === "kakao" ? "카카오" : provider === "google" ? "구글" : provider === "apple" ? "애플" : "네이버";
      setMessage({ type: "error", text: `${label} 로그인 설정이 아직 안 되어 있어요 (AUTH_SETUP.md 참고)` });
    }
    // 에러가 없으면 이 시점부터 브라우저가 provider 페이지로 이동하므로 loading을 되돌리지 않는다.
  }

  // 이메일 사전 중복 확인 중(OTP 발송 전 "다음" 클릭 → 서버 확인 대기) — 별도 state로 분리해
  // 기존 loading(로그인/최종 가입 제출)과 문구가 섞이지 않게 한다.
  const [checkingEmail, setCheckingEmail] = useState(false);

  async function submit() {
    if (loading || checkingEmail) return;
    if (!email.trim() || !password.trim()) {
      setMessage({ type: "error", text: "이메일과 비밀번호를 입력해주세요" });
      return;
    }
    if (mode === "signup" && signupStep === "account") {
      if (password.length < 6) {
        setMessage({ type: "error", text: "비밀번호는 6자 이상 입력해주세요" });
        return;
      }
      setMessage(null);
      // 실기기 QA(2026-09-29) — 예전엔 여기서 바로 OTP 단계로 넘어가, 이미 가입된 이메일이어도
      // 휴대폰 인증(카카오 알림톡/SMS 발송)까지 거친 뒤에야 "이미 가입된 이메일"을 알게 됐다.
      // 서버에서 먼저 확인해 중복이면 OTP 단계 자체로 넘어가지 않는다. 확인 자체가 실패(네트워크
      // 오류 등)하면 열려서(fail-open) 기존처럼 다음 단계로 보낸다 — 최종적으로는 어차피
      // handleSignup()의 서버측 중복 처리가 다시 막아주므로 사용자가 완전히 막히지 않는다.
      setCheckingEmail(true);
      const check = await checkEmailAvailable(email.trim());
      setCheckingEmail(false);
      if (!check.available) {
        setMessage({ type: "error", text: check.reason ?? "이미 가입된 계정이에요. 기존에 사용한 로그인 방법으로 로그인해 주세요." });
        return; // OTP 단계로 진입하지 않음 — 인증번호 발송 자체가 없음
      }
      setSignupStep("profile");
      return;
    }
    if (mode === "signup" && (!agreeTerms || !agreePrivacy)) {
      setMessage({ type: "error", text: "이용약관과 개인정보처리방침에 동의해주세요" });
      return;
    }
    if (mode === "login") handleLogin();
    else handleSignup();
  }

  return (
    <div className="app-shell auth-page-v2">
      <div className="auth-scene">
        <Link className="auth-home-link" href="/">모하빗</Link>
        <div className="auth-scene-copy">
          <span>MOVE · BOOK · ENJOY</span>
          <h1>오늘의 움직임을<br />가볍게 시작하세요.</h1>
          <p>필라테스부터 피겨스케이팅까지<br />내 주변 수업을 한곳에서 만나보세요.</p>
        </div>
        <div className="auth-activities" aria-hidden="true">
          <div><CategoryIcon label="필라테스" size={30} /><span>필라테스</span></div>
          <div><CategoryIcon label="피겨스케이팅" size={30} /><span>피겨</span></div>
          <div><CategoryIcon label="수영" size={30} /><span>수영</span></div>
          <div><CategoryIcon label="골프" size={30} /><span>골프</span></div>
        </div>
      </div>

      <section className={`auth-panel ${mode}`}>

        <div className="mode-tabs">
          <button className={`mode-tab ${mode === "login" ? "on" : ""}`} onClick={() => { setMode("login"); setSignupStep("account"); setMessage(null); }}>
            로그인
          </button>
          <button className={`mode-tab ${mode === "signup" ? "on" : ""}`} onClick={() => { setMode("signup"); setSignupStep("account"); setMessage(null); }}>
            회원가입
          </button>
        </div>

        <div className="auth-panel-heading">
          <h2>{mode === "login" ? "다시 만나서 반가워요" : signupStep === "account" ? "계정을 만들어볼까요?" : "이제 기본 정보만 확인할게요"}</h2>
          <p>{mode === "login" ? "가입한 이메일로 로그인하세요." : signupStep === "account" ? "먼저 로그인할 이메일과 비밀번호를 입력해주세요." : "이름과 휴대폰 번호를 인증하면 가입이 끝나요."}</p>
        </div>
        {mode === "signup" && <div className="signup-progress" aria-label={`회원가입 ${signupStep === "account" ? "1" : "2"}단계, 총 2단계`}>
          <span className="on" /><span className={signupStep === "profile" ? "on" : ""} />
        </div>}
        {mode === "signup" && signupStep === "profile" && (
          <input aria-label="이름" className="input-field" placeholder="이름" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
        )}
        {mode === "signup" && signupStep === "profile" && (
          <>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                className="input-field"
                type="tel"
                aria-label="휴대폰 번호" placeholder="휴대폰 번호"
                value={phone}
                onChange={(e) => handlePhoneChange(e.target.value)}
                disabled={otpVerified}
                style={{ flex: 1 }}
              />
              <button
                type="button"
                className="ghost-btn"
                onClick={handleSendOtp}
                disabled={otpSending || otpCooldown > 0 || otpVerified}
                style={{ flex: "0 0 auto", width: "auto", whiteSpace: "nowrap" }}
              >
                {otpVerified ? "인증완료" : otpCooldown > 0 ? `재전송(${otpCooldown}초)` : otpSending ? "전송 중..." : otpSent ? "재전송" : "인증번호 받기"}
              </button>
            </div>
            {otpSent && !otpVerified && (
              <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                <input
                  className="input-field"
                  type="text"
                  inputMode="numeric"
                  placeholder="인증번호 6자리"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleVerifyOtp()}
                  style={{ flex: 1 }}
                />
                <button type="button" className="ghost-btn" onClick={handleVerifyOtp} disabled={otpVerifying} style={{ flex: "0 0 auto", width: "auto", whiteSpace: "nowrap" }}>
                  {otpVerifying ? "확인 중..." : "인증하기"}
                </button>
              </div>
            )}
            {otpDevCode && (
              <div className="perm-guide" data-testid="otp-dev-code" style={{ marginTop: 8 }}>테스트 인증번호: {otpDevCode}</div>
            )}
            {otpMessage && <div className={`auth-msg ${otpMessage.type}`} style={{ marginTop: 8 }}>{otpMessage.text}</div>}
          </>
        )}
        {(mode === "login" || signupStep === "account") && <>
          <div className="menu-section-label" style={{ padding: "12px 0 6px" }}>
            {mode === "signup" ? "이메일로 가입하기" : "이메일로 로그인"}
          </div>
          <input className="input-field" aria-label="이메일" type="email" autoComplete="email" placeholder="이메일" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input className="input-field" aria-label="비밀번호" type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"}
            placeholder="비밀번호 (6자 이상)" value={password} onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submit()} />
        </>}

        {mode === "login" && (
          <div className="login-row-options">
            <label className="remember-me">
              <input type="checkbox" checked={rememberMe} onChange={(e) => setRememberMe(e.target.checked)} />
              로그인 상태 유지
            </label>
            <a className="forgot-pw-link" href="/reset-password">비밀번호를 잊으셨나요?</a>
          </div>
        )}

        {mode === "signup" && signupStep === "profile" && (
          <div className="signup-agree">
            <label className="signup-agree-row">
              <input type="checkbox" checked={agreeTerms} onChange={(e) => setAgreeTerms(e.target.checked)} />
              <span>(필수) <a href="/legal/terms" target="_blank" rel="noopener noreferrer">이용약관</a> 동의</span>
            </label>
            <label className="signup-agree-row">
              <input type="checkbox" checked={agreePrivacy} onChange={(e) => setAgreePrivacy(e.target.checked)} />
              <span>(필수) <a href="/legal/privacy" target="_blank" rel="noopener noreferrer">개인정보처리방침</a> 동의</span>
            </label>
            <label className="signup-agree-row">
              <input type="checkbox" checked={agreeMarketing} onChange={(e) => setAgreeMarketing(e.target.checked)} />
              <span>(선택) 이벤트·혜택 알림 수신 동의</span>
            </label>
            {/* 실기기 QA(2026-09-29) — 전체 동의는 별도 state로 들고 있지 않는다(개별 state와
                어긋나는 동기화 버그 방지). 3개 개별 값의 파생값이라 "모두 체크되면 자동 체크,
                하나라도 해제되면 자동 해제"가 항상 자연히 성립한다. */}
            <label className="signup-agree-row signup-agree-all">
              <input
                type="checkbox"
                checked={agreeTerms && agreePrivacy && agreeMarketing}
                onChange={(e) => { setAgreeTerms(e.target.checked); setAgreePrivacy(e.target.checked); setAgreeMarketing(e.target.checked); }}
              />
              <span>전체 동의</span>
            </label>
          </div>
        )}

        {message && <div className={`auth-msg ${message.type}`}>{message.text}</div>}

        <AppButton className="login-submit" onClick={submit} disabled={loading || checkingEmail || (mode === "signup" && signupStep === "profile" && !otpVerified)}>
          {checkingEmail ? "확인 중..." : loading ? "처리 중..." : mode === "login" ? "로그인" : signupStep === "account" ? "다음" : "회원가입 완료"}
        </AppButton>
        {mode === "signup" && signupStep === "profile" && <button className="auth-step-back" type="button" onClick={() => { setSignupStep("account"); setMessage(null); }}>이메일 수정하기</button>}

        {(mode === "login" || signupStep === "account") && <><div className="divider-line">
          <div className="line" /><span>또는</span><div className="line" />
        </div>

        <div className="menu-section-label" style={{ padding: "0 0 6px" }}>
          {mode === "signup" ? "소셜 계정으로 간편 가입" : "소셜 계정으로 로그인"}
        </div>
        {mode === "signup" && (
          <div className="perm-guide" style={{ margin: "0 0 10px" }}>
            가입 후 휴대폰 번호 확인 화면이 한 번 더 나와요.
          </div>
        )}

        {/* 원형 아이콘 버튼 행 — 라벨 텍스트는 화면에 안 보이고 스크린리더용으로만 남긴다. */}
        <div className="social-list">
          <button className="social-btn google" onClick={() => handleSocial("google")} disabled={!!socialLoading}>
            <span className="social-ic" aria-hidden="true">G</span>
            <span className="sr-only">{socialLoading === "google" ? "이동 중..." : mode === "signup" ? "Google로 가입하기" : "Google로 계속하기"}</span>
          </button>
          <button className="social-btn kakao" onClick={() => handleSocial("kakao")} disabled={!!socialLoading}>
            <span className="social-ic" aria-hidden="true">
              <svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor"><path d="M12 4C6.5 4 2 7.4 2 11.6c0 2.7 1.9 5.1 4.7 6.4-.2.7-.8 2.7-.9 3.1 0 0-.1.3.1.4.2.1.4 0 .4 0 .6-.1 3-2 3.9-2.7.6.1 1.2.1 1.8.1 5.5 0 10-3.4 10-7.6C22 7.4 17.5 4 12 4Z"/></svg>
            </span>
            <span className="sr-only">{socialLoading === "kakao" ? "이동 중..." : mode === "signup" ? "카카오로 가입하기" : "카카오로 시작하기"}</span>
          </button>
          <button className="social-btn naver" onClick={() => handleSocial("naver")} disabled={!!socialLoading}>
            <span className="social-ic" aria-hidden="true">N</span>
            <span className="sr-only">{socialLoading === "naver" ? "이동 중..." : mode === "signup" ? "네이버로 가입하기" : "네이버로 시작하기"}</span>
          </button>
          {showAppleButton && (
          <button className="social-btn apple" onClick={() => handleSocial("apple")} disabled={!!socialLoading}>
            <span className="social-ic" aria-hidden="true">
              {/* Official Apple logo-only button artwork, downloaded at 3× resolution. */}
              <img src="/brand/apple-signin.png" width="30" height="30" alt="" />
            </span>
            <span className="sr-only">{socialLoading === "apple" ? "이동 중..." : mode === "signup" ? "Apple로 가입하기" : "Apple로 계속하기"}</span>
          </button>
          )}
        </div>
        </>}
        {mode === "signup" && <p className="auth-center-note">센터를 운영하시나요? 가입 후 마이페이지에서 센터를 등록할 수 있어요.</p>}
      </section>
    </div>
  );
}
