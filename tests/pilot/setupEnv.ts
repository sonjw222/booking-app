// 대상은 항상 로컬 격리 게이트웨이다 — .env 파일을 읽지 않고 여기서 덮어쓴다(운영/공유 DEV 로 향할 수 없게).
import { ANON_KEY, SUPABASE_URL } from "../../scripts/pilot-qa/env.mjs";

process.env.NEXT_PUBLIC_SUPABASE_URL = SUPABASE_URL;
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = ANON_KEY;
