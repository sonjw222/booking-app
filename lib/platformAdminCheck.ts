/*
  플랫폼 관리자 여부 확인기(1차 출시 노출 정책용, lib/launchPolicy.ts) — 계정이 바뀌면 이전 사용자의 결과를 절대 재사용하지 않는다.
  - 결과 캐시 키는 계정 id 이고, invalidate()(로그인/로그아웃/토큰 교체 등 인증 상태 변경)가 캐시를 비우고 진행 중이던 요청을 무효화한다.
  - 무효화된(오래된) 응답은 null 로 돌려 호출부가 버린다 → 계정 A 의 늦은 응답이 계정 B 화면에 반영되지 않는다.
  - 실패·비로그인은 false(= 유료 기능 숨김, fail-closed)이며 캐시하지 않아 다음 확인 때 다시 시도한다.
*/
export type AdminCheckDeps = {
  getAccountId: () => Promise<string | null>;
  fetchIsPlatformAdmin: (accountId: string) => Promise<boolean>;
};

export function createPlatformAdminChecker(deps: AdminCheckDeps) {
  let generation = 0;
  const cache = new Map<string, boolean>();
  return {
    /** 인증 상태가 바뀌었음을 알린다(캐시 비움 + 진행 중 확인 무효화). */
    invalidate(): void { generation += 1; cache.clear(); },
    /** true/false = 현재 계정의 확인 결과, null = 확인 도중 계정 상태가 바뀌어 버려야 하는 응답. */
    async check(): Promise<boolean | null> {
      const gen = generation;
      let accountId: string | null;
      try { accountId = await deps.getAccountId(); } catch { accountId = null; }
      if (gen !== generation) return null;
      if (!accountId) return false;
      const cached = cache.get(accountId);
      if (cached !== undefined) return cached;
      let result = false;
      let ok = false;
      try { result = (await deps.fetchIsPlatformAdmin(accountId)) === true; ok = true; } catch { result = false; }
      if (gen !== generation) return null;
      if (ok) cache.set(accountId, result);
      return result;
    },
  };
}
