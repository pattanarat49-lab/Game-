// MARKET: buy the locked hero you want with spins (the SPIN machine gives a random one).
// Same dark room as the SPIN screen: a big title, SPINS top-right, a grid of hero cards in their
// rarity colours with the price, BUY (tap again to confirm), BACK TO MENU in the corner.
// Tapping a card's picture opens the hero's details.

import { TweenService } from "@rbxts/services";
import { heroOf } from "shared/gen/game";
import { priceOf, SUPER_BLUE_CHANCE, SUPER_SPIN_PRODUCT, SUPER_SPIN_ROBUX } from "shared/market";
import { showHeroInfo } from "./heroinfo";
import { border, box, corner, cssButton, hex, label, make, pad, portrait, scroller, shadow } from "./kit";
import { starsOf, starText, TIERS } from "./spin";

export interface MarketActions {
	spins: () => number;
	/** Heroes still locked (the ones for sale). */
	pool: () => string[];
	/** Ask the server to buy: done(hero) or done(undefined, why). */
	buy: (id: string, done: (hero: string | undefined, why?: string) => void) => void;
	fav: () => string;
	equip: (id: string) => void;
	/** Open the SUPER SPIN machine (5-star or better, 10% blue-star; Robux). */
	superSpin: () => void;
	/** Why a SUPER SPIN can't be bought now, or undefined. */
	superBlocked: () => string | undefined;
}

const W = 1280;
const H = 720;
const CX = W / 2;
const Z = 20;
const CARD_W = 168;
const CARD_H = 236;

export class MarketScreen {
	private back: Frame;
	private stage: Frame;
	private scale: UIScale;
	private grid: ScrollingFrame;
	private spinsEl: TextLabel;
	private note: TextLabel;
	private empty: TextLabel;
	private conns: RBXScriptConnection[] = [];
	/** The card whose BUY was pressed once (waits for the second tap). */
	private armed = "";
	private busy = false;
	private closed = false;

	constructor(private gui: ScreenGui, private act: MarketActions, private onClose: () => void) {
		this.back = box(gui, { Size: UDim2.fromScale(1, 1), BackgroundTransparency: 0, BackgroundColor3: hex("#07070d"), ZIndex: Z, Active: true, Name: "Market", ClipsDescendants: true });
		const light = box(this.back, { Size: UDim2.fromScale(1, 1), BackgroundTransparency: 0, BackgroundColor3: hex("#1c1c30"), ZIndex: Z });
		make("UIGradient", { Transparency: new NumberSequence([new NumberSequenceKeypoint(0, 1), new NumberSequenceKeypoint(0.5, 0.2), new NumberSequenceKeypoint(1, 1)]) }, light);

		this.stage = box(this.back, { Size: UDim2.fromOffset(W, H), AnchorPoint: new Vector2(0.5, 0.5), Position: UDim2.fromScale(0.5, 0.5), ZIndex: Z + 1, Name: "Stage" });
		this.scale = make("UIScale", {}, this.stage);
		const fit = () => {
			const s = this.back.AbsoluteSize;
			if (s.X > 1 && s.Y > 1) this.scale.Scale = math.min(s.X / W, s.Y / H);
		};
		this.conns.push(this.back.GetPropertyChangedSignal("AbsoluteSize").Connect(fit));
		fit();

		// Header.
		label(this.stage, "SUPER SPIN FOR ROBUX, OR SPEND SPINS ON THE HERO YOU WANT", 10, "#a8acc8", { Position: UDim2.fromOffset(CX - 300, 14), Size: UDim2.fromOffset(600, 16), ZIndex: Z + 4 });
		const title = label(this.stage, "MARKET", 30, "#ffe27a", { Position: UDim2.fromOffset(CX - 300, 34), Size: UDim2.fromOffset(600, 50), TextWrapped: false, ZIndex: Z + 4 });
		shadow(title, 0, 4, "#000000");

		// SPINS, top right (what you pay with).
		const pill = box(this.stage, { AnchorPoint: new Vector2(1, 0), Position: UDim2.fromOffset(W - 24, 30), Size: UDim2.fromOffset(230, 44), BackgroundTransparency: 0, BackgroundColor3: hex("#2a2208"), ZIndex: Z + 4 });
		corner(pill, 22);
		border(pill, "#ffd23f", 3);
		this.spinsEl = label(pill, "", 13, "#ffe27a", { Size: UDim2.fromScale(1, 1), ZIndex: Z + 5 });

		this.superBanner();

		// The cards.
		const frameBox = box(this.stage, { Position: UDim2.fromOffset(40, 214), Size: UDim2.fromOffset(W - 80, 416), BackgroundTransparency: 0.25, BackgroundColor3: hex("#0c0c18"), ZIndex: Z + 2 });
		corner(frameBox, 10);
		border(frameBox, "#3a3a5a", 2);
		this.grid = scroller(frameBox, { Position: UDim2.fromOffset(8, 8), Size: new UDim2(1, -16, 1, -16), ZIndex: Z + 3 });
		pad(this.grid, 10, 14);
		make("UIGridLayout", { CellSize: UDim2.fromOffset(CARD_W, CARD_H), CellPadding: UDim2.fromOffset(16, 16), HorizontalAlignment: Enum.HorizontalAlignment.Center, SortOrder: Enum.SortOrder.LayoutOrder }, this.grid);
		this.empty = label(frameBox, "YOU ALREADY HAVE EVERY HERO!", 16, "#b8ffd8", { Size: UDim2.fromScale(1, 1), Visible: false, ZIndex: Z + 4 });

		this.note = label(this.stage, "", 11, "#ffb0b0", { AnchorPoint: new Vector2(0.5, 0), Position: UDim2.fromOffset(CX, 640), Size: UDim2.fromOffset(800, 20), Visible: false, ZIndex: Z + 6 });
		shadow(this.note, 0, 2, "#000000");

		// BACK TO MENU: bottom-left corner of the screen, as on SPIN.
		const backBtn = cssButton(this.back, "BACK TO MENU", { size: UDim2.fromOffset(200, 44), font: 11, bg: "#d83a3a", border: "#7a1414", radius: 6 });
		const holder = backBtn.Parent as Frame;
		holder.AnchorPoint = new Vector2(0, 1);
		holder.Position = new UDim2(0, 14, 1, -18);
		holder.ZIndex = Z + 8;
		for (const d of holder.GetDescendants()) if (d.IsA("GuiObject")) d.ZIndex = Z + 8;
		backBtn.Activated.Connect(() => this.close());

		this.fill();
	}

	/** SUPER SPIN: a wide glowing banner over the hero cards. */
	private superBanner() {
		const blue = TIERS[6].color;
		const gold = TIERS[5].color;
		const ban = box(this.stage, { Position: UDim2.fromOffset(40, 96), Size: UDim2.fromOffset(W - 80, 104), BackgroundTransparency: 0, BackgroundColor3: hex("#0e1630"), ZIndex: Z + 3, Name: "SuperSpin" });
		corner(ban, 10);
		const edge = border(ban, blue, 3);
		TweenService.Create(edge, new TweenInfo(0.9, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut, -1, true), { Color: hex(gold) }).Play();
		make("UIGradient", { Color: new ColorSequence([new ColorSequenceKeypoint(0, hex("#3a2a08")), new ColorSequenceKeypoint(0.5, hex("#10183a")), new ColorSequenceKeypoint(1, hex("#06303e"))]) }, ban);
		const t = label(ban, "SUPER SPIN", 24, "#ffffff", { Position: UDim2.fromOffset(24, 12), Size: UDim2.fromOffset(420, 40), TextXAlignment: Enum.TextXAlignment.Left, ZIndex: Z + 4 });
		make("UIGradient", { Color: new ColorSequence(hex(gold), hex(blue)) }, t);
		shadow(t, 0, 3, "#000000");
		label(
			ban,
			`<font color="${gold}">5-STAR OR BETTER, EVERY TIME</font>   <font color="${blue}">${math.floor(SUPER_BLUE_CHANCE * 100)}% BLUE-STAR SPECIAL</font> <font face="BuilderSans" size="${math.floor(16 * 1.8)}">${starText(6)}</font>`,
			10,
			"#ffffff",
			{ Position: UDim2.fromOffset(24, 58), Size: UDim2.fromOffset(820, 30), TextXAlignment: Enum.TextXAlignment.Left, RichText: true, ZIndex: Z + 4 },
		);
		const btn = cssButton(ban, SUPER_SPIN_PRODUCT === 0 ? "SOON" : `${SUPER_SPIN_ROBUX} ROBUX`, { size: UDim2.fromOffset(220, 60), font: 15, bg: "#3ae0ff", color: "#06222e", border: "#0a6a8a", borderW: 4, radius: 10, shadow: 5 });
		const holder = btn.Parent as Frame;
		holder.AnchorPoint = new Vector2(1, 0.5);
		holder.Position = new UDim2(1, -26, 0.5, -2);
		holder.ZIndex = Z + 5;
		for (const d of holder.GetDescendants()) if (d.IsA("GuiObject")) d.ZIndex = Z + 5;
		btn.Activated.Connect(() => {
			const why = this.act.superBlocked();
			if (why !== undefined) return this.say(why);
			this.act.superSpin();
		});
	}

	close() {
		if (this.closed) return;
		this.closed = true;
		for (const c of this.conns) c.Disconnect();
		this.back.Destroy();
		this.onClose();
	}

	/** Spins or owned heroes changed (a purchase, a win): redraw. */
	refresh() {
		if (!this.closed) this.fill();
	}

	private fill() {
		this.armed = "";
		const spins = this.act.spins();
		this.spinsEl.Text = `SPINS: ${spins}`;
		for (const c of this.grid.GetChildren()) if (c.IsA("GuiObject")) c.Destroy();
		// Cheapest first, then by name.
		const pool = [...this.act.pool()].sort((a, b) => {
			const pa = priceOf(a);
			const pb = priceOf(b);
			return pa !== pb ? pa < pb : heroOf(a).name < heroOf(b).name;
		});
		this.empty.Visible = pool.size() === 0;
		pool.forEach((id, i) => this.card(id, i, spins));
	}

	private card(id: string, order: number, spins: number) {
		const hero = heroOf(id);
		const stars = starsOf(id);
		const tier = TIERS[stars];
		const price = priceOf(id);
		const afford = spins >= price;
		const card = box(this.grid, { LayoutOrder: order, BackgroundTransparency: 0, BackgroundColor3: hex("#161628"), ZIndex: Z + 4, Name: id });
		corner(card, 8);
		border(card, tier.color, 3, 0.15);
		make("UIGradient", { Color: new ColorSequence(hex("#ffffff"), hex("#9a9ab8")), Rotation: 90 }, card);
		// The picture on a glow of the rarity colour; tap it for the hero's details.
		const glow = box(card, { Position: UDim2.fromOffset(10, 10), Size: new UDim2(1, -20, 0, 118), BackgroundTransparency: 0.55, BackgroundColor3: hex(tier.color), ZIndex: Z + 4 });
		corner(glow, 6);
		make("UIGradient", { Transparency: new NumberSequence([new NumberSequenceKeypoint(0, 1), new NumberSequenceKeypoint(1, 0.2)]), Rotation: 90 }, glow);
		const picBox = box(glow, { Position: UDim2.fromOffset(0, 4), Size: new UDim2(1, 0, 1, -6), ZIndex: Z + 5 });
		portrait(picBox, id, false, true);
		const picBtn = make("TextButton", { Text: "", BackgroundTransparency: 1, Size: UDim2.fromScale(1, 1), ZIndex: Z + 6 }, glow);
		picBtn.Activated.Connect(() => showHeroInfo(this.gui, id, { label: "LOCKED", note: `Costs ${price} spin${price > 1 ? "s" : ""} in the MARKET.` }));

		const nameEl = label(card, hero.name.upper(), 9, "#ffffff", { Position: UDim2.fromOffset(6, 132), Size: new UDim2(1, -12, 0, 26), TextWrapped: true, ZIndex: Z + 5 });
		nameEl.TextStrokeTransparency = 0.4;
		label(card, starText(stars), 18, "#ffffff", {
			Font: Enum.Font.BuilderSans,
			Position: UDim2.fromOffset(0, 157),
			Size: new UDim2(1, 0, 0, 22),
			RichText: true,
			ZIndex: Z + 5,
		});

		const buy = cssButton(card, `${price} SPIN${price > 1 ? "S" : ""}`, { size: UDim2.fromOffset(CARD_W - 28, 38), font: 10, bg: afford ? "#ffd23f" : "#3a3a50", color: afford ? "#3a2208" : "#8a8aa0", border: afford ? "#8a5a12" : "#1a1a28", radius: 6, shadow: 3 });
		const holder = buy.Parent as Frame;
		holder.Position = UDim2.fromOffset(12, 184);
		holder.ZIndex = Z + 6;
		for (const d of holder.GetDescendants()) if (d.IsA("GuiObject")) d.ZIndex = Z + 6;
		buy.Activated.Connect(() => this.press(id, buy, price));
	}

	private press(id: string, btn: TextButton, price: number) {
		if (this.busy) return;
		if (this.act.spins() < price) return this.say(`Not enough spins: ${heroOf(id).name} costs ${price}. Win games to get more!`);
		if (this.armed !== id) {
			// First tap: ask to confirm (any other card's confirm is cancelled by the redraw).
			if (this.armed !== "") this.fill();
			this.armed = id;
			btn.Text = "BUY?";
			btn.BackgroundColor3 = hex("#3ad86a");
			(btn.FindFirstChildWhichIsA("UIStroke") as UIStroke).Color = hex("#1d7a38");
			btn.TextColor3 = hex("#0c2a14");
			const armedNow = id;
			task.delay(3, () => {
				if (this.armed === armedNow && !this.busy && !this.closed) {
					this.armed = "";
					this.fill();
				}
			});
			return;
		}
		this.armed = "";
		this.busy = true;
		btn.Text = "...";
		this.act.buy(id, (hero, why) => {
			this.busy = false;
			if (this.closed) return;
			if (hero === undefined) {
				this.say(why ?? "Could not buy. Try again.");
				this.fill();
				return;
			}
			this.fill();
			this.unlocked(hero);
		});
	}

	/** A short "UNLOCKED" banner with EQUIP. */
	private unlocked(id: string) {
		const tier = TIERS[starsOf(id)];
		const ban = box(this.back, { AnchorPoint: new Vector2(0.5, 0.5), Position: UDim2.fromScale(0.5, 0.5), Size: UDim2.fromOffset(420, 330), BackgroundTransparency: 0, BackgroundColor3: hex("#10101e"), ZIndex: Z + 20, Active: true });
		corner(ban, 12);
		border(ban, tier.color, 4);
		const pop = make("UIScale", { Scale: 0.6 }, ban);
		TweenService.Create(pop, new TweenInfo(0.35, Enum.EasingStyle.Back, Enum.EasingDirection.Out), { Scale: this.scale.Scale }).Play();
		label(ban, "UNLOCKED!", 18, "#b8ffd8", { Position: UDim2.fromOffset(0, 16), Size: new UDim2(1, 0, 0, 28), ZIndex: Z + 21 });
		const pic = box(ban, { AnchorPoint: new Vector2(0.5, 0), Position: UDim2.fromOffset(210, 52), Size: UDim2.fromOffset(150, 150), ZIndex: Z + 21 });
		portrait(pic, id, false, true);
		const n = label(ban, heroOf(id).name.upper(), 14, tier.color, { Position: UDim2.fromOffset(10, 208), Size: new UDim2(1, -20, 0, 24), ZIndex: Z + 21 });
		n.TextStrokeTransparency = 0.3;
		const eq = cssButton(ban, "EQUIP", { size: UDim2.fromOffset(170, 46), font: 13, bg: "#3a6ad8", border: "#1b3a9a", radius: 8 });
		const ok = cssButton(ban, "OK", { size: UDim2.fromOffset(170, 46), font: 13, bg: "#ffd23f", color: "#3a2208", border: "#8a5a12", radius: 8 });
		(eq.Parent as Frame).Position = UDim2.fromOffset(28, 258);
		(ok.Parent as Frame).Position = UDim2.fromOffset(222, 258);
		for (const d of ban.GetDescendants()) if (d.IsA("GuiObject")) d.ZIndex = math.max(d.ZIndex, Z + 21);
		eq.Activated.Connect(() => {
			this.act.equip(id);
			ban.Destroy();
		});
		ok.Activated.Connect(() => ban.Destroy());
	}

	private say(text: string) {
		this.note.Text = text;
		this.note.Visible = true;
		task.delay(3, () => {
			if (this.note.Text === text) this.note.Visible = false;
		});
	}
}
