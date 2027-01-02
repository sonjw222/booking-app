"use client";

/*
  비밀번호 재설정 확정 (P1) — 이메일로 받은 링크를 클릭하면 이 화면으로 돌아온다.
  Supabase 클라이언트가 URL의 recovery 토큰을 자동으로 감지해(detectSessionInUrl,
  기본값) 임시 세션을 만들어주므로, 여기서는 그 세션 상태로 바로 updateUser({password})만
  호출하면 된다 — 로그인 폼을 다시 거치지 않는다.
*/

import { useRef, useState } from "react";
import { supabase } from "../../../lib/supabaseClient";
import { signOutVerified } from "../../../lib/signOutVerified";
import { submitPasswordReset } from "../../../lib/passwordResetFlow";

export default function ResetPasswordConfirmPage() {
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "error" | "ok"; text: string } | null>(null);
  const [done, setDone] = useState(false);
  // 동기 중복 방지(버튼 연타·Enter 연속 입력은 state 갱신 전에 들어올 수 있음) / 비밀번호가 이미 바뀐 뒤 로그아웃만 실패한 경우의 재시도 구분
  const inflightRef = useRef(false);
  const [passwordChanged, setPasswordChanged] = useState(false);

  async function submit() {
    if (inflightRef.current) return;
    if (!passwordChanged) {
      if (password.length < 6) {
        setMessage({ type: "error", text: "비밀번호는 6자 이상이어야 해요" });
        return;
      }
      if (password !== password2) {
        setMessage({ type: "error", text: "비밀번호가 서로 달라요" });
        return;
      }
    }
    inflightRef.current = true;
    setLoading(true);
    setMessage(null);
    try {
      // 변경 요청과 임시 세션 로그아웃 확인이 모두 끝날 때까지 로딩을 유지한다(중간에 풀리면 변경 요청이 다시 나갈 수 있음).
      const outcome = await submitPasswordReset(
        { updateUser: (pw) => supabase.auth.updateUser({ password: pw }), signOut: signOutVerified },
        password,
        passwordChanged,
      );
      if (outcome.kind === "done") { setDone(true); return; }
      if (outcome.kind === "changed_signout_failed") setPasswordChanged(true);   // 다음 시도는 로그아웃 확인만
      setMessage({ type: "error", text: outcome.text });
    } finally {
      inflightRef.current = false;
      setLoading(false);
    }
  }

  if (done) {
    return (
      <main className="app-shell auth-account-page account-page-v2">
        <div className="back-header">
          <div className="title">비밀번호 재설정</div>
        </div>
        <div className="login-wrap" style={{ paddingTop: 30 }}>
          <div className="auth-msg ok" style={{ width: "100%" }}>비밀번호가 변경됐어요. 새 비밀번호로 로그인해주세요.</div>
          <a className="primary-btn" style={{ marginTop: 14, textDecoration: "none" }} href="/login">로그인하러 가기</a>
        </div>
      </main>
    );
  }

  return (
    <main className="app-shell auth-account-page account-page-v2">
      <div className="back-header">
        <div className="title">새 비밀번호 설정</div>
      </div>

      <div className="login-wrap" style={{ paddingTop: 30 }}>
        <input
          className="input-field"
          type="password"
          placeholder="새 비밀번호 (6자 이상)"
          aria-label="새 비밀번호"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <input
          className="input-field"
          type="password"
          placeholder="새 비밀번호 확인"
          aria-label="새 비밀번호 확인"
          value={password2}
          onChange={(e) => setPassword2(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
        />

        {message && <div className={`auth-msg ${message.type}`}>{message.text}</div>}

        <button className="primary-btn" onClick={submit} disabled={loading}>
          {loading ? "변경 중..." : passwordChanged ? "로그아웃 다시 시도" : "비밀번호 변경하기"}
        </button>
      </div>
    </main>
  );
}
