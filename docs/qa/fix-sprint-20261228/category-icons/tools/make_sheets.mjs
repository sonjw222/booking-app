// 비교 시트 생성: node docs/qa/fix-sprint-20261228/category-icons/tools/make_sheets.mjs <variant>
import fs from "node:fs";
import sharp from "sharp";
const V = process.argv[2] ?? "palette-q95";
const SRC = "public/icons/categories", OUT = "docs/qa/fix-sprint-20261228/category-icons/compare";
const NAMES = fs.readdirSync(SRC).filter(f => f.endsWith(".png")).sort().map(f => f.replace(".png", ""));
const TH = { light: { surface: [0xF2,0xF2,0xF0], ink: [0x0A,0x25,0x45] }, dark: { surface: [0x23,0x24,0x29], ink: [0xB8,0xD0,0xE5] } };
const W = 160, S = 174; // 시트 셀: 원시 160, 렌더 3x(58px CSS → 174 물리 화소)
const clamp = (v, a=0, b=1) => Math.min(b, Math.max(a, v));
const raw = async b => (await sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true })).data;
function render(d, th) { const o = Buffer.alloc(W*W*3);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const i = (y*W+x)*4, p = y*W+x;
    const c = clamp(-.283*d[i]/255 - .954*d[i+1]/255 - .096*d[i+2]/255 + 1.2) * d[i+3]/255 * ((x+.5-80)**2 + (y+.5-80)**2 <= 5184 ? 1 : 0);
    for (let k = 0; k < 3; k++) o[p*3+k] = Math.round(th.ink[k]*c + th.surface[k]*(1-c)); } return o; }
const checker = (d) => { const o = Buffer.alloc(W*W*3); for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const i = (y*W+x)*4, p = y*W+x, g = ((x>>3)+(y>>3))&1 ? 200 : 235, a = d[i+3]/255; for (let k = 0; k < 3; k++) o[p*3+k] = Math.round(d[i+k]*a + g*(1-a)); } return o; };
const heat = (a, b, gain) => { const o = Buffer.alloc(W*W*3); for (let p = 0; p < W*W; p++) { let m = 0; for (let k = 0; k < 3; k++) m = Math.max(m, Math.abs(a[p*3+k]-b[p*3+k])); const v = clamp(m*gain/255)*255; o[p*3] = 255; o[p*3+1] = o[p*3+2] = Math.round(255 - v); } return o; };
const img = (buf, w = W) => sharp(buf, { raw: { width: W, height: W, channels: 3 } }).resize(w, w, { kernel: "lanczos3" }).png().toBuffer();
const label = (t, w, h = 22) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#fff"/><text x="4" y="15" font-family="Helvetica,Arial,sans-serif" font-size="12" fill="#111">${t}</text></svg>`);
const cols = ["orig (raw/checker)", "cand (raw/checker)", "|diff| raw RGB x8", "light orig 3x", "light cand 3x", "dark orig 3x", "dark cand 3x", "rendered diff x16 (light)"];
const CW = 176, HH = 22, RH = 176;
const comps = [];
for (let c = 0; c < cols.length; c++) comps.push({ input: label(cols[c], CW), left: c*CW, top: 0 });
const worst = { name: null, v: -1, cand: null, orig: null };
for (let r = 0; r < NAMES.length; r++) {
  const ob = fs.readFileSync(`${SRC}/${NAMES[r]}.png`), cb = fs.readFileSync(`${OUT}/../candidates/${V}/${NAMES[r]}.png`);
  const o = await raw(ob), c = await raw(cb);
  const oc = checker(o), cc = checker(c);
  const rl_o = render(o, TH.light), rl_c = render(c, TH.light), rd_o = render(o, TH.dark), rd_c = render(c, TH.dark);
  const rawDiff = heat(oc, cc, 8), rdiff = heat(rl_o, rl_c, 16);
  let m = 0; for (let p = 0; p < W*W; p++) for (let k = 0; k < 3; k++) m = Math.max(m, Math.abs(rl_o[p*3+k]-rl_c[p*3+k]));
  if (m > worst.v) { worst.v = m; worst.name = NAMES[r]; worst.o = rl_o; worst.c = rl_c; worst.d = rd_o; worst.e = rd_c; }
  const cells = [await img(oc, W), await img(cc, W), await img(rawDiff, W), await img(rl_o, S), await img(rl_c, S), await img(rd_o, S), await img(rd_c, S), await img(rdiff, S)];
  cells.forEach((b, k) => comps.push({ input: b, left: k*CW + 2, top: HH + r*RH + (k >= 3 ? 1 : 8) }));
  comps.push({ input: label(NAMES[r], 60, 16), left: 0, top: HH + r*RH });
}
const H = HH + NAMES.length*RH;
await sharp({ create: { width: CW*cols.length, height: H, channels: 3, background: "#fff" } }).composite(comps).jpeg({ quality: 80, mozjpeg: true }).toFile(`${OUT}/sheet-${V}.jpg`);
// 최대 차이 아이콘 확대 크롭(8x nearest): 렌더 라이트 원본/후보/차이, 다크 원본/후보
{
  const o = worst.o, c = worst.c; let best = 0, bx = 0, by = 0;
  for (let y = 0; y < W-24; y++) for (let x = 0; x < W-24; x++) { let s = 0; for (let j = 0; j < 24; j += 2) for (let i = 0; i < 24; i += 2) { const p = ((y+j)*W+x+i)*3; s += Math.abs(o[p]-c[p]) + Math.abs(o[p+1]-c[p+1]); } if (s > best) { best = s; bx = x; by = y; } }
  const crop = async (buf) => sharp(buf, { raw: { width: W, height: W, channels: 3 } }).extract({ left: bx, top: by, width: 24, height: 24 }).resize(192, 192, { kernel: "nearest" }).png().toBuffer();
  const parts = [await crop(worst.o), await crop(worst.c), await crop(heat(worst.o, worst.c, 16)), await crop(worst.d), await crop(worst.e)];
  const names = ["light orig", "light cand", "diff x16", "dark orig", "dark cand"];
  await sharp({ create: { width: 196*5, height: 214, channels: 3, background: "#fff" } }).composite([...parts.map((b, k) => ({ input: b, left: k*196, top: 22 })), ...names.map((n, k) => ({ input: label(`${worst.name} 8x zoom: ${n}`, 196), left: k*196, top: 0 }))]).jpeg({ quality: 88 }).toFile(`${OUT}/zoom-${V}-${worst.name}.jpg`);
  console.log(V, "worst icon", worst.name, "max channel diff (light render, 160px)", worst.v, "crop", bx, by);
}
