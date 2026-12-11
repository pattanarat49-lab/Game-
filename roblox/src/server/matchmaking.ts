// Matchmaking for Classic 1v1 and Classic 3v3 across every server of the game.
//
// A player who presses FIND MATCH is put in a queue that all servers share (MemoryStoreService sorted
// maps, oldest first). Every couple of seconds each server that has someone waiting tries to be the
// queue's matchmaker (a short lock in the memory store, so only one server matches at a time). The
// matchmaker takes the oldest players: 2 for 1v1; 6 for 3v3, or everyone waiting (at least 2) once the
// oldest has waited FILL_AFTER seconds, and bots fill the empty seats. Each player gets a note with the
// match id; their own server sends them to a reserved server made for that match (TeleportService,
// ReservedServerId = the match id), where the match room starts on the PLAYER SELECT screen.
// When everybody in a match is on the same server already, it starts right there with no teleport.
//
// Memory stores and teleports only work in the published game. In Studio (or a place never published)
// the queue is kept in this server only, so it can still be tried with Studio's local test server.

import { HttpService, MemoryStoreService, Players, RunService, TeleportService } from "@rbxts/services";
import { MatchNote, QUEUES, QueueId } from "shared/net";

/** 3v3: once the oldest player has waited this long, start with whoever is waiting (bots fill the rest). */
export const FILL_AFTER = 30;
/** Queue entries vanish this long after their server last refreshed them (a server that shut down). */
const ENTRY_LIFE = 45;
const REFRESH = 15;
const TICK = 2;

export const LIVE = game.PlaceId !== 0 && !RunService.IsStudio();

interface Ticket {
	queue: QueueId;
	/** When the player joined the queue (os.time). */
	since: number;
	refreshed: number;
	/** A match was found: being sent there. */
	going?: boolean;
}

interface Entry {
	job: string;
	t: number;
}

interface Found {
	id: string;
	queue: QueueId;
	n: number;
}

export interface MatchHost {
	/** Tell a player's client how the search is going. */
	notify: (player: Player, note: MatchNote) => void;
	/** Start a match on this server with these players (all here already). */
	startHere: (queue: QueueId, players: Player[]) => void;
}

const tickets = new Map<Player, Ticket>();
let host: MatchHost | undefined;

const queueMap = (q: QueueId) => MemoryStoreService.GetSortedMap(`riftborn_mm_${q}`);
const foundMap = () => MemoryStoreService.GetSortedMap("riftborn_mm_found");
const lockMap = () => MemoryStoreService.GetSortedMap("riftborn_mm_lock");
const keyOf = (p: Player) => tostring(p.UserId);

function minPlayers(q: QueueId) {
	// In Studio one tester can see a 3v3 start (with bots); online it takes two real players.
	return QUEUES[q].size === 2 ? 2 : LIVE ? 2 : 1;
}

/** How many to take from a queue of `count` players whose oldest has waited `waited` seconds (0 = not yet). */
export function takeCount(q: QueueId, count: number, waited: number) {
	const size = QUEUES[q].size;
	if (count >= size) return size;
	if (size > 2 && count >= minPlayers(q) && waited >= FILL_AFTER) return count;
	return 0;
}

export function enqueue(player: Player, q: QueueId) {
	cancel(player, true);
	const now = os.time();
	tickets.set(player, { queue: q, since: now, refreshed: now });
	host?.notify(player, { state: "searching", queue: q, since: now, live: LIVE });
	if (LIVE) task.spawn(() => pcall(() => queueMap(q).SetAsync(keyOf(player), { job: game.JobId, t: now } as Entry, ENTRY_LIFE, now)));
}

export function cancel(player: Player, silent = false) {
	if (!silent) host?.notify(player, { state: "idle" });
	const t = tickets.get(player);
	if (!t) return;
	tickets.delete(player);
	if (LIVE) task.spawn(() => pcall(() => queueMap(t.queue).RemoveAsync(keyOf(player))));
}

export const isQueued = (player: Player) => tickets.has(player);

// ------------------------------------------------------------------ one server only (Studio)

function matchHere() {
	for (const [q] of pairs(QUEUES)) {
		const waiting: [Player, Ticket][] = [];
		tickets.forEach((t, p) => {
			if (t.queue === q && !t.going) waiting.push([p, t]);
		});
		waiting.sort((a, b) => a[1].since < b[1].since);
		const waited = waiting.size() > 0 ? os.time() - waiting[0][1].since : 0;
		const n = takeCount(q, waiting.size(), waited);
		if (n === 0) continue;
		const players: Player[] = [];
		for (let i = 0; i < n; i++) {
			players.push(waiting[i][0]);
			tickets.delete(waiting[i][0]);
		}
		host?.startHere(q, players);
	}
}

// ------------------------------------------------------------------ every server (published game)

/** Be this queue's matchmaker for a few seconds, if no other server is. */
function lock(q: QueueId): boolean {
	const now = os.time();
	const [ok, got] = pcall(() =>
		lockMap().UpdateAsync(
			q,
			(old) => {
				const o = old as { job?: string; until?: number } | undefined;
				if (o && o.job !== game.JobId && (o.until ?? 0) > now) return undefined; // someone else's turn
				return { job: game.JobId, until: now + 6 };
			},
			10,
		),
	);
	return ok && typeIs(got, "table") && (got as { job?: string }).job === game.JobId;
}

function matchQueue(q: QueueId) {
	if (!lock(q)) return;
	const map = queueMap(q);
	const [ok, entries] = pcall(() => map.GetRangeAsync(Enum.SortDirection.Ascending, 50));
	if (!ok || !typeIs(entries, "table")) return;
	const list = (entries as { key: string; value: unknown; sortKey?: string | number }[]).filter((e) => typeIs(e.value, "table"));
	let start = 0;
	while (start < list.size()) {
		const first = list[start].value as Entry;
		const n = takeCount(q, list.size() - start, os.time() - first.t);
		if (n === 0) break;
		const picked = list.filter((_, i) => i >= start && i < start + n);
		start += n;
		for (const e of picked) pcall(() => map.RemoveAsync(e.key));
		const id = HttpService.GenerateGUID(false);
		// Everybody on this server already: start here, no teleport.
		const here: Player[] = [];
		for (const e of picked) {
			const p = Players.GetPlayerByUserId(tonumber(e.key) ?? 0);
			if (p && (e.value as Entry).job === game.JobId && tickets.get(p)?.queue === q) here.push(p);
		}
		if (here.size() === picked.size()) {
			for (const p of here) tickets.delete(p);
			host?.startHere(q, here);
			continue;
		}
		const note: Found = { id, queue: q, n: picked.size() };
		for (const e of picked) pcall(() => foundMap().SetAsync(e.key, note, 120));
	}
	pcall(() => lockMap().RemoveAsync(q));
}

/** Our waiting players whose match was found (by any server): send them to it. */
function collect() {
	const byMatch = new Map<string, { found: Found; players: Player[] }>();
	tickets.forEach((t, p) => {
		if (t.going) return;
		const [ok, v] = pcall(() => foundMap().GetAsync(keyOf(p))[0]);
		if (!ok || !typeIs(v, "table")) return;
		const found = v as Found;
		if (found.queue !== t.queue) return;
		pcall(() => foundMap().RemoveAsync(keyOf(p)));
		const group = byMatch.get(found.id) ?? { found, players: [] };
		group.players.push(p);
		byMatch.set(found.id, group);
	});
	byMatch.forEach(({ found, players }) => {
		for (const p of players) {
			const t = tickets.get(p);
			if (t) t.going = true;
			host?.notify(p, { state: "found", queue: found.queue });
		}
		const options = new Instance("TeleportOptions");
		options.ReservedServerId = found.id;
		options.SetTeleportData({ mm: found.queue, n: found.n });
		const [ok, err] = pcall(() => TeleportService.TeleportAsync(game.PlaceId, players, options));
		if (!ok) {
			warn(`Riftborn matchmaking: teleport failed: ${err}`);
			for (const p of players) {
				tickets.delete(p);
				host?.notify(p, { state: "error", text: "Could not join the match. Try again." });
			}
		}
	});
}

/** Tell everyone still searching how many are in their queue now. */
function tellWaiting(counts: Map<QueueId, number>) {
	tickets.forEach((t, p) => {
		if (t.going) return;
		host?.notify(p, { state: "searching", queue: t.queue, since: t.since, live: LIVE, waiting: counts.get(t.queue) });
	});
}

function localCounts() {
	const counts = new Map<QueueId, number>();
	tickets.forEach((t) => {
		if (!t.going) counts.set(t.queue, (counts.get(t.queue) ?? 0) + 1);
	});
	return counts;
}

function refresh() {
	const now = os.time();
	tickets.forEach((t, p) => {
		if (t.going || now - t.refreshed < REFRESH) return;
		t.refreshed = now;
		// Only keeps an entry alive: one a matchmaker already took out stays out.
		pcall(() => queueMap(t.queue).UpdateAsync(keyOf(p), (old) => $tuple(typeIs(old, "table") ? old : undefined, t.since), ENTRY_LIFE));
	});
}

export function startMatchmaking(h: MatchHost) {
	host = h;
	Players.PlayerRemoving.Connect((p) => cancel(p, true));
	TeleportService.TeleportInitFailed.Connect((p) => {
		if (!tickets.get(p)?.going) return;
		tickets.delete(p);
		host?.notify(p, { state: "error", text: "Could not join the match. Try again." });
	});
	task.spawn(() => {
		for (;;) {
			task.wait(TICK);
			if (!LIVE) {
				matchHere();
				tellWaiting(localCounts());
				continue;
			}
			const queues = new Set<QueueId>();
			tickets.forEach((t) => {
				if (!t.going) queues.add(t.queue);
			});
			if (queues.size() === 0) continue;
			pcall(collect);
			pcall(refresh);
			for (const q of queues) pcall(() => matchQueue(q));
			pcall(collect);
			const counts = localCounts();
			for (const q of queues) {
				const [ok, n] = pcall(() => queueMap(q).GetSizeAsync());
				if (ok && typeIs(n, "number")) counts.set(q, math.max(n, counts.get(q) ?? 0));
			}
			tellWaiting(counts);
		}
	});
}

/** On a reserved match server: what the arriving player was matched for (from the teleport), if anything. */
export function matchOf(player: Player): { queue: QueueId; n: number } | undefined {
	if (game.PrivateServerId === "" || game.PrivateServerOwnerId !== 0) return undefined;
	const [ok, data] = pcall(() => player.GetJoinData().TeleportData);
	if (!ok || !typeIs(data, "table")) return undefined;
	const d = data as { mm?: unknown; n?: unknown };
	if (!typeIs(d.mm, "string") || QUEUES[d.mm as QueueId] === undefined) return undefined;
	return { queue: d.mm as QueueId, n: typeIs(d.n, "number") ? math.clamp(d.n, 1, QUEUES[d.mm as QueueId].size) : QUEUES[d.mm as QueueId].size };
}

export const onMatchServer = () => game.PrivateServerId !== "" && game.PrivateServerOwnerId === 0;
