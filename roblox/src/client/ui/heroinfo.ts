// The web game's hero details popup (client/src/heroInfo.ts): picture, stars, class, HP, the four
// 1-10 ratings, the basic attack and both skills with their real numbers. The text itself comes
// from the web page word for word (shared/heroinfo.ts, made by tools/render-ui.mjs).

import { isBlue } from "shared/market";
import { HERO_CLASSES, heroClass, heroOf } from "shared/gen/game";
import { HERO_INFO } from "shared/heroinfo";
import { border, box, button, corner, hex, label, list, make, pad, portrait, PX, scroller } from "./kit";

export interface HeroInfoAction {
	label: string;
	/** Shown as already done (gold). */
	on?: boolean;
	/** Why it can't be pressed. */
	note?: string;
	click?: () => void;
}

let open: GuiObject | undefined;

export function showHeroInfo(gui: Instance, id: string, action?: HeroInfoAction) {
	const hero = heroOf(id);
	const info = HERO_INFO[id];
	if (!info) return;
	open?.Destroy();
	const cls = HERO_CLASSES.find((c) => c.id === heroClass(id))!;
	// .hi-back: the dimmed page; a click outside the box closes it.
	const back = make("TextButton", { Text: "", AutoButtonColor: false, Size: UDim2.fromScale(1, 1), BackgroundColor3: hex("#080408"), BackgroundTransparency: 0.25, ZIndex: 30 }, gui);
	open = back;
	const close = () => {
		back.Destroy();
		if (open === back) open = undefined;
	};
	back.Activated.Connect(close);
	const vw = (gui as ScreenGui).AbsoluteSize.X;
	const vh = (gui as ScreenGui).AbsoluteSize.Y;
	const w = math.min(460, vw - 32);
	// box-shadow: 6px 6px 0 #1a0f14
	const holder = box(back, { AnchorPoint: new Vector2(0.5, 0.5), Position: UDim2.fromScale(0.5, 0.5), Size: UDim2.fromOffset(w, 100), ZIndex: 31 });
	box(holder, { Size: UDim2.fromScale(1, 1), Position: UDim2.fromOffset(6, 6), BackgroundTransparency: 0, BackgroundColor3: hex("#1a0f14"), ZIndex: 31 });
	const boxEl = scroller(holder, { Size: UDim2.fromScale(1, 1), BackgroundTransparency: 0, BackgroundColor3: hex("#241a20"), ZIndex: 32, Active: true });
	border(boxEl, "#ffd23f", 3);
	pad(boxEl, 16 + 3, 16 + 3);
	list(boxEl, 0);
	let order = 0;
	const T = 10; // font-size
	const LH = 1.7;
	const row = (h: number) => box(boxEl, { Size: new UDim2(1, 0, 0, h), LayoutOrder: order++, ZIndex: 33 });
	const text = (parent: Instance, s: string, color: string, props: Partial<WritableInstanceProperties<TextLabel>> = {}) =>
		label(parent, s, T, color, {
			Size: new UDim2(1, 0, 0, 0),
			AutomaticSize: Enum.AutomaticSize.Y,
			TextXAlignment: Enum.TextXAlignment.Left,
			LineHeight: LH,
			ZIndex: 33,
			...props,
		});
	const gap = (h: number) => row(h);

	// .hi-head: 72px picture, then name / stars / class + role / HP.
	const head = row(76);
	const pic = box(head, { Size: UDim2.fromOffset(72, 72), Position: UDim2.fromOffset(0, 2), ZIndex: 33 });
	const stretched = box(pic, { Size: UDim2.fromScale(1, 1), ZIndex: 33 });
	portrait(stretched, id).Size = UDim2.fromScale(1, 1); // the canvas is drawn 72 x 72 (CSS), a little squeezed
	(stretched.FindFirstChildWhichIsA("UIAspectRatioConstraint", true) as UIAspectRatioConstraint | undefined)?.Destroy();
	const right = box(head, { Position: UDim2.fromOffset(84, 0), Size: new UDim2(1, -84, 1, 0), ZIndex: 33 });
	list(right, 0).VerticalAlignment = Enum.VerticalAlignment.Center;
	text(right, hero.name, "#ffd23f", { TextSize: 13, LayoutOrder: 1 });
	const stars = math.min(5, hero.stars);
	// SECRET heroes (Roblox MARKET): one red star.
	const starRow = isBlue(id) ? `<font color="#ff3030">★</font> <font color="#ff3030">SECRET</font>` : `${string.rep("★", stars)}<font transparency="0.7">${string.rep("★", math.max(0, 5 - stars))}</font>`;
	text(right, starRow, "#ffffff", { RichText: true, LayoutOrder: 2 });
	const clsRow = box(right, { Size: new UDim2(1, 0, 0, 17), LayoutOrder: 3, ZIndex: 33 });
	list(clsRow, 6, true, "center");
	label(clsRow, cls.name, T, "#1a0f14", { Size: UDim2.fromOffset(cls.name.size() * T + 8, 14), BackgroundTransparency: 0, BackgroundColor3: hex(cls.color), LayoutOrder: 1, ZIndex: 34 });
	label(clsRow, info.role, T, "#ffffff", { Size: UDim2.fromOffset(0, 17), AutomaticSize: Enum.AutomaticSize.X, LayoutOrder: 2, ZIndex: 34, TextWrapped: false });
	text(right, info.hp, "#ffffff", { LayoutOrder: 4 });

	// .hi-stats: HP / DMG / SPD / RANGE, 4 columns.
	gap(8);
	const stats = row(40);
	make("UIGridLayout", { CellSize: new UDim2(0.25, -5, 1, 0), CellPadding: UDim2.fromOffset(6, 0), SortOrder: Enum.SortOrder.LayoutOrder }, stats);
	["HP", "DMG", "SPD", "RANGE"].forEach((k, i) => {
		const c = box(stats, { BackgroundTransparency: 0, BackgroundColor3: hex("#1a0f14"), LayoutOrder: i, ZIndex: 33 });
		label(c, k, T, "#ffffff", { Size: new UDim2(1, 0, 0, 17), Position: UDim2.fromOffset(0, 4), ZIndex: 34 });
		label(c, tostring(info.stats[i] ?? 0), 12, "#ffd23f", { Size: new UDim2(1, 0, 0, 17), Position: UDim2.fromOffset(0, 20), ZIndex: 34 });
	});
	gap(12);

	// BASIC ATTACK, SKILLS.
	text(boxEl, "BASIC ATTACK", "#ffb070", { LayoutOrder: order++ });
	text(boxEl, info.basicText, "#e8dde2", { LayoutOrder: order++ });
	text(boxEl, info.basicNum, "#7fe0ff", { LayoutOrder: order++ });
	gap(8);
	text(boxEl, "SKILLS", "#ffb070", { LayoutOrder: order++ });
	for (const sk of info.skills) {
		gap(8);
		const s = box(boxEl, { Size: new UDim2(1, 0, 0, 0), AutomaticSize: Enum.AutomaticSize.Y, BackgroundTransparency: 0, BackgroundColor3: hex("#1a0f14"), LayoutOrder: order++, ZIndex: 33 });
		pad(s, 8);
		const key = label(s, sk.key, 12, "#ffd23f", { Size: UDim2.fromOffset(28, 28), ZIndex: 34 });
		border(key, "#ffd23f", 2);
		const body = box(s, { Position: UDim2.fromOffset(40, 0), Size: new UDim2(1, -40, 0, 0), AutomaticSize: Enum.AutomaticSize.Y, ZIndex: 34 });
		list(body, 0);
		text(body, `${sk.name} <font color="#a0a0b0" size="${math.round(9 * PX)}"> ${sk.cd}</font>`, "#ffd23f", { RichText: true, LayoutOrder: 1, ZIndex: 34 });
		text(body, sk.text, "#e8dde2", { LayoutOrder: 2, ZIndex: 34 });
		if (sk.num !== "") text(body, sk.num, "#7fe0ff", { LayoutOrder: 3, ZIndex: 34 });
	}

	if (action) {
		gap(12);
		const b = button(boxEl, action.label, 11, action.on ? "#1a1220" : "#ffffff", {
			Size: new UDim2(1, 0, 0, 38),
			BackgroundColor3: hex(action.on ? "#ffd23f" : "#e8487a"),
			LayoutOrder: order++,
			ZIndex: 33,
		});
		corner(b, 4);
		border(b, action.on ? "#b8901a" : "#a82a52", 2);
		if (!action.click && !action.on) {
			b.BackgroundColor3 = hex("#3a2e46");
			b.TextColor3 = hex("#9a8aa8");
		}
		b.Activated.Connect(() => {
			if (!action.click) return;
			action.click();
			close();
		});
		if (action.note !== undefined) {
			gap(6);
			label(boxEl, action.note, 8, "#c9b8c0", { Size: new UDim2(1, 0, 0, 0), AutomaticSize: Enum.AutomaticSize.Y, LayoutOrder: order++, ZIndex: 33 });
		}
	}

	// CLOSE, top right.
	const cb = button(holder, "CLOSE", 10, "#ffffff", { AnchorPoint: new Vector2(1, 0), Position: new UDim2(1, -8, 0, 8), Size: UDim2.fromOffset(70, 24), BackgroundColor3: hex("#3a2418"), ZIndex: 40 });
	border(cb, "#ffd23f", 2);
	cb.Activated.Connect(close);

	// max-height: 90vh; the box is as tall as its content up to that.
	const layout = boxEl.FindFirstChildOfClass("UIListLayout")!;
	const fit = () => (holder.Size = UDim2.fromOffset(w, math.min(vh * 0.9, layout.AbsoluteContentSize.Y + 38)));
	layout.GetPropertyChangedSignal("AbsoluteContentSize").Connect(fit);
	fit();
	corner; // (no rounded corners on the box: the web's is square)
}
