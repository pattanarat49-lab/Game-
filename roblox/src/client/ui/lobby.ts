// The web game's PLAYER SELECT screen (client/src/lobby.ts), shown during a room's select phase:
// PvP (1P | grid | 2P), Training (1P/3P | grid | 2P/4P, plus the BOT slot and its difficulty),
// Classic 3v3 (RED | grid | BLUE, JOIN buttons, the six maps) and Battle Royale (P1-P4 | grid | P5-P8).
// Sizes follow the web CSS, including its vh / vw units, recomputed when the screen changes size.

import { BOT_LEVELS, HERO_CLASSES, HERO_IDS, heroClass, heroOf, heroRatings } from "shared/gen/game";
import { CLASSIC_MAPS } from "shared/gen/maps";
import { FLAG, P, Snapshot } from "shared/net";
import { showHeroInfo } from "./heroinfo";
import { border, box, button, corner, hex, label, list, make, mapThumb, portrait, PX, scroller, shadow } from "./kit";

export type LobbyMode = "pvp" | "pve" | "classic" | "royale";

export interface LobbyActions {
	pick: (hero: string) => void;
	/** Heroes the player hasn't unlocked: greyed, can't be picked (the bot may still play them). */
	locked?: (hero: string) => boolean;
	setReady: (ready: boolean) => void;
	botHero: (hero: string) => void;
	botLevel: (level: number) => void;
	team: (team: number) => void;
	map: (map: number) => void;
}

interface Side {
	root: Frame;
	stroke: UIStroke;
	tag: TextLabel;
	who: TextLabel;
	art: Frame;
	hname: TextLabel;
	cls: TextLabel;
	rates: Frame;
	status: TextLabel;
	shown?: string;
	mirrored: boolean;
}

interface PlayerView {
	id: string;
	name: string;
	hero: string;
	ready: boolean;
	late: boolean;
	team: number;
}

const SLOT_TAGS = ["1P", "2P", "3P", "4P"];
const TAG_COLORS: Record<string, [string, string]> = {
	p1: ["#3ad8ff", "#0a3a5a"],
	p2: ["#ff3a4a", "#5a0a14"],
	p3: ["#5aff7a", "#0a4a1a"],
	p4: ["#ffd23f", "#5a4a0a"],
	red: ["#ff3a4a", "#5a0a14"],
	blue: ["#3a9aff", "#0a2a5a"],
	"": ["#ffffff", "#000000"],
};
const LEVEL_ON = ["#5aff7a", "#ffd23f", "#ff8a3a", "#ff3a4a"];

export class Lobby {
	readonly root: Frame;
	private vh = 6;
	private vw = 10;
	private tiles = new Map<string, { b: TextButton; stroke: UIStroke; marks: Frame; shown: string }>();
	private slots: Side[] = [];
	private teamSlots: Record<number, Side[]> = { 1: [], 2: [] };
	private readyBtn!: TextButton;
	private readyShadow!: Frame;
	private notice!: TextLabel;
	private me?: PlayerView;
	private botMode = false;
	private botSlot?: { b: TextButton; stroke: UIStroke; art: Frame; name: TextLabel; shown?: string };
	private levelButtons: TextButton[] = [];
	private mapButtons: { b: TextButton; stroke: UIStroke }[] = [];
	private mapName?: TextLabel;
	private joinButtons: TextButton[] = [];
	private pve: boolean;
	private classic: boolean;
	private royale: boolean;

	/** teamSize: heroes a side in Classic (3, or 1 for a matchmade Classic 1v1). */
	constructor(parent: Instance, private act: LobbyActions, private mode: LobbyMode, private gui: ScreenGui, private teamSize = 3) {
		this.pve = mode === "pve";
		this.royale = mode === "royale";
		this.classic = mode === "classic" || this.royale;
		this.root = box(parent, { Size: UDim2.fromScale(1, 1), BackgroundTransparency: 0, BackgroundColor3: hex("#0a0812"), Visible: false, Active: true, Name: "Lobby", ZIndex: 5 });
		this.build();
	}

	destroy() {
		this.root.Destroy();
	}

	/** Builds (or rebuilds, after a resize) every part at the current vh / vw. */
	private build() {
		this.root.ClearAllChildren();
		this.tiles.clear();
		this.slots = [];
		this.teamSlots = { 1: [], 2: [] };
		this.levelButtons = [];
		this.mapButtons = [];
		this.joinButtons = [];
		this.botSlot = undefined;
		const size = this.gui.AbsoluteSize;
		const vh = (this.vh = size.Y / 100);
		const vw = (this.vw = size.X / 100);
		const clamp = (lo: number, v: number, hi: number) => math.floor(math.clamp(v, lo, hi));
		const root = this.root;
		// radial-gradient(ellipse at 50% 30%, #1d1a3a 0%, #0a0812 70%)
		const glow = box(root, { Size: UDim2.fromScale(1.4, 1.4), AnchorPoint: new Vector2(0.5, 0.5), Position: UDim2.fromScale(0.5, 0.3), BackgroundTransparency: 0, BackgroundColor3: hex("#1d1a3a"), ZIndex: 5 });
		corner(glow, 10000);
		make("UIGradient", { Transparency: new NumberSequence([new NumberSequenceKeypoint(0, 0), new NumberSequenceKeypoint(0.5, 0.2), new NumberSequenceKeypoint(1, 1)]), Rotation: 90 }, glow);

		const col = box(root, { Size: new UDim2(1, -24, 1, -16), Position: UDim2.fromOffset(12, 8), ZIndex: 6 });
		const gap = 1.2 * vh;
		let y = 0;
		// .title + small
		const titleSize = clamp(14, 4.5 * vh, 30);
		const title = label(col, "PLAYER SELECT", titleSize, "#b8ff5a", { Size: new UDim2(1, 0, 0, titleSize + 2), Position: UDim2.fromOffset(0, y), ZIndex: 8 });
		title.TextWrapped = false;
		shadow(title, 3, 3, "#1a3a10");
		const sub = this.pve ? "TRAINING - 1 TO 4 PLAYERS VS BOT" : this.royale ? "BATTLE ROYALE - 8 PLAYERS, LAST ONE STANDING" : this.classic ? `CLASSIC ${this.teamSize}V${this.teamSize} - RED VS BLUE` : "PVP ARENA - 1 VS 1";
		y += titleSize + 0.6 * vh;
		const subSize = math.floor(titleSize * 0.45);
		label(col, sub, subSize, "#9fd8ff", { Size: new UDim2(1, 0, 0, subSize + 2), Position: UDim2.fromOffset(0, y), ZIndex: 8 });
		y += subSize + 2 + gap;

		if (this.pve) y += this.buildBotBox(col, y, clamp) + gap;
		if (this.classic) y += this.buildMapBox(col, y, clamp) + gap;

		// .classes: the class filter over the grid.
		const fsz = clamp(6, 1.4 * vh, 10);
		const classes = box(col, { Size: new UDim2(1, 0, 0, fsz + 1.2 * vh + 4), Position: UDim2.fromOffset(0, y), ZIndex: 8 });
		const cl = list(classes, 4, true, "center");
		cl.HorizontalAlignment = Enum.HorizontalAlignment.Center;
		const classButtons: [TextButton, string][] = [];
		[{ id: "all", name: "ALL", color: "#ffd23f" }, ...HERO_CLASSES].forEach((c, i) => {
			const b = button(classes, c.name, fsz, c.color, { Size: new UDim2(0, c.name.size() * fsz + 1.6 * vw + 4, 1, 0), BackgroundColor3: hex("#15121e"), LayoutOrder: i, ZIndex: 8 });
			border(b, c.color, 2);
			corner(b, 4);
			classButtons.push([b, c.color]);
			const choose = () => {
				for (const [x, xc] of classButtons) {
					x.BackgroundColor3 = x === b ? hex(xc) : hex("#15121e");
					x.TextColor3 = x === b ? hex("#1a0f14") : hex(xc);
				}
				for (const [id, t] of this.tiles) t.b.Visible = c.id === "all" || heroClass(id) === c.id;
			};
			b.Activated.Connect(choose);
			if (c.id === "all") choose();
		});
		y += classes.Size.Y.Offset + gap;

		// .bottom: notice, READY, hint (measured from the bottom up).
		const hintSize = clamp(6, 1.5 * vh, 10);
		const readySize = clamp(12, 3.4 * vh, 20);
		const noticeSize = clamp(8, 2 * vh, 13);
		const readyH = readySize + 2.4 * vh + 6;
		const bottomH = noticeSize + 0.8 * vh + readyH + 4 + 0.8 * vh + hintSize * 2;
		const bottom = box(col, { Size: new UDim2(1, 0, 0, bottomH), AnchorPoint: new Vector2(0, 1), Position: UDim2.fromScale(0, 1), ZIndex: 8 });
		this.notice = label(bottom, "", noticeSize, "#ff8a6a", { Size: new UDim2(1, 0, 0, noticeSize + 2), ZIndex: 8 });
		const readyW = textWidth("CANCEL READY", readySize) + 8 * vw;
		const readyHolder = box(bottom, { Size: UDim2.fromOffset(readyW, readyH), AnchorPoint: new Vector2(0.5, 0), Position: new UDim2(0.5, 0, 0, noticeSize + 0.8 * vh), ZIndex: 8 });
		this.readyShadow = box(readyHolder, { Size: UDim2.fromScale(1, 1), Position: UDim2.fromOffset(0, 4), BackgroundTransparency: 0, BackgroundColor3: hex("#8a6a10"), ZIndex: 8 });
		corner(this.readyShadow, 6);
		this.readyBtn = button(readyHolder, "READY", readySize, "#1a0f14", { Size: UDim2.fromScale(1, 1), BackgroundColor3: hex("#ffd23f"), ZIndex: 9 });
		corner(this.readyBtn, 6);
		border(this.readyBtn, "#1a0f14", 3);
		this.readyBtn.Activated.Connect(() => this.act.setReady(!this.me?.ready));
		const hint = this.royale
			? "Pick a hero, then READY. Empty slots are filled by bots. One life: the last hero standing wins."
			: this.classic
				? "Pick a side, a hero and a map, then READY. Empty slots are filled by bots."
				: this.pve
					? "Pick a hero, then READY. Tap the BOT slot, then a hero, to choose who the bot plays."
					: "Pick a hero, then press READY. The fight starts when both players are ready.";
		label(bottom, hint, hintSize, "#8a7a90", { Size: new UDim2(1, 0, 0, hintSize * 2), AnchorPoint: new Vector2(0, 1), Position: UDim2.fromScale(0, 1), ZIndex: 8 });

		// .row: sides and the hero grid between them (max 1200px wide).
		const rowH = math.max(60, size.Y - 16 - y - bottomH - gap);
		const rowW = math.min(1200, size.X - 24);
		const row = box(col, { Size: UDim2.fromOffset(rowW, rowH), AnchorPoint: new Vector2(0.5, 0), Position: new UDim2(0.5, 0, 0, y), ZIndex: 7 });
		const colMode = this.pve || this.classic;
		const sideW = colMode ? rowW * 0.18 : rowW * 0.22;
		const gridMaxW = math.min(62 * vw, rowW - 2 * sideW - 2 * 1.5 * vw);
		// .grid: 8 square tiles a row, gap 3, padding 3, scrolls.
		const gridW = gridMaxW;
		const gridX = (rowW - gridW) / 2;
		const gridFrame = box(row, { Size: new UDim2(0, gridW, 1, 0), Position: UDim2.fromOffset(gridX, 0), BackgroundTransparency: 0, BackgroundColor3: hex("#2a2440"), ZIndex: 7 });
		corner(gridFrame, 4);
		const grid = scroller(gridFrame, { Size: new UDim2(1, -6, 1, -6), Position: UDim2.fromOffset(3, 3), ZIndex: 7, ScrollBarThickness: 4 });
		const tileW = (gridW - 6 - 6 - 7 * 3) / 8;
		make("UIGridLayout", { CellSize: UDim2.fromOffset(tileW, tileW), CellPadding: UDim2.fromOffset(3, 3), SortOrder: Enum.SortOrder.LayoutOrder }, grid);
		HERO_IDS.forEach((id, i) => {
			const b = button(grid, "", 1, "#ffffff", { BackgroundColor3: hex("#1a1622"), LayoutOrder: i, ZIndex: 7, Name: id });
			const stroke = border(b, "#3ad8ff", 3, 1);
			const art = box(b, { Size: UDim2.fromScale(0.82, 0.82), AnchorPoint: new Vector2(0.5, 0.5), Position: UDim2.fromScale(0.5, 0.5), ZIndex: 8 });
			const inner = box(art, { Size: UDim2.fromScale(1, 1), ZIndex: 8 });
			make("UIAspectRatioConstraint", { AspectRatio: 1 }, inner);
			const p = portrait(inner, id, false, true);
			p.AnchorPoint = new Vector2(0.5, 0.5);
			p.Position = UDim2.fromScale(0.5, 0.5);
			const marks = box(b, { Size: UDim2.fromScale(1, 1), ZIndex: 9 });
			const locked = this.act.locked?.(id) === true;
			if (locked) box(b, { Size: UDim2.fromScale(1, 1), BackgroundTransparency: 0.4, BackgroundColor3: hex("#05060c"), ZIndex: 9, Name: "Locked" });
			b.MouseEnter.Connect(() => {
				if (stroke.Transparency === 1) b.BackgroundColor3 = hex("#2a2440");
			});
			b.MouseLeave.Connect(() => {
				if (stroke.Transparency === 1) b.BackgroundColor3 = hex("#1a1622");
			});
			b.Activated.Connect(() => {
				const forBot = this.botMode;
				if (this.botMode) {
					this.act.botHero(id);
					this.botMode = false;
				} else if (!this.me?.ready && !locked) this.act.pick(id);
				showHeroInfo(this.gui, id, locked && !forBot ? { label: "LOCKED", note: "Win games to earn spins, then press SPIN on the home screen to unlock heroes." } : undefined);
			});
			this.tiles.set(id, { b, stroke, marks, shown: "" });
		});
		const sideY = 0;
		if (this.pve) {
			const left = box(row, { Size: new UDim2(0, sideW, 1, 0), ZIndex: 7 });
			const right = box(row, { Size: new UDim2(0, sideW, 1, 0), AnchorPoint: new Vector2(1, 0), Position: UDim2.fromScale(1, 0), ZIndex: 7 });
			this.slots = [0, 1, 2, 3].map((i) => this.side(i % 2 === 0 ? left : right, `p${i + 1}`, SLOT_TAGS[i], i >= 2 ? 1 : 0, 2, "small", rowH));
		} else if (this.classic) {
			for (const team of [1, 2]) {
				const c = box(row, {
					Size: new UDim2(0, sideW, 1, 0),
					AnchorPoint: new Vector2(team === 1 ? 0 : 1, 0),
					Position: UDim2.fromScale(team === 1 ? 0 : 1, sideY),
					ZIndex: 7,
				});
				if (this.royale) {
					for (let i = 0; i < 4; i++) this.teamSlots[team].push(this.side(c, "", `P${(team - 1) * 4 + i + 1}`, i, 4, "royale", rowH));
				} else {
					const jsz = clamp(6, 1.4 * vh, 10);
					const jh = jsz + 1.2 * vh + 4;
					const join = button(c, team === 1 ? "JOIN RED" : "JOIN BLUE", jsz, "#ffffff", { Size: new UDim2(1, 0, 0, jh), BackgroundColor3: hex(team === 1 ? "#c82a3a" : "#2a6ad8"), ZIndex: 8 });
					corner(join, 4);
					border(join, "#1a0f14", 2);
					join.Activated.Connect(() => this.act.team(team));
					this.joinButtons[team] = join;
					const rest = box(c, { Size: new UDim2(1, 0, 1, -jh - vh), Position: UDim2.fromOffset(0, jh + vh), ZIndex: 7 });
					for (let i = 0; i < this.teamSize; i++) this.teamSlots[team].push(this.side(rest, team === 1 ? "red" : "blue", team === 1 ? "RED" : "BLUE", i, 3, "classic", rowH - jh - vh));
				}
			}
		} else {
			const left = box(row, { Size: new UDim2(0, sideW, 1, 0), ZIndex: 7 });
			const right = box(row, { Size: new UDim2(0, sideW, 1, 0), AnchorPoint: new Vector2(1, 0), Position: UDim2.fromScale(1, 0), ZIndex: 7 });
			this.slots = [this.side(left, "p1", "1P", 0, 1, "big", rowH), this.side(right, "p2", "2P", 0, 1, "big", rowH)];
		}
	}

	/** One player slot (.side), `index` of `count` stacked in `parent`. */
	private side(parent: Frame, cls: string, tag: string, index: number, count: number, look: "big" | "small" | "classic" | "royale", availH: number): Side {
		const vh = this.vh;
		const vw = this.vw;
		const clamp = (lo: number, v: number, hi: number) => math.floor(math.clamp(v, lo, hi));
		const gapY = look === "classic" ? 0.6 * vh : vh;
		const h = (availH - gapY * (count - 1)) / count;
		const root = box(parent, {
			Size: new UDim2(1, 0, 0, h),
			Position: UDim2.fromOffset(0, index * (h + gapY)),
			BackgroundTransparency: 0,
			BackgroundColor3: hex("#15121e"),
			ZIndex: 7,
		});
		corner(root, 6);
		const baseBorder = cls === "red" ? "#5a1a24" : cls === "blue" ? "#1a2a5a" : "#2a2440";
		const stroke = border(root, baseBorder, 3);
		root.SetAttribute("border", baseBorder);
		const inner = box(root, { Size: UDim2.fromScale(1, 1), ZIndex: 7 });
		const l = list(inner, look === "big" ? 0.8 * vh : look === "small" ? 0.3 * vh : 0.1 * vh, false, "center");
		l.VerticalAlignment = Enum.VerticalAlignment.Center;
		const tagSize = look === "big" ? clamp(18, 7 * vh, 46) : look === "small" ? clamp(12, 3.6 * vh, 26) : clamp(9, 2.4 * vh, 18);
		const [tc, ts] = TAG_COLORS[cls] ?? TAG_COLORS[""];
		const tagHolder = box(inner, { Size: new UDim2(1, 0, 0, tagSize + 2), LayoutOrder: 1, ZIndex: 8 });
		const tagEl = label(tagHolder, tag, tagSize, cls === "" ? "#5a7aff" : tc, { Size: UDim2.fromScale(1, 1), ZIndex: 9 });
		shadow(tagEl, look === "big" || look === "small" ? 3 : 2, look === "big" || look === "small" ? 3 : 2, cls === "" ? "#0a1a4a" : ts);
		const whoSize = clamp(7, 1.6 * vh, 11);
		const who = label(inner, "", whoSize, "#c9b8c0", { Size: new UDim2(1, -8, 0, whoSize + 2), LayoutOrder: 2, ZIndex: 8 });
		const artW = look === "big" ? math.min(18 * vh, 16 * vw) : look === "small" ? math.min(9 * vh, 8 * vw) : look === "classic" ? math.min(6 * vh, 6 * vw) : math.min(4.2 * vh, 4.5 * vw);
		const art = box(inner, { Size: UDim2.fromOffset(artW, artW * (9 / 8)), LayoutOrder: 3, ZIndex: 8 });
		const hnameSize = look === "big" ? clamp(9, 2.4 * vh, 16) : clamp(7, 1.7 * vh, 12);
		const hname = label(inner, "", hnameSize, "#ffd23f", { Size: new UDim2(1, -6, 0, hnameSize + 2), LayoutOrder: 4, ZIndex: 8, Visible: look !== "royale" });
		const clsEl = label(inner, "", math.floor(hnameSize * 0.7), "#1a0f14", { Size: UDim2.fromOffset(60, math.floor(hnameSize * 0.7) + 2), LayoutOrder: 5, ZIndex: 8, BackgroundTransparency: 0, Visible: look === "big" || look === "small" });
		corner(clsEl, 2);
		const rateSize = clamp(5, 1.2 * vh, 8);
		const rates = box(inner, { Size: new UDim2(look === "big" ? 0.92 : 0.8, 0, 0, 4 * (rateSize + 2)), LayoutOrder: 6, ZIndex: 8, Visible: look === "big" || look === "small" });
		const statusSize = look === "big" ? clamp(7, 1.8 * vh, 12) : clamp(6, 1.4 * vh, 10);
		const status = label(inner, "", statusSize, "#ffffff", { Size: UDim2.fromOffset(100, statusSize + 1.2 * vh), LayoutOrder: 7, ZIndex: 8, BackgroundTransparency: 0, BackgroundColor3: hex("#2a2440") });
		corner(status, 4);
		return { root, stroke, tag: tagEl, who, art, hname, cls: clsEl, rates, status, mirrored: cls === "p2" || cls === "p4" };
	}

	/** Training: the small BOT slot at the top centre, and its difficulty. */
	private buildBotBox(col: Frame, y: number, clamp: (lo: number, v: number, hi: number) => number): number {
		const vh = this.vh;
		const vw = this.vw;
		const artW = math.min(6 * vh, 6 * vw);
		const btSize = clamp(7, 1.6 * vh, 11);
		const h = math.max(artW * (9 / 8), btSize * 3.2) + 0.8 * vh + 6;
		const bx = box(col, { Size: new UDim2(1, 0, 0, h), Position: UDim2.fromOffset(0, y), ZIndex: 8 });
		const bl = list(bx, vw, true, "center");
		bl.HorizontalAlignment = Enum.HorizontalAlignment.Center;
		const b = button(bx, "", 1, "#ffffff", { Size: UDim2.fromOffset(artW + 1.2 * vw + 0.6 * vw + btSize * 14 + 6, h), BackgroundColor3: hex("#1e1430"), LayoutOrder: 1, ZIndex: 8 });
		corner(b, 6);
		const stroke = border(b, "#6a4a9a", 3);
		const art = box(b, { Size: UDim2.fromOffset(artW, artW * (9 / 8)), Position: new UDim2(0, vw + 3, 0.5, 0), AnchorPoint: new Vector2(0, 0.5), ZIndex: 9 });
		const bt = label(b, "", btSize, "#ffffff", {
			Position: new UDim2(0, vw + 3 + artW + 0.6 * vw, 0, 0),
			Size: new UDim2(1, -(vw + 3 + artW + 0.6 * vw), 1, 0),
			TextXAlignment: Enum.TextXAlignment.Left,
			RichText: true,
			LineHeight: 1.6,
			ZIndex: 9,
		});
		b.Activated.Connect(() => (this.botMode = !this.botMode));
		this.botSlot = { b, stroke, art, name: bt };
		const levels = box(bx, { Size: UDim2.fromOffset(0, h), AutomaticSize: Enum.AutomaticSize.X, LayoutOrder: 2, ZIndex: 8 });
		list(levels, 3, true, "center");
		this.levelRow(levels, clamp);
		return h;
	}

	private levelRow(parent: Frame, clamp: (lo: number, v: number, hi: number) => number) {
		const sz = clamp(6, 1.4 * this.vh, 10);
		BOT_LEVELS.forEach((lv, i) => {
			const b = button(parent, lv.name.upper(), sz, "#8a7a90", { Size: UDim2.fromOffset(lv.name.size() * sz + 1.2 * this.vw + 4, sz + 1.4 * this.vh + 4), BackgroundColor3: hex("#15121e"), LayoutOrder: i, ZIndex: 9 });
			corner(b, 4);
			border(b, "#2a2440", 2);
			b.Activated.Connect(() => this.act.botLevel(i));
			this.levelButtons.push(b);
		});
	}

	/** Classic 3v3: the six maps to pick from, and how strong the bots are. Battle Royale: just the bots. */
	private buildMapBox(col: Frame, y: number, clamp: (lo: number, v: number, hi: number) => number): number {
		const vh = this.vh;
		const thumbH = math.min(9 * vh, 60);
		const nameSize = clamp(7, 1.6 * vh, 11);
		const hintSize = clamp(6, 1.5 * vh, 10);
		const lvSize = clamp(6, 1.4 * vh, 10);
		const rightH = nameSize + 2 + 0.6 * vh + hintSize + 2 + 0.6 * vh + lvSize + 1.4 * vh + 4;
		const h = this.royale ? rightH : math.max(thumbH + 10, rightH);
		const bx = box(col, { Size: new UDim2(1, 0, 0, h), Position: UDim2.fromOffset(0, y), ZIndex: 8 });
		const bl = list(bx, this.vw, true, "center");
		bl.HorizontalAlignment = Enum.HorizontalAlignment.Center;
		if (!this.royale && this.teamSize !== 1) {
			const maps = box(bx, { Size: UDim2.fromOffset(0, h), AutomaticSize: Enum.AutomaticSize.X, LayoutOrder: 1, ZIndex: 8 });
			list(maps, 4, true, "center");
			CLASSIC_MAPS.forEach((m, i) => {
				if (m.duel) return; // the Classic 1v1 map (last in the list) is not picked here
				const tw = math.floor((thumbH * 42) / 66);
				const b = button(maps, "", 1, "#ffffff", { Size: UDim2.fromOffset(tw + 10, thumbH + 10), BackgroundColor3: hex("#15121e"), LayoutOrder: i, ZIndex: 8 });
				corner(b, 4);
				const stroke = border(b, "#2a2440", 3);
				const t = mapThumb(b, i, thumbH);
				t.Position = UDim2.fromOffset(5, 5);
				t.ZIndex = 9;
				b.Activated.Connect(() => {
					if (!this.me?.late) this.act.map(i);
				});
				this.mapButtons.push({ b, stroke });
			});
		}
		const right = box(bx, { Size: UDim2.fromOffset(math.max(12 * nameSize, 4 * (lvSize * 9 + 14)), h), LayoutOrder: 2, ZIndex: 8 });
		const rl = list(right, 0.6 * vh, false, "center");
		rl.VerticalAlignment = Enum.VerticalAlignment.Center;
		this.mapName = label(right, "", nameSize, "#ffd23f", { Size: new UDim2(1, 0, 0, nameSize + 2), LayoutOrder: 1, ZIndex: 9 });
		label(right, "BOTS", hintSize, "#8a7a90", { Size: new UDim2(1, 0, 0, hintSize + 2), LayoutOrder: 2, ZIndex: 9 });
		const levels = box(right, { Size: new UDim2(1, 0, 0, lvSize + 1.4 * vh + 4), LayoutOrder: 3, ZIndex: 9 });
		const ll = list(levels, 3, true, "center");
		ll.HorizontalAlignment = Enum.HorizontalAlignment.Center;
		this.levelRow(levels, clamp);
		return h;
	}

	// ------------------------------------------------------------------ every snapshot

	private lastSize = Vector2.zero;

	/** Shows the screen during the select phase (and for Classic / Royale late joiners) and fills it in. */
	update(snap: Snapshot): boolean {
		const players: (PlayerView & { owner: string })[] = [];
		let me: PlayerView | undefined;
		for (const r of snap.players) {
			const flags = r[P.flags] as number;
			const v = {
				id: r[P.id] as string,
				name: r[P.name] as string,
				hero: r[P.hero] as string,
				ready: (flags & FLAG.ready) !== 0,
				late: (flags & FLAG.late) !== 0,
				team: r[P.team] as number,
				owner: r[P.owner] as string,
			};
			players.push(v);
			if (v.id === snap.you) me = v;
		}
		const show = snap.phase === "select" || !!me?.late;
		this.root.Visible = show;
		if (!show) return false;
		const size = this.gui.AbsoluteSize;
		if (size !== this.lastSize) {
			this.lastSize = size;
			this.build();
		}
		this.me = me;
		const ready = !!me?.ready;
		this.readyBtn.Text = ready ? "CANCEL READY" : "READY";
		this.readyBtn.BackgroundColor3 = hex(ready ? "#c9b8c0" : "#ffd23f");
		this.readyShadow.BackgroundColor3 = hex(ready ? "#5a4a50" : "#8a6a10");
		const heroes = players.filter((p) => p.owner === "");
		if (this.pve) this.updatePve(snap, heroes, me);
		else if (this.classic) this.updateClassic(snap, heroes, me);
		else {
			const foe = heroes.find((p) => p.id !== snap.you);
			this.fill(this.slots[0], me, "");
			this.fill(this.slots[1], foe, "Waiting for a challenger...");
			for (const [id, t] of this.tiles) {
				const mine = me?.hero === id;
				const theirs = foe?.hero === id;
				this.tileLook(t, mine && theirs ? ["#c97aff", "#3a1a4a"] : mine ? ["#3ad8ff", "#10304a"] : theirs ? ["#ff3a4a", "#4a1018"] : undefined);
				this.marks(t, [...(mine ? [["1P", "#3ad8ff", "#04202e", "tl"]] : []), ...(theirs ? [["2P", "#ff3a4a", "#2e040a", "tr"]] : [])] as [string, string, string, string][]);
			}
			this.notice.Text = snap.notice !== "" ? snap.notice : !foe ? (snap.match !== undefined && snap.match !== "" ? "Waiting for your matched rival to arrive..." : "Waiting for another player in this server...") : ready && !foe.ready ? "Waiting for 2P to get ready..." : "";
		}
		return true;
	}

	private updatePve(snap: Snapshot, heroes: PlayerView[], me?: PlayerView) {
		const team = heroes.filter((p) => p.id !== "bot");
		this.slots.forEach((side, i) => {
			const p = team[i];
			this.fill(side, p, i === 0 ? "" : "Open slot");
			side.stroke.Color = hex(p && p.id === snap.you ? "#ffffff" : (side.root.GetAttribute("border") as string));
			side.who.Text = p ? `${p.name}${p.id === snap.you ? " (YOU)" : ""}` : "Open slot";
		});
		const botHero = snap.botHero !== "" ? snap.botHero : "superman";
		const slot = this.botSlot!;
		if (slot.shown !== botHero) {
			slot.shown = botHero;
			slot.art.ClearAllChildren();
			portrait(slot.art, botHero, true);
			slot.name.Text = `<font color="#c97aff">BOT</font>\n${heroOf(botHero).name}`;
		}
		slot.stroke.Color = hex(this.botMode ? "#c97aff" : "#6a4a9a");
		slot.b.BackgroundColor3 = hex(this.botMode ? "#2a1a44" : "#1e1430");
		this.levelLook(snap.botLevel);
		const colours: [string, string, string][] = [["#3ad8ff", "#10304a", "#04202e"], ["#ff3a4a", "#4a1018", "#2e040a"], ["#5aff7a", "#10401a", "#04200a"], ["#ffd23f", "#403a10", "#2e2604"]];
		const corners = ["tl", "tr", "bl", "br"];
		for (const [id, t] of this.tiles) {
			const here: number[] = [];
			team.forEach((p, i) => p.hero === id && i < 4 && here.push(i));
			const bot = botHero === id;
			const first = here[0];
			this.tileLook(t, first !== undefined ? [colours[first][0], colours[first][1]] : bot ? ["#c97aff", "#2a1040"] : undefined);
			const marks: [string, string, string, string][] = here.map((i) => [SLOT_TAGS[i], colours[i][0], colours[i][2], corners[i]]);
			if (bot) marks.push(["BOT", "#c97aff", "#1a0428", "tc"]);
			this.marks(t, marks);
		}
		const waiting = team.filter((p) => !p.ready).size();
		this.notice.Text = this.botMode
			? "Tap a hero for the BOT to play"
			: snap.notice !== ""
				? snap.notice
				: me?.ready && waiting > 0
					? `Waiting for ${waiting} player${waiting > 1 ? "s" : ""} to get ready...`
					: "";
	}

	private updateClassic(snap: Snapshot, heroes: PlayerView[], me?: PlayerView) {
		const teams: Record<number, PlayerView[]> = { 1: [], 2: [] };
		let n = 0;
		for (const p of heroes) {
			if (this.royale) teams[n++ < 4 ? 1 : 2].push(p);
			else teams[p.team]?.push(p);
		}
		for (const team of [1, 2]) {
			this.teamSlots[team].forEach((side, i) => {
				const p = teams[team][i];
				this.fill(side, p, "BOT");
				side.stroke.Color = hex(p && p.id === snap.you ? "#ffffff" : (side.root.GetAttribute("border") as string));
				side.who.Text = p ? `${p.name}${p.id === snap.you ? " (YOU)" : ""}` : "BOT (random)";
			});
			const join = this.joinButtons[team];
			if (join) {
				const off = me?.team === team || teams[team].size() >= this.teamSize || !!me?.ready;
				join.Active = !off;
				join.BackgroundTransparency = off ? 0.6 : 0;
				join.TextTransparency = off ? 0.6 : 0;
			}
		}
		this.mapButtons.forEach((m, i) => {
			const on = i === snap.map;
			m.stroke.Color = hex(on ? "#ffd23f" : "#2a2440");
		});
		if (this.mapName) this.mapName.Text = this.royale ? "ROYALE ISLAND" : CLASSIC_MAPS[snap.map]?.name ?? "";
		this.levelLook(snap.botLevel);
		for (const [id, t] of this.tiles) {
			const mine = me?.hero === id;
			this.tileLook(t, mine ? ["#3ad8ff", "#10304a"] : undefined);
			this.marks(t, mine ? [["YOU", "#3ad8ff", "#04202e", "tl"]] : []);
		}
		let waiting = 0;
		for (const p of heroes) if (!p.ready) waiting++;
		this.notice.Text = me?.late
			? this.royale
				? "Match in progress: pick a hero, you join the next one"
				: "Match in progress: pick a hero and press READY to take a bot's place"
			: snap.notice !== ""
				? snap.notice
				: (snap.arriving ?? 0) > 0
					? `Waiting for ${snap.arriving} matched player${(snap.arriving ?? 0) > 1 ? "s" : ""} to arrive...`
					: me?.ready && waiting > 0
					? `Waiting for ${waiting} player${waiting > 1 ? "s" : ""} to get ready...`
					: "";
	}

	private levelLook(level: number) {
		this.levelButtons.forEach((b, i) => {
			const on = i === (level ?? 2);
			b.BackgroundColor3 = hex(on ? LEVEL_ON[i] : "#15121e");
			b.TextColor3 = hex(on ? (i === 3 ? "#ffffff" : "#1a0f14") : "#8a7a90");
			(b.FindFirstChildOfClass("UIStroke") as UIStroke).Color = hex(on ? "#1a0f14" : "#2a2440");
		});
	}

	private tileLook(t: { b: TextButton; stroke: UIStroke }, look?: [string, string]) {
		t.stroke.Transparency = look ? 0 : 1;
		if (look) {
			t.stroke.Color = hex(look[0]);
			t.b.BackgroundColor3 = hex(look[1]);
		} else t.b.BackgroundColor3 = hex("#1a1622");
	}

	/** The little 1P / 2P / BOT / YOU tags in a tile's corners. */
	private marks(t: { marks: Frame; shown: string }, marks: [string, string, string, string][]) {
		const key = marks.map((m) => m.join(",")).join(";");
		if (t.shown === key) return;
		t.shown = key;
		t.marks.ClearAllChildren();
		const sz = math.floor(math.clamp(1.4 * this.vh, 6, 9));
		for (const [text, bg, fg, at] of marks) {
			const w = text.size() * sz + 4;
			const pos =
				at === "tl" ? UDim2.fromOffset(0, 0)
				: at === "tr" ? new UDim2(1, -w, 0, 0)
				: at === "bl" ? new UDim2(0, 0, 1, -(sz + 2))
				: at === "br" ? new UDim2(1, -w, 1, -(sz + 2))
				: new UDim2(0.5, -w / 2, 0, 0);
			label(t.marks, text, sz, fg, { Size: UDim2.fromOffset(w, sz + 2), Position: pos, BackgroundTransparency: 0, BackgroundColor3: hex(bg), ZIndex: 10 });
		}
	}

	private fill(side: Side, p: PlayerView | undefined, empty: string) {
		side.root.BackgroundTransparency = p ? 0 : 0.5;
		for (const d of side.root.GetDescendants()) {
			if (d.IsA("TextLabel")) d.TextTransparency = p ? 0 : 0.5;
		}
		side.who.Text = p ? p.name : empty;
		const hero = p?.hero ?? "";
		if (side.shown !== hero) {
			side.shown = hero;
			side.art.ClearAllChildren();
			if (hero !== "") portrait(side.art, hero, side.mirrored);
			const cls = hero !== "" ? HERO_CLASSES.find((c) => c.id === heroClass(hero)) : undefined;
			side.hname.Text = hero !== "" ? heroOf(hero).name : "";
			side.cls.Text = cls?.name ?? "";
			side.cls.Visible = cls !== undefined && side.rates.Visible;
			if (cls) {
				side.cls.BackgroundColor3 = hex(cls.color);
				side.cls.Size = UDim2.fromOffset(cls.name.size() * (side.cls.TextSize / PX) + 6, side.cls.TextSize / PX + 2);
			}
			side.rates.ClearAllChildren();
			if (hero !== "" && side.rates.Visible) {
				const r = heroRatings(hero);
				const rows: [string, number][] = [["HP", r.hp], ["DMG", r.damage], ["ATK SPD", r.speed], ["RANGE", r.range]];
				const sz = math.floor(math.clamp(1.2 * this.vh, 5, 8));
				rows.forEach(([k, v], i) => {
					const y = i * (sz + 2);
					label(side.rates, k, sz, "#c9b8c0", { Size: UDim2.fromOffset(7 * sz, sz), Position: UDim2.fromOffset(0, y), TextXAlignment: Enum.TextXAlignment.Left, ZIndex: 9 });
					const bar = box(side.rates, { Size: new UDim2(1, -(7 * sz + 4) - (2 * sz + 4), 0, 5), Position: UDim2.fromOffset(7 * sz + 4, y + (sz - 5) / 2), ZIndex: 9 });
					const fillBar = box(bar, { Size: UDim2.fromScale(v / 10, 1), BackgroundTransparency: 0, BackgroundColor3: hex("#ffd23f"), ZIndex: 9 });
					corner(fillBar, 2);
					label(side.rates, tostring(v), sz, "#ffffff", { Size: UDim2.fromOffset(2 * sz, sz), AnchorPoint: new Vector2(1, 0), Position: new UDim2(1, 0, 0, y), TextXAlignment: Enum.TextXAlignment.Right, ZIndex: 9 });
				});
			}
		}
		side.status.Visible = p !== undefined;
		side.status.Text = !p ? "" : p.ready ? "READY!" : "PICKING...";
		side.status.BackgroundColor3 = hex(p?.ready ? "#2fae6a" : "#2a2440");
		side.status.Size = UDim2.fromOffset(side.status.Text.size() * (side.status.TextSize / PX) + 1.6 * this.vw, side.status.Size.Y.Offset);
	}
}

const textWidth = (s: string, size: number) => s.size() * size;
