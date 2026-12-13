// MARKET: buy the locked hero you want with spins (user's choice 2026-12-13), instead of a random one.
// The price grows with the hero's stars. The server checks it again (server/unlocks.ts "buy").

import { heroOf } from "shared/gen/game";

/** Spins a hero costs, by its star rating. */
export const MARKET_PRICE: Record<number, number> = { 1: 1, 2: 2, 3: 3, 4: 5, 5: 8 };

export const priceOf = (id: string) => MARKET_PRICE[math.clamp(math.floor(heroOf(id).stars), 1, 5)];
