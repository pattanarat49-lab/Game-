// Renders the web game's stage floors (ring, dojo, classic maps) to PNGs with the web game's own
// drawing code, in headless Chromium through Vite. Output: tools/grounds/out/<name>.png.
// Needs: npm install in ../client. Then run embed-grounds.mjs.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../..");
const req = createRequire(path.join(repo, "client/package.json"));
const { createServer } = await import(pathToFileURL(req.resolve("vite")).href);
const { chromium } = createRequire(import.meta.url)("playwright");

const server = await createServer({ root: repo, configFile: false, logLevel: "error", server: { port: 5199 } });
await server.listen();
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const page = await browser.newPage();
page.on("pageerror", (e) => console.error("page error:", e.message));
await page.goto("http://localhost:5199/roblox/tools/grounds/index.html");
await page.waitForFunction(() => window.__grounds, null, { timeout: 120000 });
const grounds = await page.evaluate(() => window.__grounds);
const out = path.join(here, "grounds/out");
fs.mkdirSync(out, { recursive: true });
for (const [name, url] of Object.entries(grounds)) fs.writeFileSync(path.join(out, `${name}.png`), Buffer.from(url.split(",")[1], "base64"));
console.log(`rendered ${Object.keys(grounds).length} floors to ${path.relative(process.cwd(), out)}`);
await browser.close();
await server.close();
