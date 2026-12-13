// What the Roblox server and clients send each other.
// Server -> client: a compact snapshot of the game state ~20 times a second.
// Client -> server: join a mode, the controls (PlayerInput), and select-screen choices.

export const REMOTE = "RiftbornNet";
export const SNAPSHOT_HZ = 20;

/** Modes on the Roblox menu, in the order shown. */
export const MODES = [
	{ id: "duel", name: "Bot Duel", blurb: "1v1 in the ring against a bot. First to 3 KOs.", online: false },
	{ id: "pvp", name: "PvP Arena", blurb: "1v1 against another player in this server. First to 3 KOs.", online: true },
	{ id: "pve", name: "Training", blurb: "Team up (1-4 players) against one bot hero.", online: true },
	{ id: "classic", name: "Classic 3v3", blurb: "Red vs Blue on maps with walls, grass and water. Bots fill empty slots.", online: true },
	{ id: "royale", name: "Battle Royale", blurb: "8 heroes, one life each, the storm closes in. Bots fill empty slots.", online: true },
	{ id: "tutorial", name: "Tutorial", blurb: "Learn to move, attack, use skills and dash on dummies.", online: false },
	{ id: "abyss", name: "Sunken Temple", blurb: "Boss fight: Cthulhu. Solo or with others.", online: true },
	{ id: "heaven", name: "Celestial Sanctum", blurb: "Boss fight: the God Knight. Solo or with others.", online: true },
	{ id: "glitch", name: "The Rift", blurb: "Boss fight: The Glitch. Solo or with others.", online: true },
	{ id: "dungeon", name: "Ancient Ruins", blurb: "Boss fight: the Ancient Knight. Solo or with others.", online: true },
	{ id: "world", name: "Open World", blurb: "Walk the valley with everyone on the server; the cave portal leads to the Ancient Ruins.", online: true },
] as const;
export type ModeId = (typeof MODES)[number]["id"];
/** Modes that are not open yet (the menu shows COMING SOON..., the server refuses to join them): the dungeons and the Open World. */
export const CLOSED_STAGES = new Set<string>(["dungeon", "abyss", "heaven", "glitch", "world"]);

/** Matchmaking queues shared by every server (FIND MATCH on the menu). size = players in a full match. */
export const QUEUES = {
	// 1v1 is fought on the Classic 1v1 map (DUEL_MAP, user's layout 2026-12-12); 3v3 on the Classic 3v3 maps.
	c1: { name: "CLASSIC 1v1", size: 2, team: 1, stage: "classic" },
	c3: { name: "CLASSIC 3v3", size: 6, team: 3, stage: "classic" },
} as const;
export type QueueId = keyof typeof QUEUES;

/** Server -> client ("mm"): how the search for a match is going. */
export type MatchNote =
	| { state: "idle" }
	| { state: "searching"; queue: QueueId; since: number; live: boolean; /** Players in this queue now (all servers), when known. */ waiting?: number }
	| { state: "found"; queue: QueueId }
	| { state: "start"; queue: QueueId; key: string }
	| { state: "error"; text: string };

export interface JoinRequest {
	mode: ModeId;
	hero: string;
	/** Bot Duel / Training: the bot's hero ("" = random) and difficulty. */
	botHero?: string;
	botLevel?: number;
	/** A room of your own (the web game's SOLO buttons). */
	solo?: boolean;
	/** A room number: players who type the same one meet in the same room ("" = any open room). */
	code?: string;
	/** A matchmade game ("start" note's key): joins that match's room. */
	match?: string;
}

// Player row in a snapshot (array, to keep snapshots small).
export const P = {
	id: 0, hero: 1, x: 2, y: 3, aim: 4, hp: 5, maxHp: 6, flags: 7, name: 8, owner: 9, team: 10, lives: 11,
	kos: 12, falls: 13, respawnIn: 14, skillCd: 15, skill2Cd: 16, dashCd: 17, attackSeq: 18, skillSeq: 19,
	skill2Seq: 20, stun: 21, mode: 22, buff: 23, active2: 24, shield: 25, color: 26, power: 27,
	// For the own hero's movement prediction (as the web client does it).
	warp: 28, big: 29, slow: 30, slowPct: 31, root: 32, kbSeq: 33, kbx: 34, kby: 35, latch: 36, taunt: 37,
	// For the web game's effect code (webfx.ts).
	titan: 38, domain: 39, beam: 40, silence: 41, revive: 42,
	// Rounds / KOs won (the web scoreboard's score).
	score: 43,
	// The Trickster's ILLUSION (whose hero he looks like) and who shares our domain (CURSED ARENA).
	disguise: 44, link: 45,
} as const;
export const FLAG = { dead: 1, dashing: 2, ready: 4, vanish: 8, late: 16, barrier: 32, stand: 64 } as const;
export const E = { id: 0, kind: 1, x: 2, y: 3, hp: 4, maxHp: 5, beamState: 6, beamAngle: 7, hitFlash: 8, stun: 9 } as const;
export const B = { id: 0, kind: 1, x: 2, y: 3, vx: 4, vy: 5, hostile: 6 } as const;
export const Z = { id: 0, kind: 1, x: 2, y: 3, radius: 4, life: 5, maxLife: 6 } as const;

export type Row = (string | number | boolean)[];

export interface Snapshot {
	/** The room's game clock (seconds) when this was taken: clients replay movement evenly by it. */
	t: number;
	timeStopBy: string;
	/** This client's player id in the game. */
	you: string;
	stage: string;
	phase: string;
	wave: number;
	phaseTimer: number;
	lavaRadius: number;
	winner: string;
	notice: string;
	scoreA: number;
	scoreB: number;
	timeStop: number;
	map: number;
	botHero: string;
	botLevel: number;
	/** A matchmade Classic game: its queue ("" = not matchmade) and how many matched players are still on their way. */
	match?: string;
	arriving?: number;
	players: Row[];
	enemies: Row[];
	bullets: Row[];
	zones: Row[];
}
