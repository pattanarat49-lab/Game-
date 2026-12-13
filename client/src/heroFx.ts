// Per-hero effect styles (2026-10-09): every hero gets its own colour and particle textures for the flash of a
// basic attack and the burst of casting a skill. The textures are Kenney's Particle Pack (CC0), white so they
// can be tinted (client/art/props/fx_*.png, sources in client/art/textures/SOURCES.md).
// A hero's element is read from its name, blurb and skill names (fire, ice, lightning...); heroes with no
// clear element get a look from their attack style and a colour of their own.

import Phaser from "phaser";
import { heroOf } from "../../shared/game";
import { shiftHue, skillLook } from "../../shared/skillfx";

export interface HeroFxStyle {
  color: number;
  /** a lighter colour for the core of flashes */
  core: number;
  /** flash at the hand on a basic attack (rotated along the aim) */
  attack: string;
  /** small particles thrown out by attacks and casts */
  bits: string[];
  /** the circle on the ground when a skill is cast */
  ring: string;
}

const ELEMENTS: { re: RegExp; color: number; core: number; bits: string[]; ring: string; attack?: string }[] = [
  { re: /\b(heal|healer|medic|holy|angel|saint|priest|paladin|cherry)\b/, color: 0xffe27a, core: 0xfffbe0, bits: ["fx_star_06", "fx_symbol_01"], ring: "fx_light_02" },
  { re: /\bfire\b|flame|burn|blaze|magma|pyro|ember|meteor|phoenix|lava|inferno|akainu|rengoku|\bace\b/, color: 0xff6a1a, core: 0xffe0a0, bits: ["fx_flame_05", "fx_fire_01"], ring: "fx_circle_02", attack: "fx_scorch_01" },
  { re: /\bice\b|frost|cryo|snow|freez|blizzard|glacier|aokiji/, color: 0x7ae0ff, core: 0xeafcff, bits: ["fx_star_06", "fx_flare_01"], ring: "fx_circle_02" },
  { re: /lightning|thunder|volt|\bbolt|electric|zap|static|kirin/, color: 0xffe23a, core: 0xffffd0, bits: ["fx_spark_01", "fx_spark_05"], ring: "fx_circle_02", attack: "fx_spark_01" },
  { re: /blood|vampire|crimson/, color: 0xff2a3a, core: 0xffb0b0, bits: ["fx_scorch_01", "fx_star_06"], ring: "fx_magic_01" },
  { re: /shadow|dark|curse|demon|void|death|soul|reaper|ghoul|necro|abyss|hollow|ninja/, color: 0xa04aff, core: 0xe8c8ff, bits: ["fx_twirl_01", "fx_smoke_07"], ring: "fx_magic_01" },
  { re: /water|\bsea\b|wave|ocean|rain|tide|fishman|jinbe/, color: 0x3a9aff, core: 0xd0f0ff, bits: ["fx_circle_05", "fx_star_06"], ring: "fx_circle_02" },
  { re: /tree|leaf|plant|druid|moss|nature|jungle|forest|flower|vine|wood style|toad|sage/, color: 0x5ae05a, core: 0xe0ffd0, bits: ["fx_star_06", "fx_magic_05"], ring: "fx_magic_01" },
  { re: /wind|storm|hurricane|tornado|\bair\b|\bsky\b|gale|cyclone/, color: 0xa8fff0, core: 0xffffff, bits: ["fx_twirl_01", "fx_trace_04"], ring: "fx_twirl_01" },
  { re: /rock|stone|earth|sand|golem|quake|titan|geo|mountain|iron|anvil|smith/, color: 0xd0a060, core: 0xfff0d0, bits: ["fx_dirt_02", "fx_smoke_07"], ring: "fx_circle_02" },
  { re: /robot|laser|cyber|plasma|tech|hacker|machine|mecha|cyborg|android|gadget|beam|genos/, color: 0x3affd0, core: 0xe0fff8, bits: ["fx_spark_05", "fx_flare_01"], ring: "fx_circle_02" },
  { re: /time|chrono|portal|space|cosmic|galaxy|star\b|gravity|dimension|world/, color: 0x9a8aff, core: 0xf0eaff, bits: ["fx_star_08", "fx_magic_03"], ring: "fx_magic_01" },
  { re: /poison|venom|toxic|insect|snake|acid/, color: 0xb0ff3a, core: 0xf0ffd0, bits: ["fx_smoke_07", "fx_circle_05"], ring: "fx_magic_01" },
  { re: /light\b|sun|solar|radiant|glow/, color: 0xfff07a, core: 0xffffff, bits: ["fx_star_09", "fx_flare_01"], ring: "fx_light_02" },
];

const BY_ATTACK: Record<string, { attack: string; bits: string[]; ring: string }> = {
  punch: { attack: "fx_star_08", bits: ["fx_star_06", "fx_dirt_02"], ring: "fx_circle_02" },
  sword: { attack: "fx_slash_03", bits: ["fx_star_06", "fx_scratch_01"], ring: "fx_circle_02" },
  rifle: { attack: "fx_muzzle_02", bits: ["fx_flare_01", "fx_smoke_07"], ring: "fx_circle_02" },
  lightning: { attack: "fx_spark_01", bits: ["fx_spark_05", "fx_star_06"], ring: "fx_circle_02" },
  magic: { attack: "fx_magic_05", bits: ["fx_star_06", "fx_magic_03"], ring: "fx_magic_01" },
  flame: { attack: "fx_scorch_01", bits: ["fx_flame_05", "fx_fire_01"], ring: "fx_circle_02" },
};

/** A few heroes whose look the words above get wrong. */
const OVERRIDES: Record<string, Partial<HeroFxStyle>> = {
  bakugo: { color: 0xff8a2a, core: 0xfff0c0, bits: ["fx_fire_01", "fx_smoke_07"], ring: "fx_circle_02" }, // explosions
  deku: { color: 0x5aff7a, core: 0xe8ffe8, bits: ["fx_spark_01", "fx_spark_05"] }, // green sparks of power
  killua: { color: 0x7ad8ff, core: 0xffffff }, // blue lightning
  gojo: { color: 0x4aa8ff, core: 0xe0f4ff }, // blue and purple void
  piarre: { color: 0x3a9aff, core: 0xdff0ff, bits: ["fx_spark_01", "fx_star_06"], ring: "fx_circle_02" }, // blue punches (his "lightning-fast" jab read as yellow lightning)
  gaara: { color: 0xd8b070, core: 0xe6c88a, bits: ["fx_dirt_02", "fx_smoke_07"], ring: "fx_circle_02" }, // sand (his name's "Ninja" read as purple shadow)
  omni: { color: 0x5aff6a, core: 0xe8ffe8, bits: ["fx_spark_05", "fx_star_06"], ring: "fx_circle_02" },
};

const cache = new Map<string, HeroFxStyle>();

function hashHue(id: string): number {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return (h % 360) / 360;
}

export function heroFxStyle(id: string): HeroFxStyle {
  let s = cache.get(id);
  if (s) return s;
  const hero = heroOf(id);
  // the name says the most, then the skill names, then the blurb
  const texts = [`${id} ${hero.name}`, `${hero.skill?.name ?? ""} ${hero.skill2?.name ?? ""}`, hero.blurb].map((t) => t.toLowerCase());
  const base = BY_ATTACK[hero.attack] ?? BY_ATTACK.magic;
  let el: (typeof ELEMENTS)[number] | undefined;
  for (const t of texts) if ((el = ELEMENTS.find((e) => e.re.test(t)))) break;
  if (el) s = { color: el.color, core: el.core, attack: hero.attack === "sword" || hero.attack === "punch" || hero.attack === "rifle" ? base.attack : el.attack ?? base.attack, bits: el.bits, ring: el.ring };
  else {
    // no element: a colour of its own, picked from the id so it stays the same every game
    const c = Phaser.Display.Color.HSVToRGB(hashHue(id), 0.65, 1) as Phaser.Types.Display.ColorObject;
    const k = Phaser.Display.Color.HSVToRGB(hashHue(id), 0.15, 1) as Phaser.Types.Display.ColorObject;
    s = { color: Phaser.Display.Color.GetColor(c.r, c.g, c.b), core: Phaser.Display.Color.GetColor(k.r, k.g, k.b), ...base };
  }
  s = { ...s, ...OVERRIDES[id] };
  cache.set(id, s);
  return s;
}

/** Effect images on screen right now: past the cap new ones are skipped, so a big fight stays smooth. */
const live = new Set<Phaser.GameObjects.Image>();
/** Set by the game when the frame rate stays low: fewer effects from then on. */
export const fxQuality = { low: false };
const maxLive = () => (fxQuality.low ? 16 : 48);

function flash(scene: Phaser.Scene, key: string, x: number, y: number, tint: number, opts: { scale: number; to: number; ms: number; rot?: number; alpha?: number; depth?: number; spin?: number; dx?: number; dy?: number; add?: boolean; shadow?: boolean }) {
  if (live.size >= maxLive()) for (const img of live) if (!img.scene) live.delete(img); // gone with a finished game
  if (live.size >= maxLive() || !scene.textures.exists(key)) return;
  // nothing to draw for a fight off the screen
  const view = scene.cameras.main.worldView;
  if (x < view.x - 60 || x > view.right + 60 || y < view.y - 60 || y > view.bottom + 60) return;
  const depth = opts.depth ?? 958;
  const make = (t: number, a: number, d: number, blend: number, grow: number) => {
    const img = scene.add.image(x, y + (grow > 1 ? 1 : 0), key).setTint(t).setBlendMode(blend).setScale(opts.scale * grow).setRotation(opts.rot ?? 0).setAlpha(a).setDepth(d);
    live.add(img);
    // one tween: the shape keeps its strength most of the way, then fades out at the end
    scene.tweens.add({
      targets: img,
      scale: opts.to * grow,
      x: x + (opts.dx ?? 0),
      y: y + (grow > 1 ? 1 : 0) + (opts.dy ?? 0),
      rotation: (opts.rot ?? 0) + (opts.spin ?? 0),
      alpha: { value: 0, ease: "Quad.easeIn" },
      duration: opts.ms,
      ease: "Cubic.easeOut",
      onComplete: () => {
        live.delete(img);
        img.destroy();
      },
    });
  };
  // a dark copy underneath so the colour reads on bright floors too (only for the big shapes)
  if (opts.shadow && opts.scale >= 0.35 && !fxQuality.low && live.size < maxLive() / 2) make(0x000000, 0.45 * (opts.alpha ?? 1), depth - 0.5, Phaser.BlendModes.NORMAL, 1.12);
  make(tint, opts.alpha ?? 1, depth, opts.add ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL, 1);
}

/** A basic attack: a coloured flash at the hand, along the aim, and a couple of sparks. */
export function playHeroAttackFx(scene: Phaser.Scene, heroId: string, x: number, y: number, aim: number) {
  const s = heroFxStyle(heroId);
  const hx = x + Math.cos(aim) * 22; // out in front, clear of the hero's face
  const hy = y - 6 + Math.sin(aim) * 22;
  const rot = s.attack === "fx_muzzle_02" ? aim + Math.PI / 2 : s.attack === "fx_slash_03" ? aim : Math.random() * Math.PI;
  flash(scene, s.attack, hx, hy, s.color, { scale: 0.5, to: 0.95, ms: 230, rot, alpha: 1, shadow: true });
  flash(scene, "fx_circle_05", hx, hy, s.core, { scale: 0.4, to: 0.8, ms: 170, alpha: 0.8, add: true });
  for (let i = 0; i < 2; i++) {
    const a = aim + (Math.random() - 0.5) * 1.2;
    const d = 18 + Math.random() * 18;
    flash(scene, s.bits[i % s.bits.length], hx, hy, s.color, { scale: 0.6, to: 0.2, ms: 360, dx: Math.cos(a) * d, dy: Math.sin(a) * d, spin: 2 });
  }
}

/** Run `fn` a little later (the pieces of a cast that come one after another). */
function later(scene: Phaser.Scene, ms: number, fn: () => void) {
  if (ms <= 0) fn();
  else scene.time.delayedCall(ms, fn);
}

/** Casts draw their pictures this much bigger and slower than the numbers below. */
const CAST_SIZE = 1.7;
const CAST_TIME = 1.2;

/**
 * Casting a skill: each skill of each hero has its own look (shared/skillfx.ts skillLook): the shape of the burst
 * (motif), its two particle pictures, a second colour turned from the hero's own, and small changes in count,
 * turn and size. `slot` is 1 for the first skill (Q), 2 for the second (E).
 */
export function playHeroCastFx(scene: Phaser.Scene, heroId: string, slot: number, x: number, y: number, aim: number) {
  const s = heroFxStyle(heroId);
  const look = skillLook(heroId, slot);
  // BLAZE SPEAR is fire: its cast burns orange and yellow, not in the Cursed King's own colours.
  const fire = heroId === "sukuna" && slot === 2;
  const c1 = fire ? 0xff6a10 : s.color;
  const c2 = fire ? 0xffc040 : shiftHue(s.color, look.hue);
  const core = s.core;
  const [ta, tb] = look.tex;
  const z = look.size;
  const n = look.n;
  const turn = look.spin;
  const by = y - 8; // the middle of the body
  const ca = Math.cos(aim);
  const sa = Math.sin(aim);
  const ground = y - 1; // depth just under the hero
  // the particle pictures are small (48-96 px): casts draw them bigger than attacks do
  const put = (key: string, px: number, py: number, tint: number, o: { scale: number; to: number; ms: number; rot?: number; alpha?: number; depth?: number; spin?: number; dx?: number; dy?: number; add?: boolean; shadow?: boolean }) =>
    flash(scene, key, px, py, tint, { ...o, scale: o.scale * CAST_SIZE, to: o.to * CAST_SIZE, ms: o.ms * CAST_TIME });
  // a quick glow on the hero first, so every cast shows where it came from
  put("fx_circle_05", x, by, core, { scale: 0.2 * z, to: 0.45 * z, ms: 220, alpha: 0.45, add: true });
  switch (look.motif) {
    case "nova": {
      const k = 8 + n * 2;
      put("fx_circle_05", x, by, core, { scale: 0.3 * z, to: 0.9 * z, ms: 260, alpha: 0.5, add: true });
      for (let i = 0; i < k; i++) {
        const a = (i / k) * Math.PI * 2 + aim;
        const d = (i % 2 === 0 ? 46 : 30) * z;
        put(ta, x + Math.cos(a) * 6, by + Math.sin(a) * 4, i % 2 === 0 ? c1 : c2, { scale: 0.45 * z, to: 0.15, ms: 420, rot: a + Math.PI / 2, dx: Math.cos(a) * d, dy: Math.sin(a) * d * 0.7, add: true });
      }
      later(scene, 120, () => put(tb, x, by, c2, { scale: 0.3 * z, to: 0.75 * z, ms: 360, spin: turn * 1.5, alpha: 0.8, add: true }));
      break;
    }
    case "spiral": {
      const k = 10 + n * 2;
      for (let i = 0; i < k; i++) {
        later(scene, i * 35, () => {
          const a = i * 0.75 * turn + aim;
          const r = 16 * z;
          put(i % 3 === 2 ? tb : ta, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.5 - i * 3, i % 2 === 0 ? c1 : c2, {
            scale: 0.5 * z,
            to: 0.15,
            ms: 460,
            dx: Math.cos(a + turn * 1.2) * 8,
            dy: -26,
            spin: turn * 3,
            add: true,
          });
        });
      }
      break;
    }
    case "pillar": {
      put(tb, x, y + 1, c2, { scale: 0.3 * z, to: 0.85 * z, ms: 620, alpha: 0.9, depth: ground });
      // a column: soft pieces stacked close, each drifting up, the top one last with a star
      const k = 7 + n;
      for (let i = 0; i < k; i++) {
        later(scene, i * 35, () => put(ta, x, y - 2 - i * 7 * z, i % 2 === 0 ? c1 : core, { scale: 0.42 * z, to: 0.22 * z, ms: 560, dy: -26, alpha: 0.9, add: true }));
      }
      later(scene, k * 35, () => put("fx_star_08", x, y - 8 - k * 7 * z, core, { scale: 0.2, to: 0.6 * z, ms: 320, spin: turn * 2, add: true }));
      break;
    }
    case "comet": {
      const k = 6 + n;
      for (let i = 0; i < k; i++) {
        const d = (10 + i * 12) * z;
        later(scene, i * 28, () => {
          put(ta, x + ca * d, by + sa * d, i === k - 1 ? core : c1, { scale: (0.65 - i * 0.04) * z, to: 0.1, ms: 380, rot: aim + Math.PI / 2, dx: ca * 18, dy: sa * 18, add: true });
          if (i % 2 === 1) put(tb, x + ca * (d - 8), by + sa * (d - 8), c2, { scale: 0.35 * z, to: 0.6 * z, ms: 520, alpha: 0.55, spin: turn });
        });
      }
      break;
    }
    case "crown": {
      const k = 6 + n;
      const hy = y - 34;
      for (let i = 0; i < k; i++) {
        const a = (i / k) * Math.PI * 2;
        later(scene, i * 50, () => put(ta, x + Math.cos(a) * 14 * z, hy + Math.sin(a) * 5, i % 2 === 0 ? c1 : core, { scale: 0.15, to: 0.42 * z, ms: 560, spin: turn * 2.5, dx: Math.cos(a + turn * 1.4) * 6, dy: -6, add: true }));
      }
      put(tb, x, hy - 4, c2, { scale: 0.2, to: 0.55 * z, ms: 640, spin: turn, alpha: 0.85, add: true });
      put("fx_circle_05", x, hy, c1, { scale: 0.4 * z, to: 0.7 * z, ms: 500, alpha: 0.35, add: true });
      break;
    }
    case "petals": {
      const k = 9 + n * 2;
      for (let i = 0; i < k; i++) {
        const px = x + ((i * 37) % 60) - 30;
        const py = y - 46 + ((i * 23) % 24);
        later(scene, i * 45, () => put(i % 3 === 0 ? tb : ta, px, py, i % 2 === 0 ? c1 : c2, { scale: 0.55 * z, to: 0.25, ms: 820, rot: i, spin: turn * 3, dx: turn * 10, dy: 40, alpha: 0.95 }));
      }
      put("fx_circle_05", x, y, c2, { scale: 0.4 * z, to: 1 * z, ms: 700, alpha: 0.35, depth: ground, add: true });
      break;
    }
    case "shards": {
      const k = 7 + n;
      put(tb, x + ca * 12, by + sa * 12, core, { scale: 0.35 * z, to: 0.8 * z, ms: 220, rot: aim, add: true });
      for (let i = 0; i < k; i++) {
        const a = aim + (i / (k - 1) - 0.5) * 1.1;
        const d = (44 + (i % 3) * 12) * z;
        put(ta, x + ca * 10, by + sa * 10, i % 2 === 0 ? c1 : c2, { scale: 0.45 * z, to: 0.18, ms: 420, rot: a, dx: Math.cos(a) * d, dy: Math.sin(a) * d, spin: turn * 1.5, shadow: i === 0 });
      }
      break;
    }
    case "ripples": {
      const k = 3 + n;
      for (let i = 0; i < k; i++) {
        later(scene, i * 130, () => put(ta, x, y + 1, i % 2 === 0 ? c1 : c2, { scale: 0.2 * z, to: (0.9 + i * 0.15) * z, ms: 620, alpha: 0.9, depth: ground, spin: turn * 0.6, shadow: i === 0 }));
      }
      put(tb, x, by, core, { scale: 0.3 * z, to: 0.55 * z, ms: 420, spin: turn * 2, alpha: 0.8, add: true });
      break;
    }
    case "orbit": {
      const k = 4 + n;
      for (let i = 0; i < k; i++) {
        for (let step = 0; step < 3; step++) {
          later(scene, step * 90, () => {
            const a = (i / k) * Math.PI * 2 + step * 0.7 * turn;
            const r = (18 + step * 4) * z;
            put(step === 2 ? tb : ta, x + Math.cos(a) * r, by + Math.sin(a) * r * 0.55, i % 2 === 0 ? c1 : c2, { scale: (0.42 - step * 0.06) * z, to: 0.12, ms: 300, dx: Math.cos(a + turn * 1.57) * 10, dy: Math.sin(a + turn * 1.57) * 6, add: true });
          });
        }
      }
      break;
    }
    case "runes": {
      put(ta, x, y + 1, c1, { scale: 0.55 * z, to: 0.75 * z, ms: 900, spin: turn * 1.2, alpha: 0.95, depth: ground, shadow: true });
      put(ta, x, y + 1, core, { scale: 0.5 * z, to: 0.7 * z, ms: 700, spin: -turn * 1.6, alpha: 0.45, depth: ground, add: true });
      const k = 4 + n;
      for (let i = 0; i < k; i++) {
        const a = (i / k) * Math.PI * 2 + aim;
        later(scene, 80 + i * 70, () => put(tb, x + Math.cos(a) * 26 * z, y + Math.sin(a) * 13 * z, c2, { scale: 0.35, to: 0.8 * z, ms: 520, dy: -14, alpha: 0.95, add: true }));
      }
      break;
    }
    case "embers": {
      put(tb, x, y + 1, c2, { scale: 0.45 * z, to: 0.8 * z, ms: 800, alpha: 0.5, depth: ground, add: true });
      const k = 9 + n * 2;
      for (let i = 0; i < k; i++) {
        const a = i * 2.4;
        const r = (8 + ((i * 13) % 20)) * z;
        later(scene, i * 55, () => put(ta, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.5, i % 3 === 0 ? core : c1, { scale: 0.45 * z, to: 0.1, ms: 900, dx: Math.sin(i) * 8 * turn, dy: -48 * z, spin: turn * 2, add: true }));
      }
      break;
    }
    case "fork": {
      const k = 6 + n;
      let px = x;
      let py = by;
      for (let i = 0; i < k; i++) {
        const side = (i % 2 === 0 ? 1 : -1) * turn * 10 * z;
        const d = 12 * z;
        const nx = px + ca * d - sa * side;
        const ny = py + sa * d + ca * side;
        const sx = (px + nx) / 2;
        const sy = (py + ny) / 2;
        const rot = Math.atan2(ny - py, nx - px);
        later(scene, i * 22, () => {
          // a long streak for the bolt, the skill's own picture where it bends
          put("fx_trace_04", sx, sy, i % 2 === 0 ? core : c1, { scale: 0.42 * z, to: 0.36 * z, ms: 280, rot: rot + Math.PI / 2, alpha: 1, add: true });
          put(ta, nx, ny, c1, { scale: 0.22 * z, to: 0.08, ms: 340, spin: turn * 2, add: true });
        });
        px = x + ca * d * (i + 1);
        py = by + sa * d * (i + 1);
      }
      later(scene, k * 22, () => put(tb, px, py, c2, { scale: 0.2, to: 0.7 * z, ms: 320, spin: turn * 2, add: true }));
      break;
    }
    case "vortex": {
      const k = 8 + n * 2;
      for (let i = 0; i < k; i++) {
        const a = (i / k) * Math.PI * 2;
        const r = 52 * z;
        put(ta, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.55, i % 2 === 0 ? c1 : c2, { scale: 1 * z, to: 0.2, ms: 420, dx: -Math.cos(a - turn * 0.6) * r * 0.9, dy: -Math.sin(a - turn * 0.6) * r * 0.5, spin: turn * 4, alpha: 0.9 });
      }
      later(scene, 300, () => {
        put(tb, x, y, c1, { scale: 0.25, to: 1 * z, ms: 480, spin: turn * 3, depth: ground, shadow: true });
        put("fx_circle_05", x, by, core, { scale: 0.2, to: 0.7 * z, ms: 300, alpha: 0.8, add: true });
      });
      break;
    }
    case "starfall": {
      const tx = x + ca * 60 * z;
      const ty = y + sa * 60 * z;
      const k = 5 + n;
      for (let i = 0; i < k; i++) {
        const ox = ((i * 29) % 36) - 18;
        const oy = ((i * 17) % 16) - 8;
        later(scene, i * 70, () => put(ta, tx + ox - 14 * turn, ty + oy - 70, i % 2 === 0 ? c1 : core, { scale: 0.7 * z, to: 0.4 * z, ms: 300, dx: 14 * turn, dy: 70, spin: turn * 3, add: true }));
        later(scene, i * 70 + 280, () => put(tb, tx + ox, ty + oy, c2, { scale: 0.25, to: 0.7 * z, ms: 340, alpha: 0.9, add: true }));
      }
      break;
    }
    case "fan": {
      const k = 5 + n;
      for (let i = 0; i < k; i++) {
        const a = aim + (i / (k - 1) - 0.5) * 1.6 * turn;
        const d = 26 * z;
        later(scene, i * 40, () => put(ta, x + Math.cos(a) * d, by + Math.sin(a) * d, i % 2 === 0 ? c1 : c2, { scale: 0.45 * z, to: 0.75 * z, ms: 300, rot: a, dx: Math.cos(a) * 10, dy: Math.sin(a) * 10, shadow: i === 0 }));
      }
      later(scene, k * 40, () => put(tb, x + ca * 30 * z, by + sa * 30 * z, core, { scale: 0.2, to: 0.6 * z, ms: 260, rot: aim, add: true }));
      break;
    }
    case "cross": {
      const cx = x + ca * 20 * z;
      const cy = by + sa * 20 * z;
      put(ta, cx, cy, c1, { scale: 0.3 * z, to: 1.05 * z, ms: 380, rot: aim + Math.PI / 4, alpha: 1, shadow: true });
      later(scene, 90, () => put(ta, cx, cy, c2, { scale: 0.3 * z, to: 1.05 * z, ms: 380, rot: aim - Math.PI / 4, alpha: 1, shadow: true }));
      later(scene, 160, () => {
        put(tb, cx, cy, core, { scale: 0.2, to: 0.7 * z, ms: 300, spin: turn * 2, add: true });
        for (let i = 0; i < 4 + n; i++) {
          const a = aim + Math.PI / 4 + (i * Math.PI) / 2;
          put("fx_spark_05", cx, cy, i % 2 === 0 ? c1 : c2, { scale: 0.25 * z, to: 0.05, ms: 360, dx: Math.cos(a) * 32 * z, dy: Math.sin(a) * 32 * z, add: true });
        }
      });
      break;
    }
  }
}

/** Getting hit: a quick white star where the hit landed. */
export function playHitFx(scene: Phaser.Scene, x: number, y: number) {
  flash(scene, "fx_star_08", x + (Math.random() - 0.5) * 8, y + (Math.random() - 0.5) * 8, 0xfff0c0, { scale: 0.5, to: 0.9, ms: 180, rot: Math.random() * Math.PI, alpha: 0.95, add: true });
}
