"use client";

/* 직접 URL 로 들어온 화면도 1차 출시 노출 정책(lib/launchPolicy.ts)을 따르게 하는 게이트. 확인 중에는 내용을 그리지 않고, 숨김 대상이면 안내만 보여준다. */
import Link from "next/link";
import Loading from "./Loading";
import { useLaunchFeature } from "./useLaunchVisibility";
import type { LaunchFeature } from "../../lib/launchPolicy";

export default function LaunchFeatureGate({ feature, children }: { feature: LaunchFeature; children: React.ReactNode }) {
  const { visible, ready } = useLaunchFeature(feature);
  if (visible) return <>{children}</>;
  if (!ready) return <Loading />;
  return (
    <div className="daylist-empty" style={{ paddingTop: 80 }} role="status">
      <div>지금은 이용할 수 없는 화면이에요</div>
      <Link className="btn-link" href="/manager">관리자 홈으로</Link>
    </div>
  );
}
