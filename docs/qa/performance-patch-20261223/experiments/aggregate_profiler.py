#!/usr/bin/env python3
"""logs/raw/profiler-*.json, httpcache-*.json → CSV(중앙값/최소-최대). 사용: python3 aggregate_profiler.py <raw 디렉터리> <출력 디렉터리>
같은 mode 의 파일이 여러 개면 meta.port 별로 가장 최근 것만 쓴다(--all 로 전부)."""
import csv, glob, json, os, statistics as st, sys, collections

raw, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)

def latest(prefix):
    """같은 port 의 파일이 여럿이면 합친다: (screen, scale, run) 키 기준으로 더 나중 파일이 앞선 파일을 덮어쓴다(일부 화면만 재측정한 경우)."""
    best = {}
    for f in sorted(glob.glob(f"{raw}/{prefix}-*.json")):
        d = json.load(open(f)); port = d["meta"].get("port", d["meta"].get("appPort", "?"))
        if port in best and isinstance(d["results"], list) and d["results"] and "screen" in d["results"][0] and "scale" in d["results"][0]:
            merged = {(r["screen"], r["scale"], r["run"]): r for r in best[port][1]["results"]}
            for r in d["results"]: merged[(r["screen"], r["scale"], r["run"])] = r
            d["results"] = list(merged.values())
        best[port] = (f, d)
    return best

def med(xs): return st.median(xs) if xs else float("nan")
def rng(xs): return f"{min(xs):g}-{max(xs):g}" if xs else ""
def cell(xs, nd=1):
    xs = [x for x in xs if x is not None]
    return f"{round(med(xs), nd):g} ({rng([round(x, nd) for x in xs])})" if xs else ""

# ---------- base / scale (런 단위 → 화면 단위)
for kind in ("base", "scale"):
    for port, (f, d) in latest(f"profiler-{kind}").items():
        res = d["results"]; tag = "profiling-build" if str(port) == "3441" else "normal-build"
        groups = collections.defaultdict(list)
        for r in res: groups[(r["screen"], r["scale"])].append(r)
        with open(f"{out}/{kind}_load_{tag}.csv", "w", newline="") as fh:
            w = csv.writer(fh); w.writerow(["screen", "N", "runs", "commits", "renderMs(sum of commit actualDuration)", "scriptMs(CDP)", "taskMs(CDP)", "layoutMs", "recalcStyleMs", "longTasks>50ms(count)", "longTaskBlockingMs", "supabaseRequests", "domNodes", "heapMB", "jsKB(decoded)"])
            for (screen, n), rs in groups.items():
                L = [r["load"] for r in rs]
                w.writerow([screen, n, len(rs), cell([x["commits"] for x in L], 0), cell([x["renderMs"] for x in L]), cell([x["script"] for x in L], 0), cell([x["task"] for x in L], 0), cell([x["layout"] for x in L], 0), cell([x["recalc"] for x in L], 0),
                            cell([x["longTasks"] for x in L], 0), cell([x["longBlockingMs"] for x in L], 0), cell([x["requests"] for x in L], 0), cell([x["domNodes"] for x in L], 0), cell([x["heapMB"] for x in L]), cell([x["bytesJs"] for x in L], 0)])
        with open(f"{out}/{kind}_steps_{tag}.csv", "w", newline="") as fh:
            w = csv.writer(fh); w.writerow(["screen", "N", "step", "okRuns/runs", "commits", "renderMs", "maxSingleCommitMs", "longTasks", "longTaskBlockingMs", "supabaseRequests", "wallMs(action start to last React commit; typing steps include the 120ms/char keystroke delay; 0 when no commit)"])
            for (screen, n), rs in groups.items():
                names = [s["name"] for s in rs[0]["steps"]]
                for i, name in enumerate(names):
                    ss = [r["steps"][i] for r in rs if i < len(r["steps"])]
                    ok = [s for s in ss if s["ok"]]
                    w.writerow([screen, n, name, f"{len(ok)}/{len(ss)}", cell([s["commits"] for s in ok], 0), cell([s["renderMs"] for s in ok]), cell([s["maxCommitMs"] for s in ok]), cell([s["longTasks"] for s in ok], 0), cell([s["longBlockingMs"] for s in ok], 0), cell([s["requests"] for s in ok], 0), cell([s["wallMs"] for s in ok], 0)])
        print("wrote", kind, tag, f, len(res), "runs")

# ---------- nav
for port, (f, d) in latest("profiler-nav").items():
    groups = collections.defaultdict(list)
    for r in d["results"]: groups[r["scenario"]].append(r)
    with open(f"{out}/nav_refetch.csv", "w", newline="") as fh:
        w = csv.writer(fh); w.writerow(["scenario", "runs", "supabaseRequests", "commits", "requests(most common run)"])
        for sc, rs in groups.items():
            c = collections.Counter(tuple(sorted(r["detail"])) for r in rs).most_common(1)[0][0]
            w.writerow([sc, len(rs), cell([r["requests"] for r in rs], 0), cell([r["commits"] for r in rs], 0), " | ".join(c)[:400]])
    print("wrote nav", f)

# ---------- parse
for port, (f, d) in latest("profiler-parse").items():
    groups = collections.defaultdict(list)
    for r in d["results"]: groups[r["screen"]].append(r)
    with open(f"{out}/parse_exec.csv", "w", newline="") as fh:
        w = csv.writer(fh); w.writerow(["screen", "runs", "v8.compile main(ms)", "EvaluateScript(ms)", "FunctionCall(ms)", "v8.parseOnBackground(ms)"])
        for sc, rs in groups.items(): w.writerow([sc, len(rs), cell([r["compileMs"] for r in rs]), cell([r["evalMs"] for r in rs]), cell([r["scriptMs"] for r in rs]), cell([r["parseBgMs"] for r in rs])])
    print("wrote parse", f)

# ---------- http cache
for port, (f, d) in latest("httpcache").items():
    groups = collections.defaultdict(list)
    for r in d["results"]: groups[(r["screen"], r["visit"])].append(r["v"])
    with open(f"{out}/httpcache_revisit.csv", "w", newline="") as fh:
        w = csv.writer(fh); w.writerow(["screen", "visit", "runs", "FCP ms", "LCP ms", "load ms", "settled ms", "jsRequests", "jsServedFromCache(transferSize=0)", "jsTransferKB", "supabaseRequests", "longTaskBlockingMs"])
        for (sc, v), xs in groups.items():
            w.writerow([sc, v, len(xs), cell([x["fcp"] for x in xs], 0), cell([x["lcp"] for x in xs], 0), cell([x["load"] for x in xs], 0), cell([x["settled"] for x in xs], 0), cell([x["jsRequests"] for x in xs], 0), cell([x["jsFromCache"] for x in xs], 0), cell([x["jsTransferKB"] for x in xs]), cell([x["supabaseRequests"] for x in xs], 0), cell([x["longBlock"] for x in xs], 0)])
    print("wrote httpcache", f)
