// 카테고리 아이콘 최적화 후보 생성 + 화질 비교. 저장소 루트에서 실행: node docs/qa/fix-sprint-20261228/category-icons/tools/build_and_compare.mjs
// 필요: sharp (Next.js 가 이미 의존. 신규 의존성 없음).
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const SRC = "public/icons/categories";
const OUT = "docs/qa/fix-sprint-20261228/category-icons";
const CAND = `${OUT}/candidates`;
const NAMES = fs.readdirSync(SRC).filter(f => f.endsWith(".png")).sort().map(f => f.replace(".png", ""));
const THEMES = { light: { surface: [0xF2,0xF2,0xF0], ink: [0x0A,0x25,0x45] }, dark: { surface: [0x23,0x24,0x29], ink: [0xB8,0xD0,0xE5] } };

// 후보 정의 (파일명/확장자는 원본과 동일하게 유지 → 코드 변경 없이 교체 가능)
const VARIANTS = {
  "lossless":       b => sharp(b).png({ compressionLevel: 9, adaptiveFiltering: true, palette: false }),
  "lossless-trim-corners": async b => { // 원형 clip(r=72)+optics 이동(최대 10px)+scale≥.96 으로 절대 보이지 않는 반경 90px 밖 화소를 투명 처리
      const { data, info } = await sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      for (let y = 0; y < 160; y++) for (let x = 0; x < 160; x++) if (Math.hypot(x+.5-80, y+.5-80) > 90) { const i = (y*160+x)*4; data[i] = data[i+1] = data[i+2] = data[i+3] = 0; }
      return sharp(data, { raw: info }).png({ compressionLevel: 9, adaptiveFiltering: true, palette: false }); },
  "palette-q100":   b => sharp(b).png({ palette: true, quality: 100, effort: 10, compressionLevel: 9, colours: 256, dither: 1.0 }),
  "palette-q95":    b => sharp(b).png({ palette: true, quality: 95,  effort: 10, compressionLevel: 9, colours: 256, dither: 1.0 }),
  "palette-q90":    b => sharp(b).png({ palette: true, quality: 90,  effort: 10, compressionLevel: 9, colours: 256, dither: 1.0 }),
  "palette-q95-trim": async b => {
      const { data, info } = await sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      for (let y = 0; y < 160; y++) for (let x = 0; x < 160; x++) if (Math.hypot(x+.5-80, y+.5-80) > 90) { const i = (y*160+x)*4; data[i] = data[i+1] = data[i+2] = data[i+3] = 0; }
      return sharp(data, { raw: info }).png({ palette: true, quality: 95, effort: 10, compressionLevel: 9, colours: 256, dither: 1.0 }); },
};

const raw = async buf => { const r = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return r; };
const clamp = (v, a=0, b=1) => Math.min(b, Math.max(a, v));
const s2l = c => { c /= 255; return c <= 0.04045 ? c/12.92 : ((c+0.055)/1.055) ** 2.4; };
function lab(r, g, b) {
  const R = s2l(r), G = s2l(g), B = s2l(b);
  let x = (0.4124*R + 0.3576*G + 0.1805*B)/0.95047, y = 0.2126*R + 0.7152*G + 0.0722*B, z = (0.0193*R + 0.1192*G + 0.9505*B)/1.08883;
  const f = t => t > 0.008856 ? Math.cbrt(t) : 7.787*t + 16/116;
  x = f(x); y = f(y); z = f(z); return [116*y - 16, 500*(x - y), 200*(y - z)];
}
// 앱의 실제 렌더 경로(categoryIcons.tsx SVG filter + 원형 clip r=72, 표면색 배경)를 160px 에서 재현
function render(data, theme) {
  const W = 160, out = Buffer.alloc(W*W*3), cov = new Float32Array(W*W);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const i = (y*W + x)*4, p = y*W + x;
    const R = data[i]/255, G = data[i+1]/255, B = data[i+2]/255, A = data[i+3]/255;
    const c = clamp(-.283*R - .954*G - .096*B + 1.2) * A; // coverage*alpha
    const inside = (x+.5-80)**2 + (y+.5-80)**2 <= 72*72 ? 1 : 0;
    const a = c * inside; cov[p] = a;
    for (let k = 0; k < 3; k++) out[p*3+k] = Math.round(theme.ink[k]*a + theme.surface[k]*(1-a));
  }
  return { rgb: out, cov };
}
async function scaled(rgb, w) { return sharp(rgb, { raw: { width: 160, height: 160, channels: 3 } }).resize(w, w, { kernel: "lanczos3" }).raw().toBuffer(); }
function metrics(a, b, w) { // a,b: RGB raw w×w
  let se = 0, n = w*w, maxDE = 0, sumDE = 0; const des = new Float32Array(n);
  const La = new Float32Array(n), Lb = new Float32Array(n);
  for (let p = 0; p < n; p++) {
    for (let k = 0; k < 3; k++) { const d = a[p*3+k] - b[p*3+k]; se += d*d; }
    const A = lab(a[p*3], a[p*3+1], a[p*3+2]), B = lab(b[p*3], b[p*3+1], b[p*3+2]);
    const de = Math.hypot(A[0]-B[0], A[1]-B[1], A[2]-B[2]); des[p] = de; sumDE += de; if (de > maxDE) maxDE = de;
    La[p] = A[0]; Lb[p] = B[0];
  }
  // SSIM (루마 L*, 7x7 균등 윈도, 스트라이드 1, L=100)
  const C1 = (0.01*100)**2, C2 = (0.03*100)**2, K = 7; let ss = 0, cnt = 0;
  for (let y = 0; y + K <= w; y++) for (let x = 0; x + K <= w; x++) {
    let ma = 0, mb = 0; for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) { ma += La[(y+j)*w+x+i]; mb += Lb[(y+j)*w+x+i]; }
    ma /= K*K; mb /= K*K; let va = 0, vb = 0, cv = 0;
    for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) { const da = La[(y+j)*w+x+i]-ma, db = Lb[(y+j)*w+x+i]-mb; va += da*da; vb += db*db; cv += da*db; }
    va /= K*K-1; vb /= K*K-1; cv /= K*K-1;
    ss += ((2*ma*mb + C1)*(2*cv + C2)) / ((ma*ma + mb*mb + C1)*(va + vb + C2)); cnt++;
  }
  const sorted = Float32Array.from(des).sort(); 
  return { rmse: Math.sqrt(se/(n*3)), ssim: ss/cnt, dEmax: maxDE, dEmean: sumDE/n, dEp999: sorted[Math.floor(n*0.999)], over2: des.reduce((s,d)=>s+(d>2?1:0),0), over5: des.reduce((s,d)=>s+(d>5?1:0),0) };
}

const f2 = v => v.toFixed(2);
const rows = [], sizes = {}, perIcon = [];
for (const v of Object.keys(VARIANTS)) fs.mkdirSync(`${CAND}/${v}`, { recursive: true });
for (const name of NAMES) {
  const origBuf = fs.readFileSync(`${SRC}/${name}.png`);
  const o = await raw(origBuf);
  for (const v of Object.keys(VARIANTS)) {
    let p = VARIANTS[v](origBuf); if (p.then) p = await p;
    const buf = await p.toBuffer(); fs.writeFileSync(`${CAND}/${v}/${name}.png`, buf);
    (sizes[v] ??= { orig: 0, cand: 0 }); sizes[v].orig += origBuf.length; sizes[v].cand += buf.length;
    const c = await raw(buf);
    if (c.info.width !== 160 || c.info.height !== 160) throw new Error("dim mismatch");
    // 원시 화소 비교
    let aDiff = 0, aMax = 0, rgbMaxVis = 0, exact = 0, visN = 0;
    for (let i = 0; i < o.data.length; i += 4) {
      const da = Math.abs(o.data[i+3] - c.data[i+3]); if (da) aDiff++; if (da > aMax) aMax = da;
      if (o.data[i] === c.data[i] && o.data[i+1] === c.data[i+1] && o.data[i+2] === c.data[i+2] && o.data[i+3] === c.data[i+3]) exact++;
      if (o.data[i+3] > 0) { visN++; for (let k = 0; k < 3; k++) rgbMaxVis = Math.max(rgbMaxVis, Math.abs(o.data[i+k]-c.data[i+k])); }
    }
    const row = { name, v, bytes: buf.length, orig: origBuf.length, exactPct: 100*exact/(160*160), alphaDiffPx: aDiff, alphaMax: aMax, rgbMaxVisible: rgbMaxVis };
    // 렌더 결과 비교 (테마 × 배율: 58px@1x/2x/3x = 58/116/174)
    for (const [tn, th] of Object.entries(THEMES)) {
      const ro = render(o.data, th), rc = render(c.data, th);
      let covMax = 0; for (let p = 0; p < ro.cov.length; p++) covMax = Math.max(covMax, Math.abs(ro.cov[p] - rc.cov[p]));
      row[`${tn}_covMax`] = covMax;
      for (const w of [160, 174, 116, 58]) {
        const m = metrics(await scaled(ro.rgb, w), await scaled(rc.rgb, w), w);
        for (const k of Object.keys(m)) row[`${tn}_${w}_${k}`] = m[k];
      }
    }
    rows.push(row);
  }
}
// TSV
const cols = Object.keys(rows[0]);
fs.writeFileSync(`${OUT}/metrics.tsv`, [cols.join("\t"), ...rows.map(r => cols.map(c => typeof r[c] === "number" ? (Number.isInteger(r[c]) ? r[c] : r[c].toFixed(4)) : r[c]).join("\t"))].join("\n") + "\n");
// 요약
const sum = {};
for (const v of Object.keys(VARIANTS)) {
  const rs = rows.filter(r => r.v === v), mx = k => Math.max(...rs.map(r => r[k])), mn = k => Math.min(...rs.map(r => r[k]));
  sum[v] = { totalKB: +(sizes[v].cand/1024).toFixed(1), origKB: +(sizes[v].orig/1024).toFixed(1), savePct: +(100*(1 - sizes[v].cand/sizes[v].orig)).toFixed(1),
    exactMinPct: +mn("exactPct").toFixed(2), alphaMax: mx("alphaMax"), alphaDiffPxMax: mx("alphaDiffPx"), rgbMaxVisible: mx("rgbMaxVisible"),
    light174: { rmseMax: +mx("light_174_rmse").toFixed(2), ssimMin: +mn("light_174_ssim").toFixed(4), dEmax: +mx("light_174_dEmax").toFixed(2), dEp999Max: +mx("light_174_dEp999").toFixed(2), over5Max: mx("light_174_over5") },
    dark174: { rmseMax: +mx("dark_174_rmse").toFixed(2), ssimMin: +mn("dark_174_ssim").toFixed(4), dEmax: +mx("dark_174_dEmax").toFixed(2), dEp999Max: +mx("dark_174_dEp999").toFixed(2), over5Max: mx("dark_174_over5") },
    light160: { rmseMax: +mx("light_160_rmse").toFixed(2), ssimMin: +mn("light_160_ssim").toFixed(4), dEmax: +mx("light_160_dEmax").toFixed(2) },
    dark160: { rmseMax: +mx("dark_160_rmse").toFixed(2), ssimMin: +mn("dark_160_ssim").toFixed(4), dEmax: +mx("dark_160_dEmax").toFixed(2) },
    covMax: +Math.max(mx("light_covMax"), mx("dark_covMax")).toFixed(3) };
}
fs.writeFileSync(`${OUT}/summary.json`, JSON.stringify(sum, null, 2) + "\n");
console.log(JSON.stringify(sum, null, 1));
