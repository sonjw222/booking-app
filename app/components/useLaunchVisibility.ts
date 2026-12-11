"use client";

/* 1차 출시 노출 정책(lib/launchPolicy.ts)을 화면에서 쓰는 훅. 플랫폼 관리자 여부는 한 번만 조회해 캐시한다(조회 중·실패는 "아님"으로 보고 숨긴다). */
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { getMyAccountId } from "../../lib/authAccount";
import { isLaunchFeatureVisible, LAUNCH_CARD_BILLING_UI, LAUNCH_PAID_MESSAGING_UI, type LaunchFeature } from "../../lib/launchPolicy";

let adminCache: Promise<boolean> | null = null;
function fetchIsPlatformAdmin(): Promise<boolean> {
  if (!adminCache) {
    adminCache = (async () => {
      try {
        const id = await getMyAccountId();
        if (!id) return false;
        const { data } = await supabase.from("accounts").select("is_platform_admin").eq("id", id).maybeSingle();
        return (data as { is_platform_admin?: boolean | null } | null)?.is_platform_admin === true;
      } catch { return false; }
    })().then((v) => { if (!v) adminCache = null; return v; });   // 실패/비로그인은 캐시하지 않는다(로그인 후 다시 조회)
  }
  return adminCache;
}

export function useLaunchVisibility(): { paidMessaging: boolean; cardBilling: boolean; ready: boolean } {
  const allOn = LAUNCH_PAID_MESSAGING_UI && LAUNCH_CARD_BILLING_UI;
  const [admin, setAdmin] = useState<boolean | null>(null);
  useEffect(() => {
    if (allOn) return;
    let live = true;
    void fetchIsPlatformAdmin().then((v) => { if (live) setAdmin(v); });
    return () => { live = false; };
  }, [allOn]);
  const a = allOn ? true : admin;
  return { paidMessaging: isLaunchFeatureVisible("paidMessaging", a), cardBilling: isLaunchFeatureVisible("cardBilling", a), ready: allOn || admin !== null };
}

export function useLaunchFeature(feature: LaunchFeature): { visible: boolean; ready: boolean } {
  const v = useLaunchVisibility();
  return { visible: v[feature], ready: v.ready };
}
