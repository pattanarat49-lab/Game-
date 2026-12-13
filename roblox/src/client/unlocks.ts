// The heroes this player has unlocked and their spins, as the server keeps them (player attributes,
// see server/unlocks.ts). Until they have loaded, or before the starters are picked, nothing is locked.

import { Players } from "@rbxts/services";
import { HERO_IDS } from "shared/gen/game";
import { normalHeroes, superPools } from "shared/market";

const player = Players.LocalPlayer;
const ids = (attr: string): string[] => {
	const v = player.GetAttribute(attr);
	if (!typeIs(v, "string") || v === "") return [];
	return v.split(",").filter((h) => (HERO_IDS as readonly string[]).includes(h));
};

export const unlocks = {
	loaded: () => player.GetAttribute("unlocks") === true,
	owned: () => ids("owned"),
	/** The 10 heroes offered as starters (empty once picked). */
	offer: () => ids("offer"),
	spins: () => {
		const v = player.GetAttribute("spins");
		return typeIs(v, "number") ? v : 0;
	},
	locked: (id: string) => {
		const owned = ids("owned");
		return owned.size() > 0 && !owned.includes(id);
	},
	/** Heroes still locked that the MARKET sells: not blue-star ones. */
	pool: () => {
		const owned = ids("owned");
		return normalHeroes().filter((h) => !owned.includes(h));
	},
	/** Heroes a normal spin can give (duplicates allowed): every hero but blue-star ones. */
	spinPool: () => normalHeroes(),
	/** Heroes a SUPER SPIN can give (duplicates allowed): 5-star and blue-star ones. */
	superPools: () => superPools(),
	changed: (f: () => void) => {
		for (const a of ["owned", "spins", "offer", "unlocks"]) player.GetAttributeChangedSignal(a).Connect(f);
	},
};
