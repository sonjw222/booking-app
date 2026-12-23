import { defineConfig } from "vitest/config";
export default defineConfig({ test: { include: ["perf002.verify.ts"], root: __dirname, environment: "node", env: { NEXT_PUBLIC_SUPABASE_URL: "https://perf002.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "perf002-anon" } } });
