// Hero pictures from the web game, drawn without uploaded images: each row of same-coloured
// pixels is one Frame inside a BillboardGui (always facing the camera, like a 2D sprite).
// Templates are built once per hero (and once more mirrored) and cloned for each hero on screen.

import { SPRITES, SpriteData } from "shared/sprites";
import { HELD_WEAPONS } from "shared/gen/weapons";

/** Studs per world pixel (the web game's world is 960 x 720 pixels). */
export const S = 0.1;
/** Heroes are drawn 1.5x (HERO_SCALE in the web client). */
const HERO_SCALE = 1.5;

interface Run {
	x: number;
	y: number;
	len: number;
	color: Color3;
}

const parsed = new Map<string, Run[]>();
function runsOf(sprite: SpriteData): Run[] {
	const cached = parsed.get(sprite.runs);
	if (cached) return cached;
	const out: Run[] = [];
	for (const part of sprite.runs.split(";")) {
		const [x, y, len, hex] = part.split(",");
		if (hex === undefined) continue;
		out.push({ x: tonumber(x)!, y: tonumber(y)!, len: tonumber(len)!, color: Color3.fromHex(hex) });
	}
	parsed.set(sprite.runs, out);
	return out;
}

export function hasSprite(hero: string) {
	return SPRITES[hero] !== undefined;
}

/** Size in studs a hero's picture takes in the world. */
export function spriteStuds(hero: string): Vector2 {
	const sp = SPRITES[hero];
	if (!sp) return new Vector2(2.4, 3);
	const k = sp.scale * HERO_SCALE * S;
	return new Vector2(sp.w * k, sp.h * k);
}

/** Fills a Frame with the picture (Frames scaled to the parent, so any size works). */
export function paintSprite(parent: GuiObject, hero: string, mirrored = false) {
	const sp = SPRITES[hero];
	if (!sp) return;
	for (const r of runsOf(sp)) {
		const f = new Instance("Frame");
		f.BorderSizePixel = 0;
		f.BackgroundColor3 = r.color;
		const x = mirrored ? sp.w - r.x - r.len : r.x;
		f.Position = UDim2.fromScale(x / sp.w, r.y / sp.h);
		// A hair wider/taller than the pixel so no seams show between rows.
		f.Size = new UDim2(r.len / sp.w, 1, 1 / sp.h, 1);
		f.Parent = parent;
	}
}

const templates = new Map<string, BillboardGui>();

/** The parts of a hero picture that move in the walk poses (as the web game's makeWalkFrames cuts it). */
const GROUPS = ["Side", "LegL", "LegR", "FillL", "FillR", "Body", "Head"] as const;
type GroupName = (typeof GROUPS)[number];
const Z: Record<GroupName, number> = { Side: 1, LegL: 1, LegR: 1, FillL: 1, FillR: 1, Body: 2, Head: 3 };

/**
 * The web game's walk cycle seen from the front: 0 contact (left foot forward), 1 passing (right knee up),
 * 2 contact (mirror), 3 passing (left knee up). Offsets in picture pixels, + is down.
 */
export const WALK_POSES = [
	{ left: 1, right: -1, body: 1, head: 0 },
	{ left: 0, right: -3, body: 0, head: 1 },
	{ left: -1, right: 1, body: 1, head: 0 },
	{ left: -3, right: 0, body: 0, head: 1 },
];
export const WALK_FRAME_TIME = 0.14;
/** No legs to step with: they only hop. */
const HOP_ONLY = new Set(["pawn", "queen", "angrybird"]);

function addRun(group: Frame, sp: SpriteData, x: number, y: number, len: number, color: Color3, mirrored: boolean): Frame {
	const f = new Instance("Frame");
	f.BorderSizePixel = 0;
	f.BackgroundColor3 = color;
	const mx = mirrored ? sp.w - x - len : x;
	f.Position = UDim2.fromScale(mx / sp.w, y / sp.h);
	f.Size = new UDim2(len / sp.w, 1, 1 / sp.h, 1);
	f.ZIndex = group.ZIndex;
	f.Parent = group;
	return f;
}

/**
 * A weapon painted into the picture, cut out to move on its own (shared/weapons.ts): its pixel rows are
 * Frames turned around their own centres and moved round the grip (Frames don't turn their children).
 */
function addWeaponRun(group: Frame, sp: SpriteData, x: number, y: number, len: number, color: Color3, mirrored: boolean) {
	const f = new Instance("Frame");
	f.BorderSizePixel = 0;
	f.BackgroundColor3 = color;
	f.AnchorPoint = new Vector2(0.5, 0.5);
	const cx = (mirrored ? sp.w - x - len : x) + len / 2;
	const cy = y + 0.5;
	f.Position = UDim2.fromScale(cx / sp.w, cy / sp.h);
	f.Size = new UDim2(len / sp.w, 1, 1 / sp.h, 1);
	f.ZIndex = group.ZIndex;
	f.SetAttribute("cx", cx);
	f.SetAttribute("cy", cy);
	f.Parent = group;
}

/** A BillboardGui showing the hero, feet at the adornee's position, cut into walk-pose parts. */
export function heroBillboard(hero: string, mirrored: boolean): BillboardGui {
	const key = `${hero}:${mirrored}`;
	let t = templates.get(key);
	if (!t) {
		t = new Instance("BillboardGui");
		const size = spriteStuds(hero);
		t.Size = UDim2.fromScale(size.X, size.Y);
		// Billboards centre on the adornee: lift the picture (up the screen, the camera looks
		// straight down) so its feet sit on the spot, as the web game's sprites do.
		t.StudsOffset = new Vector3(0, size.Y / 2, 0);
		t.LightInfluence = 0;
		t.ResetOnSpawn = false;
		t.MaxDistance = 1000;
		t.ClipsDescendants = false;
		const holder = new Instance("Frame");
		holder.Name = "Pic";
		holder.BackgroundTransparency = 1;
		holder.Size = UDim2.fromScale(1, 1);
		holder.Parent = t;
		const sp = SPRITES[hero];
		if (sp) {
			const groups = {} as Record<GroupName, Frame>;
			for (const g of GROUPS) {
				const f = new Instance("Frame");
				f.Name = g;
				f.BackgroundTransparency = 1;
				f.Size = UDim2.fromScale(1, 1);
				f.ZIndex = Z[g];
				f.Visible = g !== "FillL" && g !== "FillR";
				f.Parent = holder;
				groups[g] = f;
			}
			const [legTop, split, footL, footR, headEnd] = sp.walk;
			// Held weapons: their boxes are cut out of the rows into a group of their own each.
			const held = HELD_WEAPONS[hero];
			const pieces: { box: [number, number, number, number]; group: Frame }[] = [];
			if (held) {
				held.pieces.forEach((piece, i) => {
					const f = new Instance("Frame");
					f.Name = `Weapon${i}`;
					f.BackgroundTransparency = 1;
					f.Size = UDim2.fromScale(1, 1);
					f.ZIndex = 4;
					const [gx, gy] = piece.grip;
					const mgx = mirrored ? sp.w - gx : gx;
					f.SetAttribute("gx", mgx);
					f.SetAttribute("gy", gy);
					// Which way the weapon points at rest: from the grip to its farthest pixel.
					let far = -1;
					let rest = -math.pi / 2;
					for (const r of runsOf(sp)) {
						if (r.y < piece.box[1] || r.y >= piece.box[3]) continue;
						for (let x = math.max(r.x, piece.box[0]); x < math.min(r.x + r.len, piece.box[2]); x++) {
							const dx = x + 0.5 - gx;
							const dy = r.y + 0.5 - gy;
							const d = dx * dx + dy * dy;
							if (d > far) {
								far = d;
								rest = math.atan2(dy, mirrored ? -dx : dx);
							}
						}
					}
					f.SetAttribute("rest", rest);
					f.Parent = holder;
					pieces.push({ box: piece.box, group: f });
				});
			}
			const rows: Run[] = [];
			for (const r of runsOf(sp)) {
				let parts: [number, number][] = [[r.x, r.x + r.len]];
				for (const pc of pieces) {
					const [x0, y0, x1, y1] = pc.box;
					if (r.y < y0 || r.y >= y1) continue;
					const kept: [number, number][] = [];
					for (const [a, b] of parts) {
						const ia = math.max(a, x0);
						const ib = math.min(b, x1);
						if (ib <= ia) {
							kept.push([a, b]);
							continue;
						}
						addWeaponRun(pc.group, sp, ia, r.y, ib - ia, r.color, mirrored);
						if (ia > a) kept.push([a, ia]);
						if (b > ib) kept.push([ib, b]);
					}
					parts = kept;
				}
				for (const [a, b] of parts) rows.push({ x: a, y: r.y, len: b - a, color: r.color });
			}
			for (const r of rows) {
				if (r.y < headEnd) addRun(groups.Head, sp, r.x, r.y, r.len, r.color, mirrored);
				else if (r.y < legTop) addRun(groups.Body, sp, r.x, r.y, r.len, r.color, mirrored);
				else {
					// Leg rows: cut the run where the left leg, the right leg and anything at the sides meet.
					const cuts: [number, number, GroupName][] = [[0, footL, "Side"], [footL, split, "LegL"], [split, footR, "LegR"], [footR, sp.w, "Side"]];
					for (const [a, b, g] of cuts) {
						const x0 = math.max(a, r.x);
						const x1 = math.min(b, r.x + r.len);
						if (x1 <= x0) continue;
						addRun(groups[g], sp, x0, r.y, x1 - x0, r.color, mirrored);
						// A leg that comes forward gets longer: its top row is repeated into the gap.
						if (r.y === legTop && g !== "Side") addRun(groups[g === "LegL" ? "FillL" : "FillR"], sp, x0, r.y, x1 - x0, r.color, mirrored);
					}
				}
			}
		} else {
			// No picture for this one: a plain token.
			holder.BackgroundTransparency = 0;
			holder.BackgroundColor3 = Color3.fromHSV((string.byte(hero)[0] * 37) % 255 / 255, 0.6, 0.9);
			const c = new Instance("UICorner");
			c.CornerRadius = new UDim(0.5, 0);
			c.Parent = holder;
		}
		templates.set(key, t);
	}
	return t.Clone();
}

/** The walk-pose parts of a hero billboard, to move with setPose. */
export interface PoseParts {
	h: number;
	w: number;
	hop: boolean;
	groups: Partial<Record<GroupName, Frame>>;
	/** Held weapons cut out of the picture (shared/weapons.ts). */
	weapons: WeaponPart[];
	ranged: boolean;
	/** The turn the weapons are drawn at now (radians, clockwise on screen). */
	turn: number;
}

interface WeaponPart {
	group: Frame;
	gx: number;
	gy: number;
	/** Which way it points in the picture (radians, screen), already mirrored. */
	rest: number;
	rows: { f: Frame; cx: number; cy: number }[];
}

export function poseParts(pic: BillboardGui, hero: string): PoseParts {
	const holder = pic.FindFirstChild("Pic");
	const groups: Partial<Record<GroupName, Frame>> = {};
	for (const g of GROUPS) groups[g] = holder?.FindFirstChild(g) as Frame | undefined;
	const weapons: WeaponPart[] = [];
	const held = HELD_WEAPONS[hero];
	if (held && holder) {
		for (let i = 0; i < held.pieces.size(); i++) {
			const group = holder.FindFirstChild(`Weapon${i}`) as Frame | undefined;
			if (!group) continue;
			const rows: { f: Frame; cx: number; cy: number }[] = [];
			for (const c of group.GetChildren()) {
				if (c.IsA("Frame")) rows.push({ f: c, cx: c.GetAttribute("cx") as number, cy: c.GetAttribute("cy") as number });
			}
			weapons.push({ group, gx: group.GetAttribute("gx") as number, gy: group.GetAttribute("gy") as number, rest: group.GetAttribute("rest") as number, rows });
		}
	}
	return { h: SPRITES[hero]?.h ?? 1, w: SPRITES[hero]?.w ?? 1, hop: HOP_ONLY.has(hero), groups, weapons, ranged: held?.ranged ?? false, turn: 0 };
}

/** Turns the held weapons by `turn` radians (clockwise on screen) round their grips. */
export function setWeaponTurn(parts: PoseParts, turn: number) {
	if (parts.weapons.size() === 0 || math.abs(turn - parts.turn) < 0.01) return;
	parts.turn = turn;
	const c = math.cos(turn);
	const s = math.sin(turn);
	const deg = math.deg(turn);
	for (const wpn of parts.weapons) {
		for (const r of wpn.rows) {
			const dx = r.cx - wpn.gx;
			const dy = r.cy - wpn.gy;
			r.f.Position = UDim2.fromScale((wpn.gx + dx * c - dy * s) / parts.w, (wpn.gy + dx * s + dy * c) / parts.h);
			r.f.Rotation = deg;
		}
	}
}

/** Shows walk pose `frame` (0-3), or standing still (undefined). */
export function setPose(parts: PoseParts, frame: number | undefined) {
	const pose = frame === undefined || parts.hop ? { left: 0, right: 0, body: 0, head: 0 } : WALK_POSES[frame];
	const g = parts.groups;
	const at = (f: Frame | undefined, dy: number) => {
		if (f) f.Position = UDim2.fromScale(0, dy / parts.h);
	};
	at(g.Side, pose.body);
	at(g.Body, pose.body);
	for (const wpn of parts.weapons) at(wpn.group, pose.body);
	at(g.Head, pose.head);
	at(g.LegL, pose.left);
	at(g.LegR, pose.right);
	if (g.FillL) g.FillL.Visible = pose.left > 0;
	if (g.FillR) g.FillR.Visible = pose.right > 0;
}

/** A monster drawn from the web game's pixel art (only some have it), centred like the web sprites (origin y 0.75). */
export function enemyBillboard(kind: string): BillboardGui | undefined {
	const id = `enemy:${kind}`;
	const sp = SPRITES[id];
	if (!sp) return undefined;
	let t = templates.get(id);
	if (!t) {
		t = new Instance("BillboardGui");
		const w = sp.w * sp.scale * S;
		const h = sp.h * sp.scale * S;
		t.Size = UDim2.fromScale(w, h);
		t.StudsOffset = new Vector3(0, h * 0.25, 0);
		t.LightInfluence = 0;
		t.ResetOnSpawn = false;
		t.MaxDistance = 1000;
		const holder = new Instance("Frame");
		holder.Name = "Pic";
		holder.BackgroundTransparency = 1;
		holder.Size = UDim2.fromScale(1, 1);
		holder.Parent = t;
		paintSprite(holder, id);
		templates.set(id, t);
	}
	return t.Clone();
}
