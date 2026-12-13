// Draws a room's state in 3D space, seen from above: the arena (ring, tile map or open field),
// heroes as their pixel pictures on billboards, monsters, shots and skill zones.
// The game's 2D world (x right, y down, in pixels) maps to studs as (x * S, height, y * S).

import { TweenService, Workspace } from "@rbxts/services";
import { areaOf, BIG_SCALE, CENTER_X, CENTER_Y, ENEMIES, heroOf, RING, ROCKS, WORLD_H, WORLD_W, PLAYER_RADIUS } from "shared/gen/game";
import { BLOCK, ClassicMap, JUMP_HEIGHT, MapPad, T_BUSH, T_CRATE, T_FENCE, T_FLOOR, T_WALL, T_WATER, inBush, seesInto } from "shared/gen/maps";
import { royaleRadius } from "shared/gen/royale";
import { B, E, FLAG, P, Row, Snapshot, Z } from "shared/net";
import { buildGround, hasGround } from "./ground";
import { buildArenaMap, buildDungeonMap, buildOpenWorld, swayGrass } from "./maps3d";
import type { DungeonMap, OpenMap } from "shared/gen/world";
import { WebFx } from "./webfx";
import { billboardPad, enemyBillboard, hasSprite, heroBillboard, PoseParts, poseParts, S, setPose, setPunch, setSwords, SwordPose, spriteStuds, WALK_FRAME_TIME, WALK_POSES } from "./sprites";

/** How long a basic attack's swing lasts (web SWING_TIME). */
const SWING_TIME = 0.25;

const ease = (v: number) => 1 - (1 - v) * (1 - v);

export const toWorld = (x: number, y: number, h = 0) => new Vector3(x * S, h, y * S);

/** The floor picture (src/shared/grounds.ts) a stage uses, as in the web game. */
function groundOf(stage: string, map: number): string | undefined {
	if (stage === "duel" || stage === "pvp" || stage === "pve") return "ring";
	if (stage === "tutorial" || stage === "dojo") return "dojo";
	if (stage === "classic") return `classic${map}`;
	return undefined;
}

/**
 * Where something was at each snapshot (stamped with the server's game clock), so it can be
 * drawn moving evenly a little in the past, however unevenly the snapshots arrive.
 */
class Track {
	private ts: number[] = [];
	private ps: Vector2[] = [];
	add(t: number, p: Vector2) {
		const n = this.ts.size();
		if (n > 0 && t <= this.ts[n - 1]) {
			this.ps[n - 1] = p;
			return;
		}
		this.ts.push(t);
		this.ps.push(p);
		if (n + 1 > 10) {
			this.ts.remove(0);
			this.ps.remove(0);
		}
	}
	at(t: number): Vector2 {
		const n = this.ts.size();
		if (t <= this.ts[0]) return this.ps[0];
		for (let i = 0; i < n - 1; i++) {
			const t0 = this.ts[i];
			const t1 = this.ts[i + 1];
			if (t < t1) {
				const a = this.ps[i];
				const b = this.ps[i + 1];
				if (b.sub(a).Magnitude > 160) return t - t0 < (t1 - t0) / 2 ? a : b; // a teleport: no sliding across the map
				return a.Lerp(b, (t - t0) / (t1 - t0));
			}
		}
		return this.ps[n - 1];
	}
	last(): Vector2 {
		return this.ps[this.ps.size() - 1];
	}
}

const TEAM_COLORS = [Color3.fromHex("3b7dd8"), Color3.fromHex("d84b3b"), Color3.fromHex("3bd87a"), Color3.fromHex("c93bd8")];
const RED = Color3.fromHex("e0463c");
const BLUE = Color3.fromHex("3c78e0");

function part(props: Partial<WritableInstanceProperties<Part>>, parent: Instance): Part {
	const p = new Instance("Part");
	p.Anchored = true;
	p.CanCollide = false;
	p.CanQuery = false;
	p.CanTouch = false;
	p.CastShadow = false;
	p.TopSurface = Enum.SurfaceType.Smooth;
	p.BottomSurface = Enum.SurfaceType.Smooth;
	for (const [k, v] of pairs(props)) (p as unknown as Record<string, unknown>)[k as string] = v;
	p.Parent = parent;
	return p;
}

/** Colour hidden in a kind string ("fxo:orb:ff8800:4"), or one made up from the name. */
function kindColor(kind: string): Color3 {
	for (const bit of kind.split(":")) if (bit.size() === 6 && bit.match("^%x+$")[0] !== undefined) return Color3.fromHex(bit);
	let h = 0;
	for (let i = 1; i <= math.min(kind.size(), 12); i++) h = (h * 31 + string.byte(kind, i)[0]) % 997;
	return Color3.fromHSV(h / 997, 0.7, 1);
}

function label(text: string, size: number, color = new Color3(1, 1, 1)): TextLabel {
	const t = new Instance("TextLabel");
	t.BackgroundTransparency = 1;
	t.Text = text;
	t.TextColor3 = color;
	t.TextStrokeTransparency = 0.3;
	t.Font = Enum.Font.GothamBold;
	t.TextSize = size;
	return t;
}

/** Summons drawn bigger or smaller than their picture (the web's SUMMON_SCALE). */
const SUMMON_SCALE: Record<string, number> = { flamedragon: 1.4, quad: 1.25, echo: 0.85 };

/** The picture a hero is drawn with now, as the web game picks it (syncPlayers). */
function lookOf(r: Row, disguisedAs?: Row): string {
	if (disguisedAs) return disguisedAs[P.hero] as string;
	const hero = r[P.hero] as string;
	const def = heroOf(hero);
	if (((r[P.titan] as number) ?? 0) > 0 && hasSprite("titanform")) return "titanform"; // GIANT FORM
	const active2 = (r[P.active2] as number) ?? 0;
	if (active2 > 0 && def.skill2?.kind === "bat" && hasSprite("batform")) return "batform"; // BAT FORM
	if (active2 > 0 && hero === "gon" && hasSprite("gongrown")) return "gongrown"; // GROWN UP
	return hero;
}

function scaleOf(r: Row, look: string): number {
	const big = ((r[P.big] as number) ?? 0) > 0 ? BIG_SCALE : 1; // BIG LIGHT
	if (look === "titanform") return 2.6 * big;
	return (SUMMON_SCALE[look] ?? 1) * big;
}

/** VANISH: invisible to everyone else while it lasts. */
function invisible(r: Row): boolean {
	return ((r[P.flags] as number) & FLAG.dead) === 0 && ((r[P.active2] as number) ?? 0) > 0 && heroOf(r[P.hero] as string).skill2?.kind === "invis";
}

/** THE MAGICIAN: while he is a flock of doves, the hero himself is gone (for everyone). */
function doveForm(r: Row): boolean {
	return ((r[P.flags] as number) & (FLAG.dead | FLAG.barrier)) === FLAG.barrier && heroOf(r[P.hero] as string).skill2?.kind === "doves";
}

/** As the web's goneFromView: swallowed or possessing, in a domain we are not in, or in someone else's fog. */
function goneFromView(snap: Snapshot, me: Row | undefined, r: Row): boolean {
	const flags = r[P.flags] as number;
	if ((flags & FLAG.dead) !== 0) return false;
	if ((flags & FLAG.vanish) !== 0) return true;
	const id = r[P.id] as string;
	const owner = (r[P.owner] as string) ?? "";
	const root = owner !== "" ? owner : id;
	const mine = me !== undefined && ((me[P.domain] as number) ?? 0) > 0;
	if (mine && id !== snap.you && root !== me![P.link]) return true;
	if (!mine && ((r[P.domain] as number) ?? 0) > 0) return true;
	const x = r[P.x] as number;
	const y = r[P.y] as number;
	for (const z of snap.zones) {
		const kind = z[Z.kind] as string;
		if (kind.sub(1, 8) !== "fxf:fog:") continue;
		const fogOwner = kind.split(":")[3];
		if (fogOwner !== snap.you && math.sqrt(((z[Z.x] as number) - x) ** 2 + ((z[Z.y] as number) - y) ** 2) <= (z[Z.radius] as number)) return true;
	}
	return false;
}

/** How see-through a hero hiding in tall grass is drawn for us and teammates (0 = solid). */
const BUSH_FADE = 0.55;

function setFaded(v: HeroView, on: boolean) {
	if (v.faded === on) return;
	v.faded = on;
	for (const d of v.pic.GetDescendants()) {
		if (!d.IsA("GuiObject")) continue;
		let base = d.GetAttribute("a0") as number | undefined;
		if (base === undefined) {
			base = d.BackgroundTransparency;
			d.SetAttribute("a0", base);
		}
		if (base >= 1) continue;
		d.BackgroundTransparency = on ? 1 - (1 - base) * (1 - BUSH_FADE) : base;
	}
}

interface HeroView {
	root: Part;
	pic: BillboardGui;
	mirrored: boolean;
	hero: string;
	/** The picture drawn (the hero, or a form: GIANT FORM, BAT FORM, GROWN UP, the Trickster's disguise). */
	look: string;
	/** Drawn this much bigger (GIANT FORM 2.6x, BIG LIGHT 1.8x, a few summons). */
	scale: number;
	info: BillboardGui;
	hpFill: Frame;
	name: TextLabel;
	ring: Part;
	track: Track;
	to: Vector2;
	/** Where the hero is drawn now (our own: where this device moved it). */
	drawn: Vector2;
	parts: PoseParts;
	size: Vector2;
	aim: number;
	walkT: number;
	walkStill: number;
	walkFrame?: number;
	/** Drawn see-through: we or a teammate standing in tall grass (foes can't see them). */
	faded?: boolean;
	swing: number;
	dashing: boolean;
	dashFrom?: Vector2;
	dashAge: number;
	lastHp: number;
	attackSeq: number;
	skillSeq: number;
	skill2Seq: number;
	/** Carried by the server (latch): a jump pad's flight draws as an arc when on a pad's path. */
	latched?: boolean;
	/** Three-Blade Ronin's swords acting out a skill: which (1 Q, 2 E) and for how long so far. */
	skillAnim?: { slot: number; t: number };
}

interface ThingView {
	part: Part;
	from: Vector2;
	to: Vector2;
	track?: Track;
	extra?: Instance;
	/** Pixel-art monsters: the picture showing (STONE WALL rocks change it as they crack). */
	look?: string;
	pic?: BillboardGui;
}

/** STONE WALL: the rock's look by its HP (whole, cracked, crumbling), as on the web. */
function rockWallLook(hp: number, maxHp: number): string {
	const f = hp / math.max(1, maxHp);
	return f > 0.66 ? "rockwall" : f > 0.33 ? "rockwall_1" : "rockwall_2";
}

export class WorldView {
	readonly folder = new Instance("Folder");
	private arena = new Instance("Folder");
	private arenaKey = "";
	private heroes = new Map<string, HeroView>();
	/** Heroes drawn on the last snapshot (foes in tall grass, VANISH, fog... are left out). */
	private shown = new Set<string>();
	/** Is this hero drawn for us (auto-aim only picks heroes we can see)? */
	shows(id: string): boolean {
		return this.shown.has(id);
	}
	private enemies = new Map<string, ThingView>();
	private bullets = new Map<string, ThingView>();
	private storm?: Part[];
	/** The server game time being drawn (a little behind the newest snapshot). */
	renderT = 0;
	/** The newest snapshot's time. */
	private snapT = 0;
	/** Where the camera looks (world pixels), the player's own hero when they have one. */
	focus = new Vector2(CENTER_X, CENTER_Y);
	onHurt?: (x: number, y: number, amount: number, mine: boolean) => void;
	onCast?: (x: number, y: number, aim: number, kind: "attack" | "skill" | "skill2", hero: string) => void;

	/** The web game's own effect code: shots, swings, skills, zones. */
	readonly fx: WebFx;

	constructor() {
		this.folder.Name = "RiftbornWorld";
		this.fx = new WebFx(this.folder);
		this.arena.Name = "Arena";
		this.arena.Parent = this.folder;
		this.folder.Parent = Workspace;
	}

	destroy() {
		// Off screen at once; the many effect Frames are destroyed a part at a time over the next
		// frames (one Destroy of everything can run past Roblox's script time limit).
		const folder = this.folder;
		folder.Parent = undefined;
		task.spawn(() => {
			const kids = folder.GetDescendants().filter((d) => d.IsA("BasePart"));
			for (let i = 0; i < kids.size(); i++) {
				kids[i].Destroy();
				if (i % 4 === 3) task.wait();
			}
			folder.Destroy();
		});
	}

	// ---------------------------------------------------------------- arena

	private buildArena(snap: Snapshot) {
		const area = areaOf(snap.stage, snap.map);
		const key = `${snap.stage}:${snap.map}`;
		if (key === this.arenaKey) return;
		this.arenaKey = key;
		this.arena.ClearAllChildren();
		this.storm = undefined;
		const ground = groundOf(snap.stage, snap.map);
		const st = snap.stage;
		// (Part-built maps can take a few frames: built in their own thread, which may pause between batches.)
		const into = new Instance("Folder");
		into.Name = "Map";
		into.Parent = this.arena;
		if (st === "world") task.spawn(() => buildOpenWorld(into, area as OpenMap));
		else if (st === "dungeon" || st === "abyss" || st === "heaven" || st === "glitch") task.spawn(() => buildDungeonMap(into, area as DungeonMap));
		else if (st === "classic" || st === "royale") task.spawn(() => buildArenaMap(into, area as ClassicMap));
		else if (ground !== undefined && hasGround(ground)) buildGround(ground, this.arena);
		else if (typeIs(area, "table")) this.buildMap(area as ClassicMap);
		else if (area === true) this.buildRing();
		else this.buildField();
	}

	private buildField() {
		const f = this.arena;
		part({ Size: new Vector3(WORLD_W * S + 40, 1, WORLD_H * S + 40), Position: toWorld(CENTER_X, CENTER_Y, -0.5), Color: Color3.fromHex("3a2f2a"), Material: Enum.Material.Slate }, f);
		part({ Size: new Vector3(WORLD_W * S, 1, WORLD_H * S), Position: toWorld(CENTER_X, CENTER_Y, -0.45), Color: Color3.fromHex("5b4a3c"), Material: Enum.Material.Sand }, f);
		for (const r of ROCKS) {
			part({ Shape: Enum.PartType.Cylinder, Size: new Vector3(4, r.r * 2 * S, r.r * 2 * S), CFrame: new CFrame(toWorld(r.x, r.y, 2)).mul(CFrame.Angles(0, 0, math.pi / 2)), Color: Color3.fromHex("3d3436"), Material: Enum.Material.Basalt }, f);
		}
	}

	private buildRing() {
		const f = this.arena;
		const h = RING.half;
		part({ Size: new Vector3(WORLD_W * S, 1, WORLD_H * S), Position: toWorld(CENTER_X, CENTER_Y, -1.5), Color: Color3.fromHex("1c1830"), Material: Enum.Material.SmoothPlastic }, f);
		part({ Size: new Vector3(h * 2 * S + 3, 1, h * 2 * S + 3), Position: toWorld(RING.x, RING.y, -0.6), Color: Color3.fromHex("2a2a40"), Material: Enum.Material.SmoothPlastic }, f);
		part({ Size: new Vector3(h * 2 * S, 1, h * 2 * S), Position: toWorld(RING.x, RING.y, -0.5), Color: Color3.fromHex("d9d2c4"), Material: Enum.Material.Fabric }, f);
		const corner = (sx: number, sy: number, c: Color3) =>
			part({ Size: new Vector3(0.8, 4, 0.8), Position: toWorld(RING.x + sx * h, RING.y + sy * h, 2), Color: c, Material: Enum.Material.Metal }, f);
		corner(-1, -1, RED);
		corner(1, 1, BLUE);
		corner(1, -1, new Color3(0.9, 0.9, 0.9));
		corner(-1, 1, new Color3(0.9, 0.9, 0.9));
		for (const [i, y] of [[0, 1.2], [1, 2.2], [2, 3.2]] as const) {
			const c = i === 1 ? new Color3(1, 1, 1) : RED;
			part({ Size: new Vector3(h * 2 * S, 0.15, 0.15), Position: new Vector3(RING.x * S, y, (RING.y - h) * S), Color: c, Material: Enum.Material.Neon }, f);
			part({ Size: new Vector3(h * 2 * S, 0.15, 0.15), Position: new Vector3(RING.x * S, y, (RING.y + h) * S), Color: c, Material: Enum.Material.Neon }, f);
			part({ Size: new Vector3(0.15, 0.15, h * 2 * S), Position: new Vector3((RING.x - h) * S, y, RING.y * S), Color: c, Material: Enum.Material.Neon }, f);
			part({ Size: new Vector3(0.15, 0.15, h * 2 * S), Position: new Vector3((RING.x + h) * S, y, RING.y * S), Color: c, Material: Enum.Material.Neon }, f);
		}
	}

	private buildMap(m: ClassicMap) {
		const f = this.arena;
		const th = m.theme;
		const col = (hex: string) => Color3.fromHex(hex.gsub("#", "")[0]);
		const w = m.cols * BLOCK;
		const h = m.rows * BLOCK;
		part({ Size: new Vector3(w * S + 6, 1, h * S + 6), Position: toWorld(m.ox + w / 2, m.oy + h / 2, -0.6), Color: col(th.wall), Material: Enum.Material.Slate }, f);
		part({ Size: new Vector3(w * S, 1, h * S), Position: toWorld(m.ox + w / 2, m.oy + h / 2, -0.5), Color: col(th.floor), Material: Enum.Material.Grass }, f);
		const style: Record<number, { color: Color3; height: number; mat: Enum.Material; transparency?: number }> = {
			[T_WALL]: { color: col(th.wallTop), height: 3, mat: Enum.Material.Brick },
			[T_CRATE]: { color: col(th.crateTop), height: 2, mat: Enum.Material.WoodPlanks },
			[T_FENCE]: { color: col(th.fenceTop), height: 1.4, mat: Enum.Material.Wood },
			[T_BUSH]: { color: col(th.bush), height: 1.8, mat: Enum.Material.LeafyGrass, transparency: 0.15 },
			[T_WATER]: { color: col(th.water), height: 0.1, mat: Enum.Material.Glass, transparency: 0.25 },
		};
		// Neighbouring tiles of one kind in a row become one part.
		for (let row = 0; row < m.rows; row++) {
			let c = 0;
			while (c < m.cols) {
				const t = m.tiles[row * m.cols + c];
				let len = 1;
				while (c + len < m.cols && m.tiles[row * m.cols + c + len] === t) len++;
				const st = style[t];
				if (t !== T_FLOOR && st) {
					const x = m.ox + (c + len / 2) * BLOCK;
					const y = m.oy + (row + 0.5) * BLOCK;
					part({ Size: new Vector3(len * BLOCK * S, st.height, BLOCK * S), Position: toWorld(x, y, st.height / 2 - 0.05), Color: st.color, Material: st.mat, Transparency: st.transparency ?? 0 }, f);
				} else if (t === T_FLOOR && (row + c) % 2 === 0) {
					// Checker squares on the floor, like the web maps.
					for (let k = 0; k < len; k++) {
						if ((row + c + k) % 2 !== 0) continue;
						part({ Size: new Vector3(BLOCK * S, 0.05, BLOCK * S), Position: toWorld(m.ox + (c + k + 0.5) * BLOCK, m.oy + (row + 0.5) * BLOCK, 0.01), Color: col(th.floor2), Material: Enum.Material.Grass }, f);
					}
				}
				c += len;
			}
		}
	}

	private updateStorm(snap: Snapshot) {
		if (snap.stage !== "royale" || snap.phase !== "fight") {
			if (this.storm) for (const p of this.storm) p.Transparency = 1;
			return;
		}
		if (!this.storm) {
			this.storm = [];
			for (let i = 0; i < 48; i++) this.storm.push(part({ Color: Color3.fromHex("8a3cff"), Material: Enum.Material.Neon, Transparency: 0.4 }, this.arena));
		}
		const r = royaleRadius(snap.phaseTimer);
		const m = areaOf("royale") as ClassicMap;
		const cx = m.ox + (m.cols * BLOCK) / 2;
		const cy = m.oy + (m.rows * BLOCK) / 2;
		const n = this.storm.size();
		for (let i = 0; i < n; i++) {
			const a = (i / n) * math.pi * 2;
			const seg = ((2 * math.pi * r) / n) * S;
			const p = this.storm[i];
			p.Transparency = r > 4000 ? 1 : 0.4;
			p.Size = new Vector3(seg, 3, 0.3);
			p.CFrame = new CFrame(toWorld(cx + math.cos(a) * r, cy + math.sin(a) * r, 1.5)).mul(CFrame.Angles(0, -a + math.pi / 2, 0));
		}
	}

	// ---------------------------------------------------------------- updates

	/** A new snapshot arrived: things start gliding from where they are to the new spots. */
	apply(snap: Snapshot) {
		this.buildArena(snap);
		this.updateStorm(snap);
		this.snapT = snap.t;
		this.fx.setSnapshot(snap);
		const me = snap.players.find((r) => r[P.id] === snap.you);
		const myTeam = me ? (me[P.team] as number) : -1;
		const area = areaOf(snap.stage, snap.map);
		const map = typeIs(area, "table") ? (area as ClassicMap) : undefined;
		this.jumpPads = map?.pads?.filter((d) => d.kind === "jump") ?? [];

		const seen = new Set<string>();
		this.shown = seen;
		for (const r of snap.players) {
			const id = r[P.id] as string;
			const flags = r[P.flags] as number;
			const dead = (flags & FLAG.dead) !== 0;
			const owner = r[P.owner] as string;
			const ally = id === snap.you || owner === snap.you || (myTeam > 0 && r[P.team] === myTeam && snap.stage === "classic");
			// Classic / Royale: foes hiding in tall grass stay hidden unless we are close enough to see in.
			const x = r[P.x] as number;
			const y = r[P.y] as number;
			const isMe = id === snap.you;
			// Gone from the map (swallowed, possessing, in a domain we are not in, in someone else's fog, VANISH,
			// THE MAGICIAN's doves): as the web game, others don't see it; our own hero shows as a faint ghost.
			const gone = goneFromView(snap, me, r) || invisible(r);
			const bushHidden = !!map && !ally && me !== undefined && inBush(map, x, y) && !seesInto(map, me[P.x] as number, me[P.y] as number, x, y);
			if (dead || (gone && !isMe) || doveForm(r) || bushHidden || (flags & FLAG.late) !== 0) continue;
			seen.add(id);
			this.updateHero(id, r, ally, isMe, snap);
			// We and our teammates in tall grass: see-through on our screens (foes don't see them at all).
			const v = this.heroes.get(id);
			if (v) setFaded(v, (!!map && ally && inBush(map, x, y)) || gone);
		}
		for (const [id, v] of this.heroes) if (!seen.has(id)) {
			v.root.Destroy();
			this.heroes.delete(id);
			this.fx.heroGone(id);
		}
		const myRow = me && ((me[P.flags] as number) & FLAG.dead) === 0 ? me : undefined;
		if (myRow) this.focus = new Vector2(myRow[P.x] as number, myRow[P.y] as number);
		else if (snap.stage === "classic" || snap.stage === "royale") {
			const m2 = area as ClassicMap;
			if (typeIs(area, "table")) this.focus = new Vector2(m2.ox + (m2.cols * BLOCK) / 2, m2.oy + (m2.rows * BLOCK) / 2);
		} else this.focus = new Vector2(CENTER_X, CENTER_Y);

		this.syncThings(this.enemies, snap.enemies, E.id, (r) => this.newEnemy(r), (v, r) => this.updateEnemy(v, r));
		this.syncThings(this.bullets, snap.bullets, B.id, (r) => this.newBullet(r), (v, r) => {
			v.to = new Vector2(r[B.x] as number, r[B.y] as number);
			v.track!.add(this.snapT, v.to);
		});
	}

	private currentPos(v: ThingView) {
		return v.track ? v.track.at(this.renderT) : v.to;
	}

	private syncThings(views: Map<string, ThingView>, rows: Row[], idIdx: number, make: (r: Row) => ThingView, update: (v: ThingView, r: Row) => void) {
		const seen = new Set<string>();
		for (const r of rows) {
			const id = r[idIdx] as string;
			seen.add(id);
			let v = views.get(id);
			if (!v) {
				v = make(r);
				views.set(id, v);
			}
			update(v, r);
		}
		for (const [id, v] of views) if (!seen.has(id)) {
			v.part.Destroy();
			views.delete(id);
		}
	}

	private updateHero(id: string, r: Row, ally: boolean, mine: boolean, snap: Snapshot) {
		const hero = r[P.hero] as string;
		const flags0 = r[P.flags] as number;
		const aim = r[P.aim] as number;
		const mirrored = math.cos(aim) < -0.05;
		// The Trickster looks like one of our own side to us (his rivals); his own player sees the disguise too.
		const dId = (r[P.disguise] as string) ?? "";
		const disguisedAs = hero === "loki" && dId !== "" && (!ally || mine || r[P.owner] === snap.you) ? snap.players.find((q) => q[P.id] === dId) : undefined;
		const look = lookOf(r, disguisedAs);
		let v = this.heroes.get(id);
		if (!v || v.hero !== hero || v.look !== look) {
			v?.root.Destroy();
			v = this.newHero(id, r, mine, look);
			this.heroes.set(id, v);
		}
		if (v.mirrored !== mirrored) {
			v.pic.Destroy();
			v.pic = heroBillboard(look, mirrored);
			v.pic.Adornee = v.root;
			v.pic.Parent = v.root;
			v.mirrored = mirrored;
			v.parts = poseParts(v.pic, look, mirrored);
			v.faded = undefined; // a fresh picture: fade it again if it should be
		}
		const scale = scaleOf(r, look);
		if (v.scale !== scale) {
			v.scale = scale;
			v.info.StudsOffset = new Vector3(0, v.size.Y * scale + 0.9, 0);
		}
		v.to = new Vector2(r[P.x] as number, r[P.y] as number);
		v.latched = ((r[P.latch] as number) ?? 0) > 0;
		v.track.add(this.snapT, v.to);
		const hp = r[P.hp] as number;
		const maxHp = math.max(1, r[P.maxHp] as number);
		v.hpFill.Size = UDim2.fromScale(math.clamp(hp / maxHp, 0, 1), 1);
		v.hpFill.BackgroundColor3 = mine ? Color3.fromHex("4ade80") : ally ? Color3.fromHex("60a5fa") : Color3.fromHex("ef4444");
		const stunned = (r[P.stun] as number) > 0;
		v.name.Text = `${disguisedAs && !mine ? disguisedAs[P.name] : r[P.name]}${stunned ? "  ★" : ""}`;
		if (math.abs(hp - v.lastHp) > 0.5) {
			this.onHurt?.(v.drawn.X, v.drawn.Y, v.lastHp - hp, mine);
			if (hp < v.lastHp) this.fx.playHit(v.drawn.X, v.drawn.Y - 10);
		}
		v.aim = aim;
		v.lastHp = hp;
		const seqs: [number, "attack" | "skill" | "skill2"][] = [
			[r[P.attackSeq] as number, "attack"],
			[r[P.skillSeq] as number, "skill"],
			[r[P.skill2Seq] as number, "skill2"],
		];
		// New attacks and skills (their counters went up): the web game's effects, and the swing pose.
		const chest = v.drawn.Y - 5 * 1.5;
		// Skills are drawn where the server has the hero now: dash skills have already carried him
		// to the end (the web draws them from there); the hero on screen (ours too) is a moment behind.
		const castX = r[P.x] as number;
		const castY = (r[P.y] as number) - 5 * 1.5;
		if (seqs[0][0] !== v.attackSeq) {
			v.swing = SWING_TIME;
			this.fx.playAttack(id, v.drawn.X, chest, aim);
		}
		if (seqs[1][0] !== v.skillSeq) {
			if (heroOf(hero).skill.kind === "jab") v.swing = SWING_TIME;
			if (v.parts.swords?.skillMoves) v.skillAnim = { slot: 1, t: 0 };
			this.fx.playSkill(id, "skill", castX, castY, aim);
		}
		if (seqs[2][0] !== v.skill2Seq) {
			if (v.parts.swords?.skillMoves) v.skillAnim = { slot: 2, t: 0 };
			this.fx.playSkill(id, "skill2", castX, castY, aim);
		}
		const dashing = (flags0 & FLAG.dashing) !== 0;
		if (dashing && !v.dashing) {
			v.dashFrom = v.drawn;
			v.dashAge = 0;
		}
		v.dashing = dashing;
		v.attackSeq = seqs[0][0];
		v.skillSeq = seqs[1][0];
		v.skill2Seq = seqs[2][0];
		const flags = r[P.flags] as number;
		v.pic.Enabled = true;
		// a gold glow under a shielded hero (SAND SHIELD draws its own sand dome instead)
		const glow = (flags & FLAG.barrier) !== 0 && r[P.hero] !== "gaara";
		v.ring.Color = glow ? Color3.fromHex("facc15") : new Color3(0, 0, 0);
		v.ring.Material = glow ? Enum.Material.Neon : Enum.Material.SmoothPlastic;
	}

	private newHero(id: string, r: Row, mine: boolean, look: string): HeroView {
		const hero = r[P.hero] as string;
		const x = r[P.x] as number;
		const y = r[P.y] as number;
		const root = part({ Name: id, Size: new Vector3(0.2, 0.2, 0.2), Transparency: 1, Position: toWorld(x, y, 0) }, this.folder);
		// A soft shadow at the feet, like the web game's.
		const ring = part({ Shape: Enum.PartType.Cylinder, Size: new Vector3(0.05, PLAYER_RADIUS * 2 * S, PLAYER_RADIUS * 2 * S), CFrame: new CFrame(toWorld(x, y, 0.03)).mul(CFrame.Angles(0, 0, math.pi / 2)), Color: new Color3(0, 0, 0), Material: Enum.Material.SmoothPlastic, Transparency: 0.6 }, root);
		const pic = heroBillboard(look, false);
		pic.Adornee = root;
		pic.Parent = root;
		const info = new Instance("BillboardGui");
		const size = spriteStuds(look);
		info.Size = UDim2.fromOffset(120, 34);
		info.StudsOffset = new Vector3(0, size.Y + 0.9, 0); // above the head on screen (the camera looks down)
		info.StudsOffsetWorldSpace = new Vector3(0, 2.5, 0); // nearer the camera than effects, so names and HP bars stay on top (as on the web)
		info.Adornee = root;
		info.LightInfluence = 0;
		info.Parent = root;
		const name = label(heroOf(hero).name, 12);
		name.Size = new UDim2(1, 0, 0, 16);
		name.Parent = info;
		const bar = new Instance("Frame");
		bar.Size = new UDim2(0.7, 0, 0, 7);
		bar.Position = new UDim2(0.15, 0, 0, 20);
		bar.BackgroundColor3 = Color3.fromHex("1f1f2a");
		bar.BorderSizePixel = 0;
		bar.Parent = info;
		const fill = new Instance("Frame");
		fill.BorderSizePixel = 0;
		fill.Size = UDim2.fromScale(1, 1);
		fill.Parent = bar;
		const pos = new Vector2(x, y);
		const track = new Track();
		track.add(this.snapT, pos);
		if (hero === "gunbot" || hero === "gladiator") name.Visible = false; // a crowd of name tags would bury the squad (as on the web)
		if (hero === "gladiator") {
			// Agamemnon's gladiators are drawn at 0.65 of a hero's size: a shorter, thinner bar and a smaller shadow to match.
			bar.Size = new UDim2(0.4, 0, 0, 5);
			bar.Position = new UDim2(0.3, 0, 0, 23);
			ring.Size = new Vector3(0.05, PLAYER_RADIUS * 1.3 * S, PLAYER_RADIUS * 1.3 * S);
		}
		return { root, pic, mirrored: false, hero, look, scale: 1, info, hpFill: fill, name, ring, track, to: pos, drawn: pos, parts: poseParts(pic, look), size, aim: r[P.aim] as number, walkT: 0, walkStill: 0, swing: 0, dashing: false, dashAge: 0, lastHp: r[P.hp] as number, attackSeq: r[P.attackSeq] as number, skillSeq: r[P.skillSeq] as number, skill2Seq: r[P.skill2Seq] as number };
	}

	private newEnemy(r: Row): ThingView {
		const kind = r[E.kind] as string;
		const def = ENEMIES[kind as keyof typeof ENEMIES];
		const radius = (def?.radius ?? 8) * 1.5;
		const x = r[E.x] as number;
		const y = r[E.y] as number;
		const p = part({ Shape: Enum.PartType.Ball, Size: Vector3.one.mul(radius * 2 * S), Position: toWorld(x, y, radius * S), Color: kindColor(kind), Material: Enum.Material.SmoothPlastic }, this.folder);
		// Monsters with pixel art (straw dummies, Block Crafter's blocks, STONE WALL rocks) are drawn as in the web game.
		const look = kind === "rockwall" ? rockWallLook(r[E.hp] as number, r[E.maxHp] as number) : kind;
		const pic = enemyBillboard(look);
		if (pic) {
			p.Transparency = 1;
			p.Size = Vector3.one.mul(0.2);
			pic.Adornee = p;
			pic.Parent = p;
			if (kind === "rockwall") {
				// The rock bursts up out of the ground (grows from its foot, with a little overshoot).
				const full = pic.Size;
				const off = pic.StudsOffset;
				pic.Size = new UDim2(full.X.Scale, 0, full.Y.Scale * 0.05, 0);
				pic.StudsOffset = off.sub(new Vector3(0, full.Y.Scale * 0.475, 0));
				TweenService.Create(pic, new TweenInfo(0.26, Enum.EasingStyle.Back, Enum.EasingDirection.Out), { Size: full, StudsOffset: off }).Play();
			}
		}
		const info = new Instance("BillboardGui");
		info.Size = UDim2.fromOffset(110, 30);
		info.StudsOffset = new Vector3(0, radius * S + 1, 0);
		info.StudsOffsetWorldSpace = new Vector3(0, 2.5, 0);
		info.LightInfluence = 0;
		info.Parent = p;
		const name = label(def?.boss ? string.upper(kind) : "", def?.boss ? 14 : 10, def?.boss ? Color3.fromHex("fca5a5") : undefined);
		name.Size = new UDim2(1, 0, 0, 14);
		name.Parent = info;
		const bar = new Instance("Frame");
		bar.Name = "Bar";
		bar.Visible = !def?.block; // blocks show no bar: STONE WALL rocks crack instead
		bar.Size = new UDim2(def?.boss ? 1 : 0.5, 0, 0, 5);
		bar.Position = new UDim2(def?.boss ? 0 : 0.25, 0, 0, 16);
		bar.BackgroundColor3 = Color3.fromHex("1f1f2a");
		bar.BorderSizePixel = 0;
		bar.Parent = info;
		const fill = new Instance("Frame");
		fill.Name = "Fill";
		fill.BorderSizePixel = 0;
		fill.BackgroundColor3 = Color3.fromHex("ef4444");
		fill.Size = UDim2.fromScale(1, 1);
		fill.Parent = bar;
		const pos = new Vector2(x, y);
		const track = new Track();
		track.add(this.snapT, pos);
		return { part: p, from: pos, to: pos, track, extra: fill, look, pic };
	}

	private updateEnemy(v: ThingView, r: Row) {
		v.to = new Vector2(r[E.x] as number, r[E.y] as number);
		v.track!.add(this.snapT, v.to);
		const fill = v.extra as Frame;
		fill.Size = UDim2.fromScale(math.clamp((r[E.hp] as number) / math.max(1, r[E.maxHp] as number), 0, 1), 1);
		v.part.Material = (r[E.hitFlash] as number) > 0 ? Enum.Material.Neon : Enum.Material.SmoothPlastic;
		if (r[E.kind] === "rockwall" && v.pic) {
			// STONE WALL: cracks show as the rock is hit.
			const look = rockWallLook(r[E.hp] as number, r[E.maxHp] as number);
			if (look !== v.look) {
				const pic = enemyBillboard(look);
				if (pic) {
					pic.Adornee = v.part;
					pic.Parent = v.part;
					v.pic.Destroy();
					v.pic = pic;
					v.look = look;
				}
			}
		}
	}

	private newBullet(r: Row): ThingView {
		// Only tracked here: the web game's code draws the shot with its own picture (webfx.ts).
		const p = part({ Size: Vector3.one.mul(0.1), Transparency: 1, Position: toWorld(r[B.x] as number, r[B.y] as number, 1.2) }, this.folder);
		const pos = new Vector2(r[B.x] as number, r[B.y] as number);
		const track = new Track();
		track.add(this.snapT, pos);
		return { part: p, from: pos, to: pos, track };
	}

	/**
	 * Every frame: everything is drawn where it was at `renderT` on the server's clock, our own
	 * hero where this device has moved it (`mine`).
	 */
	step(renderT: number, dt: number, view: [number, number, number, number], myId?: string, mine?: Vector2) {
		this.renderT = renderT;
		for (const [id, v] of this.heroes) {
			const p = id === myId && mine ? mine : v.track.at(renderT);
			this.animateHero(v, p, dt);
			this.fx.heroAt(id, v.hero, v.drawn.X, v.drawn.Y, (v.size.X * v.scale) / S, (v.size.Y * v.scale) / S);
		}
		for (const [, v] of this.enemies) {
			const p = this.currentPos(v);
			v.part.Position = toWorld(p.X, p.Y, v.part.Size.Y / 2);
		}
		for (const [, v] of this.bullets) {
			const p = this.currentPos(v);
			v.part.Position = toWorld(p.X, p.Y, 1.2);
		}
		const walkers: Vector2[] = [];
		for (const [, v] of this.heroes) walkers.push(v.drawn);
		swayGrass(os.clock(), dt, view, walkers);
		this.fx.step(dt, view, (id) => {
			const b = this.bullets.get(id);
			return b ? this.currentPos(b) : undefined;
		});
	}

	/** Where a hero is drawn now. */
	heroAt(id: string): Vector2 | undefined {
		return this.heroes.get(id)?.drawn;
	}

	/**
	 * Moves a hero to `p` and animates it as the web game does (GameScene.syncPlayers): the walk poses
	 * with a low hop and squash on every step and a puff of dust where a foot lands, a small step into
	 * a basic attack's hit, and the dash burst.
	 */
	private jumpPads: MapPad[] = [];

	/** 0..1 height of a jump pad flight at p (0 when not flying). */
	private jumpArc(v: HeroView, p: Vector2): number {
		if (!v.latched) return 0;
		for (const d of this.jumpPads) {
			const ax = d.tx - d.x;
			const ay = d.ty - d.y;
			const len2 = ax * ax + ay * ay;
			const f = ((p.X - d.x) * ax + (p.Y - d.y) * ay) / len2;
			if (f <= 0 || f >= 1) continue;
			const off = math.abs((p.X - d.x) * ay - (p.Y - d.y) * ax) / math.sqrt(len2);
			if (off < 8) return math.sin(math.pi * f);
		}
		return 0;
	}

	private punchGloves(v: HeroView) {
		let ext = 0;
		if (v.swing > 0) {
			const t = 1 - v.swing / SWING_TIME;
			// Cock back, snap out, hold on the hit, pull home.
			ext = t < 0.18 ? -0.2 * ease(t / 0.18) : t < 0.3 ? -0.2 + 1.2 * ease((t - 0.18) / 0.12) : t < 0.55 ? 1 : 1 - ease((t - 0.55) / 0.45);
		}
		if (ext === 0 && v.parts.punch[0] === Vector2.zero && v.parts.punch[1] === Vector2.zero) return;
		const dir = new Vector2(math.cos(v.aim), math.sin(v.aim) * 0.75);
		const reach = v.look === "piarre" ? 13 : 9; // picture pixels (The Grim Reaper, was Champ Piaare: long-reach boxer, finer picture)
		const hand = v.attackSeq % 2; // which glove punches: left and right in turn
		const offsets = [Vector2.zero, Vector2.zero];
		if (ext !== 0) {
			offsets[hand] = dir.mul(reach * ext);
			offsets[1 - hand] = dir.mul(-1 * math.max(0, ext));
		}
		setPunch(v.parts, offsets);
	}

	/**
	 * Hand swords (Three-Blade Ronin's two, Flowing Blade's one): at rest they point up; a basic attack
	 * winds them back and cuts through the aim (two cross in an X), the way flipping on each attack.
	 * The sword in his teeth stays still.
	 */
	private slashSwords(v: HeroView) {
		const rig = v.parts.swords;
		if (!rig) return;
		// The aim in the unmirrored picture (seen from above, so up/down is shortened).
		const aim = math.atan2(math.sin(v.aim) * 0.75, math.cos(v.aim) * (v.mirrored ? -1 : 1));
		const t = v.swing > 0 ? 1 - v.swing / SWING_TIME : -1;
		const way = v.attackSeq % 2 === 0 ? 1 : -1;
		const turn = (a: number, b: number, k: number) => a + (((b - a + math.pi) % (2 * math.pi)) - math.pi) * k;
		const poses: SwordPose[] = [];
		const sk = v.skillAnim;
		if (sk && rig.hands.size() === 1) {
			// Flowing Blade: TIDE ROLL is one long sweeping cut through the aim; DAWN DANCE spins the
			// blade once all the way round him with the fire.
			const st = sk.t;
			const idle = rig.idle[0];
			let angle = idle;
			let ext = 0;
			if (sk.slot === 1) {
				const from = aim - way * math.rad(120);
				const to = aim + way * math.rad(90);
				if (st < 0.08) angle = turn(idle, from, ease(st / 0.08));
				else if (st < 0.26) {
					const k = 1 - (1 - (st - 0.08) / 0.18) ** 3;
					angle = from + (to - from) * k;
					ext = 4 * k;
				} else if (st < 0.42) {
					angle = to;
					ext = 4;
				} else {
					const k = ease(math.min(1, (st - 0.42) / 0.23));
					angle = turn(to, idle, k);
					ext = 4 * (1 - k);
				}
			} else {
				const start = aim - 1.2;
				if (st < 0.06) angle = turn(idle, start, st / 0.06);
				else if (st < 0.55) {
					angle = start + 2 * math.pi * (1 - (1 - (st - 0.06) / 0.49) ** 3) * way;
					ext = 2;
				} else angle = turn(start, idle, ease(math.min(1, (st - 0.55) / 0.2)));
			}
			setSwords(v.parts, [{ angle, dx: math.cos(angle) * ext, dy: math.sin(angle) * ext * 0.6 }]);
			return;
		}
		if (sk) {
			// Skills: DEMON CUT trails both blades behind through the dash, then one full spinning cut
			// where he lands; CYCLONE SLASH whirls them round him, then flings them wide.
			const st = sk.t;
			for (let i = 0; i < 2; i++) {
				const idle = rig.idle[i];
				const side = i === 0 ? -1 : 1;
				let angle = idle;
				let ext = 0;
				if (sk.slot === 1) {
					const back = aim + math.pi + side * 0.35;
					if (st < 0.06) angle = turn(idle, back, st / 0.06);
					else if (st < 0.25) angle = back;
					else if (st < 0.45) {
						angle = back + 2 * math.pi * (1 - (1 - (st - 0.25) / 0.2) ** 3);
						ext = 2;
					} else angle = turn(back, idle, ease(math.min(1, (st - 0.45) / 0.2)));
				} else {
					const wide = aim + side * 1.0;
					if (st < 1.2) {
						angle = idle + st * 16 * (st < 0.15 ? st / 0.15 : 1);
						ext = 2;
					} else if (st < 1.35) {
						angle = wide;
						ext = 3;
					} else angle = turn(wide, idle, ease(math.min(1, (st - 1.35) / 0.2)));
				}
				poses.push({ angle, dx: math.cos(angle) * ext, dy: math.sin(angle) * ext });
			}
			setSwords(v.parts, poses);
			return;
		}
		const n = rig.hands.size();
		for (let i = 0; i < n; i++) {
			const idle = rig.idle[i];
			const sign = i === 1 || n === 1 ? way : -way; // two blades cut opposite ways
			const from = aim - sign * math.rad(115);
			const to = aim + sign * math.rad(75);
			const tt = t - (i === 0 && n === 2 ? 0.05 : 0); // the second blade a beat behind
			let angle = idle;
			let ext = 0;
			if (t < 0 || tt < 0) angle = idle;
			else if (tt < 0.2) angle = turn(idle, from, ease(tt / 0.2)); // wind up
			else if (tt < 0.45) {
				const k = 1 - (1 - (tt - 0.2) / 0.25) ** 3; // the cut, fast then easing
				angle = from + (to - from) * k;
				ext = k;
			} else if (tt < 0.65) {
				angle = to; // hold on the hit
				ext = 1;
			} else {
				const k = ease((tt - 0.65) / 0.35); // back to rest
				angle = turn(to, idle, k);
				ext = 1 - k;
			}
			const reach = i === 0 && n === 2 ? 4 : 3;
			poses.push({ angle, dx: math.cos(aim) * reach * ext, dy: math.sin(aim) * reach * ext });
		}
		setSwords(v.parts, poses);
	}

	private animateHero(v: HeroView, p: Vector2, dt: number) {
		const moved = p.sub(v.drawn).Magnitude;
		v.drawn = p;
		if (moved > 0.15) {
			v.walkT += dt;
			v.walkStill = 0;
		} else {
			v.walkStill += dt;
			if (v.walkStill > 0.1) v.walkT = 0; // a missed frame is not a stop
		}
		const walking = v.walkT > 0;
		const frame = walking ? math.floor(v.walkT / WALK_FRAME_TIME) % WALK_POSES.size() : undefined;
		if (frame !== v.walkFrame) {
			setPose(v.parts, frame);
			// A contact pose (a foot just landed): a puff of dust.
			if (frame !== undefined && frame % 2 === 0) this.fx.dust(p.X + (frame === 0 ? -1 : 1) * (v.mirrored ? -1 : 1) * 4, p.Y, 1);
			v.walkFrame = frame;
		}
		// The hop: lands at the start of each step, squashes, springs off, highest mid-pass.
		const px = (v.size.Y * v.scale) / v.parts.h; // studs per picture pixel
		let lift = 0;
		let sx = 1;
		let sy = 1;
		if (walking) {
			const phase = (v.walkT / (2 * WALK_FRAME_TIME)) % 1;
			const air = phase < 0.4 ? 0 : math.sin((math.pi * (phase - 0.4)) / 0.6);
			const land = phase < 0.2 ? 1 - phase / 0.2 : 0;
			lift = air * 2 * px;
			sx = 1 + 0.06 * land - 0.02 * air;
			sy = 1 - 0.08 * land + 0.04 * air;
		}
		// A basic attack: a small step into the hit (on the move the legs already carry the hero).
		let push = 0;
		if (v.swing > 0) {
			v.swing = math.max(0, v.swing - dt);
			const t = 1 - v.swing / SWING_TIME;
			push = walking ? 0 : t < 0.25 ? 0 : t < 0.35 ? ease((t - 0.25) / 0.1) * 2 : t < 0.62 ? 2 : 2 * (1 - ease((t - 0.62) / 0.38));
		}
		// Boxing gloves (Champ Rico): the punching fist shoots out toward the aim and snaps back,
		// left and right in turn, while the other one tucks in a little (a jab-cross).
		if (v.parts.gloves) this.punchGloves(v);
		// Pixel katanas (Three-Blade Ronin, Flowing Blade): the hand swords slash.
		if (v.skillAnim) {
			v.skillAnim.t += dt;
			if (v.skillAnim.t > (v.skillAnim.slot === 1 ? 0.65 : v.parts.swords?.hands.size() === 1 ? 0.75 : 1.55)) v.skillAnim = undefined;
		}
		if (v.parts.swords) this.slashSwords(v);
		const k = 1.5; // HERO_SCALE: world px per picture px
		const bx = p.X + math.cos(v.aim) * push * k;
		const by = p.Y + math.sin(v.aim) * push * k * 0.6;
		// Lower on the screen = a touch nearer the camera, so it is drawn in front (as the web game sorts by y).
		// A jump pad's flight: up over the walls and down again (and a little bigger, nearer the camera).
		const arc = this.jumpArc(v, p);
		lift += arc * JUMP_HEIGHT * S;
		v.root.CFrame = new CFrame(toWorld(bx, by, math.max(0.45, p.Y * 0.002) + arc * 3.2) /* above the tall grass (max 0.3 high) */);
		v.ring.CFrame = new CFrame(toWorld(p.X, p.Y, 0.03)).mul(CFrame.Angles(0, 0, math.pi / 2));
		const pad = billboardPad(v.look);
		v.pic.Size = UDim2.fromScale(v.size.X * sx * v.scale * pad, v.size.Y * sy * v.scale * pad);
		v.pic.StudsOffset = new Vector3(0, (v.size.Y * sy * v.scale) / 2 + lift, 0);
		// The dash burst, pointed the way the hero went.
		if (v.dashFrom) {
			v.dashAge += dt;
			const d = p.sub(v.dashFrom);
			if (d.Magnitude > 3 || v.dashAge > 0.25) {
				this.fx.playDash(v.dashFrom.X, v.dashFrom.Y, d.Magnitude > 3 ? math.atan2(d.Y, d.X) : v.aim);
				v.dashFrom = undefined;
			}
		}
	}
}
