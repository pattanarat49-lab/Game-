// Weapons painted into hero pictures that are cut out so they can move (user request 2026-12-12: "heroes
// holding a blade: make the weapon move; ranged weapons point the way the hero shoots").
// Each piece is a box of the picture (client/art/heroes/<id>/south.png pixels, x0 y0 inclusive, x1 y1
// exclusive) and the grip it turns around. Melee weapons swing on a basic attack (and sway while idle or
// walking); ranged ones turn to the aim.

export interface WeaponPiece {
  box: [number, number, number, number];
  grip: [number, number];
}

export interface HeldWeapon {
  ranged: boolean;
  pieces: WeaponPiece[];
}

const melee = (...pieces: [number, number, number, number, number, number][]): HeldWeapon => ({
  ranged: false,
  pieces: pieces.map(([x0, y0, x1, y1, gx, gy]) => ({ box: [x0, y0, x1, y1], grip: [gx, gy] })),
});
const ranged = (x0: number, y0: number, x1: number, y1: number, gx: number, gy: number): HeldWeapon => ({
  ranged: true,
  pieces: [{ box: [x0, y0, x1, y1], grip: [gx, gy] }],
});

export const HELD_WEAPONS: Record<string, HeldWeapon | undefined> = {
  // blades, axes, spears
  thorfinn: melee([18, 25, 26, 32, 19, 27]),
  zoro: melee([25, 12, 33, 28, 25, 24]),
  mihawk: melee([25, 13, 35, 31, 27, 29]),
  hisoka: melee([26, 16, 29, 26, 27, 24]),
  asta: melee([22, 17, 31, 29, 23, 26]),
  brook: melee([19, 19, 32, 27, 20, 25]),
  law: melee([21, 16, 30, 28, 22, 26]),
  whitebeard: melee([0, 0, 7, 31, 5, 22]),
  ichigo: melee([0, 14, 9, 28, 8, 24]),
  maki: melee([0, 24, 10, 33, 9, 26]),
  inosuke: melee([0, 7, 8, 21, 7, 19], [26, 7, 34, 21, 26, 19]),
  isekai: melee([23, 10, 32, 25, 24, 23]),
  warrior: melee([19, 15, 26, 27, 20, 25]),
  reaper: melee([21, 0, 33, 23, 23, 20]),
  berserker: melee([22, 8, 32, 27, 23, 24]),
  okita: melee([0, 24, 10, 31, 9, 25]),
  zenitsu: melee([22, 25, 27, 30, 22, 27]),
  // staffs, bows, guns
  rudeus: ranged(21, 13, 30, 32, 22, 24),
  fern: ranged(19, 17, 33, 30, 20, 26),
  druid: ranged(20, 0, 28, 30, 22, 20),
  archer: ranged(19, 9, 27, 28, 21, 18),
  usopp: ranged(25, 13, 34, 26, 26, 20),
  nami: ranged(24, 12, 32, 27, 25, 23),
  rick: ranged(21, 20, 26, 28, 22, 25),
};
