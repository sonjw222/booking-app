// PII 없는 합성 이미지 생성(sharp). 출력: image-fixtures/*  — 실제 사진/개인정보 미사용.
import sharp from "sharp"; import fs from "node:fs"; import path from "node:path";
const out = path.resolve(import.meta.dirname, "../image-fixtures"); fs.mkdirSync(out, { recursive: true });
function noisy(w, h, seed = 1) { // 사진처럼 압축이 잘 안 되는 그라데이션+노이즈 RGB
  const b = Buffer.alloc(w * h * 3); let s = seed;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 3; s = (s * 1103515245 + 12345) & 0x7fffffff;
    const n = (s >> 16) % 40; b[i] = (x / w * 200 + n) & 255; b[i + 1] = (y / h * 180 + n) & 255; b[i + 2] = ((x + y) / (w + h) * 255 + n) & 255; }
  return sharp(b, { raw: { width: w, height: h, channels: 3 } });
}
const W = {};
W["hires-landscape-4000x3000.jpg"] = await noisy(4000, 3000, 1).jpeg({ quality: 88 }).toBuffer();
W["phone-landscape-4032x3024.jpg"] = await noisy(4032, 3024, 2).jpeg({ quality: 92 }).toBuffer();
W["portrait-3024x4032.jpg"] = await noisy(3024, 4032, 3).jpeg({ quality: 90 }).toBuffer();
W["exif-rotated-6-4032x3024.jpg"] = await noisy(4032, 3024, 4).jpeg({ quality: 90 }).withMetadata({ orientation: 6 }).toBuffer();
W["transparent-1200x1200.png"] = await sharp({ create: { width: 1200, height: 1200, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite([{ input: await noisy(800, 800, 5).png().toBuffer(), top: 200, left: 200 }]).png().toBuffer();
W["webp-2000x1500.webp"] = await noisy(2000, 1500, 6).webp({ quality: 85 }).toBuffer();
W["small-photo-800x600.jpg"] = await noisy(800, 600, 7).jpeg({ quality: 82 }).toBuffer();
// 애니메이션 GIF(3프레임, 600x400)
const frames = await Promise.all([8, 9, 10].map((s) => noisy(600, 400, s).raw().toBuffer()));
W["animated-600x400.gif"] = await sharp(Buffer.concat(frames), { raw: { width: 600, height: 400 * 3, channels: 3 } }).gif({ pageHeight: 400, delay: [200, 200, 200], loop: 0 }).toBuffer();
for (const [n, b] of Object.entries(W)) fs.writeFileSync(path.join(out, n), b);
console.log(Object.entries(W).map(([n, b]) => `${n}\t${(b.length / 1024).toFixed(0)} KB`).join("\n"));
