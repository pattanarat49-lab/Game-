// Each skill's own cast effect (user request 2026-12-12: "add beautiful effects to every hero's skills, each
// one different"). Every skill of every hero is given a look: a motif (the shape of the burst: a nova of rays,
// a pillar of light, a comet along the aim...), two particle pictures, a colour shift and a few small
// variations. The looks are handed out once over the whole roster, so no two skills get the same one, and a
// hero's two skills always get different motifs. The client draws them (client/src/heroFx.ts playHeroCastFx)
// in the hero's own colours. Shared so the Roblox port hands out exactly the same looks.

import { LOOK_HERO_IDS, heroOf, SkillDef } from "./game";

export type CastMotif =
  | "nova" // rays bursting out all round
  | "spiral" // sparks winding up round the hero
  | "pillar" // a column of light rising from a ring
  | "comet" // a streak of flares along the aim
  | "crown" // a ring of sparkles over the head
  | "petals" // bits drifting down all round
  | "shards" // a cone of bits flung along the aim
  | "ripples" // rings spreading on the ground, one after another
  | "orbit" // orbs circling the hero
  | "runes" // a magic circle with signs at its four points
  | "embers" // bits rising slowly from the ground
  | "fork" // a zigzag of sparks along the aim
  | "vortex" // bits pulled in from all round into a spinning ring
  | "starfall" // stars dropping onto the spot ahead
  | "fan" // cuts fanned across the aim
  | "cross"; // an X of long flashes

/**
 * The particle pictures (Kenney Particle Pack, client/art/props/fx_*.png) each motif may use: `main` for the
 * shape that makes the motif (the rays of a nova, the circle of runes...), `accent` for the finishing touch.
 */
const POOLS: Record<CastMotif, { main: string[]; accent: string[] }> = {
  nova: { main: ["fx_trace_04", "fx_spark_01", "fx_flare_01", "fx_star_08"], accent: ["fx_circle_02", "fx_magic_05", "fx_star_09", "fx_twirl_01", "fx_spark_05"] },
  spiral: { main: ["fx_star_06", "fx_magic_05", "fx_flame_05", "fx_circle_05"], accent: ["fx_twirl_01", "fx_spark_05", "fx_star_08", "fx_flare_01"] },
  pillar: { main: ["fx_circle_05", "fx_light_02", "fx_magic_05", "fx_fire_01"], accent: ["fx_magic_01", "fx_circle_02", "fx_twirl_01", "fx_scorch_01"] },
  comet: { main: ["fx_flare_01", "fx_star_08", "fx_spark_01", "fx_fire_01"], accent: ["fx_smoke_07", "fx_circle_05", "fx_magic_03", "fx_flame_05", "fx_spark_05"] },
  crown: { main: ["fx_star_06", "fx_star_08", "fx_star_09", "fx_magic_05"], accent: ["fx_flare_01", "fx_circle_02", "fx_twirl_01", "fx_spark_05"] },
  petals: { main: ["fx_star_06", "fx_flame_05", "fx_magic_05", "fx_scratch_01"], accent: ["fx_circle_05", "fx_star_08", "fx_spark_05", "fx_flare_01"] },
  shards: { main: ["fx_scratch_01", "fx_slash_03", "fx_flame_05", "fx_star_06", "fx_dirt_02"], accent: ["fx_spark_05", "fx_muzzle_02", "fx_flare_01", "fx_star_08"] },
  ripples: { main: ["fx_circle_02", "fx_magic_01", "fx_twirl_01"], accent: ["fx_magic_05", "fx_star_09", "fx_spark_05", "fx_flare_01", "fx_circle_05", "fx_magic_03"] },
  orbit: { main: ["fx_circle_05", "fx_magic_05", "fx_star_06", "fx_flare_01"], accent: ["fx_star_08", "fx_spark_05", "fx_star_09", "fx_flame_05"] },
  runes: { main: ["fx_magic_01", "fx_circle_02", "fx_twirl_01"], accent: ["fx_symbol_01", "fx_star_08", "fx_magic_05", "fx_flare_01", "fx_star_06", "fx_spark_05"] },
  embers: { main: ["fx_flame_05", "fx_star_06", "fx_spark_05", "fx_circle_05", "fx_fire_01"], accent: ["fx_scorch_01", "fx_light_02", "fx_circle_05", "fx_magic_03"] },
  fork: { main: ["fx_star_08", "fx_spark_05", "fx_flare_01", "fx_star_06"], accent: ["fx_spark_05", "fx_scorch_01", "fx_flare_01", "fx_star_09", "fx_circle_05"] },
  vortex: { main: ["fx_twirl_01", "fx_smoke_07", "fx_star_06", "fx_magic_05", "fx_dirt_02"], accent: ["fx_magic_03", "fx_circle_02", "fx_twirl_01", "fx_magic_01"] },
  starfall: { main: ["fx_star_09", "fx_star_08", "fx_flare_01", "fx_star_06", "fx_fire_01"], accent: ["fx_spark_05", "fx_fire_01", "fx_circle_05", "fx_scorch_01", "fx_magic_05"] },
  fan: { main: ["fx_slash_03", "fx_scratch_01", "fx_twirl_01", "fx_trace_04"], accent: ["fx_spark_01", "fx_muzzle_02", "fx_flare_01", "fx_star_08", "fx_spark_05"] },
  cross: { main: ["fx_trace_04", "fx_slash_03", "fx_scratch_01"], accent: ["fx_flare_01", "fx_star_09", "fx_spark_05", "fx_light_02", "fx_star_08", "fx_magic_05"] },
};

/** What a skill does, roughly: the motifs that suit it. */
type CastKind = "move" | "aura" | "area" | "shot" | "call";
const MOTIFS: Record<CastKind, CastMotif[]> = {
  move: ["comet", "fork", "fan", "shards", "cross"],
  aura: ["crown", "orbit", "spiral", "embers", "pillar", "petals"],
  area: ["nova", "ripples", "runes", "vortex", "cross", "petals"],
  shot: ["shards", "fan", "comet", "fork", "starfall", "nova"],
  call: ["pillar", "starfall", "runes", "spiral", "petals"],
};

const MOVE_KINDS = ["rush", "kick", "dashkick", "godrush", "grapple", "thunderdash", "seventh", "shieldcharge", "flamedash", "leap", "shadowstep", "bike", "latch", "switch", "swapany", "possess", "dive", "error", "charge", "chargeslash"];
const AURA_KINDS = ["heal", "totem", "shield", "rage", "sprint", "bat", "invis", "boost", "diamond", "titan", "dragonform", "omnitrix", "eat", "gaia", "reflect", "empower", "doves", "mimic", "swap", "yoyo", "revive", "shoulderroll", "immortal", "passive", "bloodhammer", "deathnote", "copyskill", "eater", "reap"];
const SHOT_KINDS = ["wave", "burst", "fireball", "missiles", "card", "fan", "starfinger", "knives", "shuriken", "rubberpunch", "axethrow", "sparks", "leafstorm", "chargeshot", "bluelaser", "purple", "eyebeam", "line", "gatling", "jab", "cross", "sticky", "kunai", "piano", "whip", "petrify"];
const CALL_KINDS = ["summon", "clone", "fakeclone", "wall", "build", "tree", "trojan", "castle", "portal", "truck", "anvil", "meteor", "palm", "jackbox", "bloodtrap"];

function castKind(skill: SkillDef): CastKind {
  const k = skill.kind as string;
  if (k === "combo") {
    const steps = skill.steps ?? [];
    const hits = steps.filter((s) => s.do !== "buff" && s.do !== "heal" && s.do !== "shield" && s.do !== "rewind");
    const first = hits[0]?.do;
    if (!first) return "aura";
    if (first === "dash" || first === "blink" || first === "push") return "move";
    if (first === "shots" || first === "lane" || first === "cone" || first === "lock") return "shot";
    if (first === "drop") return "call";
    return "area";
  }
  if (MOVE_KINDS.includes(k)) return "move";
  if (AURA_KINDS.includes(k)) return "aura";
  if (SHOT_KINDS.includes(k)) return "shot";
  if (CALL_KINDS.includes(k)) return "call";
  return "area";
}

export interface SkillLook {
  motif: CastMotif;
  /** the main particle picture and a second one */
  tex: [string, string];
  /** turn the hero's colour round the colour wheel by this much (0..1) for the second colour */
  hue: number;
  /** how many pieces (a bit more or less than the motif's usual) */
  n: number;
  /** which way it turns: 1 or -1 */
  spin: number;
  /** size, about 1 */
  size: number;
}

/** A fixed number from a text (plain arithmetic, so the Roblox port gets the same numbers). */
function hash(s: string): number {
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (h * 131 + s.charCodeAt(i) * 7 + 3) % 2147483647;
  return h;
}

/** Bits of a hash, without bit operators: (h / 2^shift) mod m. */
function bits(h: number, shift: number, m: number): number {
  return Math.floor(h / 2 ** shift) % m;
}

let table: Map<string, SkillLook> | undefined;

/** Hands out the looks over the whole roster at once: a motif little used yet that suits the skill, then a picture pair nobody has. */
function build(): Map<string, SkillLook> {
  const out = new Map<string, SkillLook>();
  const motifUse = new Map<string, number>();
  const pairUse = new Set<string>();
  for (const id of LOOK_HERO_IDS as string[]) {
    const hero = heroOf(id);
    let first: CastMotif | undefined;
    const slots: [number, SkillDef | undefined][] = [[1, hero.skill], [2, hero.skill2]];
    for (const [slot, skill] of slots) {
      if (!skill || skill.kind === "passive") continue;
      const key = `${id}:${slot}`;
      const h = hash(key);
      const choices = MOTIFS[castKind(skill)].filter((m) => m !== first);
      let motif = choices[0];
      let best = Infinity;
      for (let i = 0; i < choices.length; i++) {
        const m = choices[(i + (h % choices.length)) % choices.length];
        const used = motifUse.get(m) ?? 0;
        if (used < best) [best, motif] = [used, m];
      }
      motifUse.set(motif, best + 1);
      if (slot === 1) first = motif;
      const pool = POOLS[motif];
      const total = pool.main.length * pool.accent.length;
      let tex: [string, string] = [pool.main[0], pool.accent[0]];
      for (let i = 0; i < total; i++) {
        const j = (h + i) % total;
        const a = pool.main[j % pool.main.length];
        const b = pool.accent[Math.floor(j / pool.main.length)];
        if (a === b) continue;
        tex = [a, b];
        if (!pairUse.has(`${motif}|${a}|${b}`)) break;
      }
      pairUse.add(`${motif}|${tex[0]}|${tex[1]}`);
      out.set(key, {
        motif,
        tex,
        hue: slot === 1 ? 0.06 + bits(h, 8, 10) / 100 : 0.38 + bits(h, 8, 25) / 100,
        n: bits(h, 4, 3) - 1,
        spin: bits(h, 12, 2) === 0 ? 1 : -1,
        size: 0.9 + bits(h, 16, 5) * 0.05,
      });
    }
  }
  return out;
}

/** The look of a hero's skill (slot 1 = Q, 2 = E). Heroes off the roster (forms, summons) get one from their id. */
export function skillLook(heroId: string, slot: number): SkillLook {
  table ??= build();
  const found = table.get(`${heroId}:${slot}`);
  if (found) return found;
  const hero = heroOf(heroId);
  const skill = slot === 2 ? hero.skill2 : hero.skill;
  const h = hash(`${heroId}:${slot}`);
  const list = MOTIFS[skill ? castKind(skill) : "area"];
  const motif = list[h % list.length];
  const pool = POOLS[motif];
  const look: SkillLook = { motif, tex: [pool.main[h % pool.main.length], pool.accent[h % pool.accent.length]], hue: 0.1 + (h % 30) / 100, n: 0, spin: 1, size: 1 };
  table.set(`${heroId}:${slot}`, look);
  return look;
}

/** A colour turned round the colour wheel by `turn` (0..1), keeping its brightness. */
export function shiftHue(color: number, turn: number): number {
  const r = (Math.floor(color / 65536) % 256) / 255;
  const g = (Math.floor(color / 256) % 256) / 255;
  const b = (color % 256) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  const s = max === 0 ? 0 : d / max;
  const v = max;
  h = (((h + turn) % 1) + 1) % 1;
  const i = Math.floor(h * 6);
  const f = h * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  const k = i % 6;
  const [rr, gg, bb] = k === 0 ? [v, t, p] : k === 1 ? [q, v, p] : k === 2 ? [p, v, t] : k === 3 ? [p, q, v] : k === 4 ? [t, p, v] : [v, p, q];
  return Math.round(rr * 255) * 65536 + Math.round(gg * 255) * 256 + Math.round(bb * 255);
}
