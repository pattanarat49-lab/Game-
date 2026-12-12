// Stage maps built from parts (user request 2026-12-11: "cleaner, so you can clearly tell what is what,
// but with depth, not stiff or too flat"). One calm floor colour with soft large checks, and every kind of
// block in its own shape and colour: stone walls stand tall with a lit top edge and a dark front face,
// crates are separate boxes with a lighter lid, fences are rails on posts, tall grass is a thick patch of blades,
// water sits low with a pale shore line. Walls, crates, fences and trees cast real shadows.
// The game's 2D world (x right, y down, in pixels) maps to studs as (x * S, height, y * S).

import { BLOCK, ClassicMap, MapPad, MapTheme, PAD_RADIUS, T_BUSH, T_CRATE, T_FENCE, T_FLOOR, T_WALL, T_WATER } from "shared/gen/maps";
import {
	D_DOOR, D_FLOOR, D_POOL, D_STAIRS, D_WALK, DungeonMap,
	L_BRIDGE, L_CLIFF, L_DEEP, L_FALL, L_FARM, L_FLOWERS, L_GRASS, L_GRASS2, L_MOUNTAIN, L_PATH, L_PLAZA, L_RUIN, L_SAND, L_SNOW, L_WATER,
	OpenMap,
} from "shared/gen/world";
import { Workspace } from "@rbxts/services";
import { S } from "./sprites";

const B = BLOCK * S; // one block in studs

const hex = (h: string) => Color3.fromHex(h.gsub("#", "")[0]);
const mix = (a: Color3, b: Color3, t: number) => a.Lerp(b, t);
const darker = (c: Color3, t: number) => c.Lerp(new Color3(0, 0, 0), t);
const lighter = (c: Color3, t: number) => c.Lerp(new Color3(1, 1, 1), t);

let built = 0;
function part(parent: Instance, size: Vector3, pos: Vector3, color: Color3, opts: { shadow?: boolean; shape?: Enum.PartType; transparency?: number; material?: Enum.Material; cf?: CFrame; wedge?: boolean } = {}): BasePart {
	// The stage changed while this map was being built (its folder is gone): stop here for good.
	if (parent.Parent === undefined) coroutine.yield();
	const p: Part | WedgePart = opts.wedge ? new Instance("WedgePart") : new Instance("Part");
	p.Anchored = true;
	p.CanCollide = false;
	p.CanQuery = false;
	p.CanTouch = false;
	p.CastShadow = opts.shadow ?? false;
	p.TopSurface = Enum.SurfaceType.Smooth;
	p.BottomSurface = Enum.SurfaceType.Smooth;
	p.Material = opts.material ?? Enum.Material.SmoothPlastic;
	if (opts.shape && p.IsA("Part")) p.Shape = opts.shape;
	p.Size = size;
	p.CFrame = opts.cf ?? new CFrame(pos);
	p.Color = color;
	p.Transparency = opts.transparency ?? 0;
	p.Parent = parent;
	// Building a big map in one go can run past the script time limit: breathe now and then.
	if (++built % 400 === 0) task.wait();
	return p;
}

/** Studs position of world pixel (x, y) at height h. */
const at = (x: number, y: number, h: number) => new Vector3(x * S, h, y * S);

interface Grid {
	cols: number;
	rows: number;
	ox: number;
	oy: number;
	tile: (c: number, r: number) => number;
}

function gridOf(m: ClassicMap): Grid {
	return {
		cols: m.cols,
		rows: m.rows,
		ox: m.ox,
		oy: m.oy,
		tile: (c, r) => (c < 0 || r < 0 || c >= m.cols || r >= m.rows ? -1 : m.tiles[r * m.cols + c]),
	};
}

/** Runs of neighbouring blocks in a row that `key` puts together (undefined = skip). */
function runs<K>(g: Grid, key: (c: number, r: number) => K | undefined, each: (r: number, c0: number, len: number, k: K) => void) {
	for (let r = 0; r < g.rows; r++) {
		let c = 0;
		while (c < g.cols) {
			const k = key(c, r);
			let len = 1;
			while (c + len < g.cols && key(c + len, r) === k) len++;
			if (k !== undefined) each(r, c, len, k);
			c += len;
		}
	}
}

/** Centre (world px) of a run of `len` blocks from column c0 in row r. */
const runMid = (g: Grid, r: number, c0: number, len: number) => [g.ox + (c0 + len / 2) * BLOCK, g.oy + (r + 0.5) * BLOCK] as const;

const FLOOR_Y = 0; // top of the floor

const STRAND_SEGS = 3;
interface Strand {
	parts: BasePart[];
	x: number;
	y: number;
	/** Direction (0 = up the screen), curve, length (px), height (studs). */
	a: number;
	bend: number;
	l: number;
	h: number;
	phase: number;
	/** Bent aside by a hero walking through (-1..1), eases back. */
	push: number;
}
/** Every grass strand of the current map, moved by swayGrass. */
let strands: Strand[] = [];
let swayFrame = 0;

/** Lays a strand's segments along its curve, swayed by `sway` (radians at the tip). */
function placeStrand(sw: Strand, sway: number, out?: [BasePart[], CFrame[]]) {
	const seg = sw.l / STRAND_SEGS;
	let x = sw.x;
	let y = sw.y;
	for (let k = 0; k < STRAND_SEGS; k++) {
		const f = (k + 0.5) / STRAND_SEGS;
		const a = sw.a + (sw.bend + sway + sw.push * 0.9) * f;
		const dx = math.sin(a) * seg;
		const dy = -math.cos(a) * seg;
		const cf = new CFrame(new Vector3((x + dx / 2) * S, sw.h + k * 0.004, (y + dy / 2) * S)).mul(CFrame.Angles(0, -a, 0));
		if (out) {
			out[0].push(sw.parts[k]);
			out[1].push(cf);
		} else sw.parts[k].CFrame = cf;
		x += dx;
		y += dy;
	}
}

/**
 * Every frame: the grass waves in the wind (a slow wave rolling across the field) and bends away from
 * heroes walking through it. Only strands inside `view` (x, y, w, h in world px) are moved.
 */
export function swayGrass(time: number, dt: number, view: [number, number, number, number], heroes: Vector2[]) {
	if (strands.size() === 0 || Workspace.GetAttribute("GrassSway") === false) return;
	// A third of the strands each frame (each one moves 20 times a second at 60 fps): a third of the cost.
	swayFrame++;
	if (strands[0].parts[0].Parent === undefined) {
		strands = [];
		return;
	}
	const [vx, vy, vw, vh] = view;
	const parts: BasePart[] = [];
	const cfs: CFrame[] = [];
	dt *= 3;
	const ease = math.min(1, dt * 4);
	for (let i = swayFrame % 3; i < strands.size(); i += 3) {
		const sw = strands[i];
		if (sw.x < vx - 30 || sw.x > vx + vw + 30 || sw.y < vy - 30 || sw.y > vy + vh + 30) continue;
		let want = 0;
		for (const h of heroes) {
			const dx = sw.x - h.X;
			const dy = sw.y - h.Y;
			if (math.abs(dx) < 16 && dy > -22 && dy < 12) want = math.clamp(dx / 8, -1, 1) || 0.5;
		}
		sw.push += (want - sw.push) * (want !== 0 ? math.min(1, dt * 12) : ease);
		const wind = math.sin(time * 1.7 + sw.phase) * 0.22 + math.sin(time * 3.1 + sw.phase * 1.7) * 0.07;
		placeStrand(sw, wind, [parts, cfs]);
	}
	if (parts.size() > 0) Workspace.BulkMoveTo(parts, cfs, Enum.BulkMoveMode.FireCFrameChanged);
}

/**
 * The solid and see-through blocks of a tile map: walls, crates, fences, tall grass, water.
 * `solidColor` lets the Open World / dungeon pick colours per block (cliffs, ruins) instead of the theme's.
 */
function blocks(parent: Instance, g: Grid, th: MapTheme, wallColor?: (c: number, r: number) => [Color3, Color3] | false) {
	strands = [];
	const wall = hex(th.wall);
	const wallTop = hex(th.wallTop);
	const crate = hex(th.crate);
	const crateTop = hex(th.crateTop);
	const fenceTop = hex(th.fenceTop);
	const fence = hex(th.fence);
	const bush = hex(th.bush);
	const bushDark = hex(th.bushDark);
	const water = hex(th.water);
	const waterLight = hex(th.waterLight);
	const t = g.tile;

	// --- water: a low, calm sheet, a shade darker in the middle, a pale line along the shore.
	runs(g, (c, r) => (t(c, r) === T_WATER ? 1 : undefined), (r, c0, len) => {
		const [x, y] = runMid(g, r, c0, len);
		part(parent, new Vector3(len * B, 0.1, B), at(x, y, FLOOR_Y + 0.02), water);
	});
	for (let r = 0; r < g.rows; r++)
		for (let c = 0; c < g.cols; c++) {
			if (t(c, r) !== T_WATER) continue;
			const x0 = g.ox + c * BLOCK;
			const y0 = g.oy + r * BLOCK;
			const edge = 0.14 * B;
			// shore lines on the sides that touch land
			if (t(c, r - 1) !== T_WATER && t(c, r - 1) !== -1) part(parent, new Vector3(B, 0.11, edge), at(x0 + BLOCK / 2, y0 + edge / S / 2, FLOOR_Y + 0.03), waterLight);
			if (t(c, r + 1) !== T_WATER && t(c, r + 1) !== -1) part(parent, new Vector3(B, 0.11, edge), at(x0 + BLOCK / 2, y0 + BLOCK - edge / S / 2, FLOOR_Y + 0.03), waterLight);
			if (t(c - 1, r) !== T_WATER && t(c - 1, r) !== -1) part(parent, new Vector3(edge, 0.11, B), at(x0 + edge / S / 2, y0 + BLOCK / 2, FLOOR_Y + 0.03), waterLight);
			if (t(c + 1, r) !== T_WATER && t(c + 1, r) !== -1) part(parent, new Vector3(edge, 0.11, B), at(x0 + BLOCK - edge / S / 2, y0 + BLOCK / 2, FLOOR_Y + 0.03), waterLight);
			// a few soft ripples
			if ((c * 7 + r * 13) % 9 === 0) part(parent, new Vector3(B * 0.45, 0.105, B * 0.07), at(x0 + BLOCK * 0.5, y0 + BLOCK * 0.55, FLOOR_Y + 0.025), mix(water, waterLight, 0.45));
		}

	// --- stone walls: a tall block, the top lit, a dark front face below it on the south side.
	const WALL_H = 2.4;
	runs(g, (c, r) => {
		if (t(c, r) !== T_WALL) return undefined;
		const cc = wallColor?.(c, r);
		if (cc === false) return undefined; // not drawn (the Open World's props stand there)
		return cc ? `${cc[0].ToHex()}:${cc[1].ToHex()}` : "theme";
	}, (r, c0, len, k) => {
		const [x, y] = runMid(g, r, c0, len);
		const cc = wallColor?.(c0, r) || undefined;
		const side = cc ? cc[0] : wall;
		const top = cc ? cc[1] : wallTop;
		part(parent, new Vector3(len * B, WALL_H, B), at(x, y, FLOOR_Y + WALL_H / 2), side, { shadow: true });
		// top: lit; a dark outline along the edges that face open ground (drawn per block below)
		part(parent, new Vector3(len * B, 0.06, B), at(x, y, FLOOR_Y + WALL_H + 0.03), top);
		for (let c = c0; c < c0 + len; c++) {
			const ex = g.ox + c * BLOCK;
			const ey = g.oy + r * BLOCK;
			const o = 0.16; // studs
			const line = darker(side, 0.2);
			const hy = FLOOR_Y + WALL_H + 0.075;
			if (t(c, r - 1) !== T_WALL) part(parent, new Vector3(B, 0.04, o), at(ex + BLOCK / 2, ey + o / S / 2, hy), line);
			if (t(c, r + 1) !== T_WALL) part(parent, new Vector3(B, 0.04, o), at(ex + BLOCK / 2, ey + BLOCK - o / S / 2, hy), line);
			if (t(c - 1, r) !== T_WALL) part(parent, new Vector3(o, 0.04, B), at(ex + o / S / 2, ey + BLOCK / 2, hy), line);
			if (t(c + 1, r) !== T_WALL) part(parent, new Vector3(o, 0.04, B), at(ex + BLOCK - o / S / 2, ey + BLOCK / 2, hy), line);
		}
		// a soft shadow on the ground to the east of the run's end
		if (t(c0 + len, r) !== T_WALL) part(parent, new Vector3(B * 0.22, 0.04, B), at(g.ox + (c0 + len) * BLOCK + BLOCK * 0.11, y + BLOCK * 0.12, FLOOR_Y + 0.012), new Color3(0, 0, 0), { transparency: 0.72 });
		// a light strip along the north edge of the top (catching the light)
		if (t(c0, r - 1) !== T_WALL) part(parent, new Vector3(len * B - 0.32, 0.07, 0.14), at(x, y - BLOCK / 2 + 0.25 / S, FLOOR_Y + WALL_H + 0.04), lighter(top, 0.2));
		// the front face, seen from above as a dark band where the wall meets open ground to the south
		let c = c0;
		while (c < c0 + len) {
			if (t(c, r + 1) === T_WALL) {
				c++;
				continue;
			}
			let n = 1;
			while (c + n < c0 + len && t(c + n, r + 1) !== T_WALL) n++;
			const [fx] = runMid(g, r, c, n);
			part(parent, new Vector3(n * B, 0.05, B * 0.36), at(fx, g.oy + (r + 1) * BLOCK + BLOCK * 0.18, FLOOR_Y + 0.035), darker(side, 0.45));
			// and its shadow just beyond
			part(parent, new Vector3(n * B, 0.04, B * 0.2), at(fx + BLOCK * 0.1, g.oy + (r + 1) * BLOCK + BLOCK * 0.46, FLOOR_Y + 0.012), new Color3(0, 0, 0), { transparency: 0.75 });
			c += n;
		}
	});

	// --- crates: each one its own box with a lighter lid and a dark rim, so a row of them reads as crates.
	for (let r = 0; r < g.rows; r++)
		for (let c = 0; c < g.cols; c++) {
			if (t(c, r) !== T_CRATE) continue;
			const x = g.ox + (c + 0.5) * BLOCK;
			const y = g.oy + (r + 0.5) * BLOCK;
			const H = 1.6;
			part(parent, new Vector3(B * 0.92, H, B * 0.92), at(x, y, FLOOR_Y + H / 2), darker(crate, 0.2), { shadow: true });
			// front face + shadow when nothing solid is right below
			if (t(c, r + 1) !== T_CRATE && t(c, r + 1) !== T_WALL) {
				part(parent, new Vector3(B * 0.92, 0.05, B * 0.26), at(x, y + BLOCK * 0.59, FLOOR_Y + 0.035), darker(crate, 0.45));
				part(parent, new Vector3(B * 0.92, 0.04, B * 0.16), at(x + BLOCK * 0.08, y + BLOCK * 0.8, FLOOR_Y + 0.012), new Color3(0, 0, 0), { transparency: 0.75 });
			}
			part(parent, new Vector3(B * 0.78, 0.06, B * 0.78), at(x, y, FLOOR_Y + H + 0.03), crateTop);
			// two planks across the lid
			part(parent, new Vector3(B * 0.78, 0.07, B * 0.08), at(x, y - BLOCK * 0.17, FLOOR_Y + H + 0.04), crate);
			part(parent, new Vector3(B * 0.78, 0.07, B * 0.08), at(x, y + BLOCK * 0.17, FLOOR_Y + H + 0.04), crate);
		}

	// --- fences: posts with two rails, following the run; a low dark line on the ground under them.
	for (let r = 0; r < g.rows; r++)
		for (let c = 0; c < g.cols; c++) {
			if (t(c, r) !== T_FENCE) continue;
			const x = g.ox + (c + 0.5) * BLOCK;
			const y = g.oy + (r + 0.5) * BLOCK;
			const H = 1.3;
			part(parent, new Vector3(B * 0.24, H, B * 0.24), at(x, y, FLOOR_Y + H / 2), fence, { shadow: true });
			part(parent, new Vector3(B * 0.18, 0.05, B * 0.18), at(x, y, FLOOR_Y + H + 0.02), fenceTop);
			const horiz = t(c - 1, r) === T_FENCE || t(c + 1, r) === T_FENCE;
			const vert = t(c, r - 1) === T_FENCE || t(c, r + 1) === T_FENCE;
			for (const h of [0.55, 1.05]) {
				if (horiz || !vert) part(parent, new Vector3(B, 0.14, B * 0.12), at(x, y, FLOOR_Y + h), fenceTop, { shadow: true });
				if (vert) part(parent, new Vector3(B * 0.12, 0.14, B), at(x, y, FLOOR_Y + h), fenceTop, { shadow: true });
			}
		}

	// --- tall grass (user 2026-12-11: "not stiff, make it strands that sway"): a soft patch per clump,
	// covered in many thin curved strands of grass (each three narrowing segments, darker at the root,
	// light at the tip) that wave in the wind (swayGrass, every frame) and bend away from heroes walking
	// through. Tall strands along the back edge, short ones fanning out at the sides, a darker front side
	// and a shadow on the ground. Everything stays under 0.3 studs so heroes (at least 0.45) draw over it.
	const isBush = (c: number, r: number) => t(c, r) === T_BUSH;
	const tip = mix(bush, Color3.fromRGB(255, 255, 230), 0.32);
	const root = mix(bush, bushDark, 0.6);
	const front = mix(bushDark, Color3.fromRGB(0, 0, 0), 0.1);
	runs(g, (c, r) => (isBush(c, r) ? 1 : undefined), (r, c0, len) => {
		const [x, y] = runMid(g, r, c0, len);
		part(parent, new Vector3(len * B, 0.2, B), at(x, y, FLOOR_Y + 0.12), mix(bush, bushDark, 0.35));
	});
	/** One strand: base (x, y) px, pointing along a (0 = up the screen), curving by `bend`, l px long, w px wide at the root. */
	const strand = (x: number, y: number, a: number, bend: number, l: number, w: number, h: number, light: number) => {
		const parts: BasePart[] = [];
		for (let k = 0; k < STRAND_SEGS; k++) {
			const f = k / (STRAND_SEGS - 1);
			const col = f < 0.5 ? root.Lerp(bush, f * 2) : bush.Lerp(tip, (f - 0.5) * 2 * light);
			parts.push(part(parent, new Vector3(w * S * (1 - k * 0.3), 0.03, ((l / STRAND_SEGS) * 1.15) * S), at(x, y, h), col));
		}
		const sw: Strand = { parts, x, y, a, bend, l, h, phase: (x * 0.045 + y * 0.03) % (math.pi * 2), push: 0 };
		strands.push(sw);
		placeStrand(sw, 0);
	};
	for (let r = 0; r < g.rows; r++)
		for (let c = 0; c < g.cols; c++) {
			if (!isBush(c, r)) continue;
			const x0 = g.ox + c * BLOCK;
			const y0 = g.oy + r * BLOCK;
			const seed = (c * 73 + r * 151) % 997;
			const rnd = (i: number, k: number) => ((seed * 31 + i * k * 17 + i * 7) % 101) / 100; // 0..1
			const openFront = !isBush(c, r + 1);
			if (openFront) {
				part(parent, new Vector3(B, 0.02, B * 0.3), at(x0 + BLOCK / 2, y0 + BLOCK * 0.85, FLOOR_Y + 0.21), front);
				part(parent, new Vector3(B, 0.02, B * 0.3), at(x0 + BLOCK / 2, y0 + BLOCK * 1.15, FLOOR_Y + 0.015), new Color3(0, 0, 0), { transparency: 0.7 });
			}
			// back edge open: a fringe of tall strands sticking out past the top
			if (!isBush(c, r - 1))
				for (let i = 0; i < 10; i++)
					strand(x0 + (i + 0.3 + rnd(i, 3) * 0.4) * (BLOCK / 10), y0 + BLOCK * 0.25, (rnd(i, 5) - 0.5) * 0.5, (rnd(i, 7) - 0.5) * 0.9, BLOCK * (0.62 + 0.4 * rnd(i, 11)), 1.6, FLOOR_Y + 0.235, i % 2 === 0 ? 1 : 0.6);
			// open sides: short strands fanning outwards
			for (const [open, side, xe] of [
				[!isBush(c - 1, r), -1, x0 + BLOCK * 0.12],
				[!isBush(c + 1, r), 1, x0 + BLOCK * 0.88],
			] as [boolean, number, number][])
				if (open)
					for (let i = 0; i < 4; i++)
						strand(xe, y0 + (i + 0.5) * (BLOCK / 4), side * (0.7 + rnd(i, 13) * 0.4), side * 0.4, BLOCK * (0.38 + 0.15 * rnd(i, 3)), 1.8, FLOOR_Y + 0.235, 0.6);
			// the body: rows of strands, the front rows drawn over the ones behind
			for (let row = 0; row < 4; row++) {
				if (row === 3 && openFront) continue;
				for (let i = 0; i < 6; i++) {
					const k = row * 6 + i;
					const bx = x0 + ((i + 0.3 + (row % 2) * 0.5 + rnd(k, 3) * 0.3) / 6.3) * BLOCK;
					const by = y0 + (0.42 + row * 0.19) * BLOCK;
					strand(bx, by, (rnd(k, 5) - 0.5) * 0.7, (rnd(k, 9) - 0.5) * 1.1, BLOCK * (0.4 + 0.24 * rnd(k, 11)), 1.6, FLOOR_Y + 0.24 + row * 0.008, (k + row) % 3 === 0 ? 1 : 0.55);
				}
			}
		}
}

/** The floor: one calm colour, big soft checks (2 x 2 blocks), a dark frame round the edge. */
function floor(parent: Instance, g: Grid, color: (c: number, r: number) => Color3 | undefined) {
	runs(g, (c, r) => color(c, r)?.ToHex(), (r, c0, len, k) => {
		const [x, y] = runMid(g, r, c0, len);
		part(parent, new Vector3(len * B, 0.2, B), at(x, y, FLOOR_Y - 0.1), Color3.fromHex(k));
	});
}

/** Classic 3v3 maps and the Battle Royale island. */
export function buildArenaMap(parent: Instance, m: ClassicMap) {
	const g = gridOf(m);
	const th = m.theme;
	const f1 = hex(th.floor);
	const f2 = mix(f1, hex(th.floor2), 0.6);
	const w = m.cols * BLOCK;
	const h = m.rows * BLOCK;
	// a wide dark surround, then the floor
	part(parent, new Vector3(w * S + 400, 0.2, h * S + 400), at(m.ox + w / 2, m.oy + h / 2, FLOOR_Y - 0.4), darker(hex(th.wall), 0.55));
	part(parent, new Vector3(w * S + 1.2, 0.2, h * S + 1.2), at(m.ox + w / 2, m.oy + h / 2, FLOOR_Y - 0.25), darker(hex(th.wall), 0.2));
	floor(parent, g, (c, r) => ((math.floor(c / 2) + math.floor(r / 2)) % 2 === 0 ? f1 : f2));
	blocks(parent, g, th);
	for (const pad of m.pads ?? []) buildPad(parent, pad);
}

/**
 * Classic 1v1 pads (user's layout 2026-12-12), low plates under the heroes (all below 0.3 studs):
 * a heal pad is a green plate with a raised cross, a jump pad a dark plate with a yellow arrow
 * pointing where it throws you.
 */
function buildPad(parent: Instance, pad: MapPad) {
	const size = PAD_RADIUS * 2.1 * S;
	const rim = (c: Color3, h: number, k: number, cf?: CFrame) =>
		part(parent, new Vector3(size * k, h, size * k), at(pad.x, pad.y, FLOOR_Y + h / 2), c, { cf: cf });
	// a soft shadow, then the rim and the face
	part(parent, new Vector3(size, 0.03, size), at(pad.x + 2, pad.y + 3, FLOOR_Y + 0.01), new Color3(0, 0, 0), { transparency: 0.7 });
	if (pad.kind === "heal") {
		rim(hex("#2c3450"), 0.12, 1);
		rim(hex("#4caf3c"), 0.15, 0.8);
		rim(hex("#7ad85a"), 0.155, 0.62);
		const arm = size * 0.42;
		const w = size * 0.15;
		part(parent, new Vector3(arm, 0.19, w), at(pad.x, pad.y, FLOOR_Y + 0.095), hex("#1f7a2a"));
		part(parent, new Vector3(w, 0.19, arm), at(pad.x, pad.y, FLOOR_Y + 0.095), hex("#1f7a2a"));
		return;
	}
	rim(hex("#22284a"), 0.12, 1);
	rim(hex("#3a4a7e"), 0.15, 0.8);
	// the arrow: a shaft and a two-bar head, turned toward the landing spot
	const a = math.atan2(pad.ty - pad.y, pad.tx - pad.x);
	const turn = (dx: number, dy: number, ang: number) => {
		const x = pad.x + (dx * math.cos(a) - dy * math.sin(a)) / S;
		const y = pad.y + (dx * math.sin(a) + dy * math.cos(a)) / S;
		return new CFrame(at(x, y, FLOOR_Y + 0.19)).mul(CFrame.Angles(0, -(a + ang), 0));
	};
	const yellow = hex("#ffd23f");
	const t = size * 0.13;
	part(parent, new Vector3(size * 0.42, 0.04, t), Vector3.zero, yellow, { cf: turn(-size * 0.1, 0, 0) });
	for (const side of [-1, 1]) {
		const ang = side * (math.pi * 0.75);
		const l = size * 0.3;
		// each bar starts at the tip and runs back at 45 degrees
		const tip = size * 0.24;
		part(parent, new Vector3(l, 0.045, t), Vector3.zero, yellow, { cf: turn(tip + (math.cos(ang) * l) / 2, (math.sin(ang) * l) / 2, ang) });
	}
}

/** Dungeon halls (Ancient Ruins, Sunken Temple, Celestial Sanctum, The Rift). */
export function buildDungeonMap(parent: Instance, m: DungeonMap) {
	const g = gridOf(m);
	const th = m.theme;
	const f1 = hex(th.floor);
	const f2 = mix(f1, hex(th.floor2), 0.6);
	const walk = mix(f1, hex(th.wallTop), 0.3);
	const w = m.cols * BLOCK;
	const h = m.rows * BLOCK;
	part(parent, new Vector3(w * S + 400, 0.2, h * S + 400), at(m.ox + w / 2, m.oy + h / 2, FLOOR_Y - 0.4), darker(hex(th.wall), 0.4));
	floor(parent, g, (c, r) => {
		const l = m.look[r * m.cols + c];
		const t = m.tiles[r * m.cols + c];
		if (t === T_WALL) return undefined;
		if (l === D_WALK) return (c + r) % 2 === 0 ? walk : darker(walk, 0.06);
		if (l === D_STAIRS) return r % 2 === 0 ? lighter(walk, 0.15) : walk;
		if (l === D_DOOR) return hex("#c8a040");
		if (l === D_POOL) return undefined;
		if (l === D_FLOOR || true) return (math.floor(c / 2) + math.floor(r / 2)) % 2 === 0 ? f1 : f2;
	});
	blocks(parent, g, th);
	// the carved rune circle in the middle of the hall
	const rune = m.rune;
	if (rune && rune.r > 0) {
		const ring = (rad: number, color: Color3, y: number) =>
			part(parent, new Vector3(0.06, rad * 2 * S, rad * 2 * S), Vector3.zero, color, { shape: Enum.PartType.Cylinder, cf: new CFrame(at(rune.x, rune.y, FLOOR_Y + y)).mul(CFrame.Angles(0, 0, math.pi / 2)) });
		ring(rune.r, lighter(hex(th.wallTop), 0.1), 0.01);
		ring(rune.r - 4, f1, 0.02);
	}
	for (const tch of m.torches) {
		part(parent, new Vector3(0.35, 1.6, 0.35), at(tch.x, tch.y, FLOOR_Y + 0.8), hex("#5a4030"), { shadow: true });
		const flame = part(parent, new Vector3(0.45, 0.45, 0.45), at(tch.x, tch.y, FLOOR_Y + 1.8), hex("#ffb040"), { shape: Enum.PartType.Ball, material: Enum.Material.Neon });
		const light = new Instance("PointLight");
		light.Color = hex("#ffb060");
		light.Range = 10;
		light.Brightness = 1.2;
		light.Parent = flame;
	}
}

// ------------------------------------------------------------------ Open World

const LOOK_COLOR: Record<number, string> = {
	[L_GRASS]: "#6cbc48",
	[L_GRASS2]: "#88c656",
	[L_PATH]: "#c8a46a",
	[L_PLAZA]: "#b8b0a0",
	[L_WATER]: "#3a8ad0",
	[L_DEEP]: "#2a6ab8",
	[L_SAND]: "#ecd08c",
	[L_BRIDGE]: "#a8783e",
	[L_MOUNTAIN]: "#7e8a5a",
	[L_SNOW]: "#eef2f6",
	[L_FARM]: "#8a6036",
	[L_FLOWERS]: "#74c04e",
	[L_CLIFF]: "#8a8078",
	[L_RUIN]: "#a8a294",
	[L_FALL]: "#9ad0f4",
};

/** Simple shapes for the Open World's props (the web game uses the user's pictures). */
function prop(parent: Instance, kind: string, x: number, y: number, v: number) {
	const k = kind;
	const trunk = hex("#6a4a2a");
	if (k === "pine") {
		part(parent, new Vector3(0.5, 2, 0.5), at(x, y - 4, 1), trunk, { shadow: true });
		for (const [i, s] of ipairs([3.4, 2.6, 1.8])) part(parent, new Vector3(1.1, s, s), Vector3.zero, i === 2 ? hex("#2f7a3a") : hex("#2a6a34"), { shadow: true, shape: Enum.PartType.Cylinder, cf: new CFrame(at(x, y - 6, 1.6 + i * 1.0)).mul(CFrame.Angles(0, 0, math.pi / 2)) });
		return;
	}
	if (k.sub(1, 3) === "oak" || k === "tree" || k === "blossom") {
		const leaf = k === "oak_c" ? hex("#4c9a36") : k === "oak_b" ? hex("#3e8a30") : hex("#469a38");
		part(parent, new Vector3(0.6, 2.4, 0.6), at(x, y - 4, 1.2), trunk, { shadow: true });
		part(parent, new Vector3(3.6, 3, 3.6), at(x, y - 10, 3.2), leaf, { shadow: true, shape: Enum.PartType.Ball });
		part(parent, new Vector3(2.4, 2, 2.4), at(x - 5, y - 14, 4.2), lighter(leaf, 0.15), { shape: Enum.PartType.Ball });
		return;
	}
	if (k.sub(1, 4) === "bush" || k === "fern" || k === "sapling" || k === "deadbush") {
		const c = k === "bush_rose" ? hex("#c84a6a") : k === "bush_white" ? hex("#e8e8e0") : k === "deadbush" ? hex("#9a7a4a") : hex("#3e9a3a");
		const big = k === "bush_big" ? 1.6 : 1;
		part(parent, new Vector3(1.4 * big, 1 * big, 1.4 * big), at(x, y - 4, 0.5 * big), c, { shadow: true, shape: Enum.PartType.Ball });
		return;
	}
	if (k.sub(1, 4) === "rock" || k === "boulder" || k === "stickrock") {
		const s = k === "boulder" ? 2.2 : k === "rocks" ? 1.4 : 1.1;
		part(parent, new Vector3(s, s * 0.7, s), at(x, y - 4, s * 0.3), hex("#8a8a8e"), { shadow: true, shape: Enum.PartType.Ball });
		return;
	}
	if (k.sub(1, 5) === "stump" || k === "log" || k === "mosslog") {
		if (k.sub(1, 5) === "stump") part(parent, new Vector3(0.8, 0.9, 0.9), Vector3.zero, trunk, { shadow: true, shape: Enum.PartType.Cylinder, cf: new CFrame(at(x, y - 4, 0.4)).mul(CFrame.Angles(0, 0, math.pi / 2)) });
		else part(parent, new Vector3(2.4, 0.7, 0.7), Vector3.zero, k === "mosslog" ? hex("#5a7a3a") : trunk, { shadow: true, shape: Enum.PartType.Cylinder, cf: new CFrame(at(x, y - 4, 0.35)) });
		return;
	}
	if (k.sub(1, 6) === "flower" || k.sub(1, 6) === "clover") {
		const colors = ["#ffffff", "#ffd84a", "#ff8ab0", "#f0e0a0"];
		const c = hex(colors[(math.floor(x) + math.floor(y)) % colors.size()]);
		part(parent, new Vector3(0.35, 0.08, 0.35), at(x, y - 3, 0.05), k.sub(1, 6) === "clover" ? hex("#4aa83a") : c, { shape: Enum.PartType.Ball });
		return;
	}
	if (k.sub(1, 5) === "grass" || k.sub(1, 5) === "reeds") {
		part(parent, new Vector3(0.5, 0.5, 0.5), at(x, y - 3, 0.2), hex("#4a9a34"), { shape: Enum.PartType.Ball });
		return;
	}
	if (k.sub(1, 5) === "fence" || k === "post") {
		part(parent, new Vector3(0.3, 1.2, 0.3), at(x, y - 3, 0.6), hex("#9a6a3a"), { shadow: true });
		if (k !== "post") part(parent, new Vector3(B, 0.15, 0.15), at(x, y - 3, 0.9), hex("#c8945a"), { shadow: true });
		return;
	}
	if (k.sub(1, 5) === "sheep") {
		part(parent, new Vector3(1.3, 0.9, 0.9), at(x, y - 4, 0.6), hex("#f4f2ea"), { shadow: true, shape: Enum.PartType.Ball });
		part(parent, new Vector3(0.45, 0.45, 0.45), at(x + 6, y - 4, 0.8), hex("#3a3030"), { shape: Enum.PartType.Ball });
		return;
	}
	if (k === "house" || k === "castle" || k === "market" || k === "windmill" || k === "dock") {
		const size: Record<string, [number, number, number, string, string]> = {
			house: [5, 3, 3.2, "#e8d8b8", "#c0504a"],
			castle: [9, 4, 6, "#b8b4ac", "#5a6aa0"],
			market: [6, 2, 2.4, "#d8c098", "#e0a040"],
			windmill: [3, 3, 5, "#e8e0d0", "#8a5a3a"],
			dock: [6, 3, 0.6, "#a8783e", "#8a5a2e"],
		};
		const [bw, bh, H, wallC, roofC] = size[k];
		const cx = x;
		const cy = y - (bh * BLOCK) / 2;
		part(parent, new Vector3(bw * B, H, bh * B), at(cx, cy, H / 2), hex(wallC), { shadow: true });
		if (k !== "dock") {
			// a pitched roof: two wedges meeting along the ridge
			const roofH = k === "castle" ? 1.2 : 1.8;
			const half = (bh * B) / 2 + 0.3;
			for (const side of [-1, 1]) {
				const w = new Instance("WedgePart");
				w.Anchored = true;
				w.CanCollide = false;
				w.CanQuery = false;
				w.CanTouch = false;
				w.CastShadow = true;
				w.Material = Enum.Material.SmoothPlastic;
				w.Color = side < 0 ? hex(roofC) : darker(hex(roofC), 0.15);
				w.Size = new Vector3(bw * B + 0.6, roofH, half);
				w.CFrame = new CFrame(at(cx, cy, H + roofH / 2).add(new Vector3(0, 0, (side * half) / 2))).mul(CFrame.Angles(0, side < 0 ? 0 : math.pi, 0));
				w.Parent = parent;
			}
		}
		if (k === "windmill") {
			for (const a of [0, math.pi / 2]) part(parent, new Vector3(0.3, 7, 0.4), Vector3.zero, hex("#f4ecd8"), { shadow: true, cf: new CFrame(at(cx, y + 2, H + 1)).mul(CFrame.Angles(0, 0, a + math.pi / 4)) });
		}
		return;
	}
	if (k === "pillar" || k === "wall") {
		part(parent, new Vector3(3, 1.4, 1.4), Vector3.zero, hex("#b8b2a4"), { shadow: true, shape: Enum.PartType.Cylinder, cf: new CFrame(at(x, y - 6, 1.5)).mul(CFrame.Angles(0, 0, math.pi / 2)) });
		return;
	}
	if (k === "banner" || k === "scarecrow") {
		part(parent, new Vector3(0.25, 3, 0.25), at(x, y - 3, 1.5), hex("#6a4a2a"), { shadow: true });
		part(parent, new Vector3(1.2, 1.4, 0.1), at(x + 6, y - 3, 2.3), k === "banner" ? hex("#3a5ab8") : hex("#c8a050"), { shadow: true });
		return;
	}
	if (k.sub(1, 5) === "crate" || k === "sack" || k === "firewood" || k.sub(1, 4) === "cart" || k === "haycart" || k.sub(1, 4) === "sign") {
		const c = k === "haycart" ? hex("#d8b850") : k === "sack" ? hex("#c8b088") : hex("#a0703a");
		part(parent, new Vector3(1.3, 0.9, 1.1), at(x, y - 5, 0.45), c, { shadow: true });
		part(parent, new Vector3(1.1, 0.05, 0.9), at(x, y - 5, 0.92), lighter(c, 0.2));
		return;
	}
	if (k.sub(1, 4) === "well") {
		part(parent, new Vector3(1.2, 2, 2), Vector3.zero, hex("#9a9a9e"), { shadow: true, shape: Enum.PartType.Cylinder, cf: new CFrame(at(x, y - 10, 0.6)).mul(CFrame.Angles(0, 0, math.pi / 2)) });
		part(parent, new Vector3(0.1, 1.4, 1.4), Vector3.zero, hex("#2a6ab8"), { shape: Enum.PartType.Cylinder, cf: new CFrame(at(x, y - 10, 1.22)).mul(CFrame.Angles(0, 0, math.pi / 2)) });
		return;
	}
	if (k.sub(1, 4) === "lamp" || k.sub(1, 7) === "lantern") {
		part(parent, new Vector3(0.3, 2.4, 0.3), at(x, y - 3, 1.2), hex("#4a4a52"), { shadow: true });
		const f = part(parent, new Vector3(0.6, 0.6, 0.6), at(x, y - 3, 2.6), hex("#ffd27a"), { material: Enum.Material.Neon, shape: Enum.PartType.Ball });
		const l = new Instance("PointLight");
		l.Range = 8;
		l.Brightness = 0.8;
		l.Color = hex("#ffd27a");
		l.Parent = f;
		return;
	}
	if (k === "cave") {
		part(parent, new Vector3(4 * B, 0.1, 2.2 * B), at(x, y - BLOCK, 2.5), hex("#14121a"));
		return;
	}
	if (k === "stonebridge" || k === "woodbridge" || k === "mushroom" || k === "twigs" || k === "branch") return; // drawn by the ground, or too small to matter
	// anything else is small enough to leave out
}

export function buildOpenWorld(parent: Instance, m: OpenMap) {
	const g = gridOf(m);
	const look = (c: number, r: number) => m.look[r * m.cols + c];
	const w = m.cols * BLOCK;
	const h = m.rows * BLOCK;
	part(parent, new Vector3(w * S + 400, 0.2, h * S + 400), at(m.ox + w / 2, m.oy + h / 2, FLOOR_Y - 0.4), hex("#3c6a2e"));
	// the ground by look, with a faint check on grass so it has some texture
	floor(parent, g, (c, r) => {
		const l = look(c, r);
		if (m.tiles[r * m.cols + c] === T_WATER && (l === L_WATER || l === L_DEEP)) return undefined;
		if (m.tiles[r * m.cols + c] === T_WALL && (l === L_CLIFF || l === L_MOUNTAIN)) return undefined;
		const base = hex(LOOK_COLOR[l] ?? "#6cbc48");
		if (l === L_GRASS || l === L_GRASS2 || l === L_FLOWERS) return (math.floor(c / 2) + math.floor(r / 2)) % 2 === 0 ? base : darker(base, 0.04);
		if (l === L_PLAZA || l === L_RUIN) return (c + r) % 2 === 0 ? base : darker(base, 0.035);
		if (l === L_FARM) return r % 2 === 0 ? base : darker(base, 0.15);
		if (l === L_BRIDGE) return c % 2 === 0 ? base : darker(base, 0.12);
		return base;
	});
	blocks(parent, g, m.theme, (c, r) => {
		const l = look(c, r);
		if (l === L_CLIFF) return [hex("#6a625c"), hex("#9a9086")];
		if (l === L_MOUNTAIN) return [hex("#5e6a44"), hex("#7e8a5a")];
		if (l === L_SNOW) return [hex("#b8c0c8"), hex("#f2f6fa")];
		if (l === L_RUIN) return [hex("#7a766c"), hex("#b0aa9c")];
		// blocks under props (houses, trees, rocks): the prop is drawn instead
		return false;
	});
	for (const p of m.props) prop(parent, p.kind, p.x, p.y, p.v);
	// the dungeon portal: a glowing ring on the ground
	const portal = part(parent, new Vector3(0.2, 5, 5), Vector3.zero, hex("#8a5aff"), { shape: Enum.PartType.Cylinder, material: Enum.Material.Neon, transparency: 0.2, cf: new CFrame(at(m.portal.x, m.portal.y, 0.1)).mul(CFrame.Angles(0, 0, math.pi / 2)) });
	const pl = new Instance("PointLight");
	pl.Color = hex("#a080ff");
	pl.Range = 14;
	pl.Parent = portal;
}
