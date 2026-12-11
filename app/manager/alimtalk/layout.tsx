import LaunchFeatureGate from "../../components/LaunchFeatureGate";

// 1차 출시: 일반 센터 관리자에게 유료 알림톡 화면(보내기·템플릿·자동 발송 규칙·설정)을 직접 URL 로도 열지 않는다(lib/launchPolicy.ts). 플랫폼 관리자는 그대로 이용한다.
export default function AlimtalkLayout({ children }: { children: React.ReactNode }) {
  return <LaunchFeatureGate feature="paidMessaging">{children}</LaunchFeatureGate>;
}
