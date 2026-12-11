// The web game's in-game HUD (client/src/scenes/HudScene.ts) in Roblox GUI, at the same spots:
// the game area is the web game's canvas size (600 px tall on PC, 440 on phones, 1000-1300 wide)
// scaled to fit the screen, so every number from HudScene carries over. Plus the page's BACK button.

import { UserInputService } from "@rbxts/services";
import { BOT_LEVELS, CLASSIC_LIVES, DASH_COOLDOWN, heroOf, PVP_KILLS_TO_WIN, ringStage, WAVE_COUNT } from "shared/gen/game";
import { ROYALE_MAP, ROYALE_SAFE_TIME, ROYALE_SHRINK_TIME } from "shared/gen/royale";
import { E, FLAG, P, Row, Snapshot, Z } from "shared/net";
import { border, box, button, corner, hex, label, make } from "./kit";

const PLAYER_COATS = ["#3b7dd8", "#d84b3b", "#3bd87a", "#c93bd8"];

/** The web game's canvas size for this screen (touchLayout.ts gameSize). */
export function gameSize(view: Vector2, touch: boolean): Vector2 {
	const aspect = math.max(view.X, view.Y) / math.max(1, math.min(view.X, view.Y));
	let height = touch ? 440 : 600;
	let width = math.round(height * aspect);
	if (width < 1000) [width, height] = [1000, math.round(1000 / aspect)];
	if (width > 1300) [width, height] = [1300, math.max(360, math.round(1300 / aspect))];
	return new Vector2(width, height);
}

/** A disc (radius r, centred at cx, cy). */
function disc(parent: Instance, cx: number, cy: number, r: number, color: string, transparency = 0, z = 1): Frame {
	const f = box(parent, { AnchorPoint: new Vector2(0.5, 0.5), Position: UDim2.fromOffset(cx, cy), Size: UDim2.fromOffset(2 * r, 2 * r), BackgroundTransparency: transparency, BackgroundColor3: hex(color), ZIndex: z });
	corner(f, 10000);
	return f;
}

/**
 * A pie slice of a disc, clockwise from 12 o'clock: two half-clips, each holding the disc with a hard-edged
 * gradient turned to the slice's angle (`inverse`: everything but the slice).
 */
class Pie {
	readonly root: Frame;
	private grads: UIGradient[] = [];
	constructor(parent: Instance, cx: number, cy: number, r: number, color: string, transparency: number, private inverse: boolean, z: number) {
		this.root = box(parent, { AnchorPoint: new Vector2(0.5, 0.5), Position: UDim2.fromOffset(cx, cy), Size: UDim2.fromOffset(2 * r, 2 * r), ZIndex: z });
		for (const side of [0, 1]) {
			const clip = box(this.root, { Size: UDim2.fromScale(0.5, 1), Position: UDim2.fromScale(side * 0.5, 0), ClipsDescendants: true, ZIndex: z });
			const d = box(clip, { Size: UDim2.fromScale(2, 1), Position: UDim2.fromScale(-side, 0), BackgroundTransparency: 0, BackgroundColor3: hex(color), ZIndex: z });
			corner(d, 10000);
			const t = transparency;
			const a = inverse ? 1 : t;
			const b = inverse ? t : 1;
			this.grads.push(
				make("UIGradient", { Transparency: new NumberSequence([new NumberSequenceKeypoint(0, a), new NumberSequenceKeypoint(0.5, a), new NumberSequenceKeypoint(0.501, b), new NumberSequenceKeypoint(1, b)]) }, d),
			);
		}
	}
	/** Share 0..1 of the circle covered by the slice. */
	set(share: number) {
		const a = math.clamp(share, 0, 1) * 360;
		this.grads[1].Rotation = math.min(a, 180); // right half
		this.grads[0].Rotation = math.max(a, 180); // left half
	}
}

interface Slot {
	root: Frame;
	shadow: Frame;
	grey: Frame;
	gold: Pie;
	body: Frame;
	glow: Frame;
	ring: UIStroke;
	outer: UIStroke;
	outerFrame: Frame;
	wedge: Pie;
	num: TextLabel;
	key: TextLabel;
	name: TextLabel;
	note: TextLabel;
}

export class Hud {
	readonly gui: ScreenGui;
	private backGui: ScreenGui;
	private area: Frame;
	private scale: UIScale;
	private size = new Vector2(1067, 600);
	private bars: Frame;
	private hpFrame: Frame;
	private hpTrailBar: Frame;
	private hpMain: Frame;
	private hpShine: Frame;
	private hpDark: Frame;
	private hpFlashFrame: Frame;
	private hpLow: UIStroke;
	private hpNum: TextLabel;
	private dashFill: Frame;
	private dashShine: Frame;
	private hpText: TextLabel;
	private skills: TextLabel;
	private waveText: TextLabel;
	private banner: TextLabel;
	private special: TextLabel;
	private scores: TextLabel;
	private coats: Frame;
	private bossBar: Frame;
	private bossFill: Frame;
	private slotsFrame: Frame;
	private slots: Slot[] = [];
	private hint: TextLabel;
	private hpTrail = 1;
	private hpFlash = 0;
	private wasStand = false;
	private standUntil = 0;
	private shownCount = -1;
	readonly touch = UserInputService.TouchEnabled && !UserInputService.KeyboardEnabled;
	private charge: Frame;
	private chargeFill: Frame;

	constructor(parent: Instance, onBack: () => void) {
		this.gui = make("ScreenGui", { Name: "RiftbornHud", ResetOnSpawn: false, IgnoreGuiInset: true, Enabled: false, ZIndexBehavior: Enum.ZIndexBehavior.Sibling, DisplayOrder: 4 }, parent);
		// The canvas (FIT, centred).
		this.area = box(this.gui, { AnchorPoint: new Vector2(0.5, 0.5), Position: UDim2.fromScale(0.5, 0.5), Size: UDim2.fromOffset(1067, 600), Name: "Canvas" });
		this.scale = make("UIScale", {}, this.area);
		const A = this.area;
		const stroke = (t: TextLabel, w: number) => {
			make("UIStroke", { Color: new Color3(0, 0, 0), Thickness: w / 2, ApplyStrokeMode: Enum.ApplyStrokeMode.Contextual }, t);
			return t;
		};

		this.bars = box(A, { Size: UDim2.fromScale(1, 1) });
		// HP bar: x 20, y 40, 260 x 16.
		const x = 20, y = 40, w = 260, h = 16;
		this.hpFrame = box(A, { Position: UDim2.fromOffset(x - 4, y - 4), Size: UDim2.fromOffset(w + 8, h + 8), BackgroundTransparency: 0.25, BackgroundColor3: hex("#000000") });
		const white = box(this.hpFrame, { Position: UDim2.fromOffset(2, 2), Size: UDim2.fromOffset(w + 4, h + 4), BackgroundTransparency: 0.1, BackgroundColor3: hex("#ffffff") });
		const inner = box(white, { Position: UDim2.fromOffset(2, 2), Size: UDim2.fromOffset(w, h), BackgroundTransparency: 0, BackgroundColor3: hex("#3a0d12"), ClipsDescendants: true });
		this.hpTrailBar = box(inner, { Size: UDim2.fromScale(1, 1), BackgroundTransparency: 0, BackgroundColor3: hex("#fff4d0") });
		this.hpMain = box(inner, { Size: UDim2.fromScale(1, 1), BackgroundTransparency: 0, BackgroundColor3: hex("#3ce060") });
		this.hpShine = box(this.hpMain, { Size: new UDim2(1, 0, 0, 4), BackgroundTransparency: 0.65, BackgroundColor3: hex("#ffffff") });
		this.hpDark = box(this.hpMain, { Size: new UDim2(1, 0, 0, 3), Position: new UDim2(0, 0, 1, -3), BackgroundTransparency: 0.75, BackgroundColor3: hex("#000000") });
		for (let i = 1; i < 10; i++) box(inner, { Position: UDim2.fromOffset(math.round((w * i) / 10), h - 5), Size: UDim2.fromOffset(1, 5), BackgroundTransparency: 0.65, BackgroundColor3: hex("#000000"), ZIndex: 2 });
		this.hpFlashFrame = box(inner, { Size: UDim2.fromScale(1, 1), BackgroundTransparency: 1, BackgroundColor3: hex("#ffffff"), ZIndex: 3 });
		const lowBox = box(A, { Position: UDim2.fromOffset(x - 5, y - 5), Size: UDim2.fromOffset(w + 10, h + 10) });
		this.hpLow = border(lowBox, "#ff2a2a", 2, 1);
		this.hpLow.LineJoinMode = Enum.LineJoinMode.Miter;
		this.hpNum = stroke(label(A, "", 9, "#ffffff", { AnchorPoint: new Vector2(0.5, 0.5), Position: UDim2.fromOffset(x + w / 2, y + h / 2 + 1), Size: UDim2.fromOffset(w, h), ZIndex: 4 }), 3);
		// Dash bar: y 64, 260 x 6.
		const dash = box(A, { Position: UDim2.fromOffset(x - 2, 64 - 2), Size: UDim2.fromOffset(w + 4, 6 + 4), BackgroundTransparency: 0.25, BackgroundColor3: hex("#000000") });
		const dashIn = box(dash, { Position: UDim2.fromOffset(2, 2), Size: UDim2.fromOffset(w, 6), BackgroundTransparency: 0, BackgroundColor3: hex("#0c1a33") });
		this.dashFill = box(dashIn, { Size: UDim2.fromScale(1, 1), BackgroundTransparency: 0, BackgroundColor3: hex("#4ac8ff") });
		this.dashShine = box(this.dashFill, { Size: new UDim2(1, 0, 0, 2), BackgroundTransparency: 0.55, BackgroundColor3: hex("#ffffff") });

		this.hpText = label(A, "", 12, "#ffffff", { Position: UDim2.fromOffset(76, 18), Size: UDim2.fromOffset(600, 14), TextXAlignment: Enum.TextXAlignment.Left, TextYAlignment: Enum.TextYAlignment.Top, TextWrapped: false });
		this.skills = label(A, "", 10, "#ffffff", { Position: UDim2.fromOffset(20, 64 + 12), Size: UDim2.fromOffset(400, 60), TextXAlignment: Enum.TextXAlignment.Left, TextYAlignment: Enum.TextYAlignment.Top, LineHeight: 1.6 });
		this.waveText = label(A, "", 12, "#ffd23f", { AnchorPoint: new Vector2(0.5, 0), Position: new UDim2(0.5, 0, 0, 16), Size: UDim2.fromOffset(700, 14), TextWrapped: false });
		this.banner = stroke(label(A, "", 20, "#ffffff", { AnchorPoint: new Vector2(0.5, 0.5), Position: new UDim2(0.5, 0, 0, 120), Size: UDim2.fromOffset(900, 90), LineHeight: 1.2, ZIndex: 5 }), 4);
		this.special = stroke(label(A, "", 18, "#ffffff", { AnchorPoint: new Vector2(0.5, 0.5), Position: new UDim2(0.5, 0, 0.68, 0), Size: UDim2.fromOffset(900, 60), LineHeight: 1.2, ZIndex: 5 }), 5);
		this.scores = label(A, "", 10, "#ffffff", { AnchorPoint: new Vector2(1, 0), Position: new UDim2(1, -20, 0, 16), Size: UDim2.fromOffset(360, 200), TextXAlignment: Enum.TextXAlignment.Right, TextYAlignment: Enum.TextYAlignment.Top, LineHeight: 1.6, TextWrapped: false });
		this.coats = box(A, { AnchorPoint: new Vector2(1, 0), Position: new UDim2(1, -6, 0, 0), Size: UDim2.fromOffset(6, 200) });
		// A boss's big health bar (dungeons): 500 wide at y 36.
		this.bossBar = box(A, { AnchorPoint: new Vector2(0.5, 0), Position: new UDim2(0.5, 0, 0, 36), Size: UDim2.fromOffset(508, 14), BackgroundTransparency: 0.3, BackgroundColor3: hex("#000000"), Visible: false });
		const bossIn = box(this.bossBar, { Position: UDim2.fromOffset(4, 4), Size: UDim2.fromOffset(500, 6), BackgroundTransparency: 0, BackgroundColor3: hex("#3a2a1a") });
		this.bossFill = box(bossIn, { Size: UDim2.fromScale(1, 1), BackgroundTransparency: 0, BackgroundColor3: hex("#ff7a3a") });

		// Desktop skill slots along the bottom; the controls line under them.
		this.slotsFrame = box(A, { Size: UDim2.fromScale(1, 1), Visible: !this.touch });
		this.hint = label(A, "", 9, "#c9b8c0", { AnchorPoint: new Vector2(0, 1), Position: new UDim2(0, 20, 1, -20 + 9), Size: new UDim2(1, -40, 0, 12), TextXAlignment: Enum.TextXAlignment.Left, TextWrapped: false, Visible: !this.touch });

		// The charge gauge for held skills (drawn over our hero on the web; centred here).
		this.charge = box(A, { AnchorPoint: new Vector2(0.5, 0), Position: new UDim2(0.5, 0, 0.62, 0), Size: UDim2.fromOffset(60, 8), BackgroundTransparency: 0.3, BackgroundColor3: hex("#000000"), Visible: false, ZIndex: 6 });
		this.chargeFill = box(this.charge, { Position: UDim2.fromOffset(1, 1), Size: new UDim2(0, 0, 1, -2), BackgroundTransparency: 0, BackgroundColor3: hex("#ffd23f"), ZIndex: 6 });

		// #back-btn: the page's orange BACK in the top-left corner (not scaled with the canvas), over the lobby too.
		this.backGui = make("ScreenGui", { Name: "RiftbornBack", ResetOnSpawn: false, IgnoreGuiInset: false, Enabled: false, DisplayOrder: 8 }, parent);
		const holder = box(this.backGui, { Position: UDim2.fromOffset(6, 6), Size: UDim2.fromOffset(9 * 6 + 20 + 6, 9 + 12 + 6), ZIndex: 10 });
		box(holder, { Size: UDim2.fromScale(1, 1), Position: UDim2.fromOffset(2, 2), BackgroundTransparency: 0.15, BackgroundColor3: hex("#1a0f14"), ZIndex: 10 });
		const back = button(holder, "◀ BACK", 9, "#1a0f14", { Size: UDim2.fromScale(1, 1), BackgroundColor3: hex("#f07a22"), BackgroundTransparency: 0.15, ZIndex: 11 });
		border(back, "#1a0f14", 3);
		back.Activated.Connect(onBack);

		this.gui.GetPropertyChangedSignal("AbsoluteSize").Connect(() => this.fit());
		this.fit();
	}

	private fit() {
		const view = this.gui.AbsoluteSize;
		if (view.X < 1) return;
		this.size = gameSize(view, this.touch);
		this.area.Size = UDim2.fromOffset(this.size.X, this.size.Y);
		this.scale.Scale = math.min(view.X / this.size.X, view.Y / this.size.Y);
		this.shownCount = -1;
	}

	show(on: boolean) {
		this.gui.Enabled = on;
		this.backGui.Enabled = on;
		this.hpTrail = 1;
	}

	setCharge(share: number) {
		this.charge.Visible = share > 0;
		this.chargeFill.Size = new UDim2(share, -2, 1, -2);
	}

	/** One round slot (HudScene.drawSlot), built once per slot count. */
	private buildSlots(count: number) {
		this.slotsFrame.ClearAllChildren();
		this.slots = [];
		const r = 26;
		const gap = 30;
		for (let i = 0; i < count; i++) {
			const cx = this.size.X / 2 + (i - (count - 1) / 2) * (2 * r + gap);
			const cy = this.size.Y - 76;
			const root = box(this.slotsFrame, { Size: UDim2.fromScale(1, 1) });
			const shadow = disc(root, cx + 2, cy + 3, r + 4, "#000000", 0.45);
			const grey = disc(root, cx, cy, r + 1.5, "#5a5060", 0, 2);
			const gold = new Pie(root, cx, cy, r + 2, "#ffd23f", 0.1, true, 3);
			const body = disc(root, cx, cy, r - 2, "#16121c", 0.08, 4);
			const glow = disc(root, cx, cy, r, "#ffd23f", 0.85, 5);
			const ring = border(glow, "#ffd23f", 4);
			const outerFrame = disc(root, cx, cy, r + 5, "#000000", 1, 5);
			const outer = border(outerFrame, "#fff2a0", 2);
			const wedge = new Pie(root, cx, cy, r - 2, "#000000", 0.4, false, 6);
			const num = label(root, "", 16, "#ffffff", { AnchorPoint: new Vector2(0.5, 0.5), Position: UDim2.fromOffset(cx, cy + 1), Size: UDim2.fromOffset(60, 20), ZIndex: 8 });
			make("UIStroke", { Thickness: 2, Color: new Color3(0, 0, 0) }, num);
			const key = label(root, "", 7, "#1a1018", { AnchorPoint: new Vector2(0.5, 0.5), Position: UDim2.fromOffset(cx, cy - r - 2), Size: UDim2.fromOffset(20, 11), BackgroundTransparency: 0, BackgroundColor3: hex("#ffd23f"), ZIndex: 9, TextWrapped: false });
			const name = label(root, "", 8, "#c9b8c0", { AnchorPoint: new Vector2(0.5, 0), Position: UDim2.fromOffset(cx, cy + r + 7), Size: UDim2.fromOffset(110, 10), ZIndex: 8, TextWrapped: false });
			make("UIStroke", { Thickness: 1.5, Color: new Color3(0, 0, 0) }, name);
			const note = label(root, "", 8, "#7af0ff", { AnchorPoint: new Vector2(0.5, 1), Position: UDim2.fromOffset(cx, cy - r - 12), Size: UDim2.fromOffset(110, 10), ZIndex: 8, TextWrapped: false });
			make("UIStroke", { Thickness: 1.5, Color: new Color3(0, 0, 0) }, note);
			this.slots.push({ root, shadow, grey, gold, body, glow, ring, outer, outerFrame, wedge, num, key, name, note });
		}
	}

	private drawSlot(i: number, sl: { key: string; name: string; left: number; total: number; active: number; note: string }) {
		const s = this.slots[i];
		const ready = sl.left <= 0.01 && sl.active <= 0;
		const frac = sl.total > 0 ? math.clamp(sl.left / sl.total, 0, 1) : 0;
		const t = os.clock();
		s.body.BackgroundColor3 = hex(ready ? "#3a2a12" : "#16121c");
		s.glow.Visible = ready || sl.active > 0;
		s.outerFrame.Visible = ready;
		if (ready) {
			const pulse = 0.6 + 0.4 * math.sin(t * (1000 / 180) + i);
			s.glow.BackgroundColor3 = hex("#ffd23f");
			s.glow.BackgroundTransparency = 1 - (0.1 + 0.08 * pulse);
			s.ring.Color = hex("#ffd23f");
			s.outer.Transparency = 1 - (0.4 + 0.5 * pulse);
			s.gold.set(0);
			s.gold.root.Visible = false;
			s.wedge.root.Visible = false;
			s.grey.Visible = false;
		} else if (sl.active > 0) {
			s.glow.BackgroundColor3 = hex("#2ad0ff");
			s.glow.BackgroundTransparency = 0.75;
			s.ring.Color = hex("#6af0ff");
			s.gold.root.Visible = false;
			s.wedge.root.Visible = false;
			s.grey.Visible = false;
		} else {
			s.grey.Visible = true;
			s.gold.root.Visible = true;
			s.wedge.root.Visible = true;
			s.gold.set(frac);
			s.wedge.set(frac);
		}
		const big = sl.active > 0 ? sl.active : sl.left;
		s.num.Text = ready ? "" : big >= 10 ? tostring(math.ceil(big)) : string.format("%.1f", big);
		s.num.TextColor3 = hex(sl.active > 0 ? "#7af0ff" : "#ffffff");
		s.key.Text = sl.key;
		s.key.Size = UDim2.fromOffset(sl.key.size() * 7 + 4, 11);
		s.name.Text = sl.name.size() > 12 ? sl.name.sub(1, 11) + "." : sl.name;
		s.name.TextColor3 = hex(ready ? "#ffe680" : "#c9b8c0");
		s.note.Text = sl.note;
	}

	update(snap: Snapshot) {
		const rows = snap.players;
		const me = rows.find((r) => r[P.id] === snap.you);
		const num = (r: Row, k: number) => r[k] as number;
		const flag = (r: Row | undefined, f: number) => r !== undefined && ((r[P.flags] as number) & f) !== 0;
		const dead = flag(me, FLAG.dead);
		this.bossBar.Visible = false;
		if (me) {
			const hero = heroOf(me[P.hero] as string);
			this.drawHpBar(num(me, P.hp), num(me, P.maxHp), !!hero.invincible);
			this.drawDashBar(num(me, P.dashCd));
			this.hpText.Text = `${me[P.name]} (${hero.name})`;
			const mode = num(me, P.mode);
			const buff = num(me, P.buff);
			const barrier = flag(me, FLAG.barrier) ? 1 : 0;
			const active1 = math.max(num(me, P.titan), hero.skill.kind === "immortal" ? barrier : 0, num(me, P.revive), hero.skill.kind === "latch" ? num(me, P.latch) : 0, hero.formOf !== undefined ? 0 : buff);
			const active2 = math.max(num(me, P.beam), hero.skill2?.kind === "doves" ? barrier : 0, hero.skill2?.kind === "shoulderroll" ? 0 : num(me, P.active2));
			const k1 = hero.skill.kind;
			const note1 = k1 === "thunderdash" && mode === 1 ? "AGAIN!" : k1 === "shadowstep" && mode === 1 ? "BACK!" : k1 === "empower" && mode === 1 ? "NEXT HIT" : k1 === "swap" ? (mode === 1 ? "GUN" : "KNIFE") : k1 === "passive" ? "PASSIVE" : "";
			const k2 = hero.skill2?.kind;
			const note2 = k2 === "yoyo" ? (mode === 1 ? "YOYO" : "BOLT") : k2 === "shoulderroll" && num(me, P.active2) > 0 ? "GUARD" : k2 === "grapple" && num(me, P.titan) > 0 ? "NO GEAR" : "";
			const lines: string[] = [];
			if (hero.formOf !== undefined) lines.push(`${hero.formOf === "kaido" ? "DRAGON" : "ALIEN"} BACK IN ${string.format("%.1f", buff)}s`);
			if (num(me, P.power) > 1) lines.push(`DMG x${num(me, P.power)}  (CRAFTED)`);
			if (hero.stacks) {
				const max = hero.stacks.max;
				const pips = max !== undefined ? `${string.rep("■", math.min(mode, 12))}${string.rep("□", math.max(0, math.min(max, 12) - mode))}` : string.rep("■", math.min(mode, 12));
				lines.push(`${hero.stacks.label}  ${max !== undefined ? `${mode}/${max}` : `x${mode}`}  <font color="#6ad8ff">${pips}</font>`);
			}
			this.skills.RichText = true;
			this.skills.Text = lines.join("\n");
			if (!this.touch) {
				const slots: { key: string; name: string; left: number; total: number; active: number; note: string }[] = [{ key: "SPACE", name: "DASH", left: num(me, P.dashCd), total: DASH_COOLDOWN, active: 0, note: "" }];
				if (!hero.noSkills) {
					if (hero.formOf !== undefined && hero.skill.kind === "passive") slots.push({ key: "Q", name: "FORM", left: 0, total: 1, active: buff, note: "" });
					else slots.push({ key: "Q", name: hero.skill.name, left: num(me, P.skillCd), total: hero.skill.cooldown, active: active1, note: note1 });
				}
				if (hero.skill2) slots.push({ key: "E", name: hero.skill2.name, left: num(me, P.skill2Cd), total: hero.skill2.cooldown, active: active2, note: note2 });
				if (slots.size() !== this.shownCount) {
					this.shownCount = slots.size();
					this.buildSlots(slots.size());
				}
				slots.forEach((sl, i) => this.drawSlot(i, sl));
				this.hint.Text = `WASD move  MOUSE aim/attack  SPACE dash${hero.noSkills ? "" : `  Q/RMB ${hero.skill.name}`}${hero.skill2 ? `  E ${hero.skill2.name}` : ""}  (hold to aim, release to cast)`;
			}
		}

		// The top line and the big banner, per mode (HudScene.update).
		const phase = snap.phase;
		const timer = math.ceil(snap.phaseTimer);
		let banner = "";
		let special = "";
		let specialColor = "#ffffff";
		const boss = (kind: string, back: string, fill: string) => {
			for (const e of snap.enemies) {
				if (e[E.kind] !== kind || num(e, E.hp) >= num(e, E.maxHp)) continue;
				this.bossBar.Visible = true;
				(this.bossFill.Parent as Frame).BackgroundColor3 = hex(back);
				this.bossFill.BackgroundColor3 = hex(fill);
				this.bossFill.Size = UDim2.fromScale(math.max(0, num(e, E.hp) / num(e, E.maxHp)), 1);
			}
		};
		const respawn = me ? math.ceil(num(me, P.respawnIn)) : 0;
		const stage = snap.stage;
		if (stage === "tutorial") {
			this.waveText.Text = "TUTORIAL";
			if (dead) banner = `YOU FELL\nBack in ${respawn}`;
		} else if (stage === "glitch") {
			this.waveText.Text = "THE RIFT";
			banner = dead ? `YOU FELL\nBack on the bridge in ${respawn}` : "";
			[special, specialColor] = [snap.notice, "#ff6a6a"];
		} else if (stage === "heaven") {
			this.waveText.Text = "CELESTIAL SANCTUM  GOD KNIGHT";
			boss("godknight", "#3a2a0a", "#ffd040");
			banner = dead ? `YOU FELL\nBack on the stairs in ${respawn}` : "";
			[special, specialColor] = [snap.notice, "#ffe27a"];
		} else if (stage === "abyss") {
			this.waveText.Text = "SUNKEN TEMPLE  CTHULHU";
			boss("cthulhu", "#0a2a1a", "#3aff8a");
			banner = dead ? `YOU FELL\nBack on the stairs in ${respawn}` : "";
			[special, specialColor] = [snap.notice.sub(1, 13) === "BOSS DEFEATED" ? "BOSS DEFEATED!\nCthulhu sinks back into the deep" : snap.notice, "#7aff9a"];
		} else if (stage === "royale") {
			let alive = 0;
			let all = 0;
			for (const r of rows) {
				if ((r[P.owner] as string) !== "" || flag(r, FLAG.late)) continue;
				all++;
				if (!flag(r, FLAG.dead)) alive++;
			}
			const t = phase === "fight" ? snap.phaseTimer : 0;
			const storm = t < ROYALE_SAFE_TIME ? `STORM IN ${math.ceil(ROYALE_SAFE_TIME - t)}s` : t < ROYALE_SAFE_TIME + ROYALE_SHRINK_TIME ? "STORM CLOSING IN!" : "FINAL CIRCLE";
			this.waveText.Text = `${alive}/${all} ALIVE  ${phase === "fight" ? storm : "ROYALE"}`;
			const outside = me && !dead && phase === "fight" && math.sqrt((num(me, P.x) - ROYALE_MAP.center.x) ** 2 + (num(me, P.y) - ROYALE_MAP.center.y) ** 2) > snap.lavaRadius;
			if (phase === "victory")
				banner = snap.winner === "NO" ? `NO ONE SURVIVED!\nBack to select in ${timer}` : `${me && snap.winner === me[P.name] ? "#1 VICTORY ROYALE!" : `${snap.winner} WINS!`}\nBack to select in ${timer}`;
			else if (phase === "intermission") banner = `LAST ONE STANDING WINS\nFIGHT! in ${timer}`;
			else if (dead) banner = `ELIMINATED  #${alive + 1}\nWatching the others`;
			else if (outside) banner = "IN THE STORM!\nGet inside the circle";
		} else if (stage === "classic") {
			const left: Record<number, number> = { 1: 0, 2: 0 };
			for (const r of rows) if ((r[P.owner] as string) === "") left[num(r, P.team)] = (left[num(r, P.team)] ?? 0) + num(r, P.lives);
			this.waveText.Text = `RED ${left[1]}/${CLASSIC_LIVES * 3} LIVES  vs  BLUE ${left[2]}/${CLASSIC_LIVES * 3} LIVES`;
			if (phase === "victory") banner = snap.winner === "NO" ? `DRAW!\nBack to select in ${timer}` : `${snap.winner} TEAM WINS!\nBack to select in ${timer}`;
			else if (phase === "intermission") banner = `${me && num(me, P.team) === 1 ? "YOU ARE RED" : "YOU ARE BLUE"}\nFIGHT! in ${timer}`;
			else if (dead && me && !(num(me, P.lives) > 0)) banner = "OUT OF LIVES\nWatching your team";
			else if (dead && me) banner = `YOU FELL  ${num(me, P.lives)} ${num(me, P.lives) === 1 ? "LIFE" : "LIVES"} LEFT\nBack in ${respawn}`;
		} else if (ringStage(stage)) {
			const pve = stage === "pve";
			const level = pve ? `  ${BOT_LEVELS[snap.botLevel ?? 2]?.name ?? ""}` : "";
			this.waveText.Text = `${pve ? "TRAINING" : stage === "duel" ? "BOT DUEL" : "PVP ARENA"}  FIRST TO ${PVP_KILLS_TO_WIN} ${pve ? "ROUNDS" : "KILLS"}${level}`;
			const fighters = rows.filter((r) => (r[P.owner] as string) === "");
			if (phase === "victory") banner = `${snap.winner === "TEAM" ? "YOUR TEAM" : snap.winner} WINS!\nNext round in ${timer}`;
			else if (pve && phase === "intermission") {
				const bot = rows.find((r) => r[P.id] === "bot");
				let team = 0;
				for (const r of fighters) if (r[P.id] !== "bot") team = math.max(team, num(r, P.score));
				const round = team + (bot ? num(bot, P.score) : 0) + 1;
				banner = `ROUND ${round}${round > 1 ? `\nTEAM ${team} - ${bot ? num(bot, P.score) : 0} BOT` : ""}\nFIGHT! in ${timer}`;
			} else if (pve && dead) banner = "YOU FELL\nYour team fights on!";
			else if (dead) banner = `YOU FELL\nRespawning in ${respawn}`;
			else if (phase === "intermission") {
				let round = 1;
				for (const r of fighters) round += num(r, P.score);
				const score = fighters.size() === 2 ? `\n${fighters[0][P.name]} ${num(fighters[0], P.score)} - ${num(fighters[1], P.score)} ${fighters[1][P.name]}` : "";
				banner = `ROUND ${round}${round > 1 ? score : ""}\nFIGHT! in ${timer}`;
			} else if (!pve && fighters.size() < 2) banner = "Waiting for another player...";
		} else {
			this.waveText.Text = `WAVE ${snap.wave === 0 ? "-" : snap.wave >= WAVE_COUNT ? "BOSS" : `${snap.wave}/${WAVE_COUNT}`}  ENEMIES ${snap.enemies.size()}`;
			if (dead) banner = `YOU FELL\nRespawning in ${respawn}`;
		}
		if (phase === "select") banner = "";
		this.banner.Text = banner;

		// Big callouts for map-wide skills.
		let big = "";
		let color = "#ffffff";
		for (const z of snap.zones) {
			const kind = z[Z.kind] as string;
			const age = num(z, Z.maxLife) - num(z, Z.life);
			if (kind === "domain") [big, color] = ["VOID REALM", "#c9a8ff"];
			else if (kind === "city" && big === "") [big, color] = [age < 1.5 ? "CREATOR" : "", "#e8f0ff"];
			else if (kind === "rewind") [big, color] = ["TIME MACHINE", "#9fd8ff"];
			else if (kind === "asgard" && big === "") [big, color] = [age < 1.5 ? "ILLUSION: GOLDEN CITY" : "", "#ffd86a"];
		}
		const stand = flag(me, FLAG.stand);
		if (stand && !this.wasStand) this.standUntil = os.clock() + 3;
		this.wasStand = stand;
		if (big === "" && stand && os.clock() < this.standUntil) [big, color] = ["FINAL STAND!\n+50% DAMAGE  +50% HP", "#ffc040"];
		if (snap.timeStop > 0) {
			const by = rows.find((r) => r[P.id] === snap.timeStopBy);
			[big, color] = [`TIME STOP!\n${by ? by[P.name] : ""} ${string.format("%.1f", snap.timeStop)}s`, "#9fd8ff"];
		}
		if (big !== "") [special, specialColor] = [big, color];
		this.special.Text = special;
		this.special.TextColor3 = hex(specialColor);

		// The room's players, top right.
		const lines: string[] = [];
		const coats: number[] = [];
		for (const r of rows) {
			if ((r[P.owner] as string) !== "") continue;
			const marker = r[P.id] === snap.you ? ">" : " ";
			const side = stage === "classic" ? (num(r, P.team) === 1 ? "R " : "B ") : "";
			lines.push(`${marker}${side}${r[P.name]}  ${num(r, P.score)}${ringStage(stage) ? " KO" : ""}`);
			coats.push(num(r, P.color));
		}
		const shown = lines.size() > 8 ? [...lines.filter((_, i) => i < 8), `  +${lines.size() - 8} more`] : lines;
		const cap = stage === "classic" ? 6 : stage === "royale" ? 8 : 4;
		this.scores.Text = `UNTITLED VERSUS ${lines.size()}/${cap}\n${shown.join("\n")}`;
		if (this.coats.GetChildren().size() !== coats.size()) {
			this.coats.ClearAllChildren();
			coats.forEach((c, i) => box(this.coats, { Position: UDim2.fromOffset(0, 32 + i * 16), Size: UDim2.fromOffset(6, 8), BackgroundTransparency: 0, BackgroundColor3: hex(PLAYER_COATS[c % 4]) }));
		}
	}

	private drawHpBar(hp: number, maxHp: number, invincible: boolean) {
		const frac = invincible ? 1 : math.clamp(hp / math.max(1, maxHp), 0, 1);
		if (frac < this.hpTrail - 0.002) this.hpFlash = 1;
		this.hpTrail = frac > this.hpTrail ? frac : math.max(frac, this.hpTrail - 0.006 * 3); // ~20 snapshots a second vs 60 fps on the web
		this.hpFlash = math.max(0, this.hpFlash - 0.18);
		const low = frac < 0.3 && !invincible;
		const pulse = low ? 0.5 + 0.5 * math.sin(os.clock() * (1000 / 110)) : 0;
		this.hpTrailBar.Size = UDim2.fromScale(this.hpTrail, 1);
		this.hpMain.Size = UDim2.fromScale(frac, 1);
		this.hpMain.BackgroundColor3 = hex(invincible ? "#f6f6f6" : frac > 0.6 ? "#3ce060" : frac > 0.3 ? "#ffc23a" : "#ff3a3a");
		this.hpLow.Transparency = low ? 1 - pulse : 1;
		this.hpFlashFrame.BackgroundTransparency = 1 - this.hpFlash * 0.5;
		this.hpNum.Text = invincible ? "INFINITE" : `${math.ceil(hp)} / ${maxHp}`;
	}

	private drawDashBar(left: number) {
		const frac = 1 - math.clamp(left / DASH_COOLDOWN, 0, 1);
		const ready = frac >= 1;
		this.dashFill.Size = UDim2.fromScale(frac, 1);
		this.dashFill.BackgroundColor3 = hex(ready ? "#4ac8ff" : "#2a78d8");
		this.dashShine.BackgroundTransparency = ready ? 0.55 : 0.75;
	}
}

