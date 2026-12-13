// RUBBER GIANT (2026-12-13): E turns the Rubber Pirate into his giant form for 10s, then back.
//   npx tsx test/giant.ts
import { RiftSim, SimBullet, SimEnemy, SimPlayer, SimState } from "../../shared/sim";
import { HEROES, HERO_IDS } from "../../shared/game";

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
sim.addPlayer("p1", "Tester", "joyboy");
sim.pickHero("p1", "joyboy");
sim.setReady("p1", true);
for (let i = 0; i < 300 && state.phase !== "fight"; i++) sim.update(1 / 30);
check(state.phase === "fight", "match starts (phase " + state.phase + ")");
const p = state.players.get("p1")!;
state.players.forEach((q, id) => { if (id !== "p1") { q.stun = 999; q.x = p.x; q.y = p.y - 2000; } });
const idle = { left: false, right: false, up: false, down: false, aim: 0, shoot: false, dash: false, skill: false, skill2: false, charge2: 0, reach: 1 };
p.hp = p.maxHp * 0.8;
const hpBefore = p.hp, qBefore = p.skillCooldown = 3;
sim.setInput("p1", { ...idle, skill2: true });
sim.update(1 / 30);
sim.setInput("p1", idle);
check(p.hero === "joyboygiant", "E turns him into the giant (" + p.hero + ")");
check(Math.abs(p.skillCooldown - (qBefore - 1 / 30)) < 0.05, "Q cooldown untouched (" + p.skillCooldown.toFixed(2) + ")");
check(p.maxHp === HEROES.joyboy.maxHp, "same max HP");
sim.setInput("p1", { ...idle, skill2: true });
for (let i = 0; i < 30 * 9; i++) sim.update(1 / 30);
check(p.hero === "joyboygiant", "still giant at 9s, E does nothing");
sim.setInput("p1", idle);
for (let i = 0; i < 30 * 2; i++) sim.update(1 / 30);
check(p.hero === "joyboy", "back to normal after 10s (" + p.hero + ")");
check(Math.abs(p.hp - hpBefore) < 1, "HP back to what it was");
check(p.skill2Cooldown > 14, "E cooldown starts on turning back (" + p.skill2Cooldown.toFixed(1) + ")");
check(!HERO_IDS.includes("joyboygiant" as any), "giant not selectable");
if (fails) process.exit(1);
