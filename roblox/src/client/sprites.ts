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

/** A BillboardGui showing the hero, feet at the adornee's position. */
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
		const holder = new Instance("Frame");
		holder.Name = "Pic";
		holder.BackgroundTransparency = 1;
		holder.Size = UDim2.fromScale(1, 1);
		holder.Parent = t;
		if (hasSprite(hero)) paintSprite(holder, hero, mirrored);
		else {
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
