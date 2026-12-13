// Hero unlocks, as on the web game's accounts (server/src/accounts.ts unlockRoutes):
// a new player picks 3 starters out of 10 random heroes, every win earns one spin, and a spin
// unlocks a random hero the player doesn't have yet. Kept in a data store; only the server changes it.
// The client sees it through player attributes: owned ("id,id,..."), spins, offer ("id,..." until the
// starters are picked) and unlocks = true once loaded.

import { DataStoreService, Players, RunService } from "@rbxts/services";
import { HERO_IDS } from "shared/gen/game";
import { isBlue, normalHeroes, priceOf, SUPER_BLUE_CHANCE, SUPER_SPIN_PRICE, superPools } from "shared/market";

const STARTER_OFFER = 10;
const STARTER_PICKS = 3;
/** A game takes longer than this, so one spin per real win. */
const WIN_GAP = 40;
/** Studio test runs (no data store): spins to try the machine with. */
const STUDIO_SPINS = 10;

interface Unlocks {
	owned: string[];
	spins: number;
	offer?: string[];
	lastWin?: number;
}

const isHero = (h: unknown): h is string => typeIs(h, "string") && (HERO_IDS as readonly string[]).includes(h);

const store = (() => {
	if (RunService.IsStudio()) return undefined; // Studio: kept in memory for the test run only
	const [ok, s] = pcall(() => DataStoreService.GetDataStore("RiftbornHeroes"));
	return ok ? s : undefined;
})();
const keyOf = (p: Player) => `u${p.UserId}`;
const data = new Map<Player, Unlocks>();
/** Players whose saved data could not be read: they play every hero this visit and nothing is saved. */
const unreadable = new Set<Player>();
/** Roblox accounts (lower-case names) that always own every hero (asked by the game's owner). */
const ALL_HEROES_ACCOUNTS = ["dueldeveloper"];
/** Left before their data had loaded. */
const gone = new Set<Player>();

function shuffled<T>(list: T[]): T[] {
	const out = [...list];
	for (let i = out.size() - 1; i > 0; i--) {
		const j = math.random(0, i);
		const t = out[i];
		out[i] = out[j];
		out[j] = t;
	}
	return out;
}

function publish(p: Player) {
	const d = data.get(p);
	if (!d) return;
	p.SetAttribute("owned", d.owned.join(","));
	p.SetAttribute("spins", d.spins);
	p.SetAttribute("offer", d.offer ? d.offer.join(",") : "");
	p.SetAttribute("unlocks", true);
}

function save(p: Player) {
	const d = data.get(p);
	if (!d || !store || unreadable.has(p)) return;
	const copy = { owned: [...d.owned], spins: d.spins, offer: d.offer ? [...d.offer] : undefined, lastWin: d.lastWin };
	task.spawn(() => {
		for (let attempt = 0; attempt < 3; attempt++) {
			const [ok] = pcall(() => store.SetAsync(keyOf(p), copy, [p.UserId]));
			if (ok) return;
			task.wait(2);
		}
		warn(`Riftborn: could not save heroes for ${p.Name}`);
	});
}

function load(p: Player) {
	let fresh = false;
	let d: Unlocks = { owned: [], spins: RunService.IsStudio() ? STUDIO_SPINS : 0 };
	if (store) {
		let got: unknown;
		let ok = false;
		for (let attempt = 0; attempt < 3 && !ok; attempt++) {
			const [o, v] = pcall(() => store.GetAsync(keyOf(p))[0]);
			ok = o;
			got = v;
			if (!ok) task.wait(1);
		}
		if (!ok) {
			// Don't lock anyone out (or overwrite their heroes) because the data store is down.
			unreadable.add(p);
			d = { owned: [...HERO_IDS], spins: 0 };
		} else if (typeIs(got, "table")) {
			const g = got as Record<string, unknown>;
			const owned = typeIs(g.owned, "table") ? (g.owned as defined[]).filter(isHero) : [];
			const offer = typeIs(g.offer, "table") ? (g.offer as defined[]).filter(isHero) : undefined;
			d = { owned, spins: typeIs(g.spins, "number") ? math.max(0, math.floor(g.spins)) : 0, offer, lastWin: typeIs(g.lastWin, "number") ? g.lastWin : undefined };
		}
	}
	if (ALL_HEROES_ACCOUNTS.includes(p.Name.lower())) {
		const missing = HERO_IDS.filter((h) => !d.owned.includes(h));
		if (missing.size() > 0) {
			d.owned = [...d.owned, ...missing];
			d.offer = undefined;
			fresh = true;
		}
	}
	if (d.owned.size() === 0 && (d.offer === undefined || d.offer.size() !== STARTER_OFFER)) {
		d.offer = shuffled(normalHeroes()).filter((_, i) => i < STARTER_OFFER);
		fresh = true;
	}
	if (gone.has(p)) return void gone.delete(p);
	data.set(p, d);
	publish(p);
	if (fresh) save(p); // the same 10 until they pick
}

Players.PlayerAdded.Connect((p) => task.spawn(load, p));
for (const p of Players.GetPlayers()) task.spawn(load, p);
Players.PlayerRemoving.Connect((p) => {
	if (!data.has(p)) gone.add(p);
	data.delete(p);
	unreadable.delete(p);
});

/** The heroes a player may play (all of them until their data has loaded, so nobody is stuck). */
export function owns(p: Player, hero: string): boolean {
	const d = data.get(p);
	if (!d || d.owned.size() === 0) return true;
	return d.owned.includes(hero);
}

/** The hero to play: the asked one if owned, else the first owned one. */
export function playable(p: Player, hero: string): string {
	if (owns(p, hero)) return hero;
	return data.get(p)!.owned[0];
}

/** The client's messages: "starters" [3 ids], "spin", "superspin", "buy" hero. Answers "spun"/"bought" {hero} or {error}. */
export function onUnlockMessage(p: Player, kind: unknown, msg: unknown, reply: (kind: string, data: unknown) => void): boolean {
	if (kind === "starters") {
		const d = data.get(p);
		if (!d || d.owned.size() > 0 || !typeIs(msg, "table")) return true;
		const picks = (msg as defined[]).filter(isHero);
		const unique = new Set(picks);
		let n = 0;
		unique.forEach(() => n++);
		if (n !== STARTER_PICKS || picks.size() !== STARTER_PICKS || !picks.every((h) => d.offer?.includes(h) === true)) return true;
		d.owned = picks;
		d.offer = undefined;
		publish(p);
		save(p);
		return true;
	}
	if (kind === "spin") {
		const d = data.get(p);
		if (!d) {
			reply("spun", { error: "Still loading your heroes. Try again in a moment." });
			return true;
		}
		const left = normalHeroes().filter((h) => !d.owned.includes(h));
		if (d.spins <= 0) reply("spun", { error: "No spins left. Win a game to get one!" });
		else if (left.size() === 0) reply("spun", { error: "You already have every hero!" });
		else {
			const hero = left[math.random(0, left.size() - 1)];
			d.spins -= 1;
			d.owned.push(hero);
			publish(p);
			save(p);
			reply("spun", { hero });
		}
		return true;
	}
	if (kind === "buy") {
		const d = data.get(p);
		if (!d) {
			reply("bought", { error: "Still loading your heroes. Try again in a moment." });
			return true;
		}
		if (!isHero(msg)) reply("bought", { error: "No such hero." });
		else if (isBlue(msg)) reply("bought", { error: "Blue-star heroes only come from a SUPER SPIN." });
		else if (d.owned.includes(msg)) reply("bought", { error: "You already have this hero." });
		else if (d.spins < priceOf(msg)) reply("bought", { error: "Not enough spins. Win games to get more!" });
		else {
			d.spins -= priceOf(msg);
			d.owned.push(msg);
			publish(p);
			save(p);
			reply("bought", { hero: msg });
		}
		return true;
	}
	if (kind === "superspin") {
		const d = data.get(p);
		if (!d) {
			reply("spun", { error: "Still loading your heroes. Try again in a moment." });
			return true;
		}
		const { five, blue } = superPools(d.owned);
		if (d.spins < SUPER_SPIN_PRICE) reply("spun", { error: `A SUPER SPIN costs ${SUPER_SPIN_PRICE} spins. Win games to get more!` });
		else if (five.size() === 0 && blue.size() === 0) reply("spun", { error: "You already have every 5-star and blue-star hero!" });
		else {
			// 10% blue-star; if one side is empty, the other.
			const fromBlue = blue.size() > 0 && (five.size() === 0 || math.random() < SUPER_BLUE_CHANCE);
			const pool = fromBlue ? blue : five;
			const hero = pool[math.random(0, pool.size() - 1)];
			d.spins -= SUPER_SPIN_PRICE;
			d.owned.push(hero);
			publish(p);
			save(p);
			reply("spun", { hero });
		}
		return true;
	}
	return false;
}

/** A win anywhere (a match or a boss): one more spin, at most one per WIN_GAP seconds. */
export function reportWin(p: Player) {
	const d = data.get(p);
	if (!d || unreadable.has(p)) return;
	const now = os.time();
	if (now - (d.lastWin ?? 0) < WIN_GAP) return;
	d.lastWin = now;
	d.spins += 1;
	publish(p);
	save(p);
}
