// Riftborn client for Roblox: menu -> join a mode -> draw the room's snapshots, send controls.
// The game itself runs on the server (the shared RiftSim); this only shows it and reads input.

import { MarketplaceService, Players, PolicyService, ReplicatedStorage, RunService, StarterGui, TweenService, UserInputService, Workspace } from "@rbxts/services";
import { heroOf, WORLD_H, WORLD_W } from "shared/gen/game";
import { areaOf } from "shared/gen/game";
import { BLOCK, ClassicMap, MAP_H, MAP_Y } from "shared/gen/maps";
import { FLAG, JoinRequest, MatchNote, P, QUEUES, QueueId, REMOTE, Snapshot } from "shared/net";
import { Controls } from "./controls";
import { Predictor } from "./predict";
import { S } from "./sprites";
import { Home, PlayStage } from "./ui/home";
import { border, box, corner, cssButton, hex, label, make } from "./ui/kit";
import { gameSize, Hud } from "./ui/hud";
import { Lobby, LobbyMode } from "./ui/lobby";
import { PortalPanel } from "./ui/portal";
import { toWorld, WorldView } from "./world";
import { drawGuide } from "./webfx";
import { unlocks } from "./unlocks";
import { StarterPicker } from "./ui/starters";
import { SUPER_BLUE_CHANCE, SUPER_SPIN_PRODUCT, SUPER_SPIN_ROBUX } from "shared/market";

const player = Players.LocalPlayer;
const playerGui = player.WaitForChild("PlayerGui") as PlayerGui;
const remote = ReplicatedStorage.WaitForChild(REMOTE) as RemoteEvent;
pcall(() => StarterGui.SetCoreGuiEnabled(Enum.CoreGuiType.Backpack, false));
pcall(() => StarterGui.SetCoreGuiEnabled(Enum.CoreGuiType.Health, false));

const send = (kind: string, data?: unknown) => remote.FireServer(kind, data);
/** SPIN: waiting for the server's "spun" answer. */
let spinReply: ((hero: string | undefined, why?: string) => void) | undefined;
/** MARKET: waiting for the server's "bought" answer. */
let buyReply: ((hero: string | undefined, why?: string) => void) | undefined;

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
const portal = new PortalPanel(playerGui, (r) => send("ready", r));
if (controls.gui) controls.gui.Enabled = false;

// The favourite hero and the attack mode: kept by the server between visits (player attributes),
// changed here at once.
const saved: { fav?: string; attack?: "default" | "advance" } = {};
const sendPrefs = () => send("prefs", { fav: menu.fav(), attack: menu.attack() });
const menu = {
	fav: () => {
		const fav = saved.fav ?? ((player.GetAttribute("fav") as string | undefined) ?? "superman");
		// A locked favourite (a new player's default): the first unlocked hero instead.
		return unlocks.locked(fav) ? unlocks.owned()[0] : fav;
	},
	attack: () => saved.attack ?? ((player.GetAttribute("attack") as "default" | "advance" | undefined) ?? "default"),
};
/** Paid random items: some players may not buy a SUPER SPIN (Roblox policy); the server checks again. */
let paidRandomOk: boolean | undefined;
task.spawn(() => {
	const [ok, info] = pcall(() => PolicyService.GetPolicyInfoForPlayerAsync(player));
	paidRandomOk = ok && (info as unknown as { ArePaidRandomItemsRestricted?: boolean }).ArePaidRandomItemsRestricted !== true;
});
/** Why a SUPER SPIN can't be bought now, or undefined. */
const superBlocked = (): string | undefined => {
	if (SUPER_SPIN_PRODUCT === 0) return "SUPER SPIN is coming soon!";
	if (paidRandomOk === false) return "SUPER SPIN is not available for your account.";
	return undefined;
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
	locked: (id) => unlocks.locked(id),
	spin: {
		spins: () => unlocks.spins(),
		pool: () => unlocks.spinPool(),
		owned: () => unlocks.owned(),
		fav: () => menu.fav(),
		equip: (id) => {
			saved.fav = id;
			sendPrefs();
		},
		blocked: () => (unlocks.spins() <= 0 ? "No spins left. Win a game to get one!" : undefined),
		roll: (done) => {
			spinReply = done;
			send("spin");
			// No answer (server busy or gone): give up after a while.
			const mine = done;
			task.delay(8, () => {
				if (spinReply === mine) {
					spinReply = undefined;
					mine(undefined, "The spin timed out. Try again.");
				}
			});
		},
	},
	superSpin: {
		title: "SUPER SPIN",
		spins: () => unlocks.spins(),
		pool: () => {
			const { five, blue } = unlocks.superPools();
			return [...five, ...blue];
		},
		odds: () => [
			{ tier: 6, pct: SUPER_BLUE_CHANCE * 100 },
			{ tier: 5, pct: 100 - SUPER_BLUE_CHANCE * 100 },
		],
		owned: () => unlocks.owned(),

		fav: () => menu.fav(),
		equip: (id) => {
			saved.fav = id;
			sendPrefs();
		},
		costText: `${SUPER_SPIN_ROBUX} ROBUX PER SPIN`,
		blocked: () => superBlocked(),
		roll: (done) => {
			spinReply = done;
			send("superspin");
			// Roblox's purchase prompt: closed without buying = no spin; bought = the server sends the hero.
			const mine = done;
			const conn = MarketplaceService.PromptProductPurchaseFinished.Connect((userId, productId, bought) => {
				if (userId !== player.UserId || productId !== SUPER_SPIN_PRODUCT) return;
				conn.Disconnect();
				if (!bought && spinReply === mine) {
					spinReply = undefined;
					mine(undefined, "Purchase cancelled.");
				}
			});
			task.delay(120, () => {
				conn.Disconnect();
				if (spinReply === mine) {
					spinReply = undefined;
					mine(undefined, "The purchase timed out. Try again.");
				}
			});
		},
	},
	market: {
		superBlocked: () => superBlocked(),
		spins: () => unlocks.spins(),
		pool: () => unlocks.pool(),
		fav: () => menu.fav(),
		equip: (id) => {
			saved.fav = id;
			sendPrefs();
		},
		buy: (id, done) => {
			buyReply = done;
			send("buy", id);
			const mine = done;
			task.delay(8, () => {
				if (buyReply === mine) {
					buyReply = undefined;
					mine(undefined, "The purchase timed out. Try again.");
				}
			});
		},
	},
	findMatch: (queue) => {
		search.show({ state: "searching", queue, since: os.time(), live: true });
		send("queue", queue);
	},
});
player.GetAttributeChangedSignal("fav").Connect(() => home.refresh());
unlocks.changed(() => {
	home.refresh();
	checkStarters();
});

// A new player picks 3 starter heroes first (as on the web game, right after signing in).
let starters: StarterPicker | undefined;
function checkStarters() {
	const need = unlocks.loaded() && unlocks.owned().size() === 0 && unlocks.offer().size() > 0;
	if (need && !starters) starters = new StarterPicker(home.gui, unlocks.offer(), (picks) => send("starters", picks));
	else if (!need && starters) {
		starters.close();
		starters = undefined;
		home.refresh();
	}
}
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

function play(stage: PlayStage, solo: boolean, code: string, match?: { key: string; queue: QueueId }, sendJoin = true) {
	const req: JoinRequest = { mode: stage, hero: menu.fav(), botHero: "", botLevel: 2, solo, code, match: match?.key };
	search.show({ state: "idle" });
	lobby?.destroy();
	lobby = LOBBY_STAGES.has(stage)
		? new Lobby(lobbyGui, {
				pick: (hero) => send("pick", hero),
				locked: (hero) => unlocks.locked(hero),
				setReady: (r) => send("ready", r),
				botHero: (hero) => send("bot", { hero }),
				botLevel: (level) => send("bot", { level }),
				team: (team) => send("team", team),
				map: (map) => send("map", map),
			}, stage as LobbyMode, lobbyGui, match ? QUEUES[match.queue].team : 3)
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
	if (sendJoin) send("join", req);
}

function leave() {
	send("leave");
	playing = false;
	world?.destroy();
	world = undefined;
	last = undefined;
	hud.show(false);
	portal.update(undefined);
	lobby?.destroy();
	lobby = undefined;
	if (controls.gui) controls.gui.Enabled = false;
	home.show(true);
	const cam = Workspace.CurrentCamera;
	if (cam) cam.CameraType = Enum.CameraType.Scriptable;
}

remote.OnClientEvent.Connect((kind: unknown, data: unknown) => {
	if (kind === "spun") {
		const r = data as { hero?: string; error?: string };
		const done = spinReply;
		spinReply = undefined;
		done?.(r.hero, r.error);
		return;
	}
	if (kind === "bought") {
		const r = data as { hero?: string; error?: string };
		const done = buyReply;
		buyReply = undefined;
		done?.(r.hero, r.error);
		return;
	}
	if (kind === "mm") {
		const note = data as MatchNote;
		if (note.state === "start") play(QUEUES[note.queue].stage, false, "", { key: note.key, queue: note.queue });
		else search.show(note);
		return;
	}
	// A portal moved us: home, or (the server already put us there) into another stage's room.
	if (kind === "goto" && typeIs(data, "table")) {
		const stage = (data as { stage?: unknown }).stage;
		if (stage === "home") leave();
		else if (typeIs(stage, "string")) play(stage as PlayStage, false, "", undefined, false);
		return;
	}
	if (kind !== "snap" || !playing || !world) return;
	const snap = data as Snapshot;
	last = snap;
	const o = snap.t - os.clock();
	if (clockOffset === undefined || math.abs(o - clockOffset) > 0.5) clockOffset = o;
	else clockOffset += (o - clockOffset) * 0.05;
	world.apply(snap);
	hud.update(snap);
	portal.update(snap);
	const picking = lobby?.update(snap) ?? false;
	if (controls.gui) controls.gui.Enabled = !picking;
});

// ------------------------------------------------------------------ matchmaking

/** The FIND MATCH screen over the menu: a big clock of the time waited, players in the queue, CANCEL;
 * then MATCH FOUND, or a problem. */
class SearchPanel {
	private gui = new Instance("ScreenGui");
	private dim: Frame;
	private title: TextLabel;
	private clock: TextLabel;
	private count: TextLabel;
	private info: TextLabel;
	private cancelBtn: TextButton;
	private note: MatchNote = { state: "idle" };
	private hideAt = 0;

	constructor(parent: Instance) {
		this.gui.Name = "RiftbornSearch";
		this.gui.ResetOnSpawn = false;
		this.gui.IgnoreGuiInset = true;
		this.gui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling;
		this.gui.DisplayOrder = 30; // over the home screen (10) and its mode lists
		this.gui.Parent = parent;
		// The whole screen dims, so it is plain that the game is searching.
		this.dim = box(this.gui, { Size: UDim2.fromScale(1, 1), BackgroundTransparency: 0.35, BackgroundColor3: hex("#05040a"), Visible: false, Active: true });
		const panel = box(this.dim, {
			Size: UDim2.fromOffset(440, 250),
			AnchorPoint: new Vector2(0.5, 0.5),
			Position: UDim2.fromScale(0.5, 0.5),
			BackgroundTransparency: 0,
			BackgroundColor3: hex("#241a30"),
		});
		make("UISizeConstraint", { MaxSize: new Vector2(440, 250) }, panel);
		border(panel, "#c9932e", 4);
		corner(panel, 12);
		this.title = label(panel, "", 13, "#ff9a3a", { Size: new UDim2(1, -24, 0, 26), Position: UDim2.fromOffset(12, 16) });
		this.clock = label(panel, "0:00", 28, "#ffffff", { Size: new UDim2(1, -24, 0, 56), Position: UDim2.fromOffset(12, 50) });
		this.count = label(panel, "", 10, "#8ad8ff", { Size: new UDim2(1, -24, 0, 20), Position: UDim2.fromOffset(12, 112) });
		this.info = label(panel, "", 7, "#c8cce0", { Size: new UDim2(1, -24, 0, 34), Position: UDim2.fromOffset(12, 138), LineHeight: 1.4 });
		this.info.TextWrapped = true;
		this.cancelBtn = cssButton(panel, "CANCEL", { size: UDim2.fromOffset(160, 36), font: 11, bg: "#c82a3a", border: "#7a1a24", radius: 6 });
		const holder = this.cancelBtn.Parent as Frame;
		holder.AnchorPoint = new Vector2(0.5, 1);
		holder.Position = new UDim2(0.5, 0, 1, -16);
		this.cancelBtn.Activated.Connect(() => {
			send("unqueue");
			this.show({ state: "idle" });
		});
		RunService.Heartbeat.Connect(() => this.tick());
	}

	show(note: MatchNote) {
		// A count update keeps the time from when this search began.
		if (note.state === "searching" && this.note.state === "searching" && this.note.queue === note.queue) {
			note = { ...note, since: math.min(note.since, this.note.since), waiting: note.waiting ?? this.note.waiting };
		}
		this.note = note;
		this.hideAt = note.state === "error" ? os.clock() + 4 : 0;
		this.dim.Visible = note.state !== "idle" && note.state !== "start";
		(this.cancelBtn.Parent as Frame).Visible = note.state === "searching";
		this.tick();
	}

	private tick() {
		const n = this.note;
		if (!this.dim.Visible) return;
		if (this.hideAt > 0 && os.clock() > this.hideAt) {
			this.show({ state: "idle" });
			return;
		}
		const dots = string.rep(".", math.floor(os.clock() * 2) % 4);
		if (n.state === "searching") {
			const t = math.max(0, os.time() - n.since);
			this.title.Text = `FINDING ${QUEUES[n.queue].name}${dots}`;
			this.clock.Text = `${math.floor(t / 60)}:${"%02d".format(t % 60)}`;
			const size = QUEUES[n.queue].size;
			this.count.Text = n.waiting !== undefined ? `PLAYERS IN QUEUE: ${n.waiting} / ${size}` : `PLAYERS NEEDED: ${size}`;
			this.info.Text = `Looking for players on every server.${n.queue === "c3" ? " After 0:30 the match starts with bots in empty slots." : ""}`;
		} else if (n.state === "found") {
			this.title.Text = "MATCH FOUND!";
			this.clock.Text = "GO!";
			this.count.Text = "";
			this.info.Text = `Joining ${QUEUES[n.queue].name}${dots}`;
		} else if (n.state === "error") {
			this.title.Text = "MATCHMAKING";
			this.clock.Text = "";
			this.count.Text = "";
			this.info.Text = n.text;
		}
	}
}
const search = new SearchPanel(playerGui);

// A match server (the matchmaker sent us here): straight into the match's PLAYER SELECT.
function joinArrivedMatch() {
	const key = player.GetAttribute("match");
	const queue = player.GetAttribute("matchQueue") as QueueId | undefined;
	if (typeIs(key, "string") && queue !== undefined && QUEUES[queue] !== undefined && !playing) play(QUEUES[queue].stage, false, "", { key, queue });
}
player.GetAttributeChangedSignal("match").Connect(joinArrivedMatch);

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
	const mine = last && meRow ? predictor.step(math.min(dt, 0.1), input, meRow, last, controls.chargeSlow()) : undefined;
	const renderT = os.clock() + (clockOffset ?? 0) - INTERP_DELAY;

	// Camera: straight down on our hero, seeing as much of the stage as the web game does
	// (zoom 2, Classic / Royale 1.4, boss halls 1.05), kept inside the stage.
	const stage = last?.stage ?? "";
	const open = stage === "abyss" || stage === "heaven" || stage === "glitch" || stage === "dungeon" || stage === "world";
	// The web draws a canvas of gameSize() (600 tall on PC, 440 on touch, 1000-1300 wide) and zooms the camera in it.
	// (The web uses 2, Classic / Royale 1.4, boss halls 1.05; on Roblox the user wanted every mode closer, all the same.)
	const zoom = 2.3;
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
		if (typeIs(m, "table")) [bx0, by0, bx1, by1] = [m.ox - 60, m.oy - 60, m.ox + m.cols * BLOCK + 60, m.oy + m.rows * BLOCK + 60];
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
	// Holding a skill: the web game's own guide of where it reaches (lane, cone, circle...).
	{
		const view: [number, number, number, number] = [f.X - viewW / 2 - 40, f.Y - viewH / 2 - 40, viewW + 80, viewH + 80];
		const ga = controls.aimGuide();
		const at = mine ?? (last && world.heroAt(last.you));
		const heroId = controls.me?.hero;
		drawGuide(
			world.fx,
			ga && at && heroId && last ? { ...ga, heroRange: heroOf(heroId).range, x: at.X, y: at.Y - 5 * 1.5, stage: last.stage, map: last.map ?? 0 } : undefined,
			view,
			zoom,
		);
	}

	// Controls -> server, about 30 times a second (button changes at once).
	if (last) {
		const me = last.players.find((r) => r[P.id] === last!.you);
		controls.me = me
			? { x: (mine ?? f).X, y: (mine ?? f).Y, hero: me[P.hero] as string, skillCd: me[P.skillCd] as number, skill2Cd: me[P.skill2Cd] as number, dashCd: me[P.dashCd] as number, dead: ((me[P.flags] as number) & FLAG.dead) !== 0 }
			: undefined;
		// Touch auto-aim: the nearest foe (hero or monster) that is on our screen and not hidden from us
		// (tall grass, VANISH...: only foes the world view actually draws).
		let best: Vector2 | undefined;
		let bestD = 1e9;
		const onScreen = (x: number, y: number) => math.abs(x - f.X) <= viewW / 2 && math.abs(y - f.Y) <= viewH / 2;
		if (me) {
			const mx = me[P.x] as number;
			const my = me[P.y] as number;
			const myTeam = me[P.team] as number;
			for (const r of last.players) {
				if (r[P.id] === last.you || r[P.owner] === last.you || ((r[P.flags] as number) & FLAG.dead) !== 0) continue;
				if (last.stage === "classic" && r[P.team] === myTeam) continue;
				if (last.stage === "pve" && !(r[P.id] === "bot" || r[P.owner] === "bot")) continue;
				if (!world.shows(r[P.id] as string) || !onScreen(r[P.x] as number, r[P.y] as number)) continue;
				const d = math.sqrt(((r[P.x] as number) - mx) ** 2 + ((r[P.y] as number) - my) ** 2);
				if (d < bestD) [bestD, best] = [d, new Vector2(r[P.x] as number, r[P.y] as number)];
			}
			for (const e of last.enemies) {
				if (!onScreen(e[2] as number, e[3] as number)) continue;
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
		// Our screen, so the server's lock-on skills only pick foes we can see.
		input.viewX = f.X;
		input.viewY = f.Y;
		input.viewW = viewW;
		input.viewH = viewH;
		if (buttons !== lastSent || sendTimer <= 0) {
			send("input", input);
			lastSent = buttons;
			sendTimer = 1 / 30;
		}
	}
});

home.show(true);
checkStarters();
joinArrivedMatch();
