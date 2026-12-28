import { defineConfig } from "vitest/config";
// 격리 Docker PostgreSQL(독립 연결 N개)에서 동시성을 검증하는 테스트. 기본 `npm test`에는 포함되지 않는다.
// 실행: npx vitest run --config vitest.realpg.config.ts  (Docker 필요 — 테스트가 고유 이름/동적 포트로 컨테이너를 직접 띄우고 끝나면 제거한다)
export default defineConfig({ test: { include: ["tests/sql/real-pg/**/*.realpg.test.ts"], environment: "node", testTimeout: 120_000, hookTimeout: 180_000, fileParallelism: false } });
