// SPIN: a hero slot machine over the home screen (the user's reference video: a big name at the top,
// the odds on the right, the character in the middle cycling faster than the eye, SPIN that turns into
// SKIP while it rolls, SPINS LEFT under it, BACK TO MENU in the corner).
// Under the character: what the hero does (role, basic attack, both skills), updated on every swap.
// The light show when it lands grows with the hero's stars: a soft glow for 1 star, then sparks,
// light rays, a screen flash, a shake and a lasting aura up to a 5-star hero.

import { RunService, TweenService } from "@rbxts/services";
import { heroOf } from "shared/gen/game";
import { HERO_INFO } from "shared/heroinfo";
import { tierOf } from "shared/market";
import { showHeroInfo } from "./heroinfo";
import { border, box, corner, cssButton, hex, label, make, pad, portrait, shadow } from "./kit";

export interface SpinActions {
	/** Spins left; undefined = no limit. */
	spins: () => number | undefined;
	/** The heroes a spin can land on (for the reel and the odds). */
	pool: () => string[];
	/** Ask for a spin: done(hero) with the hero won, or done(undefined, why). */
	roll: (done: (hero: string | undefined, why?: string) => void) => void;
	fav: () => string;
	/** EQUIP: make the hero the favourite (pedestal, profile picture, the hero you start with). */
	equip: (id: string) => void;
	/** Why the SPIN button can't be pressed now (no spins left), or undefined. */
	blocked?: () => string | undefined;
	/** A SUPER SPIN: its own caption, and fixed odds instead of counting the pool. */
	title?: string;
	/** Heroes owned now: a spin landing on one shows DUPLICATE instead of NEW!. */
	owned?: () => string[];
	/** Shown under SPIN instead of SPINS LEFT (a SUPER SPIN's price). */
	costText?: string;
	odds?: () => { tier: number; pct: number }[];
}

/** Star rating -> rarity name and colour (the odds list and every effect use these). */
export const TIERS: Record<number, { name: string; color: string }> = {
	1: { name: "COMMON", color: "#c8ccd8" },
	2: { name: "UNCOMMON", color: "#5ae06a" },
	3: { name: "RARE", color: "#4aa8ff" },
	4: { name: "EPIC", color: "#c45aff" },
	5: { name: "LEGENDARY", color: "#ffc83a" },
	/** SECRET heroes (one red star; user 2026-12-13): only from a SUPER SPIN (shared/market.ts BLUE_HEROES). */
	6: { name: "SECRET", color: "#ff3030" },
};
/** Rarity tier: 1-5 = stars, 6 = SECRET (one red star). */
export const starsOf = (id: string) => tierOf(id);
/** The star row as rich text: the tier's colour, the rest faint; SECRET heroes get one red star. */
export const starText = (tier: number) =>
	tier >= 6
		? `<font color="${TIERS[6].color}">★</font>`
		: `<font color="${TIERS[tier].color}">${string.rep("★", tier)}</font><font transparency="0.75">${string.rep("★", 5 - tier)}</font>`;

/** How loud the light show is for each star rating. */
const FX: Record<number, { glow: number; rays: number; burst: number; flash: number; shake: number; aura: number }> = {
	1: { glow: 0.25, rays: 0, burst: 0, flash: 0, shake: 0, aura: 0 },
	2: { glow: 0.4, rays: 0, burst: 10, flash: 0, shake: 0, aura: 0 },
	3: { glow: 0.55, rays: 6, burst: 20, flash: 0.8, shake: 0, aura: 0.6 },
	4: { glow: 0.78, rays: 10, burst: 34, flash: 0.55, shake: 6, aura: 1.4 },
	5: { glow: 1, rays: 16, burst: 60, flash: 0.2, shake: 13, aura: 3 },	6: { glow: 1, rays: 22, burst: 90, flash: 0.15, shake: 16, aura: 4 },
};

const W = 1280;
const H = 720;
const CX = W / 2;
const HERO_Y = 440; // the hero's feet
const FX_Y = 318; // the middle of the light show
const Z = 20;

export class SpinScreen {
	private back: Frame;
	private stage: Frame;
	private scale: UIScale;
	private tint: Frame;
	private fxLayer: Frame;
	private heroBox: Frame;
	private heroPop: UIScale;
	private caption: TextLabel;
	private nameEl: TextLabel;
	private starsEl: TextLabel;
	private tierEl: TextLabel;
	private newEl: TextLabel;
	private ownedBefore: string[] = [];
	private desc: TextLabel;
	private spinBtn: TextButton;
	private equipBtn: TextButton;
	private spinsEl: TextLabel;
	private note: TextLabel;
	private oddsPanel?: Frame;
	private tierPanel?: GuiObject;
	private conns: RBXScriptConnection[] = [];
	private rays: { f: Frame; base: number; speed: number }[] = [];
	private aura = 0;
	private auraColor = "#ffffff";
	private auraClock = 0;
	private shakeLeft = 0;
	private shakeAmp = 0;
	private shown = "";
	private spinning = false;
	private token = 0;
	private result?: string;
	private skip = false;
	private closed = false;

	constructor(private gui: ScreenGui, private act: SpinActions, private onClose: () => void) {
		this.back = box(gui, { Size: UDim2.fromScale(1, 1), BackgroundTransparency: 0, BackgroundColor3: hex("#07070d"), ZIndex: Z, Active: true, Name: "Spin", ClipsDescendants: true });
		// A dark room lit from above: a soft lighter band behind the hero.
		const light = box(this.back, { Size: UDim2.fromScale(1, 1), BackgroundTransparency: 0, BackgroundColor3: hex("#1c1c30"), ZIndex: Z });
		make("UIGradient", { Transparency: new NumberSequence([new NumberSequenceKeypoint(0, 1), new NumberSequenceKeypoint(0.5, 0.2), new NumberSequenceKeypoint(1, 1)]) }, light);
		// The rarity colour washes over the room as the reel slows down and when it lands.
		this.tint = box(this.back, { Size: UDim2.fromScale(1, 1), BackgroundTransparency: 1, BackgroundColor3: hex("#ffffff"), ZIndex: Z });
		make("UIGradient", { Transparency: new NumberSequence([new NumberSequenceKeypoint(0, 0.55), new NumberSequenceKeypoint(0.5, 0), new NumberSequenceKeypoint(1, 0.55)]), Rotation: 90 }, this.tint);

		this.stage = box(this.back, { Size: UDim2.fromOffset(W, H), AnchorPoint: new Vector2(0.5, 0.5), Position: UDim2.fromScale(0.5, 0.5), ZIndex: Z + 1, Name: "Stage" });
		this.scale = make("UIScale", {}, this.stage);
		const fit = () => {
			const s = this.back.AbsoluteSize;
			if (s.X > 1 && s.Y > 1) this.scale.Scale = math.min(s.X / W, s.Y / H);
		};
		this.conns.push(this.back.GetPropertyChangedSignal("AbsoluteSize").Connect(fit));
		fit();

		// Header: what this is, the hero's name (in its rarity colour), stars, rarity.
		this.caption = label(this.stage, act.title ?? "YOUR HERO", 10, "#a8acc8", { Position: UDim2.fromOffset(CX - 300, 14), Size: UDim2.fromOffset(600, 16), ZIndex: Z + 4 });
		this.nameEl = label(this.stage, "", 30, "#ffffff", { Position: UDim2.fromOffset(CX - 420, 34), Size: UDim2.fromOffset(840, 50), TextWrapped: false, TextScaled: false, ZIndex: Z + 4 });
		shadow(this.nameEl, 0, 4, "#000000");
		this.starsEl = label(this.stage, "", 20, "#ffffff", { Position: UDim2.fromOffset(CX - 200, 86), Size: UDim2.fromOffset(400, 26), RichText: true, ZIndex: Z + 4 });
		this.tierEl = label(this.stage, "", 11, "#ffffff", { Position: UDim2.fromOffset(CX - 200, 116), Size: UDim2.fromOffset(400, 16), ZIndex: Z + 4 });
		this.newEl = label(this.stage, "NEW!", 14, "#1a0f14", { AnchorPoint: new Vector2(0.5, 0.5), Position: UDim2.fromOffset(CX + 150, 170), Size: UDim2.fromOffset(92, 30), BackgroundTransparency: 0, BackgroundColor3: hex("#ff5a6a"), Rotation: 12, Visible: false, ZIndex: Z + 6 });
		corner(this.newEl, 6);
		border(this.newEl, "#ffffff", 3);

		this.odds();

		// The light show sits behind the hero; the hero stands on a glowing disc.
		this.fxLayer = box(this.stage, { Size: UDim2.fromScale(1, 1), ZIndex: Z + 2, Name: "Fx" });
		const disc = box(this.stage, { AnchorPoint: new Vector2(0.5, 0.5), Position: UDim2.fromOffset(CX, HERO_Y - 4), Size: UDim2.fromOffset(250, 46), BackgroundTransparency: 0.35, BackgroundColor3: hex("#2a2a44"), ZIndex: Z + 2 });
		make("UICorner", { CornerRadius: new UDim(0.5, 0) }, disc);
		border(disc, "#6a6a9a", 3, 0.3);
		this.heroBox = box(this.stage, { AnchorPoint: new Vector2(0.5, 1), Position: UDim2.fromOffset(CX, HERO_Y + 6), Size: UDim2.fromOffset(240, 270), ZIndex: Z + 3, Name: "Hero" });
		this.heroPop = make("UIScale", {}, this.heroBox);

		// What the hero does, right under the character.
		const descBox = box(this.stage, { AnchorPoint: new Vector2(0.5, 0), Position: UDim2.fromOffset(CX, HERO_Y + 16), Size: UDim2.fromOffset(860, 0), AutomaticSize: Enum.AutomaticSize.Y, BackgroundTransparency: 0.2, BackgroundColor3: hex("#0c0c18"), ZIndex: Z + 3 });
		corner(descBox, 8);
		border(descBox, "#3a3a5a", 2);
		pad(descBox, 10, 16);
		this.desc = label(descBox, "", 10, "#d8dcf0", {
			Size: new UDim2(1, 0, 0, 0),
			AutomaticSize: Enum.AutomaticSize.Y,
			RichText: true,
			LineHeight: 1.55,
			TextXAlignment: Enum.TextXAlignment.Left,
			TextYAlignment: Enum.TextYAlignment.Top,
			ZIndex: Z + 4,
		});

		// SPIN (SKIP while it rolls), EQUIP once a new hero is shown, SPINS LEFT.
		this.spinBtn = cssButton(this.stage, "SPIN", { size: UDim2.fromOffset(280, 66), font: 24, bg: "#ffd23f", color: "#3a2208", border: "#8a5a12", borderW: 4, radius: 10, shadow: 6 });
		(this.spinBtn.Parent as Frame).Position = UDim2.fromOffset(CX - 140, 616);
		(this.spinBtn.Parent as Frame).ZIndex = Z + 5;
		for (const d of (this.spinBtn.Parent as Frame).GetDescendants()) if (d.IsA("GuiObject")) d.ZIndex = Z + 5;
		this.spinBtn.Activated.Connect(() => (this.spinning ? this.requestSkip() : this.start()));
		this.equipBtn = cssButton(this.stage, "EQUIP", { size: UDim2.fromOffset(170, 50), font: 15, bg: "#3a6ad8", border: "#1b3a9a", radius: 8 });
		(this.equipBtn.Parent as Frame).Position = UDim2.fromOffset(CX + 172, 624);
		for (const d of (this.equipBtn.Parent as Frame).GetDescendants()) if (d.IsA("GuiObject")) d.ZIndex = Z + 5;
		this.equipBtn.Activated.Connect(() => {
			if (this.spinning || this.shown === "") return;
			this.act.equip(this.shown);
			this.refreshButtons();
		});
		this.spinsEl = label(this.stage, "", 11, "#ffffff", { Position: UDim2.fromOffset(CX - 200, 692), Size: UDim2.fromOffset(400, 18), ZIndex: Z + 5 });
		shadow(this.spinsEl, 0, 2, "#000000");
		this.note = label(this.stage, "", 10, "#ffb0b0", { AnchorPoint: new Vector2(0.5, 1), Position: UDim2.fromOffset(CX, 606), Size: UDim2.fromOffset(700, 18), Visible: false, ZIndex: Z + 6 });
		shadow(this.note, 0, 2, "#000000");

		// BACK TO MENU: bottom-left corner of the screen.
		const backBtn = cssButton(this.back, "BACK TO MENU", { size: UDim2.fromOffset(200, 44), font: 11, bg: "#d83a3a", border: "#7a1414", radius: 6 });
		const holder = backBtn.Parent as Frame;
		holder.AnchorPoint = new Vector2(0, 1);
		holder.Position = new UDim2(0, 14, 1, -18);
		for (const d of holder.GetDescendants()) if (d.IsA("GuiObject")) d.ZIndex = Z + 8;
		holder.ZIndex = Z + 8;
		backBtn.Activated.Connect(() => this.close());

		this.conns.push(RunService.RenderStepped.Connect((dt) => this.step(dt)));
		this.showHero(act.fav());
		this.lightShow(act.fav(), true);
		this.refreshButtons();
	}

	close() {
		if (this.closed) return;
		this.closed = true;
		this.token++;
		for (const c of this.conns) c.Disconnect();
		this.back.Destroy();
		this.onClose();
	}

	// ------------------------------------------------------------------ the reel

	private start() {
		if (this.spinning) return;
		const why = this.act.blocked?.();
		if (why !== undefined) return this.say(why);
		const pool = this.act.pool();
		if (pool.size() === 0) return this.say("You already have every hero!");
		this.spinning = true;
		this.result = undefined;
		this.skip = false;
		const my = ++this.token;
		this.clearFx();
		this.newEl.Visible = false;
		this.ownedBefore = this.act.owned?.() ?? [];
		this.caption.Text = "SPINNING...";
		this.refreshButtons();
		this.act.roll((hero, err) => {
			if (my !== this.token) return;
			if (hero === undefined) {
				this.spinning = false;
				this.token++;
				this.caption.Text = this.act.title ?? "YOUR HERO";
				this.showHero(this.act.fav());
				this.lightShow(this.act.fav(), true);
				this.refreshButtons();
				this.say(err ?? "The spin didn't go through. Try again.");
				return;
			}
			this.result = hero;
		});
		task.spawn(() => {
			const t0 = os.clock();
			let last = "";
			const pickNext = () => {
				let id = pool[math.random(0, pool.size() - 1)];
				if (pool.size() > 1) while (id === last) id = pool[math.random(0, pool.size() - 1)];
				last = id;
				return id;
			};
			// Fast while waiting for the server (at least 0.9 s), then slower and slower onto the prize.
			while (my === this.token && (this.result === undefined || (os.clock() - t0 < 0.9 && !this.skip))) {
				if (this.skip && this.result !== undefined) break;
				this.tick(pickNext());
				task.wait(0.055);
			}
			if (my !== this.token || this.result === undefined) return;
			const prize = this.result;
			const tier = TIERS[starsOf(prize)];
			let gap = 0.07;
			let k = 0;
			while (!this.skip && gap < 0.5) {
				if (my !== this.token) return;
				this.tick(pickNext());
				// The last few swaps hint at what's coming: the room takes on the rarity colour.
				if (gap > 0.22) {
					this.tint.BackgroundColor3 = hex(tier.color);
					TweenService.Create(this.tint, new TweenInfo(0.25), { BackgroundTransparency: 1 - 0.05 * ++k }).Play();
				}
				task.wait(gap);
				gap *= 1.17;
			}
			if (my !== this.token) return;
			this.land(prize);
		});
	}

	private requestSkip() {
		this.skip = true;
	}

	/** One swap of the reel: a new hero with a little pop. */
	private tick(id: string) {
		this.showHero(id);
		this.heroPop.Scale = 1.07;
		TweenService.Create(this.heroPop, new TweenInfo(0.08), { Scale: 1 }).Play();
	}

	private land(id: string) {
		this.spinning = false;
		this.token++;
		this.caption.Text = "YOU GOT";
		this.showHero(id);
		const dup = this.ownedBefore.includes(id);
		this.newEl.Text = dup ? "DUPLICATE" : "NEW!";
		this.newEl.BackgroundColor3 = hex(dup ? "#6a6a80" : "#ff5a6a");
		this.newEl.TextColor3 = hex(dup ? "#ffffff" : "#1a0f14");
		const w = dup ? 150 : 92;
		this.newEl.Visible = true;
		this.newEl.Size = UDim2.fromOffset(0, 0);
		TweenService.Create(this.newEl, new TweenInfo(0.35, Enum.EasingStyle.Back, Enum.EasingDirection.Out), { Size: UDim2.fromOffset(w, 30) }).Play();
		this.heroPop.Scale = 0.6;
		TweenService.Create(this.heroPop, new TweenInfo(0.45, Enum.EasingStyle.Back, Enum.EasingDirection.Out), { Scale: 1 }).Play();
		this.lightShow(id, false);
		this.refreshButtons();
		this.odds();
	}

	// ------------------------------------------------------------------ what is shown

	private showHero(id: string) {
		this.shown = id;
		const hero = heroOf(id);
		const stars = starsOf(id);
		const tier = TIERS[stars];
		this.nameEl.Text = hero.name.upper();
		this.nameEl.TextColor3 = hex(tier.color);
		this.starsEl.Text = starText(stars);
		this.tierEl.Text = stars >= 6 ? `${tier.name} - RED STAR` : `${tier.name} - ${stars} STAR${stars > 1 ? "S" : ""}`;
		this.tierEl.TextColor3 = hex(tier.color);
		this.heroBox.ClearAllChildren();
		this.heroPop = make("UIScale", {}, this.heroBox);
		portrait(this.heroBox, id, false, true);
		const info = HERO_INFO[id];
		if (!info) {
			this.desc.Text = esc(hero.name);
			return;
		}
		const lines = [`<font color="#ffd23f">${esc(info.role.upper())}</font>   <font color="#a8acc8">${esc(info.hp)}</font>`, `<font color="#8ad8ff">ATTACK:</font> ${esc(info.basicText)}`];
		for (const s of info.skills) lines.push(`<font color="#ffd23f">${s.key} ${esc(s.name)}:</font> ${esc(s.text)}`);
		this.desc.Text = lines.join("\n");
	}

	private refreshButtons() {
		const spins = this.act.spins();
		this.spinsEl.Text = this.act.costText ?? (spins === undefined ? "FREE SPINS" : `SPINS LEFT: ${spins}`);
		this.spinBtn.Text = this.spinning ? "SKIP" : "SPIN";
		this.spinBtn.BackgroundColor3 = hex(this.spinning ? "#3ad86a" : "#ffd23f");
		(this.spinBtn.FindFirstChildWhichIsA("UIStroke") as UIStroke).Color = hex(this.spinning ? "#1d7a38" : "#8a5a12");
		const holder = this.equipBtn.Parent as Frame;
		const equipped = this.shown === this.act.fav();
		holder.Visible = !this.spinning && this.shown !== "";
		this.equipBtn.Text = equipped ? "EQUIPPED" : "EQUIP";
		this.equipBtn.BackgroundColor3 = hex(equipped ? "#2a3458" : "#3a6ad8");
		this.equipBtn.TextTransparency = equipped ? 0.35 : 0;
	}

	private say(text: string) {
		this.note.Text = text;
		this.note.Visible = true;
		task.delay(3, () => {
			if (this.note.Text === text) this.note.Visible = false;
		});
	}

	/** The odds of each rarity, top right (from the heroes a spin can land on). */
	private odds() {
		// Rows of [tier, percent]: fixed for a SUPER SPIN, else counted from the pool.
		let rows: { tier: number; pct: number }[] = [];
		if (this.act.odds) rows = this.act.odds();
		else {
			const pool = this.act.pool();
			const count: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
			for (const id of pool) count[starsOf(id)]++;
			// (Rarities no hero has are left out.)
			for (let s = 6; s >= 1; s--) if (count[s] > 0) rows.push({ tier: s, pct: (count[s] / pool.size()) * 100 });
		}
		this.oddsPanel?.Destroy();
		const panel = box(this.stage, { Position: UDim2.fromOffset(W - 300, 16), Size: UDim2.fromOffset(284, 6 * 34), ZIndex: Z + 4 });
		this.oddsPanel = panel;
		rows.forEach((r, n) => {
			const t = TIERS[r.tier];
			const row = box(panel, { Position: UDim2.fromOffset(0, n * 34), Size: UDim2.fromOffset(284, 30), BackgroundTransparency: 0, BackgroundColor3: hex(t.color), ZIndex: Z + 4 });
			corner(row, 4);
			border(row, "#000000", 2, 0.4);
			make("UIGradient", { Transparency: new NumberSequence(0, 0.45) }, row);
			const pct = r.pct;
			const txt = pct === 0 ? "0%" : pct < 1 ? string.format("%.1f%%", pct) : string.format("%d%%", math.floor(pct + 0.5));
			const l = label(row, `${r.tier >= 6 ? "★" : string.rep("★", r.tier)} ${t.name} (${txt})`, 10, "#ffffff", { Position: UDim2.fromOffset(10, 0), Size: new UDim2(1, -40, 1, 0), TextXAlignment: Enum.TextXAlignment.Left, ZIndex: Z + 5 });
			l.TextStrokeTransparency = 0.3;
			// Tap a row: which heroes are in that rarity.
			label(row, "?", 10, "#ffffff", { AnchorPoint: new Vector2(1, 0.5), Position: new UDim2(1, -6, 0.5, 0), Size: UDim2.fromOffset(20, 20), BackgroundTransparency: 0.6, BackgroundColor3: hex("#000000"), ZIndex: Z + 5 }).TextStrokeTransparency = 0.5;
			const hit = make("TextButton", { Text: "", BackgroundTransparency: 1, Size: UDim2.fromScale(1, 1), ZIndex: Z + 6 }, row);
			hit.Activated.Connect(() => this.showTier(r.tier));
		});
	}

	/** The heroes of one rarity (from what this machine can give), as a panel over the screen. */
	private showTier(tier: number) {
		if (this.spinning) return;
		this.tierPanel?.Destroy();
		const t = TIERS[tier];
		const ids = this.act.pool().filter((id) => starsOf(id) === tier).sort((a, b) => heroOf(a).name < heroOf(b).name);
		const dim = make("TextButton", { Text: "", AutoButtonColor: false, BackgroundTransparency: 0.35, BackgroundColor3: hex("#000000"), Size: UDim2.fromScale(1, 1), ZIndex: Z + 30 }, this.stage);
		this.tierPanel = dim;
		dim.Activated.Connect(() => dim.Destroy());
		const cols = 6;
		const rows = math.max(1, math.ceil(ids.size() / cols));
		const h = math.min(560, 96 + rows * 142);
		const panel = box(dim, { AnchorPoint: new Vector2(0.5, 0.5), Position: UDim2.fromScale(0.5, 0.5), Size: UDim2.fromOffset(880, h), BackgroundTransparency: 0, BackgroundColor3: hex("#0c0c18"), Active: true, ZIndex: Z + 31 });
		corner(panel, 12);
		border(panel, t.color, 4);
		const head = label(panel, `<font face="BuilderSans" size="${math.floor(26 * 1.8)}">${tier >= 6 ? "★" : string.rep("★", tier)}</font>  ${t.name} HEROES (${ids.size()})`, 16, t.color, { Position: UDim2.fromOffset(0, 12), Size: new UDim2(1, 0, 0, 40), RichText: true, ZIndex: Z + 32 });
		head.TextStrokeTransparency = 0.4;
		const close = label(panel, "X", 14, "#ffffff", { AnchorPoint: new Vector2(1, 0), Position: new UDim2(1, -12, 0, 12), Size: UDim2.fromOffset(40, 40), BackgroundTransparency: 0, BackgroundColor3: hex("#d83a3a"), ZIndex: Z + 33 });
		corner(close, 8);
		const closeHit = make("TextButton", { Text: "", BackgroundTransparency: 1, Size: UDim2.fromScale(1, 1), ZIndex: Z + 34 }, close);
		closeHit.Activated.Connect(() => dim.Destroy());
		const grid = make("ScrollingFrame", { BackgroundTransparency: 1, Position: UDim2.fromOffset(16, 64), Size: new UDim2(1, -32, 1, -76), CanvasSize: UDim2.fromScale(0, 0), AutomaticCanvasSize: Enum.AutomaticSize.Y, ScrollBarThickness: 6, ZIndex: Z + 32 }, panel);
		make("UIGridLayout", { CellSize: UDim2.fromOffset(128, 130), CellPadding: UDim2.fromOffset(10, 12), HorizontalAlignment: Enum.HorizontalAlignment.Center, SortOrder: Enum.SortOrder.LayoutOrder }, grid);
		ids.forEach((id, i) => {
			const card = box(grid, { LayoutOrder: i, BackgroundTransparency: 0, BackgroundColor3: hex("#1a1a2c"), ZIndex: Z + 33 });
			corner(card, 8);
			border(card, t.color, 2, 0.3);
			const pic = box(card, { Position: UDim2.fromOffset(8, 6), Size: new UDim2(1, -16, 0, 90), ZIndex: Z + 34 });
			portrait(pic, id, false, true);
			const n = label(card, heroOf(id).name.upper(), 7, "#ffffff", { Position: UDim2.fromOffset(4, 98), Size: new UDim2(1, -8, 0, 28), TextWrapped: true, ZIndex: Z + 34 });
			n.TextStrokeTransparency = 0.4;
			const hit = make("TextButton", { Text: "", BackgroundTransparency: 1, Size: UDim2.fromScale(1, 1), ZIndex: Z + 35 }, card);
			hit.Activated.Connect(() => showHeroInfo(this.gui, id));
		});
	}

	// ------------------------------------------------------------------ the light show

	private clearFx() {
		this.fxLayer.ClearAllChildren();
		this.rays = [];
		this.aura = 0;
		this.shakeLeft = 0;
		TweenService.Create(this.tint, new TweenInfo(0.2), { BackgroundTransparency: 1 }).Play();
	}

	/** quiet = the hero you already have, shown when the screen opens: glow, rays and aura, no bang. */
	private lightShow(id: string, quiet: boolean) {
		this.clearFx();
		const stars = starsOf(id);
		const fx = FX[stars];
		const color = TIERS[stars].color;
		const c = hex(color);
		const k = quiet ? 0.6 : 1;
		this.tint.BackgroundColor3 = c;
		TweenService.Create(this.tint, new TweenInfo(0.4), { BackgroundTransparency: 1 - 0.07 * fx.glow * k * 2 }).Play();
		// Glow: rings of light, brighter and wider with more stars.
		for (let i = 0; i < 6; i++) {
			const size = (140 + i * 70) * (0.75 + fx.glow * 0.5);
			const ring = box(this.fxLayer, { AnchorPoint: new Vector2(0.5, 0.5), Position: UDim2.fromOffset(CX, FX_Y), Size: UDim2.fromOffset(size, size), BackgroundTransparency: 1, BackgroundColor3: c, ZIndex: Z + 2 });
			make("UICorner", { CornerRadius: new UDim(0.5, 0) }, ring);
			const target = 1 - fx.glow * k * (0.34 - i * 0.05);
			TweenService.Create(ring, new TweenInfo(quiet ? 0.4 : 0.25), { BackgroundTransparency: math.clamp(target, 0.55, 1) }).Play();
		}
		// Light rays turning slowly behind the hero.
		for (let i = 0; i < fx.rays; i++) {
			const len = 900 + (i % 2) * 300;
			const ray = box(this.fxLayer, { AnchorPoint: new Vector2(0.5, 0.5), Position: UDim2.fromOffset(CX, FX_Y), Size: UDim2.fromOffset(len, 10 + (i % 3) * 8 + stars * 3), BackgroundTransparency: 1, BackgroundColor3: c, ZIndex: Z + 2 });
			make("UIGradient", {
				Transparency: new NumberSequence([
					new NumberSequenceKeypoint(0, 1),
					new NumberSequenceKeypoint(0.4, 0.35),
					new NumberSequenceKeypoint(0.5, 0.1),
					new NumberSequenceKeypoint(0.6, 0.35),
					new NumberSequenceKeypoint(1, 1),
				]),
			}, ray);
			TweenService.Create(ray, new TweenInfo(quiet ? 0.5 : 0.3), { BackgroundTransparency: quiet ? 0.7 : 0.45 }).Play();
			this.rays.push({ f: ray, base: (i * 180) / fx.rays, speed: (i % 2 === 0 ? 1 : -0.6) * (8 + stars * 4) });
		}
		this.aura = fx.aura * k;
		this.auraColor = color;
		if (quiet) return;
		// The bang: sparks flying out, a flash, a shake; two waves for a legend.
		this.burst(fx.burst, color, 0.7 + stars * 0.15);
		if (stars >= 5) task.delay(0.35, () => !this.closed && this.burst(math.floor(fx.burst * 0.6), "#ffffff", 1.2));
		if (fx.flash > 0) {
			const flash = box(this.back, { Size: UDim2.fromScale(1, 1), BackgroundTransparency: fx.flash, BackgroundColor3: stars >= 5 ? hex("#fff4c8") : c, ZIndex: Z + 7 });
			const tw = TweenService.Create(flash, new TweenInfo(0.25 + stars * 0.12), { BackgroundTransparency: 1 });
			tw.Completed.Connect(() => flash.Destroy());
			tw.Play();
		}
		if (fx.shake > 0) {
			this.shakeAmp = fx.shake;
			this.shakeLeft = 0.2 + stars * 0.08;
		}
		if (stars >= 4) {
			// The name pumps up once.
			this.nameEl.TextSize = 40 * (1 / 0.55);
			TweenService.Create(this.nameEl, new TweenInfo(0.4, Enum.EasingStyle.Back, Enum.EasingDirection.Out), { TextSize: 30 * (1 / 0.55) }).Play();
		}
	}

	private burst(n: number, color: string, power: number) {
		for (let i = 0; i < n; i++) {
			const a = math.random() * math.pi * 2;
			const d = (130 + math.random() * 330) * power;
			const size = 18 + math.random() * 30;
			const t = 0.8 + math.random() * 0.9;
			fly(spark(this.fxLayer, i % 3 === 0 ? "#ffffff" : color, size, CX, FX_Y, Z + 2), t, Enum.EasingStyle.Quad, CX + math.cos(a) * d, FX_Y + math.sin(a) * d * 0.8, math.random(-180, 180));
		}
	}

	private step(dt: number) {
		const now = os.clock();
		for (const r of this.rays) r.f.Rotation = r.base + now * r.speed;
		// Aura: sparks rising around the hero, more of them for more stars.
		if (this.aura > 0) {
			this.auraClock += dt * this.aura * 6;
			while (this.auraClock >= 1) {
				this.auraClock -= 1;
				const x = CX + (math.random() - 0.5) * 260;
				const y = HERO_Y - math.random() * 60;
				const p = spark(this.fxLayer, math.random() < 0.3 ? "#ffffff" : this.auraColor, 12 + math.random() * 20, x, y, Z + 4);
				fly(p, 0.9 + math.random() * 0.9, Enum.EasingStyle.Sine, x + (math.random() - 0.5) * 50, y - 150 - math.random() * 150, math.random(-90, 90));
			}
		}
		if (this.shakeLeft > 0) {
			this.shakeLeft -= dt;
			const a = this.shakeLeft > 0 ? this.shakeAmp : 0;
			this.stage.Position = new UDim2(0.5, (math.random() - 0.5) * a, 0.5, (math.random() - 0.5) * a);
		}
	}
}

/** A twinkle: a four-pointed star drawn from two thin diamonds and a bright core (no font has one). */
function spark(parent: Frame, color: string, size: number, x: number, y: number, z: number): Frame {
	const f = box(parent, { AnchorPoint: new Vector2(0.5, 0.5), Position: UDim2.fromOffset(x, y), Size: UDim2.fromOffset(size, size), ZIndex: z });
	const c = hex(color);
	for (const [w, h] of [[1, 0.22], [0.22, 1]]) {
		const arm = box(f, { AnchorPoint: new Vector2(0.5, 0.5), Position: UDim2.fromScale(0.5, 0.5), Size: UDim2.fromScale(w, h), BackgroundTransparency: 0, BackgroundColor3: c, ZIndex: z });
		make("UICorner", { CornerRadius: new UDim(0.5, 0) }, arm);
	}
	const core = box(f, { AnchorPoint: new Vector2(0.5, 0.5), Position: UDim2.fromScale(0.5, 0.5), Size: UDim2.fromScale(0.34, 0.34), BackgroundTransparency: 0, BackgroundColor3: hex("#ffffff"), Rotation: 45, ZIndex: z });
	return f;
}

/** Send a twinkle off: move, turn and fade out, then remove it. */
function fly(f: Frame, t: number, style: Enum.EasingStyle, x: number, y: number, turn: number) {
	const info = new TweenInfo(t, style, Enum.EasingDirection.Out);
	TweenService.Create(f, info, { Position: UDim2.fromOffset(x, y), Rotation: turn, Size: f.Size.add(UDim2.fromOffset(-f.Size.X.Offset * 0.5, -f.Size.Y.Offset * 0.5)) }).Play();
	for (const k of f.GetChildren()) if (k.IsA("Frame")) TweenService.Create(k, new TweenInfo(t, Enum.EasingStyle.Quad, Enum.EasingDirection.In), { BackgroundTransparency: 1 }).Play();
	task.delay(t + 0.05, () => f.Destroy());
}

/** RichText needs <, > and & written out. */
function esc(s: string): string {
	return s.gsub("&", "&amp;")[0].gsub("<", "&lt;")[0].gsub(">", "&gt;")[0];
}
