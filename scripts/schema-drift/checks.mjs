// 스냅샷 하나만으로 하는 보안 점검 (DB 접속 불필요).
//  1) search_path 미고정 SECURITY DEFINER  2) anon 쓰기류 테이블 GRANT  3) anon/PUBLIC 실행 가능 SECURITY DEFINER 함수(목록)
export function securityChecks(rows) {
  const fn = rows.filter((r) => r.k === "function");
  const attr = (v, k) => new RegExp(`(?:^|\\|)${k}=([^|]*)`).exec(v)?.[1] ?? "";
  const secdefNoPath = fn.filter((r) => attr(r.val, "secdef") === "true" && !/search_path=/.test(attr(r.val, "cfg"))).map((r) => r.key);
  const anonWrites = rows
    .filter((r) => r.k === "table_grant" && r.key.endsWith(".anon") && /INSERT|UPDATE|DELETE|TRUNCATE/.test(r.val))
    .map((r) => `${r.key}: ${r.val}`);
  const execOpen = fn
    .filter((r) => {
      if (attr(r.val, "secdef") !== "true") return false;
      const acl = r.val.match(/\|acl=(.*?)\|src=/)?.[1] ?? "";
      return acl === "" || /(?:^|[{,])=X\//.test(acl) || /(?:^|[{,])anon=X\//.test(acl); // NULL(기본: PUBLIC 실행) / 명시 PUBLIC / anon
    })
    .map((r) => r.key);
  return { secdefNoPath, anonWrites, anonOrPublicExecutableSecdef: execOpen };
}
export function renderChecks(c) {
  const L = ["## 보안 점검(스냅샷 기준)"];
  L.push(`- search_path 미고정 SECURITY DEFINER: **${c.secdefNoPath.length}**${c.secdefNoPath.length ? " — " + c.secdefNoPath.slice(0, 10).join(", ") : ""}`);
  L.push(`- anon 쓰기류(INSERT/UPDATE/DELETE/TRUNCATE) 테이블 GRANT: **${c.anonWrites.length}**${c.anonWrites.length ? " — " + c.anonWrites.slice(0, 10).join("; ") : ""}`);
  L.push(`- anon/PUBLIC 실행 가능한 SECURITY DEFINER 함수: **${c.anonOrPublicExecutableSecdef.length}** (검토 목록 — 의도된 공개 RPC 인지 확인)`);
  return L.join("\n");
}
