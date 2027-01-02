import { chromium } from "playwright";
import sharp from "sharp";
import fs from "node:fs";
// 실행: ICON_WORK=<작업 폴더> node <이 파일>  ($ICON_WORK/icons/{orig,q95}/*.png 를 미리 준비. 저장소 루트에서 playwright·sharp 를 resolve)
const S=process.env.ICON_WORK;
const names=["ballet","boxing","golf","pilates","rhythm","skate","swim","tennis","yoga"];
const themes={light:{ink:"#0A2545",surface:"#ffffff",line:"#dfe5ec",bg:"#f4f6f9"},dark:{ink:"#B8D0E5",surface:"#16202e",line:"#2a384a",bg:"#0d141d"}};
function html(dir,th,sizes){ const t=themes[th]; let n=0; const cell=(nm,sz)=>{const id="i"+(n++);return `<svg width="${sz}" height="${sz}" viewBox="0 0 160 160" style="display:block;color:${t.ink};border-radius:50%"><defs><clipPath id="${id}c"><circle cx="80" cy="80" r="72"/></clipPath><filter id="${id}f" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -.283 -.954 -.096 0 1.2" result="coverage"/><feComposite in="coverage" in2="SourceAlpha" operator="in" result="silhouette"/><feFlood flood-color="currentColor"/><feComposite in2="silhouette" operator="in"/></filter></defs><circle cx="80" cy="80" r="79" fill="${t.surface}" stroke="${t.line}" stroke-width="1"/><g clip-path="url(#${id}c)"><image href="file://${S}/icons/${dir}/${nm}.png" width="160" height="160" filter="url(#${id}f)"/></g></svg>`};
 return `<body style="margin:0;background:${t.bg}"><div style="display:flex;flex-wrap:wrap;gap:10px;padding:10px;width:760px">${sizes.flatMap(sz=>names.map(nm=>cell(nm,sz))).join("")}</div></body>`; }
const b=await chromium.launch(); const rows=[];
for (const dpr of [1,2,3]) for (const th of ["light","dark"]) {
  const shots={};
  for (const dir of ["orig","q95"]) {
    const ctx=await b.newContext({deviceScaleFactor:dpr,viewport:{width:780,height:420}}); const p=await ctx.newPage();
    fs.writeFileSync(`${S}/icons/${dir}_${th}.html`,html(dir,th,[26,52,58,68]));
    await p.goto(`file://${S}/icons/${dir}_${th}.html`); await p.waitForTimeout(400);
    shots[dir]=await p.screenshot({fullPage:true}); await ctx.close();
  }
  const A=await sharp(shots.orig).removeAlpha().raw().toBuffer({resolveWithObject:true}); const B=await sharp(shots.q95).removeAlpha().raw().toBuffer();
  let max=0,cnt=0,sum=0; const n=A.data.length/3;
  for(let i=0;i<n;i++){ const d=Math.max(Math.abs(A.data[i*3]-B[i*3]),Math.abs(A.data[i*3+1]-B[i*3+1]),Math.abs(A.data[i*3+2]-B[i*3+2])); if(d>max)max=d; if(d>16)cnt++; sum+=d; }
  rows.push({dpr,theme:th,px:n,maxChannelDiff:max,pixelsOver16:cnt,meanDiff:+(sum/n).toFixed(4)});
  fs.writeFileSync(`${S}/icons/shot_orig_${th}_${dpr}x.png`,shots.orig); fs.writeFileSync(`${S}/icons/shot_q95_${th}_${dpr}x.png`,shots.q95);
}
await b.close(); console.log(JSON.stringify(rows,null,0).replace(/},/g,"},\n"));
