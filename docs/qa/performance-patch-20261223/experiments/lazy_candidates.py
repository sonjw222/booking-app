#!/usr/bin/env python3
"""지연 로딩 후보 추정(측정 전용, 앱 코드 변경 없음). bundle_analyze.py 와 같은 analyze.data 입력.
각 라우트에서 '사용자 상호작용 뒤에만 렌더되는' 모듈(시트/모달/에디터/날짜선택기 등)과 dompurify 가 차지하는 크기를 읽는다.
이 크기는 '지연 로딩해도 초기 로드에서 빠질 수 있는 상한'이다(이미 다른 경로에서 쓰이면 빠지지 않음). gz 는 모듈 단위 근사치.
사용: python3 lazy_candidates.py <앱 루트> <출력 csv>"""
import json, struct, sys, collections, csv, os
root, outp = sys.argv[1], sys.argv[2]
D = f"{root}/.next/diagnostics/analyze/data"
routes = {"/": "", "/search": "search", "/center/[id]": "center/[id]", "/products": "products", "/reservation": "reservation", "/cart": "cart", "/mypage": "mypage", "/manager": "manager", "/manager/members": "manager/members", "/manager/classes": "manager/classes"}
CAND = ["SheetOverlay.tsx", "CalendarAddSheet.tsx", "MemberAddSheet.tsx", "AlimtalkComposer.tsx", "CenterSelectSheet.tsx", "CenterFilterSheet.tsx", "ConfirmDialog.tsx", "CopyCalendar.tsx", "RichTextEditor.tsx", "ImageViewer.tsx", "DatePicker.tsx", "MonthPicker.tsx", "BankTransferGuide.tsx", "ProductRuleAccordion.tsx", "CatalogSearchFilter.tsx", "MapPreview.tsx", "lib/security.ts", "node_modules/dompurify", "lib/calendarAdd.ts", "lib/calendarEvents.ts", "lib/alimtalk.ts", "lib/adminAssignment.ts"]
def load(p):
    b = open(p, "rb").read(); n = struct.unpack(">I", b[:4])[0]; return json.loads(b[4 : 4 + n])
rows = []
for r, d in routes.items():
    f = f"{D}/analyze.data" if not d else f"{D}/{d}/analyze.data"
    j = load(f); S, P, O = j["sources"], j["chunk_parts"], j["output_files"]
    memo = {}
    def full(i):
        if i in memo: return memo[i]
        parts = []; k = i
        while k is not None: parts.append(S[k]["path"]); k = S[k]["parent_source_index"]
        memo[i] = "".join(reversed(parts)); return memo[i]
    agg = collections.defaultdict(lambda: [0, 0])
    for part in P:
        fn = O[part["output_file_index"]]["filename"]
        if not (fn.startswith("[client-fs]/_next/static/chunks/") and fn.endswith(".js")): continue
        p = full(part["source_index"])
        for c in CAND:
            if c in p: agg[c][0] += part["size"]; agg[c][1] += part["compressed_size"]
    for c, (s, g) in sorted(agg.items(), key=lambda kv: -kv[1][1]): rows.append([r, c, round(s / 1024, 1), round(g / 1024, 1)])
with open(outp, "w", newline="") as f:
    w = csv.writer(f); w.writerow(["route", "module", "rawKB", "gzKB(approx)"]); w.writerows(rows)
tot = collections.defaultdict(lambda: [0, 0])
for r, c, s, g in rows: tot[r][0] += s; tot[r][1] += g
for r, (s, g) in tot.items(): print(f"{r:20s} candidates raw {s:6.1f}KB gz~{g:5.1f}KB")
