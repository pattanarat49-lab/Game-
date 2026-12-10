// Turns the web game's own effect textures (rendered by tools/render-textures.mjs from the
// real Phaser BootScene / fx.ts code) into pixel runs Roblox can draw as Frames.
// Output: src/shared/textures.ts (generated, gitignored).
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const IN = path.resolve(here, "textures/out");
const OUT = path.resolve(here, "../src/shared/textures.ts");
const SKIP = /^(hero_(?!ninja_south$)|ground_|ow|city$|__)/;
const MAX = 40;
const BIG_MAX = 72;
const ALPHA_LEVELS = 4;
const COLOR_STEP = 24;
// Faint glow under this alpha is left out: the web game adds these pictures onto the floor
// (additive blending), where a faint halo barely shows; drawn normally it would show as a box.
const MIN_ALPHA = 0.3;

function decodePng(buf) {
  let pos = 8;
  let width = 0, height = 0, depth = 0, type = 0, palette, trns;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const kind = buf.toString("ascii", pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (kind === "IHDR") {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4); depth = data[8]; type = data[9];
    } else if (kind === "PLTE") palette = data;
    else if (kind === "tRNS") trns = data;
    else if (kind === "IDAT") idat.push(data);
    pos += 12 + len;
  }
  if (depth !== 8) throw new Error("depth " + depth);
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

const index = JSON.parse(fs.readFileSync(path.join(IN, "index.json"), "utf8"));
const out = {};
let total = 0;
const sizes = [];
for (const [name, info] of Object.entries(index)) {
  if (SKIP.test(name)) continue;
  const img = decodePng(fs.readFileSync(path.join(IN, info.file)));
  const W = img.width, H = img.height;
  const cap = Math.max(W, H) > 200 ? BIG_MAX : MAX;
  const f = Math.max(1, Math.max(W, H) / cap);
  const sw = Math.max(1, Math.round(W / f)), sh = Math.max(1, Math.round(H / f));
  const rows = [];
  for (let y = 0; y < sh; y++) {
    let cur = null;
    const flush = () => { if (cur) rows.push({ x: cur.x, y, w: cur.len, h: 1, c: cur.c, a: cur.a }); cur = null; };
    for (let x = 0; x < sw; x++) {
      // box average (premultiplied) over the source block
      const x0 = Math.floor(x * W / sw), x1 = Math.max(x0 + 1, Math.floor((x + 1) * W / sw));
      const y0 = Math.floor(y * H / sh), y1 = Math.max(y0 + 1, Math.floor((y + 1) * H / sh));
      let r = 0, g = 0, b = 0, a = 0, n = 0;
      for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) {
        const p = img.rgba(xx, yy);
        r += p[0] * p[3]; g += p[1] * p[3]; b += p[2] * p[3]; a += p[3]; n++;
      }
      const al = a / n / 255;
      const lvl = al < MIN_ALPHA ? 0 : Math.max(1, Math.round(al * ALPHA_LEVELS));
      if (lvl <= 0) { flush(); continue; }
      const q = (v) => Math.min(255, Math.round(v / a / COLOR_STEP) * COLOR_STEP);
      const c = ((q(r) << 16) | (q(g) << 8) | q(b)).toString(16).padStart(6, "0");
      if (cur && cur.c === c && cur.a === lvl) cur.len++;
      else { flush(); cur = { x, len: 1, c, a: lvl }; }
    }
    flush();
  }
  // merge identical runs on consecutive rows into taller rects
  const open = new Map();
  const rects = [];
  for (const r of rows) {
    const key = `${r.x},${r.w},${r.c},${r.a}`;
    const o = open.get(key);
    if (o && o.y + o.h === r.y) o.h++;
    else { const n = { ...r }; rects.push(n); open.set(key, n); }
  }
  const runs = rects.map((r) => `${r.x},${r.y},${r.w},${r.h},${r.c},${r.a}`);
  out[name] = { w: W, h: H, sw, sh, runs: runs.join(";") };
  total += runs.length;
  sizes.push([name, runs.length]);
}
const body = `// Generated by tools/embed-textures.mjs from the web game's own textures. Do not edit.
export interface TextureArt { w: number; h: number; sw: number; sh: number; runs: string }
export const TEX_ALPHA_LEVELS = ${ALPHA_LEVELS};
export const TEXTURES: Record<string, TextureArt> = ${JSON.stringify(out)};
`;
fs.writeFileSync(OUT, body);
sizes.sort((a, b) => b[1] - a[1]);
console.log(Object.keys(out).length, "textures,", total, "runs,", (body.length / 1024).toFixed(0), "KB");
console.log(sizes.slice(0, 15).map((s) => s.join(":")).join(" "));
