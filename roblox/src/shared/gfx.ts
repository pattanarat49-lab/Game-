// A stand-in for Phaser's Graphics, so the web game's effect drawing runs line for line:
// circles, ellipses, rings, lines, rectangles, filled polygons (scanline-filled), arcs, pie
// slices and paths, drawn with pooled Frames on one flat SurfaceGui covering the camera's view.
// Coordinates are world pixels, like the web game's. Call begin() each frame, draw, then end().

/** Studs per world pixel (the same scale as the rest of the Roblox client). */
export const S = 0.1;
/** GUI pixels per world pixel. */
const K = 2;
const MAX_POOL = 1500;
/** Discs wider than this (world px) are drawn in strips. */
const BIG_DISC = 90;

type Pt = { x: number; y: number };

const hexColor = (c: number) => Color3.fromRGB((c >> 16) & 255, (c >> 8) & 255, c & 255);

/** Any NaN or infinite number (the web code divides by zero now and then: Phaser just skips those). */
export function bad(...ns: number[]) {
	for (const n of ns) if (n !== n || n === math.huge || n === -math.huge) return true;
	return false;
}

export class Gfx {
	private part: Part;
	private gui: SurfaceGui;
	private rects: Frame[] = [];
	private rounds: Frame[] = [];
	private rings: Frame[] = [];
	private boxes: Frame[] = [];
	private used = { rect: 0, round: 0, ring: 0, box: 0 };
	private ox = 0;
	private oy = 0;
	private fill = { c: new Color3(1, 1, 1), a: 1 };
	private stroke = { w: 1, c: new Color3(1, 1, 1), a: 1 };
	private paths: Pt[][] = [];
	private closed: boolean[] = [];
	visible = true;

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
		this.used = { rect: 0, round: 0, ring: 0, box: 0 };
		this.beginPath();
	}

	/** Phaser's clear(): everything drawn so far this frame goes. */
	clear() {
		this.used = { rect: 0, round: 0, ring: 0, box: 0 };
		this.beginPath();
		return this;
	}

	end() {
		for (let i = this.used.rect; i < this.rects.size(); i++) this.rects[i].Visible = false;
		for (let i = this.used.round; i < this.rounds.size(); i++) this.rounds[i].Visible = false;
		for (let i = this.used.ring; i < this.rings.size(); i++) this.rings[i].Visible = false;
		for (let i = this.used.box; i < this.boxes.size(); i++) this.boxes[i].Visible = false;
		this.gui.Enabled = this.visible;
	}

	setDepth(_d: number) {
		return this;
	}

	private take(kind: "rect" | "round" | "ring" | "box"): Frame {
		const pool = kind === "rect" ? this.rects : kind === "round" ? this.rounds : kind === "ring" ? this.rings : this.boxes;
		// A cap per layer: past it the last Frame is reused (a huge burst loses detail, not frame rate).
		if (this.used[kind] >= MAX_POOL) this.used[kind] = MAX_POOL - 1;
		const i = this.used[kind]++;
		let f = pool[i];
		if (!f) {
			f = new Instance("Frame");
			f.BorderSizePixel = 0;
			f.AnchorPoint = new Vector2(0.5, 0.5);
			if (kind === "round" || kind === "ring") {
				const c = new Instance("UICorner");
				c.CornerRadius = new UDim(0.5, 0);
				c.Parent = f;
			}
			if (kind === "ring" || kind === "box") {
				f.BackgroundTransparency = 1;
				const s = new Instance("UIStroke");
				s.ApplyStrokeMode = Enum.ApplyStrokeMode.Border;
				// Miter on a rounded Frame fills the corners outside the ring (seen in Studio): rings join round.
				s.LineJoinMode = kind === "box" ? Enum.LineJoinMode.Miter : Enum.LineJoinMode.Round;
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

	fillEllipse(x: number, y: number, w: number, h: number) {
		if (bad(x, y, w, h)) return this;
		if (w <= 0 || h <= 0 || this.fill.a <= 0.01) return this;
		// Big discs as horizontal strips: a big, faint UICorner Frame showed as a square in Studio.
		if (math.max(w, h) > BIG_DISC) {
			const rows = math.clamp(math.ceil(h / 1.5), 12, 160);
			const step = h / rows;
			for (let i = 0; i < rows; i++) {
				const yy = -h / 2 + (i + 0.5) * step;
				const half = (w / 2) * math.sqrt(math.max(0, 1 - (yy / (h / 2)) ** 2));
				if (half > 0.2) this.strip(x - half, y + yy - step / 2, half * 2, y + yy + step / 2);
			}
			return this;
		}
		const f = this.take("round");
		f.BackgroundColor3 = this.fill.c;
		f.BackgroundTransparency = 1 - math.clamp(this.fill.a, 0, 1);
		f.Position = UDim2.fromOffset((x - this.ox) * K, (y - this.oy) * K);
		f.Size = UDim2.fromOffset(w * K, h * K);
		return this;
	}

	fillCircle(x: number, y: number, r: number) {
		return this.fillEllipse(x, y, r * 2, r * 2);
	}

	strokeEllipse(x: number, y: number, w: number, h: number) {
		if (bad(x, y, w, h)) return this;
		if (this.stroke.a <= 0.01 || this.stroke.w <= 0) return this;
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
		if (bad(x1, y1, x2, y2)) return this;
		if (this.stroke.a <= 0.01 || this.stroke.w <= 0) return this;
		const dx = x2 - x1;
		const dy = y2 - y1;
		const len = math.sqrt(dx * dx + dy * dy);
		if (len < 0.01) return this;
		const f = this.take("rect");
		f.BackgroundColor3 = this.stroke.c;
		f.BackgroundTransparency = 1 - math.clamp(this.stroke.a, 0, 1);
		f.Position = UDim2.fromOffset(((x1 + x2) / 2 - this.ox) * K, ((y1 + y2) / 2 - this.oy) * K);
		f.Size = UDim2.fromOffset(len * K + this.stroke.w * K * 0.5, math.max(1, this.stroke.w * K));
		f.Rotation = math.deg(math.atan2(dy, dx));
		return this;
	}

	/** One row of a filled shape, its top and bottom snapped to whole GUI pixels so rows meet without seams or overlap. */
	private strip(x: number, top: number, w: number, bottom: number) {
		const t = math.round((top - this.oy) * K) / K + this.oy;
		const b = math.round((bottom - this.oy) * K) / K + this.oy;
		if (b > t) this.fillRect(x, t, w, b - t);
	}

	fillRect(x: number, y: number, w: number, h: number) {
		if (bad(x, y, w, h)) return this;
		if (this.fill.a <= 0.01) return this;
		if (w < 0) [x, w] = [x + w, -w];
		if (h < 0) [y, h] = [y + h, -h];
		const f = this.take("rect");
		f.BackgroundColor3 = this.fill.c;
		f.BackgroundTransparency = 1 - math.clamp(this.fill.a, 0, 1);
		f.Position = UDim2.fromOffset((x + w / 2 - this.ox) * K, (y + h / 2 - this.oy) * K);
		f.Size = UDim2.fromOffset(w * K, h * K);
		f.Rotation = 0;
		return this;
	}

	strokeRect(x: number, y: number, w: number, h: number) {
		if (bad(x, y, w, h)) return this;
		if (this.stroke.a <= 0.01 || this.stroke.w <= 0) return this;
		const f = this.take("box");
		const s = f.FindFirstChildOfClass("UIStroke")!;
		s.Color = this.stroke.c;
		s.Transparency = 1 - math.clamp(this.stroke.a, 0, 1);
		s.Thickness = this.stroke.w * K;
		f.Position = UDim2.fromOffset((x + w / 2 - this.ox) * K, (y + h / 2 - this.oy) * K);
		f.Size = UDim2.fromOffset(math.abs(w) * K, math.abs(h) * K);
		return this;
	}

	fillRoundedRect(x: number, y: number, w: number, h: number, _r = 20) {
		return this.fillRect(x, y, w, h);
	}

	strokeRoundedRect(x: number, y: number, w: number, h: number, _r = 20) {
		return this.strokeRect(x, y, w, h);
	}

	/** Fills a polygon with horizontal strips (1.5 world px tall). */
	fillPoints(pts: Pt[], _close = true) {
		const n = pts.size();
		if (n < 3 || this.fill.a <= 0.01) return this;
		let y0 = math.huge;
		let y1 = -math.huge;
		for (const p of pts) {
			y0 = math.min(y0, p.y);
			y1 = math.max(y1, p.y);
		}
		// Big shapes get coarser strips so a huge cone stays cheap.
		const STEP = math.max(1.5, (y1 - y0) / 60);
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
				if (w > 0.2) this.strip(xs[i], y - STEP / 2, w, y + STEP / 2);
			}
		}
		return this;
	}

	fillTriangle(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number) {
		return this.fillPoints([{ x: x1, y: y1 }, { x: x2, y: y2 }, { x: x3, y: y3 }]);
	}

	strokeTriangle(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number) {
		return this.strokePoints([{ x: x1, y: y1 }, { x: x2, y: y2 }, { x: x3, y: y3 }], true);
	}

	strokePoints(pts: Pt[], close = false) {
		const n = pts.size();
		for (let i = 0; i < n - (close ? 0 : 1); i++) {
			const a = pts[i];
			const b = pts[(i + 1) % n];
			this.lineBetween(a.x, a.y, b.x, b.y);
		}
		return this;
	}

	beginPath() {
		this.paths = [];
		this.closed = [];
		return this;
	}

	moveTo(x: number, y: number) {
		this.paths.push([{ x, y }]);
		this.closed.push(false);
		return this;
	}

	private current(): Pt[] {
		if (this.paths.size() === 0) {
			this.paths.push([]);
			this.closed.push(false);
		}
		return this.paths[this.paths.size() - 1];
	}

	lineTo(x: number, y: number) {
		this.current().push({ x, y });
		return this;
	}

	/** Phaser's arc: clockwise (growing angles) unless `anticlockwise`. */
	arc(x: number, y: number, r: number, a0: number, a1: number, anticlockwise = false) {
		let span = a1 - a0;
		if (!anticlockwise && span < 0) span += math.pi * 2 * math.ceil(-span / (math.pi * 2));
		if (anticlockwise && span > 0) span -= math.pi * 2 * math.ceil(span / (math.pi * 2));
		const steps = math.clamp(math.ceil((math.abs(span) * r) / 5), 2, 64);
		const path = this.current();
		for (let i = 0; i <= steps; i++) {
			const a = a0 + (span * i) / steps;
			path.push({ x: x + math.cos(a) * r, y: y + math.sin(a) * r });
		}
		return this;
	}

	/** A pie slice, filled by the next fillPath. Like Phaser's, it starts a new path. */
	slice(x: number, y: number, r: number, a0: number, a1: number, anticlockwise = false) {
		this.beginPath();
		this.moveTo(x, y);
		this.arc(x, y, r, a0, a1, anticlockwise);
		this.closePath();
		return this;
	}

	closePath() {
		if (this.closed.size() > 0) this.closed[this.closed.size() - 1] = true;
		return this;
	}

	strokePath() {
		for (let i = 0; i < this.paths.size(); i++) this.strokePoints(this.paths[i], this.closed[i]);
		return this;
	}

	fillPath() {
		for (const p of this.paths) this.fillPoints(p);
		return this;
	}

	destroy() {
		this.part.Destroy();
	}
}
