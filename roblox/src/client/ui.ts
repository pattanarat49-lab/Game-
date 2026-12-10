// Screens: the menu (pick a mode and a hero, like the web game's home and hero cards)
// and the in-game HUD (scores, HP, skill cooldowns, ready button, results).

import { BOT_LEVELS, DASH_COOLDOWN, HERO_CLASSES, HERO_IDS, heroClass, heroOf, STAGES, StageId } from "shared/gen/game";
import { FLAG, JoinRequest, MODES, ModeId, P, Snapshot } from "shared/net";
import { paintSprite, spriteStuds } from "./sprites";

const FONT: Enum.Font = Enum.Font.GothamBold;
const BLACK: Enum.Font = Enum.Font.GothamBlack;
const BG = Color3.fromHex("14122a");
const PANEL = Color3.fromHex("221f3f");
const ACCENT = Color3.fromHex("ffcf3f");

function frame(parent: Instance, size: UDim2, pos: UDim2, color = PANEL, transparency = 0): Frame {
	const f = new Instance("Frame");
	f.Size = size;
	f.Position = pos;
	f.BackgroundColor3 = color;
	f.BackgroundTransparency = transparency;
	f.BorderSizePixel = 0;
	f.Parent = parent;
	return f;
}

function text(parent: Instance, value: string, size: number, pos: UDim2, dim: UDim2, color = new Color3(1, 1, 1), font = FONT): TextLabel {
	const t = new Instance("TextLabel");
	t.BackgroundTransparency = 1;
	t.Text = value;
	t.TextSize = size;
	t.Font = font;
	t.TextColor3 = color;
	t.Position = pos;
	t.Size = dim;
	t.TextWrapped = true;
	t.Parent = parent;
	return t;
}

function button(parent: Instance, value: string, size: UDim2, pos: UDim2, color: Color3, onClick: () => void): TextButton {
	const b = new Instance("TextButton");
	b.Text = value;
	b.TextSize = 16;
	b.Font = FONT;
	b.TextColor3 = new Color3(1, 1, 1);
	b.BackgroundColor3 = color;
	b.BorderSizePixel = 0;
	b.Size = size;
	b.Position = pos;
	b.AutoButtonColor = true;
	b.Parent = parent;
	new Instance("UICorner", b).CornerRadius = new UDim(0, 8);
	b.Activated.Connect(onClick);
	return b;
}

const stars = (n: number) => string.rep("★", math.clamp(n, 0, 6));

// ------------------------------------------------------------------------- menu

export class Menu {
	readonly gui = new Instance("ScreenGui");
	private mode: ModeId = "duel";
	private hero: string = HERO_IDS[0];
	private botHero = "";
	private botLevel = 1;
	private modeButtons = new Map<ModeId, TextButton>();
	private heroButtons = new Map<string, TextButton>();
	private preview: Frame;
	private info: TextLabel;
	private botRow: Frame;
	private botLabel: TextLabel;
	private filter = "";

	constructor(parent: Instance, private onPlay: (req: JoinRequest) => void) {
		this.gui.Name = "RiftbornMenu";
		this.gui.ResetOnSpawn = false;
		this.gui.IgnoreGuiInset = true;
		this.gui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling;
		this.gui.Parent = parent;
		const root = frame(this.gui, UDim2.fromScale(1, 1), UDim2.fromScale(0, 0), BG);
		new Instance("UIPadding", root).PaddingTop = new UDim(0, 44);

		text(root, "RIFTBORN", 34, new UDim2(0, 20, 0, 0), new UDim2(0, 300, 0, 40), ACCENT, BLACK).TextXAlignment = Enum.TextXAlignment.Left;
		text(root, "battle of the multiverse", 14, new UDim2(0, 22, 0, 36), new UDim2(0, 300, 0, 18), Color3.fromHex("a8a3d6")).TextXAlignment = Enum.TextXAlignment.Left;

		// Modes (left column).
		const modes = frame(root, new UDim2(0.24, -20, 1, -80), new UDim2(0, 16, 0, 64), PANEL);
		new Instance("UICorner", modes).CornerRadius = new UDim(0, 10);
		const ml = new Instance("UIListLayout", modes);
		ml.Padding = new UDim(0, 6);
		new Instance("UIPadding", modes).PaddingTop = new UDim(0, 8);
		for (const m of MODES) {
			const b = button(modes, m.name, new UDim2(1, -16, 0, 40), new UDim2(0, 8, 0, 0), Color3.fromHex("34306a"), () => this.setMode(m.id));
			b.Position = new UDim2(0, 8, 0, 0);
			this.modeButtons.set(m.id, b);
		}
		(modes.FindFirstChildOfClass("UIListLayout") as UIListLayout).HorizontalAlignment = Enum.HorizontalAlignment.Center;

		// Heroes (middle): a scrolling grid of names, strongest last like the web select screen.
		const mid = frame(root, new UDim2(0.46, -16, 1, -80), new UDim2(0.24, 4, 0, 64), PANEL);
		new Instance("UICorner", mid).CornerRadius = new UDim(0, 10);
		const tabs = frame(mid, new UDim2(1, -12, 0, 30), new UDim2(0, 6, 0, 6), PANEL, 1);
		const tl = new Instance("UIListLayout", tabs);
		tl.FillDirection = Enum.FillDirection.Horizontal;
		tl.Padding = new UDim(0, 4);
		const grid = new Instance("ScrollingFrame");
		grid.Size = new UDim2(1, -12, 1, -46);
		grid.Position = new UDim2(0, 6, 0, 40);
		grid.BackgroundTransparency = 1;
		grid.BorderSizePixel = 0;
		grid.ScrollBarThickness = 6;
		grid.AutomaticCanvasSize = Enum.AutomaticSize.Y;
		grid.CanvasSize = UDim2.fromScale(0, 0);
		grid.Parent = mid;
		const gl = new Instance("UIGridLayout", grid);
		gl.CellSize = new UDim2(0.32, 0, 0, 44);
		gl.CellPadding = new UDim2(0.01, 0, 0, 6);
		const tab = (label: string, id: string, color: Color3) =>
			button(tabs, label, new UDim2(0, label.size() * 8 + 16, 1, 0), new UDim2(), color, () => {
				this.filter = id;
				for (const [h, b] of this.heroButtons) b.Visible = id === "" || heroClass(h) === id;
			});
		tab("ALL", "", Color3.fromHex("4a4590"));
		for (const c of HERO_CLASSES) tab(c.name, c.id, Color3.fromHex(c.color.gsub("#", "")[0]).Lerp(new Color3(0, 0, 0), 0.45));
		for (const id of HERO_IDS) {
			const def = heroOf(id);
			const cls = HERO_CLASSES.find((c) => c.id === heroClass(id));
			const b = button(grid, `${def.name}\n${stars(def.stars)}`, new UDim2(), new UDim2(), Color3.fromHex("2f2b5c"), () => this.setHero(id));
			b.TextSize = 12;
			b.TextWrapped = true;
			if (cls) {
				const stripe = frame(b, new UDim2(0, 4, 1, -8), new UDim2(0, 3, 0, 4), Color3.fromHex(cls.color.gsub("#", "")[0]));
				stripe.ZIndex = 2;
			}
			this.heroButtons.set(id, b);
		}

		// Selected hero and PLAY (right).
		const right = frame(root, new UDim2(0.3, -16, 1, -80), new UDim2(0.7, 0, 0, 64), PANEL);
		new Instance("UICorner", right).CornerRadius = new UDim(0, 10);
		this.preview = frame(right, UDim2.fromOffset(150, 150), new UDim2(0.5, -75, 0, 10), PANEL, 1);
		this.info = text(right, "", 13, new UDim2(0, 12, 0, 166), new UDim2(1, -24, 1, -320), new Color3(1, 1, 1));
		this.info.TextXAlignment = Enum.TextXAlignment.Left;
		this.info.TextYAlignment = Enum.TextYAlignment.Top;
		this.info.RichText = true;
		this.botRow = frame(right, new UDim2(1, -24, 0, 70), new UDim2(0, 12, 1, -144), Color3.fromHex("2a2650"));
		new Instance("UICorner", this.botRow).CornerRadius = new UDim(0, 8);
		this.botLabel = text(this.botRow, "", 13, new UDim2(0, 8, 0, 4), new UDim2(1, -16, 0, 30));
		button(this.botRow, "BOT HERO", new UDim2(0.48, -8, 0, 28), new UDim2(0, 8, 0, 36), Color3.fromHex("4a4590"), () => {
			// Cycles: random, then the hero picked on the left, then random again.
			this.botHero = this.botHero === "" ? this.hero : "";
			this.refresh();
		});
		button(this.botRow, "LEVEL", new UDim2(0.48, -8, 0, 28), new UDim2(0.52, 0, 0, 36), Color3.fromHex("4a4590"), () => {
			this.botLevel = (this.botLevel + 1) % BOT_LEVELS.size();
			this.refresh();
		});
		const play = button(right, "PLAY", new UDim2(1, -24, 0, 56), new UDim2(0, 12, 1, -66), Color3.fromHex("e0463c"), () =>
			this.onPlay({ mode: this.mode, hero: this.hero, botHero: this.botHero, botLevel: this.botLevel }),
		);
		play.TextSize = 26;
		play.Font = BLACK;

		this.setMode("duel");
		this.setHero(this.hero);
	}

	show(on: boolean) {
		this.gui.Enabled = on;
	}

	private setMode(id: ModeId) {
		this.mode = id;
		for (const [m, b] of this.modeButtons) b.BackgroundColor3 = m === id ? Color3.fromHex("e0463c") : Color3.fromHex("34306a");
		this.refresh();
	}

	private setHero(id: string) {
		this.hero = id;
		for (const [h, b] of this.heroButtons) b.BackgroundColor3 = h === id ? Color3.fromHex("6a5cd8") : Color3.fromHex("2f2b5c");
		this.preview.ClearAllChildren();
		// Keep the picture's own shape inside the 150 x 150 box, feet on the bottom.
		const size = spriteStuds(id);
		const k = 150 / math.max(size.X, size.Y);
		const pic = frame(this.preview, UDim2.fromOffset(size.X * k, size.Y * k), new UDim2(0.5, -(size.X * k) / 2, 1, -(size.Y * k)), PANEL, 1);
		paintSprite(pic, id);
		this.refresh();
	}

	private refresh() {
		const def = heroOf(this.hero);
		const cls = HERO_CLASSES.find((c) => c.id === heroClass(this.hero));
		const skill = (key: string, sk?: { name: string; cooldown: number; desc?: string }) =>
			sk ? `<b>${key} ${sk.name}</b> (${sk.cooldown}s)${sk.desc !== undefined ? `\n${sk.desc}` : ""}\n` : "";
		const mode = MODES.find((m) => m.id === this.mode)!;
		this.info.Text =
			`<font size="18"><b>${def.name}</b></font>  ${stars(def.stars)}\n` +
			`<font color="${cls?.color ?? "#ffffff"}">${cls?.name ?? ""}</font> · ${def.role} · HP ${def.maxHp}\n\n` +
			skill("Q", def.skill) +
			skill("E", def.skill2) +
			`\n<font color="#a8a3d6"><b>${mode.name}</b>: ${mode.blurb}</font>`;
		const bots = this.mode === "duel" || this.mode === "pve";
		this.botRow.Visible = bots;
		this.botLabel.Text = `Bot: ${this.botHero === "" ? "random hero" : heroOf(this.botHero).name} · ${BOT_LEVELS[this.botLevel].name}`;
	}
}

// ------------------------------------------------------------------------- HUD

export class Hud {
	readonly gui = new Instance("ScreenGui");
	private top: TextLabel;
	private banner: TextLabel;
	private hpFill: Frame;
	private hpText: TextLabel;
	private slots: { box: Frame; shade: Frame; label: TextLabel; key: TextLabel }[] = [];
	private ready: TextButton;
	private charge: Frame;
	private chargeFill: Frame;
	private readyState = false;

	constructor(parent: Instance, onLeave: () => void, private send: (kind: string, data?: unknown) => void) {
		this.gui.Name = "RiftbornHud";
		this.gui.ResetOnSpawn = false;
		this.gui.Enabled = false;
		this.gui.Parent = parent;
		this.top = text(this.gui, "", 18, new UDim2(0.5, -300, 0, 6), new UDim2(0, 600, 0, 28), new Color3(1, 1, 1), BLACK);
		this.top.TextStrokeTransparency = 0.4;
		this.banner = text(this.gui, "", 30, new UDim2(0.5, -400, 0.3, 0), new UDim2(0, 800, 0, 80), ACCENT, BLACK);
		this.banner.TextStrokeTransparency = 0.2;
		button(this.gui, "MENU", UDim2.fromOffset(80, 32), new UDim2(0, 10, 0, 6), Color3.fromHex("34306a"), onLeave);

		const bar = frame(this.gui, UDim2.fromOffset(260, 18), new UDim2(0, 16, 1, -36), Color3.fromHex("1f1f2a"));
		new Instance("UICorner", bar).CornerRadius = new UDim(0, 6);
		this.hpFill = frame(bar, UDim2.fromScale(1, 1), UDim2.fromScale(0, 0), Color3.fromHex("4ade80"));
		new Instance("UICorner", this.hpFill).CornerRadius = new UDim(0, 6);
		this.hpText = text(bar, "", 13, UDim2.fromScale(0, 0), UDim2.fromScale(1, 1));
		this.hpText.ZIndex = 2;
		this.hpText.TextStrokeTransparency = 0.3;

		for (let i = 0; i < 3; i++) {
			const box = frame(this.gui, UDim2.fromOffset(84, 46), new UDim2(0, 290 + i * 92, 1, -56), Color3.fromHex("2a2650"), 0.1);
			new Instance("UICorner", box).CornerRadius = new UDim(0, 8);
			const shade = frame(box, UDim2.fromScale(1, 0), UDim2.fromScale(0, 0), new Color3(0, 0, 0), 0.4);
			shade.ZIndex = 2;
			const key = text(box, ["Q", "E", "SPACE"][i], 11, new UDim2(0, 4, 0, 2), new UDim2(1, -8, 0, 12), ACCENT);
			key.TextXAlignment = Enum.TextXAlignment.Left;
			key.ZIndex = 3;
			const label = text(box, "", 11, new UDim2(0, 4, 0, 14), new UDim2(1, -8, 1, -16));
			label.ZIndex = 3;
			label.TextScaled = true;
			this.slots.push({ box, shade, label, key });
		}

		this.charge = frame(this.gui, UDim2.fromOffset(160, 10), new UDim2(0.5, -80, 0.62, 0), Color3.fromHex("1f1f2a"));
		this.chargeFill = frame(this.charge, UDim2.fromScale(0, 1), UDim2.fromScale(0, 0), ACCENT);
		this.charge.Visible = false;

		this.ready = button(this.gui, "READY", UDim2.fromOffset(200, 54), new UDim2(0.5, -100, 0.62, 0), Color3.fromHex("22a35a"), () => {
			this.readyState = !this.readyState;
			this.send("ready", this.readyState);
		});
		this.ready.TextSize = 24;
		this.ready.Visible = false;
	}

	show(on: boolean) {
		this.gui.Enabled = on;
	}

	setCharge(share: number) {
		this.charge.Visible = share > 0;
		this.chargeFill.Size = UDim2.fromScale(share, 1);
	}

	update(snap: Snapshot) {
		const me = snap.players.find((r) => r[P.id] === snap.you);
		const stage = STAGES[snap.stage as StageId]?.name ?? snap.stage;
		let top = stage;
		if (snap.stage === "duel" || snap.stage === "pvp" || snap.stage === "pve") {
			// Ring modes: KOs, first to 3.
			const parts: string[] = [];
			for (const r of snap.players) if ((r[P.owner] as string) === "") parts.push(`${r[P.name]} ${r[P.kos]}`);
			top = `${stage}   ${parts.join("  vs  ")}`;
		} else if (snap.stage === "classic") top = `${stage}   RED ${snap.scoreA} : ${snap.scoreB} BLUE`;
		this.top.Text = top;

		let banner = "";
		if (snap.winner !== "") banner = `${snap.winner} WINS!`;
		else if (snap.notice !== "") banner = snap.notice;
		else if (snap.phase === "select") banner = snap.stage === "pvp" ? "Waiting for an opponent..." : "Waiting for players to get ready...";
		else if (snap.phase === "intermission" && snap.phaseTimer > 0) banner = `Get ready... ${math.ceil(snap.phaseTimer)}`;
		else if (snap.phase === "victory") banner = "VICTORY!";
		else if (snap.phase === "defeat") banner = "DEFEAT";
		if (me && ((me[P.flags] as number) & FLAG.dead) !== 0 && (me[P.respawnIn] as number) > 0) banner = `Back in ${math.ceil(me[P.respawnIn] as number)}...`;
		this.banner.Text = banner;

		const selecting = snap.phase === "select";
		this.ready.Visible = selecting && !!me;
		if (me) {
			this.readyState = ((me[P.flags] as number) & FLAG.ready) !== 0;
			this.ready.Text = this.readyState ? "READY ✓ (tap to cancel)" : "READY";
			this.ready.TextSize = this.readyState ? 16 : 24;
			const hp = me[P.hp] as number;
			const maxHp = math.max(1, me[P.maxHp] as number);
			this.hpFill.Size = UDim2.fromScale(math.clamp(hp / maxHp, 0, 1), 1);
			this.hpText.Text = `${math.ceil(hp)} / ${maxHp}`;
			const def = heroOf(me[P.hero] as string);
			const cds = [
				[def.skill.name, me[P.skillCd] as number, def.skill.cooldown],
				[def.skill2?.name ?? "-", me[P.skill2Cd] as number, def.skill2?.cooldown ?? 1],
				["DASH", me[P.dashCd] as number, DASH_COOLDOWN],
			] as const;
			for (let i = 0; i < 3; i++) {
				const [name, left, total] = cds[i];
				const slot = this.slots[i];
				slot.label.Text = left > 0 ? `${name}\n${string.format("%.1f", left)}` : name;
				slot.shade.Size = UDim2.fromScale(1, total > 0 ? math.clamp(left / total, 0, 1) : 0);
				slot.box.Visible = i !== 1 || def.skill2 !== undefined;
			}
		}
	}
}
