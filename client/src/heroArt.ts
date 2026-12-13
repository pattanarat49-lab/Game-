// Heroes drawn from hand-made pictures (see scripts/embed-hero-art.mjs) instead of pixel grids.
// Each one has a front view, mirrored when the hero aims left; heroes with side and back views (4, or 8 with
// diagonals) show the one closest to where they aim instead.

import { HERO_SPRITES, renderPixelSprite } from "./art";
import { HERO_ART_DATA, HERO_ATTACK_DATA, PROP_ART_DATA } from "./heroArt.data";

export type Facing = "south" | "east" | "north" | "west" | "south-east" | "north-east" | "north-west" | "south-west";

// Facings in order of screen angle (0 = east; screen y grows downward, so +90 degrees is south).
const EIGHT: Facing[] = ["east", "south-east", "south", "south-west", "west", "north-west", "north", "north-east"];

/** How each picture sits in the world: its scale (vs. a pixel-grid hero) and where its feet are. */
interface ArtLayout {
  scale: number;
  originY: number;
}
const LAYOUT: Record<string, ArtLayout> = {
  golem: { scale: 1, originY: 0.97 },
  mossgolem: { scale: 0.8, originY: 0.97 },
  oni: { scale: 0.75, originY: 0.97 },
  kaido: { scale: 0.8, originY: 0.97 },
  // DRAGON FORM: the user's dragon frames (dragon_idle_n / dragon_move_n props), facing right.
  kaidodragon: { scale: 0.8, originY: 0.95 },
  gongrown: { scale: 0.5, originY: 0.98 },
  bigmom: { scale: 0.8, originY: 0.97 },
  whitebeard: { scale: 0.75, originY: 0.97 },
  blackbeard: { scale: 0.75, originY: 0.97 },
  alphonse: { scale: 0.8, originY: 0.97 },
  ainz: { scale: 0.8, originY: 0.97 },
  rika: { scale: 0.5, originY: 0.97 },
  poseidon: { scale: 0.45, originY: 0.97 }, // the picture is drawn finer (65px tall)
  penblade: { scale: 0.5, originY: 0.97 }, // 56px tall
  souji: { scale: 0.55, originY: 0.97 }, // 51px tall
  piarre: { scale: 0.52, originY: 0.97 }, // the user's boxer picture as is (43px tall with the hair, 2026-12-13)
  ripper: { scale: 0.56, originY: 0.97 }, // 50px tall
  joyboy: { scale: 0.35, originY: 0.97 }, // the user's picture as is (61px tall, 2026-12-13)
  sukuna: { scale: 0.24, originY: 0.97 }, // the user's picture as is (92px tall, 2026-12-13)
  joyboygiant: { scale: 0.4, originY: 0.97 }, // RUBBER GIANT form picture (90x77 with smoke), a bit bigger than him
  // The Detective's chess pieces (52px and 66px tall pictures): a small pawn, a queen taller than a hero.
  pawn: { scale: 1 / 3, originY: 0.97 },
  queen: { scale: 0.45, originY: 0.97 },
  // Agamemnon's gladiators: half a hero's size, then 30% bigger (user, 2026-12-12).
  gladiator: { scale: 13 / 30, originY: 0.97 },
};
/** Same for the basic-attack swing frames, which can be a bigger canvas than the standing pictures. */
const ATTACK_LAYOUT: Record<string, ArtLayout> = {};
/** How long a basic-attack swing animation plays, in seconds. */
export const SWING_TIME = 0.25;

export function hasHeroArt(hero: string): boolean {
  return !!HERO_ART_DATA[hero];
}

export function heroArtLayout(hero: string): ArtLayout {
  // Front views are clean pixel sprites about 33px tall, feet on the bottom row. At 2/3 scale each sprite
  // pixel lands on exactly 2 screen pixels (x1.5 hero scale, x2 camera zoom), which keeps them crisp.
  return LAYOUT[hero] ?? { scale: 2 / 3, originY: 0.97 };
}

/** Whether the hero has only a front view (mirrored to face left instead of turning). */
export function frontOnly(hero: string): boolean {
  return !!HERO_ART_DATA[hero] && !HERO_ART_DATA[hero]!.east;
}

/** The facing for an aim angle: the nearest of 8 if the hero has diagonal pictures, else of 4. */
export function facingOf(aim: number, hero: string): Facing {
  if (frontOnly(hero)) return "south";
  const eight = !!HERO_ART_DATA[hero]?.["south-east"];
  const step = eight ? Math.PI / 4 : Math.PI / 2;
  const n = Math.round(aim / step);
  const i = (((n * (eight ? 1 : 2)) % 8) + 8) % 8;
  return EIGHT[i];
}

export function attackArtLayout(hero: string): ArtLayout {
  return ATTACK_LAYOUT[hero] ?? heroArtLayout(hero);
}

/**
 * The swing frame to show `t` (0..1) through a basic attack aimed at `aim`, and whether to mirror it,
 * or undefined if the hero has no swing frames. The front swing is used when he faces the camera;
 * otherwise the side swing (the east one, mirrored for the west side when there is no west one).
 */
export function attackFrame(hero: string, aim: number, t: number): { texture: string; flip: boolean } | undefined {
  const swing = HERO_ATTACK_DATA[hero];
  if (!swing) return undefined;
  const facing = facingOf(aim, hero);
  const left = Math.cos(aim) < -0.01;
  let dir: string | undefined;
  let flip = false;
  if (swing[facing]) dir = facing;
  else if (facing === "south" && swing.south) dir = "south";
  else if (left && swing.west) dir = "west";
  else if (swing.east) {
    dir = "east";
    flip = left;
  } else if (swing.west) {
    dir = "west";
    flip = !left;
  } else dir = Object.keys(swing)[0];
  if (!dir) return undefined;
  const n = swing[dir]!.length;
  const i = Math.min(n - 1, Math.floor(Math.max(0, t) * n));
  return { texture: `hero_${hero}_atk_${dir}_${i}`, flip };
}

/** Load every facing picture as a Phaser texture named `hero_<id>_<facing>` (plus swing frames and prop pictures). */
export function loadHeroArt(load: Phaser.Loader.LoaderPlugin) {
  for (const [hero, frames] of Object.entries(HERO_ART_DATA)) {
    for (const [facing, uri] of Object.entries(frames)) load.image(`hero_${hero}_${facing}`, uri);
  }
  for (const [name, uri] of Object.entries(PROP_ART_DATA)) load.image(name, uri);
  for (const [hero, swing] of Object.entries(HERO_ATTACK_DATA)) {
    for (const [dir, list] of Object.entries(swing)) list!.forEach((uri, i) => load.image(`hero_${hero}_atk_${dir}_${i}`, uri));
  }
}

/** The picture for the hero select cards: the hand-made front view, or the pixel-grid sprite. */
export function heroPortrait(hero: string): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  // Same 8:9 shape as the pixel-grid portraits, so the cards keep their layout while the picture loads.
  canvas.width = 48;
  canvas.height = 54;
  paintPortrait(canvas, hero);
  return canvas;
}

/** Resize `canvas` to the hero's portrait and draw it there (a moment later for hand-made art, which loads first). */
export function paintPortrait(canvas: HTMLCanvasElement, hero: string) {
  const front = HERO_ART_DATA[hero]?.south;
  if (!front) {
    const sprite = renderPixelSprite(HERO_SPRITES[hero as keyof typeof HERO_SPRITES]);
    canvas.width = sprite.width;
    canvas.height = sprite.height;
    canvas.getContext("2d")!.drawImage(sprite, 0, 0);
    return;
  }
  canvas.dataset.hero = hero;
  const img = new Image();
  img.onload = () => {
    if (canvas.dataset.hero !== hero) return; // another hero was painted here since
    // Pictures come in different sizes: fit them in the 8:9 frame, centred, feet on the bottom edge.
    canvas.width = Math.max(img.width, Math.ceil((img.height * 8) / 9));
    canvas.height = Math.round((canvas.width * 9) / 8);
    canvas.getContext("2d")!.drawImage(img, Math.floor((canvas.width - img.width) / 2), canvas.height - img.height);
  };
  img.src = front;
}

/** Heroes drawn from their own frame animations (prop textures <name>_idle_n / <name>_move_n) instead of a walk. */
export const DRAGON_FRAMES: Record<string, { name: string; idle: number; move: number; time: number }> = {
  kaidodragon: { name: "dragon", idle: 5, move: 5, time: 0.12 },
};

/** Heroes that walk with stepping feet: every hero drawn from a front picture. */
/** No legs to step with (chess pieces, a bird): they only hop. */
const HOP_ONLY = new Set(["pawn", "queen", "angrybird"]);

export function walksWithFeet(hero: string): boolean {
  return frontOnly(hero) && !DRAGON_FRAMES[hero];
}

/**
 * The walk cycle, the classic 4 poses of a pixel-art walk seen from the front:
 * 0 contact (left foot forward, right foot back), 1 passing (right knee up), 2 contact (mirror), 3 passing (left knee up).
 * The body sits lowest on a contact pose and the head follows the body one frame late.
 * Offsets are in picture pixels, + is down.
 */
const WALK_POSES = [
  { left: 1, right: -1, body: 1, head: 0 },
  { left: 0, right: -3, body: 0, head: 1 },
  { left: -1, right: 1, body: 1, head: 0 },
  { left: -3, right: 0, body: 0, head: 1 },
];
export const WALK_FRAMES = WALK_POSES.length;
/** Seconds per pose at walking speed: two steps every 0.56 s. */
export const WALK_FRAME_TIME = 0.14;
const PAD_TOP = 1;
const PAD_BOTTOM = 1;
const walkOrigin = new Map<string, number>();

/** The origin (0-1 of the frame's height) that puts a walk frame's feet where the standing picture's feet are. */
export function walkOriginY(hero: string): number {
  return walkOrigin.get(hero) ?? heroArtLayout(hero).originY;
}

/** A contact pose (a foot just landed): the moment for the squash and a puff of dust. */
export function walkContact(frame: number): boolean {
  return frame % 2 === 0;
}

/**
 * Build the walk frames `hero_<id>_walk_<n>` from the front picture. The picture is cut into head, body and the
 * two legs (split at the gap between the feet, or down the middle when there is none) and each part is moved by
 * the pose: the stepping foot comes 1 pixel toward the camera, the other goes back, the passing knee lifts 3.
 */
export function makeWalkFrames(textures: Phaser.Textures.TextureManager, hero: string) {
  const key = `hero_${hero}_south`;
  if (!textures.exists(key)) return;
  const img = textures.get(key).getSourceImage() as HTMLImageElement;
  const w = img.width;
  const h = img.height;
  const src = document.createElement("canvas");
  src.width = w;
  src.height = h;
  const sctx = src.getContext("2d")!;
  sctx.drawImage(img, 0, 0);
  const alpha = sctx.getImageData(0, 0, w, h).data;
  const solid = (x: number, y: number) => alpha[(y * w + x) * 4 + 3] > 0;
  const gapIn = (y: number): [number, number] | undefined => {
    let l = 0;
    while (l < w && !solid(l, y)) l++;
    let r = w - 1;
    while (r > l && !solid(r, y)) r--;
    let best: [number, number] | undefined;
    for (let x = l + 1; x < r; x++) {
      if (solid(x, y)) continue;
      let e = x;
      while (e < r && !solid(e, y)) e++;
      if (!best || e - x > best[1] - best[0]) best = [x, e];
      x = e;
    }
    return best;
  };
  // The bottom of the figure (pictures may have empty rows under the feet).
  let bottom = h - 1;
  while (bottom > 0 && ![...Array(w).keys()].some((x) => solid(x, bottom))) bottom--;
  const feetGap = gapIn(bottom);
  let split: number;
  let legTop: number;
  if (feetGap) {
    split = Math.round((feetGap[0] + feetGap[1]) / 2);
    let top = bottom;
    while (top > bottom - h * 0.3 && gapIn(top - 1)) top--;
    legTop = Math.max(top - 1, bottom - Math.round(h * 0.22));
  } else {
    // A long robe or one big foot: the bottom part still steps, split down the middle of the figure.
    let l = 0;
    while (l < w && !solid(l, bottom)) l++;
    let r = w - 1;
    while (r > l && !solid(r, bottom)) r--;
    split = Math.round((l + r + 1) / 2);
    legTop = bottom - Math.max(3, Math.round(h * 0.14));
  }
  // Only the columns the feet stand on step; anything held low at the sides (a weapon, a cape, a tail)
  // stays with the body instead of being cut in two.
  let footL = split;
  let footR = split;
  for (let y = Math.max(0, bottom - 2); y <= bottom; y++) {
    for (let x = 0; x < w; x++) {
      if (!solid(x, y)) continue;
      footL = Math.min(footL, x);
      footR = Math.max(footR, x + 1);
    }
  }
  footL = Math.max(0, footL - 1);
  footR = Math.min(w, footR + 1);
  const headEnd = Math.round(h * 0.47); // chibi heroes: the head is about half the picture
  const H = h + PAD_TOP + PAD_BOTTOM;
  walkOrigin.set(hero, (PAD_TOP + heroArtLayout(hero).originY * h) / H);
  if (textures.exists(`${hero}_walk_0`)) {
    // Hand-made walk frames (art/props/<id>_walk_<n>.png, the picture's size plus the same padding): used as they are.
    for (let f = 0; f < WALK_FRAMES; f++) {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = H;
      c.getContext("2d")!.drawImage(textures.get(`${hero}_walk_${f}`).getSourceImage() as HTMLImageElement, 0, 0);
      const name = `hero_${hero}_walk_${f}`;
      if (textures.exists(name)) textures.remove(name);
      textures.addCanvas(name, c);
    }
    return;
  }
  const still = { left: 0, right: 0, body: 0, head: 0 };
  WALK_POSES.forEach((step, f) => {
    const pose = HOP_ONLY.has(hero) ? still : step;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = H;
    const ctx = c.getContext("2d")!;
    ctx.imageSmoothingEnabled = false;
    const part = (x0: number, x1: number, y0: number, y1: number, dy: number) => {
      if (x1 > x0 && y1 > y0) ctx.drawImage(src, x0, y0, x1 - x0, y1 - y0, x0, PAD_TOP + y0 + dy, x1 - x0, y1 - y0);
    };
    const leg = (x0: number, x1: number, dy: number) => {
      part(x0, x1, legTop, h, dy);
      // A leg that comes forward gets longer: repeat its top row into the space it left.
      for (let i = 0; i < dy; i++) part(x0, x1, legTop, legTop + 1, i);
    };
    part(0, footL, legTop, h, pose.body);
    part(footR, w, legTop, h, pose.body);
    leg(footL, split, pose.left);
    leg(split, footR, pose.right);
    // The body covers the tops of the legs (a lifted knee tucks under it); one row more on top so a head
    // that lags above it never leaves a hole at the neck.
    part(0, w, headEnd - 1, legTop, pose.body);
    part(0, w, 0, headEnd, pose.head);
    const name = `hero_${hero}_walk_${f}`;
    if (textures.exists(name)) textures.remove(name);
    textures.addCanvas(name, c);
  });
}

/**
 * Basic-attack poses made from the front picture (2026-10-09), two for a punch and two for a sword:
 * `hero_<id>_atkp_<n>` / `hero_<id>_atks_<n>`, 0 = the wind-up, 1 = the hit. The picture faces right (it is
 * mirrored to aim left), so the right-hand arm is the striking one: it pulls back (punch) or goes up over the
 * head (sword) on the wind-up, then shoots out in front on the hit while the head and body follow it and the
 * feet spread into a stance. Attacking on the move keeps the legs walking: `..._w<walk frame>` takes the legs
 * from that walk frame instead. Made on first use (there are many heroes); same padding as the walk frames,
 * so walkOriginY fits. Returns the texture key, or undefined for a hero without a picture.
 */
export function attackPose(textures: Phaser.Textures.TextureManager, hero: string, kind: "atkp" | "atks", f: number, walk?: number): string | undefined {
  const name = `hero_${hero}_${kind}_${f}${walk === undefined ? "" : `_w${walk}`}`;
  if (textures.exists(name)) return name;
  const key = `hero_${hero}_south`;
  if (!textures.exists(key)) return undefined;
  const img = textures.get(key).getSourceImage() as HTMLImageElement;
  const w = img.width;
  const h = img.height;
  const src = document.createElement("canvas");
  src.width = w;
  src.height = h;
  const sctx = src.getContext("2d")!;
  sctx.drawImage(img, 0, 0);
  const alpha = sctx.getImageData(0, 0, w, h).data;
  const solid = (x: number, y: number) => alpha[(y * w + x) * 4 + 3] > 0;
  const headEnd = Math.round(h * 0.47);
  const legTop = Math.round(h * 0.8);
  const midY = Math.round((headEnd + legTop) / 2);
  let bodyL = 0;
  while (bodyL < w && !solid(bodyL, midY)) bodyL++;
  let bodyR = w - 1;
  while (bodyR > bodyL && !solid(bodyR, midY)) bodyR--;
  const armW = Math.max(3, Math.round((bodyR - bodyL + 1) * 0.28));
  const armL = Math.min(w, bodyL + armW); // the back arm is columns 0..armL
  const armR = Math.max(armL, bodyR + 1 - armW); // the striking arm is columns armR..w
  const PAD = 6;
  const W = w + 2 * PAD;
  const H = h + PAD_TOP + PAD_BOTTOM;
  type Pose = { head: [number, number]; body: [number, number]; front: [number, number]; back: [number, number]; legF: number; legB: number };
  const poses: Record<string, Pose[]> = {
    atkp: [
      { head: [-1, 0], body: [-1, 0], front: [-3, -1], back: [0, 1], legF: 0, legB: -1 },
      { head: [1, 0], body: [1, 0], front: [5, -1], back: [-1, 1], legF: 1, legB: -1 },
    ],
    atks: [
      { head: [-1, 0], body: [-1, 0], front: [-1, -5], back: [0, 0], legF: 0, legB: -1 },
      { head: [1, 1], body: [1, 1], front: [4, 2], back: [-1, 1], legF: 2, legB: -1 },
    ],
  };
  const pose = poses[kind][f];
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  const part = (x0: number, x1: number, y0: number, y1: number, [dx, dy]: [number, number]) => {
    if (x1 > x0 && y1 > y0) ctx.drawImage(src, x0, y0, x1 - x0, y1 - y0, PAD + x0 + dx, PAD_TOP + y0 + dy, x1 - x0, y1 - y0);
  };
  const walkKey = `hero_${hero}_walk_${walk}`;
  if (walk !== undefined && textures.exists(walkKey)) {
    // legs from the walk frame (a raised knee goes up under the body, which is drawn over it)
    const wf = textures.get(walkKey).getSourceImage() as HTMLCanvasElement;
    const y0 = PAD_TOP + legTop - 3;
    ctx.drawImage(wf, 0, y0, wf.width, H - y0, PAD + Math.round((w - wf.width) / 2), y0, wf.width, H - y0);
  } else {
    // legs: the back one stays planted, the front one steps out
    const mid = Math.round((bodyL + bodyR) / 2);
    part(0, mid, legTop, h, [pose.legB, 0]);
    part(mid, w, legTop, h, [pose.legF, 0]);
  }
  const armTop = Math.round(headEnd + (legTop - headEnd) * 0.4); // below any hair hanging past the chin
  const arm = (x0: number, x1: number, [dx, dy]: [number, number], shoulder: number) => {
    // an arm that moves away from the body is stretched: its shoulder column fills the space it left
    const [bx, by] = pose.body;
    if (kind === "atkp") for (let ox = Math.min(bx, dx) + 1; ox < Math.max(bx, dx); ox++) part(shoulder, shoulder + 1, armTop, legTop + 1, [ox, by + Math.round(((dy - by) * (ox - bx)) / (dx - bx))]);
    part(x0, x1, headEnd - 1, legTop + 1, [dx, dy]);
  };
  part(Math.max(0, armL - 2), Math.min(w, armR + 2), headEnd - 1, legTop + 1, pose.body); // covers the seams
  arm(0, armL, pose.back, armL - 1);
  part(armL, armR, headEnd - 1, legTop + 1, pose.body);
  part(0, w, 0, headEnd, pose.head);
  arm(armR, w, pose.front, armR); // the striking arm in front of everything
  textures.addCanvas(name, c);
  return name;
}
