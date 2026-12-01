// @vitest-environment jsdom
// useLatestRequest(Issue #274 Batch 3) + 매니저 목록 화면이 쓰는 "센터 전환 시 렌더 중 로딩 + 최신 요청만 반영" 패턴의 동작 계약 — DB 접속 없음.
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { useLatestRequest } from '../../app/components/useLatestRequest';
import { useResetOnChange } from '../../app/components/useResetOnChange';
vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);

const roots: ReturnType<typeof createRoot>[] = [];
afterEach(async () => { for (const r of roots.splice(0)) await act(() => r.unmount()); document.body.innerHTML = ''; vi.restoreAllMocks(); });

it('start() 는 이전 요청을 무효화하고, cancel() 은 모두 무효화한다', async () => {
  let g!: ReturnType<typeof useLatestRequest>;
  function P() { g = useLatestRequest(); return null; }
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host); roots.push(root);
  await act(async () => root.render(React.createElement(P)));
  const a = g.start(); expect(a()).toBe(true);
  const b = g.start(); expect(a()).toBe(false); expect(b()).toBe(true);
  g.cancel(); expect(b()).toBe(false);
  const c = g.start(); expect(c()).toBe(true);
});

it('가드 객체는 렌더마다 같은 참조(effect/useCallback 의존성에 넣어도 재실행하지 않음)', async () => {
  const seen = new Set<unknown>(); let rerender!: () => void;
  function P() { const g = useLatestRequest(); seen.add(g); const [, force] = React.useState(0); rerender = () => force((n) => n + 1); return null; }
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host); roots.push(root);
  await act(async () => root.render(React.createElement(P)));
  await act(async () => rerender()); await act(async () => rerender());
  expect(seen.size).toBe(1);
});

// ── 화면 패턴 그대로: 센터 키가 바뀌면 같은 렌더에서 "불러오는 중"으로, 요청은 가장 최근 것만 반영, 언마운트·재시도 처리 ──
function screen(fetchImpl: (center: string) => Promise<string[]>) {
  const committed: string[] = []; let setCenter!: (c: string | null) => void; let reload!: () => Promise<void>; let errorText = '';
  function Screen() {
    const [center, sc] = React.useState<string | null>('A'); setCenter = sc;
    const [data, setData] = React.useState<string[]>([]);
    const [loading, setLoading] = React.useState(true);
    const [error, setError] = React.useState<string | null>(null);
    const latest = useLatestRequest();
    const fetchData = React.useCallback(() => {
      if (!center) return Promise.resolve();
      const current = latest.start();
      return fetchImpl(center)
        .then((list) => { if (current()) setData(list); })
        .catch((e) => { if (current()) setError(String(e.message)); })
        .finally(() => { if (current()) setLoading(false); });
    }, [center, latest]);
    const load = React.useCallback(async () => { if (!center) return; setLoading(true); setError(null); await fetchData(); }, [center, fetchData]);
    reload = load;
    useResetOnChange([center], () => { if (center) { setLoading(true); setError(null); } });
    React.useEffect(() => { void fetchData(); return () => latest.cancel(); }, [fetchData, latest]);
    React.useEffect(() => { committed.push(`${center}:${loading ? 'loading' : data.join(',')}${error ? '!' + error : ''}`); errorText = error ?? ''; });
    return null;
  }
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host); roots.push(root);
  return { committed, mount: () => act(async () => root.render(React.createElement(Screen))), setCenter: (c: string | null) => act(async () => setCenter(c)), reload: () => act(async () => { await reload(); }), unmount: () => { const r = roots.pop()!; return act(() => r.unmount()); }, last: () => committed[committed.length - 1], error: () => errorText };
}
const deferred = () => { let resolve!: (v: string[]) => void, reject!: (e: Error) => void; const promise = new Promise<string[]>((res, rej) => { resolve = res; reject = rej; }); return { promise, resolve, reject }; };

it('센터 전환: 같은 렌더에서 바로 "불러오는 중", 이전 센터 데이터가 새 센터 키로 한 번도 커밋되지 않는다', async () => {
  const d: Record<string, ReturnType<typeof deferred>> = { A: deferred(), B: deferred() };
  const s = screen((c) => d[c].promise); await s.mount();
  await act(async () => d.A.resolve(['A1'])); expect(s.last()).toBe('A:A1');
  const before = s.committed.length; await s.setCenter('B');
  expect(s.committed.slice(before).every((c) => c === 'B:loading')).toBe(true);
  await act(async () => d.B.resolve(['B1'])); expect(s.last()).toBe('B:B1');
});

it('이전 요청 지연 → 센터 전환 → 새 요청 먼저 완료 → 이전 요청 나중에 완료: 최종 화면은 새 센터 결과만, 로딩도 일찍 꺼지지 않는다', async () => {
  const d: Record<string, ReturnType<typeof deferred>> = { A: deferred(), B: deferred() };
  const s = screen((c) => d[c].promise); await s.mount();
  await s.setCenter('B');                                   // A 요청은 아직 안 끝남
  await act(async () => d.A.resolve(['A-late']));           // 이전(A) 요청이 먼저 도착해도 B 화면의 로딩/데이터를 건드리지 않음
  expect(s.last()).toBe('B:loading');
  await act(async () => d.B.resolve(['B1'])); expect(s.last()).toBe('B:B1');
  expect(s.committed.some((c) => c.startsWith('B:') && c.includes('A-late'))).toBe(false);
});

it('A → B → A 빠른 전환: 중간(B) 응답이 늦게 와도 현재(A) 결과를 덮지 않는다', async () => {
  const calls: Array<{ c: string; d: ReturnType<typeof deferred> }> = [];
  const s = screen((c) => { const d = deferred(); calls.push({ c, d }); return d.promise; }); await s.mount();
  await s.setCenter('B'); await s.setCenter('A');
  await act(async () => calls[2].d.resolve(['A-fresh'])); await act(async () => calls[1].d.resolve(['B-late']));
  expect(s.last()).toBe('A:A-fresh'); expect(s.committed.some((c) => c.includes('B-late'))).toBe(false);
});

it('언마운트 뒤 도착한 응답은 상태를 바꾸지 않는다(경고 없음)', async () => {
  const err = vi.spyOn(console, 'error').mockImplementation(() => {});
  const d = deferred(); const s = screen(() => d.promise); await s.mount(); await s.unmount();
  await act(async () => d.resolve(['late'])); expect(err).not.toHaveBeenCalled();
});

it('실패 → 재시도: 오류 표시 후 reload() 가 로딩 → 성공으로 이어지고 오류가 지워진다', async () => {
  let n = 0; const s = screen(() => (++n === 1 ? Promise.reject(new Error('boom')) : Promise.resolve(['ok']))); await s.mount();
  expect(s.error()).toBe('boom');
  await s.reload(); expect(s.last()).toBe('A:ok'); expect(s.error()).toBe('');
});

it('센터가 없으면(null) 조회하지 않고, 센터가 다시 생기면 조회한다', async () => {
  const f = vi.fn(() => Promise.resolve(['x'])); const s = screen(f); await s.mount(); expect(f).toHaveBeenCalledTimes(1);
  await s.setCenter(null); expect(f).toHaveBeenCalledTimes(1);
  await s.setCenter('C'); expect(f).toHaveBeenCalledTimes(2); expect(s.last()).toBe('C:x');
});
