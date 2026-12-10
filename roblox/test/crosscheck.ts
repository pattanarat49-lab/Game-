// Runs the same seeded Bot Duels as test/fuzz.luau with the ORIGINAL TypeScript
// (../shared), printing one line per hero. Compare with the Luau run:
//   npx tsx test/crosscheck.ts > js.txt; lune run test/headless.luau fuzz duel v > lua.txt
import { HERO_IDS } from "../../shared/game";
import { RiftSim, SimBullet, SimEnemy, SimPlayer, SimState } from "../../shared/sim";

let seed = 12345;
Math.random = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const stages = ["duel", "pvp", "pve", "lava", "jungle", "dojo", "classic", "royale", "tutorial"];
const only = process.argv[2];
const heroes = HERO_IDS as string[];
const fmt = (v: unknown) => (typeof v === "number" ? (Number.isInteger(v) ? String(v) : v.toPrecision(10)) : String(v));
heroes.forEach((hero, i) => {
  const hi = i + 1;
  if (process.env.HERO && hero !== process.env.HERO) return;
  const stage = (only ?? stages[(hi - 1) % stages.length]) as any;
  const state: SimState<SimPlayer, SimEnemy, SimBullet> = { stage: "duel", players: new Map(), enemies: new Map(), bullets: new Map(), zones: new Map(), timeStop: 0, timeStopBy: "", reality: 0, realityBy: "", phase: "intermission", wave: 0, phaseTimer: 0, lavaRadius: 0, winner: "", notice: "", botHero: "superman", botLevel: 2, map: 0, scoreA: 0, scoreB: 0 };
  const P = () => ({ name: "", hero: "superman", x: 0, y: 0, aim: 0, hp: 0, maxHp: 0, dead: false, dashing: false, dashCooldown: 0, skillCooldown: 0, skill2Cooldown: 0, respawnIn: 0, score: 0, color: 0, attackSeq: 0, skillSeq: 0, skill2Seq: 0, owner: "", titan: 0, warp: 0, mt: 0, kbx: 0, kby: 0, kbSeq: 0, mode: 0, revive: 0, barrier: 0, latch: 0, beam: 0, buff: 0, power: 1, active2: 0, ready: false, stun: 0, big: 0, slow: 0, root: 0, slowPct: 0, silence: 0, taunt: 0, vanish: 0, domain: 0, link: "", disguise: "", team: 0, lives: 0, late: false, stats: "", shield: 0, stand: false, kos: 0, assists: 0, falls: 0, dealt: 0, taken: 0, title: "", mastery: 0 });
  const sim = new RiftSim(state, {
    player: P as any,
    enemy: () => ({ kind: "cinderling", x: 0, y: 0, hp: 0, maxHp: 0, hitFlash: 0, beamState: 0, beamAngle: 0, move: 0, stun: 0, big: 0, slow: 0, root: 0 }) as any,
    bullet: () => ({ kind: "snipe", x: 0, y: 0, vx: 0, vy: 0, hostile: false }) as any,
    zone: () => ({ kind: "", x: 0, y: 0, radius: 0, life: 0, maxLife: 0 }),
  }, stage);
  sim.addPlayer("p1", "Tester", hero);
  if (stage === "pvp" || stage === "pve") {
    sim.pickHero("p1", hero);
    sim.setReady("p1", true);
  }
  if (stage === "duel" || stage === "pvp") sim.addBot(heroes[(hi * 7) % heroes.length]);
  if (stage === "pve") sim.setBot(heroes[(hi * 5) % heroes.length]);
  for (let step = 1; step <= 30 * 25; step++) {
    const r = Math.random;
    sim.setInput("p1", { left: r() < 0.3, right: r() < 0.3, up: r() < 0.3, down: r() < 0.3, aim: r() * 6.283, shoot: r() < 0.5, dash: r() < 0.05, skill: r() < 0.08, skill2: r() < 0.08, charge2: r() * 2, reach: r() });
    sim.update(1 / 30);
    if (process.env.TRACE) { const b = state.players.get("bot"); const q = state.players.get("p1")!; console.log(step, q.x.toFixed(4), q.y.toFixed(4), q.hp.toFixed(4), b ? b.x.toFixed(4) + " " + b.y.toFixed(4) + " " + b.hp.toFixed(4) : "-", state.bullets.size, state.zones.size, seed); if (step >= Number(process.env.FROM ?? 1) && step <= Number(process.env.TO ?? 107)) state.players.forEach((b, id) => { const br = (sim as any).brains.get(id); console.log("  P", id, b.hero, b.x.toFixed(3), b.y.toFixed(3), b.aim.toFixed(3), b.hp.toFixed(2), br?.input.aim.toFixed(4), br?.attackTimer?.toFixed(4), JSON.stringify(br?.bot ? [br.bot.strafe, br.bot.strafeTimer.toFixed(4), br.bot.think.toFixed(4), br.bot.aimErr.toFixed(4)] : 0)); }); if (step >= 106 && step <= 108) state.bullets.forEach((b, id) => console.log("  B", id, b.kind, b.x.toFixed(3), b.y.toFixed(3), b.vx.toFixed(3), b.vy.toFixed(3))); }
  }
  if (process.env.TRACE) process.exit(0);
  const p = state.players.get("p1")!;
  console.log([hero, stage, "hp", fmt(p.hp), "dealt", fmt(p.dealt), "kos", p.kos, "falls", p.falls, "enemies", state.enemies.size, "phase", state.phase, "wave", state.wave].join(" "));
});
