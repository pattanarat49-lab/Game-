// Turns the web game's hero pictures into data Roblox can draw without uploading images:
// every hero's front view (client/src/heroArt.data.ts PNGs, or the pixel grids in
// client/src/art.ts) becomes rows of same-coloured runs, drawn in Roblox as small
// Frames on a BillboardGui (see src/client/sprites.ts).
//
// Output: src/shared/sprites.ts (generated, do not edit).

import ts from "typescript";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const CLIENT = path.resolve(here, "../../client/src");
const OUT = path.resolve(here, "../src/shared/sprites.ts");
const TMP = path.resolve(here, "../out/.sprites-tmp");

async function load(file) {
  fs.mkdirSync(TMP, { recursive: true });
  const src = fs.readFileSync(path.join(CLIENT, file), "utf8");
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  const out = path.join(TMP, file.replace(/\.ts$/, ".mjs"));
  fs.writeFileSync(out, js);
  return import(pathToFileURL(out).href);
}

/** Minimal PNG decoder (8-bit greyscale, RGB, palette, grey+alpha, RGBA; not interlaced). */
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

const hex = (r, g, b) => ((r << 16) | (g << 8) | b).toString(16).padStart(6, "0");

const near = (a, b) => {
  const x = parseInt(a, 16), y = parseInt(b, 16);
  return Math.max(Math.abs((x >> 16) - (y >> 16)), Math.abs(((x >> 8) & 255) - ((y >> 8) & 255)), Math.abs((x & 255) - (y & 255))) <= TOLERANCE;
};
const TOLERANCE = 28; // neighbouring pixels this close in colour share one Frame

/** Rows of runs: "x,y,len,colour" joined by ";" (pixels with alpha < 128 are left out). */
function runsOf(width, height, colourAt) {
  const runs = [];
  let minY = height, maxY = 0;
  for (let y = 0; y < height; y++) {
    let x = 0;
    while (x < width) {
      const c = colourAt(x, y);
      if (!c) {
        x++;
        continue;
      }
      let len = 1;
      while (x + len < width && colourAt(x + len, y) && near(colourAt(x + len, y), c)) len++;
      runs.push(`${x},${y},${len},${c}`);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
      x += len;
    }
  }
  return { w: width, h: height, runs: runs.join(";"), walk: walkParams(width, height, (x, y) => !!colourAt(x, y)) };
}

/**
 * Where the web game's walk frames (client/src/heroArt.ts makeWalkFrames) cut a front picture:
 * [legTop, split, footL, footR, headEnd]. Rows from legTop down are the legs; columns footL..split
 * step as the left leg and split..footR as the right; rows above headEnd are the head.
 */
function walkParams(w, h, solid) {
  const gapIn = (y) => {
    let l = 0;
    while (l < w && !solid(l, y)) l++;
    let r = w - 1;
    while (r > l && !solid(r, y)) r--;
    let best;
    for (let x = l + 1; x < r; x++) {
      if (solid(x, y)) continue;
      let e = x;
      while (e < r && !solid(e, y)) e++;
      if (!best || e - x > best[1] - best[0]) best = [x, e];
      x = e;
    }
    return best;
  };
  let bottom = h - 1;
  while (bottom > 0 && ![...Array(w).keys()].some((x) => solid(x, bottom))) bottom--;
  const feetGap = gapIn(bottom);
  let split, legTop;
  if (feetGap) {
    split = Math.round((feetGap[0] + feetGap[1]) / 2);
    let top = bottom;
    while (top > bottom - h * 0.3 && gapIn(top - 1)) top--;
    legTop = Math.max(top - 1, bottom - Math.round(h * 0.22));
  } else {
    let l = 0;
    while (l < w && !solid(l, bottom)) l++;
    let r = w - 1;
    while (r > l && !solid(r, bottom)) r--;
    split = Math.round((l + r + 1) / 2);
    legTop = bottom - Math.max(3, Math.round(h * 0.14));
  }
  let footL = split, footR = split;
  for (let y = Math.max(0, bottom - 2); y <= bottom; y++)
    for (let x = 0; x < w; x++) {
      if (!solid(x, y)) continue;
      footL = Math.min(footL, x);
      footR = Math.max(footR, x + 1);
    }
  footL = Math.max(0, footL - 1);
  footR = Math.min(w, footR + 1);
  return [legTop, split, footL, footR, Math.round(h * 0.47)];
}

const { HERO_ART_DATA } = await load("heroArt.data.ts");
const { HERO_SPRITES } = await load("art.ts");
const layoutSrc = fs.readFileSync(path.join(CLIENT, "heroArt.ts"), "utf8");

/** Small summons drawn at a smaller scale that would lose their faces if shrunk to the usual pixel size. */
const KEEP_DETAIL = new Set(["gladiator", "joyboy", "joyboygiant", "piarre", "sukuna"]);
const sprites = {};
for (const [id, views] of Object.entries(HERO_ART_DATA)) {
  const url = views.south;
  if (!url) continue;
  const png = decodePng(Buffer.from(url.split(",")[1], "base64"));
  const m = layoutSrc.match(new RegExp(`\\n  ${id}: \\{ scale: ([0-9./ ]+), originY: ([0-9.]+) \\}`));
  const scale = m ? Function(`return ${m[1]}`)() : 2 / 3;
  // Pictures drawn finer than the usual 2/3 scale are shrunk to the usual pixel size (nearest pixel).
  // KEEP_DETAIL pictures are drawn small on purpose and keep every pixel (the gladiators' faces).
  const k = KEEP_DETAIL.has(id) ? 1 : Math.min(1, scale / (2 / 3));
  const w = Math.max(1, Math.round(png.width * k)), h = Math.max(1, Math.round(png.height * k));
  sprites[id] = runsOf(w, h, (x, y) => {
    const [r, g, b, a] = png.rgba(Math.min(png.width - 1, Math.floor((x + 0.5) / k)), Math.min(png.height - 1, Math.floor((y + 0.5) / k)));
    return a >= 128 ? hex(r, g, b) : undefined;
  });
  sprites[id].scale = scale / k;
}
for (const [id, sprite] of Object.entries(HERO_SPRITES)) {
  if (sprites[id]) continue;
  const grid = sprite.grid;
  sprites[id] = runsOf(grid[0].length, grid.length, (x, y) => {
    const ch = grid[y][x];
    const col = ch && ch !== "." ? sprite.palette[ch] : undefined;
    return col ? col.replace("#", "").toLowerCase() : undefined;
  });
  sprites[id].scale = 1; // pixel-grid heroes are drawn 1:1 in the web game
}
// Hero forms drawn from pixel grids, 1:1 like the heroes (GIANT FORM's titan, BAT FORM's bat).
for (const [id, name] of [["titanform", "TITAN_FORM"], ["batform", "BAT_FORM"]]) {
  const grid = (await load("art.ts"))[name]?.grid;
  if (!grid || sprites[id]) continue;
  const sprite = (await load("art.ts"))[name];
  sprites[id] = runsOf(Math.max(...grid.map((r) => r.length)), grid.length, (x, y) => {
    const ch = grid[y][x];
    const col = ch && ch !== "." ? sprite.palette[ch] : undefined;
    return col ? col.replace("#", "").toLowerCase() : undefined;
  });
  sprites[id].scale = 1;
}
// Monsters drawn from pixel grids: the Tutorial's straw dummies and Block Crafter's blocks.
// Stored as "enemy:<kind>" with the web game's ENEMY_SCALE (no hero 1.5x on these).
const ART = await load("art.ts");
const ENEMY_ART = { dummy: ["DUMMY", 2.2], dirtblock: ["DIRT_BLOCK", 1.3], tntblock: ["TNT_BLOCK", 1.3], craftblock: ["CRAFT_BLOCK", 1.3], rockwall: ["ROCK_WALL", 1.4], rockwall_1: ["ROCK_WALL_CRACKED", 1.4], rockwall_2: ["ROCK_WALL_BROKEN", 1.4] };
for (const [kind, [name, scale]] of Object.entries(ENEMY_ART)) {
  const sprite = ART[name];
  if (!sprite) continue;
  const grid = sprite.grid;
  const w = Math.max(...grid.map((r) => r.length));
  const id = `enemy:${kind}`;
  sprites[id] = runsOf(w, grid.length, (x, y) => {
    const ch = grid[y][x];
    const col = ch && ch !== "." ? sprite.palette[ch] : undefined;
    return col ? col.replace("#", "").toLowerCase() : undefined;
  });
  sprites[id].scale = scale;
}

const lines = Object.entries(sprites).map(([id, s]) => `\t${JSON.stringify(id)}: { w: ${s.w}, h: ${s.h}, scale: ${+s.scale.toFixed(4)}, walk: [${s.walk.join(", ")}], runs: ${JSON.stringify(s.runs)} },`);
fs.writeFileSync(
  OUT,
  `// GENERATED by roblox/tools/embed-sprites.mjs from client/src/heroArt.data.ts and art.ts. Do not edit.\n` +
    `export interface SpriteData {\n\tw: number;\n\th: number;\n\tscale: number;\n\t/** [legTop, split, footL, footR, headEnd] for the walk poses. */\n\twalk: number[];\n\truns: string;\n}\n` +
    `export const SPRITES: Record<string, SpriteData> = {\n${lines.join("\n")}\n};\n`,
);
fs.rmSync(TMP, { recursive: true, force: true });
const runs = Object.values(sprites).map((s) => s.runs.split(";").length);
console.log(`embedded ${runs.length} sprites, ${Math.round(fs.statSync(OUT).size / 1024)} KB, runs per sprite avg ${Math.round(runs.reduce((a, b) => a + b, 0) / runs.length)} max ${Math.max(...runs)}`);
