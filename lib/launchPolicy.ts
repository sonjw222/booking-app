/*
  1차 출시 기능 노출 정책 — 일반 센터 관리자에게 보이지 않게 할 유료 기능의 "한 곳" 스위치.
  - 숨기는 것은 UI 진입점(메뉴·바로가기·직접 URL 화면·발송 버튼)뿐이다. 백엔드(예약 알림·자동 발송·PG 서버 게이트·NICEPAY prepare 503)와
    기존 데이터·구현 파일은 건드리지 않는다.
  - 예외: 플랫폼 관리자(accounts.is_platform_admin). NICEPAY 공식 심사 화면(NicepaySubscriptionReview)은 자체 서버 권한으로만 열리므로 이 정책과 무관하게 그대로다.
  - 재활성화: 빌드 환경변수 NEXT_PUBLIC_LAUNCH_PAID_MESSAGING_UI=true / NEXT_PUBLIC_LAUNCH_CARD_BILLING_UI=true (코드 수정 없이 다시 노출).
  회원용 결제수단 정책은 lib/payMethods.ts(visiblePayMethodIds / resolveSelectedPayMethod / methodsForProvider)가 계속 담당한다.
*/
export type LaunchFeature = "paidMessaging" | "cardBilling";

/** 유료 알림톡/SMS(알림톡 메뉴·보내기·템플릿·자동 발송 규칙·회원 발송 시트·애드온 안내) UI */
export const LAUNCH_PAID_MESSAGING_UI = process.env.NEXT_PUBLIC_LAUNCH_PAID_MESSAGING_UI === "true";
/** 센터의 플랫폼 구독 카드 등록·자동결제·플랜 변경 UI */
export const LAUNCH_CARD_BILLING_UI = process.env.NEXT_PUBLIC_LAUNCH_CARD_BILLING_UI === "true";

const FLAG: Record<LaunchFeature, boolean> = { paidMessaging: LAUNCH_PAID_MESSAGING_UI, cardBilling: LAUNCH_CARD_BILLING_UI };

/** 권한 확인이 끝나기 전(isPlatformAdmin === null)에는 열지 않는다. */
export function isLaunchFeatureVisible(feature: LaunchFeature, isPlatformAdmin: boolean | null, flags: Record<LaunchFeature, boolean> = FLAG): boolean {
  return flags[feature] || isPlatformAdmin === true;
}
