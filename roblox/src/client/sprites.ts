// Hero pictures from the web game, drawn without uploaded images: each row of same-coloured
// pixels is one Frame inside a BillboardGui (always facing the camera, like a 2D sprite).
// Templates are built once per hero (and once more mirrored) and cloned for each hero on screen.

import { SPRITES, SpriteData } from "shared/sprites";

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
const GROUPS = ["Side", "LegL", "LegR", "FillL", "FillR", "Body", "Head", "UnderL", "UnderR", "ArmL", "ArmR", "GloveL", "GloveR"] as const;
type GroupName = (typeof GROUPS)[number];
const Z: Record<GroupName, number> = { Side: 1, LegL: 1, LegR: 1, FillL: 1, FillR: 1, Body: 2, Head: 3, UnderL: 2, UnderR: 2, ArmL: 4, ArmR: 4, GloveL: 5, GloveR: 5 };

/**
 * Heroes whose fists are separate in the picture (boxing gloves): which pixels of the unmirrored picture
 * are each glove, as [y, x0, x1] rows (x1 included). They move on their own when the hero punches.
 */
const GLOVES: Record<string, [[number, number, number][], [number, number, number][]]> = {
	// Champ Rico: the left glove, then the right (as the picture shows them).
	ricardo: [
		[[19, 4, 7], [20, 3, 8], [21, 2, 9], [22, 2, 9], [23, 2, 8], [24, 3, 8], [25, 3, 7]],
		[[18, 17, 21], [19, 17, 22], [20, 16, 22], [21, 16, 22], [22, 16, 22], [23, 16, 21], [24, 16, 21], [25, 16, 19]],
	],
};
/** The colours of the arm shown when a glove leaves its place (skin and its outline). */
const ARM_SKIN = Color3.fromHex("e9a684");
const ARM_LINE = Color3.fromHex("1a0d0a");

/** A billboard clips what leaves it: heroes with gloves get a bigger one (the picture stays centred in it) so a punch shows. */
const GLOVE_PAD = 2;
/** How much bigger than the picture the hero's billboard is (1 for most heroes). */
export function billboardPad(hero: string): number {
	return GLOVES[hero] !== undefined ? GLOVE_PAD : 1;
}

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

function addRun(group: Frame, sp: SpriteData, x: number, y: number, len: number, color: Color3, mirrored: boolean) {
	const f = new Instance("Frame");
	f.BorderSizePixel = 0;
	f.BackgroundColor3 = color;
	const mx = mirrored ? sp.w - x - len : x;
	f.Position = UDim2.fromScale(mx / sp.w, y / sp.h);
	f.Size = new UDim2(len / sp.w, 1, 1 / sp.h, 1);
	f.ZIndex = group.ZIndex;
	f.Parent = group;
}

/** A BillboardGui showing the hero, feet at the adornee's position, cut into walk-pose parts. */
export function heroBillboard(hero: string, mirrored: boolean): BillboardGui {
	const key = `${hero}:${mirrored}`;
	let t = templates.get(key);
	if (!t) {
		t = new Instance("BillboardGui");
		const size = spriteStuds(hero);
		const pad = billboardPad(hero);
		t.Size = UDim2.fromScale(size.X * pad, size.Y * pad);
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
		holder.Size = UDim2.fromScale(1 / pad, 1 / pad);
		holder.AnchorPoint = new Vector2(0.5, 0.5);
		holder.Position = UDim2.fromScale(0.5, 0.5);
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
				f.Visible = g !== "FillL" && g !== "FillR" && g !== "UnderL" && g !== "UnderR" && g !== "ArmL" && g !== "ArmR";
				f.Parent = holder;
				groups[g] = f;
			}
			const [legTop, split, footL, footR, headEnd] = sp.walk;
			// Boxing gloves: their pixels are cut out of the body into groups that can punch.
			const gloves = GLOVES[hero];
			const gloveAt = (x: number, y: number): number => {
				if (!gloves) return -1;
				for (let i = 0; i < 2; i++) for (const [gy, x0, x1] of gloves[i]) if (gy === y && x >= x0 && x <= x1) return i;
				return -1;
			};
			const solid = new Set<number>();
			if (gloves) for (const r of runsOf(sp)) for (let x = r.x; x < r.x + r.len; x++) solid.add(r.y * 1000 + x);
			for (const r of runsOf(sp)) {
				if (gloves && r.y >= headEnd && r.y < legTop) {
					// Split the row where it enters and leaves a glove.
					let x0 = r.x;
					while (x0 < r.x + r.len) {
						const g = gloveAt(x0, r.y);
						let x1 = x0 + 1;
						while (x1 < r.x + r.len && gloveAt(x1, r.y) === g) x1++;
						if (g < 0) addRun(groups.Body, sp, x0, r.y, x1 - x0, r.color, mirrored);
						else {
							// The glove, and under it the arm it hides (drawn only while the glove is out).
							const side = g === 0 ? "L" : "R";
							addRun(groups[`Glove${side}` as GroupName], sp, x0, r.y, x1 - x0, r.color, mirrored);
							for (let x = x0; x < x1; x++) {
								const edge = !solid.has(r.y * 1000 + x - 1) || !solid.has(r.y * 1000 + x + 1) || !solid.has((r.y - 1) * 1000 + x) || !solid.has((r.y + 1) * 1000 + x) || gloveAt(x, r.y - 1) < 0 || gloveAt(x, r.y + 1) < 0;
								addRun(groups[`Under${side}` as GroupName], sp, x, r.y, 1, edge ? ARM_LINE : ARM_SKIN, mirrored);
							}
						}
						x0 = x1;
					}
					continue;
				}
				if (r.y < headEnd) {
					addRun(groups.Head, sp, r.x, r.y, r.len, r.color, mirrored);
					// The body takes the head's last row too (as the web game's makeWalkFrames does), so a head
					// that lags a pixel above the body on a contact pose never leaves a see-through line at the neck.
					if (r.y === headEnd - 1) addRun(groups.Body, sp, r.x, r.y, r.len, r.color, mirrored);
				} else if (r.y < legTop) addRun(groups.Body, sp, r.x, r.y, r.len, r.color, mirrored);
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
			if (gloves) {
				for (const side of ["L", "R"]) {
					// The stretched arm: an outlined bar from the glove's place to where it flew (set by setPunch).
					const arm = groups[`Arm${side}` as GroupName];
					const line = new Instance("Frame");
					line.Name = "Line";
					line.BorderSizePixel = 0;
					line.BackgroundColor3 = ARM_LINE;
					line.AnchorPoint = new Vector2(0.5, 0.5);
					line.ZIndex = arm.ZIndex;
					line.Parent = arm;
					const skin = line.Clone();
					skin.Name = "Skin";
					skin.BackgroundColor3 = ARM_SKIN;
					skin.Parent = arm;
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
	/** The body's offset in the current walk pose (picture pixels, + is down). */
	body: number;
	/** Boxing gloves: where each sits in the picture as drawn (centre, picture pixels). */
	gloves?: Vector2[];
	/** The gloves' current punch offsets (picture pixels, screen directions). */
	punch: Vector2[];
}

export function poseParts(pic: BillboardGui, hero: string, mirrored = false): PoseParts {
	const holder = pic.FindFirstChild("Pic");
	const groups: Partial<Record<GroupName, Frame>> = {};
	for (const g of GROUPS) groups[g] = holder?.FindFirstChild(g) as Frame | undefined;
	const sp = SPRITES[hero];
	const w = sp?.w ?? 1;
	let gloves: Vector2[] | undefined;
	const rows = GLOVES[hero];
	if (rows && sp) {
		gloves = rows.map((g) => {
			let sx = 0;
			let sy = 0;
			let n = 0;
			for (const [y, x0, x1] of g) {
				const len = x1 - x0 + 1;
				sx += ((x0 + x1 + 1) / 2) * len;
				sy += (y + 0.5) * len;
				n += len;
			}
			const cx = sx / n;
			return new Vector2(mirrored ? w - cx : cx, sy / n);
		});
	}
	return { h: sp?.h ?? 1, w, hop: HOP_ONLY.has(hero), groups, body: 0, gloves, punch: [Vector2.zero, Vector2.zero] };
}

/**
 * Moves the boxing gloves: `offsets` per glove (left, right as drawn) in picture pixels on screen.
 * A glove that has left its place shows the arm under it and a stretched arm out to it.
 */
export function setPunch(parts: PoseParts, offsets: Vector2[]) {
	if (!parts.gloves) return;
	parts.punch = offsets;
	const g = parts.groups;
	for (let i = 0; i < 2; i++) {
		const side = i === 0 ? "L" : "R";
		const o = offsets[i];
		const glove = g[`Glove${side}` as GroupName];
		const under = g[`Under${side}` as GroupName];
		const arm = g[`Arm${side}` as GroupName];
		if (glove) glove.Position = UDim2.fromScale(o.X / parts.w, (o.Y + parts.body) / parts.h);
		const out = o.Magnitude > 1.2;
		if (under) {
			under.Visible = out;
			under.Position = UDim2.fromScale(0, parts.body / parts.h);
		}
		if (!arm) continue;
		arm.Visible = out;
		if (!out) continue;
		// The bar runs from the glove's own place to just short of where it is now (the glove covers its end).
		const home = parts.gloves[i].add(new Vector2(0, parts.body));
		const mid = home.add(o.mul(0.5));
		const len = o.Magnitude;
		const rot = math.deg(math.atan2(o.Y, o.X));
		for (const [name, thick] of [["Line", 4], ["Skin", 2]] as const) {
			const f = arm.FindFirstChild(name) as Frame | undefined;
			if (!f) continue;
			f.Position = UDim2.fromScale(mid.X / parts.w, mid.Y / parts.h);
			f.Size = UDim2.fromScale((len + (name === "Line" ? 1 : 0)) / parts.w, thick / parts.h);
			f.Rotation = rot;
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
	parts.body = pose.body;
	if (parts.gloves) setPunch(parts, parts.punch);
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
