// Screenshots of the web game for side-by-side checks with Roblox: each hero in a Bot Duel,
// attacking, then casting Q, then E. Output: tools/webref/out/<hero>_<n>.png
//   node tools/render-webref.mjs superman simo ...
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../..");
const req = createRequire(path.join(repo, "client/package.json"));
const { createServer } = await import(pathToFileURL(req.resolve("vite")).href);
const { chromium } = createRequire(import.meta.url)("playwright");
const heroes = process.argv.slice(2);
const server = await createServer({ root: repo, configFile: false, logLevel: "error", server: { port: 5197 } });
await server.listen();
const browser = await chromium.launch();
const out = path.join(here, "webref/out");
fs.mkdirSync(out, { recursive: true });
for (const hero of heroes) {
  const page = await browser.newPage({ viewport: { width: 1067, height: 600 } });
  page.on("pageerror", (e) => console.error(hero, "page error:", e.message));
  await page.goto(`http://localhost:5197/roblox/tools/webref/index.html?hero=${hero}&bot=superman`);
  await page.waitForFunction(() => window.riftGame?.scene.getScene("Game")?.room, null, { timeout: 120000 });
  const shot = async (n, input, wait) => {
    await page.evaluate((i) => Object.assign(window.__in, i), input);
    await page.waitForTimeout(wait);
    await page.screenshot({ path: path.join(out, `${hero}_${n}.png`) });
  };
  await page.waitForTimeout(2500);
  await shot(0, { shoot: true }, 700);
  await shot(1, { shoot: false, skill: true }, 350);
  await page.evaluate(() => Object.assign(window.__in, { skill: false }));
  await page.waitForTimeout(900);
  await shot(2, { skill2: true }, 350);
  await page.evaluate(() => Object.assign(window.__in, { skill2: false }));
  await shot(3, {}, 600);
  await page.close();
  console.log(hero, "done");
}
await browser.close();
await server.close();
