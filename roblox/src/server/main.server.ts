// Riftborn server for Roblox: runs the shared game simulation (RiftSim, the same code as
// the web server) in "rooms", one per match, and sends each player a snapshot of their
// room ~20 times a second. Players' controls come in through the same RemoteEvent.

import { DataStoreService, Players, ReplicatedStorage, RunService, TeleportService } from "@rbxts/services";
import { HERO_IDS, StageId } from "shared/gen/game";
import { DUEL_MAP } from "shared/gen/maps";
import { CLOSED_STAGES, MODES, ModeId, JoinRequest, MatchNote, QUEUES, QueueId, REMOTE, Row, SNAPSHOT_HZ, Snapshot, FLAG } from "shared/net";
import { cancel as cancelQueue, enqueue, matchOf, onMatchServer, startMatchmaking } from "./matchmaking";
import { HostState, newSim } from "shared/simHost";
import { onUnlockMessage, owns, playable, reportWin, setPurchaseReply } from "./unlocks";
import type { RiftSim, SimBullet, SimEnemy, SimPlayer, SimZone } from "shared/gen/sim";

const remote = new Instance("RemoteEvent");
setPurchaseReply((p, k, d) => remote.FireClient(p, k, d));
remote.Name = REMOTE;
remote.Parent = ReplicatedStorage;

/** Players per room for the modes several people share. */
const ROOM_SIZE: Partial<Record<ModeId, number>> = { pvp: 2, pve: 4, classic: 6, royale: 8, abyss: 4, heaven: 4, glitch: 4, dungeon: 4, world: 20 };
const STEP = 1 / 30;
/** Modes whose players pick heroes on the PLAYER SELECT screen (late joiners too). */
const LOBBY_MODES = new Set<ModeId>(["pvp", "pve", "classic", "royale"]);

interface Room {
	key: number;
	mode: ModeId;
	/** "" = open to anyone; a room number; or "solo:<n>" for a room of one's own. */
	code: string;
	sim: RiftSim<SimPlayer, SimEnemy, SimBullet, SimZone>;
	state: HostState;
	members: Map<Player, string>;
	acc: number;
	sendAcc: number;
	/** Game time run so far (seconds), stamped on snapshots. */
	clock: number;
	/** A matchmade Classic game: who may join; the match does not start until everyone has arrived. */
	match?: MatchRoom;
	/** For wins (each earns a spin): the phase last tick, and whether this room's boss has fallen. */
	lastPhase?: string;
	bossDone?: boolean;
}

interface MatchRoom {
	queue: QueueId;
	/** Players the match was made for. */
	expect: number;
	/** UserIds allowed in (undefined = anyone sent to this match server). */
	allowed?: Set<number>;
}

/** Seconds a match waits for its players to arrive before READY counts anyway (bots take empty seats). */
const ARRIVE_WAIT = 25;
const matchRooms = new Map<string, Room>();

const rooms = new Set<Room>();
const roomOf = new Map<Player, Room>();
let nextRoom = 1;

const idOf = (player: Player) => `u${player.UserId}`;
const randomHero = () => HERO_IDS[math.random(0, HERO_IDS.size() - 1)];
const validHero = (h: unknown) => (typeIs(h, "string") && (HERO_IDS as readonly string[]).includes(h) ? h : randomHero());

function openRoom(mode: ModeId, code: string): Room {
	const { sim, state } = newSim(mode as StageId);
	const room: Room = { key: nextRoom++, mode, code, sim, state, members: new Map(), acc: 0, sendAcc: 0, clock: 0 };
	rooms.add(room);
	return room;
}

function findRoom(mode: ModeId, solo: boolean, code: string): Room {
	if (solo) return openRoom(mode, `solo:${nextRoom}`);
	const size = ROOM_SIZE[mode];
	if (size !== undefined) {
		for (const r of rooms) {
			if (r.mode !== mode || r.code !== code) continue;
			let n = 0;
			r.members.forEach(() => n++);
			if (n < size) return r;
		}
	}
	return openRoom(mode, code);
}

function leave(player: Player) {
	const room = roomOf.get(player);
	if (!room) return;
	const id = room.members.get(player);
	roomOf.delete(player);
	room.members.delete(player);
	if (id !== undefined) room.sim.removePlayer(id);
	let left = 0;
	room.members.forEach(() => left++);
	if (left === 0) {
		rooms.delete(room);
		if (room.match) matchRooms.delete(room.code);
	}
}

const memberCount = (room: Room) => {
	let n = 0;
	room.members.forEach(() => n++);
	return n;
};

/** A matchmade Classic room (Classic 1v1 = one hero a side, 3v3 = three). */
function openMatch(key: string, queue: QueueId, expect: number, allowed?: Set<number>): Room {
	const room = openRoom(QUEUES[queue].stage, key);
	room.sim.classicTeamSize = QUEUES[queue].team;
	if (QUEUES[queue].team === 1) room.sim.state.map = DUEL_MAP;
	room.match = { queue, expect, allowed };
	room.sim.holdStart = true;
	matchRooms.set(key, room);
	return room;
}

/** A matchmade room may start once everyone is in (or after ARRIVE_WAIT). */
function matchReadyOpen(room: Room) {
	const m = room.match;
	return !m || memberCount(room) >= m.expect || room.clock >= ARRIVE_WAIT;
}

function noteTo(player: Player, note: MatchNote) {
	remote.FireClient(player, "mm", note);
}

function join(player: Player, req: JoinRequest) {
	leave(player);
	cancelQueue(player, true);
	let mode: ModeId = MODES.find((m) => m.id === req.mode)?.id ?? "duel";
	// Not open yet (COMING SOON on the menu): send the player back home.
	if (CLOSED_STAGES.has(mode)) {
		remote.FireClient(player, "goto", { stage: "home" });
		return;
	}
	const hero = playable(player, validHero(req.hero));
	const code = typeIs(req.code, "string") ? req.code.upper().gsub("[^%w]", "")[0].sub(1, 8) : "";
	let room: Room | undefined;
	if (typeIs(req.match, "string")) {
		const r = matchRooms.get(req.match);
		if (!r || (r.match?.allowed && !r.match.allowed.has(player.UserId))) return;
		room = r;
		mode = r.mode;
	}
	room = room ?? findRoom(mode, req.solo === true, code);
	const id = idOf(player);
	room.members.set(player, id);
	roomOf.set(player, room);
	const p = room.sim.addPlayer(id, player.DisplayName, hero);
	const level = typeIs(req.botLevel, "number") ? math.clamp(math.floor(req.botLevel), 0, 3) : 2;
	const botHero = typeIs(req.botHero, "string") && req.botHero !== "" ? validHero(req.botHero) : randomHero();
	if (mode === "duel") room.sim.addBot(botHero, "bot", level);
	if (mode === "pve" || mode === "classic" || mode === "royale") room.sim.setBot(botHero, level);
	// Modes with a player select screen start there with the favourite hero picked (the lobby does the rest);
	// rooms without one (the boss rooms) start right away.
	if (room.state.phase === "select") room.sim.pickHero(id, hero);
	else if (p.late && !LOBBY_MODES.has(mode)) room.sim.setReady(id, true);
	sendTo(room, player, id);
}

remote.OnServerEvent.Connect((player, kind, data) => {
	if (onUnlockMessage(player, kind, data, (k, d) => remote.FireClient(player, k, d))) return;
	if (kind === "join" && typeIs(data, "table")) return join(player, data as JoinRequest);
	if (kind === "leave") {
		leave(player);
		// Out of a match server: back to the game's public servers.
		if (onMatchServer()) pcall(() => TeleportService.TeleportAsync(game.PlaceId, [player]));
		return;
	}
	if (kind === "queue" && typeIs(data, "string") && QUEUES[data as QueueId] !== undefined) {
		leave(player);
		return enqueue(player, data as QueueId);
	}
	if (kind === "unqueue") return cancelQueue(player);
	const room = roomOf.get(player);
	const id = room?.members.get(player);
	if (!room || id === undefined) return;
	if (kind === "input" && typeIs(data, "table")) {
		const d = data as Record<string, unknown>;
		const b = (k: string) => d[k] === true;
		const n = (k: string, lo: number, hi: number) => (typeIs(d[k], "number") && d[k] === d[k] ? math.clamp(d[k] as number, lo, hi) : undefined);
		room.sim.setInput(id, {
			left: b("left"),
			right: b("right"),
			up: b("up"),
			down: b("down"),
			aim: n("aim", -10, 10) ?? 0,
			shoot: b("shoot"),
			dash: b("dash"),
			skill: b("skill"),
			skill2: b("skill2"),
			charge2: n("charge2", 0, 10),
			reach: n("reach", 0, 1),
			// The client moves its own hero; the shared game follows within the hero's speed (as on the web).
			lag: n("lag", 0, 1000),
			x: n("x", -1e5, 1e5),
			y: n("y", -1e5, 1e5),
			warp: n("warp", 0, 1e9),
			t: n("t", 0, 1e12),
			// The player's screen: auto-aim / lock-on skills only pick foes on it.
			viewX: n("viewX", -1e5, 1e5),
			viewY: n("viewY", -1e5, 1e5),
			viewW: n("viewW", 40, 1e5),
			viewH: n("viewH", 40, 1e5),
		});
	} else if (kind === "pick" && typeIs(data, "string")) {
		const hero = validHero(data);
		if (owns(player, hero)) room.sim.pickHero(id, hero);
	}
	else if (kind === "ready") room.sim.setReady(id, data === true);
	else if (kind === "team" && typeIs(data, "number")) room.sim.setTeam(id, data);
	else if (kind === "map" && typeIs(data, "number")) room.sim.setMap(data);
	else if (kind === "bot" && typeIs(data, "table")) {
		const d = data as { hero?: unknown; level?: unknown };
		room.sim.setBot(typeIs(d.hero, "string") ? validHero(d.hero) : undefined, typeIs(d.level, "number") ? d.level : undefined);
	}
});

Players.PlayerRemoving.Connect(leave);

// ------------------------------------------------------------------ matchmaking (Classic 1v1 / 3v3)

let nextMatch = 1;
startMatchmaking({
	notify: (p, note) => noteTo(p, note),
	startHere: (queue, players) => {
		const key = `mm:${nextMatch++}`;
		const allowed = new Set<number>();
		for (const p of players) allowed.add(p.UserId);
		openMatch(key, queue, players.size(), allowed);
		for (const p of players) noteTo(p, { state: "start", queue, key });
	},
});

// A reserved match server: players arrive from the matchmaker; their client joins this match room.
const MATCH_KEY = "mm:here";
function arrive(player: Player) {
	const m = matchOf(player);
	if (!m) return;
	if (!matchRooms.has(MATCH_KEY)) openMatch(MATCH_KEY, m.queue, m.n);
	player.SetAttribute("match", MATCH_KEY);
	player.SetAttribute("matchQueue", m.queue);
}
if (onMatchServer()) {
	Players.PlayerAdded.Connect(arrive);
	for (const p of Players.GetPlayers()) arrive(p);
}

// ------------------------------------------------------------------ menu choices kept between visits
// The favourite hero (home pedestal, profile picture, the hero you start with) and the touch attack mode,
// as the web game keeps them on the account. Read into player attributes, which the client sees.

const PREF_KEYS = { fav: "string", attack: "string" } as const;
const prefStore = (() => {
	const [ok, store] = pcall(() => DataStoreService.GetDataStore("RiftbornPrefs"));
	return ok ? store : undefined; // (no data stores in a place that was never published)
})();
const prefKey = (player: Player) => `u${player.UserId}`;

function loadPrefs(player: Player) {
	if (prefStore) {
		const [ok, data] = pcall(() => prefStore.GetAsync(prefKey(player))[0]);
		if (ok && typeIs(data, "table")) {
			const d = data as Record<string, unknown>;
			if (typeIs(d.fav, "string") && (HERO_IDS as readonly string[]).includes(d.fav)) player.SetAttribute("fav", d.fav);
			if (d.attack === "default" || d.attack === "advance") player.SetAttribute("attack", d.attack);
		}
	}
	player.SetAttribute("prefsLoaded", true);
}
Players.PlayerAdded.Connect((player) => task.spawn(loadPrefs, player));
for (const player of Players.GetPlayers()) task.spawn(loadPrefs, player);

const saving = new Set<Player>();
remote.OnServerEvent.Connect((player, kind, data) => {
	if (kind !== "prefs" || !typeIs(data, "table")) return;
	const d = data as Record<string, unknown>;
	if (typeIs(d.fav, "string") && (HERO_IDS as readonly string[]).includes(d.fav)) player.SetAttribute("fav", d.fav);
	if (d.attack === "default" || d.attack === "advance") player.SetAttribute("attack", d.attack);
	if (!prefStore || saving.has(player)) return;
	// One write at a time, a few seconds apart (data store limits), with the newest choices.
	saving.add(player);
	task.delay(3, () => {
		saving.delete(player);
		const out: Record<string, unknown> = {};
		for (const [k] of pairs(PREF_KEYS)) out[k] = player.GetAttribute(k);
		pcall(() => prefStore.SetAsync(prefKey(player), out, [player.UserId]));
	});
});

// ------------------------------------------------------------------ snapshots

function playerRow(id: string, p: SimPlayer): Row {
	let flags = 0;
	if (p.dead) flags += FLAG.dead;
	if (p.dashing) flags += FLAG.dashing;
	if (p.ready) flags += FLAG.ready;
	if (p.vanish > 0) flags += FLAG.vanish;
	if (p.late) flags += FLAG.late;
	if (p.barrier > 0) flags += FLAG.barrier;
	if (p.stand) flags += FLAG.stand;
	return [
		id, p.hero, p.x, p.y, p.aim, p.hp, p.maxHp, flags, p.name, p.owner, p.team, p.lives,
		p.kos, p.falls, p.respawnIn, p.skillCooldown, p.skill2Cooldown, p.dashCooldown, p.attackSeq, p.skillSeq,
		p.skill2Seq, p.stun, p.mode, p.buff, p.active2, p.shield, p.color, p.power,
		p.warp, p.big, p.slow, p.slowPct, p.root, p.kbSeq, p.kbx, p.kby, p.latch, p.taunt, p.titan, p.domain, p.beam, p.silence, p.revive, p.score, p.disguise, p.link,
	];
}

function snapshot(room: Room, you: string): Snapshot {
	const s = room.state;
	const players: Row[] = [];
	const enemies: Row[] = [];
	const bullets: Row[] = [];
	const zones: Row[] = [];
	s.players.forEach((p, id) => players.push(playerRow(id, p)));
	s.enemies.forEach((e, id) => enemies.push([id, e.kind, e.x, e.y, e.hp, e.maxHp, e.beamState, e.beamAngle, e.hitFlash, e.stun]));
	s.bullets.forEach((b, id) => bullets.push([id, b.kind, b.x, b.y, b.vx, b.vy, b.hostile]));
	s.zones.forEach((z, id) => zones.push([id, z.kind, z.x, z.y, z.radius, z.life, z.maxLife]));
	return {
		t: room.clock,
		timeStopBy: s.timeStopBy,
		you,
		stage: s.stage,
		phase: s.phase,
		wave: s.wave,
		phaseTimer: s.phaseTimer,
		lavaRadius: s.lavaRadius,
		winner: s.winner,
		notice: s.notice,
		scoreA: s.scoreA,
		scoreB: s.scoreB,
		timeStop: s.timeStop,
		map: s.map,
		botHero: s.botHero,
		botLevel: s.botLevel,
		match: room.match?.queue ?? "",
		arriving: room.match && !matchReadyOpen(room) ? room.match.expect - memberCount(room) : 0,
		players,
		enemies,
		bullets,
		zones,
	};
}

/** Who won a match that just ended, or beat a boss: each winner earns a spin (as on the web game). */
const BOSS_STAGES = new Set<string>(["dungeon", "abyss", "heaven", "glitch"]);
function checkWins(room: Room) {
	const s = room.state;
	const ended = s.phase === "victory" && room.lastPhase !== "victory";
	room.lastPhase = s.phase;
	if (ended && s.winner !== "NO" && s.winner !== "") {
		room.members.forEach((id, player) => {
			const p = s.players.get(id);
			if (!p) return;
			const won =
				s.stage === "classic" ? s.winner === (p.team === 1 ? "RED" : "BLUE") : s.stage === "pve" ? s.winner === "TEAM" : s.winner === p.name;
			if (won) reportWin(player);
		});
	}
	if (BOSS_STAGES.has(s.stage) && !room.bossDone && s.notice.sub(1, 13) === "BOSS DEFEATED") {
		room.bossDone = true;
		room.members.forEach((_, player) => reportWin(player));
	}
}

function sendTo(room: Room, player: Player, id: string) {
	remote.FireClient(player, "snap", snapshot(room, id));
}

RunService.Heartbeat.Connect((dt) => {
	for (const room of rooms) {
		if (room.match) room.sim.holdStart = !matchReadyOpen(room);
		room.acc = math.min(room.acc + dt, 0.25);
		while (room.acc >= STEP) {
			room.acc -= STEP;
			room.clock += STEP;
			const [ok, err] = pcall(() => room.sim.update(STEP));
			if (!ok) warn(`Riftborn: room ${room.key} (${room.mode}) tick failed: ${err}`); // one bad tick must not stop the room
		}
		checkWins(room);
		// Portals: the Open World's cave takes everyone ready at it into a new Ancient Ruins room together;
		// a dungeon's way out goes home.
		if (room.sim.warps.size() > 0) {
			const warps = [...room.sim.warps];
			room.sim.warps.clear();
			for (const w of warps)
				for (const wid of w.ids) {
					let who: Player | undefined;
					room.members.forEach((mid, pl) => {
						if (mid === wid) who = pl;
					});
					if (!who) continue;
					const target = who;
					if (w.stage === "home" || !MODES.some((m) => m.id === w.stage)) {
						leave(target);
						remote.FireClient(target, "goto", { stage: "home" });
					} else {
						const hero = room.state.players.get(wid)?.hero ?? randomHero();
						remote.FireClient(target, "goto", { stage: w.stage });
						task.defer(() => join(target, { mode: w.stage as ModeId, hero, code: w.code }));
					}
				}
		}
		room.sendAcc += dt;
		if (room.sendAcc >= 1 / SNAPSHOT_HZ) {
			room.sendAcc = 0;
			const snap = snapshot(room, "");
			room.members.forEach((id, player) => {
				snap.you = id;
				remote.FireClient(player, "snap", snap);
			});
		}
	}
});
