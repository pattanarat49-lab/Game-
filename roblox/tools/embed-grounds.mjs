// Turns the stage floors rendered by render-grounds.mjs (tools/grounds/out/*.png, drawn by the
// web game's own code) into rectangles of one colour each, drawn in Roblox as Frames on flat
// SurfaceGuis (see src/client/ground.ts), so the floors look like the web game's without
// uploading images. Big textured floors (Classic maps) are averaged into 4x4 blocks first.
//
// Output: src/shared/grounds.ts (generated, kept in git so a build needs no browser).

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const IN = path.join(here, "grounds/out");
const OUT = path.resolve(here, "../src/shared/grounds.ts");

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


/** Block size (px averaged into one cell) and colour step for each floor. */
const DETAIL = { ring: [1, 1], dojo: [2, 16] };
const DEFAULT = [4, 32];

/** Greedy meshing: grows each unvisited cell right, then down, while the colour stays the same. */
function rects(img, scale, q) {
  const W = Math.floor(img.width / scale);
  const H = Math.floor(img.height / scale);
  const col = new Int32Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let r = 0, g = 0, b = 0;
      for (let dy = 0; dy < scale; dy++)
        for (let dx = 0; dx < scale; dx++) {
          const p = img.rgba(x * scale + dx, y * scale + dy);
          r += p[0];
          g += p[1];
          b += p[2];
        }
      const n = scale * scale;
      const qz = (v) => Math.min(255, Math.round(v / n / q) * q);
      col[y * W + x] = (qz(r) << 16) | (qz(g) << 8) | qz(b);
    }
  const done = new Uint8Array(W * H);
  const out = [];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (done[y * W + x]) continue;
      const c = col[y * W + x];
      let w = 1;
      while (x + w < W && !done[y * W + x + w] && col[y * W + x + w] === c) w++;
      let h = 1;
      grow: while (y + h < H) {
        for (let k = 0; k < w; k++) if (done[(y + h) * W + x + k] || col[(y + h) * W + x + k] !== c) break grow;
        h++;
      }
      for (let yy = 0; yy < h; yy++) for (let k = 0; k < w; k++) done[(y + yy) * W + x + k] = 1;
      out.push([x, y, w, h, c]);
    }
  // Biggest first: the GUI draws later Frames on top, and big ones are usually the background.
  out.sort((a, b) => b[2] * b[3] - a[2] * a[3]);
  return { w: W, h: H, rects: out };
}

const b36 = (n) => n.toString(36);
const lines = [];
let total = 0;
for (const file of fs.readdirSync(IN).filter((f) => f.endsWith(".png")).sort()) {
  const name = file.slice(0, -4);
  const [scale, q] = DETAIL[name] ?? DEFAULT;
  const r = rects(decodePng(fs.readFileSync(path.join(IN, file))), scale, q);
  const palette = [...new Set(r.rects.map((x) => x[4]))];
  const index = new Map(palette.map((c, i) => [c, i]));
  const data = r.rects.map(([x, y, w, h, c]) => [x, y, w, h, index.get(c)].map(b36).join(",")).join(";");
  total += r.rects.length;
  console.log(`${name}: ${r.rects.length} rects, ${palette.length} colours`);
  lines.push(`\t${JSON.stringify(name)}: { w: ${r.w}, h: ${r.h}, px: ${scale}, palette: ${JSON.stringify(palette.map((c) => c.toString(16).padStart(6, "0")).join(","))}, rects: ${JSON.stringify(data)} },`);
}
fs.writeFileSync(
  OUT,
  `// GENERATED by roblox/tools/embed-grounds.mjs from the web game's floors. Do not edit.\n` +
    `// rects: "x,y,w,h,colour" in base 36, in cells of px x px world pixels; colour indexes palette.\n` +
    `export interface GroundData { w: number; h: number; px: number; palette: string; rects: string }\n` +
    `export const GROUNDS: Record<string, GroundData> = {\n${lines.join("\n")}\n};\n`,
);
console.log(`embedded ${lines.length} floors, ${total} rects, ${Math.round(fs.statSync(OUT).size / 1024)} KB`);
