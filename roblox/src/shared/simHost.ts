// Hosts one game of the shared simulation (RiftSim) on Roblox: the state, the
// object factories (same fields as client/src/localRoom.ts) and a Map-like
// collection with JavaScript Map semantics, which RiftSim relies on.
import { PlayerInput, StageId } from "./gen/game";
import { RiftSim, SimBullet, SimCollection, SimEnemy, SimPlayer, SimState, SimZone } from "./gen/sim";

const GONE = "\0";

/** Insertion-ordered map. forEach sees entries added during the loop and skips deleted ones, like a JavaScript Map. */
export class Collection<T extends defined> implements SimCollection<T> {
	size = 0;
	private order: string[] = [];
	private values = new Map<string, T>();
	private slots = new Map<string, number>();
	private looping = 0;
	private holes = 0;

	get(id: string) {
		return this.values.get(id);
	}
	has(id: string) {
		return this.values.has(id);
	}
	set(id: string, value: T) {
		if (!this.values.has(id)) {
			this.slots.set(id, this.order.size());
			this.order.push(id);
			this.size++;
		}
		this.values.set(id, value);
		return this;
	}
	delete(id: string) {
		const slot = this.slots.get(id);
		if (slot === undefined) return false;
		this.values.delete(id);
		this.slots.delete(id);
		this.order[slot] = GONE;
		this.holes++;
		this.size--;
		if (this.looping === 0) this.compact();
		return true;
	}
	forEach(cb: (value: T, key: string) => void) {
		this.looping++;
		let i = -1;
		while (++i < this.order.size()) {
			const k = this.order[i];
			if (k === GONE) continue;
			const v = this.values.get(k);
			if (v !== undefined) cb(v, k);
		}
		this.looping--;
		if (this.looping === 0) this.compact();
	}
	clear() {
		const keys = [...this.order];
		for (const k of keys) if (k !== GONE) this.delete(k);
	}
	private compact() {
		if (this.holes === 0) return;
		const kept: string[] = [];
		for (const k of this.order) if (k !== GONE) kept.push(k);
		this.order = kept;
		this.slots.clear();
		for (let i = 0; i < kept.size(); i++) this.slots.set(kept[i], i);
		this.holes = 0;
	}
}

export type HostState = SimState<SimPlayer, SimEnemy, SimBullet, SimZone>;

export function newState(): HostState {
	return {
		stage: "duel",
		players: new Collection<SimPlayer>(),
		enemies: new Collection<SimEnemy>(),
		bullets: new Collection<SimBullet>(),
		zones: new Collection<SimZone>(),
		timeStop: 0,
		timeStopBy: "",
		reality: 0,
		realityBy: "",
		phase: "intermission",
		wave: 0,
		phaseTimer: 0,
		lavaRadius: 0,
		winner: "",
		notice: "",
		botHero: "superman",
		botLevel: 2,
		map: 0,
		scoreA: 0,
		scoreB: 0,
	};
}

/** One running game: a RiftSim over plain objects (like the browser's solo LocalRoom). */
export function newSim(stage: StageId) {
	const state = newState();
	const sim = new RiftSim<SimPlayer, SimEnemy, SimBullet, SimZone>(state, {
player() {
			return {
        name: "",
        hero: "superman",
        x: 0,
        y: 0,
        aim: 0,
        hp: 0,
        maxHp: 0,
        dead: false,
        dashing: false,
        dashCooldown: 0,
        skillCooldown: 0,
        skill2Cooldown: 0,
        respawnIn: 0,
        score: 0,
        color: 0,
        attackSeq: 0,
        skillSeq: 0,
        skill2Seq: 0,
        owner: "",
        titan: 0,
        warp: 0,
        mt: 0,
        kbx: 0,
        kby: 0,
        kbSeq: 0,
        mode: 0,
        revive: 0,
        barrier: 0,
        latch: 0,
        beam: 0,
        buff: 0,
        power: 1,
        active2: 0,
        ready: false,
        stun: 0,
        big: 0,
        slow: 0,
        root: 0,
        slowPct: 0,
        silence: 0,
        taunt: 0,
        vanish: 0,
        domain: 0,
        link: "",
        disguise: "",
        team: 0,
        lives: 0,
        late: false,
        stats: "",
        shield: 0,
        stand: false,
        kos: 0,
        assists: 0,
        falls: 0,
        dealt: 0,
        taken: 0,
        title: "",
        mastery: 0,
      };
		},
		enemy() {
			return { kind: "cinderling", x: 0, y: 0, hp: 0, maxHp: 0, hitFlash: 0, beamState: 0, beamAngle: 0, move: 0, stun: 0, big: 0, slow: 0, root: 0 };
		},
		bullet() {
			return { kind: "snipe", x: 0, y: 0, vx: 0, vy: 0, hostile: false };
		},
		zone() {
			return { kind: "", x: 0, y: 0, radius: 0, life: 0, maxLife: 0 };
		},
	}, stage);
	return { state, sim };
}

export type { PlayerInput };
