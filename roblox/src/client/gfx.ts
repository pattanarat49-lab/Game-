// A small stand-in for Phaser's Graphics, so the web game's effect drawing can be ported almost
// line for line: circles, rings, lines, filled polygons (scanline-filled) and pie slices, drawn
// with pooled Frames on one flat, flat SurfaceGui that covers the camera's view.
// Coordinates are world pixels, like the web game's. Call begin() each frame, draw, then end().

import { S } from "./sprites";

/** GUI pixels per world pixel. */
const K = 2;

type Pt = { x: number; y: number };

const hexColor = (c: number) => Color3.fromRGB((c >> 16) & 255, (c >> 8) & 255, c & 255);

export class Gfx {
	private part: Part;
	private gui: SurfaceGui;
	private rects: Frame[] = [];
	private rounds: Frame[] = [];
	private rings: Frame[] = [];
	private used = { rect: 0, round: 0, ring: 0 };
	private ox = 0;
	private oy = 0;
	private fill = { c: new Color3(1, 1, 1), a: 1 };
	private stroke = { w: 1, c: new Color3(1, 1, 1), a: 1 };
	private path: Pt[] = [];

	/** `height`: studs above the floor (higher = drawn over heroes). */
	constructor(parent: Instance, private height = 0.02) {
		const p = new Instance("Part");
		p.Anchored = true;
		p.CanCollide = false;
		p.CanQuery = false;
		p.CanTouch = false;
		p.CastShadow = false;
		p.Transparency = 1;
		p.Name = "Effects";
		p.Parent = parent;
		this.part = p;
		const g = new Instance("SurfaceGui");
		g.Face = Enum.NormalId.Front;
		g.LightInfluence = 0;
		// (AlwaysOnTop GUIs in Workspace do not show in every Studio: the height orders it instead.)
		g.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud;
		g.PixelsPerStud = K / S;
		g.Adornee = p;
		g.Parent = p;
		this.gui = g;
	}

	/** Start a frame of drawing over the world rectangle (x, y, w, h). */
	begin(x: number, y: number, w: number, h: number) {
		this.ox = x;
		this.oy = y;
		this.part.Size = new Vector3(w * S, h * S, 0.05);
		// Lying flat, face up, GUI x east and y south (see ground.ts).
		this.part.CFrame = CFrame.fromMatrix(new Vector3((x + w / 2) * S, this.height, (y + h / 2) * S), new Vector3(-1, 0, 0), new Vector3(0, 0, -1));
		this.used = { rect: 0, round: 0, ring: 0 };
	}

	end() {
		for (let i = this.used.rect; i < this.rects.size(); i++) this.rects[i].Visible = false;
		for (let i = this.used.round; i < this.rounds.size(); i++) this.rounds[i].Visible = false;
		for (let i = this.used.ring; i < this.rings.size(); i++) this.rings[i].Visible = false;
	}

	private take(kind: "rect" | "round" | "ring"): Frame {
		const pool = kind === "rect" ? this.rects : kind === "round" ? this.rounds : this.rings;
		const i = this.used[kind]++;
		let f = pool[i];
		if (!f) {
			f = new Instance("Frame");
			f.BorderSizePixel = 0;
			f.AnchorPoint = new Vector2(0.5, 0.5);
			if (kind !== "rect") {
				const c = new Instance("UICorner");
				c.CornerRadius = new UDim(0.5, 0);
				c.Parent = f;
			}
			if (kind === "ring") {
				f.BackgroundTransparency = 1;
				const s = new Instance("UIStroke");
				s.ApplyStrokeMode = Enum.ApplyStrokeMode.Border;
				s.Parent = f;
			}
			f.Parent = this.gui;
			pool.push(f);
		}
		f.Visible = true;
		return f;
	}

	fillStyle(color: number, alpha = 1) {
		this.fill = { c: hexColor(color), a: alpha };
		return this;
	}

	lineStyle(width: number, color: number, alpha = 1) {
		this.stroke = { w: width, c: hexColor(color), a: alpha };
		return this;
	}

	fillCircle(x: number, y: number, r: number) {
		if (r <= 0 || this.fill.a <= 0.01) return this;
		const f = this.take("round");
		f.BackgroundColor3 = this.fill.c;
		f.BackgroundTransparency = 1 - math.clamp(this.fill.a, 0, 1);
		f.Position = UDim2.fromOffset((x - this.ox) * K, (y - this.oy) * K);
		f.Size = UDim2.fromOffset(r * 2 * K, r * 2 * K);
		return this;
	}

	strokeEllipse(x: number, y: number, w: number, h: number) {
		if (this.stroke.a <= 0.01) return this;
		const f = this.take("ring");
		const s = f.FindFirstChildOfClass("UIStroke")!;
		s.Color = this.stroke.c;
		s.Transparency = 1 - math.clamp(this.stroke.a, 0, 1);
		s.Thickness = this.stroke.w * K;
		f.Position = UDim2.fromOffset((x - this.ox) * K, (y - this.oy) * K);
		f.Size = UDim2.fromOffset(math.max(1, w * K), math.max(1, h * K));
		return this;
	}

	strokeCircle(x: number, y: number, r: number) {
		return r > 0 ? this.strokeEllipse(x, y, r * 2, r * 2) : this;
	}

	lineBetween(x1: number, y1: number, x2: number, y2: number) {
		if (this.stroke.a <= 0.01) return this;
		const dx = x2 - x1;
		const dy = y2 - y1;
		const len = math.sqrt(dx * dx + dy * dy);
		if (len < 0.01) return this;
		const f = this.take("rect");
		f.BackgroundColor3 = this.stroke.c;
		f.BackgroundTransparency = 1 - math.clamp(this.stroke.a, 0, 1);
		f.Position = UDim2.fromOffset(((x1 + x2) / 2 - this.ox) * K, ((y1 + y2) / 2 - this.oy) * K);
		f.Size = UDim2.fromOffset(len * K + this.stroke.w * K * 0.5, this.stroke.w * K);
		f.Rotation = math.deg(math.atan2(dy, dx));
		return this;
	}

	fillRect(x: number, y: number, w: number, h: number) {
		if (this.fill.a <= 0.01) return this;
		const f = this.take("rect");
		f.BackgroundColor3 = this.fill.c;
		f.BackgroundTransparency = 1 - math.clamp(this.fill.a, 0, 1);
		f.Position = UDim2.fromOffset((x + w / 2 - this.ox) * K, (y + h / 2 - this.oy) * K);
		f.Size = UDim2.fromOffset(w * K, h * K);
		f.Rotation = 0;
		return this;
	}

	/** Fills a polygon with horizontal strips (2 world px tall). */
	fillPoints(pts: Pt[], _close = true) {
		const n = pts.size();
		if (n < 3 || this.fill.a <= 0.01) return this;
		let y0 = math.huge;
		let y1 = -math.huge;
		for (const p of pts) {
			y0 = math.min(y0, p.y);
			y1 = math.max(y1, p.y);
		}
		const STEP = 2;
		for (let y = y0 + STEP / 2; y < y1; y += STEP) {
			const xs: number[] = [];
			for (let i = 0; i < n; i++) {
				const a = pts[i];
				const b = pts[(i + 1) % n];
				if ((a.y <= y && b.y > y) || (b.y <= y && a.y > y)) xs.push(a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x));
			}
			xs.sort((p, q) => p < q);
			for (let i = 0; i + 1 < xs.size(); i += 2) {
				const w = xs[i + 1] - xs[i];
				if (w > 0.2) this.fillRect(xs[i], y - STEP / 2, w, STEP);
			}
		}
		return this;
	}

	fillTriangle(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number) {
		return this.fillPoints([{ x: x1, y: y1 }, { x: x2, y: y2 }, { x: x3, y: y3 }]);
	}

	strokePoints(pts: Pt[], close = true) {
		const n = pts.size();
		for (let i = 0; i < n - (close ? 0 : 1); i++) {
			const a = pts[i];
			const b = pts[(i + 1) % n];
			this.lineBetween(a.x, a.y, b.x, b.y);
		}
		return this;
	}

	beginPath() {
		this.path = [];
		return this;
	}

	moveTo(x: number, y: number) {
		this.path.push({ x, y });
		return this;
	}

	lineTo(x: number, y: number) {
		this.path.push({ x, y });
		return this;
	}

	arc(x: number, y: number, r: number, a0: number, a1: number) {
		const steps = math.max(2, math.ceil((math.abs(a1 - a0) * r) / 6));
		for (let i = 0; i <= steps; i++) {
			const a = a0 + ((a1 - a0) * i) / steps;
			this.path.push({ x: x + math.cos(a) * r, y: y + math.sin(a) * r });
		}
		return this;
	}

	/** A pie slice, filled by the next fillPath. */
	slice(x: number, y: number, r: number, a0: number, a1: number) {
		this.path = [{ x, y }];
		this.arc(x, y, r, a0, a1);
		return this;
	}

	strokePath() {
		this.strokePoints(this.path, false);
		return this;
	}

	fillPath() {
		this.fillPoints(this.path);
		return this;
	}

	destroy() {
		this.part.Destroy();
	}
}

