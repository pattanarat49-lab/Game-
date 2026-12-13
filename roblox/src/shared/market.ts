// MARKET (user's choice 2026-12-13): buy the locked hero you want with spins, or a SUPER SPIN.
// Blue-star SPECIAL heroes (user's list) are above 5 stars: a normal spin, the starter offer and
// the hero shop never give them; only a SUPER SPIN can (10% chance), and otherwise it gives a 5-star.
// The server checks everything again (server/unlocks.ts "buy" / "superspin").

import { heroOf, HERO_IDS } from "shared/gen/game";

/** Blue-star SPECIAL heroes: Time Emperor, Chrono Brawler, Plain Hero, Psychic Kid. */
export const BLUE_HEROES: readonly string[] = ["theworld", "starplatinum", "saitama", "mob"];
export const isBlue = (id: string) => BLUE_HEROES.includes(id);

/** Rarity tier 1-5 from the stars, 6 = blue-star SPECIAL. */
export const tierOf = (id: string) => (isBlue(id) ? 6 : math.clamp(math.floor(heroOf(id).stars), 1, 5));

/** Spins a hero costs, by its star rating (blue-star heroes are not for sale). */
export const MARKET_PRICE: Record<number, number> = { 1: 1, 2: 2, 3: 3, 4: 5, 5: 8 };
export const priceOf = (id: string) => MARKET_PRICE[math.min(tierOf(id), 5)];

/**
 * SUPER SPIN: bought with Robux (user 2026-12-13: 100 Robux), as a Developer Product of the game.
 * SUPER_SPIN_PRODUCT = its product id from Creator Hub (0 = not made yet: the button says SOON).
 * Paid random item rules: the odds are shown before buying, and players whose policy restricts paid
 * random items can't buy it (checked on the server).
 */
export const SUPER_SPIN_ROBUX = 100;
export const SUPER_SPIN_PRODUCT: number = 3744871290;
/** The chance of a blue-star hero (else a 5-star). */
export const SUPER_BLUE_CHANCE = 0.1;

/** What a normal spin, the starter offer or the shop can give: everything but blue-star heroes. */
export const normalHeroes = () => HERO_IDS.filter((h) => !isBlue(h));
/** What a SUPER SPIN can give from the heroes not owned yet: 5-star ones and blue-star ones. */
export const superPools = (owned: readonly string[]) => {
	const left = HERO_IDS.filter((h) => !owned.includes(h));
	return { five: left.filter((h) => tierOf(h) === 5), blue: left.filter((h) => isBlue(h)) };
};
