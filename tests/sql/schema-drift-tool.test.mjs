// 스키마 드리프트 도구 단위 테스트 (DB 불필요 — 합성 스냅샷).
import { test } from "node:test";
import assert from "node:assert/strict";
import { compare, render } from "../../scripts/schema-drift/compare.mjs";
import { securityChecks } from "../../scripts/schema-drift/checks.mjs";

const R = (k, key, val) => ({ k, key, val });
const fnVal = (o = {}) => `secdef=${o.secdef ?? "true"}|cfg=${o.cfg ?? "{search_path=public}"}|owner=postgres|vol=v|ret=void|acl=${o.acl ?? "{postgres=X/postgres}"}|src=${o.src ?? "aaa"}`;

test("동일하면 차이 0", () => {
  const rows = [R("table", "a", "rls=true"), R("function", "f()", fnVal())];
  const r = compare(rows, rows);
  assert.equal(r.prodOnly.fresh.length + r.baseOnly.fresh.length + r.changed.fresh.length, 0);
});
test("운영에만/baseline에만/정의 상이를 구분한다", () => {
  const prod = [R("table", "a", "x"), R("table", "b", "x"), R("function", "f()", fnVal({ src: "new" }))];
  const base = [R("table", "a", "x"), R("table", "c", "x"), R("function", "f()", fnVal({ src: "old" }))];
  const r = compare(prod, base);
  assert.deepEqual(r.prodOnly.fresh.map((x) => x.split("\u0000")[1]), ["b"]);
  assert.deepEqual(r.baseOnly.fresh.map((x) => x.split("\u0000")[1]), ["c"]);
  assert.deepEqual(r.changed.fresh.map((x) => x.split("\u0000")[1]), ["f()"]);
});
test("알려진 차이는 '새 차이'에서 분리된다", () => {
  const r = compare([R("extension", "pg_cron", "1")], [], { extension: ["pg_cron"] });
  assert.equal(r.prodOnly.fresh.length, 0);
  assert.equal(r.prodOnly.known.length, 1);
});
test("ACL 나열 순서·public. 접두·공백은 차이로 보지 않는다", () => {
  const a = [R("function", "f()", fnVal({ acl: "{=X/postgres,postgres=X/postgres}" })), R("policy", "public.t.p", "q=(public.f() = 1)")];
  const b = [R("function", "f()", fnVal({ acl: "{postgres=X/postgres,=X/postgres}" })), R("policy", "public.t.p", "q=(f()  =  1)")];
  const r = compare(a, b);
  assert.equal(r.changed.fresh.length, 0);
});
test("ACL NULL(기본)과 '소유자+PUBLIC 실행'은 같다", () => {
  const r = compare([R("function", "f()", fnVal({ acl: "" }))], [R("function", "f()", fnVal({ acl: "{=X/postgres,postgres=X/postgres}" }))]);
  assert.equal(r.changed.fresh.length, 0);
});
test("실제 권한 차이(anon 실행 추가)는 잡는다", () => {
  const r = compare([R("function", "f()", fnVal({ acl: "{postgres=X/postgres}" }))], [R("function", "f()", fnVal({ acl: "{postgres=X/postgres,anon=X/postgres}" }))]);
  assert.equal(r.changed.fresh.length, 1);
});
test("보안 점검: search_path 미고정 SECURITY DEFINER / anon 쓰기 / 공개 실행", () => {
  const rows = [
    R("function", "bad()", fnVal({ cfg: "" })),
    R("function", "ok()", fnVal()),
    R("function", "open()", fnVal({ acl: "" })),
    R("function", "anonfn()", fnVal({ acl: "{postgres=X/postgres,anon=X/postgres}" })),
    R("table_grant", "t.anon", "INSERT,SELECT"),
    R("table_grant", "u.anon", "SELECT"),
  ];
  const c = securityChecks(rows);
  assert.deepEqual(c.secdefNoPath, ["bad()"]);
  assert.deepEqual(c.anonWrites.map((x) => x.split(":")[0]), ["t.anon"]);
  assert.deepEqual([...c.anonOrPublicExecutableSecdef].sort(), ["anonfn()", "bad()", "open()"]);
});
test("보고서에 종류별 표가 나온다", () => {
  const md = render(compare([R("table", "a", "x")], []));
  assert.match(md, /\| table \| 1 \| 0 \| 0 \|/);
});
