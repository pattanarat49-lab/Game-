// Attack, skill, dash and hit effects, ported from the web game (GameScene.playAttack /
// drawEffects, heroFx.ts): each hero's coloured flash and sparks, the user's sword slash and
// dash burst frames, and the drawn wind slashes, punch gusts, shock rings and bolts.
// Pictures are BillboardGuis on attachments (raised over the heroes); shapes go through Gfx.

import { FX_ALPHA_LEVELS, FX_ART } from "shared/fxart";
import { heroOf } from "shared/gen/game";
import { Row, Z } from "shared/net";
import { Gfx } from "./gfx";
import { S } from "./sprites";

// ------------------------------------------------------------------ hero styles (heroFx.ts)

export interface HeroFxStyle {
	color: number;
	core: number;
	attack: string;
	bits: string[];
	ring: string;
}

// The web game reads a hero's element from words in its name, skills and blurb. Words starting with
// "=" must be whole words, "<" must start a word, ">" must end one.
const ELEMENTS: { words: string[]; color: number; core: number; bits: string[]; ring: string; attack?: string }[] = [
	{ words: ["=heal", "=healer", "=medic", "=holy", "=angel", "=saint", "=priest", "=paladin", "=cherry"], color: 0xffe27a, core: 0xfffbe0, bits: ["fx_star_06", "fx_symbol_01"], ring: "fx_light_02" },
	{ words: ["=fire", "flame", "burn", "blaze", "magma", "pyro", "ember", "meteor", "phoenix", "lava", "inferno", "akainu", "rengoku", "=ace"], color: 0xff6a1a, core: 0xffe0a0, bits: ["fx_flame_05", "fx_fire_01"], ring: "fx_circle_02", attack: "fx_scorch_01" },
	{ words: ["=ice", "frost", "cryo", "snow", "freez", "blizzard", "glacier", "aokiji"], color: 0x7ae0ff, core: 0xeafcff, bits: ["fx_star_06", "fx_flare_01"], ring: "fx_circle_02" },
	{ words: ["lightning", "thunder", "volt", "<bolt", "electric", "zap", "static", "kirin"], color: 0xffe23a, core: 0xffffd0, bits: ["fx_spark_01", "fx_spark_05"], ring: "fx_circle_02", attack: "fx_spark_01" },
	{ words: ["blood", "vampire", "crimson"], color: 0xff2a3a, core: 0xffb0b0, bits: ["fx_scorch_01", "fx_star_06"], ring: "fx_magic_01" },
	{ words: ["shadow", "dark", "curse", "demon", "void", "death", "soul", "reaper", "ghoul", "necro", "abyss", "hollow", "ninja"], color: 0xa04aff, core: 0xe8c8ff, bits: ["fx_twirl_01", "fx_smoke_07"], ring: "fx_magic_01" },
	{ words: ["water", "=sea", "wave", "ocean", "rain", "tide", "fishman", "jinbe"], color: 0x3a9aff, core: 0xd0f0ff, bits: ["fx_circle_05", "fx_star_06"], ring: "fx_circle_02" },
	{ words: ["tree", "leaf", "plant", "druid", "moss", "nature", "jungle", "forest", "flower", "vine", "wood style", "toad", "sage"], color: 0x5ae05a, core: 0xe0ffd0, bits: ["fx_star_06", "fx_magic_05"], ring: "fx_magic_01" },
	{ words: ["wind", "storm", "hurricane", "tornado", "=air", "=sky", "gale", "cyclone"], color: 0xa8fff0, core: 0xffffff, bits: ["fx_twirl_01", "fx_trace_04"], ring: "fx_twirl_01" },
	{ words: ["rock", "stone", "earth", "sand", "golem", "quake", "titan", "geo", "mountain", "iron", "anvil", "smith"], color: 0xd0a060, core: 0xfff0d0, bits: ["fx_dirt_02", "fx_smoke_07"], ring: "fx_circle_02" },
	{ words: ["robot", "laser", "cyber", "plasma", "tech", "hacker", "machine", "mecha", "cyborg", "android", "gadget", "beam", "genos"], color: 0x3affd0, core: 0xe0fff8, bits: ["fx_spark_05", "fx_flare_01"], ring: "fx_circle_02" },
	{ words: ["time", "chrono", "portal", "space", "cosmic", "galaxy", "star>", "gravity", "dimension", "world"], color: 0x9a8aff, core: 0xf0eaff, bits: ["fx_star_08", "fx_magic_03"], ring: "fx_magic_01" },
	{ words: ["poison", "venom", "toxic", "insect", "snake", "acid"], color: 0xb0ff3a, core: 0xf0ffd0, bits: ["fx_smoke_07", "fx_circle_05"], ring: "fx_magic_01" },
	{ words: ["light>", "sun", "solar", "radiant", "glow"], color: 0xfff07a, core: 0xffffff, bits: ["fx_star_09", "fx_flare_01"], ring: "fx_light_02" },
];

const BY_ATTACK: Record<string, { attack: string; bits: string[]; ring: string }> = {
	punch: { attack: "fx_star_08", bits: ["fx_star_06", "fx_dirt_02"], ring: "fx_circle_02" },
	sword: { attack: "fx_slash_03", bits: ["fx_star_06", "fx_scratch_01"], ring: "fx_circle_02" },
	rifle: { attack: "fx_muzzle_02", bits: ["fx_flare_01", "fx_smoke_07"], ring: "fx_circle_02" },
	lightning: { attack: "fx_spark_01", bits: ["fx_spark_05", "fx_star_06"], ring: "fx_circle_02" },
	magic: { attack: "fx_magic_05", bits: ["fx_star_06", "fx_magic_03"], ring: "fx_magic_01" },
	flame: { attack: "fx_scorch_01", bits: ["fx_flame_05", "fx_fire_01"], ring: "fx_circle_02" },
};

const OVERRIDES: Record<string, Partial<HeroFxStyle>> = {
	bakugo: { color: 0xff8a2a, core: 0xfff0c0, bits: ["fx_fire_01", "fx_smoke_07"], ring: "fx_circle_02" },
	deku: { color: 0x5aff7a, core: 0xe8ffe8, bits: ["fx_spark_01", "fx_spark_05"] },
	killua: { color: 0x7ad8ff, core: 0xffffff },
	gojo: { color: 0x4aa8ff, core: 0xe0f4ff },
	piarre: { color: 0x3a9aff, core: 0xdff0ff, bits: ["fx_spark_01", "fx_star_06"], ring: "fx_circle_02" },
	omni: { color: 0x5aff6a, core: 0xe8ffe8, bits: ["fx_spark_05", "fx_star_06"], ring: "fx_circle_02" },
};

function hasWord(text: string, w: string): boolean {
	const first = w.sub(1, 1);
	if (first === "=") return string.find(text, `%f[%w]${w.sub(2)}%f[%W]`)[0] !== undefined;
	if (first === "<") return string.find(text, `%f[%w]${w.sub(2)}`)[0] !== undefined;
	if (w.sub(-1) === ">") return string.find(text, `${w.sub(1, -2)}%f[%W]`)[0] !== undefined;
	return string.find(text, w, 1, true)[0] !== undefined;
}

const toColor = (c: number) => Color3.fromRGB((c >> 16) & 255, (c >> 8) & 255, c & 255);
const fromColor = (c: Color3) => (math.round(c.R * 255) << 16) | (math.round(c.G * 255) << 8) | math.round(c.B * 255);

const styles = new Map<string, HeroFxStyle>();
export function heroFxStyle(id: string): HeroFxStyle {
	const cached = styles.get(id);
	if (cached) return cached;
	const hero = heroOf(id);
	const texts = [`${id} ${hero.name}`, `${hero.skill?.name ?? ""} ${hero.skill2?.name ?? ""}`, hero.blurb ?? ""].map((t) => t.lower());
	const base = BY_ATTACK[hero.attack] ?? BY_ATTACK.magic;
	let el: (typeof ELEMENTS)[number] | undefined;
	for (const t of texts) {
		el = ELEMENTS.find((e) => e.words.some((w) => hasWord(t, w)));
		if (el) break;
	}
	let s: HeroFxStyle;
	if (el) s = { color: el.color, core: el.core, attack: hero.attack === "sword" || hero.attack === "punch" || hero.attack === "rifle" ? base.attack : el.attack ?? base.attack, bits: el.bits, ring: el.ring };
	else {
		let h = 0;
		for (let i = 1; i <= id.size(); i++) h = (h * 31 + string.byte(id, i)[0]) % 4294967296;
		const hue = (h % 360) / 360;
		s = { color: fromColor(Color3.fromHSV(hue, 0.65, 1)), core: fromColor(Color3.fromHSV(hue, 0.15, 1)), ...base };
	}
	const over = OVERRIDES[id];
	if (over) s = { ...s, ...over };
	styles.set(id, s);
	return s;
}

// ------------------------------------------------------------------ pictures

/** A picture as a template: Frames on a holder, grey (to be tinted) or in its own colours. */
const pictures = new Map<string, Frame>();
function pictureTemplate(name: string, flipY: boolean): Frame | undefined {
	const key = `${name}:${flipY}`;
	const cached = pictures.get(key);
	if (cached) return cached;
	const art = FX_ART[name];
	if (!art) return undefined;
	const holder = new Instance("Frame");
	holder.Name = "Pic";
	holder.BackgroundTransparency = 1;
	holder.AnchorPoint = new Vector2(0.5, 0.5);
	holder.Position = UDim2.fromScale(0.5, 0.5);
	holder.Size = UDim2.fromScale(1, 1);
	for (const bit of art.runs.split(";")) {
		const [xs, ys, ls, hex, as] = bit.split(",");
		if (as === undefined) continue;
		const x = tonumber(xs)!;
		const y = flipY ? art.h - 1 - tonumber(ys)! : tonumber(ys)!;
		const len = tonumber(ls)!;
		const f = new Instance("Frame");
		f.BorderSizePixel = 0;
		f.BackgroundColor3 = Color3.fromHex(hex);
		f.Name = as; // the alpha level, for fading
		f.BackgroundTransparency = 1 - tonumber(as)! / FX_ALPHA_LEVELS;
		f.Position = UDim2.fromScale(x / art.w, y / art.h);
		f.Size = new UDim2(len / art.w, 1, 1 / art.h, 1);
		f.Parent = holder;
	}
	pictures.set(key, holder);
	return holder;
}

interface Flash {
	gui: BillboardGui;
	att: Attachment;
	holder: Frame;
	frames: [Frame, number][];
	age: number;
	ms: number;
	x: number;
	y: number;
	dx: number;
	dy: number;
	w: number;
	h: number;
	scale: number;
	to: number;
	rot: number;
	spin: number;
	alpha: number;
	lastAlpha: number;
}

interface FrameSeq {
	gui: BillboardGui;
	att: Attachment;
	holders: Frame[];
	delay: number;
	age: number;
}

/** A drawn effect, as in the web game's drawEffects. */
interface Fx {
	kind: string;
	x: number;
	y: number;
	aim: number;
	range: number;
	arc: number;
	age: number;
	life: number;
	color?: number;
}

const ease = (v: number) => 1 - (1 - v) * (1 - v);
/** Studs above the floor for effects: over the heroes (they stand at most ~1.5 up). */
const FX_HEIGHT = 2;

/** A zone's colour: the one written in its kind ("fxo:orb:ff8800:4"), or one made up from the name. */
function zoneColor(kind: string): number {
	for (const bit of kind.split(":")) if (bit.size() === 6 && string.match(bit, "^%x+$")[0] !== undefined) return tonumber(bit, 16) ?? 0xffffff;
	let h = 0;
	for (let i = 1; i <= math.min(kind.size(), 12); i++) h = (h * 31 + string.byte(kind, i)[0]) % 997;
	return fromColor(Color3.fromHSV(h / 997, 0.6, 1));
}

export class Effects {
	private anchor: Part;
	private gfx: Gfx;
	/** The floor layer: skill zones, under the heroes. */
	private floor: Gfx;
	private flashes: Flash[] = [];
	private seqs: FrameSeq[] = [];
	private fx: Fx[] = [];
	/** The room's skill zones (snapshot rows), drawn every frame. */
	zones: Row[] = [];
	/** Effect pictures on screen at most (a big fight stays smooth). */
	maxLive = 40;

	constructor(parent: Instance) {
		const a = new Instance("Part");
		a.Anchored = true;
		a.CanCollide = false;
		a.CanQuery = false;
		a.CanTouch = false;
		a.Transparency = 1;
		a.Size = Vector3.one.mul(0.1);
		a.CFrame = new CFrame();
		a.Name = "EffectAnchor";
		a.Parent = parent;
		this.anchor = a;
		this.gfx = new Gfx(parent, FX_HEIGHT);
		this.floor = new Gfx(parent, 0.02);
	}

	destroy() {
		this.anchor.Destroy();
		this.gfx.destroy();
		this.floor.destroy();
	}

	private attach(x: number, y: number): Attachment {
		const att = new Instance("Attachment");
		att.Position = new Vector3(x * S, FX_HEIGHT, y * S);
		att.Parent = this.anchor;
		return att;
	}

	private billboard(att: Attachment, w: number, h: number): BillboardGui {
		const gui = new Instance("BillboardGui");
		gui.LightInfluence = 0;
		gui.ClipsDescendants = false;
		gui.Size = UDim2.fromScale(w * S, h * S);
		gui.Adornee = att;
		gui.Parent = att;
		return gui;
	}

	/** heroFx.ts flash(): a picture that grows, drifts, turns and fades out. */
	flash(name: string, x: number, y: number, tint: number | undefined, o: { scale: number; to: number; ms: number; rot?: number; alpha?: number; spin?: number; dx?: number; dy?: number; shadow?: boolean }) {
		if (this.flashes.size() + this.seqs.size() >= this.maxLive) return;
		// A dark copy underneath so the colour reads on bright floors too (only for the big shapes), as on the web.
		if (o.shadow && o.scale >= 0.35 && this.flashes.size() < this.maxLive / 2)
			this.flash(name, x, y + 1, 0x000000, { ...o, shadow: false, scale: o.scale * 1.12, to: o.to * 1.12, alpha: 0.45 * (o.alpha ?? 1) });
		const tpl = pictureTemplate(name, false);
		const art = FX_ART[name];
		if (!tpl || !art) return;
		const att = this.attach(x, y);
		const w = art.w * art.px;
		const h = art.h * art.px;
		const gui = this.billboard(att, w * o.scale, h * o.scale);
		const holder = tpl.Clone();
		holder.Parent = gui;
		const t = tint !== undefined ? toColor(tint) : undefined;
		const frames: [Frame, number][] = [];
		for (const f of holder.GetChildren()) {
			if (!f.IsA("Frame")) continue;
			if (t) {
				// The web draws these glowing over the floor; here they are lit a little toward white instead.
				const c = f.BackgroundColor3;
				const glow = tint === 0 ? 0 : 0.3;
				f.BackgroundColor3 = new Color3(c.R * (t.R + (1 - t.R) * glow), c.G * (t.G + (1 - t.G) * glow), c.B * (t.B + (1 - t.B) * glow));
			}
			// Soft edges are kept, but the body of the shape is stronger than its plain alpha (no additive blending here).
			frames.push([f, math.min(1, ((tonumber(f.Name) ?? FX_ALPHA_LEVELS) / FX_ALPHA_LEVELS) * 1.6)]);
		}
		this.flashes.push({ gui, att, holder, frames, age: 0, ms: o.ms / 1000, x, y, dx: o.dx ?? 0, dy: o.dy ?? 0, w, h, scale: o.scale, to: o.to, rot: o.rot ?? 0, spin: o.spin ?? 0, alpha: o.alpha ?? 1, lastAlpha: -1 });
	}

	/** GameScene.playFrames(): a list of pictures played once, turned and placed by an origin. */
	playFrames(name: string, count: number, delayMs: number, x: number, y: number, angle: number, ox: number, oy: number, scale: number, flipY: boolean) {
		if (this.flashes.size() + this.seqs.size() >= this.maxLive) return;
		const art = FX_ART[`${name}_0`];
		if (!art) return;
		const w = art.w * art.px * scale;
		const h = art.h * art.px * scale;
		// The picture's centre, from the origin point, turned with it.
		const cx = (0.5 - ox) * w;
		const cy = (0.5 - oy) * h;
		const c = math.cos(angle);
		const s = math.sin(angle);
		const att = this.attach(x + cx * c - cy * s, y + cx * s + cy * c);
		const gui = this.billboard(att, w, h);
		const holders: Frame[] = [];
		for (let i = 0; i < count; i++) {
			const tpl = pictureTemplate(`${name}_${i}`, flipY);
			if (!tpl) continue;
			const holder = tpl.Clone();
			holder.Rotation = math.deg(angle);
			holder.Visible = i === 0;
			holder.Parent = gui;
			holders.push(holder);
		}
		this.seqs.push({ gui, att, holders, delay: delayMs / 1000, age: 0 });
	}

	// ------------------------------------------------------------ what the game calls

	/** A basic attack (GameScene.playAttack + heroFx playHeroAttackFx). y is the hero's chest. */
	playAttack(heroId: string, x: number, y: number, aim: number, mode: number, buff: number) {
		const hero = heroOf(heroId);
		const s = heroFxStyle(heroId);
		const hx = x + math.cos(aim) * 22;
		const hy = y - 6 + math.sin(aim) * 22;
		const rot = s.attack === "fx_muzzle_02" ? aim + math.pi / 2 : s.attack === "fx_slash_03" ? aim : math.random() * math.pi;
		this.flash(s.attack, hx, hy, s.color, { scale: 0.5, to: 0.95, ms: 230, rot, alpha: 1, shadow: true });
		this.flash("fx_circle_05", hx, hy, s.core, { scale: 0.4, to: 0.8, ms: 170, alpha: 0.8 });
		for (let i = 0; i < 2; i++) {
			const a = aim + (math.random() - 0.5) * 1.2;
			const d = 18 + math.random() * 18;
			this.flash(s.bits[i % s.bits.size()], hx, hy, s.color, { scale: 0.6, to: 0.2, ms: 360, dx: math.cos(a) * d, dy: math.sin(a) * d, spin: 2 });
		}
		const sword = hero.sword;
		if (hero.gun && mode === 1) this.add("muzzle", x, y, aim, 20, 0, 0.05);
		else if (sword && buff > 0) {
			this.add("sword", x, y, aim, sword.range, sword.arc, 0.18);
			this.swordSlash(x, y, aim, sword.range);
		} else if (hero.lineAttack) this.add("tkick", x, y, aim, hero.range, hero.lineAttack, 0.14);
		else if (hero.attack === "rifle") this.add("muzzle", x, y, aim, 16, 0, 0.08);
		else if (hero.attack === "magic") this.add("muzzle", x, y, aim, 10, 0, 0.1);
		else if (hero.attack === "lightning") this.add("bolt", x + math.cos(aim) * hero.range, y + 5 + math.sin(aim) * hero.range, aim, hero.aoe ?? 20, 0, 0.22);
		else {
			this.add(hero.attack, x, y, aim, hero.range, hero.arc ?? 1, hero.attack === "punch" ? 0.14 : 0.18);
			if (hero.attack === "sword") this.swordSlash(x, y, aim, hero.range);
		}
	}

	/** Casting a skill (heroFx playHeroCastFx + a few of GameScene.playSkillEffect's shapes). */
	playCast(heroId: string, slot: "skill" | "skill2", x: number, y: number, aim: number) {
		const s = heroFxStyle(heroId);
		this.flash(s.ring, x, y + 2, s.color, { scale: 0.35, to: 0.95, ms: 600, spin: 1.5, alpha: 1, shadow: true });
		this.flash(s.ring, x, y + 2, s.core, { scale: 0.3, to: 0.8, ms: 450, spin: -1, alpha: 0.6 });
		this.flash("fx_light_02", x, y - 8, s.color, { scale: 0.2, to: 0.6, ms: 400, alpha: 0.7 });
		for (let i = 0; i < 5; i++) {
			const a = (i / 5) * math.pi * 2 + math.random() * 0.4;
			this.flash(s.bits[i % s.bits.size()], x + math.cos(a) * 10, y + math.sin(a) * 5, s.color, { scale: 1, to: 0.3, ms: 560 + math.random() * 220, dx: math.cos(a) * 26, dy: math.sin(a) * 13 - 34, spin: 3 });
		}
		const skill = slot === "skill" ? heroOf(heroId).skill : heroOf(heroId).skill2;
		if (!skill) return;
		const k = skill.kind;
		if (k === "smash") this.add("smash", x, y + 5, aim, skill.radius, math.pi * 2, 0.35);
		else if (k === "storm") this.add("storm", x, y + 5, aim, skill.radius, 0, 0.4);
		else if (k === "jab") this.add("jab", x, y, aim, skill.radius, skill.width ?? 16, 0.18);
		else if (k === "onepunch") this.add("impact", x, y, aim, skill.radius * 2.2, 2.4, 0.5);
		else if (k === "heal") this.add("heal", x, y + 5, aim, skill.radius, 0, 0.8);
	}

	/** A dash starting at (x, y) toward `angle`: the user's burst frames. */
	playDash(x: number, y: number, angle: number) {
		// The frames point left with the burst's front at (5, 38); turned half round to point along the dash.
		this.playFrames("dashburst", 11, 45, x, y, angle + math.pi, 5 / 100, 38 / 75, 0.55, math.cos(angle) > 0);
	}

	swordSlash(x: number, y: number, aim: number, reach: number) {
		this.playFrames("swordslash", 3, 60, x, y, aim, 40 / 114, 60 / 117, reach / 72, math.cos(aim) < 0);
	}

	/** Getting hit: a quick white star. */
	playHit(x: number, y: number) {
		this.flash("fx_star_08", x + (math.random() - 0.5) * 8, y + (math.random() - 0.5) * 8, 0xfff0c0, { scale: 0.5, to: 0.9, ms: 180, rot: math.random() * math.pi, alpha: 0.95, shadow: true });
	}

	/** A puff of dust where a foot lands. */
	dust(x: number, y: number, side: number) {
		this.add("dust", x + side * 3, y, 0, 3, side, 0.35);
	}

	add(kind: string, x: number, y: number, aim: number, range: number, arc: number, life: number) {
		if (this.fx.size() > 80) return;
		this.fx.push({ kind, x, y, aim, range, arc, age: 0, life });
	}

	// ------------------------------------------------------------ every frame

	/** Animates everything; `view` is the world rectangle on screen (x, y, w, h). */
	update(dt: number, view: [number, number, number, number]) {
		for (let i = this.flashes.size() - 1; i >= 0; i--) {
			const f = this.flashes[i];
			f.age += dt;
			const t = math.min(1, f.age / f.ms);
			if (t >= 1) {
				f.att.Destroy();
				this.flashes.remove(i);
				continue;
			}
			const e = 1 - (1 - t) ** 3; // Cubic.easeOut
			const sc = f.scale + (f.to - f.scale) * e;
			f.gui.Size = UDim2.fromScale(f.w * sc * S, f.h * sc * S);
			f.att.Position = new Vector3((f.x + f.dx * e) * S, FX_HEIGHT, (f.y + f.dy * e) * S);
			f.holder.Rotation = math.deg(f.rot + f.spin * e);
			// Alpha: Quad.easeIn to 0 (updated in steps, it touches every Frame).
			const a = math.floor(f.alpha * (1 - t * t) * 8) / 8;
			if (a !== f.lastAlpha) {
				f.lastAlpha = a;
				for (const [fr, base] of f.frames) fr.BackgroundTransparency = 1 - base * a;
			}
		}
		for (let i = this.seqs.size() - 1; i >= 0; i--) {
			const s = this.seqs[i];
			s.age += dt;
			const n = math.floor(s.age / s.delay);
			if (n >= s.holders.size()) {
				s.att.Destroy();
				this.seqs.remove(i);
				continue;
			}
			for (let k = 0; k < s.holders.size(); k++) s.holders[k].Visible = k === n;
		}
		const g = this.gfx;
		g.begin(view[0], view[1], view[2], view[3]);
		for (let i = this.fx.size() - 1; i >= 0; i--) {
			const e = this.fx[i];
			e.age += dt;
			if (e.age >= e.life) this.fx.remove(i);
		}
		const fl = this.floor;
		fl.begin(view[0], view[1], view[2], view[3]);
		for (const z of this.zones) this.drawZone(fl, z);
		fl.end();
		for (const e of this.fx) this.draw(g, e, e.age / e.life);
		g.end();
	}

	/** GameScene.drawEffects, for the kinds shown on Roblox. */
	private draw(g: Gfx, e: Fx, t: number) {
		const cos = math.cos(e.aim);
		const sin = math.sin(e.aim);
		if (e.kind === "punch") {
			// A punch pushes a gust of wind: streaks rushing forward and a shock ring where the fist lands.
			const r = e.range * (0.6 + 0.4 * t);
			g.fillStyle(0xffffff, 0.18 * (1 - t));
			g.slice(e.x, e.y, r + 6, e.aim - e.arc / 2, e.aim + e.arc / 2);
			g.fillPath();
			for (let i = -2; i <= 2; i++) {
				const a = e.aim + (i / 2) * math.min(e.arc, 1.2) * 0.5;
				const from = e.range * (0.25 + 0.5 * t) - math.abs(i) * 3;
				const to = from + 10 + 8 * (1 - t);
				g.lineStyle(i === 0 ? 2 : 1, 0xe8f4ff, 0.9 * (1 - t));
				g.lineBetween(e.x + math.cos(a) * from, e.y + math.sin(a) * from, e.x + math.cos(a) * to, e.y + math.sin(a) * to);
			}
			g.lineStyle(2, 0xffffff, 0.9 * (1 - t));
			g.strokeEllipse(e.x + cos * r, e.y + sin * r, 6 + 14 * t, 10 + 18 * t);
			g.fillStyle(0xffd400, 0.8 * (1 - t));
			g.fillCircle(e.x + cos * r, e.y + sin * r, 4 * (1 - t) + 2);
		} else if (e.kind === "sword") {
			// A wind slash: a filled crescent sweeps across the whole blade, with gusts flying off its edge.
			const start = e.aim - e.arc / 2;
			const sweep = start + e.arc * math.min(1, t * 1.8);
			const steps = 10;
			const outer: { x: number; y: number }[] = [];
			const inner: { x: number; y: number }[] = [];
			for (let i = 0; i <= steps; i++) {
				const a = start + ((sweep - start) * i) / steps;
				const thick = math.sin((i / steps) * math.pi) * 0.45 + 0.1;
				outer.push({ x: e.x + math.cos(a) * e.range, y: e.y + math.sin(a) * e.range });
				inner.push({ x: e.x + math.cos(a) * e.range * (1 - thick), y: e.y + math.sin(a) * e.range * (1 - thick) });
			}
			const ring = [...outer];
			for (let i = inner.size() - 1; i >= 0; i--) ring.push(inner[i]);
			g.fillStyle(0xbcd4ff, 0.45 * (1 - t)).fillPoints(ring, true);
			g.lineStyle(2, 0xffffff, 1 - t);
			g.beginPath();
			g.arc(e.x, e.y, e.range, start, sweep);
			g.strokePath();
			for (let i = 0; i < 3; i++) {
				const a = start + e.arc * (0.25 + i * 0.25);
				if (a > sweep) break;
				const from = e.range + 2 + 6 * t;
				g.lineStyle(1, 0xe8f4ff, 0.8 * (1 - t));
				g.lineBetween(e.x + math.cos(a) * from, e.y + math.sin(a) * from, e.x + math.cos(a + 0.25) * (from + 10), e.y + math.sin(a + 0.25) * (from + 10));
			}
		} else if (e.kind === "smash") {
			g.lineStyle(4, 0xffd400, 1 - t);
			g.strokeCircle(e.x, e.y, e.range * t);
			g.lineStyle(2, 0xd42020, 1 - t);
			g.strokeCircle(e.x, e.y, e.range * t * 0.7);
		} else if (e.kind === "bolt") {
			this.drawBolt(g, e.x, e.y, 1 - t);
			g.lineStyle(2, 0x9fd8ff, 1 - t);
			g.strokeCircle(e.x, e.y, e.range * (0.5 + 0.5 * t));
		} else if (e.kind === "storm") {
			g.lineStyle(3, 0x9fd8ff, 1 - t);
			g.strokeCircle(e.x, e.y, e.range * t);
			for (let i = 0; i < 6; i++) {
				const a = (i / 6) * math.pi * 2 + e.aim;
				this.drawBolt(g, e.x + math.cos(a) * e.range * 0.6, e.y + math.sin(a) * e.range * 0.6, 1 - t);
			}
		} else if (e.kind === "blast") {
			g.fillStyle(e.arc > 0 ? 0xff8a1f : 0xf4a6c4, 0.5 * (1 - t));
			g.fillCircle(e.x, e.y, e.range * (0.4 + 0.6 * t));
			g.lineStyle(2, e.arc > 0 ? 0xffd23f : 0xb4a0dc, 1 - t);
			g.strokeCircle(e.x, e.y, e.range * (0.4 + 0.6 * t));
		} else if (e.kind === "impact") {
			const r = e.range * (0.3 + 0.7 * t);
			g.fillStyle(0xffffff, 0.7 * (1 - t));
			g.slice(e.x, e.y, r, e.aim - e.arc / 2, e.aim + e.arc / 2);
			g.fillPath();
			g.lineStyle(4, 0xffd400, 1 - t);
			g.beginPath();
			g.arc(e.x, e.y, r, e.aim - e.arc / 2, e.aim + e.arc / 2);
			g.strokePath();
			g.lineStyle(2, 0xd42020, 1 - t);
			g.strokeCircle(e.x, e.y, r * 0.5);
		} else if (e.kind === "heal") {
			const r = e.range * math.min(1, t * 2);
			g.lineStyle(3, 0x6dff8a, 1 - t);
			g.strokeCircle(e.x, e.y, r);
			g.fillStyle(0x6dff8a, 0.15 * (1 - t)).fillCircle(e.x, e.y, r);
			for (let i = 0; i < 8; i++) {
				const a = (i / 8) * math.pi * 2 + t;
				const px = e.x + math.cos(a) * e.range * 0.5 * t;
				const py = e.y + math.sin(a) * e.range * 0.5 * t - 20 * t;
				g.fillStyle(0xb8ffc8, 1 - t).fillRect(px - 3, py - 1, 7, 2).fillRect(px - 1, py - 3, 2, 7);
			}
		} else if (e.kind === "jab") {
			const len = e.range * math.min(1, t * 5);
			const w = (e.arc / 2) * (1 - t * 0.5);
			const pts = [
				{ x: e.x - sin * w, y: e.y + cos * w },
				{ x: e.x + cos * len - sin * w, y: e.y + sin * len + cos * w },
				{ x: e.x + cos * len + sin * w, y: e.y + sin * len - cos * w },
				{ x: e.x + sin * w, y: e.y - cos * w },
			];
			g.fillStyle(0xffd400, 0.35 * (1 - t)).fillPoints(pts, true);
			g.lineStyle(1, 0xffffff, 0.8 * (1 - t)).strokePoints(pts, true);
			g.fillStyle(0xffffff, 0.9 * (1 - t)).fillCircle(e.x + cos * len, e.y + sin * len, 5 * (1 - t) + 2);
		} else if (e.kind === "tkick") {
			const reach = e.range * math.min(1, t * 3);
			const ex = e.x + cos * reach;
			const ey = e.y + sin * reach;
			g.lineStyle(e.arc * 0.7, 0xf6f6f6, 0.3 * (1 - t)).lineBetween(e.x, e.y, ex, ey);
			g.lineStyle(3, 0xe8b48a, 1 - t).lineBetween(e.x + cos * reach * 0.4, e.y + sin * reach * 0.4, ex, ey);
			g.lineStyle(1, 0xffffff, 1 - t).strokeCircle(ex, ey, 3 + 8 * t);
		} else if (e.kind === "muzzle") {
			g.fillStyle(0xffd23f, 1 - t);
			g.fillCircle(e.x + cos * e.range, e.y + sin * e.range, 4);
		} else if (e.kind === "flame") {
			for (let i = 0; i < 12; i++) {
				const d = e.range * (0.12 + 0.88 * math.random());
				const a = e.aim + (math.random() - 0.5) * e.arc;
				const color = [0xffe14a, 0xff8a1a, 0xe0401a][math.random(0, 2)];
				g.fillStyle(color, 0.85 * (1 - t));
				g.fillCircle(e.x + math.cos(a) * d, e.y + math.sin(a) * d, (2 + (d / e.range) * 5) * (1 - t * 0.5));
			}
		} else if (e.kind === "dust") {
			// Two little grey puffs that spread and fade.
			const r = 2 + 3 * ease(t);
			g.fillStyle(0xd8d0c0, 0.5 * (1 - t));
			g.fillCircle(e.x - e.arc * 3 * t, e.y - 2 * t, r);
			g.fillCircle(e.x + e.arc * 2 * t, e.y - 1 * t, r * 0.7);
		}
	}

	/**
	 * A skill zone. The web game draws each kind its own way (GameScene.drawZones); here: lanes
	 * ("fxl:...:angle:len:width") as a faint band, SEVENTH FORM's crackling lane, and anything else
	 * as a faint ring on the floor in the zone's colour, fading in and out.
	 */
	private drawZone(g: Gfx, z: Row) {
		const kind = z[Z.kind] as string;
		const x = z[Z.x] as number;
		const y = z[Z.y] as number;
		const r = z[Z.radius] as number;
		const life = z[Z.life] as number;
		const maxLife = z[Z.maxLife] as number;
		const age = maxLife - life;
		const fade = maxLife > 1e6 ? 1 : math.clamp(math.min(age / 0.4, life / 0.6), 0, 1);
		if (fade <= 0.02) return;
		const bits = kind.split(":");
		if (kind === "thunderlane" || kind === "anchor") return; // not drawn on the web either (the bolts show the lane)
		if (kind === "bolt") {
			// SEVENTH FORM: the lane keeps crackling with golden lightning.
			const f = math.min(1, life / 0.4);
			g.fillStyle(0xffd400, 0.06 * f).fillCircle(x, y, r);
			if (math.random() < 0.18) this.drawBolt(g, x + (math.random() - 0.5) * r, y + (math.random() - 0.5) * r, f);
			g.lineStyle(1, 0xfff07a, 0.7 * f).beginPath();
			let bx = x - r * 0.6;
			g.moveTo(bx, y + (math.random() - 0.5) * r);
			for (let i = 0; i < 4; i++) {
				bx += r * 0.3;
				g.lineTo(bx, y + (math.random() - 0.5) * r);
			}
			g.strokePath();
			return;
		}
		const color = zoneColor(kind);
		if (bits[0] === "fxl") {
			const a = tonumber(bits[3]) ?? 0;
			const len = tonumber(bits[4]) ?? 40;
			const w = (tonumber(bits[5]) ?? 10) / 2;
			const c = math.cos(a);
			const s = math.sin(a);
			const pts = [
				{ x: x - s * w, y: y + c * w },
				{ x: x + c * len - s * w, y: y + s * len + c * w },
				{ x: x + c * len + s * w, y: y + s * len - c * w },
				{ x: x + s * w, y: y - c * w },
			];
			g.fillStyle(color, 0.22 * fade).fillPoints(pts, true);
			g.lineStyle(1, color, 0.6 * fade).strokePoints(pts, true);
			return;
		}
		g.fillStyle(color, 0.1 * fade).fillCircle(x, y, r);
		g.lineStyle(2, color, 0.55 * fade).strokeCircle(x, y, r);
	}

	/** A jagged lightning bolt falling from the sky onto (x, y). */
	private drawBolt(g: Gfx, x: number, y: number, alpha: number) {
		for (const [width, color] of [[4, 0x4aa8ff], [2, 0xffffff]] as const) {
			g.lineStyle(width, color, alpha);
			g.beginPath();
			let px = x + (math.random() - 0.5) * 8;
			let py = y - 70;
			g.moveTo(px, py);
			while (py < y) {
				py = math.min(y, py + 10);
				px = py === y ? x : x + (math.random() - 0.5) * 12;
				g.lineTo(px, py);
			}
			g.strokePath();
		}
	}
}
