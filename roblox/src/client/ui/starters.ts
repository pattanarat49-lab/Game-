// A new player's starter pick (the web game's unlocks.ts showStarterPicker): every hero is locked at
// first; pick 3 of the 10 offered, then win games for spins to unlock the rest.

import { HERO_CLASSES, heroClass, heroOf } from "shared/gen/game";
import { border, box, button, corner, cssButton, hex, label, make, portrait } from "./kit";
import { showHeroInfo } from "./heroinfo";
import { starsOf, TIERS } from "./spin";

const Z = 22; // over the home screens, under the hero details popup (30)

export class StarterPicker {
	private back: Frame;
	private closed = false;

	constructor(gui: ScreenGui, offer: string[], confirm: (picks: string[]) => void) {
		this.back = box(gui, { Size: UDim2.fromScale(1, 1), BackgroundTransparency: 0, BackgroundColor3: hex("#120b0f"), ZIndex: Z, Active: true, Name: "Starters" });
		const vw = gui.AbsoluteSize.X;
		const vh = gui.AbsoluteSize.Y;
		const w = math.min(vw - 24, 760);
		const cols = vw < 560 ? 4 : 5;
		const gap = 8;
		const cw = (w - (cols - 1) * gap) / cols;
		const ch = cw * 0.72 * (9 / 8) + 52;
		const rows = math.ceil(offer.size() / cols);
		const gridH = rows * ch + (rows - 1) * gap;
		const total = 26 + 40 + gridH + 20 + 50;
		const s = math.min(1, (vh - 20) / total);
		const col = box(this.back, { AnchorPoint: new Vector2(0.5, 0.5), Position: UDim2.fromScale(0.5, 0.5), Size: UDim2.fromOffset(w, total), ZIndex: Z });
		make("UIScale", { Scale: s }, col);
		label(col, "CHOOSE 3 STARTER HEROES", 16, "#ffd23f", { Size: new UDim2(1, 0, 0, 24), ZIndex: Z + 1 });
		label(col, "Every hero is locked at first. Pick 3 of these 10 to start with.\nWin games to earn spins and unlock the rest!", 9, "#c9b8c0", {
			Position: UDim2.fromOffset(0, 28),
			Size: new UDim2(1, 0, 0, 34),
			LineHeight: 1.6,
			ZIndex: Z + 1,
		});
		const grid = box(col, { Position: UDim2.fromOffset(0, 66), Size: new UDim2(1, 0, 0, gridH), ZIndex: Z + 1 });
		make("UIGridLayout", { CellSize: UDim2.fromOffset(cw, ch), CellPadding: UDim2.fromOffset(gap, gap), SortOrder: Enum.SortOrder.LayoutOrder, HorizontalAlignment: Enum.HorizontalAlignment.Center }, grid);
		const picked: string[] = [];
		const cards = new Map<string, { b: TextButton; stroke: UIStroke }>();
		const go = cssButton(col, "START (0/3)", { size: UDim2.fromOffset(240, 46), font: 12, bg: "#2fae6a", border: "#1d7a48", radius: 4 });
		const goHolder = go.Parent as Frame;
		goHolder.AnchorPoint = new Vector2(0.5, 1);
		goHolder.Position = new UDim2(0.5, 0, 1, -2);
		for (const d of goHolder.GetDescendants()) if (d.IsA("GuiObject")) d.ZIndex = Z + 2;
		const refresh = () => {
			for (const [id, c] of cards) {
				const on = picked.includes(id);
				c.stroke.Color = hex(on ? "#7dff8a" : "#3a2e46");
				c.b.BackgroundColor3 = hex(on ? "#173a22" : "#1e1626");
			}
			const ready = picked.size() === 3;
			go.Text = `START (${picked.size()}/3)`;
			go.BackgroundColor3 = hex(ready ? "#2fae6a" : "#3a2e46");
			go.TextTransparency = ready ? 0 : 0.45;
		};
		offer.forEach((id, i) => {
			const hero = heroOf(id);
			const cls = HERO_CLASSES.find((c) => c.id === heroClass(id))!;
			const b = button(grid, "", 1, "#ffffff", { BackgroundColor3: hex("#1e1626"), LayoutOrder: i, ZIndex: Z + 1, Name: id });
			corner(b, 6);
			const stroke = border(b, "#3a2e46", 3);
			const picW = cw * 0.72;
			const pic = box(b, { AnchorPoint: new Vector2(0.5, 0), Position: new UDim2(0.5, 0, 0, 6), Size: UDim2.fromOffset(picW, picW * (9 / 8)), ZIndex: Z + 2 });
			portrait(pic, id, false, true);
			const y = 8 + picW * (9 / 8);
			label(b, hero.name, 8, "#ffffff", { Position: UDim2.fromOffset(4, y), Size: new UDim2(1, -8, 0, 22), LineHeight: 1.3, ZIndex: Z + 2 });
			const stars = starsOf(id);
			label(b, `<font color="${cls.color}">${cls.name.upper()}</font>  <font color="${TIERS[stars].color}">${string.rep("★", stars)}</font>`, 7, "#ffffff", {
				Position: UDim2.fromOffset(4, y + 24),
				Size: new UDim2(1, -8, 0, 14),
				RichText: true,
				ZIndex: Z + 2,
			});
			const info = button(b, "INFO", 7, "#ffffff", { AnchorPoint: new Vector2(1, 0), Position: new UDim2(1, -4, 0, 4), Size: UDim2.fromOffset(38, 16), BackgroundColor3: hex("#3a2e46"), ZIndex: Z + 3 });
			border(info, "#6b5842", 1);
			info.Activated.Connect(() => showHeroInfo(gui, id));
			b.Activated.Connect(() => {
				const at = picked.indexOf(id);
				if (at >= 0) picked.remove(at);
				else if (picked.size() < 3) picked.push(id);
				refresh();
			});
			cards.set(id, { b, stroke });
		});
		go.Activated.Connect(() => {
			if (picked.size() !== 3 || this.closed) return;
			go.Text = "...";
			confirm([...picked]);
		});
		refresh();
	}

	close() {
		if (this.closed) return;
		this.closed = true;
		this.back.Destroy();
	}
}
