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
  assert.deepEqual([...c.anonOrPublicExecutableSecdef].sort(), ["anonfn()", "open()"]);
});
test("보고서에 종류별 표가 나온다", () => {
  const md = render(compare([R("table", "a", "x")], []));
  assert.match(md, /\| table \| 1 \| 0 \| 0 \|/);
});

// 2027-01-02: 요구된 변경 종류별 검출(함수 본문·RLS 정책·GRANT·SECURITY DEFINER·search_path·트리거·제약) + 출력에 값(행 데이터)이 새지 않음
const kinds = [
  ["함수 본문", [R("function", "f()", fnVal({ src: "aaa" }))], [R("function", "f()", fnVal({ src: "bbb" }))], "function"],
  ["SECURITY DEFINER", [R("function", "f()", fnVal({ secdef: "true" }))], [R("function", "f()", fnVal({ secdef: "false" }))], "function"],
  ["search_path", [R("function", "f()", fnVal({ cfg: "{search_path=public}" }))], [R("function", "f()", fnVal({ cfg: "NULL" }))], "function"],
  ["함수 ACL", [R("function", "f()", fnVal({ acl: "{postgres=X/postgres}" }))], [R("function", "f()", fnVal({ acl: "{postgres=X/postgres,anon=X/postgres}" }))], "function"],
  ["RLS 정책", [R("policy", "t.p", "cmd=SELECT|qual=(a = 1)")], [R("policy", "t.p", "cmd=SELECT|qual=(true)")], "policy"],
  ["테이블 GRANT", [R("table_grant", "t.anon", "SELECT")], [R("table_grant", "t.anon", "SELECT,INSERT")], "table_grant"],
  ["트리거", [R("trigger", "t.trg", "BEFORE INSERT")], [R("trigger", "t.trg", "AFTER INSERT")], "trigger"],
  ["제약조건", [R("constraint", "t.c", "CHECK (a > 0)")], [R("constraint", "t.c", "CHECK (a >= 0)")], "constraint"],
];
for (const [name, prod, base, kind] of kinds) {
  test(`변경 종류 검출: ${name}`, () => {
    const r = compare(prod, base);
    assert.equal(r.changed.fresh.length, 1, name);
    assert.ok(r.changed.fresh[0].startsWith(kind + "\u0000"), name);
  });
}
test("보고서 출력에 값(본문·정책식)이 아니라 키만 나온다 — 행 데이터·비밀 유출 방지", () => {
  const secret = "SECRET_BODY_MARKER_12345";
  const out = render(compare([R("function", "f()", fnVal({ src: secret }))], [R("function", "f()", fnVal({ src: "other" }))]));
  assert.ok(!out.includes(secret), "값이 보고서에 출력되면 안 된다");
  assert.ok(out.includes("f()"));
});
