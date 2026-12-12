// The Roblox side of the Phaser stand-in that the web game's own effect code runs on
// (tools/port-web.mjs copies it out of the web client; tools/web/phaser.ts has the same names as
// types). Images are BillboardGuis made of Frames from the web game's own textures
// (src/shared/textures.ts), Graphics are Gfx layers, and tweens, timers, the camera's shake and
// flash and the spark particles behave like Phaser's.
//
// Depth: Phaser draws by depth; here height above the floor decides what covers what (the
// camera looks straight down). The heroes stand at y * 0.002 studs, so:
//   depth < 0 -> just over the floor, 0..899 (sorted by y) -> with the heroes, 900+ -> over everything.

import { JSMap } from "./js";
import { bad, Gfx, S } from "./gfx";
import { TEX_ALPHA_LEVELS, TEXTURES } from "./textures";
import { heroFxStyle } from "./herostyle";
/** Set on in tests to warn about effect pictures given NaN or infinite numbers. */
export const FX_DEBUG = { on: false };
export { heroFxStyle };

export interface WZone { kind: string; x: number; y: number; radius: number; life: number; maxLife: number }
export interface WBullet { kind: string; x: number; y: number; vx: number; vy: number; hostile: boolean }
export interface WEnemy { kind: string; x: number; y: number; stun: number; hp: number; maxHp: number }
export interface WPlayer { hero: string; x: number; y: number; dead: boolean; mode: number; buff: number; titan: number; stun: number; aim: number; owner: string; domain: number; active2: number; shield: number; big: number; stand: boolean; barrier: number; beam: number; latch: number; silence: number; taunt: number; revive: number }
export interface WPlayerView { body: WImage; heroId: string; spin?: number; weapon?: WImage; glitch?: WImage[]; attackSeq: number; skillSeq: number; skill2Seq: number }
export interface WState {
	stage: string;
	map: number;
	timeStop: number;
	timeStopBy: string;
	players: JSMap<string, WPlayer>;
	zones: JSMap<string, WZone>;
	bullets: JSMap<string, WBullet>;
	enemies: JSMap<string, WEnemy>;
}
export interface Pt { x: number; y: number }

export function depthHeight(d: number) {
	if (d < 0) return 0.012 + math.max(-5, d) * 0.001;
	if (d < 900) return 0.02 + d * 0.002;
	return 2.2 + math.min(200, d - 900) * 0.002;
}

const hexColor = (c: number) => Color3.fromRGB((c >> 16) & 255, (c >> 8) & 255, c & 255);

// ------------------------------------------------------------------ pictures

interface Template {
	holder: Frame;
	/** Each Frame with its colour and alpha (0-1). */
	bits: [Frame, Color3, number][];
}
const templates = new Map<string, Frame>();
/** A texture as Frames on a holder (cached per flip; tints are applied to clones). */
function template(key: string, flipX: boolean, flipY: boolean): Frame | undefined {
	const id = `${key}|${flipX}|${flipY}`;
	const cached = templates.get(id);
	if (cached) return cached;
	const art = TEXTURES[key];
	if (!art) return undefined;
	const holder = new Instance("Frame");
	holder.Name = "Pic";
	holder.BackgroundTransparency = 1;
	holder.AnchorPoint = new Vector2(0.5, 0.5);
	holder.Position = UDim2.fromScale(0.5, 0.5);
	holder.Size = UDim2.fromScale(1, 1);
	for (const bit of art.runs.split(";")) {
		const [xs, ys, ws, hs, hex, as] = bit.split(",");
		if (as === undefined) continue;
		const w = tonumber(ws)!;
		const h = tonumber(hs)!;
		const x = flipX ? art.sw - tonumber(xs)! - w : tonumber(xs)!;
		const y = flipY ? art.sh - tonumber(ys)! - h : tonumber(ys)!;
		const f = new Instance("Frame");
		f.BorderSizePixel = 0;
		f.BackgroundColor3 = Color3.fromHex(hex);
		f.Name = as;
		f.BackgroundTransparency = 1 - tonumber(as)! / TEX_ALPHA_LEVELS;
		// A hair of overlap so neighbouring runs leave no seams when scaled.
		f.Position = UDim2.fromScale(x / art.sw, y / art.sh);
		f.Size = new UDim2(w / art.sw, 1, h / art.sh, 1);
		f.Parent = holder;
	}
	templates.set(id, holder);
	return holder;
}

export class WImage {
	x: number;
	y: number;
	alpha = 1;
	rotation = 0;
	scaleX = 1;
	scaleY = 1;
	width = 1;
	height = 1;
	visible = true;
	active = true;
	depth = 0;
	scene = true;
	texture: { key: string };
	originX = 0.5;
	originY = 0.5;
	flipX = false;
	flipY = false;
	tint?: number;
	tintFill = false;
	blend = 0;
	data = new Map<string, unknown>();
	/** Shapes made by add.circle (drawn on a Gfx layer instead of a picture). */
	circle?: { r: number; color: number; alpha: number };
	/** Not drawn: a stand-in for something the Roblox side draws itself (a hero's body). */
	proxy = false;
	// what is on screen now
	att?: Attachment;
	gui?: BillboardGui;
	holder?: Frame;
	bits: [Frame, Color3, number][] = [];
	shown = "";
	/** Pictures built earlier for other looks, hidden (see sync). */
	built = new Map<string, [Frame, [Frame, Color3, number][]]>();
	lastAlpha = -1;
	lastVisible = true;

	constructor(private mgr: WebWorld, x: number, y: number, key: string) {
		this.x = x;
		this.y = y;
		this.texture = { key };
		const art = TEXTURES[key];
		if (art) {
			this.width = art.w;
			this.height = art.h;
		}
	}
	scale() {
		return this.scaleX;
	}
	displayWidth() {
		return this.width * math.abs(this.scaleX);
	}
	displayHeight() {
		return this.height * math.abs(this.scaleY);
	}
	setOrigin(x: number, y?: number) {
		this.originX = x;
		this.originY = y ?? x;
		return this;
	}
	setScale(x: number, y?: number) {
		this.scaleX = x;
		this.scaleY = y ?? x;
		return this;
	}
	setRotation(r: number) {
		this.rotation = r;
		return this;
	}
	setAngle(d: number) {
		this.rotation = math.rad(d);
		return this;
	}
	setAlpha(a: number) {
		this.alpha = a;
		return this;
	}
	setDepth(d: number) {
		this.depth = d;
		return this;
	}
	setTint(c: number) {
		this.tint = c === 0xffffff ? undefined : c;
		this.tintFill = false;
		return this;
	}
	setTintFill(c: number) {
		this.tint = c;
		this.tintFill = true;
		return this;
	}
	clearTint() {
		this.tint = undefined;
		this.tintFill = false;
		return this;
	}
	setBlendMode(m: number) {
		this.blend = m;
		return this;
	}
	setPosition(x: number, y?: number) {
		this.x = x;
		this.y = y ?? x;
		return this;
	}
	setX(x: number) {
		this.x = x;
		return this;
	}
	setY(y: number) {
		this.y = y;
		return this;
	}
	setVisible(v: boolean) {
		this.visible = v;
		return this;
	}
	setTexture(key: string) {
		if (key === this.texture.key) return this;
		this.texture = { key };
		const art = TEXTURES[key];
		if (art) {
			this.width = art.w;
			this.height = art.h;
		}
		return this;
	}
	setFlipX(v: boolean) {
		this.flipX = v;
		return this;
	}
	setFlipY(v: boolean) {
		this.flipY = v;
		return this;
	}
	setData(key: string, v: unknown) {
		this.data.set(key, v);
		return this;
	}
	getData<T = unknown>(key: string): T {
		return this.data.get(key) as T;
	}
	// Text only (add.text): kept here so one class covers both.
	text = "";
	textColor = "#ffffff";
	setText(s: string) {
		this.text = s;
		return this;
	}
	setColor(c: string) {
		this.textColor = c;
		return this;
	}
	setResolution(_r: number) {
		return this;
	}
	destroy() {
		if (!this.active) return;
		this.active = false;
		this.scene = false;
		this.att?.Destroy();
		this.att = undefined;
		this.mgr.images.delete(this);
	}

	/** Puts the picture on screen as it is now (called once a frame). */
	sync() {
		if (this.proxy) return;
		if (this.circle) return; // drawn by the world on its Gfx
		const key = this.texture.key;
		const look = `${key}|${this.flipX}|${this.flipY}|${this.tint ?? "-"}|${this.tintFill}|${this.blend}`;
		const isText = this.text !== "" || this.data.get("__text") === true;
		if (!this.att) {
			const att = new Instance("Attachment");
			att.Parent = this.mgr.anchor;
			this.att = att;
			const gui = new Instance("BillboardGui");
			gui.LightInfluence = 0;
			gui.ResetOnSpawn = false;
			gui.MaxDistance = 1000;
			gui.ClipsDescendants = false;
			gui.Adornee = att;
			gui.Parent = att;
			this.gui = gui;
		}
		const gui = this.gui!;
		if (isText) {
			let label = gui.FindFirstChildOfClass("TextLabel");
			if (!label) {
				label = new Instance("TextLabel");
				label.BackgroundTransparency = 1;
				label.Size = UDim2.fromScale(1, 1);
				label.Font = Enum.Font.Code;
				label.TextScaled = true;
				label.TextStrokeTransparency = 0;
				label.Parent = gui;
			}
			label.Text = this.text;
			label.TextColor3 = Color3.fromHex(this.textColor.gsub("#", "")[0]);
			label.TextTransparency = 1 - this.alpha;
			gui.Size = UDim2.fromScale(this.text.size() * 16 * this.scaleX * S, 32 * this.scaleY * S);
			this.att.Position = new Vector3(this.x * S, depthHeight(this.depth), (this.y - 16 * this.scaleY * (1 - this.originY)) * S);
			gui.Enabled = this.visible;
			return;
		}
		if (look !== this.shown) {
			// Pictures already built for this image are kept (hidden) so frame-by-frame animations
			// (COCKROACH SHOT's scuttling legs) swap back and forth without rebuilding Frames.
			if (this.holder && this.shown !== "") {
				this.holder.Visible = false;
				this.built.set(this.shown, [this.holder, this.bits]);
				if (this.built.size() > 6) {
					for (const [k, [h]] of this.built) if (k !== look) h.Destroy();
					this.built.clear();
				}
			}
			this.shown = look;
			this.holder = undefined;
			this.bits = [];
			const done = this.built.get(look);
			const tpl = done ? undefined : template(key, this.flipX, this.flipY);
			if (done) {
				[this.holder, this.bits] = done;
				this.holder.Visible = true;
				this.built.delete(look);
			} else if (tpl) {
				const h = tpl.Clone();
				const t = this.tint !== undefined ? hexColor(this.tint) : undefined;
				const add = this.blend === 1;
				for (const f of h.GetChildren()) {
					if (!f.IsA("Frame")) continue;
					let c = f.BackgroundColor3;
					if (t && this.tintFill) c = t;
					else if (t) c = new Color3(c.R * t.R, c.G * t.G, c.B * t.B);
					let a = (tonumber(f.Name) ?? TEX_ALPHA_LEVELS) / TEX_ALPHA_LEVELS;
					// No additive blending here. Adding a dark pixel changes almost nothing, so a glowing
					// picture's brightness becomes its see-through-ness (black backgrounds vanish), and what
					// stays is lit a little toward white and drawn stronger.
					if (add) {
						const m = math.max(c.R, c.G, c.B);
						if (m < 0.1) {
							f.Destroy();
							continue;
						}
						c = new Color3(c.R / m, c.G / m, c.B / m);
						if (this.tint !== 0) c = c.Lerp(new Color3(1, 1, 1), 0.2);
						a = math.min(1, a * m * 1.25);
					}
					f.BackgroundColor3 = c;
					this.bits.push([f, c, a]);
				}
				h.Parent = gui;
				this.holder = h;
			}
			this.lastAlpha = -1;
		}
		if (bad(this.x, this.y, this.scaleX, this.scaleY, this.rotation, this.alpha)) {
			if (FX_DEBUG.on && !this.data.has("__badwarned")) {
				this.data.set("__badwarned", true);
				warn(`bad image ${this.texture.key} x=${this.x} y=${this.y} sx=${this.scaleX} sy=${this.scaleY} r=${this.rotation} a=${this.alpha}`);
			}
			gui.Enabled = false;
			this.lastVisible = false;
			return;
		}
		const dw = this.width * math.abs(this.scaleX);
		const dh = this.height * math.abs(this.scaleY);
		gui.Size = UDim2.fromScale(math.max(0.01, dw * S), math.max(0.01, dh * S));
		// The picture's centre from its origin, turned with it.
		const cx = (0.5 - this.originX) * dw;
		const cy = (0.5 - this.originY) * dh;
		const c = math.cos(this.rotation);
		const s = math.sin(this.rotation);
		this.att!.Position = new Vector3((this.x + cx * c - cy * s) * S, depthHeight(this.depth), (this.y + cx * s + cy * c) * S);
		if (this.holder) this.holder.Rotation = math.deg(this.rotation);
		const vis = this.visible && this.alpha > 0.01;
		if (vis !== this.lastVisible) {
			this.lastVisible = vis;
			gui.Enabled = vis;
		}
		// Alpha in steps: it touches every Frame of the picture.
		const a = math.clamp(math.round(this.alpha * 10) / 10, 0, 1);
		if (a !== this.lastAlpha && vis) {
			this.lastAlpha = a;
			for (const [f, , base] of this.bits) f.BackgroundTransparency = 1 - base * a;
		}
	}
}
export type WText = WImage;

// ------------------------------------------------------------------ tweens and timers

const EASES: Record<string, (t: number) => number> = {
	Linear: (t) => t,
	"Quad.easeIn": (t) => t * t,
	"Quad.easeOut": (t) => t * (2 - t),
	"Quad.easeInOut": (t) => (t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t),
	"Cubic.easeIn": (t) => t * t * t,
	"Cubic.easeOut": (t) => 1 - (1 - t) ** 3,
	"Cubic.easeInOut": (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
	"Sine.easeIn": (t) => 1 - math.cos((t * math.pi) / 2),
	"Sine.easeOut": (t) => math.sin((t * math.pi) / 2),
	"Sine.easeInOut": (t) => -(math.cos(math.pi * t) - 1) / 2,
	"Back.easeOut": (t) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2,
	"Back.easeIn": (t) => 2.70158 * t * t * t - 1.70158 * t * t,
	"Expo.easeOut": (t) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t)),
	"Expo.easeIn": (t) => (t <= 0 ? 0 : 2 ** (10 * t - 10)),
	"Power1": (t) => t * (2 - t),
	"Power2": (t) => 1 - (1 - t) ** 3,
	"Power3": (t) => 1 - (1 - t) ** 4,
};
const easeOf = (name: unknown): ((t: number) => number) => {
	if (!typeIs(name, "string")) return EASES.Linear; // Phaser's default ease (Power0)
	return EASES[name] ?? EASES[name.gsub("%.easeOut$", ".easeOut")[0]] ?? EASES.Linear;
};

const RESERVED = new Set(["targets", "duration", "delay", "ease", "yoyo", "repeat", "hold", "onComplete", "onUpdate", "onStart", "repeatDelay", "props", "persist", "paused"]);

interface Track {
	target: Record<string, unknown>;
	key: string;
	from: number;
	to: number;
	ease: (t: number) => number;
	delay: number;
	duration: number;
}
interface Tween {
	tracks: Track[];
	age: number;
	end: number;
	yoyo: boolean;
	repeat: number;
	onComplete?: () => void;
	onUpdate?: () => void;
	started: boolean;
	spec: Record<string, unknown>;
}

function readProp(t: Record<string, unknown>, key: string): number {
	if (key === "scale") return (t.scaleX as number) ?? 1;
	if (key === "angle") return math.deg((t.rotation as number) ?? 0);
	return (t[key] as number) ?? 0;
}
function writeProp(t: Record<string, unknown>, key: string, v: number) {
	if (key === "scale") {
		t.scaleX = v;
		t.scaleY = v;
	} else if (key === "angle") t.rotation = math.rad(v);
	else t[key] = v;
}

// ------------------------------------------------------------------ the world

export interface Timer {
	at: number;
	every: number;
	left: number;
	cb: () => void;
	dead: boolean;
	remove: (dispatch?: boolean) => void;
	destroy: () => void;
}

/** Everything the ported code draws with, shared by one scene. */
export class WebWorld {
	images = new Set<WImage>();
	tweens: Tween[] = [];
	timers: Timer[] = [];
	now = 0; // ms
	anchor: Part;
	circles: Gfx;
	sparksGfx: Gfx;
	sparks: { x: number; y: number; vx: number; vy: number; age: number; life: number }[] = [];
	shake = { left: 0, time: 0, intensity: 0 };
	flash = { left: 0, time: 0, color: new Color3(1, 1, 1) };
	view = { x: 0, y: 0, width: 300, height: 300, right: 300, bottom: 300, centerX: 150, centerY: 150 };

	constructor(public folder: Instance) {
		const p = new Instance("Part");
		p.Anchored = true;
		p.CanCollide = false;
		p.CanQuery = false;
		p.CanTouch = false;
		p.Transparency = 1;
		p.Size = new Vector3(0.1, 0.1, 0.1);
		p.Position = new Vector3(0, 0, 0);
		p.Name = "WebFx";
		p.Parent = folder;
		this.anchor = p;
		this.circles = new Gfx(folder, depthHeight(500));
		this.sparksGfx = new Gfx(folder, depthHeight(50));
	}

	image(x: number, y: number, key: string) {
		const img = new WImage(this, x, y, key);
		this.images.add(img);
		return img;
	}

	addTween(cfg: Record<string, unknown>) {
		const targets = (typeIs(cfg.targets, "table") && (cfg.targets as unknown[])[0] !== undefined ? cfg.targets : [cfg.targets]) as Record<string, unknown>[];
		const duration = ((cfg.duration as number) ?? 1000) / 1000;
		const delay = ((cfg.delay as number) ?? 0) / 1000;
		const ease = easeOf(cfg.ease ?? "Linear");
		const tw: Tween = { tracks: [], age: 0, end: 0, yoyo: cfg.yoyo === true, repeat: (cfg.repeat as number) ?? 0, onComplete: cfg.onComplete as (() => void) | undefined, onUpdate: cfg.onUpdate as (() => void) | undefined, started: false, spec: cfg };
		for (const target of targets) {
			if (target === undefined) continue;
			for (const [k, v] of pairs(cfg)) {
				const key = k as string;
				if (RESERVED.has(key)) continue;
				let to = 0;
				let from: number | undefined;
				let e = ease;
				let d = duration;
				let dl = delay;
				if (typeIs(v, "number")) to = v;
				else if (typeIs(v, "string")) {
					const cur = readProp(target, key);
					const n = tonumber(v.sub(3)) ?? 0;
					to = v.sub(1, 2) === "+=" ? cur + n : v.sub(1, 2) === "-=" ? cur - n : tonumber(v) ?? cur;
				} else if (typeIs(v, "table")) {
					const o = v as { value?: unknown; from?: number; to?: number; ease?: string; duration?: number; delay?: number };
					if (o.from !== undefined) from = o.from;
					to = (o.to as number) ?? (o.value as number) ?? 0;
					if (typeIs(o.value, "string")) {
						const cur = readProp(target, key);
						const n = tonumber((o.value as string).sub(3)) ?? 0;
						to = (o.value as string).sub(1, 2) === "+=" ? cur + n : cur - n;
					}
					if (o.ease) e = easeOf(o.ease);
					if (o.duration !== undefined) d = o.duration / 1000;
					if (o.delay !== undefined) dl = o.delay / 1000;
				} else continue;
				if (from !== undefined) writeProp(target, key, from);
				tw.tracks.push({ target, key, from: from ?? readProp(target, key), to, ease: e, delay: dl, duration: d });
				tw.end = math.max(tw.end, dl + d);
			}
		}
		this.tweens.push(tw);
		return tw;
	}

	addTimer(ms: number, cb: () => void, times = 0, every = ms): Timer {
		const t: Timer = {
			at: this.now + ms,
			every,
			left: times,
			cb,
			dead: false,
			remove: () => (t.dead = true),
			destroy: () => (t.dead = true),
		};
		this.timers.push(t);
		return t;
	}

	explode(n: number, x: number, y: number) {
		for (let i = 0; i < n && this.sparks.size() < 300; i++) {
			const a = math.random() * math.pi * 2;
			const sp = 40 + math.random() * 100;
			this.sparks.push({ x, y, vx: math.cos(a) * sp, vy: math.sin(a) * sp, age: 0, life: 0.4 });
		}
	}

	/** Runs tweens, timers and sparks, and puts every picture on screen. */
	step(dt: number, view: [number, number, number, number]) {
		this.now += dt * 1000;
		this.view = { x: view[0], y: view[1], width: view[2], height: view[3], right: view[0] + view[2], bottom: view[1] + view[3], centerX: view[0] + view[2] / 2, centerY: view[1] + view[3] / 2 };
		for (let i = this.tweens.size() - 1; i >= 0; i--) {
			const tw = this.tweens[i];
			tw.age += dt;
			for (const tr of tw.tracks) {
				if (tw.age < tr.delay) continue;
				let t = tr.duration > 0 ? math.clamp((tw.age - tr.delay) / tr.duration, 0, tw.yoyo ? 2 : 1) : 1;
				if (t > 1) t = 2 - t; // yoyo: back again
				writeProp(tr.target, tr.key, tr.from + (tr.to - tr.from) * tr.ease(t));
			}
			tw.onUpdate?.();
			if (tw.age >= (tw.yoyo ? tw.end * 2 : tw.end)) {
				if (tw.repeat !== 0) {
					tw.repeat = tw.repeat > 0 ? tw.repeat - 1 : tw.repeat;
					tw.age = 0;
					for (const tr of tw.tracks) writeProp(tr.target, tr.key, tr.from);
				} else {
					this.tweens.remove(i);
					tw.onComplete?.();
				}
			}
		}
		for (let i = this.timers.size() - 1; i >= 0; i--) {
			const t = this.timers[i];
			if (t.dead) {
				this.timers.remove(i);
				continue;
			}
			if (this.now >= t.at) {
				t.cb();
				if (t.left !== 0 && !t.dead) {
					if (t.left > 0) t.left -= 1;
					t.at += t.every;
				} else this.timers.remove(i);
			}
		}
		const g = this.sparksGfx;
		g.begin(view[0], view[1], view[2], view[3]);
		for (let i = this.sparks.size() - 1; i >= 0; i--) {
			const p = this.sparks[i];
			p.age += dt;
			if (p.age >= p.life) {
				this.sparks.remove(i);
				continue;
			}
			p.x += p.vx * dt;
			p.y += p.vy * dt;
			const k = 1.5 * (1 - p.age / p.life);
			g.fillStyle(0xffe08a, 1).fillRect(p.x - 1.5 * k, p.y - 1.5 * k, 3 * k, 3 * k);
			g.fillStyle(0xffffff, 1).fillRect(p.x - 0.5 * k, p.y - 0.5 * k, k, k);
		}
		g.end();
		const c = this.circles;
		c.begin(view[0], view[1], view[2], view[3]);
		for (const img of this.images) {
			if (img.circle && img.visible) c.fillStyle(img.circle.color, img.circle.alpha * img.alpha).fillCircle(img.x, img.y, img.circle.r * img.scaleX);
			else img.sync();
		}
		c.end();
		if (this.shake.left > 0) this.shake.left = math.max(0, this.shake.left - dt);
		if (this.flash.left > 0) this.flash.left = math.max(0, this.flash.left - dt);
	}

	/** Where the camera is pushed by a shake right now, in world pixels. */
	shakeOffset(): [number, number] {
		if (this.shake.left <= 0) return [0, 0];
		const m = this.shake.intensity * this.view.width;
		return [(math.random() * 2 - 1) * m, (math.random() * 2 - 1) * m];
	}
}

export class Graphics extends Gfx {}

/** The scene the web code's `this` is: what GameScene offers it. */
export class WebBase {
	room?: { sessionId: string; state: WState };
	players = new JSMap<string, WPlayerView>();
	enemies = new JSMap<string, { sprite: WImage }>();
	bullets = new JSMap<string, WImage>();
	aim = 0;
	charge2 = 0;
	pingMs = 0;
	localAttackTimer = 0;
	predicted = { x: 0, y: 0 };
	fx: Gfx;
	zoneFloor: Gfx;
	zoneSky: Gfx;
	beams: Gfx;
	sparks: { explode: (n: number, x: number, y: number) => void };
	add: {
		image: (x: number, y: number, key: string) => WImage;
		sprite: (x: number, y: number, key: string) => WImage;
		text: (x: number, y: number, s: string, style?: Record<string, unknown>) => WImage;
		circle: (x: number, y: number, r: number, color?: number, alpha?: number) => WImage;
	};
	tweens: { add: (cfg: Record<string, unknown>) => unknown };
	time: { now: number; delayedCall: (ms: number, cb: () => void) => Timer; addEvent: (cfg: { delay: number; repeat?: number; loop?: boolean; callback: () => void }) => Timer };
	cameras: { main: { shake: (ms: number, intensity?: number) => void; flash: (ms: number, r?: number, g?: number, b?: number) => void; worldView: WebWorld["view"]; zoom: number } };
	textures: { exists: (key: string) => boolean; get: (key: string) => { getSourceImage: () => { width: number; height: number } } };

	constructor(public world: WebWorld) {
		const folder = world.folder;
		this.zoneFloor = new Gfx(folder, depthHeight(-3));
		this.zoneSky = new Gfx(folder, depthHeight(960));
		this.fx = new Gfx(folder, depthHeight(950));
		this.beams = new Gfx(folder, depthHeight(940));
		this.sparks = { explode: (n, x, y) => world.explode(n, x, y) };
		this.add = {
			image: (x, y, key) => world.image(x, y, key),
			sprite: (x, y, key) => world.image(x, y, key),
			text: (x, y, s) => {
				const t = world.image(x, y, "");
				t.text = s;
				t.data.set("__text", true);
				return t;
			},
			circle: (x, y, r, color, alpha) => {
				const c = world.image(x, y, "");
				c.circle = { r, color: color ?? 0xffffff, alpha: alpha ?? 1 };
				return c;
			},
		};
		this.tweens = { add: (cfg) => world.addTween(cfg) };
		const time = {
			now: 0,
			delayedCall: (ms: number, cb: () => void) => world.addTimer(ms, cb),
			addEvent: (cfg: { delay: number; repeat?: number; loop?: boolean; callback: () => void }) => world.addTimer(cfg.delay, cfg.callback, cfg.loop ? -1 : cfg.repeat ?? 0),
		};
		this.time = time;
		this.cameras = {
			main: {
				shake: (ms, intensity) => {
					world.shake.left = math.max(world.shake.left, ms / 1000);
					world.shake.intensity = math.max(world.shake.left > 0 ? world.shake.intensity : 0, intensity ?? 0.05);
				},
				flash: (ms, r, g, b) => {
					world.flash.left = ms / 1000;
					world.flash.time = ms / 1000;
					world.flash.color = Color3.fromRGB(r ?? 255, g ?? 255, b ?? 255);
				},
				worldView: world.view,
				zoom: 1,
			},
		};
		this.textures = {
			exists: (key) => TEXTURES[key] !== undefined,
			get: (key) => ({ getSourceImage: () => ({ width: TEXTURES[key]?.w ?? 1, height: TEXTURES[key]?.h ?? 1 }) }),
		};
	}

	/** Called by the Roblox side before the web code runs each frame. */
	beginFrame(view: [number, number, number, number]) {
		this.time.now = this.world.now;
		this.cameras.main.worldView = this.world.view;
		for (const g of [this.zoneFloor, this.zoneSky, this.fx, this.beams]) g.begin(view[0], view[1], view[2], view[3]);
	}

	endFrame() {
		for (const g of [this.zoneFloor, this.zoneSky, this.fx, this.beams]) g.end();
	}

	nearness(_x: number, _y: number) {
		return 1;
	}
	noteTexture(kind: string) {
		return kind;
	}
}

export namespace Phaser {
	export const BlendModes = { NORMAL: 0, ADD: 1, MULTIPLY: 2, SCREEN: 3 };
	export type Scene = WebBase;
	export namespace GameObjects {
		export type Image = WImage;
		export type Sprite = WImage;
		export type Arc = WImage;
		export type Text = WImage;
		export type Graphics = Gfx;
	}
	export namespace Display {
		export namespace Color {
			export function GetColor(r: number, g: number, b: number) {
				return (math.floor(r) << 16) | (math.floor(g) << 8) | math.floor(b);
			}
			export function HSVToRGB(h: number, s: number, v: number) {
				const c = Color3.fromHSV(h, s, v);
				return { r: math.round(c.R * 255), g: math.round(c.G * 255), b: math.round(c.B * 255) };
			}
		}
	}
	export namespace Types {
		export namespace Display {
			export type ColorObject = { r: number; g: number; b: number };
		}
	}
}

/** Shot textures the web game draws on demand: they were rendered ahead of time. */
export function fxShotTexture(_scene: WebBase, kind: string) {
	return TEXTURES[kind] !== undefined ? kind : "fxo:orb:ffffff:3";
}
export function dashSound(..._args: unknown[]) {}
export function heroArtLayout(_id: string) {
	return { scale: 2 / 3, originY: 0.97 };
}
