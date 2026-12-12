// Classic 1v1 map pads (2026-12-12): walk onto the jump pad -> thrown over the steel wall into the side
// grass; stand on the heal pad -> HP comes back.  npx tsx test/pads.ts
import { RiftSim, SimBullet, SimEnemy, SimPlayer, SimState } from "../../shared/sim";
import { CLASSIC_MAPS, DUEL_MAP, inBush, PAD_RADIUS } from "../../shared/maps";

const state: SimState<SimPlayer, SimEnemy, SimBullet> = { stage: "classic", players: new Map(), enemies: new Map(), bullets: new Map(), zones: new Map(), timeStop: 0, timeStopBy: "", reality: 0, realityBy: "", phase: "select", wave: 0, phaseTimer: 0, lavaRadius: 0, winner: "", notice: "", botHero: "superman", botLevel: 0, map: 0, scoreA: 0, scoreB: 0 };
const P = () => ({ name: "", hero: "superman", x: 0, y: 0, aim: 0, hp: 0, maxHp: 0, dead: false, dashing: false, dashCooldown: 0, skillCooldown: 0, skill2Cooldown: 0, respawnIn: 0, score: 0, color: 0, attackSeq: 0, skillSeq: 0, skill2Seq: 0, owner: "", titan: 0, warp: 0, mt: 0, kbx: 0, kby: 0, kbSeq: 0, mode: 0, revive: 0, barrier: 0, latch: 0, beam: 0, buff: 0, power: 1, active2: 0, ready: false, stun: 0, big: 0, slow: 0, root: 0, slowPct: 0, silence: 0, taunt: 0, vanish: 0, domain: 0, link: "", disguise: "", team: 0, lives: 0, late: false, stats: "", shield: 0, stand: false, kos: 0, assists: 0, falls: 0, dealt: 0, taken: 0, title: "", mastery: 0 });
const sim = new RiftSim(state, {
  player: P as any,
  enemy: () => ({ kind: "cinderling", x: 0, y: 0, hp: 0, maxHp: 0, hitFlash: 0, beamState: 0, beamAngle: 0, move: 0, stun: 0, big: 0, slow: 0, root: 0 }) as any,
  bullet: () => ({ kind: "snipe", x: 0, y: 0, vx: 0, vy: 0, hostile: false }) as any,
  zone: () => ({ kind: "", x: 0, y: 0, radius: 0, life: 0, maxLife: 0 }),
}, "classic");
let fails = 0;
const check = (ok: boolean, what: string) => {
  console.log((ok ? "ok   " : "FAIL ") + what);
  if (!ok) fails++;
};
sim.classicTeamSize = 1;
sim.setMap(0);
check(state.map === 0, "1v1 refuses a 3v3 map... (map stays as it was)");
sim.setMap(DUEL_MAP);
check(state.map === DUEL_MAP, `1v1 takes the duel map (${CLASSIC_MAPS[DUEL_MAP].name})`);
const m = CLASSIC_MAPS[DUEL_MAP];
check(m.spawns[1].length === 1 && m.spawns[2].length === 1, "one spawn a side");
check((m.pads ?? []).length === 4, "4 pads (2 heal, 2 jump)");
sim.addPlayer("p1", "Tester", "superman");
sim.pickHero("p1", "superman");
sim.setReady("p1", true);
for (let i = 0; i < 200 && state.phase !== "fight"; i++) sim.update(1 / 30);
check(state.phase === "fight", "match starts (phase " + state.phase + ")");
const p = state.players.get("p1")!;
const idle = { left: false, right: false, up: false, down: false, aim: 0, shoot: false, dash: false, skill: false, skill2: false, charge2: 0, reach: 1 };
for (const pad of m.pads!) {
  // stand just beside the pad, then step onto it
  p.x = pad.kind === "heal" ? pad.x : pad.x - PAD_RADIUS - 12; // heal: stand right on it
  p.y = pad.y;
  p.warp = (p.warp + 1) % 256;
  p.dead = false;
  p.stun = 0;
  if (pad.kind === "heal") {
    p.hp = p.maxHp * 0.3;
    p.shield = 5; // keep the bot's shots out of the heal reading
  }
  const hp0 = p.hp;
  sim.setInput("p1", pad.kind === "heal" ? idle : { ...idle, right: true });
  let flew = false;
  let maxLatch = 0;
  for (let i = 0; i < 60; i++) {
    if (pad.kind === "heal") state.players.forEach((q) => { if (q !== p) q.stun = 1; }); // the bot must not push us off the pad
    if (pad.kind === "heal" && Math.hypot(p.x - pad.x, p.y - pad.y) < 4) sim.setInput("p1", idle);
    sim.update(1 / 30);
    if (p.latch > 0 && !flew) {
      flew = true;
      sim.setInput("p1", idle);
    }
    maxLatch = Math.max(maxLatch, p.latch);
  }
  if (pad.kind === "jump") {
    const d = Math.hypot(p.x - pad.tx, p.y - pad.ty);
    check(flew && d < 12 && inBush(m, p.x, p.y), `jump pad at ${pad.x.toFixed(0)},${pad.y.toFixed(0)}: landed ${d.toFixed(1)} px from target, in grass`);
  } else {
    if (process.env.DEBUG) console.log(p.x, p.y, p.dead, p.hp);
    check(p.hp > hp0 + p.maxHp * 0.03, // 2s on the pad: 0.06 x 0.4 x 2 = 4.8%
      `heal pad at ${pad.x.toFixed(0)},${pad.y.toFixed(0)}: hp ${hp0.toFixed(0)} -> ${p.hp.toFixed(0)} / ${p.maxHp}`);
  }
}
console.log(fails ? `${fails} FAILED` : "all ok");
process.exit(fails ? 1 : 0);
