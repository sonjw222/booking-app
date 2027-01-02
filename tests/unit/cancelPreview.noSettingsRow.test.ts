import { expect, it, vi } from 'vitest';

// 운영 설정을 한 번도 저장하지 않은 센터(center_settings 행 없음)에서도 회원이 예약을 취소할 수 있어야 한다.
const future = (hours: number) => new Date(Date.now() + hours * 3600_000).toISOString();
vi.mock('../../lib/supabaseClient', () => ({
  supabase: {
    from: (table: string) => {
      const row = table === 'reservations'
        ? { data: { created_at: future(-1), classes: { center_id: 'c', start_time: future(48), class_format: 'group', cancel_deadline_min: 60, allow_cancel: true } }, error: null }
        : { data: null, error: null };
      const chain = { select: () => chain, eq: () => chain, single: async () => row, maybeSingle: async () => row };
      return chain;
    },
  },
}));

it('설정 행이 없으면 기본값으로 취소 안내를 만든다', async () => {
  const { fetchCancellationNotice } = await import('../../lib/cancelPreview');
  await expect(fetchCancellationNotice('r')).resolves.toContain('무료 취소');
});
