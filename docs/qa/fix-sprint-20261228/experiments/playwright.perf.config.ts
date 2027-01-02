import { defineConfig } from "@playwright/test";

// 성능 감사 전용 설정 — 제품 코드/기존 playwright 설정을 건드리지 않는다.
// 서버는 직접 띄운다(README: METHODOLOGY.md §재현). 기본 포트 3417, 가짜 Supabase URL로 빌드된 production 서버.
export default defineConfig({
  testDir: ".",
  testMatch: /.*\.perf\.ts/,
  fullyParallel: false,
  workers: 1,
  timeout: 15 * 60_000,
  reporter: [["list"]],
  use: { baseURL: `http://localhost:${process.env.PERF_PORT ?? 3417}` },
});
