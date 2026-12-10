// Renders every texture the web game draws with (BootScene's sprites and effect pictures, plus
// the shot textures it makes on demand for the kinds in tools/kinds.json) to PNGs in
// tools/textures/out, using the web game's own code in headless Chromium through Vite.
// Then embed-textures.mjs turns them into data Roblox can draw.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../..");
const req = createRequire(path.join(repo, "client/package.json"));
const { createServer } = await import(pathToFileURL(req.resolve("vite")).href);
const { chromium } = createRequire(import.meta.url)("playwright");
const kinds = JSON.parse(fs.readFileSync(path.join(here, "kinds.json"), "utf8"));
const shots = [...new Set(Object.values(kinds).flatMap((k) => k.bullets))];

const server = await createServer({ root: repo, configFile: false, logLevel: "error", server: { port: 5198 } });
await server.listen();
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const page = await browser.newPage();
page.on("pageerror", (e) => console.error("page error:", e.message));
await page.addInitScript((k) => (window.__kinds = k), shots);
await page.goto("http://localhost:5198/roblox/tools/textures/index.html");
await page.waitForFunction(() => window.__textures, null, { timeout: 180000 });
const textures = await page.evaluate(() => window.__textures);
const out = path.join(here, "textures/out");
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const index = {};
for (const [key, t] of Object.entries(textures)) {
  const file = key.replace(/[^a-zA-Z0-9_.-]/g, (c) => `~${c.charCodeAt(0).toString(16)}`) + ".png";
  fs.writeFileSync(path.join(out, file), Buffer.from(t.url.split(",")[1], "base64"));
  index[key] = { file, w: t.w, h: t.h };
}
fs.writeFileSync(path.join(out, "index.json"), JSON.stringify(index, null, 1));
console.log(`rendered ${Object.keys(index).length} textures to ${path.relative(process.cwd(), out)}`);
await browser.close();
await server.close();
