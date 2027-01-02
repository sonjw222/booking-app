import json,glob,statistics as st,collections
by={}
for f in sorted(glob.glob('../logs/raw/prefetch-*.json')):
    d=json.load(open(f)); k=(d['rows'][0]['variant']+('-click%d'%d['rows'][0].get('clickIdx',0) if d['rows'][0].get('clickIdx',0) else ''),d['rows'][0]['slow']); by[k]=d['rows']   # 같은 variant/profile은 최신 파일 우선
order=['off','top1','top3','top3-click3','top1full','intent']
def m(rows,key): v=[r[key] for r in rows]; return f"{st.median(v):g} ({min(v):g}–{max(v):g})"
print("variant,profile,runs,click_to_url_ms,click_to_content_ms,click_to_cta_ms,preclick_requests,preclick_KB,preclick_rsc_requests,preclick_js_requests,extra_requests_after_query_change,requests_after_click,KB_after_click,api_after_click")
for slow in (False,True):
    for v in order:
        rows=by.get((v,slow))
        if not rows: print(f"{v},{'slow' if slow else 'fast'},NOT MEASURED"); continue
        print(",".join([v,'slow' if slow else 'fast',str(len(rows))]+[f'"{m(rows,k)}"' for k in ['clickToUrlMs','clickToContentMs','clickToCtaMs','preClickRequests','preClickKB','preClickRsc','preClickJs','extraRequestsAfterQueryChange','requestsAfterClick','kbAfterClick','apiAfterClick']]))
