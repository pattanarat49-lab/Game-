// Stage floors drawn like the web game's (the same pictures, from src/shared/grounds.ts):
// one-colour rectangles as Frames on flat SurfaceGuis lying on the ground, cut into chunks so
// no single GUI gets huge. The camera looks straight down, so this reads as the 2D floor.

import { GROUNDS } from "shared/grounds";
import { S } from "./sprites";

/** World pixels per chunk side. */
const CHUNK = 240;
/** Chunks overlap by this much (world px) so no seam line shows where two meet. */
const OVERLAP = 2;

interface Rect {
	x: number;
	y: number;
	w: number;
	h: number;
	c: Color3;
}

function rectsOf(name: string): { rects: Rect[]; w: number; h: number } | undefined {
	const g = GROUNDS[name];
	if (!g) return undefined;
	const palette = g.palette.split(",").map((hex) => Color3.fromHex(hex));
	const rects: Rect[] = [];
	for (const bit of g.rects.split(";")) {
		const [x, y, w, h, c] = bit.split(",").map((v) => tonumber(v, 36) ?? 0);
		rects.push({ x: x * g.px, y: y * g.px, w: w * g.px, h: h * g.px, c: palette[c] });
	}
	return { rects, w: g.w * g.px, h: g.h * g.px };
}

export function hasGround(name: string) {
	return GROUNDS[name] !== undefined;
}

/** Lays the floor `name` with its top-left corner at world pixel (0, 0). */
export function buildGround(name: string, parent: Instance) {
	const data = rectsOf(name);
	if (!data) return;
	for (let cy = 0; cy < data.h; cy += CHUNK) {
		for (let cx = 0; cx < data.w; cx += CHUNK) {
			// This chunk covers [x0, x0 + cw) x [y0, y0 + ch): its own square plus a little of its neighbours'.
			const x0c = math.max(0, cx - OVERLAP);
			const y0c = math.max(0, cy - OVERLAP);
			const cw = math.min(cx + CHUNK + OVERLAP, data.w) - x0c;
			const ch = math.min(cy + CHUNK + OVERLAP, data.h) - y0c;
			// A thin part lying flat, its front face up; GUI x runs east (+X) and y south (+Z).
			const p = new Instance("Part");
			p.Anchored = true;
			p.CanCollide = false;
			p.CanQuery = false;
			p.CanTouch = false;
			p.CastShadow = false;
			p.Transparency = 1;
			p.Size = new Vector3(cw * S, ch * S, 0.1);
			p.CFrame = CFrame.fromMatrix(new Vector3((x0c + cw / 2) * S, -0.06 - (cx / CHUNK + cy / CHUNK) * 0.002, (y0c + ch / 2) * S), new Vector3(-1, 0, 0), new Vector3(0, 0, -1));
			const gui = new Instance("SurfaceGui");
			gui.Face = Enum.NormalId.Front;
			gui.LightInfluence = 0;
			gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud;
			gui.PixelsPerStud = 20;
			gui.ClipsDescendants = true;
			gui.Adornee = p;
			for (const r of data.rects) {
				// The part of the rectangle inside this chunk.
				const x0 = math.max(r.x, x0c);
				const y0 = math.max(r.y, y0c);
				const x1 = math.min(r.x + r.w, x0c + cw);
				const y1 = math.min(r.y + r.h, y0c + ch);
				if (x1 <= x0 || y1 <= y0) continue;
				const f = new Instance("Frame");
				f.BorderSizePixel = 0;
				f.BackgroundColor3 = r.c;
				f.Position = UDim2.fromScale((x0 - x0c) / cw, (y0 - y0c) / ch);
				// A hair bigger so no seams show between neighbours.
				f.Size = new UDim2((x1 - x0) / cw, 1, (y1 - y0) / ch, 1);
				f.Parent = gui;
			}
			gui.Parent = p;
			p.Parent = parent;
		}
	}
}
