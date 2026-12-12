// COCKROACH SHOT (2026-12-12): roaches run on, bounce off walls up to 3 times, and vanish on their
// last bounce (soon after) or when they hit a foe.  npx tsx test/roach.ts
import { RiftSim, SimBullet, SimEnemy, SimPlayer, SimState } from "../../shared/sim";

const state: SimState<SimPlayer, SimEnemy, SimBullet> = { stage: "duel", players: new Map(), enemies: new Map(), bullets: new Map(), zones: new Map(), timeStop: 0, timeStopBy: "", reality: 0, realityBy: "", phase: "select", wave: 0, phaseTimer: 0, lavaRadius: 0, winner: "", notice: "", botHero: "golem", botLevel: 0, map: 0, scoreA: 0, scoreB: 0 };
const P = () => ({ name: "", hero: "superman", x: 0, y: 0, aim: 0, hp: 0, maxHp: 0, dead: false, dashing: false, dashCooldown: 0, skillCooldown: 0, skill2Cooldown: 0, respawnIn: 0, score: 0, color: 0, attackSeq: 0, skillSeq: 0, skill2Seq: 0, owner: "", titan: 0, warp: 0, mt: 0, kbx: 0, kby: 0, kbSeq: 0, mode: 0, revive: 0, barrier: 0, latch: 0, beam: 0, buff: 0, power: 1, active2: 0, ready: false, stun: 0, big: 0, slow: 0, root: 0, slowPct: 0, silence: 0, taunt: 0, vanish: 0, domain: 0, link: "", disguise: "", team: 0, lives: 0, late: false, stats: "", shield: 0, stand: false, kos: 0, assists: 0, falls: 0, dealt: 0, taken: 0, title: "", mastery: 0 });
const sim = new RiftSim(state, {
  player: P as any,
  enemy: () => ({ kind: "cinderling", x: 0, y: 0, hp: 0, maxHp: 0, hitFlash: 0, beamState: 0, beamAngle: 0, move: 0, stun: 0, big: 0, slow: 0, root: 0 }) as any,
  bullet: () => ({ kind: "snipe", x: 0, y: 0, vx: 0, vy: 0, hostile: false }) as any,
  zone: () => ({ kind: "", x: 0, y: 0, radius: 0, life: 0, maxLife: 0 }),
}, "duel");
let fails = 0;
const check = (ok: boolean, what: string) => {
  console.log((ok ? "ok   " : "FAIL ") + what);
  if (!ok) fails++;
};
sim.addPlayer("p1", "Tester", "usopp");
sim.pickHero("p1", "usopp");
sim.setReady("p1", true);
for (let i = 0; i < 300 && state.phase !== "fight"; i++) sim.update(1 / 30);
check(state.phase === "fight", "match starts (phase " + state.phase + ")");
const p = state.players.get("p1")!;
// park the bot far away and frozen, so roaches only meet walls
state.players.forEach((q, id) => { if (id !== "p1") { q.stun = 999; q.x = p.x; q.y = p.y - 2000; } });
const idle = { left: false, right: false, up: false, down: false, aim: 0, shoot: false, dash: false, skill: false, skill2: false, charge2: 0, reach: 1 };
sim.setInput("p1", { ...idle, skill2: true });
sim.update(1 / 30);
sim.setInput("p1", idle);
const flips = new Map<string, number>();
const dirs = new Map<string, [number, number]>();
let maxAlive = 0, seen = 0, t = 0, lastGone = 0;
for (let i = 0; i < 30 * 12; i++) {
  state.players.forEach((q, id) => { if (id !== "p1") q.stun = 999; });
  sim.update(1 / 30);
  t += 1 / 30;
  let alive = 0;
  state.bullets.forEach((b, id) => {
    if (!b.kind.startsWith("fxo:roach")) return;
    alive++;
    if (!dirs.has(id)) { seen++; dirs.set(id, [b.vx, b.vy]); flips.set(id, 0); }
    const [vx, vy] = dirs.get(id)!;
    if (Math.sign(vx) !== Math.sign(b.vx) || Math.sign(vy) !== Math.sign(b.vy)) flips.set(id, flips.get(id)! + 1);
    dirs.set(id, [b.vx, b.vy]);
  });
  if (alive) lastGone = t;
  maxAlive = Math.max(maxAlive, alive);
}
const counts = [...flips.values()];
console.log("roaches", seen, "bounces each", counts.join(","), "last roach gone at", lastGone.toFixed(2) + "s");
check(seen === 10, "10 roaches burst out");
check(counts.every((c) => c <= 3), "no roach bounces more than 3 times");
check(counts.filter((c) => c === 3).length >= 8, "most roaches bounce 3 times before vanishing");
check(lastGone < 11.5, "all roaches gone within their 1200px run");
// A roach that meets a foe vanishes on it and freezes it.
state.bullets.clear();
const bot = sim.addPlayer("p2", "Foe", "golem") as SimPlayer;
bot!.stun = 0; bot!.x = p.x + 60; bot!.y = p.y; bot!.shield = 0;
sim.setInput("p1", { ...idle, skill2: true });
p.skill2Cooldown = 0;
p.aim = 0;
sim.update(1 / 30);
sim.setInput("p1", idle);
let stunned = false;
for (let i = 0; i < 60; i++) { sim.update(1 / 30); if (bot!.stun > 0.5) stunned = true; }
check(stunned, "a roach freezes the foe it touches");
process.exit(fails ? 1 : 0);
