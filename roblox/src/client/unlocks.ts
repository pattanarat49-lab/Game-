// The heroes this player has unlocked and their spins, as the server keeps them (player attributes,
// see server/unlocks.ts). Until they have loaded, or before the starters are picked, nothing is locked.

import { Players } from "@rbxts/services";
import { HERO_IDS } from "shared/gen/game";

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
	/** Heroes a spin can still land on. */
	pool: () => {
		const owned = ids("owned");
		return HERO_IDS.filter((h) => !owned.includes(h));
	},
	changed: (f: () => void) => {
		for (const a of ["owned", "spins", "offer", "unlocks"]) player.GetAttributeChangedSignal(a).Connect(f);
	},
};
