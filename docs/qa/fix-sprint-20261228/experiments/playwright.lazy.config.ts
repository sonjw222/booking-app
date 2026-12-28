import { defineConfig } from "@playwright/test";
// G-3 측정 전용. 서버는 직접 띄운다(before: PORT_BEFORE, after: PORT_AFTER).
export default defineConfig({
  testDir: ".", testMatch: /.*\.lazy\.ts/, fullyParallel: false, workers: 1,
  timeout: 30 * 60_000, reporter: [["list"]],
});
