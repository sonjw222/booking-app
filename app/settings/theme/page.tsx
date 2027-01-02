"use client";

/*
  테마 설정
  - globals.css 에 정의된 테마(버건디/네이비/세이지/차콜) 중 선택
  - 선택을 localStorage("app_theme")에 저장하고 <html data-theme>에 반영
*/

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { syncNativeWebViewBackground, syncNativeStatusBarStyle } from "../../../lib/nativeTheme";

import { resolveThemePreviewMode, isThemeOptionSelected, type Theme, type PreviewMode } from "../../../lib/themeSettings";

const OPTIONS: { id: Theme; label: string; desc: string }[] = [
  { id: "system", label: "시스템 설정 따르기", desc: "기기 다크모드 설정에 맞춰 자동 전환" },
  { id: "burgundy", label: "기본 (라이트)", desc: "밝은 화면" },
  { id: "charcoal", label: "다크 모드", desc: "어두운 화면" },
];

// 릴리스 폴리시 배치 8차(2026-09-17) — 미리보기 색상 버그 수정(13번).
// 감사 결과: 기존엔 세 옵션 카드가 전부 `.theme-option { background: var(--bg) }`를 그대로
// 썼다 — var(--bg)는 "지금 실제로 적용된" 테마(대개 시스템 설정을 따름)를 따라가는 전역
// 변수라, 시스템이 다크면 "기본(라이트)" 카드까지 어두운 배경으로 보였다(요구사항 B에서
// 지적된 바로 그 증상) — 미리보기가 "지금 적용된 테마"에 오염된 것. "시스템 설정 따르기"
// 스와치도 실제 OS 상태와 무관한 고정 반반(half/half) 그라데이션이라 라이트/다크 어느
// 쪽인지 실제로 알려주지 않았다(요구사항 A).
// 수정: 각 옵션 카드를 "그 옵션이 실제로 뜻하는 결과 테마"의 고정 색으로 직접 그린다(전역
// var(--bg)를 참조하지 않음 — 그래서 지금 앱에 적용된 테마와 완전히 독립적) — "기본(라이트)"
// 은 시스템이 뭐든 항상 라이트, "다크 모드"는 항상 다크, "시스템 설정 따르기"만 아래
// resolveThemePreviewMode()로 실제 OS 설정을 읽어 그 결과를 그린다.


// app/globals.css :root/[data-theme="charcoal"]의 실제 토큰 값과 동일(라이트=기본 :root,
// 다크=charcoal) — 미리보기가 실제 화면 색과 어긋나지 않도록 그대로 가져다 쓴다.
// 이제 카드 자체가 아니라 작은 스와치(.theme-swatch)에만 쓴다.
const PREVIEW_TOKENS: Record<PreviewMode, { bg: string; accent: string }> = {
  light: { bg: "#FBFBFA", accent: "#0A2446" },
  dark: { bg: "#17181C", accent: "#3E7BC4" },
};

// layout.tsx의 하이드레이션 전 인라인 스크립트와 반드시 같은 판정을 내려야 한다(안 그러면
// 화면 전환마다 깜빡임) — "system"이거나 저장된 값이 없으면 OS 다크모드 설정을 따른다.
function resolveEffectiveTheme(theme: Theme): "burgundy" | "charcoal" {
  if (theme === "system") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "charcoal" : "burgundy";
  }
  return theme;
}

// 선택 표시(라디오/테두리)는 저장된 테마 id와 정확히 일치할 때만 — 미리보기 색(mode)과는
// 완전히 독립(시스템 다크에서 "다크 모드" 옵션이 자동으로 선택돼 보이면 안 됨).


function applyTheme(theme: Theme) {
  const effective = resolveEffectiveTheme(theme);
  document.documentElement.setAttribute("data-theme", effective);
  document.documentElement.style.colorScheme = effective === "charcoal" ? "dark" : "light";   // 첫 paint 스크립트(app/layout.tsx)와 동일 — canvas 기본색 일치
  // iOS 오버스크롤 배경도 같이 맞춘다(lib/nativeTheme.ts 주석 참고) — 앱을 켜둔 채 여기서
  // 테마를 바꾸는 경우(콜드 스타트는 app/layout.tsx의 인라인 스크립트가 이미 처리)까지
  // 반영해야 다음 화면 전환 때 오버스크롤 색이 즉시 새 테마와 맞는다.
  syncNativeWebViewBackground(effective === "charcoal");
  // 상태바 아이콘 색(iOS/Android 공통, 7차 배치 신규 — lib/nativeTheme.ts 주석 참고)도
  // 같이 맞춘다 — 안 그러면 시스템은 라이트인데 앱 안에서 차콜을 고른 경우 어두운
  // 배경에 어두운 아이콘이 남아 거의 안 보이게 된다.
  void syncNativeStatusBarStyle(effective === "charcoal");
}

// "지금 실제 OS가 다크모드인지" 구독 — 지금 고른 테마가 "system"이 아니어도(예: 다크 모드를 명시적으로 골라둔 상태) "시스템 설정 따르기" 옵션의 미리보기 스와치는
// 실제 OS 설정이 바뀌면 그 즉시 갱신돼야 한다(예전에는 항상 구독하는 별도 effect 가 하던 일).
function subscribeSystemDark(onChange: () => void) {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}
function getSystemDark() { return window.matchMedia("(prefers-color-scheme: dark)").matches; }
function getSystemDarkOnServer() { return false; }

export default function ThemeSettingsPage() {
  const [theme, setTheme] = useState<Theme>("system");
  // "지금 실제 OS가 다크모드인지" — 미리보기 전용 값이다(앱에 실제 적용되는 테마 로직인
  // applyTheme()/resolveEffectiveTheme()와는 별개, 13번 요구사항: preview가 현재 시스템
  // 테마에 오염되면 안 되는 다른 두 옵션과 달리, "시스템 설정 따르기" 옵션의 preview만은
  // 반대로 이 값을 실시간으로 따라가야 한다).
  // Issue #274 Batch 5B — matchMedia 는 외부 저장소이므로 useSyncExternalStore 로 구독한다(구독 내용은 예전 effect 와 같다: "change" 이벤트 시 갱신). 서버 스냅샷은 false —
  //  서버/첫 하이드레이션 렌더는 예전 초기값(false)과 같고, 마운트 뒤 실제 OS 값으로 갱신되는 동작도 같다(하이드레이션 불일치 없음).
  const systemDark = useSyncExternalStore(subscribeSystemDark, getSystemDark, getSystemDarkOnServer);

  useEffect(() => {
    // 저장된 테마 복원은 마운트 직후 한 번만(effect 본문에서 동기 setState 를 하지 않도록 마이크로태스크로 미룸 — 알림 설정·검색의 복원과 같은 방식). 저장소 접근 실패 시 기본값("system")을 유지한다.
    let saved: Theme = "system";
    try { saved = (localStorage.getItem("app_theme") as Theme) || "system"; } catch { /* 저장소 접근 실패 — 기본값 */ }
    void Promise.resolve().then(() => setTheme(saved));
  }, []);

  useEffect(() => {
    applyTheme(theme);
    if (theme !== "system") return;
    // 설정 화면을 보고 있는 동안 OS 다크모드를 바꾸면 바로 반영
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyTheme("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [theme]);

  function choose(t: Theme) {
    setTheme(t);
    // Issue #294 — 저장소 쓰기가 막힌 환경(사생활 모드·저장 용량 초과·정책 차단)에서 setItem 이 던지는 예외가 사용자 화면(uncaught pageerror)으로 새지 않게 한다.
    //  선택(상태·<html data-theme> 적용)은 이 세션에서 그대로 반영되고, 저장이 실패하면 새로고침 뒤에는 기존 저장값(없으면 "system")으로 복원된다 — 알림 설정(toggle)의 저장 실패 처리와 같은 방식.
    try { localStorage.setItem("app_theme", t); } catch { /* 저장 실패 — 이 세션에서만 적용 */ }
  }

  return (
    <main className="app-shell">
      <div className="back-header">
        <Link className="side" href="/mypage" prefetch={false}>‹</Link>
        <div className="title">테마 설정</div>
        <div className="side" />
      </div>

      <div className="perm-guide" style={{ margin: "8px 20px" }}>
        원하는 색 테마를 골라주세요. 선택은 이 기기에 저장돼요.
      </div>

      {/* 실기기 QA(2026-09-25): 카드는 현재 화면의 중립 surface(.theme-option)만 쓴다 — 예전엔
          카드 배경/글자색 자체를 옵션의 "결과 테마 색"으로 칠해 다크 모드에선 라이트 카드가
          새하얗게, 라이트 모드에선 다크 카드가 새까맣게 튀었다. 테마 차이는 작은 스와치로만
          표현하고, 선택 상태는 accent 테두리 + 라디오(●/○)로 표시한다. */}
      <div className="theme-options" role="radiogroup" aria-label="테마">
        {OPTIONS.map((o) => {
          const mode = resolveThemePreviewMode(o.id, systemDark);
          const t = PREVIEW_TOKENS[mode];
          const on = isThemeOptionSelected(theme, o.id);
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={on}
              className={`theme-option ${on ? "on" : ""}`}
              onClick={() => choose(o.id)}
            >
              {o.id === "system" ? (
                <span className="theme-swatch theme-swatch-split" aria-hidden="true">
                  <i style={{ background: PREVIEW_TOKENS.light.bg }} />
                  <i style={{ background: PREVIEW_TOKENS.dark.bg }} />
                </span>
              ) : (
                <span
                  className="theme-swatch"
                  aria-hidden="true"
                  style={{ background: t.bg, ["--swatch-dot" as string]: t.accent }}
                />
              )}
              <span className="theme-text">
                <span className="theme-label">{o.label}</span>
                <span className="theme-desc">{o.desc}</span>
              </span>
              <span className="theme-check" aria-hidden="true">{on ? "●" : "○"}</span>
            </button>
          );
        })}
      </div>
    </main>
  );
}
