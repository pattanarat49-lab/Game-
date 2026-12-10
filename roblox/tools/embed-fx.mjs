// Turns the web game's effect pictures into data Roblox can draw without uploading images
// (like embed-sprites.mjs): Kenney particle shapes (white, tinted per hero when drawn),
// the user's dash burst and sword slash frames. Soft edges keep a few levels of transparency.
//
// Output: src/shared/fxart.ts (generated, do not edit).

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const PROPS = path.resolve(here, "../../client/art/props");
const OUT = path.resolve(here, "../src/shared/fxart.ts");

function decodePng(buf) {
  let pos = 8;
  let width = 0, height = 0, depth = 0, type = 0, palette, trns;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const kind = buf.toString("ascii", pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (kind === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      depth = data[8];
      type = data[9];
      if (data[12] !== 0) throw new Error("interlaced PNG");
    } else if (kind === "PLTE") palette = data;
    else if (kind === "tRNS") trns = data;
    else if (kind === "IDAT") idat.push(data);
    pos += 12 + len;
  }
  if (depth !== 8) throw new Error(`PNG bit depth ${depth}`);
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type];
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const px = Buffer.alloc(width * height * channels);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const v = raw[y * (stride + 1) + 1 + x];
      const a = x >= channels ? px[y * stride + x - channels] : 0;
      const b = y > 0 ? px[(y - 1) * stride + x] : 0;
      const c = x >= channels && y > 0 ? px[(y - 1) * stride + x - channels] : 0;
      let out;
      if (filter === 0) out = v;
      else if (filter === 1) out = v + a;
      else if (filter === 2) out = v + b;
      else if (filter === 3) out = v + ((a + b) >> 1);
      else {
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        out = v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
      }
      px[y * stride + x] = out & 255;
    }
  }
  const rgba = (x, y) => {
    const i = (y * width + x) * channels;
    if (type === 6) return [px[i], px[i + 1], px[i + 2], px[i + 3]];
    if (type === 2) return [px[i], px[i + 1], px[i + 2], 255];
    if (type === 0) return [px[i], px[i], px[i], 255];
    if (type === 4) return [px[i], px[i], px[i], px[i + 1]];
    const k = px[i];
    return [palette[k * 3], palette[k * 3 + 1], palette[k * 3 + 2], trns && k < trns.length ? trns[k] : 255];
  };
  return { width, height, rgba };
}


/** Which pictures, and the most cells across (bigger ones are averaged down). */
const PICK = [
  ...fs.readdirSync(PROPS).filter((f) => /^fx_.*\.png$/.test(f)).map((f) => [f, 28]),
  ...[...Array(11).keys()].map((i) => [`dashburst_${i}.png`, 50]),
  ...[...Array(3).keys()].map((i) => [`swordslash_${i}.png`, 57]),
];
const ALPHA_LEVELS = 4;
const COLOR_STEP = 24;

const out = [];
let total = 0;
for (const [file, max] of PICK) {
  const full = path.join(PROPS, file);
  if (!fs.existsSync(full)) continue;
  const png = decodePng(fs.readFileSync(full));
  const k = Math.min(1, max / Math.max(png.width, png.height));
  const w = Math.max(1, Math.round(png.width * k));
  const h = Math.max(1, Math.round(png.height * k));
  const tint = file.startsWith("fx_");
  // Box-average each cell (colour weighted by alpha), then quantise colour and alpha.
  const cell = (cx, cy) => {
    const x0 = Math.floor((cx * png.width) / w), x1 = Math.max(x0 + 1, Math.floor(((cx + 1) * png.width) / w));
    const y0 = Math.floor((cy * png.height) / h), y1 = Math.max(y0 + 1, Math.floor(((cy + 1) * png.height) / h));
    let r = 0, g = 0, b = 0, a = 0, n = 0;
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        const p = png.rgba(x, y);
        r += p[0] * p[3];
        g += p[1] * p[3];
        b += p[2] * p[3];
        a += p[3];
        n++;
      }
    const al = Math.round(((a / n / 255) * ALPHA_LEVELS));
    if (al <= 0) return undefined;
    const q = (v) => Math.min(255, Math.round(v / a / COLOR_STEP) * COLOR_STEP);
    // Tinted shapes keep only brightness (the hero's colour is put in when drawn).
    const col = tint ? ((q((r + g + b) / 3) << 16) | (q((r + g + b) / 3) << 8) | q((r + g + b) / 3)) : (q(r) << 16) | (q(g) << 8) | q(b);
    return `${col.toString(16).padStart(6, "0")}${al}`;
  };
  const runs = [];
  for (let y = 0; y < h; y++) {
    let x = 0;
    while (x < w) {
      const c = cell(x, y);
      if (!c) {
        x++;
        continue;
      }
      let len = 1;
      while (x + len < w && cell(x + len, y) === c) len++;
      runs.push(`${x},${y},${len},${c.slice(0, 6)},${c.slice(6)}`);
      x += len;
    }
  }
  total += runs.length;
  out.push(`\t${JSON.stringify(file.slice(0, -4))}: { w: ${w}, h: ${h}, px: ${+(png.width / w).toFixed(4)}, runs: ${JSON.stringify(runs.join(";"))} },`);
}
fs.writeFileSync(
  OUT,
  `// GENERATED by roblox/tools/embed-fx.mjs from client/art/props. Do not edit.\n` +
    `// runs: "x,y,len,rrggbb,alpha" (alpha 1-${ALPHA_LEVELS}); px = picture pixels per cell.\n` +
    `export interface FxArt { w: number; h: number; px: number; runs: string }\n` +
    `export const FX_ALPHA_LEVELS = ${ALPHA_LEVELS};\n` +
    `export const FX_ART: Record<string, FxArt> = {\n${out.join("\n")}\n};\n`,
);
console.log(`embedded ${out.length} effect pictures, ${total} runs, ${Math.round(fs.statSync(OUT).size / 1024)} KB`);
