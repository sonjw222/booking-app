/*
  1차 출시 노출 정책 — 일반 센터 관리자에게 유료 알림톡·카드 구독 UI 를 숨기고(플랫폼 관리자 예외), 회원 결제수단은 PG OFF 에서 직접결제만 보인다.
  UI 숨김은 진입점·직접 URL 화면에만 적용되며 서버 게이트(NICEPAY prepare 503 등)와 기존 구현 파일은 건드리지 않는다.
*/
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isLaunchFeatureVisible } from "../../lib/launchPolicy";
import { DIRECT_PAY_METHOD_ID, methodsForProvider, resolveSelectedPayMethod, visiblePayMethodIds } from "../../lib/payMethods";

const OFF = { paidMessaging: false, cardBilling: false };
const ON = { paidMessaging: true, cardBilling: true };
const read = (p: string) => readFileSync(p, "utf8");

describe("isLaunchFeatureVisible", () => {
  it("플래그 OFF: 일반 관리자·권한 확인 중(null)에는 숨기고 플랫폼 관리자만 보인다", () => {
    for (const f of ["paidMessaging", "cardBilling"] as const) {
      expect(isLaunchFeatureVisible(f, false, OFF)).toBe(false);
      expect(isLaunchFeatureVisible(f, null, OFF)).toBe(false);
      expect(isLaunchFeatureVisible(f, true, OFF)).toBe(true);
    }
  });
  it("플래그 ON(재활성화): 모두에게 보인다", () => {
    expect(isLaunchFeatureVisible("paidMessaging", false, ON)).toBe(true);
    expect(isLaunchFeatureVisible("cardBilling", null, ON)).toBe(true);
  });
  it("기본값(환경변수 미설정)은 숨김", () => {
    expect(isLaunchFeatureVisible("paidMessaging", false)).toBe(false);
    expect(isLaunchFeatureVisible("cardBilling", false)).toBe(false);
  });
});

describe("회원 결제수단 노출(기존 정책 보호)", () => {
  const ALL = ["card", "kakao", "toss", "transfer", "direct"];
  it("PG OFF: 센터 설정과 무관하게 직접결제만", () => {
    expect(visiblePayMethodIds({ pgEnabled: false, allowed: null, all: ALL })).toEqual([DIRECT_PAY_METHOD_ID]);
    expect(visiblePayMethodIds({ pgEnabled: false, allowed: ["card", "transfer"], all: ALL })).toEqual([DIRECT_PAY_METHOD_ID]);
  });
  it("NICEPAY: 카카오페이·토스페이·PG 계좌이체는 어떤 경우에도 목록에 없다(카드 + 직접결제만)", () => {
    expect(methodsForProvider(ALL, "nicepay")).toEqual(["card", "direct"]);
  });
  it("숨겨진 수단이 선택돼 있어도(URL·저장값·이전 상태) 보이는 수단으로 보정된다", () => {
    const visible = visiblePayMethodIds({ pgEnabled: false, allowed: null, all: ALL });
    for (const stale of ["card", "kakao", "toss", "transfer", "bogus"]) expect(resolveSelectedPayMethod(stale, visible)).toBe("direct");
  });
});

describe("진입점·직접 URL 게이트(소스 계약)", () => {
  it("관리자 메뉴/홈의 알림톡·플랫폼 구독 행은 정책 훅으로 가린다", () => {
    for (const f of ["app/components/ManagerNav.tsx", "app/manager/page.tsx"]) {
      const s = read(f);
      expect(s).toMatch(/launch\.paidMessaging/);
      expect(s).toMatch(/launch\.cardBilling/);
    }
  });
  it("회원 목록의 알림톡 발송 진입점도 같은 정책을 따른다", () => {
    expect(read("app/manager/members/page.tsx")).toMatch(/canDo\("message\.alimtalk\.view"\) && launch\.paidMessaging/);
  });
  it("알림톡 하위 전체 화면(직접 URL)은 게이트 레이아웃 아래에 있다", () => {
    const s = read("app/manager/alimtalk/layout.tsx");
    expect(s).toContain('LaunchFeatureGate feature="paidMessaging"');
  });
  it("플랫폼 구독 화면은 카드 UI 정책을 확인하고, NICEPAY 공식 심사 화면은 그대로 렌더한다", () => {
    const s = read("app/manager/subscription/page.tsx");
    expect(s).toContain('useLaunchFeature("cardBilling")');
    expect(s.match(/<NicepaySubscriptionReview centerId=\{centerId\} entry \/>/g)?.length).toBe(2);
  });
  it("플랫폼 구독 화면의 카드 UI 는 전역 billingEnabled·심사 override 와 무관하게 정책으로 가린다", () => {
    const s = read("app/manager/subscription/page.tsx");
    expect(s).toContain("if (!cardUi.visible) {");
    expect(s).not.toContain("!cardUi.visible && !billingEnabled");
  });
  it("결제 후속 처리(billing=success → confirmCenterBilling)는 권한 확인이 끝나고 카드 UI 가 보이는 사용자만 시작한다", () => {
    const s = read("app/manager/subscription/page.tsx");
    const i = s.indexOf("const billingHandled = useRef(false);");
    expect(i).toBeGreaterThan(0);
    const block = s.slice(i, s.indexOf("[cardUi.ready, cardUi.visible]", i));
    expect(block).toContain("if (billingHandled.current || !cardUi.ready) return;");
    expect(block.indexOf("if (!cardUi.visible) return;")).toBeGreaterThan(0);
    expect(block.indexOf("if (!cardUi.visible) return;")).toBeLessThan(block.indexOf("confirmCenterBilling("));
    expect(s).toContain("if (!centerId || !cardUiVisible) return;");   // 숨겨진 사용자는 구독 정보도 읽지 않는다
  });
  it("정책 훅은 계정별 확인기(캐시 키=계정 id)와 인증 상태 변경 시 재확인을 쓴다", () => {
    const s = read("app/components/useLaunchVisibility.ts");
    expect(s).toContain("createPlatformAdminChecker");
    expect(s).toContain("adminChecker.invalidate()");
    expect(s).toContain("onAuthStateChange");
  });
  it("정책 훅은 서버 결제·발송 코드를 건드리지 않는다(숨김은 UI 에만)", () => {
    for (const f of ["lib/launchPolicy.ts", "lib/platformAdminCheck.ts", "app/components/useLaunchVisibility.ts", "app/components/LaunchFeatureGate.tsx"]) expect(read(f)).not.toMatch(/NICEPAY_|PG_CHECKOUT|process\.env\.(?!NEXT_PUBLIC_LAUNCH)/);
  });
});
