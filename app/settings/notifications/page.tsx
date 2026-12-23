"use client";

/*
  알림 설정
  - 예약 확정/취소, 대기 승격, 수업 리마인더 등의 "실시간 팝업 알림" on/off
  - 설정은 이 기기(브라우저)에 저장되고, NotificationToaster가 이 값을 읽어 팝업 표시
    여부를 실제로 걸러낸다(lib/notifications.ts의 notiPrefKeyForKind) — 꺼도 알림함
    (/notifications)에는 그대로 기록되니 나중에 확인할 수 있다. 서버가 알림을 만드는
    것 자체를 막는 건 아니다(예약/취소 트리거는 항상 발생 — 감사 로그 성격).
  - 혜택·이벤트(마케팅) 알림은 아직 그 알림을 만드는 기능 자체가 없어 토글이 준비 중이다.
  - 문자·카카오 알림톡·푸시·이메일 발송 연동은 별도(추후, 외부 계약 필요).
*/

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { NOTI_PREF_STORAGE_KEY, NOTI_PREF_DEFAULTS, getNotiPrefs, type NotiPrefKey } from "../../../lib/notifications";
import { getWebPushStatus, enableWebPush, disableWebPush, type WebPushStatus } from "../../../lib/webPush";
import { getNativePushStatus, enableNativePush, disableNativePush } from "../../../lib/nativePush";
import { isAppSettingsSupported, openAppSettings } from "../../../lib/nativeAppSettings";

// 네이티브 앱(Capacitor)에서는 웹푸시(VAPID) 대신 FCM 기반 네이티브 푸시를 쓴다
// (iOS WKWebView가 웹푸시 구독 자체를 지원하지 않음 — lib/nativePush.ts 상단 주석 참고).
// 함수 시그니처가 동일해(둘 다 "unsupported"|"subscribed"|"unsubscribed") 이 화면
// 코드는 어느 쪽을 쓰는지만 한 번 분기하면 나머지는 그대로 재사용된다.
const getPushStatus = Capacitor.isNativePlatform() ? getNativePushStatus : getWebPushStatus;
const enablePush = Capacitor.isNativePlatform() ? enableNativePush : enableWebPush;
const disablePush = Capacitor.isNativePlatform() ? disableNativePush : disableWebPush;

const ITEMS: { key: NotiPrefKey; label: string; desc: string; ready: boolean }[] = [
  { key: "reservation", label: "예약 확정·취소 알림", desc: "예약이 확정되거나 취소될 때 팝업으로 알려드려요", ready: true },
  { key: "waitlist", label: "대기 승격 알림", desc: "대기하던 수업에 자리가 났을 때 팝업으로 알려드려요", ready: true },
  { key: "reminder", label: "수업 리마인더", desc: "수업 시작 전 미리 팝업으로 알려드려요", ready: true },
  { key: "marketing", label: "혜택·이벤트 알림", desc: "쿠폰, 이벤트 등 마케팅 소식", ready: true },
];

export default function NotificationSettingsPage() {
  const [prefs, setPrefs] = useState<Record<NotiPrefKey, boolean>>(NOTI_PREF_DEFAULTS);
  const [toast, setToast] = useState<string | null>(null);
  const [pushStatus, setPushStatus] = useState<WebPushStatus>("unsubscribed");
  const [pushBusy, setPushBusy] = useState(false);
  // 알림 권한을 "다시 묻지 않음"으로 거부한 경우 — 네이티브에서는 앱 안에서 재요청이
  // 안 되므로(OS가 다이얼로그를 다시 안 띄움) 토스트 대신 설정 화면 진입 버튼을 보여준다.
  const [pushPermDenied, setPushPermDenied] = useState(false);

  useEffect(() => {
    // Issue #274 Batch 5B — 저장된 알림 설정 복원은 마운트 직후 한 번만(effect 본문에서 동기 setState 를 하지 않도록 마이크로태스크로 미룸 — 홈·검색 화면의 복원과 같은 방식).
    //  localStorage 는 서버에 없으므로 서버/첫 하이드레이션 렌더는 기본값(NOTI_PREF_DEFAULTS)이고 마운트 뒤 저장값으로 채워지는 동작은 예전과 같다.
    //  (저장소 접근 실패 시 기존처럼 기본값 유지·토글은 세션 안에서만 반영 — 상태를 저장소에서 파생하지 않는 이유.)
    void Promise.resolve().then(() => setPrefs(getNotiPrefs()));
    getPushStatus().then(setPushStatus);
  }, []);

  const togglePush = useCallback(async () => {
    if (pushBusy) return;
    setPushBusy(true);
    try {
      if (pushStatus === "subscribed") {
        const res = await disablePush();
        if (res.ok) {
          setPushStatus("unsubscribed");
          setToast("앱을 닫아도 오는 알림을 껐어요");
        } else {
          setToast(res.error ?? "구독 해제에 실패했어요");
        }
      } else {
        const res = await enablePush();
        if (res.ok) {
          setPushStatus("subscribed");
          setPushPermDenied(false);
          setToast("앱을 닫아도 알림을 받을 수 있어요");
        } else {
          // 문자열로만 구분하는 건 임시방편이지만, enableNativePush/enableWebPush가
          // 이미 이 정확한 문구로 "권한 거부"를 알려주고 있어(lib/nativePush.ts,
          // lib/webPush.ts) 별도 에러 코드 필드를 추가하지 않고 재사용한다.
          setPushPermDenied(!!res.error?.includes("권한"));
          setToast(res.error ?? "알림 구독에 실패했어요");
        }
      }
    } finally {
      setPushBusy(false);
      setTimeout(() => setToast(null), 2000);
    }
  }, [pushStatus, pushBusy]);

  const toggle = useCallback((key: NotiPrefKey) => {
    setPrefs((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try { localStorage.setItem(NOTI_PREF_STORAGE_KEY, JSON.stringify(next)); } catch { /* 무시 */ }
      return next;
    });
    setToast("설정을 저장했어요");
    setTimeout(() => setToast(null), 1500);
  }, []);

  return (
    <main className="app-shell account-page-v2 settings-page-v2">
      {toast && <div className="toast">{toast}</div>}

      <div className="back-header">
        <Link className="side" href="/mypage" prefetch={false}>‹</Link>
        <div className="title">알림 설정</div>
        <div className="side" />
      </div>

      <div className="perm-guide" style={{ margin: "8px 20px" }}>
        꺼두면 이 종류는 실시간 팝업으로 방해하지 않아요(알림함에는 그대로 남아 나중에 확인할
        수 있어요). 문자·카카오 알림톡·이메일 발송 연동은 아직 준비 중이에요.
      </div>

      <div className="noti-list">
        <div className="noti-row">
          <div className="noti-info">
            <div className="noti-label">앱을 닫아도 알림 받기</div>
            <div className="noti-desc">
              {pushStatus === "unsupported"
                ? "이 브라우저에서는 지원하지 않아요. 앱의 알림함에서 확인할 수 있어요."
                : "OS 푸시로 새 알림을 바로 받아요"}
            </div>
          </div>
          <button
            role="switch" aria-label="앱을 닫아도 알림 받기" aria-checked={pushStatus === "subscribed"}
            className={`switch ${pushStatus === "subscribed" ? "on" : ""}`}
            onClick={togglePush}
            disabled={pushStatus === "unsupported" || pushBusy}
          >
            <span className="knob" />
          </button>
        </div>
        {pushPermDenied && isAppSettingsSupported() && (
          <div className="perm-guide" style={{ margin: "0 20px 8px" }}>
            알림 권한이 거부돼 있어요.{" "}
            <button className="text-btn" style={{ fontSize: "inherit" }} onClick={() => openAppSettings()}>
              설정에서 권한 열기
            </button>
          </div>
        )}
        {ITEMS.map((it) => (
          <div key={it.key} className="noti-row">
            <div className="noti-info">
              <div className="noti-label">{it.label}</div>
              <div className="noti-desc">{it.desc}</div>
            </div>
            <button
              role="switch" aria-label={it.label} aria-checked={prefs[it.key] && it.ready}
              className={`switch ${prefs[it.key] && it.ready ? "on" : ""}`}
              onClick={() => it.ready && toggle(it.key)}
              disabled={!it.ready}
            >
              <span className="knob" />
            </button>
          </div>
        ))}
      </div>
    </main>
  );
}
