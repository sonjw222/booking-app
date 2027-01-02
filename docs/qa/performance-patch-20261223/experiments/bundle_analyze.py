#!/usr/bin/env python3
"""번들 분석(측정 전용). 입력: 일반 production 빌드의 .next/diagnostics/route-bundle-stats.json 과
`next experimental-analyze -o` 가 쓴 .next/diagnostics/analyze/data/analyze.data(모듈 단위 크기, 앱 코드 변경 없음).
사용: python3 bundle_analyze.py <앱 루트(.next 가 있는 곳)> <출력 디렉터리>
크기: raw=압축 전 바이트, gz=gzip -9 로 직접 압축한 파일 크기(Vercel 은 보통 brotli 라 더 작다), 모듈 단위 gz 는 analyze.data 의 compressed_size 근사치."""
import gzip, json, os, struct, sys, csv, collections

root, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
stats = json.load(open(f"{root}/.next/diagnostics/route-bundle-stats.json"))

_gz = {}
def gz(path):
    if path not in _gz:
        d = open(f"{root}/{path}", "rb").read()
        _gz[path] = (len(d), len(gzip.compress(d, 9)))
    return _gz[path]

routes = {s["route"]: s["firstLoadChunkPaths"] for s in stats}
n = len(routes)
cnt = collections.Counter(c for cs in routes.values() for c in set(cs))
common = sorted([c for c, k in cnt.items() if k == n])          # 모든 라우트에 실리는 청크
near = sorted([c for c, k in cnt.items() if k >= 0.9 * n])
sz = lambda cs, i: sum(gz(c)[i] for c in cs)

# ---- 라우트별 표
rows = []
for r, cs in sorted(routes.items()):
    uniq = [c for c in cs if c not in common]
    rows.append({"route": r, "firstLoadChunks": len(cs), "firstLoadRawKB": round(sz(cs, 0) / 1024, 1), "firstLoadGzKB": round(sz(cs, 1) / 1024, 1),
                 "routeOnlyChunks": len(uniq), "routeOnlyRawKB": round(sz(uniq, 0) / 1024, 1), "routeOnlyGzKB": round(sz(uniq, 1) / 1024, 1)})
with open(f"{out}/route_bundles.csv", "w", newline="") as f:
    w = csv.DictWriter(f, fieldnames=list(rows[0])); w.writeheader(); w.writerows(rows)
print(f"routes={n} commonChunks(all routes)={len(common)} raw={sz(common,0)/1024:.1f}KB gz={sz(common,1)/1024:.1f}KB ; >=90% routes: {len(near)} chunks gz={sz(near,1)/1024:.1f}KB")

# ---- analyze.data 파싱 (라우트별 파일: 분석 전용 빌드라 청크 파일명이 일반 빌드와 달라 이름으로 매칭하지 않고, 분석 데이터 안에서 공통/전용을 다시 계산한다)
def load(p):
    b = open(p, "rb").read(); ln = struct.unpack(">I", b[:4])[0]
    return json.loads(b[4 : 4 + ln])
def pkg(p):
    if "node_modules/" in p:
        rest = p.split("node_modules/")[-1].split("/")
        name = "/".join(rest[:2]) if rest[0].startswith("@") else rest[0]
        if name == "next":
            return "next(" + "/".join(rest[2:4]) + ")" if len(rest) > 3 else "next"
        return name
    q = p.replace("[project]/", "", 1) if p.startswith("[project]/") else p
    seg = q.split("/")
    if seg[0] == "app": return "APP:" + "/".join(seg[:3] if len(seg) > 3 else seg[:2])
    if seg[0] == "lib": return "APP:lib"
    return "APP:" + seg[0]
D = f"{root}/.next/diagnostics/analyze/data"
A = {}   # route -> {file: [(path, size, gz)]}
for r in routes:
    f = f"{D}/analyze.data" if r == "/" else f"{D}{r}/analyze.data"
    if not os.path.exists(f): continue
    j = load(f); S, P, O = j["sources"], j["chunk_parts"], j["output_files"]
    paths = {}
    def full(i):
        if i in paths: return paths[i]
        parts = []; k = i
        while k is not None: parts.append(S[k]["path"]); k = S[k]["parent_source_index"]
        paths[i] = "".join(reversed(parts)); return paths[i]
    d = collections.defaultdict(list)
    for part in P:
        fn = O[part["output_file_index"]]["filename"]
        if fn.startswith("[client-fs]/_next/static/chunks/") and fn.endswith(".js"):
            d[fn.rsplit("/", 1)[1]].append((full(part["source_index"]), part["size"], part["compressed_size"]))
    A[r] = d
print(f"analyze data for {len(A)} routes")
common_a = set.intersection(*[set(d) for d in A.values()])
def comp(d, files, key=pkg):
    agg = collections.defaultdict(lambda: [0, 0, 0])
    for f in files:
        for p, s, c in d[f]:
            a = agg[key(p)]; a[0] += s; a[1] += c; a[2] += 1
    return sorted(agg.items(), key=lambda kv: -kv[1][1])
def dump(name, res):
    tot = sum(v[1] for _, v in res) or 1
    with open(f"{out}/{name}.csv", "w", newline="") as f:
        w = csv.writer(f); w.writerow(["group", "rawKB", "moduleGzKB(approx)", "modules", "shareOfGz%"])
        for k, v in res: w.writerow([k, round(v[0] / 1024, 1), round(v[1] / 1024, 1), v[2], round(100 * v[1] / tot, 1)])
    print(f"== {name} (raw {sum(v[0] for _,v in res)/1024:.1f}KB, module-gz sum {tot/1024:.1f}KB)")
    for k, v in res[:16]: print(f"  {k:44s} raw {v[0]/1024:7.1f}KB  gz~{v[1]/1024:6.1f}KB  {100*v[1]/tot:4.1f}%  mods={v[2]}")
any_r = next(iter(A))
# 실제 일반 빌드의 공통 청크(13개, 합계 gz 234KB)에 분석 빌드 청크를 "원본 크기 최근접(2% 이내)"으로 짝지어 모듈 구성을 귀속하고, 모듈 gz 근사치는 실제 청크 gz 에 비례 환산한다.
asz = {c: sum(x[1] for x in A[any_r][c]) for c in common_a}
used, attributed = set(), []
for c in sorted(common, key=lambda c: -gz(c)[0]):
    R = gz(c)[0]
    cand = sorted((abs(asz[a] - R) / R, a) for a in asz if a not in used and not any("polyfill-nomodule" in x[0] for x in A[any_r][a]))
    if cand and cand[0][0] < 0.03:
        used.add(cand[0][1]); attributed.append((c, cand[0][1], cand[0][0]))
    else: attributed.append((c, None, None))
print("real common chunk -> analyze chunk match:", [(c.split('/')[-1], a, None if d is None else round(d, 4)) for c, a, d in attributed])
agg = collections.defaultdict(lambda: [0.0, 0.0]); aggm = collections.defaultdict(lambda: [0.0, 0.0])
for c, a, _ in attributed:
    if a is None: agg["(unmatched real chunk)"][1] += gz(c)[1]; agg["(unmatched real chunk)"][0] += gz(c)[0]; continue
    tot = sum(x[2] for x in A[any_r][a]) or 1
    for p, sraw, sgz in A[any_r][a]:
        k = pkg(p); agg[k][0] += sraw; agg[k][1] += gz(c)[1] * sgz / tot
        k2 = p.replace("[project]/[project]/", "").replace("[project]/", ""); aggm[k2][0] += sraw; aggm[k2][1] += gz(c)[1] * sgz / tot
for name, ag in (("common_attributed_by_package", agg), ("common_attributed_by_module", aggm)):
    rows2 = sorted(ag.items(), key=lambda kv: -kv[1][1])
    with open(f"{out}/{name}.csv", "w", newline="") as f:
        w = csv.writer(f); w.writerow(["group", "rawKB", "scaledGzKB", "shareOfCommonGz%"])
        T = sum(v[1] for _, v in rows2)
        for k, v in rows2[:150]: w.writerow([k, round(v[0] / 1024, 1), round(v[1] / 1024, 1), round(100 * v[1] / T, 1)])
    print("==", name, f"(scaled gz total {sum(v[1] for _,v in rows2)/1024:.1f}KB)")
    for k, v in rows2[:22]: print(f"  {k:70s} raw {v[0]/1024:7.1f}KB scaled-gz {v[1]/1024:6.1f}KB")

print(f"common client chunks in analyze build: {len(common_a)}")
dump("common_chunks_by_package", comp(A[any_r], common_a))
def modkey(p): return p.replace("[project]/[project]/", "").replace("[project]/", "")
dump("common_chunks_by_module", comp(A[any_r], common_a, key=modkey)[:80])
TARGET = ["/", "/search", "/center/[id]", "/products", "/reservation", "/cart", "/mypage", "/manager", "/manager/members", "/manager/classes", "/center/[id]/class/[classId]"]
for r in [x for x in A if x in TARGET]:
    uniq = [c for c in A[r] if c not in common_a]
    res = comp(A[r], uniq, key=modkey)
    with open(f"{out}/_modules_" + r.strip("/").replace("/", "_").replace("[", "").replace("]", "") + ".csv" if r != "/" else f"{out}/_modules_home.csv", "w", newline="") as f:
        w = csv.writer(f); w.writerow(["module", "rawKB", "moduleGzKB(approx)"])
        for k, v in res[:25]: w.writerow([k, round(v[0] / 1024, 1), round(v[1] / 1024, 1)])
with open(f"{out}/common_chunks.csv", "w", newline="") as f:
    w = csv.writer(f); w.writerow(["chunk(analyze build name)", "rawKB", "moduleGzKB", "top groups"])
    for c in sorted(common_a):
        top = comp(A[any_r], [c])[:4]
        w.writerow([c, round(sum(x[1] for x in A[any_r][c]) / 1024, 1), round(sum(x[2] for x in A[any_r][c]) / 1024, 1), "; ".join(f"{k}:{v[1]/1024:.1f}" for k, v in top)])

# 중복 모듈: 한 라우트의 클라이언트 청크 안에서 같은 모듈 경로가 둘 이상의 청크에 실리는 경우(라우트별 최대값)
dup_all = {}
for r, d in A.items():
    where = collections.defaultdict(list)
    for fn, parts in d.items():
        for p, s, c in parts: where[p].append((fn, s, c))
    for p, v in where.items():
        if len(v) > 1: dup_all.setdefault(p, []).append((r, v))
with open(f"{out}/duplicate_modules.csv", "w", newline="") as f:
    w = csv.writer(f); w.writerow(["module", "routesAffected", "copiesMax", "wastedRawKBmax", "wastedGzKBmax(approx)"])
    for p, rv in sorted(dup_all.items(), key=lambda kv: -max(sum(x[2] for x in v[1:]) for _, v in kv[1])):
        w.writerow([p, len(rv), max(len(v) for _, v in rv), round(max(sum(x[1] for x in v[1:]) for _, v in rv) / 1024, 1), round(max(sum(x[2] for x in v[1:]) for _, v in rv) / 1024, 1)])
print(f"modules duplicated across client chunks within a route: {len(dup_all)}")

with open(f"{out}/route_only_packages.csv", "w", newline="") as f:
    w = csv.writer(f); w.writerow(["route", "routeOnlyRawKB", "routeOnlyModuleGzKB", "group", "rawKB", "moduleGzKB(approx)"])
    for r, d in A.items():
        uniq = [c for c in d if c not in common_a]
        res = comp(d, uniq)
        tr, tg = sum(v[0] for _, v in res) / 1024, sum(v[1] for _, v in res) / 1024
        for k, v in res[:12]: w.writerow([r, round(tr, 1), round(tg, 1), k, round(v[0] / 1024, 1), round(v[1] / 1024, 1)])
want = ["/", "/search", "/center/[id]", "/products", "/reservation", "/cart", "/mypage", "/manager", "/manager/members", "/manager/classes"]
print("route-only top groups for target routes:")
for r in want:
    if r in A:
        uniq = [c for c in A[r] if c not in common_a]
        res = comp(A[r], uniq)
        print(f"  {r}: rawKB={sum(v[0] for _,v in res)/1024:.0f} gz~{sum(v[1] for _,v in res)/1024:.0f}", [f"{k}:{v[1]/1024:.1f}" for k, v in res[:6]])
json.dump({"commonRealGzKB": round(sz(common, 1) / 1024, 1), "commonRealRawKB": round(sz(common, 0) / 1024, 1), "commonChunksReal": len(common), "routes": n}, open(f"{out}/summary.json", "w"), indent=1)
