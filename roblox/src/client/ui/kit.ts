// Small helpers for building the web game's DOM screens out of Roblox GUI objects.
// Sizes are CSS pixels: a Roblox GUI pixel is about one CSS pixel on PCs and phones alike,
// so the web game's numbers (font sizes, paddings, borders) carry over as they are.

import { HERO_RECTS, MAP_RECTS } from "shared/uiatlas";
import { SPRITES } from "shared/sprites";
import { paintSprite } from "../sprites";
import { ASSETS } from "./assets";

/** "Press Start 2P", the web game's font (Roblox calls it Arcade). */
export const PIXEL = Enum.Font.Arcade;
/** Roblox's Arcade glyphs are 0.55 em wide where Press Start 2P's are 1 em: a CSS font-size of n px is
 *  TextSize n * PX here (and CSS line-height L is LineHeight L / PX). label() and button() do this. */
export const PX = 1 / 0.55;
function cssText<T extends TextLabel | TextButton | TextBox>(o: T, lineHeightSet: boolean): T {
	if (o.Font === PIXEL) {
		o.TextSize = o.TextSize * PX;
		o.LineHeight = (lineHeightSet ? o.LineHeight : 1.15) / PX;
	}
	return o;
}

export const hex = (h: string) => Color3.fromHex(h.gsub("#", "")[0].sub(1, 6));

type Props<T extends Instance> = Partial<WritableInstanceProperties<T>>;

export function make<K extends keyof CreatableInstances>(cls: K, props: Props<CreatableInstances[K]>, parent?: Instance): CreatableInstances[K] {
	const o = new Instance(cls);
	for (const [k, v] of pairs(props as object)) (o as unknown as Record<string, unknown>)[k as string] = v;
	if (o.IsA("GuiObject")) o.BorderSizePixel = 0;
	if (parent) o.Parent = parent;
	return o;
}

export function box(parent: Instance, props: Props<Frame> = {}): Frame {
	return make("Frame", { BackgroundTransparency: 1, ...props }, parent);
}

export function label(parent: Instance, text: string, size: number, color = "#ffffff", props: Props<TextLabel> = {}): TextLabel {
	const o = make("TextLabel", { BackgroundTransparency: 1, Text: text, TextSize: size, Font: PIXEL, TextColor3: hex(color), TextWrapped: true, ...props });
	cssText(o, props.LineHeight !== undefined);
	o.Parent = parent;
	return o;
}

export function button(parent: Instance, text: string, size: number, color = "#ffffff", props: Props<TextButton> = {}): TextButton {
	const o = make("TextButton", { Text: text, TextSize: size, Font: PIXEL, TextColor3: hex(color), AutoButtonColor: false, TextWrapped: true, ...props });
	cssText(o, props.LineHeight !== undefined);
	o.Parent = parent;
	return o;
}

/** A CSS border (UIStroke inside the box's edge, like box-sizing: border-box). */
export function border(o: GuiObject, color: string, width: number, transparency = 0): UIStroke {
	const s = make("UIStroke", { Color: hex(color), Thickness: width, Transparency: transparency, ApplyStrokeMode: Enum.ApplyStrokeMode.Border, LineJoinMode: Enum.LineJoinMode.Round }, o);
	return s;
}

export function corner(o: GuiObject, px: number) {
	make("UICorner", { CornerRadius: new UDim(0, px) }, o);
}

export function pad(o: GuiObject, top: number, right = top, bottom = top, left = right) {
	make("UIPadding", { PaddingTop: new UDim(0, top), PaddingRight: new UDim(0, right), PaddingBottom: new UDim(0, bottom), PaddingLeft: new UDim(0, left) }, o);
}

export function list(o: GuiObject, gap: number, horizontal = false, align: "start" | "center" = "start"): UIListLayout {
	return make(
		"UIListLayout",
		{
			Padding: new UDim(0, gap),
			FillDirection: horizontal ? Enum.FillDirection.Horizontal : Enum.FillDirection.Vertical,
			SortOrder: Enum.SortOrder.LayoutOrder,
			HorizontalAlignment: align === "center" ? Enum.HorizontalAlignment.Center : Enum.HorizontalAlignment.Left,
			VerticalAlignment: horizontal && align === "center" ? Enum.VerticalAlignment.Center : Enum.VerticalAlignment.Top,
		},
		o,
	);
}

/** CSS text-shadow "dx dy 0 color": a copy of the text just behind it (a sibling, drawn first). */
export function shadow(t: TextLabel | TextButton, dx: number, dy: number, color: string): TextLabel {
	const s = make("TextLabel", {
		BackgroundTransparency: 1,
		Font: t.Font,
		TextColor3: hex(color),
		Name: "Shadow",
		Active: false,
	});
	const sync = () => {
		s.Text = t.Text;
		s.TextSize = t.TextSize;
		s.TextWrapped = t.TextWrapped;
		s.TextXAlignment = t.TextXAlignment;
		s.TextYAlignment = t.TextYAlignment;
		s.RichText = t.RichText;
		s.TextTruncate = t.TextTruncate;
		s.LineHeight = t.LineHeight;
		s.Size = t.Size;
		s.AnchorPoint = t.AnchorPoint;
		s.Position = t.Position.add(UDim2.fromOffset(dx, dy));
		s.Visible = t.Visible;
		s.ZIndex = t.ZIndex - 1;
		s.LayoutOrder = t.LayoutOrder;
		s.TextTransparency = t.TextTransparency;
	};
	sync();
	for (const p of ["Text", "Visible", "Position", "Size", "TextSize", "TextTransparency"] as const) t.GetPropertyChangedSignal(p).Connect(sync);
	// (Not for labels inside a UIListLayout: the copy would take a slot of its own.)
	s.Parent = t.Parent;
	return s;
}

/** The bronze 9-sliced frame (frame-dark / frame-light.png, `border-image: 18 fill / <w>px`). */
export function frame9(parent: GuiObject, light = false, width = 18): ImageLabel | Frame {
	const id = light ? ASSETS.frameLight : ASSETS.frameDark;
	if (id === "") {
		// Not uploaded yet: a dark panel with a bronze rim.
		const f = box(parent, { Size: UDim2.fromScale(1, 1), BackgroundTransparency: 0, BackgroundColor3: hex(light ? "#f0d9a8" : "#1a0e08"), ZIndex: parent.ZIndex });
		border(f, "#c9932e", math.max(2, width / 4));
		corner(f, 4);
		return f;
	}
	return make(
		"ImageLabel",
		{
			BackgroundTransparency: 1,
			Image: id,
			ScaleType: Enum.ScaleType.Slice,
			SliceCenter: new Rect(18, 18, 78, 78),
			SliceScale: width / 18,
			ResampleMode: Enum.ResamplerMode.Pixelated,
			Size: UDim2.fromScale(1, 1),
			ZIndex: parent.ZIndex,
			Name: "Frame9",
		},
		parent,
	);
}

/**
 * A hero's portrait as the web game shows it (its 8:9 canvas, feet on the bottom), filling `parent`'s width.
 * `fitHeight`: fill the height instead (CSS `height: 100%`).
 */
/**
 * Heroes whose picture changed after the uploaded atlas was made: their portrait is drawn from the
 * in-game picture (Frames) so it matches, until a new atlas is uploaded.
 */
const NEW_PICTURES = new Set(["piarre", "joyboy", "sukuna"]);

export function portrait(parent: GuiObject, hero: string, mirrored = false, fitHeight = false): GuiObject {
	const fresh = NEW_PICTURES.has(hero) && SPRITES[hero] !== undefined;
	const r = fresh ? undefined : HERO_RECTS[hero];
	const aspect = r ? r[2] / r[3] : fresh ? SPRITES[hero].w / SPRITES[hero].h : 8 / 9;
	// The biggest 8:9 box that fits the parent, feet on its bottom edge (`fitHeight` is the same thing:
	// callers size the parent to the picture's shape either way).
	const holder = box(parent, { Size: UDim2.fromScale(1, 1), AnchorPoint: new Vector2(0.5, 1), Position: UDim2.fromScale(0.5, 1), ZIndex: parent.ZIndex, Name: "Portrait" });
	make("UIAspectRatioConstraint", { AspectRatio: aspect, AspectType: Enum.AspectType.FitWithinMaxSize, DominantAxis: fitHeight ? Enum.DominantAxis.Height : Enum.DominantAxis.Width }, holder);
	if (ASSETS.atlas !== "" && r) {
		make(
			"ImageLabel",
			{
				BackgroundTransparency: 1,
				Image: ASSETS.atlas,
				ImageRectOffset: new Vector2(mirrored ? r[0] + r[2] : r[0], r[1]),
				ImageRectSize: new Vector2(mirrored ? -r[2] : r[2], r[3]),
				ResampleMode: Enum.ResamplerMode.Pixelated,
				Size: UDim2.fromScale(1, 1),
				ZIndex: parent.ZIndex,
			},
			holder,
		);
	} else if (fresh) {
		paintSprite(holder, hero, mirrored);
	} else {
		// No atlas yet: the Frame-drawn sprite (the same picture, without the canvas padding).
		const inner = box(holder, { Size: UDim2.fromScale(0.75, 0.75), AnchorPoint: new Vector2(0.5, 1), Position: UDim2.fromScale(0.5, 1), ZIndex: parent.ZIndex });
		paintSprite(inner, hero, mirrored);
	}
	return holder;
}

/** A Classic 3v3 map thumbnail (drawMapThumb(map, 2)), `h` pixels tall. */
export function mapThumb(parent: GuiObject, map: number, h: number): GuiObject {
	const r = MAP_RECTS[map] ?? [0, 0, 42, 66];
	const w = math.floor((h * r[2]) / r[3]);
	if (ASSETS.atlas === "") return box(parent, { Size: UDim2.fromOffset(w, h), BackgroundTransparency: 0, BackgroundColor3: hex("#3a6a3a") });
	return make(
		"ImageLabel",
		{
			BackgroundTransparency: 1,
			Image: ASSETS.atlas,
			ImageRectOffset: new Vector2(r[0], r[1]),
			ImageRectSize: new Vector2(r[2], r[3]),
			ResampleMode: Enum.ResamplerMode.Pixelated,
			Size: UDim2.fromOffset(w, h),
		},
		parent,
	);
}

/** Hover: a bright edge, like the web's :hover border colours. */
export function hover(b: GuiButton, on: () => void, off: () => void) {
	b.MouseEnter.Connect(on);
	b.MouseLeave.Connect(off);
}

/** A ScrollingFrame that grows with its content (CSS overflow-y: auto). */
export function scroller(parent: Instance, props: Props<ScrollingFrame> = {}): ScrollingFrame {
	return make(
		"ScrollingFrame",
		{
			BackgroundTransparency: 1,
			ScrollBarThickness: 6,
			ScrollBarImageColor3: hex("#5a6aa0"),
			AutomaticCanvasSize: Enum.AutomaticSize.Y,
			CanvasSize: UDim2.fromScale(0, 0),
			ScrollingDirection: Enum.ScrollingDirection.Y,
			ElasticBehavior: Enum.ElasticBehavior.Never,
			...props,
		},
		parent,
	);
}

/** The page's plain button look: `border: 3px solid`, `box-shadow: 4px 4px 0 #1a0f14` (a dark copy behind). */
export function cssButton(
	parent: Instance,
	text: string,
	o: { size: UDim2; font: number; bg: string; color?: string; border?: string; borderW?: number; radius?: number; shadow?: number; shadowColor?: string; layout?: number },
): TextButton {
	const holder = box(parent, { Size: o.size, LayoutOrder: o.layout ?? 0, Name: text });
	const sh = o.shadow ?? 4;
	if (sh > 0) {
		const s = box(holder, { Size: UDim2.fromScale(1, 1), Position: UDim2.fromOffset(sh, sh), BackgroundTransparency: 0, BackgroundColor3: hex(o.shadowColor ?? "#1a0f14") });
		if (o.radius) corner(s, o.radius);
	}
	const b = button(holder, text, o.font, o.color ?? "#ffffff", { Size: UDim2.fromScale(1, 1), BackgroundColor3: hex(o.bg) });
	if (o.radius) corner(b, o.radius);
	if ((o.borderW ?? 3) > 0) border(b, o.border ?? "#1a0f14", o.borderW ?? 3);
	b.MouseButton1Down.Connect(() => (b.Position = UDim2.fromOffset(sh / 2, sh / 2)));
	b.MouseButton1Up.Connect(() => (b.Position = UDim2.fromOffset(0, 0)));
	b.MouseLeave.Connect(() => (b.Position = UDim2.fromOffset(0, 0)));
	return b;
}

/** Text width in pixels at a size (Press Start 2P is monospaced: every glyph is one em wide). */
export const textW = (s: string, size: number) => ((utf8.len(s)[0] as number | undefined) ?? s.size()) * size;
