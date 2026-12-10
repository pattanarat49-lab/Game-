// Copies the web game's own effect drawing code out of the Phaser client, so Roblox draws every
// shot, swing, skill and skill zone with the very same code:
//   client/src/scenes/GameScene.ts: playAttack, playSkillEffect, drawEffects, drawZones,
//     drawNewZone, syncBullets and every helper they call (found by following this.<name>()),
//   client/src/fx.ts (combo-skill zones), client/src/heroFx.ts (each hero's coloured flashes).
// Phaser itself is replaced by tools/web/phaser.ts (types) / src/shared/webphaser.ts (Roblox).
// Output: tools/web/stage/*.ts, which port-shared.mjs then rewrites to Luau-friendly TS in
// src/shared/gen/ like the rest of the shared code.
import ts from "typescript";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const CLIENT = path.resolve(here, "../../client/src");
const STAGE = path.resolve(here, "web/stage");

/** The entry points the Roblox client calls. */
const ROOTS = ["playAttack", "playSkillEffect", "drawEffects", "drawZones", "syncBullets", "playDashBurst", "walkDust"];
/** Members the Roblox side provides itself (webphaser.ts WebBase). */
const PROVIDED = new Set(["room", "players", "enemies", "bullets", "sparks", "fx", "zoneFloor", "zoneSky", "beams", "add", "tweens", "time", "cameras", "textures", "aim", "predicted", "charge2", "pingMs", "nearness", "noteTexture", "localAttackTimer"]);
/** Members we do not port: stubs that keep the code compiling. */
const STUBS = {};

fs.rmSync(STAGE, { recursive: true, force: true });
fs.mkdirSync(STAGE, { recursive: true });
fs.copyFileSync(path.join(here, "web/phaser.ts"), path.join(STAGE, "phaser.ts"));

function fixImports(text, extra = "") {
  // shared code: same files, from the stage folder
  text = text.replace(/from "(\.\.\/)+shared\/([a-zA-Z0-9]+)"/g, (_, __, f) => `from "../../../../shared/${f}"`);
  text = text.replace(/^import Phaser from "phaser";\n/m, `import { Phaser } from "./phaser";\n`);
  text = text.replace(/^import type \{[^}]*\} from "\.\/HudScene";\n/m, "");
  return extra + text;
}

// ------------------------------------------------------------------ GameScene

const gsPath = path.join(CLIENT, "scenes/GameScene.ts");
const gsText = fs.readFileSync(gsPath, "utf8").replace(/\r\n/g, "\n"); // (Windows checkouts may have CRLF)
const sf = ts.createSourceFile(gsPath, gsText, ts.ScriptTarget.ES2022, true);
const cls = sf.statements.find((s) => ts.isClassDeclaration(s) && s.name?.text === "GameScene");
const members = new Map();
for (const m of cls.members) if (m.name && (ts.isIdentifier(m.name) || ts.isPrivateIdentifier(m.name))) members.set(m.name.text, m);

const used = new Set();
const queue = [...ROOTS];

// The auras drawn round a hero while a skill lasts (LASER EYES' beams, EXCALIBUR's swords,
// shields, buffs...): the part of syncPlayers that draws on view.bar, as a method of its own.
const START = "      if (!p.dead && !hiddenNow) {\n";
const END = "      view.bar.setDepth(999);";
const i0 = gsText.indexOf(START);
const i1 = gsText.indexOf(END, i0);
if (i0 < 0 || i1 < 0) throw new Error("hero aura block not found in GameScene.syncPlayers");
let aura = gsText.slice(i0 + START.length, i1).replace(/\n      }\n\s*$/, "\n");
aura = aura
  .split("\n")
  .filter((l) => !/const team = state\.stage|TEAM_MARKERS\[team\]|this\.drawHeroBar\(|this\.drawLives\(/.test(l))
  .join("\n");
const auraMethod = `  drawHeroAura(state: WState, id: string, p: WPlayer, view: AuraView, aim: number, k: number) {
    const body = view.body;
    const skill2 = heroOf(p.hero).skill2;
    const isMe = id === this.room?.sessionId;
    const doveForm = p.barrier > 0 && heroOf(p.hero).skill2?.kind === "doves" && !p.dead;
    if (p.dead) return;
${aura}
  }`;
{
  const auraSf = ts.createSourceFile("aura.ts", `class X {\n${auraMethod}\n}`, ts.ScriptTarget.ES2022, true);
  const refs = new Set();
  thisRefs(auraSf, refs);
  for (const r of refs) if (members.get(r) && ts.isMethodDeclaration(members.get(r))) queue.push(r);
}
function thisRefs(node, out) {
  const walk = (n) => {
    if (ts.isPropertyAccessExpression(n) && n.expression.kind === ts.SyntaxKind.ThisKeyword) out.add(n.name.text);
    ts.forEachChild(n, walk);
  };
  walk(node);
}
const props = new Set();
while (queue.length) {
  const name = queue.shift();
  if (used.has(name) || PROVIDED.has(name)) continue;
  const m = members.get(name);
  if (!m) continue;
  used.add(name);
  const refs = new Set();
  thisRefs(m, refs);
  for (const r of refs) {
    const mm = members.get(r);
    if (!mm) continue;
    if (ts.isMethodDeclaration(mm)) queue.push(r);
    else if (!PROVIDED.has(r)) props.add(r);
  }
}
// Property declarations we copy (their initialisers: new Map(), 0, ...).
const memberText = [];
for (const p of props) {
  const m = members.get(p);
  memberText.push("  " + m.getText(sf).replace(/^(private |readonly )+/, ""));
}
for (const name of used) memberText.push("  " + members.get(name).getText(sf).replace(/^private /, ""));
memberText.push(auraMethod);

// Top-level declarations the copied code needs (followed through their own references).
const top = new Map();
for (const s of sf.statements) {
  if (s === cls || ts.isImportDeclaration(s)) continue;
  const names = [];
  if (ts.isVariableStatement(s)) for (const d of s.declarationList.declarations) if (ts.isIdentifier(d.name)) names.push(d.name.text);
  if ((ts.isFunctionDeclaration(s) || ts.isInterfaceDeclaration(s) || ts.isTypeAliasDeclaration(s) || ts.isClassDeclaration(s) || ts.isEnumDeclaration(s)) && s.name) names.push(s.name.text);
  for (const n of names) top.set(n, s);
}
const idents = (text) => new Set(text.match(/[A-Za-z_$][A-Za-z0-9_$]*/g) ?? []);
const needTop = new Set();
const tq = [...idents(memberText.join("\n"))];
while (tq.length) {
  const n = tq.shift();
  const s = top.get(n);
  if (!s || needTop.has(s)) continue;
  needTop.add(s);
  for (const i of idents(s.getText(sf))) tq.push(i);
}
const SKIP_TOP = new Set(["serverUrl"]);
const topText = sf.statements.filter((s) => needTop.has(s)).filter((s) => !(ts.isFunctionDeclaration(s) && SKIP_TOP.has(s.name?.text))).map((s) => s.getText(sf).replace(/^export /, ""));

// Imports: keep the names still used, from the files we have.
const body = topText.join("\n\n") + "\n\nexport class WebScene extends WebBase {\n" + memberText.join("\n\n") + "\n}\n";
const bodyIds = idents(body);
const importLines = [];
const moduleMap = { "../fx": "./fx", "../heroFx": "./herofx" };
const fromShim = new Set();
for (const s of sf.statements) {
  if (!ts.isImportDeclaration(s) || !s.importClause) continue;
  const spec = s.moduleSpecifier.text;
  if (spec === "phaser") continue;
  const names = [];
  const nb = s.importClause.namedBindings;
  if (nb && ts.isNamedImports(nb)) for (const e of nb.elements) if (bodyIds.has(e.name.text)) names.push(e.propertyName ? `${e.propertyName.text} as ${e.name.text}` : e.name.text);
  if (s.importClause.name && bodyIds.has(s.importClause.name.text)) names.push(s.importClause.name.text);
  if (!names.length) continue;
  if (/shared\//.test(spec)) importLines.push(`import { ${names.join(", ")} } from "../../../../shared/${spec.split("/").pop()}";`);
  else if (moduleMap[spec]) importLines.push(`import { ${names.join(", ")} } from "${moduleMap[spec]}";`);
  else for (const n of names) fromShim.add(n.split(" as ").pop()); // audio, heroArt, LocalRoom...: from the shim
}
const header = `// GENERATED by roblox/tools/port-web.mjs from client/src/scenes/GameScene.ts. Do not edit.
import { Phaser, WebBase, ${[...fromShim].join(", ")} } from "./phaser";
${importLines.join("\n")}
`;
let out = header + body;
// The web's Colyseus state is untyped; give it the types of what the Roblox side hands in.
out = out
  .replace(/\bstate: any\b/g, "state: WState")
  .replace(/\(z: any, id: string\)/g, "(z: WZone, id: string)")
  .replace(/\bz: any\b/g, "z: WZone")
  .replace(/\(b: any, id: string\)/g, "(b: WBullet, id: string)")
  .replace(/\(e: any, id: string\)/g, "(e: WEnemy, id: string)")
  .replace(/\(p: any, id: string\)/g, "(p: WPlayer, id: string)")
  .replace(/\(q: any, qid: string\)/g, "(q: WPlayer, qid: string)")
  .replace(/\(q: any\)/g, "(q: WPlayer)")
  .replace(/\bp: any\b/g, "p: WPlayer")
  .replace(/let from: any;/g, "let from: WPlayer | undefined;")
  .replace("me?.domain > 0", "(me?.domain ?? 0) > 0")
  .replace(/\(b: any, bid: string\)/g, "(b: WBullet, bid: string)")
  .replace("let hook: any;", "let hook: WZone | undefined;")
  // [...Array(n).keys()]: Luau arrays cannot have holes
  .replace(/\[\.\.\.Array\((\d+)\)\.keys\(\)\]/g, (_, n) => "[" + [...Array(Number(n)).keys()].join(", ") + "]");
out = out.replace("export class WebScene", "interface AuraView { body: Phaser.GameObjects.Image; bar: Phaser.GameObjects.Graphics; label: { y: number } }\n\nexport class WebScene");
out = out.replace(`import { Phaser, WebBase, `, `import { Phaser, WebBase, WState, WZone, WBullet, WEnemy, WPlayer, `);
fs.writeFileSync(path.join(STAGE, "webscene.ts"), out);
console.log(`webscene.ts: ${used.size} methods (${[...used].join(" ")}), ${props.size} fields (${[...props].join(" ")}), ${needTop.size} top-level declarations`);
console.log(`  from the shim: ${[...fromShim].join(" ")}`);

// ------------------------------------------------------------------ fx.ts (combo skills)

let fx = fs.readFileSync(path.join(CLIENT, "fx.ts"), "utf8").replace(/\r\n/g, "\n");
const fxSf = ts.createSourceFile("fx.ts", fx, ts.ScriptTarget.ES2022, true);
const dropFx = new Set(["fxShotTexture", "fxGuide"]); // canvas textures (pre-rendered) and the aim guide
fx = fxSf.statements.filter((s) => !(ts.isFunctionDeclaration(s) && dropFx.has(s.name?.text))).map((s) => s.getText(fxSf)).join("\n\n");
fs.writeFileSync(path.join(STAGE, "fx.ts"), `// GENERATED by roblox/tools/port-web.mjs from client/src/fx.ts. Do not edit.\n` + fixImports(fx).replace("z: any, now: number", "z: WZone, now: number").replace(`import { Phaser } from "./phaser";`, `import { Phaser, WZone } from "./phaser";`) + `\nexport { fxShotTexture } from "./phaser";\n`);

// ------------------------------------------------------------------ heroFx.ts

let hf = fs.readFileSync(path.join(CLIENT, "heroFx.ts"), "utf8").replace(/\r\n/g, "\n");
const hfSf = ts.createSourceFile("heroFx.ts", hf, ts.ScriptTarget.ES2022, true);
// The hero styles use JavaScript regular expressions: Roblox has its own copy (src/shared/herostyle.ts).
const dropHf = new Set(["HeroFxStyle", "ELEMENTS", "BY_ATTACK", "OVERRIDES", "cache", "hashHue", "heroFxStyle"]);
const keep = hfSf.statements.filter((s) => {
  if (ts.isImportDeclaration(s)) return !/shared\/game/.test(s.moduleSpecifier.text);
  const names = ts.isVariableStatement(s) ? s.declarationList.declarations.map((d) => d.name.getText(hfSf)) : [s.name?.text];
  return !names.some((n) => dropHf.has(n));
});
hf = keep.map((s) => s.getText(hfSf)).join("\n\n");
fs.writeFileSync(path.join(STAGE, "herofx.ts"), `// GENERATED by roblox/tools/port-web.mjs from client/src/heroFx.ts. Do not edit.\nimport { heroFxStyle } from "./phaser";\nexport { heroFxStyle };\n` + fixImports(hf) + "\n");
console.log("fx.ts, herofx.ts staged");
