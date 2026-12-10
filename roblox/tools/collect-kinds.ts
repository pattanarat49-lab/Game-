// Plays every hero in seeded Bot Duels with the original TypeScript game (../shared) and lists
// which bullet and zone kinds each one makes, so the Roblox client can draw them all.
//   npx tsx tools/collect-kinds.ts > kinds.json
import { HERO_IDS } from "../../shared/game";
import { RiftSim, SimBullet, SimEnemy, SimPlayer, SimState } from "../../shared/sim";

let seed = 777;
Math.random = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const heroes = HERO_IDS as string[];
const out: Record<string, { bullets: string[]; zones: string[] }> = {};
for (const [i, hero] of heroes.entries()) {
  const bullets = new Set<string>();
  const zones = new Set<string>();
  for (const bot of [heroes[(i * 7 + 3) % heroes.length], heroes[(i * 11 + 5) % heroes.length]]) {
    const state: SimState<SimPlayer, SimEnemy, SimBullet> = { stage: "duel", players: new Map(), enemies: new Map(), bullets: new Map(), zones: new Map(), timeStop: 0, timeStopBy: "", reality: 0, realityBy: "", phase: "intermission", wave: 0, phaseTimer: 0, lavaRadius: 0, winner: "", notice: "", botHero: "superman", botLevel: 2, map: 0, scoreA: 0, scoreB: 0 } as any;
    const P = () => ({ name: "", hero: "superman", x: 0, y: 0, aim: 0, hp: 0, maxHp: 0, dead: false, dashing: false, dashCooldown: 0, skillCooldown: 0, skill2Cooldown: 0, respawnIn: 0, score: 0, color: 0, attackSeq: 0, skillSeq: 0, skill2Seq: 0, owner: "", titan: 0, warp: 0, mt: 0, kbx: 0, kby: 0, kbSeq: 0, mode: 0, revive: 0, barrier: 0, latch: 0, beam: 0, buff: 0, power: 1, active2: 0, ready: false, stun: 0, big: 0, slow: 0, root: 0, slowPct: 0, silence: 0, taunt: 0, vanish: 0, domain: 0, link: "", disguise: "", team: 0, lives: 0, late: false, stats: "", shield: 0, stand: false, kos: 0, assists: 0, falls: 0, dealt: 0, taken: 0, title: "", mastery: 0 });
    const sim = new RiftSim(state, {
      player: P as any,
      enemy: () => ({ kind: "cinderling", x: 0, y: 0, hp: 0, maxHp: 0, hitFlash: 0, beamState: 0, beamAngle: 0, move: 0, stun: 0, big: 0, slow: 0, root: 0 }) as any,
      bullet: () => ({ kind: "snipe", x: 0, y: 0, vx: 0, vy: 0, hostile: false }) as any,
      zone: () => ({ kind: "", x: 0, y: 0, radius: 0, life: 0, maxLife: 0 }),
    }, "duel");
    sim.addPlayer("p1", "Tester", hero);
    sim.addBot(bot);
    for (let step = 1; step <= 30 * 40; step++) {
      const r = Math.random;
      const me = state.players.get("p1");
      const foe = state.players.get("bot");
      const aim = me && foe ? Math.atan2(foe.y - me.y, foe.x - me.x) : r() * 6.283;
      sim.setInput("p1", { left: r() < 0.3, right: r() < 0.3, up: r() < 0.3, down: r() < 0.3, aim, shoot: r() < 0.6, dash: r() < 0.03, skill: r() < 0.1, skill2: r() < 0.1, charge2: r() * 3, reach: r() });
      sim.update(1 / 30);
      state.bullets.forEach((b) => bullets.add(b.kind)); // (the bot's too: every kind needs drawing anyway)
      state.zones.forEach((z) => zones.add(z.kind.replace(/:[0-9.e+-]+(?=:|$)/g, ":#")));
    }
  }
  out[hero] = { bullets: [...bullets].sort(), zones: [...zones].sort() };
}
console.log(JSON.stringify(out, null, 1));
