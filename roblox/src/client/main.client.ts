// Riftborn client for Roblox: menu -> join a mode -> draw the room's snapshots, send controls.
// The game itself runs on the server (the shared RiftSim); this only shows it and reads input.

import { Players, ReplicatedStorage, RunService, StarterGui, TweenService, Workspace } from "@rbxts/services";
import { heroOf, WORLD_H, WORLD_W } from "shared/gen/game";
import { areaOf } from "shared/gen/game";
import { BLOCK, ClassicMap, MAP_H, MAP_Y } from "shared/gen/maps";
import { FLAG, JoinRequest, P, REMOTE, Snapshot } from "shared/net";
import { Controls } from "./controls";
import { Predictor } from "./predict";
import { S } from "./sprites";
import { Hud, Menu } from "./ui";
import { toWorld, WorldView } from "./world";

const player = Players.LocalPlayer;
const playerGui = player.WaitForChild("PlayerGui") as PlayerGui;
const remote = ReplicatedStorage.WaitForChild(REMOTE) as RemoteEvent;
pcall(() => StarterGui.SetCoreGuiEnabled(Enum.CoreGuiType.Backpack, false));
pcall(() => StarterGui.SetCoreGuiEnabled(Enum.CoreGuiType.Health, false));

const send = (kind: string, data?: unknown) => remote.FireServer(kind, data);

let world: WorldView | undefined;
let last: Snapshot | undefined;
let playing = false;
const predictor = new Predictor();
/** Others are drawn this far (seconds) behind the newest snapshot, so there is always a next one to glide to. */
const INTERP_DELAY = 0.1;
/** Server game clock minus os.clock(), smoothed. */
let clockOffset: number | undefined;

const controls = new Controls(playerGui);
const hud = new Hud(playerGui, () => leave(), send);
const menu = new Menu(playerGui, (req) => play(req));
if (controls.gui) controls.gui.Enabled = false;

function play(req: JoinRequest) {
	world?.destroy();
	world = new WorldView();
	world.onHurt = (x, y, amount, mine) => popNumber(x, y, amount, mine);
	world.onCast = (x, y, aim, kind, hero) => castFlash(x, y, aim, kind, hero);
	last = undefined;
	clockOffset = undefined;
	predictor.reset();
	playing = true;
	menu.show(false);
	hud.show(true);
	if (controls.gui) controls.gui.Enabled = true;
	send("join", req);
}

function leave() {
	send("leave");
	playing = false;
	world?.destroy();
	world = undefined;
	last = undefined;
	hud.show(false);
	if (controls.gui) controls.gui.Enabled = false;
	menu.show(true);
	const cam = Workspace.CurrentCamera;
	if (cam) cam.CameraType = Enum.CameraType.Scriptable;
}

remote.OnClientEvent.Connect((kind: unknown, data: unknown) => {
	if (kind !== "snap" || !playing || !world) return;
	const snap = data as Snapshot;
	last = snap;
	const o = snap.t - os.clock();
	if (clockOffset === undefined || math.abs(o - clockOffset) > 0.5) clockOffset = o;
	else clockOffset += (o - clockOffset) * 0.05;
	world.apply(snap);
	hud.update(snap);
});

// ------------------------------------------------------------------ effects

/** A damage (red) or heal (green) number floating up from a hero. */
function popNumber(x: number, y: number, amount: number, mine: boolean) {
	if (!world) return;
	const anchor = new Instance("Part");
	anchor.Anchored = true;
	anchor.CanCollide = false;
	anchor.CanQuery = false;
	anchor.Transparency = 1;
	anchor.Size = Vector3.one.mul(0.1);
	anchor.Position = toWorld(x + math.random(-6, 6), y - 14, 3.5);
	anchor.Parent = world.folder;
	const gui = new Instance("BillboardGui");
	gui.Size = UDim2.fromOffset(80, 28);
	gui.LightInfluence = 0;
	gui.AlwaysOnTop = true;
	gui.Parent = anchor;
	const t = new Instance("TextLabel");
	t.BackgroundTransparency = 1;
	t.Size = UDim2.fromScale(1, 1);
	t.Font = Enum.Font.GothamBlack;
	t.TextSize = mine ? 22 : 18;
	t.Text = amount > 0 ? `-${math.round(amount)}` : `+${math.round(-amount)}`;
	t.TextColor3 = amount > 0 ? (mine ? Color3.fromHex("ff4d4d") : new Color3(1, 1, 1)) : Color3.fromHex("4ade80");
	t.TextStrokeTransparency = 0.2;
	t.Parent = gui;
	TweenService.Create(anchor, new TweenInfo(0.7), { Position: anchor.Position.add(new Vector3(0, 0, -2.5)) }).Play(); // up the screen
	TweenService.Create(t, new TweenInfo(0.7), { TextTransparency: 1, TextStrokeTransparency: 1 }).Play();
	task.delay(0.75, () => anchor.Destroy());
}

/** A quick flash where a hero swings or casts: a wedge toward the aim, or a ring for skills. */
function castFlash(x: number, y: number, aim: number, kind: "attack" | "skill" | "skill2", hero: string) {
	if (!world) return;
	const def = heroOf(hero);
	const p = new Instance("Part");
	p.Anchored = true;
	p.CanCollide = false;
	p.CanQuery = false;
	p.CastShadow = false;
	p.Material = Enum.Material.Neon;
	if (kind === "attack") {
		const melee = def.attack === "punch" || def.attack === "sword";
		const reach = melee ? math.max(18, def.range) : 14;
		p.Color = def.attack === "sword" ? Color3.fromHex("d8f0ff") : Color3.fromHex("ffffff");
		p.Size = new Vector3(reach * S, 0.08, (melee ? reach * 1.2 : 6) * S);
		p.CFrame = new CFrame(toWorld(x + (math.cos(aim) * reach) / 2, y + (math.sin(aim) * reach) / 2, 1.2)).mul(CFrame.Angles(0, -aim, 0));
		p.Transparency = 0.45;
	} else {
		p.Shape = Enum.PartType.Cylinder;
		p.Color = kind === "skill" ? Color3.fromHex("a78bfa") : Color3.fromHex("38bdf8");
		p.Size = new Vector3(0.08, 3, 3);
		p.CFrame = new CFrame(toWorld(x, y, 0.2)).mul(CFrame.Angles(0, 0, math.pi / 2));
		p.Transparency = 0.3;
		TweenService.Create(p, new TweenInfo(0.35), { Size: new Vector3(0.08, 9, 9) }).Play();
	}
	p.Parent = world.folder;
	TweenService.Create(p, new TweenInfo(0.25), { Transparency: 1 }).Play();
	task.delay(0.4, () => p.Destroy());
}

// ------------------------------------------------------------------ frame loop

let sendTimer = 0;
let lastSent = "";
let camFocus = new Vector3();

RunService.RenderStepped.Connect((dt) => {
	const cam = Workspace.CurrentCamera;
	if (!cam) return;
	cam.CameraType = Enum.CameraType.Scriptable;
	if (!playing || !world) {
		// Menu: a slow look across an empty scene.
		cam.CFrame = new CFrame(new Vector3(0, 40, 30), new Vector3(0, 0, 0));
		return;
	}
	// Our own hero moves here at once; the server follows (see predict.ts).
	const input = controls.read();
	if (last?.phase === "select" || last?.phase === "draft") {
		// Nobody moves or attacks while picking heroes.
		input.left = input.right = input.up = input.down = input.dash = false;
		input.shoot = input.skill = input.skill2 = false;
	}
	const meRow = last?.players.find((r) => r[P.id] === last!.you);
	const mine = last && meRow ? predictor.step(math.min(dt, 0.1), input, meRow, last, controls.chargeShare() > 0) : undefined;
	const renderT = os.clock() + (clockOffset ?? 0) - INTERP_DELAY;
	world.step(renderT, last?.you, mine);

	// Camera: straight down on our hero, seeing as much of the stage as the web game does
	// (zoom 2 on a 600 px tall screen = 300 world px; Classic / Royale zoom 1.4), kept inside the stage.
	const stage = last?.stage ?? "";
	const big = stage === "classic" || stage === "royale";
	const open = stage === "abyss" || stage === "heaven" || stage === "glitch";
	const viewH = big ? 600 / 1.4 : open ? 600 / 1.05 : 300;
	const aspect = cam.ViewportSize.X / math.max(1, cam.ViewportSize.Y);
	const viewW = viewH * aspect;
	let f = mine ?? (last && world.heroAt(last.you)) ?? world.focus;
	let [bx0, by0, bx1, by1] = [0, 0, WORLD_W, WORLD_H];
	if (stage === "classic") [by0, by1] = [MAP_Y - 64, MAP_Y + MAP_H + 64];
	else if (stage === "royale" || open) {
		const m = areaOf(stage) as ClassicMap;
		if (typeIs(m, "table")) [bx0, by0, bx1, by1] = [-60, -60, m.cols * BLOCK + 60, m.rows * BLOCK + 60];
	}
	const clampAxis = (v: number, lo: number, hi: number, half: number) => (hi - lo <= half * 2 ? (lo + hi) / 2 : math.clamp(v, lo + half, hi - half));
	f = new Vector2(clampAxis(f.X, bx0, bx1, viewW / 2), clampAxis(f.Y, by0, by1, viewH / 2));
	const target = toWorld(f.X, f.Y, 0);
	camFocus = target; // locked to the hero, as the web camera is (smoothing on top makes sprites shimmer)
	const FOV = 20; // narrow, so the view is nearly flat like the 2D game
	const height = (viewH * S) / 2 / math.tan(math.rad(FOV / 2));
	cam.FieldOfView = FOV;
	cam.CFrame = CFrame.lookAt(camFocus.add(new Vector3(0, height, 0)), camFocus, new Vector3(0, 0, -1));

	// Controls -> server, about 30 times a second (button changes at once).
	if (last) {
		const me = last.players.find((r) => r[P.id] === last!.you);
		controls.me = me
			? { x: (mine ?? f).X, y: (mine ?? f).Y, hero: me[P.hero] as string, skillCd: me[P.skillCd] as number, skill2Cd: me[P.skill2Cd] as number, dead: ((me[P.flags] as number) & FLAG.dead) !== 0 }
			: undefined;
		// Touch auto-aim: the nearest foe (hero or monster).
		let best: Vector2 | undefined;
		let bestD = 1e9;
		if (me) {
			const mx = me[P.x] as number;
			const my = me[P.y] as number;
			const myTeam = me[P.team] as number;
			for (const r of last.players) {
				if (r[P.id] === last.you || r[P.owner] === last.you || ((r[P.flags] as number) & FLAG.dead) !== 0) continue;
				if (last.stage === "classic" && r[P.team] === myTeam) continue;
				if (last.stage === "pve" && !(r[P.id] === "bot" || r[P.owner] === "bot")) continue;
				const d = math.sqrt(((r[P.x] as number) - mx) ** 2 + ((r[P.y] as number) - my) ** 2);
				if (d < bestD) [bestD, best] = [d, new Vector2(r[P.x] as number, r[P.y] as number)];
			}
			for (const e of last.enemies) {
				const d = math.sqrt(((e[2] as number) - mx) ** 2 + ((e[3] as number) - my) ** 2);
				if (d < bestD) [bestD, best] = [d, new Vector2(e[2] as number, e[3] as number)];
			}
		}
		controls.nearestFoe = best;
		const selecting = last.phase === "select";
		hud.setCharge(controls.chargeShare());
		if (selecting) {
			input.shoot = input.skill = input.dash = false;
			input.skill2 = false;
		}
		sendTimer -= dt;
		const buttons = `${input.left}${input.right}${input.up}${input.down}${input.shoot}${input.dash}${input.skill}${input.skill2}`;
		if (mine) {
			// Where we moved our hero, and how far behind the server we see the others (for fair hits).
			input.x = mine.X;
			input.y = mine.Y;
			input.warp = predictor.warp;
			input.t = os.clock() * 1000;
			input.lag = (INTERP_DELAY + player.GetNetworkPing()) * 1000;
		}
		if (buttons !== lastSent || sendTimer <= 0) {
			send("input", input);
			lastSent = buttons;
			sendTimer = 1 / 30;
		}
	}
});

menu.show(true);
