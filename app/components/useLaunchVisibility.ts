"use client";

/*
  1차 출시 노출 정책(lib/launchPolicy.ts)을 화면에서 쓰는 훅.
  플랫폼 관리자 여부는 계정별로 확인하고(lib/platformAdminCheck.ts) 인증 상태가 바뀔 때마다 다시 확인한다 — 이전 계정의 결과를 재사용하지 않는다.
  확인 중(null)·실패·비로그인은 모두 "아님"으로 보고 유료 기능을 숨긴다(fail-closed).
*/
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { getMyAccountId } from "../../lib/authAccount";
import { createPlatformAdminChecker } from "../../lib/platformAdminCheck";
import { isLaunchFeatureVisible, LAUNCH_CARD_BILLING_UI, LAUNCH_PAID_MESSAGING_UI, type LaunchFeature } from "../../lib/launchPolicy";

const adminChecker = createPlatformAdminChecker({
  getAccountId: getMyAccountId,
  fetchIsPlatformAdmin: async (accountId) => {
    const { data, error } = await supabase.from("accounts").select("is_platform_admin").eq("id", accountId).maybeSingle();
    if (error) throw error;
    return (data as { is_platform_admin?: boolean | null } | null)?.is_platform_admin === true;
  },
});

export function useLaunchVisibility(): { paidMessaging: boolean; cardBilling: boolean; ready: boolean } {
  const allOn = LAUNCH_PAID_MESSAGING_UI && LAUNCH_CARD_BILLING_UI;
  const [admin, setAdmin] = useState<boolean | null>(null);
  useEffect(() => {
    if (allOn) return;
    let live = true;
    const run = () => { void adminChecker.check().then((v) => { if (live && v !== null) setAdmin(v); }); };
    run();
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "INITIAL_SESSION") return;
      adminChecker.invalidate();
      if (live) setAdmin(null);       // 새 계정 확인이 끝나기 전까지 숨김
      queueMicrotask(run);            // 인증 콜백 안에서 바로 supabase 를 호출하지 않는다(auth lock 대기 방지)
    });
    return () => { live = false; sub.subscription.unsubscribe(); };
  }, [allOn]);
  const a = allOn ? true : admin;
  return { paidMessaging: isLaunchFeatureVisible("paidMessaging", a), cardBilling: isLaunchFeatureVisible("cardBilling", a), ready: allOn || admin !== null };
}

export function useLaunchFeature(feature: LaunchFeature): { visible: boolean; ready: boolean } {
  const v = useLaunchVisibility();
  return { visible: v[feature], ready: v.ready };
}
