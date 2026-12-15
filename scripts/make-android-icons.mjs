import sharp from "sharp";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
const res = "android/app/src/main/res";
if (!existsSync(res)) { console.log("android/ não existe — rode `npx cap add android` primeiro"); process.exit(0); }
const full = readFileSync("public/icon.svg");
// Só o glifo (sem o quadrado arredondado) para o ícone adaptativo
const glyph = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <circle cx="256" cy="256" r="150" fill="none" stroke="#2A2A2E" stroke-width="30"/>
  <path d="M256 106 A150 150 0 1 1 106 256" fill="none" stroke="#FFFFFF" stroke-width="30" stroke-linecap="round"/>
  <path d="M214 196 V312 H306" fill="none" stroke="#FFFFFF" stroke-width="34" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="318" cy="196" r="20" fill="#FFFFFF"/></svg>`);
const legacy = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
const adaptive = { mdpi: 108, hdpi: 162, xhdpi: 216, xxhdpi: 324, xxxhdpi: 432 };
for (const d of Object.keys(legacy)) {
  const dir = `${res}/mipmap-${d}`;
  await sharp(full, { density: 300 }).resize(legacy[d], legacy[d]).png().toFile(`${dir}/ic_launcher.png`);
  const r = legacy[d];
  const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${r}" height="${r}"><circle cx="${r / 2}" cy="${r / 2}" r="${r / 2}"/></svg>`);
  await sharp(full, { density: 300 }).resize(r, r).composite([{ input: mask, blend: "dest-in" }]).png().toFile(`${dir}/ic_launcher_round.png`);
  const size = adaptive[d], inner = Math.round(size * 0.62), pad = Math.round((size - inner) / 2);
  await sharp({ create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: await sharp(glyph, { density: 300 }).resize(inner, inner).png().toBuffer(), left: pad, top: pad }]).png().toFile(`${dir}/ic_launcher_foreground.png`);
}
writeFileSync(`${res}/values/ic_launcher_background.xml`, `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#000000</color>\n</resources>\n`);
writeFileSync(`${res}/drawable/ic_launcher_background.xml`, `<?xml version="1.0" encoding="utf-8"?>\n<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">\n    <solid android:color="#000000"/>\n</shape>\n`);
console.log("ícones Android gerados");
