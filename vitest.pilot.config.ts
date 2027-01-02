import { defineConfig } from "vitest/config";

// 파일럿 QA 시나리오(tests/pilot) 전용 — 격리 스택(scripts/pilot-qa/stack.sh up)에서만 돈다.
// 앱의 lib/*.ts 를 그대로 호출하고, RLS/RPC 는 실제 PostgreSQL 17 + PostgREST 가 판정한다.
export default defineConfig({
  test: {
    include: ["tests/pilot/**/*.pilot.ts"],
    environment: "node",
    globalSetup: ["tests/pilot/globalSetup.ts"],
    setupFiles: ["tests/pilot/setupEnv.ts"],
    testTimeout: 60_000,
    hookTimeout: 180_000,
    fileParallelism: false,
    sequence: { concurrent: false },
  },
});
