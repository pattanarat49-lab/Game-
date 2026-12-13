import { RiftSim, SimBullet, SimEnemy, SimPlayer, SimState } from "/home/user/game-/shared/sim";
import { CLASSIC_MAPS, DUEL_MAP, inBush, bushPatches } from "/home/user/game-/shared/maps";
const P = () => ({ name: "", hero: "superman", x: 0, y: 0, aim: 0, hp: 0, maxHp: 0, dead: false, dashing: false, dashCooldown: 0, skillCooldown: 0, skill2Cooldown: 0, respawnIn: 0, score: 0, color: 0, attackSeq: 0, skillSeq: 0, skill2Seq: 0, owner: "", titan: 0, warp: 0, mt: 0, kbx: 0, kby: 0, kbSeq: 0, mode: 0, revive: 0, barrier: 0, latch: 0, beam: 0, buff: 0, power: 1, active2: 0, ready: false, stun: 0, big: 0, slow: 0, root: 0, slowPct: 0, silence: 0, taunt: 0, vanish: 0, domain: 0, link: "", disguise: "", team: 0, lives: 0, late: false, stats: "", shield: 0, stand: false, kos: 0, assists: 0, falls: 0, dealt: 0, taken: 0, title: "", mastery: 0 });
function mk(stage: string) {
  const state: SimState<SimPlayer, SimEnemy, SimBullet> = { stage, players: new Map(), enemies: new Map(), bullets: new Map(), zones: new Map(), timeStop: 0, timeStopBy: "", reality: 0, realityBy: "", phase: "select", wave: 0, phaseTimer: 0, lavaRadius: 0, winner: "", notice: "", botHero: "superman", botLevel: 0, map: 0, scoreA: 0, scoreB: 0 } as any;
  const sim = new RiftSim(state, { player: P as any, enemy: () => ({ kind: "cinderling", x: 0, y: 0, hp: 0, maxHp: 0, hitFlash: 0, beamState: 0, beamAngle: 0, move: 0, stun: 0, big: 0, slow: 0, root: 0 }) as any, bullet: () => ({ kind: "snipe", x: 0, y: 0, vx: 0, vy: 0, hostile: false }) as any, zone: () => ({ kind: "", x: 0, y: 0, radius: 0, life: 0, maxLife: 0 }) }, stage as any);
  return { state, sim };
}
let fails = 0;
const check = (ok: boolean, w: string) => { console.log((ok ? "ok   " : "FAIL ") + w); if (!ok) fails++; };
const idle = { left: false, right: false, up: false, down: false, aim: Math.PI, shoot: false, dash: false, skill: false, skill2: false, charge2: 0, reach: 1 };
function trial(view: any, place?: (p: any, b: any, sim: any, state: any) => void, stage = "pvp") {
  const { state, sim } = mk(stage);
  if (stage === "classic") { (sim as any).classicTeamSize = 1; sim.setMap(DUEL_MAP); }
  sim.addPlayer("p1", "T", "deku"); sim.pickHero("p1", "deku"); sim.setReady("p1", true); sim.addPlayer("p2", "U", "superman"); sim.pickHero("p2", "superman"); sim.setReady("p2", true);
  for (let i = 0; i < 300 && state.phase !== "fight"; i++) sim.update(1 / 30);
  for (let i = 0; i < 90; i++) sim.update(1 / 30);
  const p = state.players.get("p1")!;
  const b = [...state.players.values()].find((q) => q !== p && !q.owner)!;
  if (!b) { console.log("no foe", [...state.players.keys()], state.phase); return -1; }
  p.x = 300; p.y = 300; b.x = 450; b.y = 300; p.skillCooldown = 0; b.stun = 5; b.root = 0;
  place?.(p, b, sim, state);
  p.warp++; b.warp++;
  sim.setInput("p1", { ...idle, skill: true, ...view });
  sim.update(1 / 30);
  sim.setInput("p1", { ...idle, ...view });
  sim.update(1 / 30);
  return b.root;
}
check(trial({}) > 0, "no view sent (bot/web): whip catches foe 150 away");
check(trial({ viewX: 300, viewY: 300, viewW: 600, viewH: 300 }) > 0, "foe on screen: caught");
check(trial({ viewX: 300, viewY: 300, viewW: 200, viewH: 300 }) === 0, "foe off screen: not caught");
// classic: foe in a bush
const m = CLASSIC_MAPS[DUEL_MAP];
let bush: [number, number] | undefined, open: [number, number] | undefined;
for (let y = 20; y < 2000 && !bush; y += 8) for (let x = 20; x < 2000; x += 8) if (inBush(m, x, y)) { bush = [x, y]; break; }
console.log("bush at", bush);
const put = (fx: number, fy: number, mx: number, my: number) => (p: any, b: any) => { [p.x, p.y, b.x, b.y] = [mx, my, fx, fy]; };
const [bx, by] = bush!;
// find a non-bush, non-wall spot ~100 px away for the caster
let me: [number, number] | undefined;
for (const [dx, dy] of [[100, 0], [-100, 0], [0, 100], [0, -100], [80, 60], [-80, 60], [80, -60], [-80, -60]]) if (!inBush(m, bx + dx, by + dy)) { me = [bx + dx, by + dy]; break; }
check(trial({}, put(bx, by, me![0], me![1]), "classic") === 0, "classic: foe in tall grass is not locked");
check(trial({}, put(bx, by, bx + 2, by), "classic") > 0, "classic: same patch sees in -> locked");
check(trial({}, put(me![0], me![1], bx, by), "classic") > 0, "classic: caster in grass, foe outside -> locked");
process.exit(fails ? 1 : 0);
