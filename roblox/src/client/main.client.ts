// Riftborn client for Roblox: menu -> join a mode -> draw the room's snapshots, send controls.
// The game itself runs on the server (the shared RiftSim); this only shows it and reads input.

import { Players, ReplicatedStorage, RunService, StarterGui, TweenService, UserInputService, Workspace } from "@rbxts/services";
import { heroOf, WORLD_H, WORLD_W } from "shared/gen/game";
import { areaOf } from "shared/gen/game";
import { BLOCK, ClassicMap, MAP_H, MAP_Y } from "shared/gen/maps";
import { FLAG, JoinRequest, P, REMOTE, Snapshot } from "shared/net";
import { Controls } from "./controls";
import { Predictor } from "./predict";
import { S } from "./sprites";
import { Home, PlayStage } from "./ui/home";
import { gameSize, Hud } from "./ui/hud";
import { Lobby, LobbyMode } from "./ui/lobby";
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
const hud = new Hud(playerGui, () => leave());
if (controls.gui) controls.gui.Enabled = false;

// The favourite hero and the attack mode: kept by the server between visits (player attributes),
// changed here at once.
const saved: { fav?: string; attack?: "default" | "advance" } = {};
const sendPrefs = () => send("prefs", { fav: menu.fav(), attack: menu.attack() });
const menu = {
	fav: () => saved.fav ?? ((player.GetAttribute("fav") as string | undefined) ?? "superman"),
	attack: () => saved.attack ?? ((player.GetAttribute("attack") as "default" | "advance" | undefined) ?? "default"),
};
const home = new Home(playerGui, {
	name: () => player.DisplayName,
	fav: menu.fav,
	setFav: (id) => {
		saved.fav = id;
		sendPrefs();
	},
	attackMode: menu.attack,
	setAttackMode: (m) => {
		saved.attack = m;
		controls.attackMode = m;
		sendPrefs();
	},
	play: (stage, solo, code) => play(stage, solo, code),
});
player.GetAttributeChangedSignal("fav").Connect(() => home.refresh());
player.GetAttributeChangedSignal("attack").Connect(() => (controls.attackMode = menu.attack()));
controls.attackMode = menu.attack();

// PLAYER SELECT (pvp / pve / classic / royale), over the game while the room picks heroes.
const lobbyGui = new Instance("ScreenGui");
lobbyGui.Name = "RiftbornLobby";
lobbyGui.ResetOnSpawn = false;
lobbyGui.IgnoreGuiInset = true;
lobbyGui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling;
lobbyGui.DisplayOrder = 6;
lobbyGui.Parent = playerGui;
let lobby: Lobby | undefined;
const LOBBY_STAGES = new Set<string>(["pvp", "pve", "classic", "royale"]);

function play(stage: PlayStage, solo: boolean, code: string) {
	const req: JoinRequest = { mode: stage, hero: menu.fav(), botHero: "", botLevel: 2, solo, code };
	lobby?.destroy();
	lobby = LOBBY_STAGES.has(stage)
		? new Lobby(lobbyGui, {
				pick: (hero) => send("pick", hero),
				setReady: (r) => send("ready", r),
				botHero: (hero) => send("bot", { hero }),
				botLevel: (level) => send("bot", { level }),
				team: (team) => send("team", team),
				map: (map) => send("map", map),
			}, stage as LobbyMode, lobbyGui)
		: undefined;
	world?.destroy();
	world = new WorldView();
	world.onHurt = (x, y, amount, mine) => popNumber(x, y, amount, mine);
	last = undefined;
	clockOffset = undefined;
	predictor.reset();
	playing = true;
	home.show(false);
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
	lobby?.destroy();
	lobby = undefined;
	if (controls.gui) controls.gui.Enabled = false;
	home.show(true);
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
	const picking = lobby?.update(snap) ?? false;
	if (controls.gui) controls.gui.Enabled = !picking;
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
	// (AlwaysOnTop GUIs in Workspace do not show in every Studio: it floats above the effects instead.)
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

// ------------------------------------------------------------------ frame loop

let sendTimer = 0;
let lastSent = "";
let camFocus = new Vector3();

// The web game's camera flash (a skill lighting up the screen), drawn over everything.
const flashGui = new Instance("ScreenGui");
flashGui.Name = "RiftbornFlash";
flashGui.IgnoreGuiInset = true;
flashGui.DisplayOrder = 5;
flashGui.ResetOnSpawn = false;
flashGui.Parent = playerGui;
const flashFrame = new Instance("Frame");
flashFrame.Size = UDim2.fromScale(1, 1);
flashFrame.BorderSizePixel = 0;
flashFrame.BackgroundTransparency = 1;
flashFrame.Parent = flashGui;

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

	// Camera: straight down on our hero, seeing as much of the stage as the web game does
	// (zoom 2, Classic / Royale 1.4, boss halls 1.05), kept inside the stage.
	const stage = last?.stage ?? "";
	const open = stage === "abyss" || stage === "heaven" || stage === "glitch";
	// The web draws a canvas of gameSize() (600 tall on PC, 440 on touch, 1000-1300 wide) and zooms the camera in it.
	// (The web zooms Classic / Royale out to 1.4; the user wanted them as close as the other modes on Roblox.)
	const zoom = open ? 1.05 : 2;
	const canvas = gameSize(cam.ViewportSize, UserInputService.TouchEnabled && !UserInputService.KeyboardEnabled);
	const portrait = cam.ViewportSize.Y > cam.ViewportSize.X;
	const viewH = (portrait ? canvas.X : canvas.Y) / zoom;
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
	// The web game's camera shake (big hits and skills).
	const [shx, shy] = world.fx.world.shakeOffset();
	const shake = new Vector3(shx * S, 0, shy * S);
	cam.CFrame = CFrame.lookAt(camFocus.add(new Vector3(0, height, 0)).add(shake), camFocus.add(shake), new Vector3(0, 0, -1));
	const fl = world.fx.world.flash;
	flashFrame.BackgroundColor3 = fl.color;
	flashFrame.BackgroundTransparency = fl.left > 0 ? 1 - 0.6 * (fl.left / math.max(0.01, fl.time)) : 1;
	world.step(renderT, math.min(dt, 0.1), [f.X - viewW / 2 - 40, f.Y - viewH / 2 - 40, viewW + 80, viewH + 80], last?.you, mine);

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

home.show(true);
