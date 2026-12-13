// The web game's home screen (client/src/home.ts), rebuilt in Roblox GUI with the same numbers:
// the sky-island picture (1850 x 850, scaled to cover the screen while its three buttons stay in view),
// the favourite hero on the pedestal, the profile box in the top-left corner, SETTING top-right,
// and the screens behind the buttons: CHOOSE A MODE, DUNGEON, CHARACTERS (+ hero details), TITLES, SETTING.

import { TweenService } from "@rbxts/services";
import { HERO_CLASSES, HERO_IDS, heroClass, heroOf } from "shared/gen/game";
import { CLOSED_STAGES, QueueId } from "shared/net";
import { ASSETS } from "./assets";
import { border, box, button, corner, cssButton, frame9, hex, label, list, make, pad, PIXEL, portrait, PX, scroller, shadow } from "./kit";
import { showHeroInfo } from "./heroinfo";
import { MarketActions, MarketScreen } from "./market";
import { SpinActions, SpinScreen } from "./spin";

export type PlayStage = "pvp" | "pve" | "classic" | "royale" | "abyss" | "heaven" | "glitch" | "dungeon" | "world";

export interface HomeActions {
	name: () => string;
	fav: () => string;
	setFav: (id: string) => void;
	/** Start a mode: solo = a room of your own, code = a room number to meet friends in ("" = any open room). */
	play: (stage: PlayStage, solo: boolean, code: string) => void;
	/** FIND MATCH: join a matchmaking queue shared by every server. */
	findMatch: (queue: QueueId) => void;
	attackMode: () => "default" | "advance";
	setAttackMode: (m: "default" | "advance") => void;
	/** Heroes not unlocked yet (grey on CHARACTERS and the select screen). */
	locked: (id: string) => boolean;
	/** The SPIN machine (spins come from wins). */
	spin: SpinActions;
	/** The MARKET: buy a chosen hero with spins (superSpin is filled in here). */
	market: Omit<MarketActions, "superSpin">;
	/** The SUPER SPIN machine, opened from the MARKET. */
	superSpin: SpinActions;
}

const W = 1850;
const H = 850;
const BTN = { l: 390, r: 1464, t: 596, b: 718 };

export class Home {
	readonly gui: ScreenGui;
	private root: Frame;
	private stage: Frame;
	private stageScale: UIScale;
	private corner: Frame;
	private cornerScale: UIScale;
	private pic: Frame;
	private nameEl: TextLabel;
	private heroEl: Frame;
	private heroName: TextLabel;
	private note: TextLabel;
	private soon?: TextLabel;
	private shownFav = "";
	private spinBadge: TextLabel;
	private spinScreen?: SpinScreen;
	private marketScreen?: MarketScreen;
	private overlays = new Set<GuiObject>();

	constructor(parent: Instance, private act: HomeActions) {
		this.gui = make("ScreenGui", { Name: "RiftbornHome", ResetOnSpawn: false, IgnoreGuiInset: true, ZIndexBehavior: Enum.ZIndexBehavior.Sibling, DisplayOrder: 10 }, parent);
		this.root = box(this.gui, { Size: UDim2.fromScale(1, 1), BackgroundTransparency: 0, BackgroundColor3: hex("#120c10"), ClipsDescendants: true });
		// #menu::before: the same picture, blurred, behind everything (only seen on very narrow screens).
		if (ASSETS.homeSky !== "") {
			make("ImageLabel", { Image: ASSETS.homeSky, BackgroundTransparency: 1, ScaleType: Enum.ScaleType.Crop, Size: UDim2.fromScale(1, 1), ImageTransparency: 0.35 }, this.root);
		}

		// The picture's stage, 1850 x 850 page pixels, scaled and moved by fit().
		this.stage = box(this.root, { Size: UDim2.fromOffset(W, H), Name: "Stage" });
		this.stageScale = make("UIScale", {}, this.stage);
		if (ASSETS.homeSky !== "") make("ImageLabel", { Image: ASSETS.homeSky, BackgroundTransparency: 1, Size: UDim2.fromScale(1, 1), Name: "Bg" }, this.stage);
		else box(this.stage, { Size: UDim2.fromScale(1, 1), BackgroundTransparency: 0, BackgroundColor3: hex("#6ab8f0") });

		// #hm-ped: the pedestal (an ellipse), #hm-hero on it, bobbing.
		this.pedestal(this.stage);
		this.heroEl = box(this.stage, { Position: UDim2.fromOffset(834, 352), Size: UDim2.fromOffset(160, 180), Name: "Hero" });
		TweenService.Create(this.heroEl, new TweenInfo(1.2, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut, -1, true), { Position: UDim2.fromOffset(834, 346) }).Play();
		// #hm-title (the title worn; none on Roblox yet), #hm-heroname, #hm-mastery.
		const title = label(this.stage, "", 26, "#ffe27a", { Position: UDim2.fromOffset(662, 272), Size: UDim2.fromOffset(500, 30) });
		shadow(title, 0, 2, "#6a3a0a");
		this.heroName = label(this.stage, "", 20, "#ffffff", { Position: UDim2.fromOffset(712, 572), Size: UDim2.fromOffset(400, 24), TextStrokeTransparency: 0.6 });
		shadow(this.heroName, 0, 2, "#000000");
		this.mastery(this.stage);

		// The three buttons are painted on the picture: clear hit boxes over them, with a glow on hover.
		this.hit(this.stage, 455, 635, 240, 125, () => this.comingSoon());
		this.hit(this.stage, 710, 600, 425, 155, () => this.showModes());
		this.hit(this.stage, 1155, 635, 250, 125, () => this.showCharacters());

		// #hm-note: a short message over the hall.
		this.note = label(this.stage, "", 20, "#b8ffd8", {
			AnchorPoint: new Vector2(0.5, 0),
			Position: UDim2.fromOffset(W / 2, 470),
			Size: UDim2.fromOffset(760, 100),
			BackgroundTransparency: 0.1,
			BackgroundColor3: hex("#04100c"),
			LineHeight: 1.6,
			Visible: false,
			ZIndex: 5,
		});
		pad(this.note, 18, 26);
		border(this.note, "#3ad88a", 3);
		corner(this.note, 8);

		// #hm-corner: the profile box, stuck to the screen's top-left corner (scaled with the picture).
		this.corner = box(this.root, { Size: UDim2.fromOffset(470, 340), Name: "Corner", ZIndex: 3 });
		this.cornerScale = make("UIScale", {}, this.corner);
		const plate = box(this.corner, { Position: UDim2.fromOffset(146, 26), Size: UDim2.fromOffset(312, 84) });
		frame9(plate, false, 18);
		label(plate, "✦", 26, "#e8c088", { Font: Enum.Font.BuilderSans, AnchorPoint: new Vector2(1, 0), Position: new UDim2(1, -22, 0, 22), Size: UDim2.fromOffset(26, 26), ZIndex: 2 });
		const picHolder = box(this.corner, { Position: UDim2.fromOffset(34, 16), Size: UDim2.fromOffset(120, 104) });
		frame9(picHolder, false, 14);
		this.pic = box(picHolder, { Position: UDim2.fromOffset(14, 14), Size: new UDim2(1, -28, 1, -28), BackgroundTransparency: 0, BackgroundColor3: hex("#e08a3a"), ClipsDescendants: true, ZIndex: 2 });
		make("UIGradient", { Color: new ColorSequence(hex("#e08a3a"), hex("#8a3a16")), Rotation: 90 }, this.pic);
		this.nameEl = label(this.corner, "", 22, "#f0d9a8", { Position: UDim2.fromOffset(180, 54), Size: UDim2.fromOffset(230, 26), TextXAlignment: Enum.TextXAlignment.Left, TextTruncate: Enum.TextTruncate.AtEnd, TextWrapped: false, ZIndex: 2 });
		shadow(this.nameEl, 0, 2, "#000000");
		// TITLE (#hm-titles, under the profile; SPIN is online-only on the web).
		const titles = box(this.corner, { Position: UDim2.fromOffset(38, 138), Size: UDim2.fromOffset(146, 54) });
		frame9(titles, false, 18);
		// (Press Start 2P on Roblox has no ✦: the stars come from another font.)
		const star = '<font face="BuilderSans">✦</font>';
		const tb = button(titles, `${star} TITLE ${star}`, 15, "#f0d9a8", { BackgroundTransparency: 1, Size: UDim2.fromScale(1, 1), ZIndex: 2, RichText: true });
		tb.Activated.Connect(() => this.showTitles());
		// SPIN, under TITLE: the hero slot machine; the red badge counts the spins left.
		const spinBox = box(this.corner, { Position: UDim2.fromOffset(38, 204), Size: UDim2.fromOffset(146, 54) });
		frame9(spinBox, false, 18);
		const sp = button(spinBox, `${star} SPIN ${star}`, 15, "#ffe27a", { BackgroundTransparency: 1, Size: UDim2.fromScale(1, 1), ZIndex: 2, RichText: true });
		sp.Activated.Connect(() => this.showSpin());
		corner(spinBox, 10);
		// A soft golden pulse so the button is noticed.
		const pulse = border(spinBox, "#ffd23f", 3, 1);
		TweenService.Create(pulse, new TweenInfo(1.1, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut, -1, true), { Transparency: 0.35 }).Play();
		this.spinBadge = label(spinBox, "0", 10, "#ffffff", {
			AnchorPoint: new Vector2(0.5, 0.5),
			Position: new UDim2(1, -6, 0, 6),
			Size: UDim2.fromOffset(28, 28),
			BackgroundTransparency: 0,
			BackgroundColor3: hex("#e8343a"),
			Visible: false,
			ZIndex: 4,
		});
		make("UICorner", { CornerRadius: new UDim(0.5, 0) }, this.spinBadge);
		border(this.spinBadge, "#ffffff", 2);
		// MARKET, under SPIN: buy the hero you want with spins.
		const marketBox = box(this.corner, { Position: UDim2.fromOffset(38, 270), Size: UDim2.fromOffset(146, 54) });
		frame9(marketBox, false, 18);
		const mk = button(marketBox, `${star} MARKET ${star}`, 15, "#8ae8ff", { BackgroundTransparency: 1, Size: UDim2.fromScale(1, 1), ZIndex: 2, RichText: true });
		mk.Activated.Connect(() => this.showMarket());

		// SETTING (#hm-setting): top-right corner of the screen, outside the scaled picture.
		const set = box(this.root, { AnchorPoint: new Vector2(1, 0), Position: new UDim2(1, -10, 0, 10), Size: UDim2.fromOffset(150, 44), ZIndex: 4 });
		frame9(set, false, 10);
		const sb = button(set, "", 12, "#f0d9a8", { BackgroundTransparency: 1, Size: UDim2.fromScale(1, 1), ZIndex: 5 });
		gear(box(sb, { Position: UDim2.fromOffset(18, 13), Size: UDim2.fromOffset(18, 18), ZIndex: 5 }));
		const st = label(sb, "SETTING", 12, "#f0d9a8", { Position: UDim2.fromOffset(46, 0), Size: new UDim2(1, -52, 1, 0), TextXAlignment: Enum.TextXAlignment.Left, ZIndex: 5 });
		shadow(st, 0, 2, "#000000");
		sb.Activated.Connect(() => this.showSettings());

		this.root.GetPropertyChangedSignal("AbsoluteSize").Connect(() => this.fit());
		this.fit();
		this.refresh();
	}

	show(on: boolean) {
		this.gui.Enabled = on;
		if (on) this.refresh();
		else {
			for (const o of this.overlays) o.Destroy();
			this.spinScreen?.close();
			this.marketScreen?.close();
		}
	}

	/** MARKET: the hero shop, over everything on the home screen. */
	showMarket() {
		this.marketScreen?.close();
		this.marketScreen = new MarketScreen(this.gui, {
			...this.act.market,
			superSpin: () => this.showSpin(true),
			equip: (id) => {
				this.act.market.equip(id);
				this.refresh();
			},
		}, () => {
			this.marketScreen = undefined;
			this.refresh();
		});
	}

	/** SPIN: the hero slot machine, over everything on the home screen. */
	showSpin(isSuper = false) {
		this.spinScreen?.close();
		const acts = isSuper ? this.act.superSpin : this.act.spin;
		this.spinScreen = new SpinScreen(this.gui, {
			...acts,
			equip: (id) => {
				acts.equip(id);
				this.refresh();
			},
		}, () => {
			this.spinScreen = undefined;
			this.refresh();
		});
	}

	/** Cover the screen with the picture, centred, as long as the three buttons still fit (home.ts fit()). */
	private fit() {
		const w = this.root.AbsoluteSize.X;
		const h = this.root.AbsoluteSize.Y;
		if (w < 1 || h < 1) return;
		const s = math.min(math.max(w / W, h / H), w / (BTN.r - BTN.l + 40));
		const vw = w / s;
		const vh = h / s;
		const clamp = (v: number, lo: number, hi: number) => math.min(math.max(v, lo), hi);
		let left = (W - vw) / 2;
		if (vw < W) left = clamp(clamp(left, BTN.r + 20 - vw, BTN.l - 20), 0, W - vw);
		let up = (H - vh) / 2;
		if (vh < H) up = clamp(clamp(up, BTN.b + 10 - vh, BTN.t - 10), 0, H - vh);
		this.stageScale.Scale = s;
		this.stage.Position = UDim2.fromOffset(-left * s, -up * s);
		this.cornerScale.Scale = s;
		// (The web moves #hm-corner inside the scaled stage by (max(0, left-24), max(0, up-2)): on screen that lands here.)
		this.corner.Position = UDim2.fromOffset((math.max(0, left - 24) - left) * s, (math.max(0, up - 2) - up) * s);
	}

	/** Name and favourite hero: redrawn whenever they may have changed. */
	refresh() {
		this.nameEl.Text = this.act.name();
		const spins = this.act.spin.spins() ?? 0;
		this.spinBadge.Text = spins > 99 ? "99+" : `${spins}`;
		this.spinBadge.Visible = spins > 0;
		this.marketScreen?.refresh();
		const fav = this.act.fav();
		if (fav !== this.shownFav) {
			this.shownFav = fav;
			this.pic.ClearAllChildren();
			make("UIGradient", { Color: new ColorSequence(hex("#e08a3a"), hex("#8a3a16")), Rotation: 90 }, this.pic);
			// #hm-pic canvas { height: 118%; margin-bottom: -4px }
			const inner = box(this.pic, { Size: new UDim2(1, 0, 1.18, 0), AnchorPoint: new Vector2(0.5, 1), Position: new UDim2(0.5, 0, 1, 4), ZIndex: 2 });
			portrait(inner, fav, false, true);
			this.heroEl.ClearAllChildren();
			portrait(this.heroEl, fav, false, true);
			this.heroName.Text = heroOf(fav).name;
		}
	}

	/** A big "COMING SOON..." over everything (menus included) for a moment: modes that are not open yet. */
	comingSoon() {
		this.soon?.Destroy();
		const t = label(this.gui, "COMING SOON...", 30, "#ffd23f", {
			AnchorPoint: new Vector2(0.5, 0.5),
			Position: UDim2.fromScale(0.5, 0.5),
			Size: UDim2.fromOffset(560, 120),
			BackgroundTransparency: 0.08,
			BackgroundColor3: hex("#0a1028"),
			ZIndex: 50,
			Name: "ComingSoon",
		});
		t.TextStrokeColor3 = hex("#8a5a12");
		t.TextStrokeTransparency = 0;
		border(t, "#ffd23f", 4);
		corner(t, 10);
		this.soon = t;
		task.delay(2, () => {
			if (this.soon === t) {
				t.Destroy();
				this.soon = undefined;
			}
		});
	}

	showNote(text: string) {
		this.note.Text = text;
		this.note.Visible = true;
		const shown = text;
		task.delay(3.5, () => {
			if (this.note.Text === shown) this.note.Visible = false;
		});
	}

	private hit(parent: Frame, x: number, y: number, w: number, h: number, click: () => void) {
		const b = button(parent, "", 1, "#ffffff", { BackgroundTransparency: 1, Position: UDim2.fromOffset(x, y), Size: UDim2.fromOffset(w, h), ZIndex: 3 });
		corner(b, 14);
		const glow = border(b, "#ffe678", 4, 1);
		b.MouseEnter.Connect(() => (glow.Transparency = 0.3));
		b.MouseLeave.Connect(() => (glow.Transparency = 1));
		b.Activated.Connect(click);
	}

	/** #hm-ped: a stone ellipse (radial gradient), a gold rim, a shadow under it and a gold ring inside. */
	private pedestal(parent: Frame) {
		const x = 832, y = 520, w = 164, h = 46;
		const stone = (fx: number, fy: number) => {
			// radial-gradient(ellipse at 50% 40%, #e8e2d0 0 40%, #b8b0a0 55%, #7a7468 70%, #5a5448 100%)
			const d = math.sqrt(((fx - 0.5) / 0.5) ** 2 + ((fy - 0.4) / 0.6) ** 2);
			const stops: [number, Color3][] = [[0.4, hex("#e8e2d0")], [0.55, hex("#b8b0a0")], [0.7, hex("#7a7468")], [1, hex("#5a5448")]];
			if (d <= stops[0][0]) return stops[0][1];
			for (let i = 1; i < stops.size(); i++)
				if (d <= stops[i][0]) return stops[i - 1][1].Lerp(stops[i][1], (d - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]));
			return stops[stops.size() - 1][1];
		};
		// glow, gold rim (box-shadow 0 0 0 4px), dark shadow 6px below
		ellipse(parent, x - 14, y - 10, w + 28, h + 20, () => hex("#ffdc78"), 0.6);
		ellipse(parent, x, y + 6, w, h, () => hex("#4a443a"));
		ellipse(parent, x - 4, y - 4, w + 8, h + 8, () => hex("#c9932e"));
		ellipse(parent, x, y, w, h, (fx, fy) => stone(fx, fy));
		// ::after { inset: 8px 22px; border: 3px solid rgba(255, 210, 90, 0.8) }
		ellipse(parent, x + 22, y + 8, w - 44, h - 16, () => hex("#ffd25a"), 0.2);
		ellipse(parent, x + 25, y + 11, w - 50, h - 22, (fx, fy) => stone(0.5 + (fx - 0.5) * ((w - 50) / w), 0.4 + (fy - 0.5) * ((h - 22) / h)));
	}

	/** #hm-mastery: "MASTERY Lv.0" and an empty bar (no mastery points on Roblox yet). */
	private mastery(parent: Frame) {
		const m = box(parent, { Position: UDim2.fromOffset(812, 310), Size: UDim2.fromOffset(204, 62) });
		// 19 px text in 204 px wraps to two lines ("MASTERY" / "Lv.0"), then a 4 px gap and the bar.
		const t = label(m, "MASTERY Lv.0", 19, "#6a7090", { Size: new UDim2(1, 0, 0, 44) });
		shadow(t, 0, 2, "#000000");
		const bar = box(m, { Position: UDim2.fromOffset(22, 48), Size: UDim2.fromOffset(160, 10), BackgroundTransparency: 0.33, BackgroundColor3: hex("#000000") });
		border(bar, "#000000", 2);
		corner(bar, 3);
	}

	// ------------------------------------------------------------------ screens

	/** .hm-screen: a full-screen page over the home picture, with BACK and a title. */
	private screen(title: string): { el: ScrollingFrame; top: Frame; close: () => void } {
		const back = box(this.gui, { Size: UDim2.fromScale(1, 1), BackgroundTransparency: 0, BackgroundColor3: hex("#0a1028"), ZIndex: 15, Active: true });
		if (ASSETS.homeSky !== "") make("ImageLabel", { Image: ASSETS.homeSky, BackgroundTransparency: 1, ScaleType: Enum.ScaleType.Crop, Size: UDim2.fromScale(1, 1), ZIndex: 15 }, back);
		// linear-gradient(rgba(10, 16, 40, 0.86), rgba(10, 16, 40, 0.94))
		const shade = box(back, { Size: UDim2.fromScale(1, 1), BackgroundTransparency: 0, BackgroundColor3: hex("#0a1028"), ZIndex: 15 });
		make("UIGradient", { Transparency: new NumberSequence(0.14, 0.06), Rotation: 90 }, shade);
		const el = scroller(back, { Size: UDim2.fromScale(1, 1), ZIndex: 16 });
		pad(el, 14);
		const l = list(el, 12, false, "center");
		l.HorizontalAlignment = Enum.HorizontalAlignment.Center;
		const top = box(el, { Size: new UDim2(1, 0, 0, 42), LayoutOrder: 0, ZIndex: 16 });
		make("UISizeConstraint", { MaxSize: new Vector2(1100, 1e4) }, top);
		const close = () => {
			this.overlays.delete(back);
			back.Destroy();
		};
		const b = cssButton(top, "◀ BACK", { size: UDim2.fromOffset(98, 36), font: 11, bg: "#2a3458", border: "#5a6aa0", radius: 6 });
		b.Activated.Connect(close);
		// h2: clamp(14px, 2.6vw, 24px), gold, text-shadow 0 3px 0 #8a5a12
		const vw = this.root.AbsoluteSize.X;
		const h2 = label(top, title, math.clamp(math.floor(vw * 0.026), 14, 24), "#ffd23f", { Size: new UDim2(1, -220, 1, 0), Position: UDim2.fromOffset(110, 0), ZIndex: 17 });
		shadow(h2, 0, 3, "#8a5a12");
		this.overlays.add(back);
		return { el, top, close };
	}

	/** .hm-modes: cards in a grid, repeat(auto-fit, minmax(230px, 1fr)), gap 12px, up to 1100px wide. */
	private cardGrid(el: ScrollingFrame, order: number, cardH: number): Frame {
		const width = math.min(1100, this.root.AbsoluteSize.X - 28);
		const cols = math.max(1, math.floor((width + 12) / (230 + 12)));
		const grid = box(el, { Size: UDim2.fromOffset(width, 0), AutomaticSize: Enum.AutomaticSize.Y, LayoutOrder: order, ZIndex: 16 });
		make("UIGridLayout", { CellSize: UDim2.fromOffset((width - (cols - 1) * 12) / cols, cardH), CellPadding: UDim2.fromOffset(12, 12), SortOrder: Enum.SortOrder.LayoutOrder }, grid);
		return grid;
	}

	/** .hm-mode: one card (h3, tag, text, buttons). */
	private card(grid: Frame, order: number, title: string, tag: string, text: string, ranked = false): Frame {
		const c = box(grid, { BackgroundTransparency: 0, BackgroundColor3: hex(ranked ? "#241a30" : "#141a30"), LayoutOrder: order, ZIndex: 16 });
		border(c, ranked ? "#c9932e" : "#4a5a8a", 4);
		corner(c, 10);
		// flex column, gap 10: h3, .tag, p (each as tall as its wrapped text), then the buttons at the bottom.
		const col = box(c, { Position: UDim2.fromOffset(18, 18), Size: new UDim2(1, -36, 1, -18 - 66), ZIndex: 17 });
		list(col, 10);
		const auto = { Size: new UDim2(1, 0, 0, 0), AutomaticSize: Enum.AutomaticSize.Y, TextXAlignment: Enum.TextXAlignment.Left, TextYAlignment: Enum.TextYAlignment.Top, ZIndex: 17 };
		label(col, title, 14, ranked ? "#ff9a3a" : "#ffd23f", { ...auto, LayoutOrder: 1 });
		label(col, tag, 8, "#8ad8ff", { ...auto, LayoutOrder: 2 });
		label(col, text, 9, "#c8cce0", { ...auto, LineHeight: 1.7, LayoutOrder: 3 });
		const btns = box(c, { Position: new UDim2(0, 18, 1, -60), Size: new UDim2(1, -36, 0, 40), ZIndex: 17 });
		list(btns, 8, true);
		return btns;
	}

	private cardButton(btns: Frame, label: string, kind: "solo" | "online", click: (() => void) | undefined, n: number) {
		const b = cssButton(btns, label, {
			size: new UDim2(1 / n, n > 1 ? -4 : 0, 0, 38),
			font: 11,
			bg: kind === "solo" ? "#2fae6a" : "#3a6ad8",
			border: kind === "solo" ? "#1d7a48" : "#1b3a9a",
			radius: 6,
		});
		if (!click) {
			b.TextTransparency = 0.55;
			b.BackgroundTransparency = 0.55;
			return;
		}
		b.Activated.Connect(click);
	}

	/** START GAME: pick a mode (then heroes are picked on the select screen in the game). */
	showModes() {
		const { el, close } = this.screen("CHOOSE A MODE");
		const grid = this.cardGrid(el, 1, 270);
		let n = 0;
		{
			const btns = this.card(grid, n++, "DUNGEON", "BOSS ROOMS", "Ancient Ruins, the Sunken Temple, the Celestial Sanctum and The Rift.");
			// Not open yet: tapping shows COMING SOON... (showDungeons is kept for later).
			this.cardButton(btns, "CHOOSE", "solo", () => this.comingSoon(), 1);
		}
		// Matchmaking: players from every server who press FIND MATCH are put in the same game.
		const queues: { q: QueueId; title: string; tag: string; text: string }[] = [
			{ q: "c1", title: "CLASSIC 1v1", tag: "MATCHMAKING · ALL SERVERS", text: "1 vs 1 on the Duel Ranch: tall grass, heal pads and jump pads. Press FIND MATCH to meet a player from any server. 3 lives each." },
			{ q: "c3", title: "CLASSIC 3v3", tag: "MATCHMAKING · ALL SERVERS", text: "Find 5 players from any server for Red vs Blue. If it takes long, the match starts with bots in the empty slots." },
		];
		for (const m of queues) {
			const btns = this.card(grid, n++, m.title, m.tag, m.text, true);
			this.cardButton(btns, "FIND MATCH", "online", () => {
				close();
				this.act.findMatch(m.q);
			}, 1);
		}
		const room = { value: "" };
		const modes: { title: string; tag: string; text: string; solo?: PlayStage; online?: PlayStage }[] = [
			{ title: "OPEN WORLD", tag: "WALK · CHAT · DUEL", text: "A valley under the cliffs: a village square, a river and waterfall, a lake and a sheep pasture. The cave in the cliff leads down to the dungeon.", solo: "world", online: "world" },
			{ title: "PvP ARENA", tag: "1 VS 1 · ONLINE", text: "Fight another player in the boxing ring. First to 3 knockouts wins.", online: "pvp" },
			{ title: "TRAINING", tag: "UP TO 4 PLAYERS VS BOT", text: "Team up with friends against one strong bot. Pick its hero and difficulty.", solo: "pve", online: "pve" },
			{ title: "CLASSIC 3v3", tag: "RED VS BLUE", text: "3 heroes a side on maps with walls, tall grass and water. Bots fill empty slots. 3 lives each.", solo: "classic", online: "classic" },
			{ title: "BATTLE ROYALE", tag: "8 PLAYERS · LAST ONE STANDING", text: "A big round island with tall grass and cover. One life each. The storm ring closes in when the fight drags on.", solo: "royale", online: "royale" },
		];
		for (const m of modes) {
			const btns = this.card(grid, n++, m.title, m.tag, m.text);
			const count = (m.solo ? 1 : 0) + (m.online ? 1 : 0);
			if (m.solo !== undefined && CLOSED_STAGES.has(m.solo)) {
				this.cardButton(btns, "PLAY", "solo", () => this.comingSoon(), 1);
				continue;
			}
			if (m.solo)
				this.cardButton(btns, m.online ? "SOLO" : "PLAY", "solo", () => {
					close();
					this.act.play(m.solo!, true, "");
				}, count);
			if (m.online)
				this.cardButton(btns, m.solo ? "ONLINE" : "PLAY ONLINE", "online", () => {
					close();
					this.act.play(m.online!, false, room.value.sub(1, 8).upper());
				}, count);
		}
		// ROOM NO.: the same number = the same room with friends.
		const row = box(el, { Size: UDim2.fromOffset(math.min(1100, this.root.AbsoluteSize.X - 28), 36), LayoutOrder: 2, ZIndex: 16 });
		const rl = list(row, 8, true, "center");
		rl.HorizontalAlignment = Enum.HorizontalAlignment.Center;
		label(row, "ROOM NO.", 9, "#c8cce0", { Size: UDim2.fromOffset(80, 36), LayoutOrder: 1, ZIndex: 17 });
		const input = make(
			"TextBox",
			{
				Size: UDim2.fromOffset(130, 34),
				Font: PIXEL,
				TextSize: 11 * PX,
				Text: "",
				PlaceholderText: "(optional)",
				PlaceholderColor3: hex("#6a7090"),
				TextColor3: hex("#ffffff"),
				BackgroundColor3: hex("#0a0f22"),
				ClearTextOnFocus: false,
				LayoutOrder: 2,
				ZIndex: 17,
			},
			row,
		);
		border(input, "#4a5a8a", 2);
		corner(input, 4);
		input.GetPropertyChangedSignal("Text").Connect(() => (room.value = input.Text));
		label(row, "Same number = same room with friends", 9, "#c8cce0", { Size: UDim2.fromOffset(340, 36), LayoutOrder: 3, ZIndex: 17 });
	}

	/** DUNGEON: every boss room in one list. */
	showDungeons() {
		const { el, close } = this.screen("DUNGEON");
		const grid = this.cardGrid(el, 1, 232);
		const rooms: { title: string; tag: string; text: string; go?: PlayStage; locked?: string }[] = [
			{ title: "ANCIENT RUINS", tag: "BOSS · ANCIENT KNIGHT", text: "Rooms and corridors full of monsters that wake when they see you. The Ancient Knight waits at the end.", go: "dungeon" },
			{ title: "SUNKEN TEMPLE", tag: "BOSS · CTHULHU", text: "A drowned temple deep under the sea, where Cthulhu sleeps.", go: "abyss" },
			{ title: "CELESTIAL SANCTUM", tag: "BOSS · GOD KNIGHT", text: "A hall above the clouds, guarded by the God Knight.", go: "heaven" },
			{ title: "THE RIFT", tag: "BOSS · THE GLITCH", text: "Where the world breaks apart. Something is waiting inside.", go: "glitch" },
		];
		rooms.forEach((r, i) => {
			const btns = this.card(grid, i, r.title, r.tag, r.locked ?? r.text);
			this.cardButton(btns, r.locked !== undefined ? "LOCKED" : "ENTER", "solo", r.go
				? () => {
						close();
						this.act.play(r.go!, false, "");
					}
				: undefined, 1);
		});
	}

	/** CHARACTER: every hero by class; tap one for the details and to make it the favourite. */
	showCharacters() {
		const { el } = this.screen("CHARACTERS");
		const width = math.min(1100, this.root.AbsoluteSize.X - 28);
		const unlocked = HERO_IDS.filter((h) => !this.act.locked(h)).size();
		label(el, `${unlocked} / ${HERO_IDS.size()} heroes unlocked · tap a hero to read about it and set your favourite`, 9, "#c8cce0", {
			Size: UDim2.fromOffset(width, 14),
			LayoutOrder: 1,
			ZIndex: 16,
		});
		// .hm-tabs
		const tabs = box(el, { Size: UDim2.fromOffset(width, 26), LayoutOrder: 2, ZIndex: 16 });
		const tl = list(tabs, 6, true, "center");
		tl.HorizontalAlignment = Enum.HorizontalAlignment.Center;
		// .hm-grid: repeat(auto-fill, minmax(86px, 1fr)), gap 8px
		const cols = math.max(1, math.floor((width + 8) / (86 + 8)));
		const cw = (width - (cols - 1) * 8) / cols;
		const picW = (cw - 14) * 0.72;
		const ch = 3 + 6 + picW * (9 / 8) + 4 + 28 + 5 + 3;
		const grid = box(el, { Size: UDim2.fromOffset(width, 0), AutomaticSize: Enum.AutomaticSize.Y, LayoutOrder: 3, ZIndex: 16 });
		make("UIGridLayout", { CellSize: UDim2.fromOffset(cw, ch), CellPadding: UDim2.fromOffset(8, 8), SortOrder: Enum.SortOrder.LayoutOrder }, grid);
		const cards = new Map<string, { b: TextButton; stroke: UIStroke; heart: TextLabel }>();
		const draw = () => {
			const fav = this.act.fav();
			for (const [id, c] of cards) {
				c.stroke.Color = hex(id === fav ? "#e8487a" : "#2e3a60");
				c.heart.Visible = id === fav;
			}
		};
		HERO_IDS.forEach((id, i) => {
			const cls = HERO_CLASSES.find((c) => c.id === heroClass(id))!;
			const b = button(grid, "", 1, "#ffffff", { BackgroundColor3: hex("#141a30"), LayoutOrder: i, ZIndex: 16, Name: id });
			corner(b, 8);
			const stroke = border(b, "#2e3a60", 3);
			b.MouseEnter.Connect(() => id !== this.act.fav() && (stroke.Color = hex("#8ab4ff")));
			b.MouseLeave.Connect(() => draw());
			const pic = box(b, { Size: UDim2.fromOffset(picW, picW * (9 / 8)), AnchorPoint: new Vector2(0.5, 0), Position: new UDim2(0.5, 0, 0, 6 + 3), ZIndex: 17 });
			portrait(pic, id);
			label(b, heroOf(id).name, 7, "#ffffff", { Position: new UDim2(0, 4, 0, 9 + picW * (9 / 8) + 4), Size: new UDim2(1, -8, 0, 28), LineHeight: 1.4, TextYAlignment: Enum.TextYAlignment.Top, ZIndex: 17 });
			const dot = box(b, { Position: UDim2.fromOffset(4 + 3, 4 + 3), Size: UDim2.fromOffset(8, 8), BackgroundTransparency: 0, BackgroundColor3: hex(cls.color), ZIndex: 18 });
			corner(dot, 2);
			const heart = label(b, "♥", 12, "#ff5a8a", { AnchorPoint: new Vector2(1, 0), Position: new UDim2(1, -5 - 3, 0, 2 + 3), Size: UDim2.fromOffset(12, 12), ZIndex: 18 });
			const locked = this.act.locked(id);
			if (locked) {
				// .locked: greyed out, a padlock tag (the web game's locked heroes).
				const shade = box(b, { Size: UDim2.fromScale(1, 1), BackgroundTransparency: 0.35, BackgroundColor3: hex("#05060c"), ZIndex: 19 });
				corner(shade, 8);
				label(shade, "LOCKED", 8, "#c8cce0", { AnchorPoint: new Vector2(0.5, 0.5), Position: UDim2.fromScale(0.5, 0.42), Size: new UDim2(1, -6, 0, 16), BackgroundTransparency: 0, BackgroundColor3: hex("#2a3458"), ZIndex: 20 });
			}
			b.Activated.Connect(() => {
				if (locked) {
					showHeroInfo(this.gui, id, { label: "LOCKED", note: "Win games to earn spins, then press SPIN on the home screen to unlock heroes." });
					return;
				}
				const isFav = id === this.act.fav();
				showHeroInfo(this.gui, id, {
					label: isFav ? "♥ YOUR FAVOURITE" : "♥ SET AS FAVOURITE",
					on: isFav,
					note: isFav ? "Stands on the pedestal and is your profile picture." : undefined,
					click: isFav
						? undefined
						: () => {
								this.act.setFav(id);
								draw();
								this.refresh();
							},
				});
			});
			cards.set(id, { b, stroke, heart });
		});
		const tabList = [{ id: "all", name: "ALL", color: "#ffd23f" }, ...HERO_CLASSES];
		const tabButtons: [TextButton, Color3][] = [];
		tabList.forEach((t, i) => {
			const c = hex(t.color);
			const tb = button(tabs, t.name.upper(), 9, "#ffffff", { Size: UDim2.fromOffset(t.name.size() * 9 + 24, 26), BackgroundColor3: hex("#1a2240"), LayoutOrder: i, ZIndex: 17 });
			border(tb, t.color, 2);
			corner(tb, 4);
			tabButtons.push([tb, c]);
			const choose = () => {
				for (const [x, xc] of tabButtons) {
					x.BackgroundColor3 = x === tb ? xc : hex("#1a2240");
					x.TextColor3 = x === tb ? hex("#10142a") : hex("#ffffff");
				}
				for (const [id, card] of cards) card.b.Visible = t.id === "all" || heroClass(id) === t.id;
			};
			tb.Activated.Connect(choose);
			if (t.id === "all") task.defer(choose);
		});
		draw();
	}

	/** TITLE: the titles earned so far (none are earned on Roblox yet). */
	showTitles() {
		const { el } = this.screen("TITLES");
		label(el, "No titles yet.\nTitles are earned by the way you play and the heroes you play most. Keep playing!", 9, "#c8cce0", {
			Size: UDim2.fromOffset(math.min(640, this.root.AbsoluteSize.X - 28), 40),
			LineHeight: 1.8,
			LayoutOrder: 1,
			ZIndex: 16,
		});
	}

	/** SETTING: the attack mode switch (DEFAULT aims for you, ADVANCE is the sword joystick). */
	showSettings() {
		const { el } = this.screen("SETTING");
		const set = box(el, { Size: UDim2.fromOffset(math.min(640, this.root.AbsoluteSize.X - 28), 0), AutomaticSize: Enum.AutomaticSize.Y, BackgroundTransparency: 0, BackgroundColor3: hex("#141a30"), LayoutOrder: 1, ZIndex: 16 });
		border(set, "#4a5a8a", 4);
		corner(set, 10);
		pad(set, 20);
		list(set, 14);
		label(set, "ATTACK BUTTON", 13, "#ffd23f", { Size: new UDim2(1, 0, 0, 16), TextXAlignment: Enum.TextXAlignment.Left, LayoutOrder: 1, ZIndex: 17 });
		const row = box(set, { Size: new UDim2(1, 0, 0, 36), LayoutOrder: 2, ZIndex: 17 });
		list(row, 12, true, "center");
		const lblDef = button(row, "DEFAULT", 11, "#ffffff", { BackgroundTransparency: 1, Size: UDim2.fromOffset(80, 36), LayoutOrder: 1, ZIndex: 17 });
		const sw = button(row, "", 1, "#ffffff", { Size: UDim2.fromOffset(74, 36), BackgroundColor3: hex("#2fae6a"), LayoutOrder: 2, ZIndex: 17 });
		corner(sw, 18);
		border(sw, "#5a6aa0", 3);
		const knob = box(sw, { Size: UDim2.fromOffset(24, 24), Position: UDim2.fromOffset(6, 6), BackgroundTransparency: 0, BackgroundColor3: hex("#ffffff"), ZIndex: 18 });
		corner(knob, 12);
		const lblAdv = button(row, "ADVANCE", 11, "#ffffff", { BackgroundTransparency: 1, Size: UDim2.fromOffset(80, 36), LayoutOrder: 3, ZIndex: 17 });
		const text = label(set, "", 9, "#c8cce0", { Size: new UDim2(1, 0, 0, 34), TextXAlignment: Enum.TextXAlignment.Left, TextYAlignment: Enum.TextYAlignment.Top, LineHeight: 1.8, LayoutOrder: 3, ZIndex: 17 });
		const show = (m: "default" | "advance") => {
			sw.BackgroundColor3 = hex(m === "advance" ? "#d8693a" : "#2fae6a");
			TweenService.Create(knob, new TweenInfo(0.15), { Position: UDim2.fromOffset(m === "advance" ? 44 : 6, 6) }).Play();
			lblDef.TextTransparency = m === "default" ? 0 : 0.55;
			lblDef.TextColor3 = hex(m === "default" ? "#ffd23f" : "#ffffff");
			lblAdv.TextTransparency = m === "advance" ? 0 : 0.55;
			lblAdv.TextColor3 = hex(m === "advance" ? "#ffd23f" : "#ffffff");
			text.Text =
				m === "advance"
					? "ADVANCE: the sword button is a joystick. Hold it to attack and drag it to aim. The right side of the screen is an aim stick too."
					: "DEFAULT: tap or hold the sword button and your hero attacks the closest enemy by itself.";
		};
		const pick = (m: "default" | "advance") => {
			this.act.setAttackMode(m);
			show(m);
		};
		sw.Activated.Connect(() => pick(this.act.attackMode() === "advance" ? "default" : "advance"));
		lblDef.Activated.Connect(() => pick("default"));
		lblAdv.Activated.Connect(() => pick("advance"));
		show(this.act.attackMode());
	}
}

/** An ellipse from 1 px rows (Roblox has no ellipse shape): colour(fx, fy) with fx, fy in 0..1. */
function ellipse(parent: GuiObject, x: number, y: number, w: number, h: number, colour: (fx: number, fy: number) => Color3, transparency = 0) {
	const holder = box(parent, { Position: UDim2.fromOffset(x, y), Size: UDim2.fromOffset(w, h), ZIndex: parent.ZIndex });
	for (let row = 0; row < h; row++) {
		const fy = (row + 0.5) / h;
		const half = (w / 2) * math.sqrt(math.max(0, 1 - ((fy - 0.5) / 0.5) ** 2));
		if (half < 0.5) continue;
		const f = box(holder, {
			Position: UDim2.fromOffset(w / 2 - half, row),
			Size: UDim2.fromOffset(half * 2, 1),
			BackgroundTransparency: transparency,
			BackgroundColor3: new Color3(1, 1, 1),
			ZIndex: parent.ZIndex,
		});
		const keys: ColorSequenceKeypoint[] = [];
		for (let i = 0; i <= 4; i++) {
			const t = i / 4;
			keys.push(new ColorSequenceKeypoint(t, colour((w / 2 - half + t * half * 2) / w, fy)));
		}
		make("UIGradient", { Color: new ColorSequence(keys) }, f);
	}
}

/** The SETTING button's 9 x 9 pixel gear. */
function gear(parent: Frame) {
	const rows = [[3, 5], [2, 6], [1, 7], [0, 8], [0, 8], [0, 8], [1, 7], [2, 6], [3, 5]];
	rows.forEach(([a, b], y) => {
		box(parent, { Position: new UDim2(a / 9, 0, y / 9, 0), Size: new UDim2((b - a + 1) / 9, 0, 1 / 9, 1), BackgroundTransparency: 0, BackgroundColor3: hex("#c9913e"), ZIndex: parent.ZIndex });
	});
	box(parent, { Position: UDim2.fromScale(3 / 9, 3 / 9), Size: UDim2.fromScale(3 / 9, 3 / 9), BackgroundTransparency: 0, BackgroundColor3: hex("#1a0e08"), ZIndex: parent.ZIndex + 1 });
}

