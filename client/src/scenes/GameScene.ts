import Phaser from "phaser";
import { Client } from "colyseus.js";
import { RoomLink } from "../roomLink";
import {
  matchRatings,
  RANKED_CODE,
  rankTier,
  CENTER_X,
  CENTER_Y,
  ENEMIES,
  EnemyKind,
  MAP_COLS,
  MAP_ROWS,
  PLAYER_RADIUS,
  PlayerInput,
  ROOM_NAME,
  SERVER_PORT,
  TILE,
  WORLD_H,
  WORLD_W,
  BEAM_LENGTH,
  KONG_CHARGE_SPEED,
  KONG_CHARGE_TIME,
  KONG_CHARGE_WIDTH,
  BEAM_WIDTH,
  HEROES,
  SkillDef,
  DASH_COOLDOWN,
  DASH_SPEED,
  DASH_TIME,
  KNOCKBACK_DECAY,
  ROCKS,
  SWORD_GOD,
  ANCIENT_KNIGHT,
  CTHULHU,
  beamReach,
  stageOf,
  ringStage,
  areaOf,
  hitsRock,
  CLASSIC_LIVES,
  selectStage,
  EMPTY_INPUT,
  heroOf,
  inLava,
  inputDirection,
  moveCircle,
  movesInStoppedTime,
  HERO_SCALE,
  BIG_SCALE,
  BIG_SLOW,
  heroSpeed,
  CHARGE_FULL,
  CHARGE_SLOW,
  chargePower,
  chargeTimeOf,
  isChargeSkill,
  placeRangeOf,
  chargeReach,
  alienForms,
  formAngle,
  formFromAim,
  aimPickScore,
} from "../../../shared/game";
import type { HudScene } from "./HudScene";
import { LocalRoom } from "../localRoom";
import { drawFxAura, drawFxZone, fxBuffStep, fxGuide, fxShotTexture } from "../fx";
import { Lobby } from "../lobby";
import { drawClassicGround, drawRoyaleGround, drawRoyaleWaterGlints } from "../classicMap";
import { SongId, attackSound, dashSound, hurtSound, koSound, playJingle, playMusic, skillSound } from "../audio";
import { ROYALE_HEAL_RADIUS, ROYALE_MAP } from "../../../shared/royale";
import { MAP_H, MAP_Y, classicMap, inBush, mapBlocksShot, seesInto } from "../../../shared/maps";
import { RiftSim, TITAN_ATTACK_COOLDOWN } from "../../../shared/sim";
import { WorldView } from "../worldView";
import { CHAPTER_THREE, CHAPTER_TWO, showIntro } from "../intro";
import { beatCthulhu, beatKnight } from "../progress";
import { recordResult, statsJson } from "../stats";
import { ScoreRow, closeScoreboard, showRankLine, showScoreboard } from "../scoreboard";
import { heroMastery, recordMatch, wornTitle } from "../profile";
import { DraftScreen } from "../draft";
import { accountData } from "../account";
import { TutorialView } from "../tutorial";
import { isTouchDevice } from "../touch";
import { ABYSS, DUNGEON, GLITCH, HEAVEN, OPEN_WORLD } from "../../../shared/world";
import { BLOCK, MAP_W as CLASSIC_W, MAP_X as CLASSIC_X } from "../../../shared/maps";
import { FOG_PUFFS } from "../fog.data";
import { fxQuality, heroFxStyle, playHeroAttackFx, playHeroCastFx, playHitFx } from "../heroFx";

/** Which close-range swing a hero's basic attack plays, if any (punchers, sword fighters, kickers). */
function meleeKind(p: any): "punch" | "sword" | "kick" | undefined {
  const hero = heroOf(p.hero);
  if (p.titan > 0 || (hero.gun && p.mode === 1) || p.hero === "poseidon" || p.hero === "penblade") return undefined; // those two have their own drawn swings
  if (hero.sword && p.buff > 0) return "sword";
  if (hero.lineAttack) return hero.attack === "sword" ? "sword" : "kick";
  if (hero.attack === "punch") return "punch";
  if (hero.attack === "sword") return "sword";
  return undefined;
}
import { DRAGON_FRAMES, attackArtLayout, attackPose, attackFrame, facingOf, frontOnly, hasHeroArt, heroArtLayout, SWING_TIME, WALK_FRAMES, WALK_FRAME_TIME, walksWithFeet, walkContact, walkOriginY } from "../heroArt";

interface PlayerView {
  body: Phaser.GameObjects.Image;
  /** Where another player's dash began, until we see which way it goes (for the dash burst). */
  dashFrom?: { x: number; y: number; t: number };
  wasDashing?: boolean;
  weapon?: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  /** Open World: the title the player wears, over the name tag. */
  tag?: Phaser.GameObjects.Text;
  bar: Phaser.GameObjects.Graphics;
  lastHp: number;
  /** The white strip under the health bar that drains after a hit. */
  hpTrail?: number;
  wasDead?: boolean;
  hurtFlash: number;
  attackSeq: number;
  skillSeq: number;
  skill2Seq: number;
  glitch?: Phaser.GameObjects.Image[]; // Yaotsu's and the Hacker's "error" afterimages
  /** The Hacker: where the server last had him, to draw a glitch streak when he jumps. */
  gx?: number;
  gy?: number;
  trail?: Phaser.GameObjects.Image[]; // Speed Raptor's afterimages
  trailPts?: { x: number; y: number }[]; // where the body was over the last frames
  heroId: string; // a hero swap (PvP player select) rebuilds the view
  spin?: number; // SPINNING KICK: seconds of the spin animation left
  bike?: Phaser.GameObjects.Image; // MOTORCYCLE: the bike under the Hopper Rider
  look?: string; // the body's look without its facing, so turning around does not count as a transformation
  walkX?: number; // where the body was last frame, to tell walking from standing
  walkY?: number;
  walkT?: number; // time spent walking (picks the walk frame)
  walkStill?: number; // time standing still since the last step
  dragonLeft?: boolean; // DRAGON FORM: facing left (it faces the way it goes)
  dragonX?: number;
  walkFrame?: number; // the walk pose shown last frame (a new contact pose kicks up dust)
  swing?: number; // seconds left of a hand-made basic-attack swing animation
}

/** A short-lived swing, slash or shockwave drawn on top of the world. */
interface Effect {
  kind: "punch" | "sword" | "smash" | "muzzle" | "bolt" | "storm" | "blast" | "impact" | "heal" | "line" | "slashes" | "ripple" | "jab" | "gatling" | "rewind" | "kick" | "tkick" | "biglight" | "spinkick" | "purple" | "bluelaser" | "flame" | "thunder" | "glitchline" | "firestreak";
  x: number;
  y: number;
  aim: number;
  range: number;
  arc: number;
  age: number;
  life: number;
  /** Stays on this player as they move (GATLING PUNCH). */
  follow?: PlayerView;
  /** RUBBER GIANT's FIST BARRAGE: the user's flying-fist frames are drawn instead of the small fists. */
  giant?: boolean;
  /** A dash's trail: goes through walls (everything else fired stops at the first wall). */
  through?: boolean;
  /** The full length before walls cut it short. */
  range0?: number;
}

/** FINAL BLOW's crater: the ground caves in where the punch lands (user request 2026-12-12). */
interface Crater {
  x: number;
  y: number;
  age: number;
  /** Jagged rim of the pit, as a radius per point (fraction of CRATER_R). */
  rim: number[];
  /** Cracks running out of the rim: polylines, from the rim outward. */
  cracks: { x: number; y: number }[][];
  /** Rock chunks thrown up: direction, speed, launch speed up, size, colour. */
  rocks: { a: number; v: number; up: number; s: number; c: number }[];
  /** Dust puffs rolling out along the ground. */
  dust: { a: number; d: number; r: number }[];
}
const ROACH_SCALE = 2 / 3; // COCKROACH SHOT roach art: 2 screen px per art px, like the heroes
const ROACH_ORIGIN_X = 13.5 / 36; // body centre in the 36x28 roach picture
const ROACH_STEPS = 24; // leg frames per second (4-frame tripod gait)
const ROACH_WOBBLE = 1.6; // px the body zig-zags side to side
const CRATER_R = 42; // pit radius (px); cracks reach ~2.5x
const CRATER_LIFE = 5; // seconds the crater stays, fading over the last 1.5s
const CRATER_FLAT = 0.82; // the pit is a little flatter than round (seen from above, slightly tilted)
const CRATER_GRAVITY = 520;

/** Three-Blade Ronin's skill slashes (user request 2026-12-12): DEMON CUT and CYCLONE SLASH. */
interface RoninFx {
  kind: "demon" | "cyclone";
  /** Where the skill was cast (for DEMON CUT: the dash's start or end, settled from how the hero moves). */
  x: number;
  y: number;
  aim: number;
  age: number;
  follow?: PlayerView;
  /** DEMON CUT's lane once settled. */
  sx?: number;
  sy?: number;
  ex?: number;
  ey?: number;
  /** Which timed beats (landing cut, pulses, burst) have shaken the camera already. */
  beats: number;
}
const RONIN_GREEN = 0x30d060;
const RONIN_LIGHT = 0xb8ffd0;
const RONIN_CORE = 0xf4fff6;
const RONIN_FLAT = 0.72; // ground circles seen from above
/** CURSED ARENA's floor picture: its glowing ring (~98px from the centre of the 256px picture) sits on the domain's edge. */
const DOMAIN_FLOOR_FIT = 256 / 98;
const DEMON_LEN = 150; // DEMON CUT's dash (heroes2.ts)
const DEMON_LIFE = 0.95;
const CYCLONE_LIFE = 1.8;

/** BLAZE SPEAR's fire (user request 2026-12-13: "make it look like real fire"): flame bits that flicker and rise off the arrow. */
interface FireBit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
}
const FIRE_BITS_MAX = 160;
/** A flame's colour as it cools: white-hot, yellow, orange, red, then smoke. */
const FIRE_RAMP: [number, number][] = [
  [0.12, 0xfff6c8],
  [0.3, 0xffd040],
  [0.5, 0xff8a1a],
  [0.68, 0xff4010],
  [0.8, 0xb01808],
];

/** Flowing Blade's skill effects (user request 2026-12-12): TIDE ROLL flowing water, DAWN DANCE a spinning cut of fire. */
interface FlowFx {
  kind: "tide" | "dawn";
  x: number;
  y: number;
  aim: number;
  age: number;
  follow?: PlayerView;
  beats: number;
}
const TIDE_LEN = 160; // TIDE ROLL's lane (heroes2.ts)
const TIDE_W = 36;
const TIDE_LIFE = 1.2;
const DAWN_R = 50; // DAWN DANCE's ring (heroes2.ts)
const DAWN_LIFE = 5; // its boost lasts 5s
const DAWN_FLAMES = 42;
const WATER_DEEP = 0x0a4fc0;
const WATER = 0x2a8cff;
const WATER_LIGHT = 0x8fd6ff;
const FOAM = 0xeefaff;
const FIRE_DEEP = 0xb01808;
const FIRE = 0xff5a10;
const FIRE_MID = 0xffa024;
const FIRE_LIGHT = 0xffe070;
const FIRE_CORE = 0xfff8d8;

/** Ancient Warlord's SPIRIT ARMOR (user request 2026-12-12): a see-through purple flaming spirit
 *  warrior behind him (art/props/spiritaura.png, from the user's picture) and a purple-flame arm swing. */
interface SpiritFx {
  x: number;
  y: number;
  aim: number;
  age: number;
  follow?: PlayerView;
  img?: Phaser.GameObjects.Image;
  swung: boolean;
  embers: { x: number; y: number; vx: number; vy: number; life: number; age: number; size: number }[];
}
/** Ancient Warlord's SKY METEOR (user request 2026-12-12): a flaming rock falls from the sky and blows up. */
interface MeteorFx {
  x: number;
  y: number;
  r: number;
  fall: number;
  age: number;
  hit: boolean;
  bits: { x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; rock: boolean; life: number; age: number }[];
}
/** Sand Ninja's SAND TOMB (user request 2026-12-12): a sandstone sphinx falls on the foe and crumbles to sand. */
interface SphinxFx {
  x: number;
  y: number;
  r: number;
  fall: number;
  age: number;
  hit: boolean;
  flip: boolean;
  img?: Phaser.GameObjects.Image;
  bits: { x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; c: number; life: number; age: number; dust: boolean }[];
}
const SPHINX_SCALE = 1.5; // 64x46 picture (art/props/sphinx_0..3.png), wider than the tomb
const SPHINX_DROP = 300; // it starts this high above the spot
const SPHINX_STAND = 0.55; // seconds it stands whole after landing
const SPHINX_CRUMBLE = 0.9; // seconds it takes to crumble into a heap (frames 1-3)
const SPHINX_HEAP = 0.8; // seconds the heap takes to blow away
const SPHINX_SAND = [0xf4e2b0, 0xe6c88a, 0xd8b070, 0xc49a5a, 0xa87c44];
const METEOR_AFTER = 2.6; // seconds the blast, smoke and scorch last after impact
const METEOR_FROM_X = -170; // where it comes from, relative to the spot
const METEOR_FROM_Y = -320;
// RUBBER GIANT (joyboygiant): the user's flying-fist GIF (120x79 frames) and the steam rising off him.
const GEAR_FIST_FRAMES = 9;
const GEAR_FIST_EVERY = 0.12; // a new fist this often during FIST BARRAGE
const GEAR_FIST_FLY = 0.2; // seconds a fist takes to reach the end of the lane
const GEAR_FIST_SCALE = 0.42; // ~50px long on the map
const GIANT_WISPS = 8; // steam trails rising off him
const GIANT_WISP_PUFFS = 14; // faint puffs chained along each trail
const SPIRIT_LIFE = 4; // the buff's 4s (heroes2.ts madara SPIRIT ARMOR)
const SPIRIT_SCALE = 1; // 64x48 picture: a bit bigger than the hero, its head above his
const SPIRIT_ALPHA = 0.5; // medium see-through
const SPIRIT_SWING = 0.2; // the arm swing lands with the cone (wait 0.2)
const SPIRIT_RANGE = 120; // the cone's reach
const SPIRIT_ARC = 1.3;
const SPIRIT_DARK = 0x2a0f5a;
const SPIRIT_MID = 0x6a2cd8;
const SPIRIT_BRIGHT = 0x9a5cff;
const SPIRIT_LIGHT = 0xc8a8ff;
const SPIRIT_CORE = 0xf6eeff;

/** Effects fired out from the hero: drawn only up to the first wall (user request 2026-10-11). */
const WALL_CUT_FX = new Set<Effect["kind"]>(["jab", "line", "gatling", "bluelaser", "purple", "kick", "tkick"]);

/**
 * Weapons that stay in the hands of a hero drawn from hand-made art (which otherwise hides the weapon sprite):
 * the grip point in the picture (ox, oy), how many art pixels above the feet the hands are, and the size
 * (2/3 = one weapon pixel per art pixel).
 */
/** How much bigger heroes are drawn in the Open World (2026-10-11, user request). */
const WORLD_HERO_SCALE = 0.95; // the new Open World (2026-10-11): a hero stands 1.5 tiles tall
const AUTO_AIM_RANGE = 300; // DEFAULT attack mode: how far (world px) the sword button looks for a foe

const HELD_WITH_ART: Record<string, { ox: number; oy: number; hands: number; scale: number } | undefined> = {
  simo: { ox: 8 / 28, oy: 4.5 / 7, hands: 9, scale: 2 / 3 },
  frieren: { ox: 6 / 25, oy: 3.5 / 7, hands: 8, scale: 2 / 3 },
};

const WEAPON_TEXTURE: Record<string, string | undefined> = { isekai: "sword", simo: "sniperrifle", frieren: "magestaff", okita: "sword", sakamoto: "knife", hanuman: "trident", rick: "raygun", kid: "pistol", doraemon: "aircannon", agamemnon: "bronzesword", gladiator: "gladius", steve: "diamondsword", zenitsu: "sword" };
const BULLET_TEXTURE: Record<string, string> = {
  snipe: "snipe",
  wave: "wave",
  magic: "magic",
  fireball: "calcifer",
  enemy: "eshot",
  holy: "holy",
  stone: "stone",
  loki: "lokishot",
  glitch: "glitchshot",
  banana: "banana",
  boulder: "boulder",
  bullet: "bullet",
  slash: "slash",
  godslash: "wave",
  laser: "laser",
  missile: "missile",
  air: "air",
  dragonfire: "dragonfire",
  knife: "knife",
  fist: "fist",
  star: "starshot",
  sonic: "sonic",
  arrow: "arrow",
  bigarrow: "bigarrow",
  shuriken: "shuriken",
  leaf: "leaf",
  leafstorm: "leafstorm",
  bluebolt: "bluebolt",
  ball: "ball",
  pebble: "pebble",
  iceshard: "iceshard",
  axe: "axe",
  ember: "ember",
  firebolt: "firebolt",
};
/** Summons drawn bigger than their pixel art. */
const SUMMON_SCALE: Record<string, number> = { flamedragon: 1.4, quad: 1.25, echo: 0.85 };
const PLAYER_MARKERS = [0x3b7dd8, 0xd84b3b, 0x3bd87a, 0xc93bd8];
/** Classic 3v3: the camera pulls back so heroes see more of the map. */
const CLASSIC_ZOOM = 1.4;
const WORLD_ZOOM = 2; // the Open World: close in on the 32x32 tiles (about 25 across)
/** Classic 3v3: Red and Blue. */
const TEAM_MARKERS: Record<number, number> = { 1: 0xff3a4a, 2: 0x3a8aff };
/** Dash skills: they go through walls and rocks (everything fired stops at walls): the aim guide says so. */
const PIERCE_KINDS = new Set<string>(["rush", "thunderdash", "seventh", "shadowstep", "leap", "godrush", "flamedash", "lancecharge", "kick"]);

interface EnemyView {
  sprite: Phaser.GameObjects.Image;
  bar: Phaser.GameObjects.Graphics;
  x: number;
  y: number;
  vx: number; // smoothed on-screen velocity, for L's foresight
  vy: number;
  ghost?: Phaser.GameObjects.Image;
  /** Ancient Knight: the move and phase showing, and for how long. */
  knight?: { key: string; t: number; landed: number };
  /** Cthulhu: the move and phase showing, and for how long. */
  cth?: { key: string; t: number; landed: number };
  /** STONE WALL rock: when it burst out of the ground (for the rise). */
  born?: number;
}

/** Where Cthulhu's body sits in each pose picture (x share, feet y share): the tentacles reach out to the right. */
const CTH_ORIGIN: Record<string, [number, number]> = {
  lash_1: [0.43, 0.94],
  lash_2: [0.31, 0.94],
  beam_1: [0.45, 0.94],
  beam_2: [0.41, 0.94],
  wave_1: [0.43, 0.94],
};

/** A position, stamped with the time it was true (on our clock). */
interface Sample {
  t: number;
  x: number;
  y: number;
}

/**
 * Recent positions of one entity, drawn slightly in the past so there is always an update on
 * either side to blend between. Each update carries the clock time it was true on the machine
 * that produced it; we map that onto our clock using the smallest delay seen so far, so updates
 * that arrive late or in bunches still play back evenly spaced.
 */
class Track {
  list: Sample[] = [];
  warp = -1;
  private offset?: number;
  private lastStamp = 0;
  private gap = 33; // ms between updates
  private late = 20; // how far behind the fastest update they typically arrive

  add(now: number, stamp: number, x: number, y: number) {
    if (stamp <= this.lastStamp) return;
    const offset = now - stamp;
    if (this.offset === undefined || offset < this.offset) this.offset = offset;
    else this.offset += (offset - this.offset) * 0.002; // follow slow clock drift
    if (this.lastStamp) this.gap += (Math.min(250, stamp - this.lastStamp) - this.gap) * 0.1;
    this.lastStamp = stamp;
    const t = stamp + this.offset;
    this.late += (now - t - this.late) * 0.05;
    this.list.push({ t, x, y });
    if (this.list.length > 30) this.list.shift();
  }

  /** How far in the past (ms) this entity is drawn. */
  delay(): number {
    return Math.min(300, Math.max(50, this.gap * 1.5 + this.late * 2 + 10));
  }

  at(now: number): { x: number; y: number } | undefined {
    const list = this.list;
    if (list.length === 0) return undefined;
    const t = now - this.delay();
    while (list.length > 2 && list[1].t <= t) list.shift();
    const [a, b] = list;
    if (!b || t <= a.t) return { x: a.x, y: a.y };
    if (t >= b.t) return { x: b.x, y: b.y };
    // A jump (respawn) is drawn as a jump, not a slide across the map.
    if (Math.hypot(b.x - a.x, b.y - a.y) > 120) return { x: b.x, y: b.y };
    const f = (t - a.t) / (b.t - a.t);
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
  }
}

const ENEMY_SCALE: Record<EnemyKind, number> = {
  cinderling: 1,
  brute: 1.3,
  caster: 1,
  warden: 2.4,
  godzilla: 2.4,
  monkey: 1,
  bananamonkey: 1,
  kingkong: 2.2,
  swordsman: 1,
  swordmaster: 1,
  swordgod: 1.3,
  knight: 1.25,
  cthulhu: 0.9,
  godknight: 0.9,
  stonecrawler: 1,
  stonewisp: 1,
  dirtblock: 1.3,
  tntblock: 1.3,
  craftblock: 1.3,
  rockwall: 1.4,
  dummy: 2.2,
};

/** STONE WALL: how long a rock takes to burst up out of the ground. */
const ROCK_RISE_MS = 260;
/** STONE WALL: the rock's look by its HP (whole, cracked, crumbling). */
function rockWallLook(hp: number, maxHp: number): string {
  const f = hp / Math.max(1, maxHp);
  return f > 0.66 ? "rockwall" : f > 0.33 ? "rockwall_1" : "rockwall_2";
}

export function serverUrl(): string {
  const env = import.meta.env.VITE_SERVER_URL as string | undefined;
  if (env) return env;
  const proto = location.protocol === "https:" ? "wss" : "ws";
  // In dev the client runs on Vite (5173) and the server on its own port.
  return location.port === "5173" ? `${proto}://${location.hostname}:${SERVER_PORT}` : `${proto}://${location.host}`;
}

/** Frames in each PORTAL GUN animation (art/props/portalblue_N.png, portalpink_N.png). */
const PORTAL_FRAMES = 9;

export class GameScene extends Phaser.Scene {
  room?: RoomLink | LocalRoom;
  private reconnectText?: Phaser.GameObjects.Text;
  private players = new Map<string, PlayerView>();
  private enemies = new Map<string, EnemyView>();
  private bullets = new Map<string, Phaser.GameObjects.Image>();
  private lavaLayer!: Phaser.Tilemaps.TilemapLayer;
  private lavaDrawnRadius = -1;
  private lavaFrame = 0;
  private sparks!: Phaser.GameObjects.Particles.ParticleEmitter;
  private walkShadows?: Phaser.GameObjects.Graphics; // ground shadows under walking heroes (they hop)
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private predicted = { x: CENTER_X, y: CENTER_Y };
  private warp = -1;
  private dashTimer = 0;
  private dashCooldown = 0;
  private dashDir = { x: 0, y: 0 };
  private driftTime = 0;
  private localAttackTimer = 0;
  private localSkillLock = 0;
  private localSkill2Lock = 0;
  private predictedAttacks: number[] = [];
  private predictedSkills: number[] = [];
  private predictedSkills2: number[] = [];
  /** Round trip to the server in ms (online only), shown on the HUD. */
  pingMs = 0;
  private kbSeq = -1;
  private skillHeld = { 1: false, 2: false };
  private skillCastUntil = { 1: 0, 2: 0 };
  /** MAX SMASH: when the charge started (ms, 0 = not charging), and how long it has been held (s). */
  private chargeStart = 0;
  private charge2 = 0;
  /** Placed skills: how far out (0-1 of the skill's circle) the player is aiming. */
  private reach = 1;
  private charging2 = false;
  private skillCancelled = { 1: false, 2: false }; // last knockback we applied to our own hero
  private kbVel = { x: 0, y: 0 };
  private sendTimer = 0;
  private lastButtons = "";
  private lastSentPos = "";
  /** Recent positions of other players and enemies, for smooth interpolation online. */
  private tracks = new Map<string, Track>();
  private cameraTarget!: Phaser.GameObjects.Zone;
  private aim = 0;
  private lobby?: Lobby;
  /** Ranked: the ban and pick screen. */
  private draft?: DraftScreen;
  private effects: Effect[] = [];
  private fx!: Phaser.GameObjects.Graphics;
  private craters: Crater[] = [];
  private roninFx: RoninFx[] = [];
  private flowFx: FlowFx[] = [];
  private fireBits: FireBit[] = [];
  private spiritFx: SpiritFx[] = [];
  private meteorFx: MeteorFx[] = [];
  private sphinxFx: SphinxFx[] = [];
  private aimGuide!: Phaser.GameObjects.Graphics;
  /** ALIEN TRANSFORM's pick wheel: one icon and name per alien. */
  private formIcons: { img: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text }[] = [];
  private beams!: Phaser.GameObjects.Graphics;
  private zoneFloor!: Phaser.GameObjects.Graphics;
  private zoneSky!: Phaser.GameObjects.Graphics;
  private zoneImages = new Map<string, Phaser.GameObjects.Image>();
  /** ZOLTRAAK casts already played (zone ids), so each plays once. */
  private zoltraks = new Set<string>();
  private zoneTexts = new Map<string, Phaser.GameObjects.Text>(); // countdowns over zones (the Trojan Horse)
  private wasTimeStopped = false;
  private classicGround?: Phaser.GameObjects.Image;
  /** Thin drifting mist over the 3v3 and Battle Royale maps, and the area it wraps round in. */
  private fog: { img: Phaser.GameObjects.TileSprite; vx: number; base: number; phase: number; drift: number }[] = [];
  private fogArea?: { x: number; y: number; w: number; h: number };
  /** The Open World or the dungeon: its map, portals, chat and player profiles. */
  private world?: WorldView;
  /** The last phase seen, to note a match's result once (for the player's record). */
  private lastPhase = "";
  private dungeonCleared = false;
  /** The tutorial's step-by-step panel. */
  private tutorial?: TutorialView;

  constructor() {
    super("Game");
  }

  async create() {
    const stage = stageOf(this.registry.get("stage"));
    const open = stage === "world" || stage === "dungeon" || stage === "abyss" || stage === "heaven" || stage === "glitch";
    const song: SongId = stage === "classic" || stage === "royale" || stage === "world" || stage === "dungeon" || stage === "tutorial" ? stage : stage === "abyss" || stage === "heaven" || stage === "glitch" ? "dungeon" : "ring";
    playMusic(song);
    if (stage === "classic") this.classicGround = this.add.image(0, 0, this.classicTexture(0)).setOrigin(0).setDepth(-10);
    else if (stage === "royale") {
      // The island is drawn once, then cut into tiles: one huge texture made every frame slow to draw.
      const CH = 22 * BLOCK;
      const whole = this.textures.exists("ground_royale_0_0") ? undefined : drawRoyaleGround(ROYALE_MAP);
      for (let cy = 0; cy * CH < ROYALE_MAP.rows * BLOCK; cy++)
        for (let cx = 0; cx * CH < ROYALE_MAP.cols * BLOCK; cx++) {
          const key = `ground_royale_${cx}_${cy}`;
          if (whole && !this.textures.exists(key)) {
            const c = document.createElement("canvas");
            c.width = c.height = CH;
            c.getContext("2d")!.drawImage(whole, -cx * CH, -cy * CH);
            this.textures.addCanvas(key, c);
          }
          this.add.image(cx * CH, cy * CH, key).setOrigin(0).setDepth(-10);
        }
      this.stormRing = this.add.graphics().setDepth(945);
      // The water moves: two layers of light glints fade into each other and sway a little.
      this.waterGlints = [0, 1].map((n) => {
        const layer = this.add.container(0, 0).setDepth(-9.5);
        const glints = this.textures.exists(`glints_${n}_0_0`) ? undefined : drawRoyaleWaterGlints(ROYALE_MAP, 41 + n * 12);
        for (let cy = 0; cy * CH < ROYALE_MAP.rows * BLOCK; cy++)
          for (let cx = 0; cx * CH < ROYALE_MAP.cols * BLOCK; cx++) {
            const key = `glints_${n}_${cx}_${cy}`;
            if (glints && !this.textures.exists(key)) {
              const c = document.createElement("canvas");
              c.width = c.height = CH;
              c.getContext("2d")!.drawImage(glints, -cx * CH, -cy * CH);
              this.textures.addCanvas(key, c);
            }
            layer.add(this.add.image(cx * CH, cy * CH, key).setOrigin(0));
          }
        return layer;
      });
      // Heal pads: the user's ancient healing shrine on each one.
      if (this.textures.exists("healshrine")) for (const h of ROYALE_MAP.heals) this.add.image(h.x, h.y, "healshrine").setScale(1.5).setDepth(-2.5);
    }
    this.fog = [];
    this.fogArea = undefined;
    if (stage === "classic") this.makeFog(CLASSIC_X, MAP_Y, CLASSIC_W, MAP_H);
    else if (stage === "royale") this.makeFog(0, 0, ROYALE_MAP.cols * BLOCK, ROYALE_MAP.rows * BLOCK); else if (!open) this.add.image(0, 0, `ground_${stage}`).setOrigin(0).setDepth(-10);
    if (stage === "dojo" || stage === "tutorial") {
      // Straw training dummies stand where the other stages have pillars.
      for (const rock of ROCKS) this.add.image(rock.x, rock.y + rock.r * 0.4, "dummy").setOrigin(0.5, 1).setScale(rock.r / 8).setDepth(rock.y);
    }

    const map = this.make.tilemap({ tileWidth: TILE, tileHeight: TILE, width: MAP_COLS, height: MAP_ROWS });
    const tiles = map.addTilesetImage("lava", "lava", TILE, TILE, 0, 0)!;
    this.lavaLayer = map.createBlankLayer("lava", tiles)!.setDepth(-5);
    this.time.addEvent({ delay: 400, loop: true, callback: () => this.animateLava() });

    this.sparks = this.add.particles(0, 0, "spark", {
      speed: { min: 40, max: 140 },
      lifespan: 400,
      scale: { start: 1.5, end: 0 },
      emitting: false,
    });
    this.sparks.setDepth(50);
    this.fx = this.add.graphics().setDepth(950);
    this.aimGuide = this.add.graphics().setDepth(-1);
    this.walkShadows = this.add.graphics().setDepth(-0.5);
    this.formIcons = [];
    this.beams = this.add.graphics().setDepth(940);
    this.zoneFloor = this.add.graphics().setDepth(-3);
    this.zoneSky = this.add.graphics().setDepth(960);

    this.keys = this.input.keyboard!.addKeys("W,A,S,D,UP,DOWN,LEFT,RIGHT,SPACE,Q,E,ONE,TWO,ESC") as Record<
      string,
      Phaser.Input.Keyboard.Key
    >;
    this.input.mouse?.disableContextMenu();

    this.cameraTarget = this.add.zone(CENTER_X, CENTER_Y, 1, 1);
    const cam = this.cameras.main;
    calmShake(cam);
    if (stage === "classic") cam.setBounds(0, MAP_Y - 64, WORLD_W, MAP_H + 128); // room above and below for names and the HUD
    else if (stage === "royale") {
      cam.setBounds(-60, -60, ROYALE_MAP.cols * BLOCK + 120, ROYALE_MAP.rows * BLOCK + 120);
      cam.setBackgroundColor("#1a5a9a");
    } else if (open) {
      const m = stage === "world" ? OPEN_WORLD : stage === "abyss" ? ABYSS : stage === "heaven" ? HEAVEN : stage === "glitch" ? GLITCH : DUNGEON;
      cam.setBounds(0, 0, m.cols * BLOCK, m.rows * BLOCK);
      this.cameras.main.setBackgroundColor(stage === "world" ? "#2a6232" : stage === "abyss" ? "#04070d" : stage === "heaven" ? "#cfe3f4" : stage === "glitch" ? "#050203" : "#09070c");
    } else cam.setBounds(0, 0, WORLD_W, WORLD_H);
    cam.setZoom(stage === "classic" || stage === "royale" ? CLASSIC_ZOOM : stage === "world" ? WORLD_ZOOM : stage === "abyss" || stage === "heaven" || stage === "glitch" ? 1.05 : 2); // Cthulhu is huge: see more of his hall
    // Lock the camera to our hero; smoothing on top of rounded pixels makes sprites shimmer.
    cam.startFollow(this.cameraTarget, true, 1, 1);
    cam.setRoundPixels(true);

    if (this.registry.get("solo")) {
      this.room = new LocalRoom(this.registry.get("playerName"), this.registry.get("hero"), stage, this.registry.get("botHero"), statsJson());
      this.registry.set("room", this.room);
      if (stage === "pve" || stage === "classic" || stage === "royale") this.openLobby(stage);
      if (open) this.openWorld(stage, false);
      if (stage === "tutorial") {
        const tut = new TutorialView(this, this.room, isTouchDevice(), (skipped) => this.game.events.emit("tutorial-done", skipped));
        this.tutorial = tut;
        this.events.once(Phaser.Scenes.Events.DESTROY, () => tut.destroy());
        this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => tut.destroy());
      }
      this.scene.launch("Hud");
      return;
    }
    try {
      const client = new Client(serverUrl());
      const options = { name: this.registry.get("playerName"), hero: this.registry.get("hero"), stage, code: this.registry.get("roomCode") ?? "", stats: statsJson(), token: this.registry.get("token") ?? "", title: wornTitle(), mastery: heroMastery(this.registry.get("hero")).level };
      // Following a party leader: their exact room. Otherwise any open room of this mode and number.
      const followId = String(this.registry.get("roomId") ?? "");
      const inner = followId ? await client.joinById(followId, options) : await client.joinOrCreate(ROOM_NAME, options);
      this.room = new RoomLink(client, inner);
      this.game.events.emit("joined-room", { stage, roomId: inner.roomId });
      this.registry.set("room", this.room);
    } catch (err) {
      console.error(err);
      this.game.events.emit("connection-error", err);
      return;
    }
    // Measure the round trip to the server every couple of seconds (shown on the HUD).
    const room = this.room;
    room.onMessage("pong", (sent: number) => {
      const rtt = performance.now() - sent;
      this.pingMs = this.pingMs ? this.pingMs + (rtt - this.pingMs) * 0.3 : rtt;
    });
    const ping = () => room.send("ping", performance.now());
    ping();
    this.time.addEvent({ delay: 2000, loop: true, callback: ping });
    this.room.onLeave(() => this.game.events.emit("connection-error", new Error("Disconnected from server")));
    this.room.onStateChange((state: any) => this.recordSnapshot(state));
    if (selectStage(stage)) this.openLobby(stage);
    if (open) this.openWorld(stage, true);
    this.scene.launch("Hud");
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => closeScoreboard());
  }

  /** The Open World or the dungeon: map, portals, chat, profiles; a portal or a duel moves us to another room. */
  private openWorld(stage: "world" | "dungeon" | "abyss" | "heaven" | "glitch", online: boolean) {
    this.world = new WorldView(
      this,
      stage,
      this.room,
      (id) => this.players.get(id)?.body,
      (next, code) => this.game.events.emit("switch-room", { stage: next, code }),
      online,
    );
  }

  /** Note how a match went for the player's record (shown to others in the Open World). */
  private trackResult(state: any) {
    const phase = state.phase as string;
    const me = state.players.get(this.room!.sessionId);
    const hero = me ? heroOf(me.hero).name : "";
    if (phase === "victory" && this.lastPhase !== "victory" && me) {
      const stage = state.stage as string;
      const mode = stage === "pvp" ? "PvP" : stage === "duel" ? "Bot Duel" : stage === "pve" ? "Training" : stage === "classic" ? "3v3" : stage === "royale" ? "Royale" : "";
      let won: boolean | null = null;
      if (stage === "classic") won = state.winner === "NO" ? null : state.winner === (me.team === 1 ? "RED" : "BLUE");
      else if (stage === "pve") won = state.winner === "TEAM";
      else won = state.winner === me.name;
      if (mode) recordResult({ mode, won, hero, at: Date.now() });
      if (mode) this.endOfMatch(state, me);
      playJingle(won !== false);
    }
    if (phase === "intermission" && this.lastPhase !== "intermission") closeScoreboard(); // the next match is starting
    if (state.stage === "dungeon" && !this.dungeonCleared && String(state.notice ?? "").startsWith("BOSS DEFEATED")) {
      this.dungeonCleared = true;
      recordResult({ mode: "Dungeon", won: true, hero, at: Date.now() });
      // The first win opens Cthulhu's Sunken Temple, and Chapter II tells of the stone tablet.
      if (beatKnight()) this.time.delayedCall(2500, () => void showIntro(CHAPTER_TWO));
    }
    if (state.stage === "abyss" && !this.dungeonCleared && String(state.notice ?? "").startsWith("BOSS DEFEATED")) {
      this.dungeonCleared = true;
      recordResult({ mode: "Sunken Temple", won: true, hero, at: Date.now() });
      // The first win: Chapter III, the clue that leads to the God Knight in Heaven.
      if (beatCthulhu()) window.setTimeout(() => void showIntro(CHAPTER_THREE), 3000); // even if they step home first
    }
    if (state.stage === "heaven" && !this.dungeonCleared && String(state.notice ?? "").startsWith("BOSS DEFEATED")) {
      this.dungeonCleared = true;
      recordResult({ mode: "Celestial Sanctum", won: true, hero, at: Date.now() });
    }
    this.lastPhase = phase;
  }

  /** Who won this match, for any player (by team, by being the bot's team, or by name). */
  private wonMatch(state: any, p: any, id: string): boolean {
    if (state.winner === "NO") return false;
    if (state.stage === "classic") return state.winner === (p.team === 1 ? "RED" : "BLUE");
    if (state.stage === "pve") return (state.winner === "TEAM") === (id !== "bot");
    return state.winner === p.name;
  }

  /** The match is over: everyone's scores and the MVPs on screen, and mastery and titles for us. */
  private endOfMatch(state: any, me: any) {
    const myId = this.room!.sessionId;
    const ids: string[] = [];
    const ps: any[] = [];
    state.players.forEach((p: any, id: string) => {
      if (p.owner || p.late) return;
      ids.push(id);
      ps.push(p);
    });
    const won = ps.map((p, i) => this.wonMatch(state, p, ids[i]));
    const ratings = matchRatings(ps.map((p, i) => ({ won: won[i], kos: p.kos ?? 0, assists: p.assists ?? 0, falls: p.falls ?? 0, dealt: p.dealt ?? 0, taken: p.taken ?? 0 })));
    const side = (p: any, id: string, i: number): [number, string] => {
      if (state.stage === "classic") return [p.team, p.team === 1 ? "RED TEAM" : "BLUE TEAM"];
      if (state.stage === "royale") return state.winner === p.name ? [1, "LAST ONE STANDING"] : [2, "ELIMINATED"];
      if (state.stage === "pve") return id === "bot" ? [2, "BOT"] : [1, "YOUR TEAM"];
      return [i + 1, p.name];
    };
    const rows: ScoreRow[] = ps.map((p, i) => {
      const [s, sideName] = side(p, ids[i], i);
      return { id: ids[i], name: p.name, hero: p.hero, won: won[i], side: s, sideName, kos: p.kos ?? 0, assists: p.assists ?? 0, falls: p.falls ?? 0, dealt: p.dealt ?? 0, taken: p.taken ?? 0, rating: ratings[i], mvp: false };
    });
    // One MVP among the winners and one among the rest.
    for (const w of [true, false]) {
      const best = rows.filter((r) => r.won === w).sort((a, b) => b.rating - a.rating)[0];
      if (best) best.mvp = true;
    }
    const mine = rows.find((r) => r.id === myId);
    if (!mine) return;
    showScoreboard(rows, myId, state.winner === "NO" ? "DRAW" : mine.won ? "VICTORY" : "DEFEAT");
    recordMatch({ hero: me.hero, won: mine.won, rating: mine.rating, mvp: mine.mvp, kos: mine.kos, assists: mine.assists, falls: mine.falls, dealt: mine.dealt, taken: mine.taken, stand: !!me.stand });
  }

  /** PvP and PvE Squad player select screen (everyone picks, then READY). */
  private openLobby(stage: string) {
    const room = this.room!;
    const lobby = new Lobby(
      {
        pick: (hero) => room.send("pick", hero),
        setReady: (ready) => room.send("ready", ready),
        botHero: (hero) => room.send("bothero", hero),
        botLevel: (level) => room.send("botlevel", level),
        team: (team) => room.send("team", team),
        map: (map) => room.send("map", map),
      },
      stage === "pve" ? "pve" : stage === "classic" ? "classic" : stage === "royale" ? "royale" : "pvp",
    );
    this.lobby = lobby;
    this.events.once(Phaser.Scenes.Events.DESTROY, () => lobby.destroy());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => lobby.destroy());
    if (this.registry.get("roomCode") === RANKED_CODE) {
      // Ranked: everyone READY, then 3 bans each and turns at picking.
      const mode = stage === "classic" ? "r3" : "r1";
      const draft = new DraftScreen(
        { ban: (hero) => room.send("ban", hero), pick: (hero) => room.send("pick", hero), setReady: (ready) => room.send("ready", ready) },
        stage === "classic" ? 3 : 1,
        () => (accountData().rank as Record<string, number> | undefined)?.[mode] ?? 0,
      );
      this.draft = draft;
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => draft.destroy());
      room.onMessage("rank", (r: { mode: string; before: number; after: number; mvp: boolean }) => {
        const rank = { ...((accountData().rank as Record<string, number>) ?? {}), [r.mode]: r.after };
        accountData().rank = rank;
        const was = rankTier(r.before);
        const now = rankTier(r.after);
        const diff = r.after - r.before;
        const line = `${diff >= 0 ? "+" : ""}${diff} RP · ${now.name.toUpperCase()} ${r.after} RP${now.name !== was.name ? (r.after > r.before ? "  RANK UP!" : "  RANK DOWN") : ""}`;
        showRankLine(line, now.color);
      });
    }
  }

  /** Classic 3v3: a row of pixel hearts over the head, one per life left (spent ones grey), red or blue for the team. */
  private drawLives(g: Phaser.GameObjects.Graphics, x: number, y: number, lives: number, team: number) {
    const heart = ["0110110", "1111111", "1111111", "0111110", "0011100", "0001000"];
    for (let i = 0; i < CLASSIC_LIVES; i++) {
      const hx = Math.round(x + (i - (CLASSIC_LIVES - 1) / 2) * 9 - 3.5);
      const hy = Math.round(y - 7);
      g.fillStyle(0x000000, 0.6).fillRect(hx - 1, hy - 1, 9, 8);
      g.fillStyle(i < lives ? (team === 2 ? 0x3a9aff : 0xff3a5a) : 0x5a5060, 1);
      heart.forEach((row, ry) => [...row].forEach((c, rx) => c === "1" && g.fillRect(hx + rx, hy + ry, 1, 1)));
    }
  }

  /**
   * Mist: soft puffs (Kenney smoke, CC0) baked once into a seamless tile, shown as two tiled layers that drift
   * past each other over the map. Two quads, no mask: many big masked puffs halved the frame rate on phones.
   */
  private makeFog(x: number, y: number, w: number, h: number) {
    const puffs = FOG_PUFFS.map((p) => {
      const c = document.createElement("canvas");
      c.width = p.w;
      c.height = p.h;
      const ctx = c.getContext("2d")!;
      const img = ctx.createImageData(p.w, p.h);
      const raw = atob(p.d);
      for (let j = 0; j < raw.length; j++) {
        img.data[j * 4] = img.data[j * 4 + 1] = img.data[j * 4 + 2] = 255;
        img.data[j * 4 + 3] = raw.charCodeAt(j);
      }
      ctx.putImageData(img, 0, 0);
      return c;
    });
    this.fogArea = { x, y, w, h };
    for (let layer = 0; layer < 1; layer++) {
      const key = `fogtile_${layer}`;
      if (!this.textures.exists(key)) {
        const TW = 512;
        const TH = 384;
        const c = document.createElement("canvas");
        c.width = TW;
        c.height = TH;
        const ctx = c.getContext("2d")!;
        for (let i = 0; i < 4; i++) {
          const pw = 96 * (2.6 + Math.random() * 2.2);
          const ph = 96 * (1.6 + Math.random() * 1.2);
          const px = Math.random() * TW;
          const py = ((i + Math.random()) / 4) * TH;
          ctx.globalAlpha = 0.14 + Math.random() * 0.1;
          // drawn again across each edge so the tile repeats without a seam
          for (const ox of [-TW, 0, TW]) for (const oy of [-TH, 0, TH]) ctx.drawImage(puffs[(i + layer) % puffs.length], px + ox - pw / 2, py + oy - ph / 2, pw, ph);
        }
        this.textures.addCanvas(key, c);
      }
      const img = this.add.tileSprite(x, y, 16, 16, key).setOrigin(0).setDepth(990);
      this.fog.push({ img, vx: layer ? -6 : 9, base: 1, phase: layer * 2, drift: Math.random() * 512 });
    }
  }

  /** Seconds the frame rate has been low; after a few the mist goes and effects are cut back. */
  private slowFor = 0;
  private watchFrameRate(dt: number) {
    if (fxQuality.low) return;
    const fps = this.game.loop.actualFps;
    this.slowFor = fps < 40 ? this.slowFor + dt : Math.max(0, this.slowFor - dt);
    if (this.slowFor > 3) fxQuality.low = true;
  }

  private driftFog(dt: number) {
    const a = this.fogArea;
    if (!a) return;
    const t = this.time.now / 1000;
    // Only the part of the map on screen is drawn (one quad the size of the view at most).
    const v = this.cameras.main.worldView;
    const x0 = Math.max(a.x, Math.floor(v.x));
    const y0 = Math.max(a.y, Math.floor(v.y));
    const x1 = Math.min(a.x + a.w, Math.ceil(v.right));
    const y1 = Math.min(a.y + a.h, Math.ceil(v.bottom));
    for (const f of this.fog) {
      f.drift += f.vx * dt;
      f.img.setVisible(!fxQuality.low && x1 > x0 && y1 > y0);
      if (!f.img.visible) continue;
      f.img.setPosition(x0, y0).setSize(x1 - x0, y1 - y0);
      f.img.setTilePosition(x0 - f.drift, y0);
      f.img.setAlpha(f.base * (0.75 + 0.25 * Math.sin(t * 0.4 + f.phase)));
    }
  }

  /** Classic 3v3: the floor texture for a map (drawn once, then kept). */
  private classicTexture(map: number): string {
    const key = `ground_classic_${map}`;
    if (!this.textures.exists(key)) this.textures.addCanvas(key, drawClassicGround(classicMap(map)));
    return key;
  }

  update(_time: number, deltaMs: number) {
    const room = this.room;
    if (!room?.state?.players) return;
    const dt = Math.min(deltaMs, 100) / 1000;
    const state = room.state;
    if (room instanceof LocalRoom) room.step(dt);
    if (room instanceof RoomLink) {
      // The connection dropped: say so while it comes back by itself.
      this.reconnectText ??= this.add
        .text(this.scale.width / 2, 60, "RECONNECTING...", { fontFamily: "monospace", fontSize: "18px", color: "#ffe14a", backgroundColor: "#000000aa", padding: { x: 10, y: 6 } })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(5000);
      this.reconnectText.setVisible(room.reconnecting);
    }
    this.walkShadows?.clear();
    this.watchFrameRate(dt);
    this.driftFog(dt);
    if (this.classicGround) {
      // The map picked on the select screen.
      const key = this.classicTexture(state.map ?? 0);
      if (this.classicGround.texture.key !== key) this.classicGround.setTexture(key);
    }

    this.lobby?.update(state, room.sessionId);
    this.draft?.update(state, room.sessionId);
    this.tickPopups(dt);
    const me = state.players.get(room.sessionId);
    const selecting = state.phase === "select" || state.phase === "draft" || !!me?.late;
    // (An ALIEN TRANSFORM is still the same hero: the HUD stays, so held sticks and buttons carry on.)
    const baseHero = me ? heroOf(me.hero).formOf ?? me.hero : undefined;
    if (me && baseHero !== this.registry.get("hero") && !selecting) {
      // We picked a different hero on the select screen: rebuild the HUD and buttons for it.
      this.registry.set("hero", baseHero);
      this.scene.get("Hud").scene.restart();
    }
    // Nobody moves or attacks while picking heroes.
    let input = selecting || this.world?.typing ? { ...EMPTY_INPUT, aim: this.aim } : this.readInput();
    if (state.stage === "world") input = { ...input, shoot: false, skill: false, skill2: false }; // the Open World is peaceful
    if (me && heroOf(me.hero).noAttack) input = { ...input, shoot: false }; // DRAGON FORM: no basic attack
    this.predictLocal(input, dt);
    this.predictEffects(input, dt);
    this.sendInput(input, dt);

    this.syncPlayers(state, dt);
    this.syncEnemies(state, dt);
    this.syncBullets(state, dt);
    this.drawEffects(dt);
    this.drawAimGuide(state);
    this.drawLava(state.stage === "royale" ? 5000 : state.lavaRadius); // Battle Royale's ring is the storm, not lava
    this.drawZones(state, dt);
    this.world?.update(state);
    this.tutorial?.update(state);
    this.trackResult(state);
  }

  // --------------------------------------------------------------- input

  private readInput(): PlayerInput {
    const me = this.room?.state.players.get(this.room.sessionId);
    const alive = !!me && !me.dead;
    const touch = (this.scene.get("Hud") as HudScene | undefined)?.touch;
    this.updateCharge(me, alive);

    if (touch) {
      if (!touch.advanced && touch.shooting) this.autoAim(touch);
      this.aim = touch.aimAngle;
      this.reach = touch.aimReach;
      const dir = touch.directions;
      return {
        left: alive && dir.left,
        right: alive && dir.right,
        up: alive && dir.up,
        down: alive && dir.down,
        aim: Math.round(this.aim * 1000) / 1000,
        shoot: alive && touch.shooting,
        dash: alive && touch.dashing,
        skill: alive && touch.skilling,
        skill2: alive && touch.skilling2,
        charge2: Math.round(this.charge2 * 10) / 10,
        reach: Math.round(this.reach * 100) / 100,
      };
    }

    const k = this.keys;
    const pointer = this.input.activePointer;
    pointer.updateWorldPoint(this.cameras.main);
    this.aim = Math.atan2(pointer.worldY - this.predicted.y, pointer.worldX - this.predicted.x);
    {
      // Placed skills land where the cursor is (as far as their circle reaches).
      const hero = me ? heroOf(me.hero) : undefined;
      const slot = this.aimingSkill();
      const range = placeRangeOf(slot === 2 ? hero?.skill2 : slot === 1 ? hero?.skill : undefined) || placeRangeOf(hero?.skill) || placeRangeOf(hero?.skill2);
      if (range) this.reach = Math.min(1, Math.hypot(pointer.worldX - this.predicted.x, pointer.worldY - this.predicted.y) / range);
    }
    return {
      left: alive && (k.A.isDown || k.LEFT.isDown),
      right: alive && (k.D.isDown || k.RIGHT.isDown),
      up: alive && (k.W.isDown || k.UP.isDown),
      down: alive && (k.S.isDown || k.DOWN.isDown),
      aim: Math.round(this.aim * 1000) / 1000,
      shoot: alive && pointer.leftButtonDown(),
      dash: alive && k.SPACE.isDown,
      skill: alive && this.castOnRelease(1, k.Q.isDown || k.ONE.isDown || pointer.rightButtonDown() || (!this.hasSkill2(me) && k.E.isDown)),
      skill2: alive && this.hasSkill2(me) && this.castOnRelease(2, k.E.isDown || k.TWO.isDown),
      charge2: Math.round(this.charge2 * 10) / 10,
      reach: Math.round(this.reach * 100) / 100,
    };
  }

  /** Charged skills (MAX SMASH, CLEAVE...): while the button is held (and ready) the charge builds up and the hero slows down. */
  private updateCharge(me: any, alive: boolean) {
    if (!me) return; // online, our player arrives a moment after the room opens
    const now = performance.now();
    const slot = this.aimingSkill();
    const hero = heroOf(me.hero);
    const skill = slot === 1 ? hero.skill : slot === 2 ? hero.skill2 : undefined;
    const ready = slot === 1 ? me.skillCooldown <= 0 : me.skill2Cooldown <= 0;
    this.charging2 = alive && isChargeSkill(skill) && ready;
    if (!this.charging2) {
      this.chargeStart = 0; // the last charge stays in charge2 while the cast goes out
      return;
    }
    this.chargeFull = chargeTimeOf(skill!);
    this.chargeSlow = skill!.chargeSlow ?? CHARGE_SLOW;
    if (!this.chargeStart) this.chargeStart = now;
    this.charge2 = Math.min(this.chargeFull, (now - this.chargeStart) / 1000);
  }
  /** Seconds to a full charge for the skill being charged. */
  private chargeFull = CHARGE_FULL;
  /** How fast we walk while charging it. */
  private chargeSlow = CHARGE_SLOW;

  /** Walls we cannot walk through: a DOMAIN EXPANSION's edge, or a BIRDCAGE we were caught in. */
  private keepInside(state: any, me: any, before: { x: number; y: number }) {
    const myId = this.room!.sessionId;
    const clamp = (z: any, r: number) => {
      const dx = this.predicted.x - z.x;
      const dy = this.predicted.y - z.y;
      const d = Math.hypot(dx, dy);
      if (d > r) this.predicted = { x: z.x + (dx / d) * r, y: z.y + (dy / d) * r };
    };
    state.zones?.forEach((z: any) => {
      if (me.domain > 0 && z.kind.startsWith("domainx:") && z.kind.split(":").includes(myId)) clamp(z, z.radius - PLAYER_RADIUS);
      const parts = z.kind.split(":");
      if (parts[3] === "cage" && parts[4] !== myId && Math.hypot(before.x - z.x, before.y - z.y) <= z.radius - PLAYER_RADIUS + 1) clamp(z, z.radius - PLAYER_RADIUS);
    });
  }

  /**
   * Skills are aimed while their key is held (the mouse points the way) and go off when it is let go.
   * Heroes with two skills use E / 2 for the second one; otherwise E is another skill key.
   * Pressing Esc while holding calls the skill off.
   */
  private castOnRelease(slot: 1 | 2, held: boolean): boolean {
    const now = performance.now();
    if (held && this.keys.ESC.isDown) this.skillCancelled[slot] = true;
    if (this.skillHeld[slot] && !held) {
      if (!this.skillCancelled[slot]) this.skillCastUntil[slot] = now + 160;
      this.skillCancelled[slot] = false;
    }
    this.skillHeld[slot] = held;
    return now < this.skillCastUntil[slot];
  }

  /** Which skill is being held and aimed (1 or 2), or 0. */
  private aimingSkill(): 0 | 1 | 2 {
    const touch = (this.scene.get("Hud") as HudScene | undefined)?.touch;
    if (touch) return touch.aimingSkill;
    return this.skillHeld[1] && !this.skillCancelled[1] ? 1 : this.skillHeld[2] && !this.skillCancelled[2] ? 2 : 0;
  }

  private hasSkill2(me: any): boolean {
    return !!me && !!heroOf(me.hero).skill2;
  }

  private sendInput(input: PlayerInput, dt: number) {
    this.sendTimer -= dt;
    const me = this.room!.state.players.get(this.room!.sessionId);
    const buttons = JSON.stringify({ ...input, aim: 0 });
    const pos = `${Math.round(this.predicted.x * 10)},${Math.round(this.predicted.y * 10)},${input.aim}`;
    // Button presses go out at once; movement and aim about 30 times a second; a heartbeat otherwise.
    const due = buttons !== this.lastButtons || (this.sendTimer <= 0 && pos !== this.lastSentPos) || this.sendTimer <= -0.1;
    if (!due) return;
    const msg: PlayerInput = { ...input };
    if (me && !me.dead) {
      msg.x = Math.round(this.predicted.x * 10) / 10;
      msg.y = Math.round(this.predicted.y * 10) / 10;
      msg.warp = me.warp;
      msg.t = Math.round(performance.now());
    }
    // How far behind the server we see other heroes, so the server judges our hits where we aimed them.
    if (!(this.room instanceof LocalRoom)) {
      let drawn = 0;
      for (const [key, track] of this.tracks) if (key.startsWith("p") && key !== `p${this.room!.sessionId}`) drawn = Math.max(drawn, track.delay());
      msg.lag = Math.round(this.pingMs + drawn);
    }
    this.room!.send("input", msg);
    this.lastButtons = buttons;
    this.lastSentPos = pos;
    this.sendTimer = 1 / 30;
  }

  /**
   * Our own hero moves on this device, right away and at full frame rate (dash included).
   * The server follows the position we send and only overrides it on spawns or if we drift far off.
   */
  private predictLocal(input: PlayerInput, dt: number) {
    const me = this.room!.state.players.get(this.room!.sessionId);
    if (!me) return;
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    const state = this.room!.state;
    // Someone stopped time, or a rival's jab stunned us: we cannot move until it passes.
    const s2 = heroOf(me.hero).skill2?.kind;
    const carried = me.active2 > 0 && (s2 === "error" || s2 === "dive"); // ERROR and DRAGOON DIVE move us themselves
    const frozen = (state.timeStop > 0 && state.timeStopBy !== this.room!.sessionId && !movesInStoppedTime(me.hero)) || me.stun > 0 || carried;
    if (me.dead || me.warp !== this.warp) {
      this.warp = me.warp;
      this.predicted = { x: me.x, y: me.y };
      this.dashTimer = 0;
    } else if (me.latch > 0 || me.taunt > 0 || me.vanish > 0) {
      // BLOOD LATCH (or carried, taunted, possessed, swallowed): the server moves us; we ride along.
      const k = Math.min(1, dt * 20);
      this.predicted = { x: this.predicted.x + (me.x - this.predicted.x) * k, y: this.predicted.y + (me.y - this.predicted.y) * k };
      this.dashTimer = 0;
    } else if (frozen) {
      // Someone stopped time: we cannot move until it flows again.
      this.dashTimer = 0;
      if (me.stun > 0 && !(state.timeStop > 0)) {
        // Stunned, but a ram (the motorcycle) still sends us flying.
        if (me.kbSeq !== this.kbSeq) {
          if (this.kbSeq >= 0) this.kbVel = { x: me.kbx, y: me.kby };
          this.kbSeq = me.kbSeq;
        }
        if (Math.abs(this.kbVel.x) + Math.abs(this.kbVel.y) > 1) {
          this.predicted = moveCircle(this.predicted.x, this.predicted.y, this.kbVel.x * dt, this.kbVel.y * dt, PLAYER_RADIUS, areaOf(state.stage, state.map));
          const fade = Math.exp(-KNOCKBACK_DECAY * dt);
          this.kbVel.x *= fade;
          this.kbVel.y *= fade;
        }
      }
    } else {
      const dir = inputDirection(input);
      if (input.dash && this.dashTimer <= 0 && this.dashCooldown <= 0 && me.dashCooldown <= 0 && !(me.root > 0)) {
        this.dashDir = dir.x || dir.y ? dir : { x: Math.cos(input.aim), y: Math.sin(input.aim) };
        this.dashTimer = DASH_TIME;
        this.dashCooldown = DASH_COOLDOWN;
        this.playDashBurst(this.predicted.x, this.predicted.y, Math.atan2(this.dashDir.y, this.dashDir.x));
      }
      const slow = this.charging2 ? this.chargeSlow : 1; // charging MAX SMASH (and the other charged skills)
      let vx = dir.x * heroSpeed(me) * slow;
      let vy = dir.y * heroSpeed(me) * slow;
      if (this.dashTimer > 0) {
        this.dashTimer -= dt;
        vx = this.dashDir.x * DASH_SPEED;
        vy = this.dashDir.y * DASH_SPEED;
      }
      // A melee hit from a rival knocks us back.
      if (me.kbSeq !== this.kbSeq) {
        if (this.kbSeq >= 0) this.kbVel = { x: me.kbx, y: me.kby };
        this.kbSeq = me.kbSeq;
      }
      if (Math.abs(this.kbVel.x) + Math.abs(this.kbVel.y) > 1) {
        vx += this.kbVel.x;
        vy += this.kbVel.y;
        const fade = Math.exp(-KNOCKBACK_DECAY * dt);
        this.kbVel.x *= fade;
        this.kbVel.y *= fade;
      }
      const before = this.predicted;
      this.predicted = moveCircle(this.predicted.x, this.predicted.y, vx * dt, vy * dt, PLAYER_RADIUS, areaOf(state.stage, state.map));
      this.keepInside(state, me, before);

      // Safety net: if the server keeps us somewhere else, ease back to it.
      const err = Math.hypot(me.x - this.predicted.x, me.y - this.predicted.y);
      const allowed = heroSpeed(me) * 0.5 + 40;
      this.driftTime = err > allowed ? this.driftTime + dt : 0;
      if (this.driftTime > 0.4) {
        const k = 1 - Math.exp(-8 * dt);
        this.predicted.x += (me.x - this.predicted.x) * k;
        this.predicted.y += (me.y - this.predicted.y) * k;
      }
    }
    this.drawStorm(state);
    // Out of lives: the camera follows a teammate who is still fighting (SPECTATE).
    const watched = this.spectate(state, me);
    const wv = watched ? this.players.get(watched) : undefined;
    if (wv) this.cameraTarget.setPosition(wv.body.x, wv.body.y);
    else this.cameraTarget.setPosition(this.predicted.x, this.predicted.y);
  }

  private specIndex = 0;
  /** Battle Royale: the storm outside the ring. */
  private stormRing?: Phaser.GameObjects.Graphics;
  private stormEdge?: Phaser.GameObjects.Graphics;
  private stormDrawn = -1;
  private healPads?: Phaser.GameObjects.Graphics;
  private waterGlints?: Phaser.GameObjects.Container[];

  /** Battle Royale: everything outside the safe circle is storm (dark purple), with a glowing edge. */
  private drawStorm(state: any) {
    const g = this.stormRing;
    if (!g) return;
    const { x, y } = ROYALE_MAP.center;
    if (this.waterGlints) {
      const t = this.time.now / 1000;
      const mix = 0.5 + 0.5 * Math.sin(t * 1.6);
      this.waterGlints[0].setAlpha(mix).setPosition(Math.sin(t * 0.9) * 3, Math.cos(t * 0.7) * 1.5);
      this.waterGlints[1].setAlpha(1 - mix).setPosition(-Math.sin(t * 0.8) * 3, -Math.cos(t * 0.6) * 1.5);
    }
    // Heal pads: a soft green pulse on each one.
    const pads = (this.healPads ??= this.add.graphics().setDepth(-2));
    pads.clear();
    const beat = 0.5 + 0.5 * Math.sin(this.time.now / 260);
    for (const h of ROYALE_MAP.heals) {
      pads.fillStyle(0x4cff7a, 0.12 + 0.12 * beat).fillCircle(h.x, h.y, ROYALE_HEAL_RADIUS);
      pads.lineStyle(2, 0x8affa8, 0.5 + 0.4 * beat).strokeCircle(h.x, h.y, ROYALE_HEAL_RADIUS);
      // a soft beam of green light rising off the altar, with a few sparks
      pads.fillStyle(0x7affb0, 0.1 + 0.15 * beat).fillRect(h.x - 6, h.y - 46, 12, 46);
      pads.fillStyle(0xc8ffd8, 0.2 + 0.25 * beat).fillRect(h.x - 2, h.y - 40, 4, 40);
      for (let i = 0; i < 3; i++) {
        const t = ((this.time.now / 1400 + i / 3) % 1);
        pads.fillStyle(0xaaffc8, 1 - t).fillRect(h.x - 12 + i * 11, h.y - 6 - t * 40, 3, 3);
      }
    }
    const edge = (this.stormEdge ??= this.add.graphics().setDepth(946));
    edge.clear();
    const r = state.phase === "fight" ? state.lavaRadius ?? 5000 : 5000;
    const on = r < ROYALE_MAP.radius - 1;
    // The storm itself is one huge ring: redrawn only when it has moved, it is costly to draw every frame.
    if (!on || Math.abs(r - this.stormDrawn) >= 0.75) {
      g.clear();
      this.stormDrawn = on ? r : -1;
      if (on) {
        const far = 2200;
        g.lineStyle(far, 0x5a1a8a, 0.3).strokeCircle(x, y, r + far / 2);
      }
    }
    if (!on) return;
    const pulse = 0.6 + 0.4 * Math.sin(this.time.now / 160);
    edge.lineStyle(4, 0xd060ff, pulse).strokeCircle(x, y, r);
    edge.lineStyle(1, 0xffffff, 0.6 * pulse).strokeCircle(x, y, r - 3);
  }

  private specBar?: HTMLDivElement;

  /** Classic 3v3 with no lives left: whom we watch (a living teammate), with a bar to switch between them. */
  private spectate(state: any, me: any): string | undefined {
    const royale = state.stage === "royale";
    const out = (state.stage === "classic" || royale) && me && me.dead && !(me.lives > 0) && !me.late && state.phase === "fight";
    const mates: string[] = [];
    if (out) {
      state.players.forEach((p: any, id: string) => {
        if (!p.owner && !p.dead && (royale || p.team === me.team)) mates.push(id); // Battle Royale: watch anyone still in
      });
    }
    if (!mates.length || this.registry.get("leaving")) {
      this.specBar?.remove();
      this.specBar = undefined;
      return undefined;
    }
    this.specIndex = ((this.specIndex % mates.length) + mates.length) % mates.length;
    const id = mates[this.specIndex];
    if (!this.specBar) {
      const bar = document.createElement("div");
      bar.id = "spec-bar";
      bar.style.cssText =
        "position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:30;display:flex;align-items:center;gap:10px;padding:8px 10px;" +
        "background:rgba(10,12,28,0.85);border:3px solid #4a5a8a;border-radius:8px;font:10px 'Press Start 2P',monospace;color:#fff;";
      const btn = (label: string, step: number) => {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = label;
        b.style.cssText = "font:inherit;font-size:12px;padding:8px 12px;color:#fff;background:#2a3458;border:2px solid #5a6aa0;border-radius:5px;cursor:pointer;";
        b.addEventListener("pointerdown", (e) => {
          e.stopPropagation();
          this.specIndex += step;
        });
        return b;
      };
      const name = document.createElement("span");
      name.className = "spec-name";
      bar.append(btn("\u25C0", -1), name, btn("\u25B6", 1));
      document.body.append(bar);
      this.specBar = bar;
      const drop = () => {
        this.specBar?.remove();
        this.specBar = undefined;
      };
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, drop);
      this.events.once(Phaser.Scenes.Events.DESTROY, drop);
    }
    const label = `SPECTATING ${state.players.get(id)?.name ?? ""}`;
    const span = this.specBar.querySelector<HTMLElement>(".spec-name")!;
    if (span.textContent !== label) span.textContent = label;
    return id;
  }

  // ------------------------------------------------------- interpolation

  /** Store where the server says everyone is after each update. */
  private recordSnapshot(state: any) {
    const now = performance.now();
    // Enemies are stamped with the server's clock; other players with the clock of the device
    // that moved them. Either way network jitter does not turn into uneven movement.
    state.players?.forEach((p: any, id: string) => {
      if (id === this.room?.sessionId) return;
      const track = this.track(`p${id}`);
      if (track.warp !== p.warp) {
        track.warp = p.warp;
        track.list.length = 0;
      }
      track.add(now, p.mt > 0 ? p.mt : now, p.x, p.y);
    });
    state.enemies?.forEach((e: any, id: string) => this.track(`e${id}`).add(now, state.time > 0 ? state.time : now, e.x, e.y));
  }

  private track(key: string): Track {
    let track = this.tracks.get(key);
    if (!track) this.tracks.set(key, (track = new Track()));
    return track;
  }

  /** Where to draw an entity: a little in the past, blended between the updates around that moment. */
  private smoothed(key: string, x: number, y: number): { x: number; y: number } {
    const track = this.tracks.get(key);
    if (this.room instanceof LocalRoom || !track) return { x, y };
    return track.at(performance.now()) ?? { x, y };
  }

  // ------------------------------------------------------------- players

  private syncPlayers(state: any, dt: number) {
    const seen = new Set<string>();
    state.players.forEach((p: any, id: string) => {
      seen.add(id);
      let view = this.players.get(id);
      // ALIEN TRANSFORM (in or out): a green flash where the hero stands.
      if (view && view.heroId !== p.hero && (heroOf(p.hero).formOf || heroOf(view.heroId).formOf)) {
        this.effects.push({ kind: "smash", x: view.body.x, y: view.body.y, aim: 0, range: 34, arc: Math.PI * 2, age: 0, life: 0.35 });
        this.sparks.explode(30, view.body.x, view.body.y - 8);
      }
      if (view && view.heroId !== p.hero) {
        this.destroyView(view);
        this.players.delete(id);
        view = undefined;
      }
      if (!view) {
        view = {
          body: this.add.image(p.x, p.y, `hero_${p.hero}`).setOrigin(0.5, 0.85),
          weapon: WEAPON_TEXTURE[p.hero] ? this.add.image(p.x, p.y, WEAPON_TEXTURE[p.hero]!).setOrigin(0.15, 0.5) : undefined,
          label: this.add
            .text(p.x, p.y, p.name, { fontFamily: "monospace", fontSize: "16px", color: "#ffffff" })
            .setScale(0.4)
            .setOrigin(0.5, 1)
            .setResolution(2),
          bar: this.add.graphics(),
          lastHp: p.hp,
          hurtFlash: 0,
          attackSeq: p.attackSeq,
          skillSeq: p.skillSeq,
          skill2Seq: p.skill2Seq,
          heroId: p.hero,
        };
        if (id === this.room!.sessionId) {
          this.predicted = { x: p.x, y: p.y };
          view.label.setColor("#ffd23f");
        }
        if (p.owner) {
          // Helpers get a green name tag; the Trickster's copy looks exactly like him.
          if (heroOf(p.hero).summon) view.label.setColor("#9fffb0");
          this.sparks.explode(16, p.x, p.y - 6);
          view.body.setScale(SUMMON_SCALE[p.hero] ?? 1);
          if (p.hero === "gunbot" || p.hero === "gladiator") view.label.setVisible(false); // a crowd of name tags would bury the squad
        }
        this.players.set(id, view);
      }

      const body = view.body;
      // The Trickster looks like one of our own side to us (his rivals); his own player sees the disguise too, under his own name.
      const isMe = id === this.room!.sessionId;
      const disguised = p.hero === "loki" && p.disguise && (this.rivalOfMe(state, id) || (p.owner || id) === this.room!.sessionId) ? state.players.get(p.disguise) : undefined;
      // Jungle Boy's GROWN UP: the user's grown-up form picture while it lasts.
      const grown = !disguised && p.hero === "gon" && p.active2 > 0 && !p.dead;
      const shown: string = disguised?.hero ?? (grown ? "gongrown" : p.hero);
      const world = state.stage === "world";
      const name: string = disguised && !isMe ? disguised.name : world && p.mastery ? `${p.name} Lv${p.mastery}` : p.name;
      if (view.label.text !== name) view.label.setText(name);
      if (isMe) body.setPosition(this.predicted.x, this.predicted.y);
      else {
        const at = this.smoothed(`p${id}`, p.x, p.y);
        body.setPosition(at.x, at.y);
      }

      // Walk bob and facing
      const aim = isMe ? this.aim : p.aim;
      body.setFlipX(Math.cos(aim) < 0);
      const bob = Math.sin(this.time.now / 90) * 0.6;
      // Heroes are drawn HERO_SCALE times their sprite; BIG LIGHT makes them bigger still.
      // In the Open World heroes stand bigger beside the houses and trees (2026-10-11, user request).
      const k = HERO_SCALE * (world ? WORLD_HERO_SCALE : 1) * (p.big > 0 && !p.dead ? BIG_SCALE : 1);
      body.setDepth(body.y);
      const out = p.dead && (state.stage === "classic" || state.stage === "royale") && !(p.lives > 0); // Classic: out of lives, gone from the map
      body.setAlpha(out ? 0 : p.dead ? 0.25 : p.dashing ? 0.6 : 1);
      // Other players' dashes: a burst where the dash began, pointing the way they went (ours plays on the key press).
      if (!isMe) {
        if (p.dashing && !view.wasDashing && !p.dead) view.dashFrom = { x: body.x, y: body.y, t: this.time.now };
        view.wasDashing = !!p.dashing;
        const from = view.dashFrom;
        if (from) {
          const dx = body.x - from.x;
          const dy = body.y - from.y;
          if (dx * dx + dy * dy > 9 || this.time.now - from.t > 150) {
            this.playDashBurst(from.x, from.y, dx * dx + dy * dy > 9 ? Math.atan2(dy, dx) : aim);
            view.dashFrom = undefined;
          }
        }
      }

      if (view.weapon) {
        if (heroOf(p.hero).gun) view.weapon.setTexture(p.mode === 1 ? "machinegun" : WEAPON_TEXTURE[p.hero]!);
        const held = HELD_WITH_ART[p.hero];
        const left = Math.cos(aim) < 0;
        if (held) {
          // Held in both hands, turned to the aim, always drawn in front of the body.
          view.weapon.setOrigin(held.ox, left ? 1 - held.oy : held.oy);
          view.weapon.setPosition(body.x, body.y - held.hands * (2 / 3) * k + bob).setScale(held.scale * k);
          view.weapon.setDepth(body.y + 0.5);
        } else {
          view.weapon.setPosition(body.x, body.y - 5 * k + bob).setScale(k);
          view.weapon.setDepth(body.y + 0.5);
        }
        view.weapon.setRotation(aim);
        view.weapon.setFlipY(left);
        // The diamond sword only while crafted; hand-made art already holds its own weapon unless listed above.
        view.weapon.setVisible(!p.dead && (!heroOf(p.hero).sword || p.buff > 0) && (!hasHeroArt(p.hero) || !!held));
      }
      this.playAttackEffects(view, p, body.x, body.y - 5 * k, aim);
      const helper = !!heroOf(p.hero).summon; // pets and gunner bots look like themselves, not ghostly clones

      // Titan form: a giant body for the duration.
      const titanNow = p.titan > 0 && !p.dead;
      // Under Yaotsu's reality change, rival players are ordinary humans too.
      const humanized = state.reality > 0 && ringStage(state.stage) && (p.owner || id) !== state.realityBy && !p.dead;
      const skill2 = heroOf(p.hero).skill2;
      const batNow = !p.dead && p.active2 > 0 && skill2?.kind === "bat";
      const look = humanized ? "human" : titanNow ? "titanform" : batNow ? "batform" : `hero_${shown}`;
      // Heroes with hand-made art: a front view mirrored to the aim side, or turning to face it (4 or 8 facings).
      const art = look === `hero_${shown}` && hasHeroArt(shown);
      // A basic attack plays the hero's hand-made swing frames, if he has them.
      if (view.swing) view.swing = Math.max(0, view.swing - dt);
      const swing = art && view.swing && !p.dead ? attackFrame(shown, aim, 1 - view.swing / SWING_TIME) : undefined;
      const layout = swing ? attackArtLayout(shown) : art ? heroArtLayout(shown) : undefined;
      // Walking heroes with stepping feet: the walk frames while moving (a swing still wins).
      const moved = Math.hypot(body.x - (view.walkX ?? body.x), body.y - (view.walkY ?? body.y));
      view.walkX = body.x;
      view.walkY = body.y;
      if (moved > 0.15 && !p.dead) {
        view.walkT = (view.walkT ?? 0) + dt;
        view.walkStill = 0;
      } else if ((view.walkStill = (view.walkStill ?? 0) + dt) > 0.1) view.walkT = 0; // a missed frame is not a stop
      // A punch or sword swing plays its own poses (built from the picture); on the move the legs keep walking.
      const melee = !p.dead && view.swing && !swing && art && walksWithFeet(shown) && !DRAGON_FRAMES[shown] ? meleeKind(p) : undefined;
      const walking = art && !swing && walksWithFeet(shown) && (view.walkT ?? 0) > 0;
      const walkFrame = walking ? Math.floor((view.walkT ?? 0) / WALK_FRAME_TIME) % WALK_FRAMES : 0;
      if (!walking) view.walkFrame = undefined;
      let texture = swing ? swing.texture : walking ? `hero_${shown}_walk_${walkFrame}` : art ? `${look}_${facingOf(aim, shown)}` : look;
      if (art) body.setFlipX(swing ? swing.flip : frontOnly(shown) && Math.cos(aim) < 0);
      const anim = art ? DRAGON_FRAMES[shown] : undefined;
      if (anim) {
        // DRAGON FORM: the user's idle / slither frames, turned the way it is going.
        const going = (view.walkT ?? 0) > 0;
        const n = Math.floor(this.time.now / 1000 / anim.time) % (going ? anim.move : anim.idle);
        texture = `${anim.name}_${going ? "move" : "idle"}_${n}`;
        if (moved > 0.15) view.dragonLeft = body.x < (view.dragonX ?? body.x);
        view.dragonX = body.x;
        body.setFlipX(!!view.dragonLeft);
      }
      if (disguised) view.weapon?.setVisible(false);
      const artScale = layout ? layout.scale : 1;
      body.setScale(k * artScale * (titanNow && !humanized ? 2.6 : humanized ? 1 : SUMMON_SCALE[p.hero] ?? 1));
      if (body.texture.key !== texture) {
        body.setTexture(texture);
        body.setOrigin(0.5, walking ? walkOriginY(shown) : layout ? layout.originY : 0.85);
      }
      let feetMarks: { x: number; y: number; sw: number; alpha: number; px: number; dust: boolean; side: number } | undefined;
      if (walking) {
        // A low hop with every step. Each step is two poses: the foot lands (contact), then the other knee
        // passes. The hero lands at the start of the contact pose, squashes a little, springs off the
        // ground late in it and is highest in the middle of the passing pose. The shadow stays on the ground.
        const px = k * artScale; // screen pixels per picture pixel
        const phase = ((view.walkT ?? 0) / (2 * WALK_FRAME_TIME)) % 1;
        const air = phase < 0.4 ? 0 : Math.sin((Math.PI * (phase - 0.4)) / 0.6);
        const land = phase < 0.2 ? 1 - phase / 0.2 : 0;
        const feetY = body.y;
        body.y -= air * 2 * px;
        body.setScale(body.scaleX * (1 + 0.06 * land - 0.02 * air), body.scaleY * (1 - 0.08 * land + 0.04 * air));
        body.setRotation(0);
        // Drawn further down, once we know the hero is not hidden (vanished, in fog, in grass...).
        const sw = body.width * Math.abs(body.scaleX) * 0.32 * (1 - 0.15 * air);
        feetMarks = { x: body.x, y: feetY - px, sw, alpha: 0.22 - 0.06 * air, px, dust: walkFrame !== view.walkFrame && walkContact(walkFrame), side: (walkFrame === 0 ? -1 : 1) * (body.flipX ? -1 : 1) };
        view.walkFrame = walkFrame;
      } else if (art && !anim) {
        // Walking: a little step bounce and sway while the hero moves.
        const step = this.time.now / 85;
        if (moved > 0.15 && !p.dead) {
          body.y -= Math.abs(Math.sin(step)) * 1.2 * k;
          body.setRotation(Math.sin(step) * 0.06);
        } else body.setRotation(0);
      }
      // Punch and sword heroes: the body winds up, lunges into the hit and springs back, with the fist or blade drawn.
      if (melee) this.animateMelee(view, body, melee, p, shown, walking ? walkFrame : undefined, aim, 1 - view.swing! / SWING_TIME, k);
      if (view.look !== look) {
        const first = view.look === undefined;
        view.look = look;
        if (first) {
          // nothing to celebrate on the first frame
        } else if (titanNow) {
          this.effects.push({ kind: "bolt", x: body.x, y: body.y, aim: 0, range: 60, arc: 0, age: 0, life: 0.5 });
          this.cameras.main.shake(400, 0.02);
          this.cameras.main.flash(150, 255, 230, 160);
          this.sparks.explode(40, body.x, body.y - 20);
        } else this.sparks.explode(20, body.x, body.y - 6);
      }
      if (view.spin && view.spin > 0) {
        // SPINNING KICK: two quick turns on the spot (the sprite squashes through its edge-on frames).
        view.spin = Math.max(0, view.spin - dt);
        const turn = (1 - view.spin / (heroOf(p.hero).skill2?.duration ?? 0.45)) * Math.PI * 4;
        body.setScale(body.scaleY * Math.cos(turn), body.scaleY);
      }
      // THE MAGICIAN: while he is a flock of doves, the hero himself is gone.
      const doveForm = p.barrier > 0 && heroOf(p.hero).skill2?.kind === "doves" && !p.dead;
      if (doveForm || batNow) {
        if (doveForm) body.setAlpha(0);
        view.weapon?.setVisible(false);
      }
      // VANISH: invisible to everyone else; a faint ghost on our own screen.
      const vanished = !p.dead && p.active2 > 0 && skill2?.kind === "invis";
      const unseen = vanished && !isMe;
      if (vanished) {
        body.setAlpha(isMe ? 0.3 : 0);
        view.weapon?.setVisible(isMe);
      }
      // Classic 3v3: tall grass hides a rival completely, unless we stand in the same patch of grass
      // (then it shows see-through); our own side shows faintly inside it.
      let bushed = false;
      const grassMap = state.stage === "classic" ? classicMap(state.map ?? 0) : state.stage === "royale" ? ROYALE_MAP : undefined;
      if (grassMap && !p.dead && inBush(grassMap, p.x, p.y)) {
        const mine = state.players.get(this.room!.sessionId);
        const team = p.owner ? state.players.get(p.owner)?.team : p.team;
        const at = this.predicted;
        if (team === mine?.team) body.setAlpha(Math.min(body.alpha, 0.55));
        else if (mine && !mine.dead && seesInto(grassMap, at.x, at.y, p.x, p.y)) body.setAlpha(Math.min(body.alpha, 0.4));
        else bushed = true;
      }
      // Swallowed, inside a foe, in a domain we are not in, or in someone else's fog: not on our screen.
      const gone = this.goneFromView(state, p, id);
      if (gone && isMe) body.setAlpha(0.3);
      if (bushed || (gone && !isMe)) {
        body.setAlpha(0);
        view.weapon?.setVisible(false);
      }
      const hiddenNow = unseen || bushed || (gone && !isMe);
      // The ground shadow and dust under a walking hero: none while he is hidden or see-through.
      if (feetMarks && !hiddenNow && body.alpha > 0.5) {
        const f = feetMarks;
        this.walkShadows?.fillStyle(0x000000, f.alpha).fillEllipse(f.x, f.y, f.sw * 2, f.sw * 0.55);
        if (f.dust) this.walkDust(f.x + f.side * 4 * f.px, f.y, f.px);
      }
      if (state.stage === "classic") {
        const team = disguised && !isMe ? disguised.team : p.owner ? state.players.get(p.owner)?.team : p.team;
        const color = team === 1 ? "#ff8a94" : team === 2 ? "#8ac4ff" : "#ffffff";
        if (view.label.style.color !== color) view.label.setColor(color);
      }
      view.label.setVisible(!hiddenNow && !out && !(p.owner && (p.hero === "gunbot" || p.hero === "gladiator")));
      // MOTORCYCLE: the bike under him while he rides.
      const riding = !p.dead && p.active2 > 0 && skill2?.kind === "bike";
      if (riding && !view.bike) view.bike = this.add.image(body.x, body.y, "motorbike").setOrigin(0.5, 1);
      if (view.bike) {
        view.bike.setVisible(riding).setScale(k).setFlipX(Math.cos(aim) < 0);
        view.bike.setPosition(body.x, body.y + 2 * k).setDepth(body.depth + 0.3);
        if (riding && Math.random() < 0.3) this.sparks.explode(1, body.x - Math.sign(Math.cos(aim)) * 12 * k, body.y);
      }
      view.label.setPosition(body.x, body.y - (titanNow ? 66 : DRAGON_FRAMES[shown] ? 34 : grown ? 52 : 18) * k);
      if (p.hero === "yaotsu") this.drawGlitch(view, p.dead);
      if (p.hero === "hacker") {
        // The Hacker always flickers a little; during ERROR he is mostly glitch, streaking from jump to jump.
        const erroring = !p.dead && p.active2 > 0;
        this.drawGlitch(view, p.dead, erroring);
        if (erroring) body.setAlpha(Math.random() < 0.35 ? 0.15 : 0.8);
        if (view.gx !== undefined && Math.hypot(p.x - view.gx, p.y - view.gy!) > 20 && erroring) {
          this.effects.push({ kind: "glitchline", x: view.gx, y: view.gy! - 8, aim: Math.atan2(p.y - view.gy!, p.x - view.gx), range: Math.hypot(p.x - view.gx, p.y - view.gy!), arc: 0, age: 0, life: 0.35 });
        }
        [view.gx, view.gy] = [p.x, p.y];
      }
      // DRAGOON DIVE: high above the field, out of sight.
      if (!p.dead && p.active2 > 0 && skill2?.kind === "dive") {
        body.setAlpha(0);
        view.weapon?.setVisible(false);
      }
      if (heroOf(p.hero).ram && !heroOf(p.hero).ramBody) this.drawTrail(view, p.dead); // the dragon slithers without afterimages
      view.label.setDepth(1000);
      if (world && p.title && !p.owner) {
        // Open World: the title the player wears, in gold over the name.
        view.tag ??= this.add.text(0, 0, "", { fontFamily: "monospace", fontSize: "16px", color: "#ffd23f", stroke: "#000000", strokeThickness: 3 }).setScale(0.4).setOrigin(0.5, 1).setResolution(2).setDepth(1000);
        const t = `\u300C${p.title}\u300D`;
        if (view.tag.text !== t) view.tag.setText(t);
        view.tag.setPosition(view.label.x, view.label.y - 7).setVisible(view.label.visible);
      } else view.tag?.setVisible(false);

      if (p.hp < view.lastHp - 0.5) {
        view.hurtFlash = 0.15;
        const mine = id === this.room?.sessionId;
        if (!hiddenNow) playHitFx(this, body.x, body.y - 10);
        if ((!p.owner || p.hp > 0) && !hiddenNow) this.popDamage(body.x, body.y - 20, view.lastHp - p.hp, mine ? "#ff5a5a" : "#ffffff");
        if (mine) this.cameras.main.shake(80, 0.004);
        if (!p.owner || mine) hurtSound(mine, mine ? 1 : this.nearness(body.x, body.y) * 0.7);
      } else if (p.hp > view.lastHp + 1 && p.hp - view.lastHp < p.maxHp * 0.5 && view.lastHp > 0 && !p.dead && !hiddenNow) this.popDamage(body.x, body.y - 20, p.hp - view.lastHp, "#5aff7a", "+");
      if (p.dead && !view.wasDead && !p.owner) koSound(id === this.room?.sessionId ? 1 : this.nearness(body.x, body.y));
      view.wasDead = !!p.dead;
      view.lastHp = p.hp;
      view.hurtFlash = Math.max(0, view.hurtFlash - dt);
      const stoppedHere = state.timeStop > 0 && state.timeStopBy !== id && !movesInStoppedTime(p.hero);
      // Hit: one white impact flash, then red, and a short shudder while the hit "stops" (hitstop).
      if (view.hurtFlash > 0.07) body.x += (Math.random() < 0.5 ? -1 : 1) * 1.5 * k;
      if (view.hurtFlash > 0.11) body.setTintFill(0xffffff);
      else if (view.hurtFlash > 0) body.setTintFill(0xff4040);
      else if (stoppedHere) body.setTint(0x8a93b8);
      else body.clearTint();

      view.bar.clear();
      if (!p.dead && !hiddenNow) {
        if (p.active2 > 0 && skill2?.kind === "excalibur") {
          // EXCALIBUR: light swords circling him (the same spots the server cuts with).
          for (let i = 0; i < (skill2.count ?? 4); i++) {
            const sw = RiftSim.swordSpot(body.x, body.y - 6, skill2, p.active2, i);
            const tx = Math.cos(sw.a + Math.PI / 2) * 9;
            const ty = Math.sin(sw.a + Math.PI / 2) * 9;
            view.bar.lineStyle(6, 0x9fd8ff, 0.3).lineBetween(sw.x - tx, sw.y - ty, sw.x + tx, sw.y + ty);
            view.bar.lineStyle(2, 0xffffff, 1).lineBetween(sw.x - tx, sw.y - ty, sw.x + tx, sw.y + ty);
            view.bar.fillStyle(0xffd23f, 1).fillRect(sw.x - tx * 0.7 - 1, sw.y - ty * 0.7 - 1, 3, 3);
          }
        }
        if (p.hero === "joyboygiant") {
          // RUBBER GIANT: steam pours off his body and fists in a few continuous wisps. Each wisp is a chain of
          // many small, very faint puffs sampled along one rising path (older ones higher, wider, fainter), and
          // the path sways with the time each puff left him, so the trail snakes upward like real vapour. The
          // low alpha of each overlapping puff blends into a smooth gradient instead of separate blobs.
          const now = this.time.now / 1000;
          for (let w = 0; w < GIANT_WISPS; w++) {
            const side = w % 2 === 0 ? -1 : 1;
            const arm = w % 3 === 0;
            const sx = body.x + side * (arm ? 15 : 3 + (w % 4) * 2.5) * k;
            const sy = body.y - (arm ? 15 : 14 + (w % 5) * 4) * k;
            const life = 1.8 + (w % 3) * 0.25;
            for (let j = 0; j < GIANT_WISP_PUFFS; j++) {
              const t = (now / life + j / GIANT_WISP_PUFFS + w * 0.37) % 1; // age of this puff, 0 = just left him
              const born = now - t * life;
              const rise = 1 - (1 - t) * (1 - t);
              const sway = Math.sin(born * 2.1 + w * 1.9) * 4 * t + Math.sin(born * 4.7 + w) * 1.5 * t;
              const px = sx + (side * rise * 7 + sway) * k;
              const py = sy - rise * 26 * k;
              const rad = (1.6 + rise * 5) * k;
              const a = Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.15)), 1.2) * 0.13;
              if (a < 0.005) continue;
              view.bar.fillStyle(0xd8d2e6, a * 0.6).fillCircle(px, py, rad * 1.4); // haze edge
              view.bar.fillStyle(0xfbfaff, a).fillCircle(px, py, rad);
            }
          }
        }
        if (skill2?.kind === "rubberpunch") {
          // RUBBER PUNCH: the arm stretches all the way to the fist.
          state.bullets.forEach((b: any, bid: string) => {
            const fist = b.kind === "fist" ? this.bullets.get(bid) : undefined;
            if (!fist) return;
            view.bar.lineStyle(5, 0x7a4e22, 0.8).lineBetween(body.x, body.y - 6 * k, fist.x, fist.y);
            view.bar.lineStyle(3, 0xf0b88a, 1).lineBetween(body.x, body.y - 6 * k, fist.x, fist.y);
          });
        }
        const team = state.stage === "classic" ? (disguised && !isMe ? disguised.team : p.owner ? state.players.get(p.owner)?.team : p.team) : 0;
        view.bar.fillStyle(team ? TEAM_MARKERS[team] : PLAYER_MARKERS[(disguised && !isMe ? disguised : p).color % 4], team ? 0.8 : 0.5).fillEllipse(body.x, body.y + 1, 14 * k, 5 * k);
        this.drawHeroBar(view, body.x, body.y + 3 + 2 * k, p, isMe ? "me" : this.rivalOfMe(state, id) ? "foe" : "ally");
        if (state.stage === "classic" && !p.owner) this.drawLives(view.bar, body.x, view.label.y - 11, p.lives ?? 0, team ?? 1);
        if (p.big > 0) {
          // BIG LIGHT: a soft yellow glow while enlarged.
          view.bar.lineStyle(1, 0xfff07a, 0.6).strokeEllipse(body.x, body.y + 1, 18 * k, 7 * k);
        }
        const pulse = 0.5 + 0.5 * Math.sin(this.time.now / 120);
        if ((p.shield ?? 0) > 0) {
          // Spawn shield: a pale blue bubble that blinks as it runs out.
          const fade = p.shield < 0.6 ? (Math.sin(this.time.now / 50) > 0 ? 1 : 0.3) : 1;
          view.bar.fillStyle(0x8ad8ff, 0.16 * fade).fillCircle(body.x, body.y - 9 * k, 18 * k);
          view.bar.lineStyle(2, 0xd8f4ff, 0.8 * fade).strokeCircle(body.x, body.y - 9 * k, 18 * k);
        }
        if (p.stand) {
          // FINAL STAND: a gold aura rising off the last hero standing.
          view.bar.lineStyle(2, 0xffc040, 0.5 + 0.5 * pulse).strokeEllipse(body.x, body.y + 1, 26 * k, 9 * k);
          for (let i = 0; i < 4; i++) {
            const a = this.time.now / 300 + i * 1.57;
            const fy = ((this.time.now / 600 + i * 0.25) % 1) * 22 * k;
            view.bar.fillStyle(0xffd060, 0.8).fillRect(body.x + Math.cos(a) * 10 * k - 1, body.y - fy, 2, 3);
          }
        }
        if (doveForm) this.drawDoves(view.bar, body.x, body.y - 12 * k);
        else if (p.barrier > 0 && p.hero !== "gaara") {
          // (SAND SHIELD draws its own sand dome.) IMMORTAL: a dark-violet barrier around the Demon Lord; anyone else is under a golden HOLY SHIELD.
          const holy = heroOf(p.hero).skill.kind !== "immortal";
          view.bar.fillStyle(holy ? 0xffd23f : 0x9a4aff, 0.18 + 0.1 * pulse).fillCircle(body.x, body.y - 9 * k, 17 * k);
          view.bar.lineStyle(2, holy ? 0xfff0a0 : 0xd8a8ff, 0.7 + 0.3 * pulse).strokeCircle(body.x, body.y - 9 * k, 17 * k);
        }
        if (p.active2 > 0 && skill2?.kind === "reflect") {
          // PARRY: a silver arc in front of the warrior bats shots back.
          view.bar.lineStyle(3, 0xd8e8ff, 0.6 + 0.4 * pulse);
          view.bar.beginPath();
          view.bar.arc(body.x, body.y - 9 * k, 16 * k, aim - 1.1, aim + 1.1);
          view.bar.strokePath();
        }
        if (p.mode > 0 && heroOf(p.hero).skill.kind === "empower") {
          // FOCUS: the monk's fists glow until the next hit lands.
          view.bar.fillStyle(0xffb040, 0.08 + 0.08 * pulse).fillCircle(body.x, body.y - 9 * k, 13 * k);
          view.bar.lineStyle(2, 0xffb040, 0.6 + 0.4 * pulse).strokeCircle(body.x, body.y - 9 * k, 13 * k);
        }
        if (p.active2 > 0 && skill2?.kind === "shoulderroll") {
          // SHOULDER ROLL: a grey guard arc on his leading shoulder until a hit uses it up.
          view.bar.lineStyle(3, 0xc8d0e0, 0.55 + 0.35 * pulse);
          view.bar.beginPath();
          view.bar.arc(body.x, body.y - 9 * k, 14 * k, aim - 0.8, aim + 0.8);
          view.bar.strokePath();
        }
        if (p.active2 > 0 && skill2?.kind === "gaia") {
          // GAIA SHELL: a mossy green shell around him.
          view.bar.fillStyle(0x3a9a3a, 0.2 + 0.1 * pulse).fillCircle(body.x, body.y - 9 * k, 16 * k);
          view.bar.lineStyle(2, 0x7fdc5a, 0.8).strokeCircle(body.x, body.y - 9 * k, 16 * k);
        }
        const fxb1 = p.buff > 0 ? fxBuffStep(heroOf(p.hero).skill) : undefined;
        if (fxb1) drawFxAura(view.bar, fxb1, body.x, body.y, k, this.time.now);
        const fxb2 = p.active2 > 0 ? fxBuffStep(skill2) : undefined;
        if (fxb2 && p.hero !== "madara" && p.hero !== "tanjiro") drawFxAura(view.bar, fxb2, body.x, body.y, k, this.time.now); // SPIRIT ARMOR has its spirit instead
        if (p.buff > 0 && heroOf(p.hero).skill.kind === "rage") {
          // BLOOD RAGE: red heat rising off him.
          view.bar.lineStyle(2, 0xff2a2a, 0.5 + 0.5 * pulse).strokeEllipse(body.x, body.y + 1, 22 * k, 8 * k);
          if (Math.random() < 0.4) view.bar.fillStyle(0xff3a3a, 0.9).fillRect(body.x + (Math.random() - 0.5) * 16, body.y - 4 - Math.random() * 18, 2, 3);
        }
        if (p.mode > 0 && heroOf(p.hero).skill.kind === "harden") {
          // HARDEN: a stone ring that thickens with every stack.
          view.bar.lineStyle(1 + p.mode * 0.3, 0xa8a098, 0.7).strokeEllipse(body.x, body.y + 1, 20 * k, 8 * k);
        }
        if (p.beam > 0) {
          // HEAT VISION: twin red beams from the eyes, following his aim.
          const eb = heroOf(p.hero).skill2 ?? heroOf(p.hero).skill;
          const cos = Math.cos(aim);
          const sin = Math.sin(aim);
          const ex = body.x;
          const ey = body.y - 13 * k;
          const reach = this.wallCut(body.x, body.y, aim, eb.radius); // the beams stop at walls
          const tx = ex + cos * reach;
          const ty = ey + 8 + sin * reach;
          const flick = 0.75 + Math.random() * 0.25;
          view.bar.lineStyle(eb.width ?? 10, 0xff2a1a, 0.35 * flick).lineBetween(ex, ey, tx, ty);
          view.bar.lineStyle(3, 0xff5a3a, flick).lineBetween(ex - 2, ey, tx, ty);
          view.bar.lineStyle(3, 0xff5a3a, flick).lineBetween(ex + 2, ey, tx, ty);
          view.bar.lineStyle(1, 0xfff0c0, 1).lineBetween(ex, ey, tx, ty);
          view.bar.fillStyle(0xffd23f, 0.8).fillCircle(tx, ty, 4 + Math.random() * 3);
          if (Math.random() < 0.3) this.sparks.explode(1, tx, ty);
        }
        if (p.latch > 0 && heroOf(p.hero).skill2?.kind === "grapple") {
          // ODM GEAR: the wire runs from his belt to the hook in the wall.
          let hook: any;
          let best = Infinity;
          state.zones?.forEach((z: any) => {
            const d = z.kind === "anchor" ? Math.hypot(z.x - p.x, z.y - p.y) : Infinity;
            if (d < best) [best, hook] = [d, z];
          });
          if (hook) {
            view.bar.lineStyle(2, 0x2a2a30, 0.9).lineBetween(body.x, body.y - 8 * k, hook.x, hook.y);
            view.bar.lineStyle(1, 0xd8dce8, 0.9).lineBetween(body.x, body.y - 8 * k - 1, hook.x, hook.y - 1);
          }
          if (Math.random() < 0.5) this.sparks.explode(1, body.x, body.y - 4);
        } else if (p.latch > 0 && heroOf(p.hero).skill.kind === "latch" && Math.random() < 0.5) {
          // BLOOD LATCH: drops of blood fly off the bite.
          view.bar.fillStyle(0xe02a3a, 1).fillRect(body.x + (Math.random() - 0.5) * 14, body.y - 8 - Math.random() * 10, 2, 2);
        }
        if (p.buff > 0 && heroOf(p.hero).skill.kind === "deathnote") {
          // NAME WRITTEN: the bar fills while he writes.
          const full = heroOf(p.hero).skill.duration ?? 10;
          const share = Math.min(1, 1 - p.buff / full);
          const top = view.label.y - 9;
          view.bar.fillStyle(0x000000, 0.8).fillRect(body.x - 16, top, 32, 4);
          view.bar.fillStyle(0xff2020, 1).fillRect(body.x - 16, top, 32 * share, 4);
          view.bar.lineStyle(1, 0xffffff, 0.8).strokeRect(body.x - 16, top, 32, 4);
          view.bar.fillStyle(0xf0f0f0, 1).fillRect(body.x + 8 * Math.cos(aim), body.y - 12 * k, 7, 9); // the notebook
        }
        if (p.buff > 0 && heroOf(p.hero).skill.kind === "bloodhammer") {
          // BLOOD HAMMER: a big hammer of blood in his hands.
          const hx = body.x + Math.cos(aim) * 12 * k;
          const hy = body.y - 8 * k + Math.sin(aim) * 6;
          view.bar.lineStyle(3, 0x6a0010, 1).lineBetween(body.x, body.y - 6 * k, hx, hy);
          view.bar.fillStyle(0xc01020, 1).fillRoundedRect(hx - 7, hy - 5, 14, 10, 3);
          view.bar.fillStyle(0xff4050, 1).fillRect(hx - 6, hy - 4, 12, 2);
        }
        if (p.silence > 0) {
          // ANTI-MAGIC CUT: no skills (a crossed-out spark over the head).
          const sx = body.x + 10;
          const sy = view.label.y - 6;
          view.bar.lineStyle(1.5, 0xb060ff, 1).strokeCircle(sx, sy, 4).lineBetween(sx - 3, sy - 3, sx + 3, sy + 3);
        }
        if (p.taunt > 0) {
          // ROOT SNARE / DEATH'S DOOR: something else is steering this hero.
          view.bar.fillStyle(0xff3030, 1).fillRect(body.x - 1, view.label.y - 12, 2, 5).fillRect(body.x - 1, view.label.y - 6, 2, 2);
        }
        if (p.revive > 0) {
          // REVIVE is armed: a golden halo.
          view.bar.lineStyle(1, 0xffd23f, 0.6 + 0.4 * pulse).strokeEllipse(body.x, body.y - 22 * k, 12 * k, 4 * k);
        }
      }
      view.bar.setDepth(999);

      if (isMe && !p.dead && state.stage !== "royale" && inLava(p.x, p.y, state.lavaRadius) && Math.random() < 0.15) {
        this.cameras.main.flash(80, 255, 80, 0, false);
      }
    });

    for (const [id, view] of this.players) {
      if (seen.has(id)) continue;
      this.destroyView(view);
      this.players.delete(id);
      this.tracks.delete(`p${id}`);
    }
  }

  /** THE MAGICIAN: a flock of white doves fluttering where the Phantom Thief was. */
  private drawDoves(g: Phaser.GameObjects.Graphics, x: number, y: number) {
    const now = this.time.now;
    for (let i = 0; i < 6; i++) {
      const a = now / 260 + (i * Math.PI * 2) / 6;
      const dx = Math.round(x + Math.cos(a) * (10 + (i % 3) * 4));
      const dy = Math.round(y + Math.sin(a) * 5 - (i % 2) * 6 + Math.sin(now / 90 + i) * 2);
      const up = Math.sin(now / 45 + i * 1.7) > 0;
      g.fillStyle(0xffffff, 1).fillRect(dx - 2, dy, 5, 2); // body
      g.fillStyle(0xe8ecf4, 1).fillRect(dx - 3, up ? dy - 2 : dy + 2, 3, 2).fillRect(dx + 1, up ? dy - 2 : dy + 2, 3, 2); // wings
      g.fillStyle(0xffa040, 1).fillRect(Math.cos(a) > 0 ? dx - 3 : dx + 3, dy, 1, 1); // beak
    }
    if (Math.random() < 0.2) g.fillStyle(0xffffff, 0.8).fillRect(x + (Math.random() - 0.5) * 30, y + Math.random() * 14, 2, 1); // a falling feather
  }

  private destroyView(view: PlayerView) {
    view.body.destroy();
    view.weapon?.destroy();
    view.bike?.destroy();
    view.glitch?.forEach((g) => g.destroy());
    view.trail?.forEach((g) => g.destroy());
    view.label.destroy();
    view.tag?.destroy();
    view.bar.destroy();
  }

  /** Speed Raptor: a fading line of afterimages along the way it just ran. */
  private drawTrail(view: PlayerView, dead: boolean) {
    const body = view.body;
    const pts = (view.trailPts ??= []);
    pts.unshift({ x: body.x, y: body.y });
    if (pts.length > 16) pts.pop();
    if (!view.trail) {
      view.trail = [0, 1, 2, 3, 4].map(() => this.add.image(body.x, body.y, body.texture.key).setOrigin(body.originX, body.originY).setTint(0x5af0ff));
    }
    view.trail.forEach((g, i) => {
      const at = pts[Math.min(pts.length - 1, (i + 1) * 3)];
      const gap = Math.hypot(at.x - body.x, at.y - body.y);
      g.setTexture(body.texture.key)
        .setScale(body.scaleX, body.scaleY)
        .setFlipX(body.flipX)
        .setPosition(at.x, at.y)
        .setDepth(body.depth - 0.1 - i * 0.01)
        .setAlpha(0.45 * (1 - i / 5))
        .setVisible(!dead && gap > 6); // only while running
    });
  }

  /** Yaotsu looks like a rendering error: red and cyan copies jitter around the body. */
  private drawGlitch(view: PlayerView, dead: boolean, wild = false) {
    const body = view.body;
    if (!view.glitch) {
      view.glitch = [0xff2a6a, 0x2aff6a].map((tint) =>
        this.add.image(body.x, body.y, body.texture.key).setOrigin(body.originX, body.originY).setTint(tint).setBlendMode(Phaser.BlendModes.ADD),
      );
    }
    const burst = Math.random() < (wild ? 0.6 : 0.12); // every so often the image tears badly
    view.glitch.forEach((g, i) => {
      const spread = burst ? (wild ? 9 : 4) : 1.5;
      g.setTexture(body.texture.key)
        .setScale(body.scaleX * (burst && i === 0 ? 1.15 : 1), body.scaleY)
        .setFlipX(body.flipX)
        .setPosition(body.x + (Math.random() - 0.5) * spread * 2 + (i === 0 ? -1 : 1), body.y + (Math.random() - 0.5) * spread)
        .setDepth(body.depth - 0.1)
        .setAlpha(dead ? 0 : burst ? 0.8 : 0.45)
        .setVisible(!dead);
    });
    if (burst && !dead) {
      // a torn scanline across the body
      const y = body.y - 4 - Math.random() * 12;
      this.fx.fillStyle(Math.random() < 0.5 ? 0xff2a6a : 0x2affea, 0.8).fillRect(body.x - 10 + (Math.random() - 0.5) * 8, y, 20, 1);
    }
  }

  // ------------------------------------------------------------- effects

  /** Spot new attacks and skills (their counters went up) and start an effect for each. */
  private playAttackEffects(view: PlayerView, p: any, x: number, y: number, aim: number) {
    const hero = heroOf(p.hero);
    const isMe = p === this.room?.state.players.get(this.room.sessionId);
    if (p.attackSeq !== view.attackSeq) {
      view.attackSeq = p.attackSeq;
      view.swing = SWING_TIME;
      // Online, our own swings were already drawn the moment we pressed attack.
      if (!(isMe && this.takePredicted(this.predictedAttacks))) {
        this.playAttack(p, x, y, aim);
        if (!p.owner || isMe) attackSound(p.hero, isMe ? 1 : this.nearness(x, y) * 0.6);
      }
    }
    if (p.skillSeq !== view.skillSeq) {
      view.skillSeq = p.skillSeq;
      if (hero.skill.kind === "jab") view.swing = SWING_TIME; // JAB / REACH JAB throw the same punch pose as a basic hit
      if (!(isMe && this.takePredicted(this.predictedSkills))) {
        this.playSkillEffect(hero.skill, x, y, aim, view);
        skillSound(p.hero, 1, isMe ? 1 : this.nearness(x, y) * 0.8);
      }
    }
    if (hero.skill2 && p.skill2Seq !== view.skill2Seq) {
      view.skill2Seq = p.skill2Seq;
      if (!(isMe && this.takePredicted(this.predictedSkills2))) {
        this.playSkillEffect(hero.skill2, x, y, aim, view);
        skillSound(p.hero, 2, isMe ? 1 : this.nearness(x, y) * 0.8);
      }
    }
  }

  /** Use up one effect we already drew ahead of the server (entries older than a second have expired). */
  private takePredicted(list: number[]): boolean {
    const now = performance.now();
    while (list.length && now - list[0] > 1000) list.shift();
    return list.shift() !== undefined;
  }

  /**
   * Online, draw our own attacks and skills as soon as they are pressed instead of waiting a round
   * trip for the server. The server still decides the hits; its echo of these effects is skipped.
   */
  private predictEffects(input: PlayerInput, dt: number) {
    this.localAttackTimer = Math.max(0, this.localAttackTimer - dt);
    this.localSkillLock = Math.max(0, this.localSkillLock - dt);
    this.localSkill2Lock = Math.max(0, this.localSkill2Lock - dt);
    const room = this.room;
    if (!room || room instanceof LocalRoom) return;
    const me = room.state.players.get(room.sessionId);
    const state = room.state;
    if (!me || me.dead || me.stun > 0 || (state.timeStop > 0 && state.timeStopBy !== room.sessionId && !movesInStoppedTime(me.hero))) return;
    const hero = heroOf(me.hero);
    const x = this.predicted.x;
    const y = this.predicted.y - 5 * HERO_SCALE;
    if (input.shoot && this.localAttackTimer <= 0) {
      this.localAttackTimer = me.titan > 0 ? TITAN_ATTACK_COOLDOWN : hero.gun && me.mode === 1 ? hero.gun.attackCooldown : hero.sword && me.buff > 0 ? hero.sword.attackCooldown : hero.attackCooldown;
      this.predictedAttacks.push(performance.now());
      this.playAttack(me, x, y, this.aim);
      attackSound(me.hero);
    }
    // Ordinary humans (a rival's reality change) cannot use skills.
    if (state.reality > 0 && state.realityBy !== room.sessionId && ringStage(state.stage)) return;
    // Lock the button until the server's cooldown has had time to reach us.
    const lock = Math.max(0.4, (this.pingMs * 1.5) / 1000);
    // POWER SHOT only fires on a full charge, so a short tap shows nothing.
    const unready = (sk?: SkillDef) => sk?.kind === "chargeshot" && (input.charge2 ?? 0) < chargeTimeOf(sk) - 0.05;
    if (input.skill && me.skillCooldown <= 0 && this.localSkillLock <= 0 && hero.skill.kind !== "passive" && !unready(hero.skill)) {
      this.localSkillLock = lock;
      this.predictedSkills.push(performance.now());
      this.playSkillEffect(hero.skill, x, y, this.aim, this.players.get(room.sessionId));
      skillSound(me.hero, 1);
    }
    if (hero.skill2 && input.skill2 && me.skill2Cooldown <= 0 && this.localSkill2Lock <= 0 && !unready(hero.skill2) && !(me.titan > 0 && hero.skill2.kind === "grapple")) {
      this.localSkill2Lock = lock;
      this.predictedSkills2.push(performance.now());
      this.playSkillEffect(hero.skill2, x, y, this.aim, this.players.get(room.sessionId));
      skillSound(me.hero, 2);
    }
  }

  private playAttack(p: any, x: number, y: number, aim: number) {
    const hero = heroOf(p.hero);
    playHeroAttackFx(this, p.hero, x, y, aim);
    if (p.titan > 0) {
      this.effects.push({ kind: "smash", x, y: y + 5, aim, range: hero.skill.radius, arc: Math.PI * 2, age: 0, life: 0.35 });
      this.cameras.main.shake(150, 0.008);
      this.sparks.explode(12, x, y + 5);
    } else if (hero.gun && p.mode === 1) {
      this.effects.push({ kind: "muzzle", x, y, aim, range: 20, arc: 0, age: 0, life: 0.05 });
    } else if (hero.sword && p.buff > 0) {
      this.effects.push({ kind: "sword", x, y, aim, range: hero.sword.range, arc: hero.sword.arc, age: 0, life: 0.18 });
      this.playSwordSlash(x, y, aim, hero.sword.range);
    } else if (p.hero === "penblade") {
      // Pen Blade: the user's golden crescent slash sweeps out in front of him.
      this.effects.push({ kind: "sword", x, y, aim, range: hero.range, arc: hero.arc, age: 0, life: 0.14 });
      const img = this.add.image(x + Math.cos(aim) * hero.range * 0.45, y - 4 + Math.sin(aim) * hero.range * 0.45, "gooslash").setOrigin(0.4, 0.5);
      const s = (hero.range * 1.5) / img.height;
      img.setRotation(aim).setFlipY(Math.cos(aim) < 0).setScale(s * 0.7).setDepth(955).setBlendMode(Phaser.BlendModes.ADD);
      this.tweens.add({ targets: img, scale: s, alpha: 0, duration: 160, ease: "Quad.easeOut", onComplete: () => img.destroy() });
    } else if (p.hero === "poseidon") {
      // Poseidon: the user's water-trident thrust frames.
      const keys = [0, 1, 2, 3].map((i) => `postrident_${i}`);
      this.playFrameList(keys, 45, x, y - 4, aim, 0.05, 0.5, (hero.range * 1.25) / 130, Math.cos(aim) < 0, false, y + (Math.sin(aim) > 0 ? 6 : -6));
    } else if (hero.lineAttack) {
      this.effects.push({ kind: "tkick", x, y, aim, range: hero.range, arc: hero.lineAttack, age: 0, life: 0.14 });
    } else if (hero.attack === "rifle") {
      this.effects.push({ kind: "muzzle", x, y, aim, range: 16, arc: 0, age: 0, life: 0.08 });
      if (p === this.room?.state.players.get(this.room.sessionId)) this.cameras.main.shake(60, 0.004);
    } else if (hero.attack === "magic") {
      this.effects.push({ kind: "muzzle", x, y, aim, range: 10, arc: 0, age: 0, life: 0.1 });
    } else if (hero.skill2?.kind === "yoyo" && p.mode === 1) {
      // YOYO MODE: the string is drawn where the yoyo lands.
    } else if (hero.attack === "lightning") {
      const tx = x + Math.cos(aim) * hero.range;
      const ty = y + 5 + Math.sin(aim) * hero.range;
      this.effects.push({ kind: "bolt", x: tx, y: ty, aim, range: hero.aoe, arc: 0, age: 0, life: 0.22 });
    } else {
      this.effects.push({ kind: hero.attack, x, y, aim, range: hero.range, arc: hero.arc, age: 0, life: hero.attack === "punch" ? 0.14 : 0.18 });
      if (hero.attack === "sword") this.playSwordSlash(x, y, aim, hero.range);
    }
  }

  private playSkillEffect(skill: SkillDef, x: number, y: number, aim: number, view?: PlayerView) {
    const cam = this.cameras.main;
    if (view?.heroId === "gaara") playHeroAttackFx(this, "gaara", x, y, aim); // SAND SHIELD / SAND TOMB: a puff of sand only; the skills draw their own sand
    else if (view && !(view.heroId === "tanjiro" && skill === heroOf("tanjiro").skill2)) playHeroCastFx(this, view.heroId, skill === heroOf(view.heroId).skill2 ? 2 : 1, x, y, aim);
    if (view?.heroId === "madara" && skill === heroOf("madara").skill2) this.addSpiritFx(x, y, aim, view);
    if (view?.heroId === "tanjiro") this.addFlowFx(skill === heroOf("tanjiro").skill2 ? "dawn" : "tide", x, y, aim, view);
    if (view?.heroId === "zoro") this.addRoninFx(skill === heroOf("zoro").skill2 ? "cyclone" : "demon", x, y, aim, view);
    switch (skill.kind) {
      case "combo": {
        this.sparks.explode(10, x, y);
        break;
      }
      case "smash":
        if (skill.duration) cam.flash(80, 255, 240, 160);
        this.effects.push({ kind: "smash", x, y: y + 5, aim, range: skill.radius, arc: Math.PI * 2, age: 0, life: 0.35 });
        cam.shake(200, 0.012);
        this.sparks.explode(24, x, y + 5);
        break;
      case "storm":
        this.effects.push({ kind: "storm", x, y: y + 5, aim, range: skill.radius, arc: 0, age: 0, life: 0.4 });
        cam.shake(150, 0.008);
        break;
      case "jab":
        this.effects.push({ kind: "jab", x, y, aim, range: skill.radius, arc: skill.width ?? 16, age: 0, life: 0.18 });
        break;
      case "onepunch":
        this.effects.push({ kind: "impact", x, y, aim, range: skill.radius * 2.2, arc: 2.4, age: 0, life: 0.5 });
        cam.shake(650, 0.04);
        cam.flash(160, 255, 255, 255);
        this.sparks.explode(40, x + Math.cos(aim) * 30, y + Math.sin(aim) * 30);
        this.addCrater(x + Math.cos(aim) * 26, y + 6 + Math.sin(aim) * 26 * CRATER_FLAT);
        break;
      case "heal":
        this.effects.push({ kind: "heal", x, y: y + 5, aim, range: skill.radius, arc: 0, age: 0, life: 0.8 });
        break;
      case "line":
        this.effects.push({ kind: "line", x, y, aim, range: skill.radius, arc: skill.width ?? 40, age: 0, life: 0.45 });
        cam.shake(250, 0.015);
        break;
      case "chargeslash": {
        // CLEAVE: a wide sword arc as big as our own charge (someone else's is drawn half charged).
        const mine = !!view && view === this.players.get(this.room?.sessionId ?? "");
        const power = chargePower(mine ? this.charge2 : chargeTimeOf(skill) / 2, chargeTimeOf(skill));
        this.effects.push({ kind: "sword", x, y, aim, range: skill.radius * chargeReach(power), arc: skill.width ?? 2.4, age: 0, life: 0.3 });
        this.playSwordSlash(x, y, aim, skill.radius * chargeReach(power));
        cam.shake(100 + power * 50, 0.004 * power);
        break;
      }
      case "chargeshot":
        this.effects.push({ kind: "muzzle", x, y, aim, range: 22, arc: 0, age: 0, life: 0.15 });
        cam.shake(120, 0.006);
        break;
      case "reflect":
      case "harden":
      case "shoulderroll":
        this.effects.push({ kind: "ripple", x, y, aim, range: 26, arc: 0, age: 0, life: 0.3 });
        break;
      case "sprint":
        this.sparks.explode(10, x, y + 4);
        break;
      case "shadowstep":
        // We are already at the end of the dash (or back at the shadow): a dark streak along the cut.
        this.effects.push({ kind: "line", x: x - Math.cos(aim) * skill.radius, y: y - Math.sin(aim) * skill.radius, aim, range: skill.radius, arc: 8, age: 0, through: true, life: 0.25 });
        break;
      case "shuriken":
      case "leafstorm":
      case "boost":
        this.effects.push({ kind: "muzzle", x, y, aim, range: 12, arc: 0, age: 0, life: 0.12 });
        break;
      case "shield":
        cam.flash(100, 255, 240, 170);
        break;
      case "shieldcharge":
        this.effects.push({ kind: "line", x: x - Math.cos(aim) * skill.radius * 0.6, y: y - Math.sin(aim) * skill.radius * 0.6, aim, range: skill.radius * 0.6, arc: skill.width ?? 30, age: 0, through: true, life: 0.3 });
        cam.shake(150, 0.008);
        break;
      case "tree":
      case "empower":
        this.sparks.explode(12, x, y);
        break;
      case "leap":
        cam.shake(200, 0.012);
        this.sparks.explode(24, x, y + 5);
        break;
      case "bluelaser":
        this.effects.push({ kind: "bluelaser", x, y, aim, range: skill.radius, arc: skill.width ?? 14, age: 0, life: 0.4 });
        cam.shake(180, 0.01);
        break;
      case "barrage":
        this.effects.push({ kind: "gatling", x, y, aim, range: skill.radius, arc: skill.width ?? 40, age: 0, life: 0.75 });
        break;
      case "petrify":
      case "iceprison":
      case "switch":
      case "gaia":
      case "rage":
      case "jackbox":
        this.effects.push({ kind: "ripple", x, y, aim, range: 30, arc: 0, age: 0, life: 0.3 });
        break;
      case "error":
        cam.flash(120, 60, 255, 120);
        cam.shake(150, 0.006);
        break;
      case "reap":
      case "cyclone":
        this.effects.push({ kind: "sword", x, y, aim, range: skill.radius, arc: Math.PI * 2, age: 0, life: 0.3 });
        break;
      case "roots":
      case "quake":
      case "roar":
        cam.shake(200, 0.01);
        this.effects.push({ kind: "ripple", x, y, aim, range: skill.radius, arc: 0, age: 0, life: 0.45 });
        break;
      case "axethrow":
      case "sparks":
      case "deathdoor":
        this.effects.push({ kind: "muzzle", x, y, aim, range: 14, arc: 0, age: 0, life: 0.12 });
        break;
      case "wall":
        cam.shake(160, 0.006); // the ground heaves as the wall comes up
        break;
      case "anvil":
      case "meteor":
      case "blizzard":
      case "dive":
        this.sparks.explode(8, x, y);
        break;
      case "flamedash":
        // FLAME DASH: a streak of fire along the dash (just fire, no lightning).
        this.effects.push({ kind: "firestreak", x: x - Math.cos(aim) * skill.radius, y: y - Math.sin(aim) * skill.radius, aim, range: skill.radius, arc: skill.width ?? 28, age: 0, life: 0.4 });
        cam.shake(120, 0.008);
        break;
      case "lancecharge":
        this.effects.push({ kind: "line", x: x - Math.cos(aim) * skill.radius, y: y - Math.sin(aim) * skill.radius, aim, range: skill.radius, arc: skill.width ?? 28, age: 0, through: true, life: 0.3 });
        cam.shake(120, 0.008);
        break;
      case "charge": {
        // MAX SMASH: as big as our own charge (someone else's charge is not known: drawn half charged).
        const mine = !!view && view === this.players.get(this.room?.sessionId ?? "");
        const power = chargePower(mine ? this.charge2 : CHARGE_FULL / 2);
        const reach = chargeReach(power);
        this.effects.push({ kind: "line", x, y, aim, range: skill.radius * reach, arc: (skill.width ?? 40) * reach, age: 0, life: 0.45 });
        cam.shake(150 + power * 60, 0.006 * power);
        break;
      }
      case "slashes":
        this.effects.push({ kind: "slashes", x, y: y + 5, aim, range: skill.radius, arc: 0, age: 0, life: skill.duration ?? 0.8 });
        break;
      case "timestop":
        this.effects.push({ kind: "ripple", x, y, aim, range: 700, arc: 0, age: 0, life: 0.7 });
        cam.shake(120, 0.006);
        break;
      case "domain":
        cam.flash(250, 120, 60, 200);
        break;
      case "mimic":
        this.sparks.explode(16, x, y);
        break;
      case "hurricane":
      case "asgard":
        cam.shake(150, 0.006);
        break;
      case "clone":
        this.sparks.explode(20, x, y);
        break;
      case "rush":
        // We are already at the end of the dash: play the dagger-dash animation back along the path.
        this.playDaggerDash(x - Math.cos(aim) * skill.radius, y - Math.sin(aim) * skill.radius, aim, skill.radius);
        break;
      case "titan":
        break; // the transformation is drawn when the body changes
      case "city":
        cam.shake(400, 0.01);
        this.sparks.explode(30, x, y);
        break;
      case "reality":
        this.effects.push({ kind: "ripple", x, y, aim, range: 900, arc: 0, age: 0, life: 0.9 });
        cam.flash(300, 255, 255, 255);
        cam.shake(200, 0.01);
        break;
      case "swap": // a quick flourish as the weapon changes hands
        this.sparks.explode(6, x, y);
        break;
      case "gatling": {
        const giant = view?.heroId === "joyboygiant";
        this.effects.push({ kind: "gatling", x, y, aim, range: skill.radius, arc: skill.width ?? 40, age: 0, life: skill.duration ?? 1, follow: view, giant });
        cam.shake(150, 0.005);
        if (giant) {
          // RUBBER GIANT: a volley of the user's flying fists (gearfist_0..8) shoots down the lane.
          const n = Math.max(1, Math.round((skill.duration ?? 1) / GEAR_FIST_EVERY));
          this.playGiantFist(x, y - 6, aim, skill.radius, skill.width ?? 40, view);
          this.time.addEvent({
            delay: GEAR_FIST_EVERY * 1000,
            repeat: n - 2,
            callback: () => {
              const b = view?.body.active ? view.body : undefined;
              this.playGiantFist(b ? b.x : x, b ? b.y - 11 : y - 6, aim, skill.radius, skill.width ?? 40, view);
            },
          });
        }
        break;
      }
      case "portal":
        this.effects.push({ kind: "muzzle", x, y, aim, range: 12, arc: 0, age: 0, life: 0.12 });
        break;
      case "missiles":
        this.sparks.explode(14, x, y);
        cam.shake(120, 0.006);
        break;
      case "rewind":
        // TIME MACHINE: the world spins back.
        this.effects.push({ kind: "rewind", x, y, aim, range: 420, arc: 0, age: 0, life: 0.8 });
        cam.flash(250, 140, 190, 255);
        break;
      case "summon":
        this.sparks.explode(24, x, y);
        break;
      case "card":
        this.effects.push({ kind: "muzzle", x, y, aim, range: 10, arc: 0, age: 0, life: 0.1 });
        break;
      case "revive":
        this.effects.push({ kind: "heal", x, y: y + 5, aim, range: 30, arc: 0, age: 0, life: 0.6 });
        break;
      case "cross":
        // DEATH CROSS: a huge red straight with a shockwave where it lands.
        this.effects.push({ kind: "jab", x, y, aim, range: skill.radius, arc: skill.width ?? 26, age: 0, life: 0.3 });
        this.effects.push({ kind: "impact", x: x + Math.cos(aim) * skill.radius * 0.6, y: y + Math.sin(aim) * skill.radius * 0.6, aim, range: skill.radius * 0.8, arc: 1.2, age: 0, life: 0.35 });
        cam.shake(220, 0.016);
        this.sparks.explode(18, x + Math.cos(aim) * skill.radius, y + Math.sin(aim) * skill.radius);
        break;
      case "eyebeam":
        this.effects.push({ kind: "muzzle", x, y: y - 8, aim, range: 6, arc: 0, age: 0, life: 0.15 });
        break;
      case "latch":
        this.effects.push({ kind: "ripple", x, y, aim, range: 30, arc: 0, age: 0, life: 0.3 });
        break;
      case "kick":
        // We already landed: draw the flying kick back along the path.
        this.effects.push({ kind: "kick", x: x - Math.cos(aim) * skill.radius, y: y - Math.sin(aim) * skill.radius, aim, range: skill.radius, arc: skill.width ?? 30, age: 0, through: true, life: 0.4 });
        cam.shake(200, 0.012);
        this.sparks.explode(16, x, y);
        break;
      case "immortal":
        this.effects.push({ kind: "ripple", x, y, aim, range: 60, arc: 0, age: 0, life: 0.4 });
        cam.shake(150, 0.008);
        break;
      case "dashkick":
        this.effects.push({ kind: "ripple", x, y, aim, range: 26, arc: 0, age: 0, life: 0.25 });
        break;
      case "thunderdash":
      case "seventh":
        // We are already at the end of the dash: lightning back along the path.
        this.effects.push({ kind: "thunder", x: x - Math.cos(aim) * skill.radius, y: y - Math.sin(aim) * skill.radius, aim, range: skill.radius, arc: skill.width ?? 26, age: 0, life: skill.kind === "seventh" ? 0.5 : 0.3 });
        cam.shake(skill.kind === "seventh" ? 200 : 100, skill.kind === "seventh" ? 0.012 : 0.006);
        break;
      case "godrush":
        // LIGHTNING DASH: a silver streak back along the lunge, then the spin cut where he landed.
        this.effects.push({ kind: "line", x: x - Math.cos(aim) * skill.radius, y: y - Math.sin(aim) * skill.radius, aim, range: skill.radius, arc: 10, age: 0, through: true, life: 0.3 });
        this.effects.push({ kind: "sword", x, y, aim, range: 66, arc: Math.PI * 2, age: 0, life: 0.3 });
        cam.shake(150, 0.008);
        break;
      case "fan":
        this.effects.push({ kind: "muzzle", x, y, aim, range: 10, arc: 0, age: 0, life: 0.1 });
        break;
      case "invis":
        this.effects.push({ kind: "ripple", x, y, aim, range: 30, arc: 0, age: 0, life: 0.3 });
        break;
      case "bat":
      case "yoyo":
      case "excalibur":
        this.sparks.explode(14, x, y);
        if (skill.kind === "excalibur") cam.flash(120, 200, 230, 255);
        break;
      case "bike":
        cam.shake(120, 0.006);
        this.sparks.explode(10, x, y + 4);
        break;
      case "sacrifice":
        cam.flash(150, 160, 0, 0);
        cam.shake(200, 0.01);
        break;
      case "grab":
        break; // the slam is drawn in the zone
      case "knives":
      case "rubberpunch":
      case "starfinger":
        this.effects.push({ kind: "muzzle", x, y, aim, range: 10, arc: 0, age: 0, life: 0.12 });
        break;
      case "purple":
        // PURPLE BEAM: a huge violet blast straight ahead.
        this.effects.push({ kind: "purple", x, y, aim, range: skill.radius, arc: skill.width ?? 40, age: 0, life: 0.5 });
        cam.shake(300, 0.02);
        cam.flash(120, 160, 60, 255);
        break;
      case "grapple":
        this.effects.push({ kind: "muzzle", x, y, aim, range: 10, arc: 0, age: 0, life: 0.12 });
        break;
      case "trojan":
        this.sparks.explode(10, x + Math.cos(aim) * (skill.width ?? 60), y + Math.sin(aim) * (skill.width ?? 60));
        break;
      case "sticky":
        this.effects.push({ kind: "ripple", x, y, aim, range: 22, arc: 0, age: 0, life: 0.2 });
        break;
      case "spinkick":
        if (view) view.spin = skill.duration ?? 0.45;
        this.effects.push({ kind: "spinkick", x, y: y + 2, aim, range: skill.radius, arc: 0, age: 0, life: skill.duration ?? 0.45, follow: view });
        cam.shake(120, 0.006);
        break;
      case "totem":
        this.effects.push({ kind: "heal", x, y: y + 5, aim, range: 30, arc: 0, age: 0, life: 0.5 });
        break;
      case "eat":
        // SNACK: a quick bite and some HP back.
        this.effects.push({ kind: "heal", x, y: y + 5, aim, range: 22, arc: 0, age: 0, life: 0.4 });
        break;
      case "mitosis":
        this.effects.push({ kind: "ripple", x, y, aim, range: 26, arc: 0, age: 0, life: 0.25 });
        break;
      case "omnitrix":
        break; // the green flash plays when the view swaps to the alien
      case "palm":
        break; // the palm falls in the zone drawing
      case "doves":
        // THE MAGICIAN: a puff of smoke and he is gone.
        this.effects.push({ kind: "ripple", x, y, aim, range: 34, arc: 0, age: 0, life: 0.35 });
        this.sparks.explode(20, x, y);
        break;
      case "biglight":
        // BIG LIGHT: a flashlight beam sweeps out ahead.
        this.effects.push({ kind: "biglight", x, y, aim, range: skill.radius, arc: skill.width ?? 0.6, age: 0, life: 0.5 });
        break;
      case "truck":
        // TRUCK SMASH: the truck falls in the zone drawing.
        this.effects.push({ kind: "ripple", x, y, aim, range: 40, arc: 0, age: 0, life: 0.4 });
        cam.shake(120, 0.006);
        break;
      case "diamond":
        cam.flash(150, 120, 240, 255);
        this.sparks.explode(18, x, y);
        break;
      case "build":
        this.sparks.explode(6, x + Math.cos(aim) * skill.radius, y + Math.sin(aim) * skill.radius);
        break;
    }
  }

  /** Stars circling the heads of stunned monsters and players. */
  private drawStuns(g: Phaser.GameObjects.Graphics) {
    const state = this.room?.state;
    if (!state) return;
    const spin = this.time.now / 150;
    const stars = (x: number, y: number) => {
      for (let i = 0; i < 3; i++) {
        const a = spin + (i * Math.PI * 2) / 3;
        g.fillStyle(0xffe14a, 1).fillRect(Math.round(x + Math.cos(a) * 7) - 1, Math.round(y + Math.sin(a) * 2.5) - 1, 3, 3);
      }
    };
    state.enemies.forEach((e: any, id: string) => {
      const view = this.enemies.get(id);
      if (e.stun > 0 && view) stars(view.sprite.x, view.sprite.y - view.sprite.displayHeight * 0.75 - 3);
    });
    state.players.forEach((p: any, id: string) => {
      const view = this.players.get(id);
      if (p.stun > 0 && !p.dead && view) stars(view.body.x, view.body.y - view.body.displayHeight * 0.85 - 3);
    });
  }

  private drawEffects(dt: number) {
    const g = this.fx;
    g.clear();
    this.effects = this.effects.filter((e) => (e.age += dt) < e.life);
    this.drawStuns(g);
    this.drawCraterAir(g);
    this.drawRoninFx(g, dt);
    this.drawFlowFx(g, dt);
    this.drawFireArrows(g, dt);
    this.drawSpiritFx(g, dt);
    this.drawMeteorAir(g, dt);
    this.drawSphinxAir(g, dt);
    for (const e of this.effects) {
      const t = e.age / e.life;
      if (e.follow?.body.active) {
        e.x = e.follow.body.x;
        e.y = e.follow.body.y - 5;
      }
      if (WALL_CUT_FX.has(e.kind) && !e.through) e.range = this.wallCut(e.x, e.y + 5, e.aim, (e.range0 ??= e.range));
      if (e.kind === "flame") {
        // Flamethrower: a flickering cone of fire.
        for (let i = 0; i < 12; i++) {
          const d = e.range * (0.12 + 0.88 * Math.random());
          const a = e.aim + (Math.random() - 0.5) * e.arc;
          const color = [0xffe14a, 0xff8a1a, 0xe0401a][Math.floor(Math.random() * 3)];
          g.fillStyle(color, 0.85 * (1 - t));
          g.fillCircle(e.x + Math.cos(a) * d, e.y + Math.sin(a) * d, (2 + (d / e.range) * 5) * (1 - t * 0.5));
        }
      } else if (e.kind === "punch") {
        // A punch pushes a gust of wind: streaks rushing forward and a shock ring where the fist lands.
        const r = e.range * (0.6 + 0.4 * t);
        const cos = Math.cos(e.aim);
        const sin = Math.sin(e.aim);
        g.fillStyle(0xffffff, 0.18 * (1 - t));
        g.slice(e.x, e.y, r + 6, e.aim - e.arc / 2, e.aim + e.arc / 2);
        g.fillPath();
        for (let i = -2; i <= 2; i++) {
          const side = (i / 2) * Math.min(e.arc, 1.2) * 0.5;
          const a = e.aim + side;
          const from = e.range * (0.25 + 0.5 * t) - Math.abs(i) * 3;
          const to = from + 10 + 8 * (1 - t);
          g.lineStyle(i === 0 ? 2 : 1, 0xe8f4ff, 0.9 * (1 - t));
          g.lineBetween(e.x + Math.cos(a) * from, e.y + Math.sin(a) * from, e.x + Math.cos(a) * to, e.y + Math.sin(a) * to);
        }
        g.lineStyle(2, 0xffffff, 0.9 * (1 - t));
        g.strokeEllipse(e.x + cos * r, e.y + sin * r, 6 + 14 * t, 10 + 18 * t);
        g.fillStyle(0xffd400, 0.8 * (1 - t));
        g.fillCircle(e.x + cos * r, e.y + sin * r, 4 * (1 - t) + 2);
      } else if (e.kind === "sword") {
        // A wind slash: a filled crescent sweeps across the whole blade, with gusts flying off its edge.
        const start = e.aim - e.arc / 2;
        const sweep = start + e.arc * Math.min(1, t * 1.8);
        const steps = 10;
        const outer: { x: number; y: number }[] = [];
        const inner: { x: number; y: number }[] = [];
        for (let i = 0; i <= steps; i++) {
          const a = start + ((sweep - start) * i) / steps;
          const thick = Math.sin((i / steps) * Math.PI) * 0.45 + 0.1; // thickest in the middle of the swing
          outer.push({ x: e.x + Math.cos(a) * e.range, y: e.y + Math.sin(a) * e.range });
          inner.push({ x: e.x + Math.cos(a) * e.range * (1 - thick), y: e.y + Math.sin(a) * e.range * (1 - thick) });
        }
        g.fillStyle(0xbcd4ff, 0.45 * (1 - t)).fillPoints([...outer, ...inner.reverse()], true);
        g.lineStyle(2, 0xffffff, 1 - t);
        g.beginPath();
        g.arc(e.x, e.y, e.range, start, sweep);
        g.strokePath();
        for (let i = 0; i < 3; i++) {
          const a = start + e.arc * (0.25 + i * 0.25);
          if (a > sweep) break;
          const from = e.range + 2 + 6 * t;
          g.lineStyle(1, 0xe8f4ff, 0.8 * (1 - t));
          g.lineBetween(e.x + Math.cos(a) * from, e.y + Math.sin(a) * from, e.x + Math.cos(a + 0.25) * (from + 10), e.y + Math.sin(a + 0.25) * (from + 10));
        }
      } else if (e.kind === "smash") {
        g.lineStyle(4, 0xffd400, 1 - t);
        g.strokeCircle(e.x, e.y, e.range * t);
        g.lineStyle(2, 0xd42020, 1 - t);
        g.strokeCircle(e.x, e.y, e.range * t * 0.7);
      } else if (e.kind === "bolt") {
        this.drawBolt(g, e.x, e.y, 1 - t);
        g.lineStyle(2, 0x9fd8ff, 1 - t);
        g.strokeCircle(e.x, e.y, e.range * (0.5 + 0.5 * t));
      } else if (e.kind === "storm") {
        g.lineStyle(3, 0x9fd8ff, 1 - t);
        g.strokeCircle(e.x, e.y, e.range * t);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + e.aim;
          this.drawBolt(g, e.x + Math.cos(a) * e.range * 0.6, e.y + Math.sin(a) * e.range * 0.6, 1 - t);
        }
      } else if (e.kind === "blast") {
        g.fillStyle(e.arc > 0 ? 0xff8a1f : 0xf4a6c4, 0.5 * (1 - t));
        g.fillCircle(e.x, e.y, e.range * (0.4 + 0.6 * t));
        g.lineStyle(2, e.arc > 0 ? 0xffd23f : 0xb4a0dc, 1 - t);
        g.strokeCircle(e.x, e.y, e.range * (0.4 + 0.6 * t));
      } else if (e.kind === "impact") {
        // ONE PUNCH: a giant white shockwave cone.
        const r = e.range * (0.3 + 0.7 * t);
        g.fillStyle(0xffffff, 0.7 * (1 - t));
        g.slice(e.x, e.y, r, e.aim - e.arc / 2, e.aim + e.arc / 2);
        g.fillPath();
        g.lineStyle(4, 0xffd400, 1 - t);
        g.beginPath();
        g.arc(e.x, e.y, r, e.aim - e.arc / 2, e.aim + e.arc / 2);
        g.strokePath();
        g.lineStyle(2, 0xd42020, 1 - t);
        g.strokeCircle(e.x, e.y, r * 0.5);
      } else if (e.kind === "heal") {
        g.lineStyle(3, 0x6dff8a, 1 - t);
        g.strokeCircle(e.x, e.y, e.range * Math.min(1, t * 2));
        g.fillStyle(0x6dff8a, 0.15 * (1 - t)).fillCircle(e.x, e.y, e.range * Math.min(1, t * 2));
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + t;
          const px = e.x + Math.cos(a) * e.range * 0.5 * t;
          const py = e.y + Math.sin(a) * e.range * 0.5 * t - 20 * t;
          g.fillStyle(0xb8ffc8, 1 - t).fillRect(px - 3, py - 1, 7, 2).fillRect(px - 1, py - 3, 2, 7);
        }
      } else if (e.kind === "jab") {
        // A straight jab: a narrow band shoots out to full reach, with a flash where the fist lands.
        const cos = Math.cos(e.aim);
        const sin = Math.sin(e.aim);
        const len = e.range * Math.min(1, t * 5);
        const w = (e.arc / 2) * (1 - t * 0.5);
        const pts = [
          { x: e.x - sin * w, y: e.y + cos * w },
          { x: e.x + cos * len - sin * w, y: e.y + sin * len + cos * w },
          { x: e.x + cos * len + sin * w, y: e.y + sin * len - cos * w },
          { x: e.x + sin * w, y: e.y - cos * w },
        ];
        g.fillStyle(0xffd400, 0.35 * (1 - t)).fillPoints(pts, true);
        g.lineStyle(1, 0xffffff, 0.8 * (1 - t)).strokePoints(pts, true);
        g.fillStyle(0xffffff, 0.9 * (1 - t)).fillCircle(e.x + cos * len, e.y + sin * len, 5 * (1 - t) + 2);
      } else if (e.kind === "thunder") {
        // THUNDER DASH / SEVENTH FORM: a golden band with jagged lightning down the lane.
        const cos = Math.cos(e.aim);
        const sin = Math.sin(e.aim);
        const w = e.arc / 2;
        const pts = [
          { x: e.x - sin * w, y: e.y + cos * w },
          { x: e.x + cos * e.range - sin * w, y: e.y + sin * e.range + cos * w },
          { x: e.x + cos * e.range + sin * w, y: e.y + sin * e.range - cos * w },
          { x: e.x + sin * w, y: e.y - cos * w },
        ];
        g.fillStyle(0xffd400, 0.3 * (1 - t)).fillPoints(pts, true);
        for (const [lw, color] of [[3, 0xffc400], [1, 0xffffff]] as const) {
          for (let k = 0; k < 2; k++) {
            g.lineStyle(lw, color, 1 - t).beginPath();
            g.moveTo(e.x, e.y);
            for (let d = 14; d < e.range; d += 14) {
              const off = (Math.random() - 0.5) * e.arc * 0.8;
              g.lineTo(e.x + cos * d - sin * off, e.y + sin * d + cos * off);
            }
            g.lineTo(e.x + cos * e.range, e.y + sin * e.range);
            g.strokePath();
          }
        }
      } else if (e.kind === "line") {
        // 100% SMASH: a wide blast of green lightning straight ahead.
        const cos = Math.cos(e.aim);
        const sin = Math.sin(e.aim);
        const len = e.range * Math.min(1, t * 4);
        const pts = (w: number) => [
          { x: e.x - sin * w, y: e.y + cos * w },
          { x: e.x + cos * len - sin * w, y: e.y + sin * len + cos * w },
          { x: e.x + cos * len + sin * w, y: e.y + sin * len - cos * w },
          { x: e.x + sin * w, y: e.y - cos * w },
        ];
        const thin = e.arc <= 12; // Thorfinn's dagger rush is a silver streak, not green lightning
        g.fillStyle(thin ? 0xd8dde8 : 0x2fd07a, 0.35 * (1 - t)).fillPoints(pts(e.arc / 2), true);
        g.fillStyle(0xd8ffe8, 0.7 * (1 - t)).fillPoints(pts(e.arc / 6), true);
        g.lineStyle(2, 0x9fffc8, 1 - t);
        for (let k = 0; k < (thin ? 0 : 3); k++) {
          g.beginPath();
          g.moveTo(e.x, e.y);
          for (let d = 20; d <= len; d += 20) {
            const off = (Math.random() - 0.5) * e.arc;
            g.lineTo(e.x + cos * d - sin * off, e.y + sin * d + cos * off);
          }
          g.strokePath();
        }
      } else if (e.kind === "slashes") {
        // DIMENSION SLASH: cuts flicker everywhere around Okita.
        g.lineStyle(2, 0xbcd4ff, 0.9);
        for (let k = 0; k < 5; k++) {
          const a = Math.random() * Math.PI * 2;
          const r = Math.random() * e.range;
          const cx = e.x + Math.cos(a) * r;
          const cy = e.y + Math.sin(a) * r;
          const b = Math.random() * Math.PI;
          g.lineBetween(cx - Math.cos(b) * 18, cy - Math.sin(b) * 18, cx + Math.cos(b) * 18, cy + Math.sin(b) * 18);
        }
        g.lineStyle(1, 0xffffff, 0.5 * (1 - t)).strokeCircle(e.x, e.y, e.range);
      } else if (e.kind === "ripple") {
        g.lineStyle(6, 0xe0e8ff, 0.8 * (1 - t));
        g.strokeCircle(e.x, e.y, e.range * t);
        g.lineStyle(2, 0x6a4aff, 1 - t);
        g.strokeCircle(e.x, e.y, e.range * t * 0.85);
      } else if (e.kind === "gatling") {
        // GATLING PUNCH: a blur of fists all down the lane.
        const cos = Math.cos(e.aim);
        const sin = Math.sin(e.aim);
        const w = e.arc / 2;
        const lane = [
          { x: e.x - sin * w, y: e.y + cos * w },
          { x: e.x + cos * e.range - sin * w, y: e.y + sin * e.range + cos * w },
          { x: e.x + cos * e.range + sin * w, y: e.y + sin * e.range - cos * w },
          { x: e.x + sin * w, y: e.y - cos * w },
        ];
        if (!e.giant) g.fillStyle(0xffd400, 0.12).fillPoints(lane, true);
        for (let k = 0; k < (e.giant ? 0 : 7); k++) {
          const d = 10 + Math.random() * (e.range - 10);
          const off = (Math.random() - 0.5) * e.arc * 0.9;
          const fx = e.x + cos * d - sin * off;
          const fy = e.y + sin * d + cos * off;
          g.lineStyle(2, 0xf6e2c8, 0.5).lineBetween(e.x - sin * off * 0.3, e.y + cos * off * 0.3, fx, fy); // stretchy arm
          g.fillStyle(0xe8a878, 1).fillCircle(fx, fy, 4);
          g.lineStyle(1, 0x1a0f14, 1).strokeCircle(fx, fy, 4);
        }
        if (Math.random() < 0.5) this.sparks.explode(1, e.x + cos * e.range * Math.random(), e.y + sin * e.range * Math.random());
      } else if (e.kind === "kick") {
        // RIDER KICK: a streak of green energy ending in a burst where the foot lands.
        const cos = Math.cos(e.aim);
        const sin = Math.sin(e.aim);
        const ex = e.x + cos * e.range;
        const ey = e.y + sin * e.range;
        g.lineStyle(e.arc * 0.6 * (1 - t), 0x3aff6a, 0.35 * (1 - t)).lineBetween(e.x, e.y, ex, ey);
        g.lineStyle(4, 0xe02a3a, 1 - t).lineBetween(e.x + cos * e.range * 0.3, e.y + sin * e.range * 0.3, ex, ey);
        g.lineStyle(2, 0xffffff, 1 - t).lineBetween(e.x + cos * e.range * 0.5, e.y + sin * e.range * 0.5, ex, ey);
        g.fillStyle(0xffd400, 0.8 * (1 - t)).fillCircle(ex, ey, 6 + 18 * t);
      } else if (e.kind === "biglight") {
        // A cone of warm light from the flashlight, fading out.
        g.fillStyle(0xfff07a, 0.35 * (1 - t));
        g.slice(e.x, e.y, e.range, e.aim - e.arc, e.aim + e.arc);
        g.fillPath();
        g.fillStyle(0xffffff, 0.3 * (1 - t));
        g.slice(e.x, e.y, e.range * 0.6, e.aim - e.arc * 0.4, e.aim + e.arc * 0.4);
        g.fillPath();
      } else if (e.kind === "firestreak") {
        // FLAME DASH: an orange band of fire with tongues of flame, fading out.
        const cos = Math.cos(e.aim);
        const sin = Math.sin(e.aim);
        const ex = e.x + cos * e.range;
        const ey = e.y + sin * e.range;
        g.lineStyle(e.arc, 0xe8341a, 0.35 * (1 - t)).lineBetween(e.x, e.y, ex, ey);
        g.lineStyle(e.arc * 0.55, 0xff8a1a, 0.6 * (1 - t)).lineBetween(e.x, e.y, ex, ey);
        g.lineStyle(e.arc * 0.2, 0xfff07a, 0.8 * (1 - t)).lineBetween(e.x, e.y, ex, ey);
        for (let i = 0; i < 8; i++) {
          const d = ((i + 0.5) / 8) * e.range;
          const side = (Math.random() - 0.5) * e.arc * 0.6;
          const fx = e.x + cos * d - sin * side;
          const fy = e.y + sin * d + cos * side;
          const h = (6 + Math.random() * 8) * (1 - t);
          g.fillStyle(Math.random() < 0.5 ? 0xff8a1a : 0xffd23f, 1 - t).fillTriangle(fx - 3, fy, fx + 3, fy, fx, fy - h);
        }
      } else if (e.kind === "glitchline") {
        // ERROR: a torn streak of code where the Hacker jumped.
        const cos = Math.cos(e.aim);
        const sin = Math.sin(e.aim);
        for (const [c, off] of [[0x2aff6a, -2], [0xff2a6a, 2], [0xffffff, 0]] as const) {
          const j = (Math.random() - 0.5) * 3;
          g.lineStyle(off === 0 ? 1 : 3, c, 1 - t).lineBetween(e.x - sin * (off + j), e.y + cos * (off + j), e.x + cos * e.range - sin * (off + j), e.y + sin * e.range + cos * (off + j));
        }
        for (let i = 0; i < 6; i++) {
          const d = Math.random() * e.range;
          g.fillStyle(Math.random() < 0.5 ? 0x2aff6a : 0xff2a6a, 1 - t).fillRect(e.x + cos * d - 4, e.y + sin * d + (Math.random() - 0.5) * 10, 3 + Math.random() * 8, 2);
        }
      } else if (e.kind === "bluelaser") {
        // The robot's one-shot plasma laser: a bright blue beam.
        const cos = Math.cos(e.aim);
        const sin = Math.sin(e.aim);
        const ex = e.x + cos * e.range;
        const ey = e.y + sin * e.range;
        const w = e.arc * (t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85);
        g.lineStyle(w + 10, 0x1a6aff, 0.35).lineBetween(e.x, e.y, ex, ey);
        g.lineStyle(w, 0x4ab0ff, 0.85).lineBetween(e.x, e.y, ex, ey);
        g.lineStyle(Math.max(1, w / 3), 0xd8f0ff, 1).lineBetween(e.x, e.y, ex, ey);
        g.fillStyle(0xa0d8ff, 1 - t).fillCircle(e.x + cos * 10, e.y + sin * 10, e.arc * 0.6 * (1 - t));
      } else if (e.kind === "purple") {
        // A thick violet beam that flares, then thins out.
        const cos = Math.cos(e.aim);
        const sin = Math.sin(e.aim);
        const ex = e.x + cos * e.range;
        const ey = e.y + sin * e.range;
        const w = e.arc * (t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85);
        g.lineStyle(w + 10, 0x6a1aff, 0.35).lineBetween(e.x, e.y, ex, ey);
        g.lineStyle(w, 0xa04aff, 0.85).lineBetween(e.x, e.y, ex, ey);
        g.lineStyle(Math.max(1, w / 3), 0xf0d8ff, 1).lineBetween(e.x, e.y, ex, ey);
        g.fillStyle(0xd0a0ff, 1 - t).fillCircle(e.x + cos * 10, e.y + sin * 10, e.arc * 0.6 * (1 - t));
      } else if (e.kind === "spinkick") {
        // SPINNING KICK: the kicking leg's trail whirls around him, ending in a shockwave.
        const turn = t * Math.PI * 4 + e.aim;
        g.lineStyle(6, 0xf6f6f6, 0.35 * (1 - t)).beginPath().arc(e.x, e.y, e.range * 0.75, turn - 1.6, turn).strokePath();
        g.lineStyle(3, 0xe8b48a, 1 - t * 0.5).beginPath().arc(e.x, e.y, e.range * 0.75, turn - 0.7, turn).strokePath();
        g.fillStyle(0xffffff, 1 - t).fillCircle(e.x + Math.cos(turn) * e.range * 0.75, e.y + Math.sin(turn) * e.range * 0.75, 4);
        if (t > 0.6) g.lineStyle(2, 0xffffff, (1 - t) * 2.5).strokeCircle(e.x, e.y, e.range * (0.6 + t * 0.5));
      } else if (e.kind === "tkick") {
        // A quick straight kick: a white streak with a snap at the end.
        const cos = Math.cos(e.aim);
        const sin = Math.sin(e.aim);
        const reach = e.range * Math.min(1, t * 3);
        const ex = e.x + cos * reach;
        const ey = e.y + sin * reach;
        g.lineStyle(e.arc * 0.7, 0xf6f6f6, 0.3 * (1 - t)).lineBetween(e.x, e.y, ex, ey);
        g.lineStyle(3, 0xe8b48a, 1 - t).lineBetween(e.x + cos * reach * 0.4, e.y + sin * reach * 0.4, ex, ey);
        g.lineStyle(1, 0xffffff, 1 - t).strokeCircle(ex, ey, 3 + 8 * t);
      } else if (e.kind === "rewind") {
        // A ring closing back in, with a clock hand spinning backwards.
        g.lineStyle(4, 0x9fd8ff, 0.8 * (1 - t)).strokeCircle(e.x, e.y, e.range * (1 - t));
        g.lineStyle(2, 0xffffff, 1 - t).strokeCircle(e.x, e.y, 26);
        const hand = -t * Math.PI * 6;
        g.lineBetween(e.x, e.y, e.x + Math.cos(hand) * 20, e.y + Math.sin(hand) * 20);
        g.lineBetween(e.x, e.y, e.x + Math.cos(hand / 12) * 13, e.y + Math.sin(hand / 12) * 13);
      } else if (e.kind === "muzzle") {
        g.fillStyle(0xffd23f, 1 - t);
        g.fillCircle(e.x + Math.cos(e.aim) * e.range, e.y + Math.sin(e.aim) * e.range, 4);
      }
    }
  }

  /** A jagged lightning bolt falling from the sky onto (x, y). */
  private drawBolt(g: Phaser.GameObjects.Graphics, x: number, y: number, alpha: number, glow = 0x4aa8ff) {
    for (const [width, color] of [[4, glow], [2, 0xffffff]] as const) {
      g.lineStyle(width, color, alpha);
      g.beginPath();
      let px = x + (Math.random() - 0.5) * 8;
      let py = y - 70;
      g.moveTo(px, py);
      while (py < y) {
        py = Math.min(y, py + 10);
        px = py === y ? x : x + (Math.random() - 0.5) * 12;
        g.lineTo(px, py);
      }
      g.strokePath();
    }
  }

  /** A faint guide showing where your attack will land, so aiming with a thumb is easy. */
  /** MARKED KUNAI: while warps are left, a line to the kunai the next press warps to (the one nearest the aim). */
  private drawKunaiPick(g: Phaser.GameObjects.Graphics, state: any, x: number, y: number): boolean {
    const mine: { x: number; y: number }[] = [];
    state.zones.forEach((z: any) => {
      const parts = String(z.kind).split(":");
      if (parts[0] === "kunai" && parts[2] === this.room!.sessionId) mine.push({ x: z.x, y: z.y });
    });
    if (!mine.length) return false;
    let pick = mine[0];
    let best = Infinity;
    for (const k of mine) {
      let diff = Math.atan2(k.y - y, k.x - x) - this.aim;
      diff = Math.abs(Math.atan2(Math.sin(diff), Math.cos(diff)));
      if (diff < best) [best, pick] = [diff, k];
    }
    for (const k of mine) {
      const chosen = k === pick;
      const d = Math.hypot(k.x - x, k.y - y);
      const ux = (k.x - x) / (d || 1);
      const uy = (k.y - y) / (d || 1);
      // Dashed line: bright to the chosen kunai, faint to the others.
      for (let t = 10; t < d - 6; t += 10) {
        g.lineStyle(chosen ? 2 : 1, 0xffe040, chosen ? 0.9 : 0.25).lineBetween(x + ux * t, y + uy * t, x + ux * Math.min(t + 6, d - 6), y + uy * Math.min(t + 6, d - 6));
      }
      if (chosen) {
        const pulse = 0.5 + 0.5 * Math.sin(this.time.now / 100);
        g.lineStyle(2, 0xffe040, 0.6 + 0.4 * pulse).strokeCircle(k.x, k.y, 13);
      }
    }
    return true;
  }

  private drawAimGuide(state: any) {
    this.chargeLabel?.setVisible(false);
    this.pierceLabel?.setVisible(false);
    const g = this.aimGuide;
    g.clear();
    this.mimicGlow ??= this.add.graphics().setDepth(900);
    this.mimicGlow.clear();
    this.drawFormWheel(undefined, 0, 0);
    const me = state.players.get(this.room!.sessionId);
    if (!me || me.dead) return;
    const hero = heroOf(me.hero);
    const x = this.predicted.x;
    const y = this.predicted.y - 5 * HERO_SCALE;
    const aiming = this.aimingSkill();
    const skill = aiming === 2 ? hero.skill2 : aiming === 1 ? hero.skill : undefined;
    this.guideMap = state.stage === "classic" ? classicMap(state.map ?? 0) : state.stage === "royale" ? ROYALE_MAP : undefined;
    this.drawFormWheel(skill?.kind === "omnitrix" ? me.hero : undefined, x, y);
    if (hero.skill2?.kind === "kunai" && me.mode > 0 && this.drawKunaiPick(g, state, x, y + 5)) return;
    if (skill?.kind === "mimic" || skill?.kind === "eater") {
      this.drawMimicPick(this.mimicGlow, state, skill.radius, skill.kind === "eater");
      return;
    }
    if (skill) {
      this.drawSkillGuide(g, skill, hero.range, x, y);
      if (isChargeSkill(skill) && this.charging2) this.drawChargeGauge(g, x, y);
      return;
    }
    const touch = (this.scene.get("Hud") as HudScene | undefined)?.touch;
    if (touch && !touch.advanced) return; // DEFAULT attack mode aims by itself: no basic-attack guide
    if (hero.attack === "lightning") {
      const tx = x + Math.cos(this.aim) * hero.range;
      const ty = y + 5 + Math.sin(this.aim) * hero.range;
      g.fillStyle(0x9fd8ff, 0.12).fillCircle(tx, ty, hero.aoe);
      g.lineStyle(1, 0x9fd8ff, 0.4).strokeCircle(tx, ty, hero.aoe);
    } else if (hero.attack === "rifle" || hero.attack === "magic" || (hero.gun && me.mode === 1)) {
      // Basic shots: a thin line to where the shot runs out (or hits a wall), with a small arrow tip.
      this.guideRay(g, x, y, this.aim, hero.range, 0xffffff, 0.6, false);
    } else {
      g.fillStyle(0xffffff, 0.1);
      g.slice(x, y, hero.range, this.aim - hero.arc / 2, this.aim + hero.arc / 2);
      g.fillPath();
      g.lineStyle(1, 0xffffff, 0.3);
      g.beginPath();
      g.arc(x, y, hero.range, this.aim - hero.arc / 2, this.aim + hero.arc / 2);
      g.strokePath();
    }
  }

  /** ILLUSION / EATER held: a faint red light falls from the sky onto the hero the aim picks (EATER: allies only). */
  private drawMimicPick(g: Phaser.GameObjects.Graphics, state: any, range: number, alliesOnly = false) {
    const myId = this.room!.sessionId;
    const px = this.predicted.x;
    const py = this.predicted.y;
    let best = Infinity;
    let pick: { x: number; y: number } | undefined;
    state.players.forEach((q: any, qid: string) => {
      if (qid === myId || q.dead || q.owner || q.vanish > 0 || q.domain > 0) return;
      if (alliesOnly && this.rivalOfMe(state, qid)) return;
      const view = this.players.get(qid);
      if (view && !view.body.visible) return;
      if (Math.hypot(q.x - px, q.y - py) > range) return;
      const score = aimPickScore(q.x - px, q.y - py, this.aim);
      if (score === undefined || score >= best) return;
      best = score;
      pick = view ? { x: view.body.x, y: view.body.y } : { x: q.x, y: q.y };
    });
    if (!pick) return;
    const top = this.cameras.main.worldView.y - 20;
    const pulse = 0.75 + 0.25 * Math.sin(this.time.now / 160);
    // The beam: a wide soft glow with a brighter core, narrowing a little as it reaches the ground.
    g.fillStyle(0xff2a2a, 0.1 * pulse).fillTriangle(pick.x - 22, top, pick.x + 22, top, pick.x, pick.y + 2);
    g.fillStyle(0xff2a2a, 0.1 * pulse).fillRect(pick.x - 13, top, 26, pick.y - top);
    g.fillStyle(0xff6060, 0.14 * pulse).fillRect(pick.x - 5, top, 10, pick.y - top);
    g.fillStyle(0xff3a3a, 0.28 * pulse).fillEllipse(pick.x, pick.y, 34, 11);
    g.lineStyle(1, 0xff8080, 0.5 * pulse).strokeEllipse(pick.x, pick.y, 34, 11);
  }

  /** ALIEN TRANSFORM held: the aliens on a wheel around the hero; the one aimed at lights up. */
  private drawFormWheel(hero: string | undefined, x: number, y: number) {
    const forms = hero ? alienForms(hero) : [];
    const picked = hero ? formFromAim(hero, this.aim) : undefined;
    while (this.formIcons.length < forms.length) {
      this.formIcons.push({
        img: this.add.image(0, 0, "hero_omni").setDepth(1200),
        label: this.add.text(0, 0, "", { fontFamily: "monospace", fontSize: "16px", color: "#ffffff" }).setScale(0.4).setOrigin(0.5, 0).setResolution(2).setDepth(1200),
      });
    }
    this.formIcons.forEach((icon, i) => {
      const show = i < forms.length;
      icon.img.setVisible(show);
      icon.label.setVisible(show);
      if (!show) return;
      const a = formAngle(i, forms.length);
      const ix = x + Math.cos(a) * 46;
      const iy = y + Math.sin(a) * 46;
      const on = forms[i] === picked;
      this.aimGuide.fillStyle(on ? 0x3ad13a : 0x000000, on ? 0.45 : 0.35).fillCircle(ix, iy, 15);
      this.aimGuide.lineStyle(on ? 2 : 1, on ? 0x9fff9f : 0xffffff, on ? 1 : 0.4).strokeCircle(ix, iy, 15);
      icon.img.setTexture(`hero_${forms[i]}`).setPosition(ix, iy + 1).setScale(on ? 1.15 : 0.9).setAlpha(on ? 1 : 0.6);
      icon.label.setText(heroOf(forms[i]).name).setPosition(ix, iy + 15).setAlpha(on ? 1 : 0.5);
    });
  }

  /** While a skill is held: where it will land (a lane for straight skills, an area for the rest). */
  /** MAX SMASH: a gauge over the hero's head fills up (green, yellow, red) with the power it will hit with. */
  private drawChargeGauge(g: Phaser.GameObjects.Graphics, x: number, y: number) {
    const share = Math.min(1, this.charge2 / this.chargeFull);
    const w = 34;
    const top = y - 42; // above the name tag
    g.fillStyle(0x1a0f14, 0.9).fillRect(x - w / 2 - 1, top - 1, w + 2, 6);
    const color = share >= 1 ? (Math.floor(performance.now() / 120) % 2 ? 0xffffff : 0xff3a2a) : share > 0.66 ? 0xff3a2a : share > 0.33 ? 0xffd23f : 0x5aff7a;
    g.fillStyle(color, 1).fillRect(x - w / 2, top, w * share, 4);
    for (let i = 1; i < 3; i++) g.fillStyle(0x1a0f14, 1).fillRect(x - w / 2 + (w * i) / 3, top, 1, 4);
    if (!this.chargeLabel) {
      this.chargeLabel = this.add.text(0, 0, "", { fontFamily: "monospace", fontSize: "8px", color: "#ffffff", stroke: "#1a0f14", strokeThickness: 2 }).setOrigin(0.5, 1).setDepth(10000);
    }
    const label = share >= 1 ? "FULL" : `x${chargePower(this.charge2, this.chargeFull).toFixed(1)}`;
    this.chargeLabel.setText(label).setPosition(x, top - 1).setVisible(true);
  }

  private chargeLabel?: Phaser.GameObjects.Text;
  private pierceLabel?: Phaser.GameObjects.Text;

  /** "THROUGH WALLS" at the end of a skill's guide when it goes through walls and rocks (user request 2026-10-11). */
  private showPierce(x: number, y: number) {
    this.pierceLabel ??= this.add
      .text(0, 0, "THROUGH WALLS", { fontFamily: "monospace", fontSize: "16px", color: "#7ae8ff", stroke: "#0a1a24", strokeThickness: 4 })
      .setOrigin(0.5, 1)
      .setResolution(2)
      .setDepth(10000);
    const pulse = 0.75 + 0.25 * Math.sin(this.time.now / 140);
    this.pierceLabel.setScale(0.85 * this.guidePx()).setPosition(x, y - 8 * this.guidePx()).setAlpha(pulse).setVisible(true);
  }
  private mimicGlow?: Phaser.GameObjects.Graphics;
  private seenParry = new Set<string>();
  private enemyHp = new Map<string, number>();
  private popups: { text: Phaser.GameObjects.Text; life: number; vx: number }[] = [];

  /**
   * Play one of the user's hand-drawn effect animations (art/props/<name>_0..N-1.png) once at `x,y`,
   * turned to `angle`, then remove it. Pictures are drawn pointing right; `flip` mirrors them across that line (`flipX` across the other).
   */
  private playFrames(name: string, frames: number, delay: number, x: number, y: number, angle: number, originX: number, originY: number, scale: number, flip: boolean, flipX = false) {
    const img = this.add.image(x, y, `${name}_0`).setOrigin(originX, originY).setRotation(angle);
    img.setScale(scale).setFlipY(flip).setFlipX(flipX).setDepth(955);
    let frame = 0;
    this.time.addEvent({
      delay,
      repeat: frames - 1,
      callback: () => {
        frame++;
        if (frame >= frames) img.destroy();
        else img.setTexture(`${name}_${frame}`);
      },
    });
  }

  /**
   * RUBBER GIANT's FIST BARRAGE: one of the user's flying fists (gearfist_0..8, fist at 75% across the frame)
   * shoots from him down the lane, flicking through its frames, then fades where it lands.
   */
  private playGiantFist(x: number, y: number, aim: number, len: number, width: number, view?: PlayerView) {
    const cos = Math.cos(aim);
    const sin = Math.sin(aim);
    const off = (Math.random() - 0.5) * width * 0.7;
    const sx = x + cos * 8 - sin * off * 0.3;
    const sy = y + sin * 8 + cos * off * 0.3;
    const reach = len * (0.8 + Math.random() * 0.2);
    let frame = Math.floor(Math.random() * GEAR_FIST_FRAMES);
    const img = this.add.image(sx, sy, `gearfist_${frame}`).setOrigin(0.75, 0.5).setRotation(aim).setFlipY(cos < 0);
    img.setScale(GEAR_FIST_SCALE * 0.7).setDepth(955);
    this.tweens.add({ targets: img, x: x + cos * reach - sin * off, y: y + sin * reach + cos * off, scale: GEAR_FIST_SCALE, duration: GEAR_FIST_FLY * 1000, ease: "Quad.easeOut" });
    this.tweens.add({ targets: img, alpha: 0, delay: GEAR_FIST_FLY * 1000, duration: 90, onComplete: () => img.destroy() });
    this.time.addEvent({
      delay: 45,
      repeat: Math.ceil((GEAR_FIST_FLY + 0.09) / 0.045),
      callback: () => {
        if (!img.active) return;
        frame = (frame + 1) % GEAR_FIST_FRAMES;
        img.setTexture(`gearfist_${frame}`);
      },
    });
  }

  /** Play a list of effect frames once (glowing: added on top of what is under them). */
  private playFrameList(keys: string[], delay: number, x: number, y: number, angle: number, originX: number, originY: number, scale: number, flip: boolean, glow = true, depth = 955) {
    const img = this.add.image(x, y, keys[0]).setOrigin(originX, originY).setRotation(angle).setScale(scale).setFlipY(flip).setDepth(depth);
    if (glow) img.setBlendMode(Phaser.BlendModes.ADD);
    let frame = 0;
    this.time.addEvent({
      delay,
      repeat: keys.length - 1,
      callback: () => {
        frame++;
        if (frame >= keys.length) img.destroy();
        else img.setTexture(keys[frame]);
      },
    });
  }

  /** WINTER ICICLES: a star of frost gathers in the sky, the user's icicle drops onto the spot and bursts into ice spikes. */
  private playIcefall(x: number, y: number, r: number, delay: number) {
    const star = this.add.image(x, y - 150, "icestar").setScale((r * 1.6) / 135).setAlpha(0).setDepth(955).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: star, alpha: 0.9, duration: delay * 400, yoyo: true, onComplete: () => star.destroy() });
    const icicle = this.add.image(x, y - 200, "icicle").setOrigin(0.5, 1).setScale((r * 2.4) / 172).setDepth(955).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({
      targets: icicle,
      y,
      duration: delay * 1000,
      ease: "Quad.easeIn",
      onComplete: () => {
        icicle.destroy();
        const spikes = this.add.image(x, y + 4, "icespikes").setOrigin(0.5, 0.85).setScale((r * 0.8) / 165).setDepth(y + 3).setBlendMode(Phaser.BlendModes.ADD);
        this.tweens.add({ targets: spikes, scale: (r * 2.8) / 165, duration: 110, ease: "Back.easeOut" });
        this.tweens.add({ targets: spikes, alpha: 0, delay: 260, duration: 260, onComplete: () => spikes.destroy() });
        const floorIce = this.add.image(x, y, "icefloor").setScale((r * 2.6) / 220).setAlpha(0.8).setDepth(-2).setBlendMode(Phaser.BlendModes.ADD);
        this.tweens.add({ targets: floorIce, alpha: 0, delay: 300, duration: 700, onComplete: () => floorIce.destroy() });
        this.cameras.main.shake(70, 0.002);
      },
    });
  }

  /** DAGGER RUSH, from `x,y` along `aim` for `len`. In the frames the dash starts at (40, 58) and its streak runs 206px. */
  private playDaggerDash(x: number, y: number, aim: number, len: number) {
    this.playFrames("daggerdash", 12, 70, x, y, aim, 40 / 246, 58 / 100, len / 206, Math.cos(aim) < 0);
  }

  /**
   * A sword or knife basic attack: the user's 3-frame swing (art/props/swordslash_N.png) sweeps round in front,
   * from over the top to below. In the frames the hero stands at (40, 60) and the blade reaches 72px to the right.
   */
  private playSwordSlash(x: number, y: number, aim: number, reach: number) {
    this.playFrames("swordslash", 3, 60, x, y, aim, 40 / 114, 60 / 117, reach / 72, Math.cos(aim) < 0);
  }

  /**
   * Frieren's ZOLTRAAK, from the user's sheet (art/props/zoltrak_*.png, all drawn pointing right):
   * a magic circle opens at the staff, the beam shoots out with its ring and arrowhead, a starburst hits
   * the far end, then sparkles and a fading ring are left behind.
   */
  /** PURE LOVE: the user's pink beam shoots out to full length, flickers, fades; a starburst where it ends. */
  /** WAVE CRASH: the user's wave frames grow as the wave runs down the lane, then the crash frames at its end. */
  private playTidalWave(x: number, y: number, aim: number, len: number, width: number) {
    const cos = Math.cos(aim);
    const sin = Math.sin(aim);
    const left = cos < 0; // keep the wave's crest on top when it rolls to the left
    const travel = 300;
    const depth = y + 5; // the water stays behind Poseidon (heroes are drawn at their feet's y)
    const wave = this.add.image(x, y, "poswave_0").setOrigin(1, 0.5).setRotation(aim).setFlipY(left).setDepth(depth);
    const scaleOf = (key: string) => (width * 1.1) / Math.max(40, this.textures.get(key).getSourceImage().height);
    const frames = 6;
    const run = { t: 0 };
    this.tweens.add({
      targets: run,
      t: 1,
      duration: travel,
      onUpdate: () => {
        const f = Math.min(frames - 1, Math.floor(run.t * frames));
        const key = `poswave_${f}`;
        if (wave.texture.key !== key) wave.setTexture(key);
        // The wave's front leads the way; it never pokes out past the end of the lane.
        const d = Math.max(30, len * run.t);
        wave.setPosition(x + cos * d, y + sin * d).setScale(Math.min(scaleOf(key), d / wave.width));
      },
      onComplete: () => {
        wave.destroy();
        const keys = [0, 1, 2, 3, 4, 5, 6].map((i) => `poscrash_${i}`);
        this.playFrameList(keys, 65, x + cos * len * 0.92, y + sin * len * 0.92 + width * 0.3, 0, 0.5, 0.9, (width * 1.2) / 144, false, false, depth);
        this.cameras.main.shake(140, 0.005);
      },
    });
  }

  private playPinkBeam(x: number, y: number, aim: number, len: number, width: number) {
    const add = Phaser.BlendModes.ADD;
    const beam = this.add.image(x, y, "pinkbeam_beam").setOrigin(0, 0.5).setRotation(aim).setDepth(955).setBlendMode(add);
    const sx = len / beam.width;
    const sy = (width * 1.25) / beam.height;
    beam.setScale(sx * 0.15, sy * 0.6);
    this.tweens.add({ targets: beam, scaleX: sx, scaleY: sy, duration: 110, ease: "Quad.easeOut" });
    const head = this.add.image(x, y, "pinkbeam_move").setOrigin(0, 0.5).setRotation(aim).setDepth(956).setBlendMode(add);
    head.setScale((len / head.width) * 0.15, (width * 0.6) / head.height);
    beam.setAlpha(0.85);
    this.tweens.add({ targets: head, scaleX: len / head.width, duration: 110, ease: "Quad.easeOut" });
    let n = 0;
    const flicker = this.time.addEvent({ delay: 60, repeat: 5, callback: () => {
      n++;
      beam.setAlpha(n % 2 ? 0.65 : 0.85);
      head.setTexture(n % 2 ? "pinkbeam_fade" : "pinkbeam_move");
    } });
    this.time.delayedCall(120, () => {
      const hit = this.add.image(x + Math.cos(aim) * len, y + Math.sin(aim) * len, "pinkbeam_hit").setOrigin(0.62, 0.5).setDepth(957).setBlendMode(add);
      hit.setScale(0.4);
      this.tweens.add({ targets: hit, scale: 0.9, alpha: 0, duration: 380, ease: "Quad.easeOut", onComplete: () => hit.destroy() });
      this.cameras.main.shake(110, 0.005);
    });
    this.time.delayedCall(420, () => {
      flicker.remove();
      this.tweens.add({ targets: [beam, head], alpha: 0, scaleY: 0.2, duration: 160, onComplete: () => { beam.destroy(); head.destroy(); } });
    });
  }

  private playZoltrak(x: number, y: number, aim: number, len: number) {
    const cos = Math.cos(aim);
    const sin = Math.sin(aim);
    const flip = cos < 0;
    const at = (d: number) => ({ x: x + cos * d, y: y + sin * d });
    const img = (key: string, d: number, ox: number, oy: number, scale = 1) => {
      const p = at(d);
      return this.add.image(p.x, p.y, key).setOrigin(ox, oy).setRotation(aim).setFlipY(flip).setScale(scale).setDepth(955);
    };
    // 1. The magic circle opens in front of the staff.
    const circle = img("zoltrak_circle", 14, 10 / 21, 19 / 40, 0.2);
    this.tweens.add({ targets: circle, scale: 1.3, duration: 110, ease: "Back.easeOut" });
    // 2. Release: the circle flares and the beam starts.
    this.time.delayedCall(130, () => {
      circle.destroy();
      const release = img("zoltrak_f3", 4, 0, 19 / 38, 1.3);
      this.time.delayedCall(80, () => release.destroy());
    });
    // 3. The beam shoots out to full length, flickering between its two frames.
    this.time.delayedCall(210, () => {
      const beam = img("zoltrak_beam", 6, 0, 16.5 / 34);
      const full = (len - 6) / 127;
      beam.setScale(full * 0.25, 1.3);
      this.tweens.add({ targets: beam, scaleX: full, duration: 110, ease: "Quad.easeOut" });
      let n = 0;
      const flicker = this.time.addEvent({ delay: 55, repeat: 5, callback: () => {
        n++;
        beam.setTexture(n % 2 ? "zoltrak_f5" : "zoltrak_beam");
        beam.setScale(n % 2 ? (len - 6) / 120 : full, 1.3);
      } });
      this.time.delayedCall(330, () => {
        flicker.remove();
        this.tweens.add({ targets: beam, alpha: 0, scaleY: 0.3, duration: 120, onComplete: () => beam.destroy() });
      });
    });
    // 4. Starburst where it hits.
    this.time.delayedCall(320, () => {
      const burst = img("zoltrak_burst", len, 73 / 114, 37 / 77, 0.5);
      this.tweens.add({ targets: burst, scale: 1.15, duration: 120, ease: "Back.easeOut" });
      this.cameras.main.shake(120, 0.006);
      this.time.delayedCall(260, () => {
        burst.destroy();
        // 5. Sparkles and the ring fade away.
        const fade = img("zoltrak_fade", len, 68 / 85, 30 / 58);
        this.tweens.add({ targets: fade, alpha: 0, delay: 250, duration: 450, ease: "Quad.easeIn", onComplete: () => fade.destroy() });
      });
    });
  }

  /** The normal dash: a burst left where the dash began, its point along `angle` and its trail behind. */
  /** A small puff of dust kicked up by a foot landing. */
  private walkDust(x: number, y: number, px: number) {
    for (const dx of [-1, 1]) {
      const puff = this.add.circle(x + dx * px, y, px * 1.2, 0xe8e0d0, 0.7).setDepth(y - 0.2);
      this.tweens.add({ targets: puff, x: puff.x + dx * px * 3, y: y - px * 2, scale: 1.8, alpha: 0, duration: 320, ease: "Quad.easeOut", onComplete: () => puff.destroy() });
    }
  }

  /** How loud something at (x, y) should be: full near the middle of the view, nothing well off screen. */
  private nearness(x: number, y: number): number {
    const v = this.cameras.main.worldView;
    const d = Math.hypot(x - v.centerX, y - v.centerY);
    return Math.max(0, Math.min(1, 1 - (d - Math.max(v.width, v.height) * 0.4) / 400));
  }

  private playDashBurst(x: number, y: number, angle: number) {
    dashSound(this.nearness(x, y));
    // The frames point left with the burst's front at (5, 38); turn them half round to point along the dash.
    this.playFrames("dashburst", 11, 45, x, y, angle + Math.PI, 5 / 100, 38 / 75, 0.55, Math.cos(angle) > 0);
  }

  /** A number pops up and floats away wherever someone takes damage (or heals). */
  private popDamage(x: number, y: number, amount: number, color: string, sign = "") {
    if (amount < 1) return;
    let pop = this.popups.find((q) => q.life <= 0);
    if (!pop) {
      if (this.popups.length >= 40) return;
      const text = this.add.text(0, 0, "", { fontFamily: "monospace", fontSize: "9px", fontStyle: "bold", stroke: "#1a0f14", strokeThickness: 3 }).setOrigin(0.5).setDepth(10001);
      pop = { text, life: 0, vx: 0 };
      this.popups.push(pop);
    }
    const big = amount >= 60;
    pop.text.setText(`${sign}${Math.round(amount)}`).setColor(color).setFontSize(big ? 12 : 9).setPosition(x + (Math.random() - 0.5) * 10, y).setAlpha(1).setVisible(true);
    pop.life = 0.7;
    pop.vx = (Math.random() - 0.5) * 30;
  }

  private tickPopups(dt: number) {
    for (const pop of this.popups) {
      if (pop.life <= 0) continue;
      pop.life -= dt;
      pop.text.x += pop.vx * dt;
      pop.text.y -= 28 * dt;
      pop.text.setAlpha(Math.min(1, pop.life / 0.3));
      if (pop.life <= 0) pop.text.setVisible(false);
    }
  }

  /** Classic 3v3 map while aiming: shots and lanes stop at its walls. */
  private guideMap?: ReturnType<typeof classicMap>;

  /** How far a straight line from x,y along `angle` gets before a wall (the full `len` off the Classic maps). */
  private guideReach(x: number, y: number, angle: number, len: number): { len: number; wall: boolean } {
    const m = this.guideMap;
    if (!m) return { len, wall: false };
    for (let d = 6; d < len; d += 4) {
      if (mapBlocksShot(m, x + Math.cos(angle) * d, y + Math.sin(angle) * d)) return { len: Math.max(0, d - 4), wall: true };
    }
    return { len, wall: false };
  }

  /** An arrow tip at the end of a guide line. */
  private guideArrow(g: Phaser.GameObjects.Graphics, ex: number, ey: number, angle: number, size: number, color: number, alpha: number) {
    size *= this.guidePx();
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const back = { x: ex - c * size, y: ey - s * size };
    const o = this.guidePx() * 1.5; // dark rim
    g.fillStyle(0x1a0f14, 0.5 * alpha).fillTriangle(ex + c * o, ey + s * o, back.x - s * (size * 0.6 + o) - c * o, back.y + c * (size * 0.6 + o) - s * o, back.x + s * (size * 0.6 + o) - c * o, back.y - c * (size * 0.6 + o) - s * o);
    g.fillStyle(color, alpha).fillTriangle(ex, ey, back.x - s * size * 0.6, back.y + c * size * 0.6, back.x + s * size * 0.6, back.y - c * size * 0.6);
  }

  /** A cross where a shot would hit a wall. */
  private guideWallMark(g: Phaser.GameObjects.Graphics, ex: number, ey: number) {
    const k = 5 * this.guidePx();
    g.lineStyle(3 * this.guidePx(), 0xff4a3a, 1).lineBetween(ex - k, ey - k, ex + k, ey + k).lineBetween(ex - k, ey + k, ex + k, ey - k);
  }

  /** How far something fired from x,y along angle gets before the first wall, rock or the ring's ropes. */
  private wallCut(x: number, y: number, angle: number, len: number): number {
    const state = this.room?.state;
    if (!state) return len;
    const area = areaOf(state.stage, state.map ?? 0);
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    for (let d = 6; d < len; d += 4) if (hitsRock(x + c * d, y + s * d, area)) return Math.max(0, d - 4);
    return len;
  }

  /** One screen pixel in world units, so the guides look the same thickness at every zoom. */
  private guidePx(): number {
    return 1 / (this.cameras.main.zoom || 1);
  }

  /** One shot's path: a line (dashes marching outward when `march`) ending in an arrow, cut short by walls. */
  private guideRay(g: Phaser.GameObjects.Graphics, x: number, y: number, angle: number, len: number, color: number, alpha: number, march = true, pierce = false) {
    const reach = pierce ? { len, wall: false } : this.guideReach(x, y, angle, len);
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const px = this.guidePx();
    const start = 10;
    const end = reach.len;
    if (end <= start) return;
    const tip = (march ? 12 : 8) * px;
    // A dark line under the bright one keeps it readable on light floors.
    g.lineStyle((march ? 6 : 4) * px, 0x1a0f14, 0.45 * alpha).lineBetween(x + c * start, y + s * start, x + c * (end - tip * 0.5), y + s * (end - tip * 0.5));
    if (march) {
      const dash = 14 * px;
      const shift = ((this.time.now / 1000) * 60 * px) % dash;
      for (let d = start + shift - dash; d < end - tip; d += dash) {
        const a = Math.max(start, d);
        const b = Math.min(end - tip, d + dash * 0.6);
        if (b > a) g.lineStyle(3 * px, color, alpha).lineBetween(x + c * a, y + s * a, x + c * b, y + s * b);
      }
    } else g.lineStyle(2 * px, color, alpha * 0.8).lineBetween(x + c * start, y + s * start, x + c * (end - tip), y + s * (end - tip));
    this.guideArrow(g, x + c * end, y + s * end, angle, march ? 12 : 8, color, alpha);
    if (reach.wall) this.guideWallMark(g, x + c * end, y + s * end);
  }

  private drawSkillGuide(g: Phaser.GameObjects.Graphics, skill: SkillDef, heroRange: number, x: number, y: number) {
    const cos = Math.cos(this.aim);
    const sin = Math.sin(this.aim);
    const GOLD = 0xffd23f;
    // A straight skill: the lane it sweeps, bright edges, dashes marching the way it goes and an arrow at the end.
    // One that goes through walls and rocks (`pierce`) runs its full length in ice blue, labelled THROUGH WALLS.
    const lane = (len: number, width: number, pierce = PIERCE_KINDS.has(skill.kind)) => {
      const reach = pierce ? { len, wall: false } : this.guideReach(x, y, this.aim, len);
      const GOLD = pierce ? 0x5ad8ff : 0xffd23f;
      const l = reach.len;
      const w = Math.max(width, 3) / 2;
      const pts = [
        { x: x - sin * w, y: y + cos * w },
        { x: x + cos * l - sin * w, y: y + sin * l + cos * w },
        { x: x + cos * l + sin * w, y: y + sin * l - cos * w },
        { x: x + sin * w, y: y - cos * w },
      ];
      const px = this.guidePx();
      g.fillStyle(GOLD, 0.24).fillPoints(pts, true);
      if (width >= 8) {
        g.lineStyle(4 * px, 0x1a0f14, 0.35).strokePoints(pts, true);
        g.lineStyle(2 * px, GOLD, 1).strokePoints(pts, true);
      }
      this.guideRay(g, x, y, this.aim, l, pierce ? 0xaaf0ff : 0xffe14a, 1, true, pierce);
      if (reach.wall) this.guideWallMark(g, x + cos * l, y + sin * l);
      if (pierce) this.showPierce(x + cos * l, y + sin * l - Math.max(width, 3) / 2);
    };
    // A spot it lands on: a ring with a cross-hair in the middle and a line out to it.
    const area = (cx: number, cy: number, r: number) => {
      const pulse = 0.5 + 0.5 * Math.sin(this.time.now / 120);
      const px = this.guidePx();
      g.fillStyle(GOLD, 0.16 + 0.08 * pulse).fillCircle(cx, cy, r);
      g.lineStyle(5 * px, 0x1a0f14, 0.35).strokeCircle(cx, cy, r);
      g.lineStyle(3 * px, GOLD, 1).strokeCircle(cx, cy, r);
      const k = Math.min(8 * px, r * 0.5);
      g.lineStyle(2 * px, 0xfff3b0, 1).lineBetween(cx - k, cy, cx + k, cy).lineBetween(cx, cy - k, cx, cy + k);
    };
    // Several shots at once: one line per shot.
    const rays = (n: number, spread: number, range: number) => {
      for (let i = 0; i < n; i++) this.guideRay(g, x, y, this.aim + (i / (n - 1) - 0.5) * spread, range, 0xffe14a, 1);
    };
    switch (skill.kind) {
      case "combo":
        fxGuide(
          skill,
          this.aim,
          x,
          y,
          lane,
          area,
          (range, arc) => {
            g.fillStyle(GOLD, 0.16).slice(x, y, range, this.aim - arc / 2, this.aim + arc / 2, false).fillPath();
            g.lineStyle(2, GOLD, 0.9).beginPath().arc(x, y, range, this.aim - arc / 2, this.aim + arc / 2).strokePath();
            g.lineStyle(1.5, GOLD, 0.6).lineBetween(x, y, x + Math.cos(this.aim - arc / 2) * range, y + Math.sin(this.aim - arc / 2) * range);
            g.lineBetween(x, y, x + Math.cos(this.aim + arc / 2) * range, y + Math.sin(this.aim + arc / 2) * range);
            this.guideRay(g, x, y, this.aim, range, 0xffe14a, 1);
          },
          rays,
          this.reach,
        );
        break;
      case "wave":
      case "line":
      case "jab":
      case "rush":
        lane(skill.radius, skill.width ?? 16);
        break;
      case "grapple":
        lane(skill.radius, 3);
        break;
      case "purple":
      case "starfinger":
        lane(skill.radius, skill.width ?? 8);
        break;
      case "rubberpunch":
        lane(200, 10);
        break;
      case "trojan":
      case "palm": {
        const w = skill.width ?? 60;
        lane(w, 4);
        area(x + cos * w, y + sin * w, skill.radius);
        break;
      }
      case "frost":
        lane(110, 4);
        area(x + cos * 110, y + sin * 110, skill.radius);
        break;
      case "thunderdash":
      case "seventh":
        lane(skill.radius, skill.width ?? 26);
        break;
      case "chargeslash": {
        const r = skill.radius * chargeReach(chargePower(this.charging2 ? this.charge2 : 0, this.chargeFull));
        const arc = skill.width ?? 2.4;
        g.fillStyle(0xffd23f, 0.14);
        g.slice(x, y, r, this.aim - arc / 2, this.aim + arc / 2);
        g.fillPath();
        g.lineStyle(1, 0xffd23f, 0.7);
        g.beginPath();
        g.arc(x, y, r, this.aim - arc / 2, this.aim + arc / 2);
        g.strokePath();
        break;
      }
      case "chargeshot":
      case "bluelaser":
        lane(skill.radius, skill.kind === "chargeshot" ? 6 : skill.width ?? 14);
        break;
      case "shadowstep":
        lane(skill.radius, skill.width ?? 24);
        break;
      case "shieldcharge": {
        const share = this.charging2 ? Math.min(1, this.charge2 / this.chargeFull) : 0;
        lane(skill.radius * (0.35 + 0.65 * share), skill.width ?? 30);
        break;
      }
      case "shuriken": {
        const n = skill.count ?? 5;
        for (let i = 0; i < n; i++) this.guideRay(g, x, y, this.aim + (i - (n - 1) / 2) * (skill.width ?? 0.2), skill.radius, 0xffe14a, 1);
        break;
      }
      case "shield":
        area(x, y, skill.radius);
        break;
      case "tree":
        area(x + cos * (skill.width ?? 40), y + sin * (skill.width ?? 40), 12);
        break;
      case "leafstorm":
        lane(skill.radius, 22);
        break;
      case "leap": {
        const w = skill.width ?? 170;
        lane(w, 4);
        area(x + cos * w, y + sin * w, skill.radius);
        break;
      }
      case "barrage":
        lane(skill.radius, skill.width ?? 40);
        break;
      case "petrify":
      case "iceprison":
      case "deathdoor":
      case "switch":
        area(x, y, skill.radius); // reaches the nearest foe in range, any way
        break;
      case "error":
        area(x, y, skill.radius);
        break;
      case "reap":
      case "roots":
      case "roar":
      case "quake":
      case "cyclone":
        area(x, y, skill.radius);
        break;
      case "axethrow":
        lane(skill.radius, 14);
        break;
      case "jackbox":
        area(x, y, skill.radius);
        break;
      case "anvil":
      case "meteor":
      case "blizzard":
      case "dive": {
        const w = skill.width ?? 150;
        lane(w, 4);
        area(x + cos * w, y + sin * w, skill.radius);
        break;
      }
      case "sparks": {
        rays(skill.count ?? 7, skill.width ?? 0.9, skill.radius);
        break;
      }
      case "wall": {
        const n = skill.count ?? 5;
        const cx = x + cos * skill.radius;
        const cy = y + sin * skill.radius;
        const half = ((n - 1) / 2) * 16 + 8;
        g.lineStyle(6, 0xffd23f, 0.45).lineBetween(cx + sin * half, cy - cos * half, cx - sin * half, cy + cos * half);
        break;
      }
      case "flamedash":
      case "lancecharge":
        lane(skill.radius, skill.width ?? 30);
        break;
      case "charge": {
        const reach = chargeReach(chargePower(this.charging2 ? this.charge2 : 0));
        lane(skill.radius * reach, (skill.width ?? 40) * reach);
        break;
      }
      case "godrush":
        lane(skill.radius, skill.width ?? 26);
        area(x + cos * skill.radius, y + sin * skill.radius, 66);
        break;
      case "fan": {
        const n = skill.count ?? 5;
        for (let i = 0; i < n; i++) this.guideRay(g, x, y, this.aim + (i - (n - 1) / 2) * (skill.width ?? 0.24), skill.radius, 0xffe14a, 1);
        break;
      }
      case "fireball":
      case "burst":
        lane(heroRange, skill.kind === "fireball" ? 14 : 6);
        break;
      case "onepunch":
        lane(skill.radius * 1.5, skill.radius * 1.4);
        break;
      case "gatling":
        lane(skill.radius, skill.width ?? 40);
        break;
      case "card":
        lane(skill.radius, 8);
        break;
      case "kick":
      case "cross":
      case "eyebeam":
        lane(skill.radius, skill.width ?? 30);
        break;
      case "truck":
        lane(skill.radius, 4);
        area(x + cos * skill.radius, y + sin * skill.radius, 60);
        break;
      case "build":
        lane(skill.radius, 4);
        area(x + cos * skill.radius, y + sin * skill.radius, 10);
        break;
      case "biglight":
        g.fillStyle(0xfff07a, 0.12);
        g.slice(x, y, skill.radius, this.aim - (skill.width ?? 0.6), this.aim + (skill.width ?? 0.6));
        g.fillPath();
        g.lineStyle(1, 0xfff07a, 0.6).beginPath();
        g.arc(x, y, skill.radius, this.aim - (skill.width ?? 0.6), this.aim + (skill.width ?? 0.6));
        g.strokePath();
        break;
      case "dashkick":
      case "sticky":
      case "grab":
      case "latch": {
        // A cone: the nearest target inside it gets bitten (or kicked).
        g.fillStyle(0xe02a3a, 0.12);
        g.slice(x, y, skill.radius, this.aim - 0.7, this.aim + 0.7);
        g.fillPath();
        g.lineStyle(1, 0xe02a3a, 0.6).beginPath();
        g.arc(x, y, skill.radius, this.aim - 0.7, this.aim + 0.7);
        g.strokePath();
        break;
      }
      case "portal":
        lane(skill.radius, 4);
        area(x + cos * skill.radius, y + sin * skill.radius, 16);
        break;
      case "hurricane":
        lane(120, 4);
        area(x + cos * 120, y + sin * 120, skill.radius);
        break;
      default:
        // Skills that hit all around you: show their reach. Nothing is fired (summons, buffs, transforms),
        // so no line out in front.
        if (skill.radius > 0 && skill.radius < 500) area(x, y + 5, skill.radius);
    }
  }

  // ------------------------------------------------------------- enemies

  private syncEnemies(state: any, dt: number) {
    const me = state.players.get(this.room!.sessionId);
    const foresight = !!me && !me.dead && heroOf(me.hero).skill.kind === "passive" && !heroOf(me.hero).noSkills;
    const ahead = foresight ? heroOf(me.hero).skill.duration ?? 0.5 : 0;
    const seen = new Set<string>();
    this.beams.clear();
    state.enemies.forEach((e: any, id: string) => {
      seen.add(id);
      let view = this.enemies.get(id);
      if (!view) {
        const sprite = this.add.image(e.x, e.y, e.kind).setOrigin(0.5, e.kind === "knight" ? 0.9 : e.kind === "cthulhu" ? 0.93 : e.kind === "godknight" ? 0.96 : 0.75).setScale(ENEMY_SCALE[e.kind as EnemyKind]);
        view = { sprite, bar: this.add.graphics(), x: e.x, y: e.y, vx: 0, vy: 0 };
        if (e.kind === "rockwall") view.born = this.time.now; // bursts up out of the ground instead of fading in
        else {
          sprite.setAlpha(0);
          this.tweens.add({ targets: sprite, alpha: 1, duration: 300 });
        }
        this.enemies.set(id, view);
      }
      const s = view.sprite;
      const asHuman = state.reality > 0;
      const etex = asHuman ? "human" : e.kind === "rockwall" ? rockWallLook(e.hp, e.maxHp) : e.kind;
      const knightPose = (e.kind === "knight" || e.kind === "cthulhu") && !asHuman && s.texture.key.startsWith(`${e.kind}_`); // animKnight picks his frame
      if (s.texture.key !== etex && !knightPose) {
        const cracked = e.kind === "rockwall" && s.texture.key.startsWith("rockwall");
        s.setTexture(etex).setScale(asHuman ? 1.2 : ENEMY_SCALE[e.kind as EnemyKind]);
        if (cracked) this.rockChips(s.x, s.y - 6, 4); // a chunk breaks off
        else this.sparks.explode(8, s.x, s.y - 4);
      }
      const at = this.smoothed(`e${id}`, e.x, e.y);
      if (Math.abs(at.x - s.x) > 0.05) s.setFlipX(at.x < s.x);
      if (dt > 0 && !(state.timeStop > 0)) {
        const k = 1 - Math.exp(-dt * 8);
        view.vx += ((at.x - s.x) / dt - view.vx) * k;
        view.vy += ((at.y - s.y) / dt - view.vy) * k;
      }
      s.setPosition(at.x, at.y);
      // BIG LIGHT: enlarged monsters are drawn bigger.
      s.setScale((asHuman ? 1.2 : ENEMY_SCALE[e.kind as EnemyKind]) * (e.big > 0 ? BIG_SCALE : 1));
      if (view.born !== undefined) {
        // STONE WALL: the rock shoots up out of the ground with a little overshoot, then trembles as it is hit.
        const k = Math.min(1, (this.time.now - view.born) / ROCK_RISE_MS);
        const rise = k >= 1 ? 1 : Phaser.Math.Easing.Back.Out(k);
        s.setScale(s.scaleX, s.scaleY * Math.max(0.05, rise));
        if (e.hitFlash > 0) s.x += Math.sin(this.time.now / 18) * 0.8;
      }
      // L's foresight: a ghost shows where this monster will be in half a second.
      if (foresight) {
        if (!view.ghost) view.ghost = this.add.image(s.x, s.y, e.kind).setOrigin(0.5, 0.75).setScale(s.scale).setTint(0xd890ff);
        const gx = Phaser.Math.Clamp(s.x + view.vx * ahead, 0, WORLD_W);
        const gy = Phaser.Math.Clamp(s.y + view.vy * ahead, 0, WORLD_H);
        view.ghost.setPosition(gx, gy).setFlipX(s.flipX).setDepth(gy - 0.5).setAlpha(0.5 + 0.1 * Math.sin(this.time.now / 120)).setVisible(true);
        this.beams.lineStyle(1, 0xd070ff, 0.35).lineBetween(s.x, s.y - 3, gx, gy - 3);
      } else view.ghost?.setVisible(false);
      s.setDepth(s.y);
      if (e.kind === "knight" && !asHuman) this.animKnight(view, e, s, dt);
      if (e.kind === "cthulhu" && !asHuman) this.animCthulhu(view, e, s, dt);
      if (e.kind === "godknight" && !asHuman) s.setFlipX(false).setScale(s.scaleX, s.scaleY * (1 + 0.012 * Math.sin(this.time.now / 600))); // a slow breath
      const was = this.enemyHp.get(id);
      if (was !== undefined && e.hp < was - 0.5) this.popDamage(s.x, s.y - s.displayHeight * 0.7, was - e.hp, "#ffe27a");
      if (this.enemyHp.size > 400) this.enemyHp.clear();
      this.enemyHp.set(id, e.hp);
      if (e.hitFlash > 0) s.setTintFill(0xffffff);
      else if (state.timeStop > 0) s.setTint(0x8a93b8);
      else if (e.beamState === 1 && Math.floor(this.time.now / 80) % 2 === 0) s.setTint(e.kind === "knight" ? 0xd8ff9a : e.kind === "cthulhu" ? 0xb8ffd8 : 0x9fd8ff);
      else s.clearTint();
      if (e.beamState > 0) {
        s.setFlipX(Math.cos(e.beamAngle) < 0);
        if (e.kind === "kingkong") this.drawCharge(s.x, s.y, e.beamAngle, e.beamState);
        else if (e.kind === "swordgod") this.drawSwordGod(s.x, s.y, e.beamAngle, e.beamState, e.move);
        else if (e.kind === "knight") this.drawKnight(view.x, view.y, e.beamAngle, e.beamState, e.move);
        else if (e.kind === "cthulhu") this.drawCthulhu(view.x, view.y, e.beamAngle, e.beamState, e.move, view.cth?.t ?? 0);
        else this.drawBeam(s.x, s.y - 14, e.beamAngle, e.beamState);
      }
      view.x = e.x;
      view.y = e.y;

      const def = ENEMIES[e.kind as EnemyKind];
      const w = Math.max(12, def.radius * 2);
      view.bar.clear();
      if (e.big > 0) view.bar.lineStyle(1, 0xfff07a, 0.6).strokeEllipse(s.x, s.y + 1, def.radius * 2 * BIG_SCALE + 6, def.radius * BIG_SCALE + 3);
      if (e.hp < e.maxHp && !def.block) {
        // (Blocks show no bar: STONE WALL rocks crack instead.)
        view.bar.fillStyle(0x000000, 0.7).fillRect(s.x - w / 2, s.y + 4, w, 2);
        view.bar.fillStyle(0xff5a36, 1).fillRect(s.x - w / 2, s.y + 4, w * (e.hp / e.maxHp), 2);
      }
      view.bar.setDepth(999);
    });

    for (const [id, view] of this.enemies) {
      if (seen.has(id)) continue;
      if (view.cth) {
        // Cthulhu sinks back into the deep.
        this.cthulhuDeath(view.sprite);
        view.bar.destroy();
        this.enemies.delete(id);
        this.tracks.delete(`e${id}`);
        continue;
      }
      if (view.knight) {
        // The Ancient Knight crumbles back into the ground.
        this.knightDeath(view.sprite);
        view.bar.destroy();
        this.enemies.delete(id);
        this.tracks.delete(`e${id}`);
        continue;
      }
      if (view.born !== undefined) {
        // A STONE WALL rock is gone: its "rockbreak" zone draws the crumbling.
        view.sprite.destroy();
        view.bar.destroy();
        this.enemies.delete(id);
        this.tracks.delete(`e${id}`);
        continue;
      }
      const big = !!ENEMIES[view.sprite.texture.key as EnemyKind]?.boss;
      this.sparks.explode(big ? 60 : 14, view.sprite.x, view.sprite.y - 4);
      if (big) this.cameras.main.shake(400, 0.01);
      view.sprite.destroy();
      view.ghost?.destroy();
      view.bar.destroy();
      this.enemies.delete(id);
      this.tracks.delete(`e${id}`);
    }
  }

  /** STONE WALL: little stone chunks that hop off a rock and a puff of dust (cracks and crumbling). */
  private rockChips(x: number, y: number, n: number) {
    const cols = [0x86735a, 0xa8946f, 0x5e4d3a, 0xc4b394];
    for (let i = 0; i < n; i++) {
      const size = 1.5 + Math.random() * 2;
      const chip = this.add.rectangle(x + (Math.random() - 0.5) * 8, y + (Math.random() - 0.5) * 8, size, size, cols[i % cols.length]).setDepth(y + 20);
      const dx = (Math.random() - 0.5) * 30;
      this.tweens.add({ targets: chip, x: chip.x + dx, duration: 420, ease: "Linear" });
      this.tweens.add({ targets: chip, y: chip.y - 6 - Math.random() * 8, duration: 160, ease: "Quad.Out", yoyo: false, onComplete: () => this.tweens.add({ targets: chip, y: y + 10 + Math.random() * 4, alpha: 0, angle: 180, duration: 300, ease: "Quad.In", onComplete: () => chip.destroy() }) });
    }
    const dust = this.add.ellipse(x, y + 8, 10, 4, 0xb8a888, 0.55).setDepth(y + 19);
    this.tweens.add({ targets: dust, scaleX: 2.6, scaleY: 2.2, alpha: 0, duration: 450, ease: "Quad.Out", onComplete: () => dust.destroy() });
  }

  /**
   * The Ancient Knight, drawn from the user's animation sheet (art/props/knight_<pose>_<n>.png, facing right):
   * idle and walk loops, and a pose for each move's wind-up and strike, with the sheet's effects on the hits.
   */
  private animKnight(view: EnemyView, e: any, s: Phaser.GameObjects.Image, dt: number) {
    const K = ANCIENT_KNIGHT;
    const key = `${e.move}:${e.beamState}`;
    const k = (view.knight ??= { key, t: 0, landed: 99 });
    if (k.key !== key) {
      const [was, wasState] = k.key.split(":").map(Number);
      const cos = Math.cos(e.beamAngle);
      const sin = Math.sin(e.beamAngle);
      if (key === "1:2") {
        // The cleave lands: a pillar of green light and rock where the blade hits.
        this.knightFx("kfx_pillar", view.x + cos * K.cleave.length * 0.7, view.y + sin * K.cleave.length * 0.7, 0.98, 1.2, 450, true);
        this.cameras.main.shake(180, 0.008);
      } else if (key === "2:2") this.knightSweep(view.x, view.y, e.beamAngle);
      else if (key === "4:2") this.knightFx("kfx_quake", view.x, view.y + 6, 0.85, 1, 800, false);
      if (was === 3 && wasState === 2) {
        // Landing from the leap: the ground bursts.
        this.knightFx("kfx_burst", view.x, view.y + 8, 0.92, 1.4, 650, true);
        this.knightFx("kfx_quake", view.x, view.y + 8, 0.85, 1, 700, false);
        this.cameras.main.shake(300, 0.016);
        k.landed = 0;
      }
      k.key = key;
      k.t = 0;
    }
    k.t += dt;
    k.landed += dt;
    const moving = Math.hypot(view.vx, view.vy) > 8;
    let tex: string;
    let lift = 0;
    switch (e.move) {
      case 1:
        tex = e.beamState === 1 ? "knight_vs_0" : k.t < 0.1 ? "knight_vs_1" : "knight_vs_2";
        break;
      case 2:
        tex = e.beamState === 1 ? "knight_hs_0" : "knight_hs_1";
        break;
      case 3:
        if (e.beamState === 1) tex = "knight_leap_1";
        else {
          tex = "knight_leap_0";
          lift = Math.sin(Math.PI * Math.min(1, k.t / K.leap.air)) * 70;
        }
        break;
      case 4:
        tex = e.beamState === 1 ? `knight_sum_${Math.min(2, Math.floor((k.t / K.summon.windup) * 3))}` : "knight_sum_3";
        break;
      case 5:
        tex = e.beamState === 1 ? "knight_guard_0" : k.t < 0.1 ? "knight_guard_1" : "knight_guard_2";
        break;
      default:
        if (k.landed < 0.35) tex = "knight_leap_1";
        else if (moving) tex = `knight_walk_${Math.floor(this.time.now / 170) % 3}`;
        else tex = `knight_idle_${Math.floor(this.time.now / 320) % 4}`;
    }
    if (s.texture.key !== tex) s.setTexture(tex);
    if (lift > 0) {
      // In the air: his shadow stays on the ground below.
      this.beams.fillStyle(0x000000, 0.35).fillEllipse(s.x, s.y + 4, 46 * (1 - lift / 140), 14 * (1 - lift / 140));
      s.y -= lift;
      s.setDepth(s.y + lift + 1);
    }
  }

  /** One of the Ancient Knight's effect pictures, rising at `x,y` and fading. */
  private knightFx(key: string, x: number, y: number, originY: number, scale: number, ms: number, rise: boolean) {
    const img = this.add.image(x, y, key).setOrigin(0.5, originY).setScale(scale, rise ? scale * 0.3 : scale).setDepth(y + 2);
    this.tweens.add({ targets: img, scaleY: scale, duration: rise ? 120 : 1, ease: "Back.easeOut" });
    this.tweens.add({ targets: img, alpha: 0, delay: ms * 0.45, duration: ms * 0.55, onComplete: () => img.destroy() });
  }

  /** The Ancient Knight's sideways sweep: a green crescent swinging round in front of him. */
  private knightSweep(x: number, y: number, angle: number) {
    const K = ANCIENT_KNIGHT.sweep;
    const g = this.add.graphics().setDepth(y + 3);
    const arc = { t: 0 };
    this.tweens.add({
      targets: arc,
      t: 1,
      duration: 380,
      onUpdate: () => {
        g.clear();
        const swept = Math.min(1, arc.t * 2.2);
        const a0 = angle - K.arc / 2;
        const a1 = a0 + K.arc * swept;
        const fade = 1 - Math.max(0, arc.t - 0.45) / 0.55;
        for (const [r, w, c, al] of [[K.radius * 0.8, 18, 0x7fae3a, 0.35], [K.radius * 0.8, 9, 0xd8f08a, 0.8], [K.radius * 0.8, 3, 0xfaffe0, 1]] as const) {
          g.lineStyle(w, c, al * fade).beginPath().arc(x, y - 10, r, a0, a1).strokePath();
        }
      },
      onComplete: () => g.destroy(),
    });
    this.cameras.main.shake(120, 0.006);
  }

  /** Warnings while the Ancient Knight winds up: the cleave's lane and the sweep's arc. */
  private drawKnight(x: number, y: number, angle: number, state: number, move: number) {
    if (state !== 1) return;
    const K = ANCIENT_KNIGHT;
    const g = this.beams;
    const pulse = 0.25 + 0.15 * Math.sin(this.time.now / 70);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    if (move === 1) {
      const w = K.cleave.width / 2;
      const len = K.cleave.length;
      const pts = [
        { x: x - sin * w, y: y + cos * w },
        { x: x + cos * len - sin * w, y: y + sin * len + cos * w },
        { x: x + cos * len + sin * w, y: y + sin * len - cos * w },
        { x: x + sin * w, y: y - cos * w },
      ];
      g.fillStyle(0xff3a2a, pulse).fillPoints(pts, true);
      g.lineStyle(2, 0xffd060, 0.8).strokePoints(pts, true);
    } else if (move === 2) {
      g.fillStyle(0xff3a2a, pulse).slice(x, y, K.sweep.radius, angle - K.sweep.arc / 2, angle + K.sweep.arc / 2).fillPath();
      g.lineStyle(2, 0xffd060, 0.8).beginPath().arc(x, y, K.sweep.radius, angle - K.sweep.arc / 2, angle + K.sweep.arc / 2).strokePath();
    } else if (move === 4) {
      g.lineStyle(2, 0x9adf5a, pulse * 2).strokeCircle(x, y, 40 + 10 * Math.sin(this.time.now / 90));
    }
  }

  /** The Ancient Knight falls: the sheet's five collapse frames, then the rubble fades. */
  private knightDeath(s: Phaser.GameObjects.Image) {
    let frame = 0;
    s.clearTint().setTexture("knight_die_0");
    this.cameras.main.shake(500, 0.012);
    this.time.addEvent({
      delay: 170,
      repeat: 4,
      callback: () => {
        frame++;
        if (frame <= 4) s.setTexture(`knight_die_${frame}`);
        if (frame === 4) this.tweens.add({ targets: s, alpha: 0, delay: 900, duration: 900, onComplete: () => s.destroy() });
      },
    });
  }

  /**
   * Cthulhu, drawn from the user's sheets (art/props/cthulhu_<pose>_<n>.png, facing right): a breathing idle,
   * and a pose for each move's wind-up and strike, with the sheet's effects where they land.
   */
  private animCthulhu(view: EnemyView, e: any, s: Phaser.GameObjects.Image, dt: number) {
    const K = CTHULHU;
    const key = `${e.move}:${e.beamState}`;
    const c = (view.cth ??= { key, t: 0, landed: 99 });
    if (c.key !== key) {
      const [was, wasState] = c.key.split(":").map(Number);
      const cos = Math.cos(e.beamAngle);
      const sin = Math.sin(e.beamAngle);
      if (key === "1:2") {
        // The tentacles crack down: spikes burst where they land.
        this.knightFx("cthulhu_fx_spikes", view.x + cos * K.lash.length * 0.75, view.y + sin * K.lash.length * 0.75, 0.95, 0.45, 500, true);
        this.cameras.main.shake(160, 0.008);
      } else if (key === "2:2") this.cameras.main.shake(K.beam.active * 1000, 0.006);
      else if (key === "7:2") {
        this.knightFx("cthulhu_fx_mad", view.x, view.y + 8, 0.93, 1.1, 900, true);
        this.cameras.main.flash(250, 60, 255, 140);
        this.cameras.main.shake(500, 0.02);
      } else if (key === "6:2") this.cameras.main.shake(150, 0.005);
      if (was === 4 && wasState === 2) {
        // Landing from the leap: the ground erupts in spikes and rock.
        this.knightFx("cthulhu_fx_spikes", view.x, view.y + 8, 0.95, 1, 700, true);
        this.cameras.main.shake(320, 0.018);
        c.landed = 0;
      }
      c.key = key;
      c.t = 0;
    }
    c.t += dt;
    c.landed += dt;
    let tex: string;
    let lift = 0;
    const step = (frames: number, each: number) => Math.min(frames - 1, Math.floor(c.t / each));
    switch (e.move) {
      case 1:
        tex = e.beamState === 1 ? "cthulhu_lash_0" : `cthulhu_lash_${1 + step(2, 0.12)}`;
        break;
      case 2:
        tex = e.beamState === 1 ? (c.t < K.beam.windup * 0.5 ? "cthulhu_beam_0" : "cthulhu_beam_1") : "cthulhu_beam_2";
        break;
      case 3:
        tex = e.beamState === 1 ? "cthulhu_wave_0" : "cthulhu_wave_1";
        break;
      case 4:
        if (e.beamState === 1) tex = "cthulhu_leap_0";
        else {
          tex = "cthulhu_leap_1";
          lift = Math.sin(Math.PI * Math.min(1, c.t / K.leap.air)) * 90;
        }
        break;
      case 5:
        tex = e.beamState === 1 ? "cthulhu_sigil_0" : "cthulhu_sigil_1";
        break;
      case 6:
        tex = "cthulhu_gas_0";
        break;
      case 7:
        tex = e.beamState === 1 ? `cthulhu_mad_${step(3, K.madness.windup / 3)}` : "cthulhu_mad_3";
        break;
      default:
        tex = c.landed < 0.4 ? "cthulhu_leap_2" : "cthulhu_idle";
    }
    if (s.texture.key !== tex) {
      s.setTexture(tex);
      const o = CTH_ORIGIN[tex.slice(8)] ?? [0.5, 0.94];
      s.setOrigin(o[0], o[1]);
    }
    // Slow breathing while he waits.
    if (e.move === 0) s.setScale(s.scaleX, s.scaleY * (1 + 0.015 * Math.sin(this.time.now / 500)));
    if (lift > 0) {
      this.beams.fillStyle(0x000000, 0.4).fillEllipse(s.x, s.y + 4, 70 * (1 - lift / 180), 20 * (1 - lift / 180));
      s.y -= lift;
      s.setDepth(s.y + lift + 1);
    }
  }

  /** Cthulhu's warnings while he winds up, and his beam while it burns. */
  private drawCthulhu(x: number, y: number, angle: number, state: number, move: number, t: number) {
    const K = CTHULHU;
    const g = this.beams;
    const pulse = 0.22 + 0.15 * Math.sin(this.time.now / 70);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const lane = (len: number, width: number, fill: number, alpha: number, edge: number, fromY = y) => {
      const w = width / 2;
      const pts = [
        { x: x - sin * w, y: fromY + cos * w },
        { x: x + cos * len - sin * w, y: fromY + sin * len + cos * w },
        { x: x + cos * len + sin * w, y: fromY + sin * len - cos * w },
        { x: x + sin * w, y: fromY - cos * w },
      ];
      g.fillStyle(fill, alpha).fillPoints(pts, true);
      if (edge >= 0) g.lineStyle(2, edge, 0.85).strokePoints(pts, true);
    };
    if (state === 1) {
      if (move === 1) lane(K.lash.length, K.lash.width, 0xff3a2a, pulse, 0xffd060);
      else if (move === 2) lane(beamReach(x, y, angle, K.beam.length, areaOf("abyss")), K.beam.width, 0x7aff9a, pulse * (0.5 + t), 0x3aff7a);
      else if (move === 3) lane(420, K.wave.width, 0x3ad0ff, pulse, 0x9af0ff);
      else if (move === 7) {
        g.fillStyle(0xff3a2a, pulse).fillCircle(x, y, K.madness.radius);
        g.lineStyle(3, 0x7aff9a, 0.9).strokeCircle(x, y, K.madness.radius * (1 - t / K.madness.windup) + 10);
      } else if (move === 6) g.lineStyle(2, 0x9adf5a, pulse * 2).strokeCircle(x, y - 40, 30 + 8 * Math.sin(this.time.now / 90));
      return;
    }
    if (move === 2) {
      // The eldritch beam, out of the orb in his hand, stopped by the first wall or pillar.
      const len = beamReach(x, y, angle, K.beam.length, areaOf("abyss"));
      const up = 58;
      const flick = 0.85 + 0.15 * Math.sin(this.time.now / 30);
      lane(len, K.beam.width * 1.6 * flick, 0x1aff6a, 0.25, -1, y - up);
      lane(len, K.beam.width * flick, 0x6aff9a, 0.55, -1, y - up);
      lane(len, K.beam.width * 0.4, 0xeaffea, 0.95, -1, y - up);
      g.fillStyle(0xeaffea, 0.9).fillCircle(x + cos * len, y - up + sin * len, 14 * flick);
      g.fillStyle(0x6aff9a, 0.35).fillEllipse(x + cos * len, y + sin * len, 40, 14); // where it scorches the floor
    }
  }

  /** Cthulhu falls: he sinks into the floor, glowing green, and is gone. */
  private cthulhuDeath(s: Phaser.GameObjects.Image) {
    s.clearTint().setTexture("cthulhu_mad_3");
    const o = CTH_ORIGIN.mad_3 ?? [0.5, 0.94];
    s.setOrigin(o[0], o[1]);
    this.cameras.main.shake(900, 0.015);
    this.cameras.main.flash(400, 60, 255, 140);
    this.knightFx("cthulhu_fx_mad", s.x, s.y + 8, 0.93, 1.1, 1400, true);
    this.tweens.add({ targets: s, y: s.y + 60, scaleY: s.scaleY * 0.3, alpha: 0, delay: 500, duration: 1800, ease: "Quad.easeIn", onComplete: () => s.destroy() });
  }

  /** King Kong's charge: a flashing warning lane, then dust trailing behind him. */
  private drawCharge(x: number, y: number, angle: number, state: number) {
    const g = this.beams;
    const len = KONG_CHARGE_SPEED * KONG_CHARGE_TIME;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const w = KONG_CHARGE_WIDTH / 2 + 10;
    if (state === 1) {
      const pts = [
        { x: x - sin * w, y: y + cos * w },
        { x: x + cos * len - sin * w, y: y + sin * len + cos * w },
        { x: x + cos * len + sin * w, y: y + sin * len - cos * w },
        { x: x + sin * w, y: y - cos * w },
      ];
      g.fillStyle(0xff3030, 0.15 + 0.15 * Math.sin(this.time.now / 50)).fillPoints(pts, true);
      g.lineStyle(1, 0xff6040, 0.8).strokePoints(pts, true);
      return;
    }
    for (let i = 1; i <= 4; i++) {
      g.fillStyle(0xc8b48a, 0.4 - i * 0.08).fillCircle(x - cos * i * 12 + (Math.random() - 0.5) * 6, y - sin * i * 12, 8 - i);
    }
    if (Math.random() < 0.4) this.cameras.main.shake(60, 0.004);
  }

  /**
   * The Sword God's moves: a red warning while he winds up (where the cut will land),
   * then white sword light as it strikes.
   */
  private drawSwordGod(x: number, y: number, angle: number, state: number, move: number) {
    const g = this.beams;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const pulse = 0.18 + 0.14 * Math.sin(this.time.now / 45);
    y -= 4;
    if (move === 1) {
      // Dash: a straight lane.
      const d = SWORD_GOD.dash;
      const len = d.speed * d.active;
      const w = d.width / 2 + 6;
      if (state === 1) {
        const pts = [
          { x: x - sin * w, y: y + cos * w },
          { x: x + cos * len - sin * w, y: y + sin * len + cos * w },
          { x: x + cos * len + sin * w, y: y + sin * len - cos * w },
          { x: x + sin * w, y: y - cos * w },
        ];
        g.fillStyle(0xff3030, pulse).fillPoints(pts, true);
        g.lineStyle(1, 0xff6040, 0.8).strokePoints(pts, true);
      } else {
        for (let i = 1; i <= 5; i++) g.lineStyle(4 - i * 0.6, 0xffffff, 0.7 - i * 0.12).lineBetween(x - cos * i * 10, y - sin * i * 10, x - cos * (i + 1) * 10, y - sin * (i + 1) * 10);
      }
    } else if (move === 2) {
      // Whirl: everything around him.
      const r = SWORD_GOD.whirl.radius;
      if (state === 1) {
        g.fillStyle(0xff3030, pulse).fillCircle(x, y, r);
        g.lineStyle(1, 0xff6040, 0.8).strokeCircle(x, y, r);
      } else {
        const spin = this.time.now / 40;
        g.lineStyle(4, 0xbcd4ff, 0.8).beginPath().arc(x, y, r - 4, spin, spin + 2.6).strokePath();
        g.lineStyle(2, 0xffffff, 1).beginPath().arc(x, y, r - 8, spin + Math.PI, spin + Math.PI + 2.6).strokePath();
      }
    } else if (move === 3 && state === 1) {
      // Waves: the fan the slashes will fly along.
      const w = SWORD_GOD.waves;
      g.lineStyle(2, 0xff4040, 0.35 + pulse);
      for (let i = 0; i < w.count; i++) {
        const a = angle + (i - (w.count - 1) / 2) * w.spread;
        g.lineBetween(x + Math.cos(a) * 12, y + Math.sin(a) * 12, x + Math.cos(a) * 90, y + Math.sin(a) * 90);
      }
    } else if (move === 4) {
      // Flurry: a cone in front of him.
      const f = SWORD_GOD.flurry;
      if (state === 1) {
        const pts = [{ x, y }];
        for (let i = 0; i <= 12; i++) {
          const a = angle - f.arc / 2 + (f.arc * i) / 12;
          pts.push({ x: x + Math.cos(a) * f.range, y: y + Math.sin(a) * f.range });
        }
        g.fillStyle(0xff3030, pulse).fillPoints(pts, true);
        g.lineStyle(1, 0xff6040, 0.8).strokePoints(pts, true);
      } else if (Math.floor(this.time.now / 60) % 2 === 0) {
        g.lineStyle(3, 0xffffff, 0.9).beginPath().arc(x, y, f.range - 6, angle - f.arc / 2, angle + f.arc / 2).strokePath();
      }
    }
  }

  /** Godzilla's atomic beam: a flickering warning line, then a thick glowing beam. */
  private drawBeam(x: number, y: number, angle: number, state: number) {
    const g = this.beams;
    const ex = x + Math.cos(angle) * BEAM_LENGTH;
    const ey = y + Math.sin(angle) * BEAM_LENGTH;
    if (state === 1) {
      g.lineStyle(2, 0xff4040, 0.4 + 0.4 * Math.sin(this.time.now / 40));
      g.lineBetween(x, y, ex, ey);
      return;
    }
    const flicker = 0.85 + 0.15 * Math.sin(this.time.now / 25);
    g.lineStyle(BEAM_WIDTH + 8, 0x2a7fff, 0.35 * flicker).lineBetween(x, y, ex, ey);
    g.lineStyle(BEAM_WIDTH, 0x7fd0ff, 0.85 * flicker).lineBetween(x, y, ex, ey);
    g.lineStyle(BEAM_WIDTH / 3, 0xffffff, flicker).lineBetween(x, y, ex, ey);
    g.fillStyle(0xbfe8ff, 0.9).fillCircle(x, y, BEAM_WIDTH * 0.8 * flicker);
    if (Math.random() < 0.3) this.cameras.main.shake(60, 0.003);
  }

  // ------------------------------------------------------------- bullets

  // --------------------------------------------------------------- zones

  /** Lasting skill areas, plus the stopped-time and domain overlays. */
  /** DEFAULT attack mode: point the held attack at the closest foe in reach (or keep facing the way we walk). */
  private autoAim(touch: { aimAngle: number }) {
    const state = this.room?.state;
    if (!state) return;
    const { x, y } = this.predicted;
    let best = AUTO_AIM_RANGE;
    let angle: number | undefined;
    const consider = (tx: number, ty: number) => {
      const d = Math.hypot(tx - x, ty - y);
      if (d < best) {
        best = d;
        angle = Math.atan2(ty - y, tx - x);
      }
    };
    state.enemies?.forEach((e: any) => {
      if (!e.dead && !ENEMIES[e.kind as EnemyKind]?.block) consider(e.x, e.y);
    });
    if (ringStage(state.stage) && state.phase === "fight") state.players?.forEach((p: any, id: string) => {
      if (!p.dead && this.rivalOfMe(state, id) && !this.goneFromView(state, p, id)) consider(p.x, p.y);
    });
    if (angle !== undefined) touch.aimAngle = angle;
  }

  /** The health bar under a hero: outlined, green for us, blue for friends, red for rivals, with a white strip
   * that drains after each hit so the size of a hit is easy to read. */
  private drawHeroBar(view: PlayerView, x: number, y: number, p: any, side: "me" | "ally" | "foe") {
    const w = p.owner ? 22 : 30;
    const h = p.owner ? 3 : 4;
    const frac = Math.max(0, Math.min(1, p.hp / p.maxHp));
    const trail = (view.hpTrail = frac >= (view.hpTrail ?? 1) ? frac : Math.max(frac, (view.hpTrail ?? 1) - 0.008));
    const color = side === "me" ? 0x3ce060 : side === "ally" ? 0x3aa8ff : 0xff3a4a;
    const g = view.bar;
    const x0 = Math.round(x - w / 2);
    g.fillStyle(0x000000, 0.85).fillRect(x0 - 1, y - 1, w + 2, h + 2);
    g.fillStyle(0x2a1418, 1).fillRect(x0, y, w, h);
    g.fillStyle(0xfff4d0, 1).fillRect(x0, y, w * trail, h);
    g.fillStyle(color, 1).fillRect(x0, y, w * frac, h);
    g.fillStyle(0xffffff, 0.35).fillRect(x0, y, w * frac, 1);
    if (!p.owner && p.maxHp > 0) {
      // a notch every quarter
      g.fillStyle(0x000000, 0.5);
      for (let i = 1; i < 4; i++) g.fillRect(x0 + Math.round((w * i) / 4), y, 1, h);
    }
    if (side === "me") {
      // our dash cooldown, a thin blue strip under the health (2026-10-11, user request)
      const left = Math.max(this.dashCooldown, p.dashCooldown ?? 0);
      const dash = 1 - Math.max(0, Math.min(1, left / DASH_COOLDOWN));
      g.fillStyle(0x000000, 0.85).fillRect(x0 - 1, y + h + 1, w + 2, 4);
      g.fillStyle(0x0c1a33, 1).fillRect(x0, y + h + 2, w, 2);
      g.fillStyle(dash >= 1 ? 0x4ac8ff : 0x2a78d8, 1).fillRect(x0, y + h + 2, w * dash, 2);
    }
  }

  /**
   * One basic-attack swing, t from 0 to 1: a short wind-up away from the target, a fast lunge into it, then back.
   * A punch throws a glowing fist (left and right in turn) with speed lines; a sword swings its blade through the
   * arc with a coloured smear behind it (heroes holding a sword sprite swing that sprite instead).
   */
  private animateMelee(view: PlayerView, body: Phaser.GameObjects.Image, kind: "punch" | "sword" | "kick", p: any, shown: string, walkFrame: number | undefined, aim: number, t: number, k: number) {
    const hero = heroOf(p.hero);
    const cos = Math.cos(aim);
    const sin = Math.sin(aim);
    const side = cos < 0 ? -1 : 1;
    const ease = (v: number) => 1 - (1 - v) * (1 - v);
    // The pose: wind-up, then the hit (held a moment), then standing again. The body stays upright.
    const frame = t < 0.25 ? 0 : t < 0.62 ? 1 : -1;
    const tex = frame >= 0 ? attackPose(this.textures, shown, kind === "sword" ? "atks" : "atkp", frame, walkFrame) : undefined;
    if (tex) {
      if (body.texture.key !== tex) body.setTexture(tex).setOrigin(0.5, walkOriginY(shown));
      body.setFlipX(side < 0).setRotation(0);
    }
    // a small step into the hit (on the move the legs already carry the hero)
    const push = walkFrame !== undefined ? 0 : t < 0.25 ? 0 : t < 0.35 ? ease((t - 0.25) / 0.1) * 2 : t < 0.62 ? 2 : 2 * (1 - ease((t - 0.62) / 0.38));
    body.x += cos * push * k;
    body.y += sin * push * k * 0.6;
    const style = heroFxStyle(p.hero);
    const g = view.bar;
    const hx = body.x;
    const hy = body.y - 7 * k;
    if (kind === "sword") {
      const arc = Math.min(Math.PI * 1.2, Math.max(1.4, hero.arc ?? 1.6));
      const cut = t < 0.25 ? 0 : t < 0.4 ? ease((t - 0.25) / 0.15) : 1;
      // above the head on the wind-up, then down through the arc toward the target
      const from = aim - (arc / 2) * side;
      const blade = t < 0.25 ? from - 0.5 * side * ease(t / 0.25) : from - 0.5 * side * (1 - cut) + arc * side * cut;
      const len = Math.min(28, Math.max(16, (hero.range ?? 30) * 0.45)) * k * 0.6;
      if (cut > 0 && t < 0.75) {
        // the smear the blade leaves behind
        const fade = t < 0.5 ? 0.55 : 0.55 * (1 - (t - 0.5) / 0.25);
        const start = from - 0.5 * side;
        g.fillStyle(style.color, fade * 0.55);
        g.slice(hx, hy, len * 1.05, Math.min(start, blade), Math.max(start, blade), false).fillPath();
        g.fillStyle(0xffffff, fade * 0.5);
        g.slice(hx, hy, len * 1.05, Math.min(blade - 0.35 * side, blade), Math.max(blade - 0.35 * side, blade), false).fillPath();
      }
      if (view.weapon?.visible) {
        view.weapon.setPosition(body.x, body.y - 5 * k).setRotation(blade).setFlipY(side < 0);
      } else {
        const bx = hx + Math.cos(blade) * len;
        const by = hy + Math.sin(blade) * len;
        const gx = hx + Math.cos(blade) * 4 * k;
        const gy = hy + Math.sin(blade) * 4 * k;
        g.lineStyle(4 * k * 0.6, 0x1a1418, 0.9).lineBetween(gx, gy, bx, by);
        g.lineStyle(2 * k * 0.6, 0xe8eef8, 1).lineBetween(gx, gy, bx, by);
        g.lineStyle(1, 0xffffff, 1).lineBetween(gx, gy, bx, by);
        // the guard and the grip
        const px = -Math.sin(blade) * 3 * k * 0.6;
        const py = Math.cos(blade) * 3 * k * 0.6;
        g.lineStyle(2 * k * 0.6, 0xc89a3a, 1).lineBetween(gx - px, gy - py, gx + px, gy + py);
        g.lineStyle(2 * k * 0.6, 0x5a3a22, 1).lineBetween(hx, hy, gx, gy);
      }
      return;
    }
    // The arm itself shoots out in the pose; in front of it go a smear, speed lines and a burst where it lands.
    if (t < 0.25 || t > 0.62) return;
    const hit = ease(Math.min(1, (t - 0.25) / 0.1));
    const fade = t < 0.45 ? 1 : 1 - (t - 0.45) / 0.17;
    const fy = kind === "kick" ? body.y - 2 * k : hy + 1 * k;
    const tipD = 9 * k * 0.6; // about where the stretched arm ends
    const reach = (9 + 9 * hit) * k * 0.6;
    const tx = hx + cos * tipD;
    const ty = fy + sin * tipD;
    const fx = hx + cos * reach;
    const fyy = fy + sin * reach;
    const w = 2.6 * k * 0.6;
    // smear from the arm's end to the impact
    g.fillStyle(style.color, 0.55 * fade).fillTriangle(tx - sin * w, ty + cos * w, tx + sin * w, ty - cos * w, fx + cos * w * 2, fyy + sin * w * 2);
    g.fillStyle(0xffffff, 0.7 * fade).fillTriangle(tx - sin * w * 0.4, ty + cos * w * 0.4, tx + sin * w * 0.4, ty - cos * w * 0.4, fx + cos * w * 1.6, fyy + sin * w * 1.6);
    // speed lines
    for (let i = -1; i <= 1; i += 2) {
      const lx = tx - sin * i * 4 * k * 0.6;
      const ly = ty + cos * i * 4 * k * 0.6;
      g.lineStyle(1.5, 0xffffff, 0.7 * fade).lineBetween(lx, ly, lx + cos * reach * 0.6, ly + sin * reach * 0.6);
    }
    // the burst where it lands, strongest on the held hit pose
    const r = 3 * k * 0.6;
    g.fillStyle(style.color, 0.4 * fade).fillCircle(fx, fyy, r * 2.4);
    g.fillStyle(style.core, 0.8 * fade).fillCircle(fx, fyy, r * 1.1);
    g.lineStyle(1.5, 0xffffff, 0.9 * fade);
    for (let i = 0; i < 6; i++) {
      const a = aim + ((i - 2.5) / 2.5) * 1.1;
      g.lineBetween(fx + Math.cos(a) * r * 1.6, fyy + Math.sin(a) * r * 1.6, fx + Math.cos(a) * r * 3, fyy + Math.sin(a) * r * 3);
    }
  }

  /** Is this hero on the other side from us (as the server's isFoe sees it)? */
  private rivalOfMe(state: any, id: string): boolean {
    const myId = this.room!.sessionId;
    const root = state.players.get(id)?.owner || id;
    if (root === myId) return false;
    if (state.stage === "pve") return (root === "bot") !== (myId === "bot");
    if (state.stage === "classic") return (state.players.get(root)?.team ?? 0) !== (state.players.get(myId)?.team ?? -1);
    return true;
  }

  /** Off our screen right now: swallowed or inside a foe, behind a domain wall, or in someone else's fog. */
  private goneFromView(state: any, p: any, id: string): boolean {
    if (p.dead) return false;
    const myId = this.room!.sessionId;
    const me = state.players.get(myId);
    const root = p.owner || id;
    if (p.vanish > 0) return true;
    const mine = me?.domain > 0;
    if (mine && id !== myId && root !== me.link) return true;
    if (!mine && p.domain > 0) return true;
    let fogged = false;
    state.zones?.forEach((z: any) => {
      if (fogged || !z.kind.startsWith("fxf:fog:")) return;
      const owner = z.kind.split(":")[3];
      if (owner !== myId && Math.hypot(p.x - z.x, p.y - z.y) <= z.radius) fogged = true;
    });
    return fogged;
  }

  /** PIANO notes: a music note with its letter (C D E F G). */
  private noteTexture(kind: string): string {
    if (this.textures.exists(kind)) return kind;
    const letter = kind.split(":")[1] ?? "C";
    const colors: Record<string, string> = { C: "#ff6a6a", D: "#ffb04a", E: "#ffe84a", F: "#6aff8a", G: "#6ac8ff" };
    const tex = this.textures.createCanvas(kind, 18, 16);
    if (!tex) return "snipe";
    const ctx = tex.getContext();
    ctx.fillStyle = colors[letter] ?? "#ffffff";
    ctx.strokeStyle = "#101018";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(4, 12, 3.5, 2.6, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(6.5, 2, 1.5, 10);
    ctx.fillRect(6.5, 2, 4, 2);
    ctx.font = "bold 8px monospace";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(letter, 11, 14);
    tex.refresh();
    return kind;
  }

  /** Zones for the 2026-10-06 skills (domains, the piano, kunai, blood, burns, possession). Returns false for any other kind. */
  private drawNewZone(state: any, floor: Phaser.GameObjects.Graphics, sky: Phaser.GameObjects.Graphics, z: any, now: number, fade: number, zid?: string): boolean {
    const kind: string = z.kind;
    if (kind.startsWith("domainx:")) {
      // DOMAIN EXPANSION: only the two inside see it. The floor is the user's picture (art/props/domainfloor.png,
      // 2026-12-13): a ring of red cursed flames round a cracked stone floor, with rocks floating on the rim.
      const me = state.players.get(this.room!.sessionId);
      const inside = me?.domain > 0 && kind.split(":").includes(this.room!.sessionId);
      let img = zid ? this.zoneImages.get(zid) : undefined;
      if (!inside) {
        img?.setVisible(false);
        return true;
      }
      const grow = Math.min(1, 0.3 + (z.maxLife - z.life) * 3);
      // The world outside goes dark. The dark is cut round the picture (not laid under it: on Roblox a
      // full-map shade covered the picture), so a square frame outside it plus a square with a round hole.
      const half = z.radius * DOMAIN_FLOOR_FIT * 0.5 * grow;
      const hole = z.radius * 1.1 * grow;
      const [l, t, rr, b] = [z.x - half, z.y - half, z.x + half, z.y + half];
      floor.fillStyle(0x000000, 0.75);
      floor.fillRect(0, 0, WORLD_W, Math.max(0, t)).fillRect(0, b, WORLD_W, Math.max(0, WORLD_H - b));
      floor.fillRect(0, t, Math.max(0, l), b - t).fillRect(rr, t, Math.max(0, WORLD_W - rr), b - t);
      const ring = [{ x: rr, y: z.y }, { x: rr, y: b }, { x: l, y: b }, { x: l, y: t }, { x: rr, y: t }, { x: rr, y: z.y }];
      for (let i = 0; i <= 32; i++) {
        const a = -(i / 32) * Math.PI * 2;
        ring.push({ x: z.x + Math.cos(a) * hole, y: z.y + Math.sin(a) * hole });
      }
      floor.fillPoints(ring, true);
      if (zid && !img) {
        img = this.add.image(z.x, z.y, "domainfloor").setDepth(-2);
        this.zoneImages.set(zid, img);
      }
      if (img) img.setVisible(true).setPosition(z.x, z.y).setScale(((z.radius * DOMAIN_FLOOR_FIT) / 256) * grow);
      else floor.fillStyle(0x2a0008, 0.95).fillCircle(z.x, z.y, z.radius * grow);
      // The edge he keeps the foe in, flickering, and embers rising off the flames.
      const r = z.radius * grow;
      floor.lineStyle(2, 0xff2030, 0.45 + 0.25 * Math.sin(now / 90)).strokeCircle(z.x, z.y, r);
      for (let i = 0; i < 12; i++) {
        const k = (now / 1400 + i / 12) % 1;
        const a = i * 2.39996;
        const ex = z.x + Math.cos(a) * r * (0.92 + 0.1 * Math.sin(i * 7.1));
        const ey = z.y + Math.sin(a) * r * 0.95 - 22 * k;
        sky.fillStyle(k < 0.5 ? 0xff5a3a : 0xc01020, 0.8 * (1 - k)).fillCircle(ex, ey, 1.4 * (1 - k) + 0.4);
      }
      return true;
    }
    if (kind.startsWith("dslash:")) {
      // Inside CURSED ARENA his punches land as red slashes on the foe, wherever it stands.
      const a = Number(kind.split(":")[1]) || 0;
      const t = 1 - z.life / z.maxLife;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      const fadeOut = 1 - t;
      for (let j = -1; j <= 1; j++) {
        // three parallel cuts, the middle one longest, slashed open quickly then fading
        const len = (j === 0 ? 48 : 34) * Math.min(1, t / 0.2);
        const ox = -sin * j * 8;
        const oy = cos * j * 8;
        const x0 = z.x + ox - cos * len * 0.5;
        const y0 = z.y + oy - sin * len * 0.5;
        const x1 = z.x + ox + cos * len * 0.5;
        const y1 = z.y + oy + sin * len * 0.5;
        // a dark edge so the cut stands out on his red floor, the red cut, and a white-hot middle
        sky.lineStyle(6, 0x1a0004, 0.8 * fadeOut).lineBetween(x0, y0, x1, y1);
        sky.lineStyle(3.5, 0xff1a2a, fadeOut).lineBetween(x0, y0, x1, y1);
        sky.lineStyle(1.5, 0xffe6e6, fadeOut).lineBetween(x0 + cos * len * 0.2, y0 + sin * len * 0.2, x1 - cos * len * 0.2, y1 - sin * len * 0.2);
      }
      // blood-red flecks thrown off the cut
      for (let i = 0; i < 6; i++) {
        const d = 8 + 24 * t * (0.6 + 0.4 * Math.sin(i * 3.7));
        const fa = a + Math.PI / 2 + (i - 2.5) * 0.5;
        sky.fillStyle(i % 2 ? 0xff2030 : 0x8a0010, fadeOut).fillCircle(z.x + Math.cos(fa) * d, z.y + Math.sin(fa) * d, 1.2);
      }
      return true;
    }
    if (kind === "piano") {
      // PIANO: a grand piano, keys and all, with notes rising off it.
      const x = z.x;
      const y = z.y;
      sky.fillStyle(0x101014, fade).fillRoundedRect(x - 16, y - 20, 32, 16, 4);
      sky.fillStyle(0x101014, fade).fillTriangle(x + 4, y - 20, x + 16, y - 20, x + 16, y - 30);
      sky.fillStyle(0xffffff, fade).fillRect(x - 15, y - 8, 30, 5);
      for (let i = 0; i < 7; i++) sky.fillStyle(0x101014, fade).fillRect(x - 13 + i * 4, y - 8, 2, 3);
      sky.fillStyle(0x101014, fade).fillRect(x - 14, y - 4, 2, 6).fillRect(x + 12, y - 4, 2, 6);
      floor.fillStyle(0x000000, 0.25 * fade).fillEllipse(x, y + 2, 34, 8);
      return true;
    }
    if (kind.startsWith("kunai:")) {
      // MARKED KUNAI stuck in the ground or a wall, with its warp mark.
      const a = Number(kind.split(":")[1]) || 0;
      const pulse = 0.5 + 0.5 * Math.sin(now / 120);
      floor.lineStyle(1, 0xffe040, 0.4 + 0.4 * pulse).strokeCircle(z.x, z.y, 9);
      sky.lineStyle(2, 0x404048, 1).lineBetween(z.x - Math.cos(a) * 9, z.y - Math.sin(a) * 9, z.x, z.y);
      sky.fillStyle(0xd8dce8, 1).fillTriangle(z.x, z.y, z.x - Math.cos(a - 0.4) * 5, z.y - Math.sin(a - 0.4) * 5, z.x - Math.cos(a + 0.4) * 5, z.y - Math.sin(a + 0.4) * 5);
      sky.fillStyle(0xffe040, 1).fillCircle(z.x - Math.cos(a) * 10, z.y - Math.sin(a) * 10, 2);
      return true;
    }
    if (kind === "knightmark") {
      // Where the Ancient Knight's leap comes down: a closing ring of warning.
      const left = z.life / z.maxLife;
      floor.fillStyle(0xff3a2a, 0.18 + 0.12 * Math.sin(now / 70)).fillCircle(z.x, z.y, z.radius);
      floor.lineStyle(2, 0xffd060, 0.9).strokeCircle(z.x, z.y, z.radius);
      floor.lineStyle(2, 0xff5a3a, 0.9).strokeCircle(z.x, z.y, z.radius * left);
      return true;
    }
    if (kind === "blood") {
      floor.fillStyle(0x8a0010, 0.8 * fade).fillEllipse(z.x, z.y, 12, 7);
      floor.fillStyle(0xd01020, 0.9 * fade).fillEllipse(z.x - 1, z.y - 1, 6, 3);
      return true;
    }
    if (kind === "ignite") {
      // The red shot's burn, about to flare up.
      for (let i = 0; i < 3; i++) {
        const fx = z.x + (i - 1) * 4;
        const h = 6 + 3 * Math.abs(Math.sin(now / 80 + i));
        sky.fillStyle(0xff5020, 0.9).fillTriangle(fx - 3, z.y - 4, fx + 3, z.y - 4, fx, z.y - 4 - h);
        sky.fillStyle(0xffd040, 0.9).fillTriangle(fx - 1.5, z.y - 4, fx + 1.5, z.y - 4, fx, z.y - 4 - h * 0.5);
      }
      return true;
    }
    if (kind === "possess") {
      // DEATH'S DOOR: a dark shroud hangs over the possessed foe.
      const pulse = 0.5 + 0.5 * Math.sin(now / 140);
      sky.lineStyle(2, 0x6a2a8a, 0.6 + 0.3 * pulse).strokeEllipse(z.x, z.y - 10, 26, 30);
      for (let i = 0; i < 4; i++) {
        const a = now / 300 + (i * Math.PI) / 2;
        sky.fillStyle(0x2a0a3a, 0.8).fillCircle(z.x + Math.cos(a) * 12, z.y - 10 + Math.sin(a) * 14, 3);
      }
      return true;
    }
    return false;
  }

  /** Three-Blade Ronin casts a skill: DEMON CUT (Q) or CYCLONE SLASH (E). */
  private addRoninFx(kind: "demon" | "cyclone", x: number, y: number, aim: number, view?: PlayerView) {
    this.roninFx.push({ kind, x, y, aim, age: 0, follow: view, beats: 0 });
    if (this.roninFx.length > 6) this.roninFx.shift();
    const cam = this.cameras.main;
    cam.shake(kind === "demon" ? 160 : 120, kind === "demon" ? 0.01 : 0.006);
  }

  /** A curved blade of light: thick in the middle, sharp at both ends (ground arc, flattened). */
  private crescent(g: Phaser.GameObjects.Graphics, cx: number, cy: number, r: number, a0: number, sweep: number, thick: number, color: number, alpha: number) {
    if (alpha <= 0.01 || Math.abs(sweep) < 0.05) return;
    const n = 12;
    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i <= n; i++) {
      const a = a0 + (sweep * i) / n;
      pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r * RONIN_FLAT });
    }
    for (let i = n; i >= 0; i--) {
      const k = i / n;
      const a = a0 + sweep * k;
      const rr = r - thick * Math.sin(Math.PI * k);
      pts.push({ x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr * RONIN_FLAT });
    }
    g.fillStyle(color, alpha).fillPoints(pts, true);
  }

  /** A straight slash: a thin sliver from (x0, y0) to (x1, y1), widest a third of the way. */
  private sliver(g: Phaser.GameObjects.Graphics, x0: number, y0: number, x1: number, y1: number, w: number, color: number, alpha: number) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    if (alpha <= 0.01 || len < 1) return;
    const nx = -dy / len;
    const ny = dx / len;
    const n = 8;
    const pts: { x: number; y: number }[] = [];
    for (let side = 1; side >= -1; side -= 2) {
      for (let j = 0; j <= n; j++) {
        const i = side > 0 ? j : n - j;
        const k = i / n;
        const half = w * Math.pow(Math.sin(Math.PI * Math.pow(k, 0.7)), 0.8) * side;
        pts.push({ x: x0 + dx * k + nx * half, y: y0 + dy * k + ny * half });
      }
    }
    g.fillStyle(color, alpha).fillPoints(pts, true);
  }

  /** Three-Blade Ronin's skill slashes, over the heroes. */
  private drawRoninFx(g: Phaser.GameObjects.Graphics, dt: number) {
    this.roninFx = this.roninFx.filter((f) => (f.age += dt) < (f.kind === "demon" ? DEMON_LIFE : CYCLONE_LIFE));
    const cam = this.cameras.main;
    const easeOut = (k: number) => 1 - (1 - Math.min(1, Math.max(0, k))) ** 3;
    for (const f of this.roninFx) {
      const t = f.age;
      const body = f.follow?.body.active ? f.follow.body : undefined;
      if (f.kind === "demon") {
        // The dash is instant: settle the lane from where the hero is drawn (cast at the start, or already at the end).
        if (f.ex === undefined || t < 0.15) {
          const bx = body ? body.x : f.x;
          const by = body ? body.y - 5 : f.y;
          const ahead = (bx - f.x) * Math.cos(f.aim) + (by - f.y) * Math.sin(f.aim);
          if (ahead > 40) [f.sx, f.sy, f.ex, f.ey] = [f.x, f.y, bx, by];
          else [f.sx, f.sy, f.ex, f.ey] = [f.x - Math.cos(f.aim) * DEMON_LEN, f.y - Math.sin(f.aim) * DEMON_LEN, f.x, f.y];
        }
        const sx = f.sx!;
        const sy = f.sy!;
        const ex = f.ex!;
        const ey = f.ey!;
        const nx = -Math.sin(f.aim);
        const ny = Math.cos(f.aim);
        // Three cuts tear down the lane (one per sword), then fade.
        const reveal = easeOut(t / 0.1);
        const fade = t < 0.22 ? 1 : Math.max(0, 1 - (t - 0.22) / 0.35);
        if (fade > 0) {
          const hx = sx + (ex - sx) * reveal;
          const hy = sy + (ey - sy) * reveal;
          this.sliver(g, sx, sy, hx, hy, 16, RONIN_GREEN, 0.14 * fade); // the wind of the dash
          for (let i = -1; i <= 1; i++) {
            const o = i * 8;
            const tx = hx + nx * o * 0.4;
            const ty = hy + ny * o * 0.4;
            this.sliver(g, sx + nx * o, sy + ny * o, tx, ty, 5, RONIN_GREEN, 0.45 * fade);
            this.sliver(g, sx + nx * o, sy + ny * o, tx, ty, 2.2, RONIN_LIGHT, 0.8 * fade);
            this.sliver(g, sx + nx * o, sy + ny * o, tx, ty, 0.9, RONIN_CORE, fade);
          }
          // glittering cut air left behind
          for (let i = 0; i < 10; i++) {
            const k = (i + 0.5) / 10;
            if (k > reveal) break;
            const wob = Math.sin(i * 2.3 + t * 20) * 9;
            g.fillStyle(RONIN_CORE, 0.8 * fade).fillRect(sx + (ex - sx) * k + nx * wob - 1, sy + (ey - sy) * k + ny * wob - 1, 2, 2);
          }
        }
        // Where he lands: a three-sword cross cut, a shock ring and sparks.
        const lt = t - 0.25;
        if (lt >= 0) {
          if (f.beats < 1) {
            f.beats = 1;
            cam.shake(260, 0.016);
            cam.flash(90, 190, 255, 210);
          }
          const cx = body ? body.x : ex;
          const cy = body ? body.y - 5 : ey;
          const offs = [0, 2.1, -2.1];
          for (let j = 0; j < 3; j++) {
            const jt = lt - j * 0.05;
            if (jt < 0 || jt > 0.38) continue;
            const k = jt / 0.38;
            const base = f.aim + offs[j] - 1.7;
            const sweep = 3.4 * easeOut(jt / 0.14);
            const r = 36 + 12 * k;
            this.crescent(g, cx, cy, r + 3, base, sweep, 11, RONIN_GREEN, 0.4 * (1 - k));
            this.crescent(g, cx, cy, r, base, sweep, 6, RONIN_LIGHT, 0.85 * (1 - k));
            this.crescent(g, cx, cy, r - 1, base + sweep * 0.15, sweep * 0.8, 2.5, RONIN_CORE, 1 - k);
          }
          if (lt < 0.45) {
            const k = lt / 0.45;
            g.lineStyle(4 * (1 - k) + 1, RONIN_LIGHT, 0.85 * (1 - k));
            g.strokeEllipse(cx, cy + 5, 70 + 90 * k, (70 + 90 * k) * RONIN_FLAT);
            for (let i = 0; i < 14; i++) {
              const a = (i / 14) * Math.PI * 2 + i * 0.37;
              const d0 = 20 + 60 * easeOut(k);
              const d1 = d0 + 10 * (1 - k) + 4;
              g.lineStyle(2, RONIN_CORE, 0.9 * (1 - k));
              g.lineBetween(cx + Math.cos(a) * d0, cy + Math.sin(a) * d0 * RONIN_FLAT, cx + Math.cos(a) * d1, cy + Math.sin(a) * d1 * RONIN_FLAT);
            }
          }
        }
        continue;
      }
      // CYCLONE SLASH: a tornado of blades round him that drags foes in, then everything flies out.
      const cx = body ? body.x : f.x;
      const cy = body ? body.y - 5 : f.y;
      if (t < 1.2) {
        const grow = easeOut(t / 0.2);
        const end = t > 1.05 ? 1 - (t - 1.05) / 0.15 : 1;
        // the swirling floor
        g.fillStyle(RONIN_GREEN, 0.13 * grow).fillEllipse(cx, cy + 6, 128 * grow, 128 * grow * RONIN_FLAT);
        g.lineStyle(2, RONIN_LIGHT, 0.35 * grow * end).strokeEllipse(cx, cy + 6, 124 * grow, 124 * grow * RONIN_FLAT);
        // wind pulled inward in spirals
        for (let i = 0; i < 14; i++) {
          const ph = (t * 1.9 + i / 14) % 1;
          const r = 72 - 58 * ph;
          const a = (i / 14) * Math.PI * 2 + t * 7 + ph * 2.4;
          const a2 = a - 0.45;
          const r2 = r + 9;
          g.lineStyle(1.5, RONIN_LIGHT, 0.55 * grow * end * Math.sin(Math.PI * ph));
          g.lineBetween(cx + Math.cos(a2) * r2, cy + Math.sin(a2) * r2 * RONIN_FLAT, cx + Math.cos(a) * r, cy + Math.sin(a) * r * RONIN_FLAT);
        }
        // three blades whirling (one per sword), an inner ring turning the other way
        for (let j = 0; j < 3; j++) {
          const a = t * 15 + (j * Math.PI * 2) / 3;
          this.crescent(g, cx, cy, 58 * grow, a, 1.6, 12, RONIN_GREEN, 0.38 * end);
          this.crescent(g, cx, cy, 55 * grow, a + 0.2, 1.3, 6, RONIN_LIGHT, 0.85 * end);
          this.crescent(g, cx, cy, 54 * grow, a + 0.45, 0.9, 2.5, RONIN_CORE, end);
          const b = -t * 11 + (j * Math.PI * 2) / 3 + 1;
          this.crescent(g, cx, cy, 30 * grow, b, -1.3, 7, RONIN_LIGHT, 0.6 * end);
        }
        // a pulse each time the tornado cuts (every 0.3s)
        const pulse = Math.floor(t / 0.3);
        if (pulse + 1 > f.beats) {
          f.beats = pulse + 1;
          cam.shake(90, 0.005);
        }
        const pk = (t % 0.3) / 0.3;
        g.lineStyle(3 * (1 - pk) + 0.5, RONIN_CORE, 0.6 * (1 - pk) * end);
        g.strokeEllipse(cx, cy + 4, (78 - 40 * pk) * grow, (78 - 40 * pk) * grow * RONIN_FLAT);
      } else {
        // the fling: blades burst outward in every direction
        const bt = t - 1.2;
        if (f.beats < 100) {
          f.beats = 100;
          cam.shake(340, 0.022);
          cam.flash(110, 190, 255, 210);
        }
        const k = Math.min(1, bt / 0.5);
        const fade = 1 - k;
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + f.aim + 0.2;
          const d0 = 10 + 30 * easeOut(bt / 0.15);
          const d1 = d0 + 30 + 100 * easeOut(bt / 0.2);
          const x0 = cx + Math.cos(a) * d0;
          const y0 = cy + Math.sin(a) * d0 * RONIN_FLAT;
          const x1 = cx + Math.cos(a) * d1;
          const y1 = cy + Math.sin(a) * d1 * RONIN_FLAT;
          this.sliver(g, x0, y0, x1, y1, 6, RONIN_GREEN, 0.45 * fade);
          this.sliver(g, x0, y0, x1, y1, 2.5, RONIN_LIGHT, 0.85 * fade);
          this.sliver(g, x0, y0, x1, y1, 1, RONIN_CORE, fade);
        }
        for (let j = 0; j < 3; j++) {
          const a = f.aim + (j * Math.PI * 2) / 3 + bt * 6;
          this.crescent(g, cx, cy, 64 + 70 * easeOut(bt / 0.3), a, 2.0, 9, RONIN_LIGHT, 0.75 * fade);
        }
        g.lineStyle(5 * fade + 1, RONIN_LIGHT, 0.9 * fade);
        g.strokeEllipse(cx, cy + 5, 120 + 160 * easeOut(k), (120 + 160 * easeOut(k)) * RONIN_FLAT);
        g.lineStyle(2, RONIN_CORE, 0.8 * fade);
        g.strokeEllipse(cx, cy + 5, 80 + 110 * easeOut(k), (80 + 110 * easeOut(k)) * RONIN_FLAT);
      }
    }
  }

  /** Flowing Blade casts a skill: TIDE ROLL (Q) or DAWN DANCE (E). */
  private addFlowFx(kind: "tide" | "dawn", x: number, y: number, aim: number, view?: PlayerView) {
    if (kind === "dawn") for (const f of this.flowFx) if (f.kind === "dawn" && f.follow === view) f.age = DAWN_LIFE; // a recast replaces the old flames
    this.flowFx.push({ kind, x, y, aim, age: 0, follow: view, beats: 0 });
    if (this.flowFx.length > 8) this.flowFx.shift();
    this.cameras.main.shake(kind === "dawn" ? 180 : 120, kind === "dawn" ? 0.01 : 0.006);
  }

  /** A tongue of fire standing on (x, y): round at the bottom, licking up to a point that sways. Layered deep red to white-hot. */
  private flame(g: Phaser.GameObjects.Graphics, x: number, y: number, h: number, w: number, sway: number, alpha: number) {
    if (alpha <= 0.02 || h < 1) return;
    const layers: [number, number, number][] = [
      [FIRE_DEEP, 1, 0.55],
      [FIRE, 0.78, 0.8],
      [FIRE_MID, 0.56, 0.9],
      [FIRE_LIGHT, 0.34, 0.95],
    ];
    for (const [color, s, a] of layers) {
      const hh = h * s;
      const ww = w * (0.35 + 0.65 * s);
      const pts: { x: number; y: number }[] = [];
      // a teardrop: full and round low down, curling to a thin licking tip
      const body = (k: number) => ww * Math.sin(Math.PI * (0.5 + 0.5 * k)) ** 0.6 * (1 - 0.15 * k);
      const n2 = 7;
      for (let i = 0; i <= n2; i++) {
        const k = i / n2;
        pts.push({ x: x - body(k) + sway * k * k + Math.sin(k * 3.5) * sway * 0.25, y: y - hh * k });
      }
      for (let i = n2 - 1; i >= 0; i--) {
        const k = i / n2;
        pts.push({ x: x + body(k) + sway * k * k + Math.sin(k * 3.5) * sway * 0.25, y: y - hh * k });
      }
      for (let i = 1; i < 4; i++) {
        const b = (i / 4) * Math.PI;
        pts.push({ x: x + Math.cos(b) * ww, y: y + Math.sin(b) * ww * 0.55 });
      }
      g.fillStyle(color, alpha * a).fillPoints(pts, true);
    }
  }

  /**
   * BLAZE SPEAR's burning ground (user 2026-12-13: "make it look like real, pretty fire"): no ring or circle,
   * just scorched earth with glowing coals, a crowd of flickering flame tongues of different sizes that flare
   * up, sway and die down, embers rising off them and thin smoke drifting up, all burning out at the end.
   */
  private drawBlazeField(floor: Phaser.GameObjects.Graphics, sky: Phaser.GameObjects.Graphics, z: any, now: number) {
    const r = z.radius;
    const age = z.maxLife - z.life;
    const life = Math.min(1, age / 0.3) * Math.min(1, z.life / 0.7); // flares up, then burns out
    if (life <= 0.01) return;
    const rnd = (i: number) => {
      const v = Math.sin(i * 127.1 + (z.x | 0) * 0.37 + (z.y | 0) * 0.71) * 43758.5453;
      return v - Math.floor(v);
    };
    const spot = (i: number, spread = 0.85) => {
      const a = rnd(i) * Math.PI * 2;
      const d = Math.sqrt(rnd(i + 31)) * r * spread;
      return { x: z.x + Math.cos(a) * d, y: z.y + Math.sin(a) * d * 0.8 };
    };
    // scorched ground: dark ragged patches (overlapping blotches, so no clean edge)
    for (let i = 0; i < 9; i++) {
      const p = spot(i + 100, 0.7);
      floor.fillStyle(0x1a0c06, 0.32 * life).fillCircle(p.x, p.y, r * (0.22 + 0.18 * rnd(i + 140)));
    }
    // heat glow under the fire, uneven and breathing
    for (let i = 0; i < 6; i++) {
      const p = spot(i + 200, 0.6);
      const breathe = 0.7 + 0.3 * Math.sin(now / 260 + i * 1.7);
      floor.fillStyle(0xff5a10, 0.1 * life * breathe).fillCircle(p.x, p.y, r * (0.25 + 0.15 * rnd(i + 230)));
    }
    // glowing coals
    for (let i = 0; i < 16; i++) {
      const p = spot(i + 300, 0.9);
      const pulse = 0.5 + 0.5 * Math.sin(now / 140 + i * 2.3);
      floor.fillStyle(pulse > 0.6 ? 0xffc040 : 0xff4010, (0.5 + 0.4 * pulse) * life).fillCircle(p.x, p.y, 1 + rnd(i + 330));
    }
    // the flames, back to front so nearer tongues cover farther ones
    const flames: { x: number; y: number; i: number }[] = [];
    for (let i = 0; i < 15; i++) flames.push({ ...spot(i), i });
    flames.sort((a, b) => a.y - b.y);
    for (const f of flames) {
      const i = f.i;
      const big = 0.55 + 0.45 * rnd(i + 50);
      const flick = 0.72 + 0.18 * Math.sin(now / 75 + i * 1.9) + 0.1 * Math.sin(now / 33 + i * 4.1);
      const h = 26 * big * flick * life;
      const w = 6.5 * big * (0.85 + 0.15 * life);
      const sway = Math.sin(now / 170 + i * 2.7) * 3.5 + Math.sin(now / 61 + i) * 1.2;
      this.flame(sky, f.x, f.y, h, w, sway, 0.92 * life);
    }
    // embers rising off the fire, cooling as they go
    for (let i = 0; i < 18; i++) {
      const k = (now / 1100 + rnd(i + 400)) % 1;
      const p = spot(i + 420, 0.8);
      const ex = p.x + Math.sin(k * 6 + i) * 5;
      const ey = p.y - 8 - 34 * k;
      sky.fillStyle(k < 0.35 ? 0xffe070 : k < 0.7 ? 0xff8a1a : 0xc01808, 0.9 * (1 - k) * life).fillCircle(ex, ey, 1.2 * (1 - k) + 0.4);
    }
    // thin smoke drifting up above it all
    for (let i = 0; i < 7; i++) {
      const k = (now / 2200 + rnd(i + 500)) % 1;
      const p = spot(i + 520, 0.6);
      sky.fillStyle(0x3a302c, 0.16 * (1 - k) * life).fillCircle(p.x + Math.sin(k * 4 + i) * 6, p.y - 22 - 40 * k, 5 + 9 * k);
    }
  }

  /** A band of water along the lane from (x0, y0) at `aim`, `d` long, weaving side to side. Drawn as short thick strokes. */
  private waterBand(g: Phaser.GameObjects.Graphics, x0: number, y0: number, aim: number, d: number, phase: number, amp: number, width: number, color: number, alpha: number, segs = 14, freq = 0.055) {
    if (alpha <= 0.02 || d < 2) return;
    const cos = Math.cos(aim);
    const sin = Math.sin(aim);
    let px = 0;
    let py = 0;
    for (let i = 0; i <= segs; i++) {
      const k = i / segs;
      const u = d * k;
      const env = Math.sin(Math.PI * Math.min(1, k * 1.15)) ** 0.6; // thin at both ends
      const off = Math.sin(u * freq + phase) * amp * (0.4 + 0.6 * env);
      const x = x0 + cos * u - sin * off;
      const y = y0 + sin * u + cos * off;
      if (i > 0) g.lineStyle(Math.max(0.6, width * env), color, alpha).lineBetween(px, py, x, y);
      px = x;
      py = y;
    }
  }

  /** Flowing Blade's skill effects, over the heroes. */
  /** Flames burst out where a BLAZE SPEAR lands. */
  private fireBurst(x: number, y: number, n: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 20 + Math.random() * 45;
      this.fireBits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6 - 15, age: 0, life: 0.3 + Math.random() * 0.35, size: 2.5 + Math.random() * 2.5 });
    }
  }

  /**
   * BLAZE SPEAR: the arrow itself (a dark shaft, a white-hot head) wrapped in flickering layers of flame,
   * shedding flame bits that rise, cool from yellow to red and turn to smoke.
   */
  private drawFireArrows(g: Phaser.GameObjects.Graphics, dt: number) {
    const now = this.time.now;
    for (const [, s] of this.bullets) {
      if (!String(s.getData("kind")).startsWith("fxo:firearrow")) continue;
      const a = s.getData("fire") as number;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      for (let i = 0; i < 6; i++) {
        const back = 2 + Math.random() * 12;
        const side = (Math.random() - 0.5) * 5;
        this.fireBits.push({
          x: s.x - cos * back - sin * side,
          y: s.y - sin * back + cos * side,
          vx: -cos * (30 + Math.random() * 40) + (Math.random() - 0.5) * 20,
          vy: -sin * (30 + Math.random() * 40) + (Math.random() - 0.5) * 20 - 18,
          age: 0,
          life: 0.16 + Math.random() * 0.2,
          size: 2 + Math.random() * 2.2,
        });
      }
      // the flame wrapped round the arrow: glow, then orange, yellow and a white core, each flickering
      const flick = (k: number) => 1 + 0.25 * Math.sin(now / 45 + k * 2.3);
      for (let k = 0; k < 6; k++) {
        const u = k * 3.2;
        const px = s.x - cos * u;
        const py = s.y - sin * u - k * 0.6;
        const r = (6.5 - k * 0.8) * flick(k);
        g.fillStyle(0xff3a08, 0.28).fillCircle(px, py, r + 2.5);
        g.fillStyle(0xff7a12, 0.7).fillCircle(px, py, r);
        if (k < 4) g.fillStyle(0xffd040, 0.85).fillCircle(px, py, r * 0.6);
      }
      // the arrow: shaft and white-hot head
      g.lineStyle(1.5, 0x3a1608, 0.9).lineBetween(s.x - cos * 14, s.y - sin * 14, s.x, s.y);
      const hx = s.x + cos * 4;
      const hy = s.y + sin * 4;
      g.fillStyle(0xfff6c8, 1).fillTriangle(hx + cos * 5, hy + sin * 5, hx - sin * 3, hy + cos * 3, hx + sin * 3, hy - cos * 3);
      g.fillStyle(0xffffff, 1).fillCircle(s.x, s.y, 1.6);
    }
    // the loose flames: rise, shrink, cool, and end as a wisp of smoke
    this.fireBits = this.fireBits.filter((f) => (f.age += dt) < f.life);
    if (this.fireBits.length > FIRE_BITS_MAX) this.fireBits.splice(0, this.fireBits.length - FIRE_BITS_MAX);
    for (const f of this.fireBits) {
      f.vy -= 70 * dt; // hot air rises
      f.vx *= 1 - 3 * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      const t = f.age / f.life;
      let col = 0x4a3430;
      for (const [edge, c] of FIRE_RAMP) {
        if (t < edge) {
          col = c;
          break;
        }
      }
      const smoke = t >= 0.8;
      g.fillStyle(col, smoke ? 0.35 * (1 - t) / 0.2 : 0.9).fillCircle(f.x, f.y, f.size * (smoke ? 1 + t * 0.4 : 1 - t * 0.55));
    }
  }

  private drawFlowFx(g: Phaser.GameObjects.Graphics, dt: number) {
    this.flowFx = this.flowFx.filter((f) => (f.age += dt) < (f.kind === "tide" ? TIDE_LIFE : DAWN_LIFE));
    const cam = this.cameras.main;
    const easeOut = (k: number) => 1 - (1 - Math.min(1, Math.max(0, k))) ** 3;
    const wave = (i: number) => Math.sin(i * 12.9898 + 4.1) * 0.5 + 0.5; // a fixed 0..1 per index
    for (const f of this.flowFx) {
      const t = f.age;
      const body = f.follow?.body.active ? f.follow.body : undefined;
      if (f.kind === "tide") {
        // TIDE ROLL: ribbons of water pour out of the cut and roll down the lane, a curling crest at the front
        // throwing spray, then the water settles into ripples and sparkles and drains away.
        const cos = Math.cos(f.aim);
        const sin = Math.sin(f.aim);
        const d = TIDE_LEN * easeOut(t / 0.38);
        const fade = t < 0.55 ? 1 : Math.max(0, 1 - (t - 0.55) / (TIDE_LIFE - 0.55));
        const sx = f.x + cos * 6;
        const sy = f.y + sin * 6;
        const flow = t * 9;
        // the body of water, deep blue underneath
        this.waterBand(g, sx, sy, f.aim, d, flow, 6, TIDE_W * 0.7, WATER_DEEP, 0.32 * fade, 10);
        // three ribbons of water weaving round each other, each its own swing and speed (so it flows, not a neat braid)
        const RIBBONS: [number, number, number, number][] = [
          [13, 0.048, 1.0, 8],
          [8, 0.07, 1.35, 6],
          [15, 0.038, 0.8, 7],
        ];
        for (let j = 0; j < 3; j++) {
          const [amp, freq, speed, wide] = RIBBONS[j];
          const ph = flow * speed + (j * Math.PI * 2) / 3;
          this.waterBand(g, sx, sy, f.aim, d, ph, amp, wide, WATER, 0.7 * fade, 16, freq);
          this.waterBand(g, sx, sy, f.aim, d, ph, amp, wide * 0.42, WATER_LIGHT, 0.85 * fade, 16, freq);
          if (j !== 1) this.waterBand(g, sx, sy, f.aim, d * 0.95, ph + 0.12, amp, 1, FOAM, 0.75 * fade, 16, freq);
        }
        // mist and droplets lifting off the water along the lane
        for (let i = 0; i < 14; i++) {
          const mt = (t * 1.6 + wave(i + 60)) % 1;
          const u = d * wave(i + 70);
          const off = (wave(i + 80) - 0.5) * TIDE_W;
          g.fillStyle(i % 2 ? WATER_LIGHT : FOAM, 0.7 * fade * (1 - mt)).fillCircle(sx + cos * u - sin * off, sy + sin * u + cos * off - 14 * mt, 1.3 * (1 - mt) + 0.4);
        }
        // the crest: a curl of water turning over at the front of the wave
        const hx = sx + cos * d;
        const hy = sy + sin * d;
        if (t < 0.6) {
          const k = Math.min(1, t / 0.6);
          const cf = 1 - k * k;
          const spin = f.aim - Math.PI / 2 + t * 16;
          this.crescent(g, hx, hy, 19, spin, 3.6, 10, WATER, 0.65 * cf);
          this.crescent(g, hx, hy, 17, spin + 0.4, 3.0, 5, WATER_LIGHT, 0.9 * cf);
          this.crescent(g, hx, hy, 16, spin + 0.9, 2.0, 1.8, FOAM, cf);
          // spray thrown off the crest
          for (let i = 0; i < 12; i++) {
            const st = (t * 2.2 + wave(i)) % 1;
            const side = i % 2 ? 1 : -1;
            const out = 6 + 26 * st;
            const ax = hx - cos * out * 0.4 - sin * side * out;
            const ay = hy - sin * out * 0.4 + cos * side * out * 0.7 - 18 * Math.sin(Math.PI * st);
            g.fillStyle(i % 3 ? WATER_LIGHT : FOAM, 0.9 * cf * (1 - st)).fillCircle(ax, ay, 1.6 - st);
          }
        }
        // a splash where the cut starts
        if (t < 0.4) {
          const k = t / 0.4;
          g.lineStyle(2.5 * (1 - k) + 0.5, WATER_LIGHT, 0.8 * (1 - k)).strokeEllipse(sx, sy + 5, 20 + 40 * k, (20 + 40 * k) * RONIN_FLAT);
        }
        // ripples spreading on the water once the wave has passed
        for (let i = 0; i < 5; i++) {
          const u = TIDE_LEN * (0.15 + 0.18 * i);
          const rt = t - 0.38 * (u / TIDE_LEN) - 0.08;
          if (rt < 0 || u > d) continue;
          const k = Math.min(1, rt / 0.7);
          const rx = sx + cos * u;
          const ry = sy + sin * u + 4;
          g.lineStyle(1.5, WATER_LIGHT, 0.6 * (1 - k) * fade).strokeEllipse(rx, ry, 10 + 28 * k, (10 + 28 * k) * 0.45);
        }
        // sparkles glinting on the water
        for (let i = 0; i < 10; i++) {
          const u = d * wave(i + 7);
          const off = (wave(i + 19) - 0.5) * TIDE_W * 0.8;
          const tw = Math.sin(t * 18 + i * 2.1);
          if (tw < 0.2) continue;
          const px = sx + cos * u - sin * off;
          const py = sy + sin * u + cos * off;
          g.fillStyle(FOAM, tw * fade).fillRect(px - 1.5, py - 0.4, 3, 0.8).fillRect(px - 0.4, py - 1.5, 0.8, 3);
        }
        continue;
      }
      // DAWN DANCE: a full spinning cut of sun fire round him, a ring of flames left burning where the blade went,
      // embers rising, then small flames keep licking round him while the 35% boost lasts.
      const cx = body ? body.x : f.x;
      const cy = body ? body.y - 5 : f.y;
      if (f.beats < 1) {
        f.beats = 1;
        cam.flash(90, 255, 170, 80);
      }
      // the spinning fire blades (two, chasing each other once round)
      if (t < 0.55) {
        const k = t / 0.55;
        const sweep = 2.6 * easeOut(t / 0.18);
        const fade = t < 0.4 ? 1 : 1 - (t - 0.4) / 0.15;
        for (let j = 0; j < 2; j++) {
          const a = f.aim - 1.2 + 2 * Math.PI * easeOut(k) + j * Math.PI;
          this.crescent(g, cx, cy, DAWN_R * 0.95, a, sweep, 16, FIRE_DEEP, 0.4 * fade);
          this.crescent(g, cx, cy, DAWN_R * 0.9, a + 0.15, sweep * 0.9, 10, FIRE, 0.75 * fade);
          this.crescent(g, cx, cy, DAWN_R * 0.86, a + 0.35, sweep * 0.75, 5.5, FIRE_MID, 0.9 * fade);
          this.crescent(g, cx, cy, DAWN_R * 0.84, a + 0.55, sweep * 0.6, 2.4, FIRE_CORE, fade);
          // flames licking off the blade's back edge
          for (let i = 0; i < 4; i++) {
            const b = a + sweep * (0.15 + 0.2 * i);
            const r = DAWN_R * 0.9;
            const fx = cx + Math.cos(b) * r;
            const fy = cy + Math.sin(b) * r * RONIN_FLAT;
            this.flame(g, fx, fy, (9 + 6 * wave(i + j * 5)) * fade, 3.2, Math.sin(t * 30 + i) * 2, 0.85 * fade);
          }
        }
      }
      // a white-hot flash where he stands as the cut starts
      if (t < 0.25) {
        const k = t / 0.25;
        g.fillStyle(FIRE_LIGHT, 0.3 * (1 - k)).fillCircle(cx, cy, 16 * (1 - k * 0.5));
      }
      // fire thrown off the blade as it spins: each tongue of flame bursts up where the blade passed, licks
      // upward, drifts and burns out into smoke (no ring left lying on the ground)
      if (t > 0.03 && t < 1.6) {
        const flames: [number, number, number, number, number, number][] = [];
        for (let i = 0; i < DAWN_FLAMES; i++) {
          const ts = 0.03 + 0.5 * (i / DAWN_FLAMES);
          const ft = t - ts;
          const life = 0.5 + 0.45 * wave(i + 100);
          if (ft < 0 || ft > life) continue;
          const k = ft / life;
          const a = f.aim - 1.2 + 2 * Math.PI * easeOut(ts / 0.55) + (wave(i + 90) - 0.5) * 0.6;
          const r = DAWN_R * (0.45 + 0.55 * wave(i + 110)) * (1 + 0.25 * k);
          const size = (k < 0.25 ? k / 0.25 : 1 - ((k - 0.25) / 0.75) ** 1.5) * (wave(i + 120) > 0.7 ? 1.6 : 1);
          const flick = 0.8 + 0.2 * Math.sin(t * 25 + i * 1.7);
          const h = (14 + 12 * wave(i + 130)) * size * flick;
          const x = cx + Math.cos(a) * r + Math.sin(t * 7 + i) * 3 * k;
          const y = cy + 5 + Math.sin(a) * r * RONIN_FLAT - 22 * k * k; // rising as it burns
          flames.push([x, y, h, (4 + 2 * wave(i + 140)) * Math.max(0.4, size), Math.sin(t * 9 + i * 1.3) * 4 * (0.5 + k), 1 - k * k]);
          // the smoke it leaves as it dies
          if (k > 0.6) g.fillStyle(0x3a2c28, 0.25 * (k - 0.6) / 0.4 * (1 - k) * 4).fillCircle(x, y - h - 6 * k, 3 + 6 * k);
        }
        flames.sort((p, q) => p[1] - q[1]); // the nearer ones in front
        for (const [x, y, h, w, sway, alpha] of flames) this.flame(g, x, y, h, w, sway, alpha);
      }
      // embers rising off the fire
      const emberLife = t < 1.7 ? 1 : Math.max(0, 1 - (t - 1.7) / 0.6);
      if (emberLife > 0) {
        for (let i = 0; i < 18; i++) {
          const et = (t * 0.9 + wave(i + 3)) % 1;
          const a = wave(i + 11) * Math.PI * 2;
          const r = DAWN_R * (0.6 + 0.4 * wave(i + 23));
          const ex = cx + Math.cos(a) * r + Math.sin(t * 5 + i) * 4;
          const ey = cy + 5 + Math.sin(a) * r * RONIN_FLAT - 46 * et;
          g.fillStyle(et < 0.4 ? FIRE_LIGHT : et < 0.7 ? FIRE_MID : FIRE, emberLife * (1 - et)).fillRect(ex - 0.8, ey - 0.8, 1.6, 1.6);
        }
      }
      // while the boost lasts: small flames lick up round his feet and sparks drift off him
      if (t > 1.2 && body) {
        const life = Math.min(1, (t - 1.2) / 0.3) * Math.min(1, (DAWN_LIFE - t) / 0.4);
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2 + (wave(i + 170) - 0.5) * 0.9;
          const fx = body.x + Math.cos(a) * (6 + 6 * wave(i + 180));
          const fy = body.y + 1 + Math.sin(a) * 3;
          const flick = 0.7 + 0.3 * Math.sin(t * 20 + i * 2.3);
          this.flame(g, fx, fy, 8 * flick, 2.4, Math.sin(t * 8 + i) * 2, 0.75 * life);
        }
        for (let i = 0; i < 6; i++) {
          const et = (t * 1.3 + wave(i + 40)) % 1;
          const ex = body.x + (wave(i + 50) - 0.5) * 18 + Math.sin(t * 6 + i) * 3;
          const ey = body.y - 4 - 30 * et;
          g.fillStyle(et < 0.5 ? FIRE_LIGHT : FIRE, 0.9 * life * (1 - et)).fillRect(ex - 0.7, ey - 0.7, 1.4, 1.4);
        }
      }
    }
  }

  /** FINAL BLOW hits the ground: a big pit, cracks, rocks flying, dust rolling out. */
  /** Ancient Warlord casts SPIRIT ARMOR: the spirit rises behind him and its flaming arm swings ahead. */
  private addSpiritFx(x: number, y: number, aim: number, view?: PlayerView) {
    for (const f of this.spiritFx) if (f.follow === view) f.age = SPIRIT_LIFE; // a recast replaces the old spirit
    this.spiritFx.push({ x, y, aim, age: 0, follow: view, swung: false, embers: [] });
    this.cameras.main.shake(140, 0.006);
  }

  private drawSpiritFx(g: Phaser.GameObjects.Graphics, dt: number) {
    const cam = this.cameras.main;
    const keep: SpiritFx[] = [];
    for (const f of this.spiritFx) {
      f.age += dt;
      const body = f.follow?.body.active ? f.follow.body : undefined;
      if (f.age >= SPIRIT_LIFE || !body) {
        f.img?.destroy();
        f.img = undefined;
        continue;
      }
      keep.push(f);
      const t = f.age;
      const bx = body.x;
      const by = body.y;
      // The spirit warrior behind him: rises in, breathes, fades out at the end.
      if (!f.img) f.img = this.add.image(bx, by, "spiritaura").setOrigin(0.5, 1);
      const rise = Math.min(1, t / 0.3);
      const fade = Math.min(rise, Math.min(1, (SPIRIT_LIFE - t) / 0.4));
      const breathe = 1 + 0.025 * Math.sin(t * 6);
      f.img.setPosition(bx, by - 2 + (1 - rise) * 10);
      f.img.setScale(SPIRIT_SCALE * (0.8 + 0.2 * rise) * breathe, SPIRIT_SCALE * (0.6 + 0.4 * rise) * breathe);
      f.img.setAlpha(SPIRIT_ALPHA * fade);
      f.img.setDepth(by - 15); // just behind the hero
      // Purple flames licking up off its shoulders and head.
      const w = 64 * SPIRIT_SCALE;
      const h = 48 * SPIRIT_SCALE;
      const top = by - 2 - h;
      for (let i = 0; i < 9; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const k = Math.floor(i / 2) / 4; // 0..1 from the head out to the arms
        const fx = bx + side * (3 + k * w * 0.46);
        const fy = top + (k < 0.2 ? 0 : h * (0.22 + k * 0.12));
        const flick = 0.5 + 0.5 * Math.sin(t * 13 + i * 1.7);
        const len = (7 + 6 * flick) * fade;
        const lean = Math.sin(t * 5 + i) * 2;
        g.fillStyle(SPIRIT_MID, 0.45 * fade).fillTriangle(fx - 3, fy, fx + 3, fy, fx + lean, fy - len);
        g.fillStyle(SPIRIT_LIGHT, 0.55 * fade).fillTriangle(fx - 1.2, fy, fx + 1.2, fy, fx + lean * 0.7, fy - len * 0.6);
      }
      // Glowing eyes over the hero's head.
      const eyeY = top + h * 0.17;
      g.fillStyle(SPIRIT_CORE, 0.85 * fade).fillRect(bx - 4, eyeY, 3, 1.5).fillRect(bx + 1, eyeY, 3, 1.5);
      if (Math.random() < 0.35 * fade) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
        f.embers.push({ x: bx + Math.cos(a) * w * 0.4, y: by - h * 0.4 + Math.sin(a) * h * 0.3, vx: (Math.random() - 0.5) * 10, vy: -25 - Math.random() * 20, life: 0.7, age: 0, size: 1.5 });
      }
      // The spirit's arm swings: a giant crescent of purple fire sweeps across the cone.
      const st = t - SPIRIT_SWING;
      if (st >= 0 && st < 0.75) {
        if (!f.swung) {
          f.swung = true;
          cam.shake(260, 0.014);
          cam.flash(110, 150, 70, 255);
          for (let i = 0; i < 26; i++) {
            const a = f.aim + (Math.random() - 0.5) * SPIRIT_ARC;
            const r = 30 + Math.random() * SPIRIT_RANGE * 0.85;
            const sp = 60 + Math.random() * 120;
            f.embers.push({ x: bx + Math.cos(a) * r, y: by - 6 + Math.sin(a) * r * RONIN_FLAT, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * RONIN_FLAT - 40, life: 0.5 + Math.random() * 0.4, age: 0, size: 2 + Math.random() * 2 });
          }
        }
        const sweep = Math.min(1, st / 0.16);
        const ease = 1 - (1 - sweep) ** 3;
        const gone = st < 0.25 ? 1 : Math.max(0, 1 - (st - 0.25) / 0.5);
        const cx = bx;
        const cy = by - 6;
        const a0 = f.aim - SPIRIT_ARC / 2;
        const span = SPIRIT_ARC * ease;
        const R = SPIRIT_RANGE * (0.85 + 0.15 * ease);
        // the scorched fan it leaves, then the blade of fire in layers
        if (span > 0.05) {
          const fan = [{ x: cx, y: cy }];
          for (let i = 0; i <= 10; i++) fan.push({ x: cx + Math.cos(a0 + (span * i) / 10) * R, y: cy + Math.sin(a0 + (span * i) / 10) * R * RONIN_FLAT });
          g.fillStyle(SPIRIT_DARK, 0.28 * gone).fillPoints(fan, true);
        }
        this.crescent(g, cx, cy, R, a0, span, 34, SPIRIT_DARK, 0.5 * gone);
        this.crescent(g, cx, cy, R, a0, span, 22, SPIRIT_MID, 0.7 * gone);
        this.crescent(g, cx, cy, R - 4, a0, span, 11, SPIRIT_BRIGHT, 0.85 * gone);
        this.crescent(g, cx, cy, R - 7, a0 + span * 0.15, span * 0.85, 4, SPIRIT_CORE, gone);
        // flames rising along the swept arc
        for (let i = 0; i < 12; i++) {
          const k = (i + 0.5) / 12;
          if (k > ease) break;
          const a = a0 + SPIRIT_ARC * k;
          const r = R - 10 + Math.sin(i * 2.1) * 8;
          const px = cx + Math.cos(a) * r;
          const py = cy + Math.sin(a) * r * RONIN_FLAT;
          const len = (14 + 10 * Math.abs(Math.sin(i * 1.3 + st * 18))) * gone;
          g.fillStyle(SPIRIT_MID, 0.6 * gone).fillTriangle(px - 5, py, px + 5, py, px, py - len);
          g.fillStyle(SPIRIT_LIGHT, 0.8 * gone).fillTriangle(px - 2, py, px + 2, py, px, py - len * 0.6);
        }
        // the clawed hand at the leading edge of the swing
        if (st < 0.3) {
          const a = a0 + span;
          const hx = cx + Math.cos(a) * R;
          const hy = cy + Math.sin(a) * R * RONIN_FLAT;
          g.fillStyle(SPIRIT_BRIGHT, 0.5 * gone).fillCircle(hx, hy, 13);
          g.fillStyle(SPIRIT_LIGHT, 0.8 * gone).fillCircle(hx, hy, 7);
          g.fillStyle(SPIRIT_CORE, gone).fillCircle(hx, hy, 3);
        }
        // a shock ring out of the spirit
        const ring = Math.min(1, st / 0.4);
        g.lineStyle(3, SPIRIT_BRIGHT, 0.7 * (1 - ring)).strokeEllipse(cx, by, 30 + ring * SPIRIT_RANGE * 1.4, (30 + ring * SPIRIT_RANGE * 1.4) * RONIN_FLAT);
      }
      // embers: fly, rise, shrink
      f.embers = f.embers.filter((e) => (e.age += dt) < e.life);
      for (const e of f.embers) {
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.vx *= 0.92;
        e.vy = e.vy * 0.92 - 30 * dt;
        const k = 1 - e.age / e.life;
        const sz = e.size * (0.4 + 0.6 * k);
        g.fillStyle(k > 0.5 ? SPIRIT_LIGHT : SPIRIT_BRIGHT, 0.9 * k).fillRect(e.x - sz / 2, e.y - sz / 2, sz, sz);
      }
    }
    this.spiritFx = keep;
  }

  /** SAND TOMB on the ground: the sphinx's shadow growing as it falls, then a dark scuff of packed sand. */
  private drawSphinxGround(g: Phaser.GameObjects.Graphics) {
    for (const s of this.sphinxFx) {
      const w = 64 * SPHINX_SCALE * 0.5;
      if (!s.hit) {
        const t = s.age / s.fall;
        g.fillStyle(0x3a2810, 0.1 + 0.35 * t * t).fillEllipse(s.x, s.y + 2, w * 2 * (0.35 + 0.65 * t), w * 0.55 * (0.35 + 0.65 * t));
        continue;
      }
      const at = s.age - s.fall;
      const end = SPHINX_STAND + SPHINX_CRUMBLE + SPHINX_HEAP;
      const k = Math.max(0, Math.min(1, (end - at) / 0.6));
      g.fillStyle(0x6a4a24, 0.28 * k).fillEllipse(s.x, s.y + 2, w * 2.1, w * 0.62);
    }
  }

  /** SAND TOMB in the air: the sphinx falls, slams down in a burst of sand, stands, then crumbles into a heap that blows away. */
  private drawSphinxAir(g: Phaser.GameObjects.Graphics, dt: number) {
    const end = SPHINX_STAND + SPHINX_CRUMBLE + SPHINX_HEAP;
    this.sphinxFx = this.sphinxFx.filter((s) => {
      if ((s.age += dt) < s.fall + end) return true;
      s.img?.destroy();
      return false;
    });
    const sand = () => SPHINX_SAND[Math.floor(Math.random() * SPHINX_SAND.length)];
    for (const s of this.sphinxFx) {
      if (!s.img) s.img = this.add.image(s.x, s.y, "sphinx_0").setOrigin(0.5, 0.93).setScale(SPHINX_SCALE).setFlipX(s.flip);
      const img = s.img;
      const half = 32 * SPHINX_SCALE;
      if (s.age < s.fall) {
        const t = s.age / s.fall;
        const h = SPHINX_DROP * (1 - t * t); // speeds up as it falls
        img.setPosition(s.x, s.y - h).setTexture("sphinx_0").setAlpha(Math.min(1, t * 4)).setDepth(905); // over the heroes: it comes down on top of the foe
        // sand streaming off it as it falls
        if (Math.random() < 0.8) s.bits.push({ x: s.x + (Math.random() - 0.5) * half * 1.6, y: s.y - h - Math.random() * 30, z: 0, vx: 0, vy: 40 + Math.random() * 40, vz: 0, size: 2, c: sand(), life: 0.5, age: 0, dust: false });
      } else {
        if (!s.hit) {
          s.hit = true;
          this.cameras.main.shake(360, 0.02);
          for (let i = 0; i < 30; i++) {
            const a = Math.random() * Math.PI * 2;
            const sp = 60 + Math.random() * 170;
            s.bits.push({ x: s.x + Math.cos(a) * half * 0.6, y: s.y, z: 2, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.5, vz: 70 + Math.random() * 170, size: 2 + (i % 4 === 0 ? 1 : 0), c: sand(), life: 0.8 + Math.random() * 0.4, age: 0, dust: false });
          }
          for (let i = 0; i < 12; i++) {
            const a = (i / 12) * Math.PI * 2 + Math.random() * 0.4;
            const sp = 50 + Math.random() * 60;
            s.bits.push({ x: s.x + Math.cos(a) * half * 0.5, y: s.y - 4, z: 0, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.45, vz: 0, size: 9 + Math.random() * 7, c: sand(), life: 0.9 + Math.random() * 0.5, age: 0, dust: true });
          }
        }
        const at = s.age - s.fall;
        const crumble = (at - SPHINX_STAND) / SPHINX_CRUMBLE;
        const frame = crumble <= 0 ? 0 : Math.min(3, 1 + Math.floor(crumble * 3));
        const bounce = at < 0.12 ? Math.sin((at / 0.12) * Math.PI) * 3 : 0;
        img.setPosition(s.x, s.y - bounce).setTexture(`sphinx_${frame}`).setDepth(905);
        img.setAlpha(Math.max(0, Math.min(1, (end - at) / SPHINX_HEAP)));
        // while it crumbles, grains pour down its sides and dust rises
        if (crumble > 0 && crumble < 1.1) {
          for (let i = 0; i < 3; i++) {
            const top = 40 * SPHINX_SCALE * (1 - Math.min(1, crumble) * 0.8);
            s.bits.push({ x: s.x + (Math.random() - 0.5) * half * 1.7, y: s.y, z: top * (0.4 + Math.random() * 0.6), vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 12, vz: Math.random() * 30, size: 2, c: sand(), life: 0.6, age: 0, dust: false });
          }
          if (Math.random() < 0.3) s.bits.push({ x: s.x + (Math.random() - 0.5) * half * 1.4, y: s.y - 6 - Math.random() * 20, z: 0, vx: (Math.random() - 0.5) * 30, vy: -14, vz: 0, size: 7 + Math.random() * 5, c: sand(), life: 0.9, age: 0, dust: true });
        }
      }
      // sand grains (falling with gravity) and dust puffs (swelling and thinning)
      s.bits = s.bits.filter((b) => (b.age += dt) < b.life);
      for (const b of s.bits) {
        const k = 1 - b.age / b.life;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.dust) {
          b.vx *= 0.92;
          b.vy *= 0.92;
          g.fillStyle(b.c, 0.2 * k).fillCircle(b.x, b.y, b.size * (1 + (1 - k) * 0.6));
          continue;
        }
        if (b.vz !== 0 || b.z > 0) {
          b.z = Math.max(0, b.z + b.vz * dt);
          b.vz = b.z > 0 ? b.vz - 520 * dt : 0;
          if (b.z === 0) {
            b.vx *= 0.6;
            b.vy *= 0.6;
          }
        }
        g.fillStyle(b.c, Math.min(1, k * 1.5)).fillRect(b.x - b.size / 2, b.y - b.z - b.size / 2, b.size, b.size);
      }
    }
  }

  /** SKY METEOR on the ground: the growing shadow and warning ring, then the scorched crater. */
  private drawMeteorGround(g: Phaser.GameObjects.Graphics) {
    const now = this.time.now;
    for (const m of this.meteorFx) {
      const t = m.age / m.fall;
      if (!m.hit) {
        const pulse = 0.5 + 0.5 * Math.sin(now / 70);
        g.fillStyle(0x000000, 0.12 + 0.3 * t).fillEllipse(m.x, m.y, m.r * 1.4 * (0.3 + 0.7 * t), m.r * 1.4 * (0.3 + 0.7 * t) * RONIN_FLAT);
        g.lineStyle(2, 0xff4a1a, 0.35 + 0.45 * pulse).strokeEllipse(m.x, m.y, m.r * 2, m.r * 2 * RONIN_FLAT);
        g.lineStyle(1, 0xffb040, 0.5 * t).strokeEllipse(m.x, m.y, m.r * 2 * t, m.r * 2 * t * RONIN_FLAT);
        continue;
      }
      const at = m.age - m.fall;
      const fade = Math.min(1, (METEOR_AFTER - at) / 0.8);
      const glow = Math.max(0, 1 - at / 1.6);
      // scorched ground and a glowing pit
      g.fillStyle(0x1a0e0a, 0.4 * fade).fillEllipse(m.x, m.y, m.r * 1.4, m.r * 1.4 * RONIN_FLAT);
      g.fillStyle(0x3a1a10, 0.6 * fade).fillEllipse(m.x, m.y, m.r * 0.9, m.r * 0.9 * RONIN_FLAT);
      g.fillStyle(0xff5a14, 0.55 * glow).fillEllipse(m.x, m.y, m.r * 0.6, m.r * 0.6 * RONIN_FLAT);
      g.fillStyle(0xffd060, 0.6 * glow).fillEllipse(m.x, m.y, m.r * 0.25, m.r * 0.25 * RONIN_FLAT);
      // lava cracks running out
      for (let i = 0; i < 8; i++) {
        const a = i * 0.785 + Math.sin(i * 3.1) * 0.3;
        const l = m.r * (0.55 + 0.35 * Math.abs(Math.sin(i * 1.7)));
        const mx = m.x + Math.cos(a + 0.15) * l * 0.5;
        const my = m.y + Math.sin(a + 0.15) * l * 0.5 * RONIN_FLAT;
        const ex = m.x + Math.cos(a) * l;
        const ey = m.y + Math.sin(a) * l * RONIN_FLAT;
        g.lineStyle(2, 0x1a0a06, 0.8 * fade).lineBetween(m.x, m.y, mx, my).lineBetween(mx, my, ex, ey);
        g.lineStyle(1, 0xff7a20, 0.9 * glow).lineBetween(m.x, m.y, mx, my).lineBetween(mx, my, ex, ey);
      }
    }
  }

  /** SKY METEOR in the air: the burning rock and its trail, then the blast, rocks, embers and smoke. */
  private drawMeteorAir(g: Phaser.GameObjects.Graphics, dt: number) {
    const cam = this.cameras.main;
    this.meteorFx = this.meteorFx.filter((m) => (m.age += dt) < m.fall + METEOR_AFTER);
    for (const m of this.meteorFx) {
      if (m.age < m.fall) {
        const t = m.age / m.fall;
        const k = t * t; // speeds up as it falls
        const sx = m.x + METEOR_FROM_X;
        const sy = m.y + METEOR_FROM_Y;
        const px = sx + (m.x - sx) * k;
        const py = sy + (m.y - sy) * k;
        const dx = (m.x - sx) / Math.hypot(m.x - sx, m.y - sy);
        const dy = (m.y - sy) / Math.hypot(m.x - sx, m.y - sy);
        const R = m.r * (0.2 + 0.14 * t);
        // the fiery tail, hot at the rock and smoky at the end
        const tail = [0xfff4c0, 0xffd040, 0xff9020, 0xff5a10, 0xd02a08, 0x6a2a1a, 0x3a2a2a];
        for (let i = 13; i >= 1; i--) {
          const back = i * R * 0.55 * (0.6 + 0.4 * t);
          const wob = Math.sin(m.age * 30 + i) * R * 0.12;
          const cx = px - dx * back + dy * wob;
          const cy = py - dy * back - dx * wob;
          const c = tail[Math.min(tail.length - 1, Math.floor(i / 2))];
          g.fillStyle(c, 0.75 * (1 - i / 15)).fillCircle(cx, cy, R * (1.15 - i * 0.06));
        }
        // the glow round it, its rocky body, lava cracks and the hot front
        g.fillStyle(0xff6a1a, 0.28).fillCircle(px, py, R * 1.9);
        g.fillStyle(0xffa030, 0.5).fillCircle(px, py, R * 1.35);
        const rock: { x: number; y: number }[] = [];
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 2 + m.age * 2;
          const rr = R * (0.85 + 0.18 * Math.sin(i * 2.7));
          rock.push({ x: px + Math.cos(a) * rr, y: py + Math.sin(a) * rr });
        }
        g.fillStyle(0x4a2a1a, 1).fillPoints(rock, true);
        g.lineStyle(2, 0xff7a20, 0.95).lineBetween(px - R * 0.5, py - R * 0.1, px + R * 0.1, py + R * 0.3).lineBetween(px + R * 0.1, py + R * 0.3, px + R * 0.45, py - R * 0.2);
        g.fillStyle(0xffe080, 0.9).fillCircle(px + dx * R * 0.45, py + dy * R * 0.45, R * 0.45);
        g.fillStyle(0xffffff, 0.9).fillCircle(px + dx * R * 0.6, py + dy * R * 0.6, R * 0.2);
        if (Math.random() < 0.7) m.bits.push({ x: px, y: py, z: 0, vx: (Math.random() - 0.5) * 60 - dx * 40, vy: (Math.random() - 0.5) * 60 - dy * 40, vz: 0, size: 2 + Math.random() * 2, rock: false, life: 0.5, age: 0 });
      } else if (!m.hit) {
        m.hit = true;
        cam.shake(480, 0.028);
        cam.flash(140, 255, 150, 60);
        for (let i = 0; i < 14; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 80 + Math.random() * 150;
          m.bits.push({ x: m.x, y: m.y, z: 0, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * RONIN_FLAT, vz: 120 + Math.random() * 160, size: 3 + Math.random() * 4, rock: true, life: 1.1, age: 0 });
        }
        for (let i = 0; i < 26; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 40 + Math.random() * 180;
          m.bits.push({ x: m.x, y: m.y - 6, z: 0, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * RONIN_FLAT - 30, vz: 0, size: 2 + Math.random() * 2, rock: false, life: 0.6 + Math.random() * 0.6, age: 0 });
        }
      }
      if (m.hit) {
        const at = m.age - m.fall;
        // the fireball: white flash, then yellow, orange and red layers swelling and burning out
        const b = Math.min(1, at / 0.35);
        const gone = Math.max(0, 1 - at / 0.75);
        if (gone > 0) {
          const R = m.r * (0.5 + 0.7 * (1 - (1 - b) ** 3));
          g.fillStyle(0x8a1a08, 0.45 * gone).fillCircle(m.x, m.y - R * 0.35, R * 1.05);
          g.fillStyle(0xff4a10, 0.6 * gone).fillCircle(m.x, m.y - R * 0.4, R * 0.85);
          g.fillStyle(0xff9a20, 0.75 * gone).fillCircle(m.x, m.y - R * 0.45, R * 0.62);
          g.fillStyle(0xffe070, 0.85 * gone).fillCircle(m.x, m.y - R * 0.5, R * 0.4 * (1 - 0.5 * b));
          g.fillStyle(0xffffff, Math.max(0, 1 - at / 0.18)).fillCircle(m.x, m.y - R * 0.5, R * 0.3);
        }
        // two shock rings rolling out over the ground
        for (let j = 0; j < 2; j++) {
          const rt = (at - j * 0.12) / 0.55;
          if (rt < 0 || rt > 1) continue;
          const rr = m.r * (0.4 + 1.4 * rt);
          g.lineStyle(4 - j * 2, j ? 0xffd080 : 0xff8a30, 0.8 * (1 - rt)).strokeEllipse(m.x, m.y, rr * 2, rr * 2 * RONIN_FLAT);
        }
        // a mushroom of smoke rising and thinning
        const st = Math.max(0, at - 0.25);
        const sm = Math.max(0, 1 - st / 2);
        if (sm > 0 && at > 0.25) {
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2 + 0.4;
            const sx = m.x + Math.cos(a) * m.r * (0.3 + 0.25 * st);
            const sy = m.y - 10 - st * 26 + Math.sin(a) * m.r * 0.18;
            g.fillStyle(i % 2 ? 0x4a3a38 : 0x6a5a55, 0.32 * sm).fillCircle(sx, sy, m.r * (0.22 + 0.12 * st));
          }
        }
      }
      // embers, sparks and flying rocks
      m.bits = m.bits.filter((b) => (b.age += dt) < b.life);
      for (const b of m.bits) {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.vx *= 0.94;
        b.vy *= 0.94;
        const k = 1 - b.age / b.life;
        if (b.rock) {
          b.z = Math.max(0, b.z + b.vz * dt);
          b.vz -= 520 * dt;
          g.fillStyle(0x000000, 0.25 * k).fillEllipse(b.x, b.y, b.size * 1.6, b.size * 0.7);
          g.fillStyle(0x3a2418, k).fillRect(b.x - b.size / 2, b.y - b.z - b.size / 2, b.size, b.size);
          g.fillStyle(0xff7a20, k).fillRect(b.x - b.size / 2, b.y - b.z - b.size / 2, b.size / 2, b.size / 2);
        } else {
          b.y -= 25 * dt;
          const sz = b.size * (0.4 + 0.6 * k);
          g.fillStyle(k > 0.6 ? 0xffe080 : k > 0.3 ? 0xff8a20 : 0xc03010, 0.95 * k).fillRect(b.x - sz / 2, b.y - sz / 2, sz, sz);
        }
      }
    }
  }

  private addCrater(x: number, y: number) {
    const rim: number[] = [];
    for (let i = 0; i < 18; i++) rim.push(0.86 + Math.random() * 0.24);
    const cracks: { x: number; y: number }[][] = [];
    const n = 13;
    for (let i = 0; i < n; i++) {
      let a = (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      let d = CRATER_R * 0.95;
      const len = CRATER_R * (1.1 + Math.random() * 1.5);
      const line = [{ x: Math.cos(a) * d, y: Math.sin(a) * d }];
      while (d < CRATER_R + len) {
        d += 7 + Math.random() * 9;
        a += (Math.random() - 0.5) * 0.32;
        line.push({ x: Math.cos(a) * d, y: Math.sin(a) * d });
        if (Math.random() < 0.16 && d < CRATER_R + len * 0.7) {
          // a small branch splitting off
          const b = a + (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.3);
          const bl = 10 + Math.random() * 16;
          cracks.push([{ x: Math.cos(a) * d, y: Math.sin(a) * d }, { x: Math.cos(b) * (d + bl * 0.5), y: Math.sin(b) * (d + bl * 0.5) }, { x: Math.cos(b) * (d + bl), y: Math.sin(b) * (d + bl) }]);
        }
      }
      cracks.push(line);
    }
    const rocks: Crater["rocks"] = [];
    const colors = [0x7a5a3e, 0x5e4430, 0x8f6d4c, 0x4a3524, 0xa38463];
    for (let i = 0; i < 22; i++) {
      rocks.push({ a: Math.random() * Math.PI * 2, v: 40 + Math.random() * 110, up: 120 + Math.random() * 170, s: 2 + Math.random() * 4, c: colors[i % colors.length] });
    }
    const dust: Crater["dust"] = [];
    for (let i = 0; i < 16; i++) dust.push({ a: (i / 16) * Math.PI * 2 + Math.random() * 0.3, d: 0.7 + Math.random() * 0.6, r: 9 + Math.random() * 9 });
    this.craters.push({ x, y, age: 0, rim, cracks, rocks, dust });
    if (this.craters.length > 4) this.craters.shift();
  }

  /** The ground part of each crater (under the heroes): scorch, pit, rim and cracks, and fallen rocks. */
  private drawCraterGround(g: Phaser.GameObjects.Graphics, dt: number) {
    this.craters = this.craters.filter((c) => (c.age += dt) < CRATER_LIFE);
    for (const c of this.craters) {
      const fade = Math.min(1, (CRATER_LIFE - c.age) / 1.5);
      const grow = Math.min(1, c.age / 0.12);
      const R = CRATER_R * (0.5 + 0.5 * grow);
      const ring = (k: number, dx = 0, dy = 0) =>
        c.rim.map((r, i) => {
          const a = (i / c.rim.length) * Math.PI * 2;
          return { x: c.x + dx + Math.cos(a) * R * r * k, y: c.y + dy + Math.sin(a) * R * r * k * CRATER_FLAT };
        });
      // scorched, pushed-up ground round the pit
      g.fillStyle(0x3a2a1c, 0.3 * fade).fillEllipse(c.x, c.y, R * 3.4, R * 3.4 * CRATER_FLAT);
      g.fillStyle(0x2a1d12, 0.35 * fade).fillEllipse(c.x, c.y, R * 2.6, R * 2.6 * CRATER_FLAT);
      // cracks grow out over the first 0.3s
      const reach = Math.min(1, c.age / 0.3);
      for (const line of c.cracks) {
        const last = Math.max(1, Math.round((line.length - 1) * reach));
        for (let i = 0; i < last; i++) {
          const w = Math.max(1, 3.5 - i * 0.6);
          const p0 = line[i];
          const p1 = line[i + 1];
          g.lineStyle(w + 1, 0x4a3726, 0.35 * fade); // broken, lifted edge
          g.lineBetween(c.x + p0.x, c.y + p0.y * CRATER_FLAT, c.x + p1.x, c.y + p1.y * CRATER_FLAT);
          g.lineStyle(w, 0x120a05, 0.95 * fade);
          g.lineBetween(c.x + p0.x, c.y + p0.y * CRATER_FLAT, c.x + p1.x, c.y + p1.y * CRATER_FLAT);
        }
      }
      // the pit: rim, walls and a dark bottom, lit from the top-left
      g.fillStyle(0x9c7b55, fade).fillPoints(ring(1.12), true);
      g.fillStyle(0x5a4130, fade).fillPoints(ring(0.95), true);
      g.fillStyle(0x3a281b, fade).fillPoints(ring(0.75, 3, 3), true);
      g.fillStyle(0x23170e, fade).fillPoints(ring(0.5, 5, 5), true);
      g.fillStyle(0x0e0805, fade).fillPoints(ring(0.25, 6, 6), true);
      g.lineStyle(2, 0xc9a77a, 0.8 * fade);
      g.beginPath();
      g.arc(c.x, c.y, R * 0.98, Math.PI * 0.05, Math.PI * 0.95); // the lit far wall
      g.strokePath();
      // glowing heat at the bottom right after the blow
      if (c.age < 0.8) g.fillStyle(0xffd27a, 0.7 * (1 - c.age / 0.8)).fillEllipse(c.x + 5, c.y + 5, R * 0.5, R * 0.5 * CRATER_FLAT);
      // rocks that have landed stay on the ground
      for (const r of c.rocks) {
        const t = (2 * r.up) / CRATER_GRAVITY;
        if (c.age < t) continue;
        const d = R * 0.9 + r.v * t;
        const rx = c.x + Math.cos(r.a) * d;
        const ry = c.y + Math.sin(r.a) * d * CRATER_FLAT;
        g.fillStyle(0x1a120a, 0.5 * fade).fillRect(rx - r.s / 2 + 1, ry - r.s / 2 + 1, r.s, r.s);
        g.fillStyle(r.c, fade).fillRect(rx - r.s / 2, ry - r.s / 2, r.s, r.s);
      }
    }
  }

  /** The airborne part of each crater (over the heroes): rocks in flight, dust clouds, the shock ring. */
  private drawCraterAir(g: Phaser.GameObjects.Graphics) {
    for (const c of this.craters) {
      if (c.age > 1.6) continue;
      const t = c.age;
      // shock ring along the ground
      if (t < 0.45) {
        const k = t / 0.45;
        g.lineStyle(5 * (1 - k) + 1, 0xfff1c9, 0.9 * (1 - k));
        g.strokeEllipse(c.x, c.y, CRATER_R * (1 + 5 * k), CRATER_R * (1 + 5 * k) * CRATER_FLAT);
        g.lineStyle(2, 0xffffff, 0.8 * (1 - k));
        g.strokeEllipse(c.x, c.y, CRATER_R * (0.6 + 3.5 * k), CRATER_R * (0.6 + 3.5 * k) * CRATER_FLAT);
      }
      // dust rolling outward and rising
      const dk = Math.min(1, t / 1.6);
      for (const p of c.dust) {
        const d = CRATER_R * (0.9 + 1.6 * p.d * Math.sqrt(dk));
        const px = c.x + Math.cos(p.a) * d;
        const py = c.y + Math.sin(p.a) * d * CRATER_FLAT - 14 * dk;
        g.fillStyle(0xcdb89a, 0.55 * (1 - dk));
        g.fillCircle(px, py, p.r * (0.6 + 1.1 * dk));
        g.fillStyle(0xe8dccb, 0.35 * (1 - dk));
        g.fillCircle(px - 2, py - 3, p.r * (0.35 + 0.7 * dk));
      }
      // rocks in flight
      for (const r of c.rocks) {
        const fall = (2 * r.up) / CRATER_GRAVITY;
        if (t >= fall) continue;
        const d = CRATER_R * 0.9 + r.v * t;
        const h = r.up * t - 0.5 * CRATER_GRAVITY * t * t;
        const rx = c.x + Math.cos(r.a) * d;
        const ry = c.y + Math.sin(r.a) * d * CRATER_FLAT;
        g.fillStyle(0x000000, 0.25).fillEllipse(rx, ry, r.s * 1.4, r.s * 0.7);
        g.fillStyle(r.c, 1).fillRect(rx - r.s / 2, ry - h - r.s / 2, r.s, r.s);
        g.fillStyle(0xd8c2a0, 0.8).fillRect(rx - r.s / 2, ry - h - r.s / 2, Math.max(1, r.s / 2), 1);
      }
    }
  }

  private drawZones(state: any, _dt: number) {
    const floor = this.zoneFloor;
    const sky = this.zoneSky;
    floor.clear();
    sky.clear();
    this.drawCraterGround(floor, _dt);
    this.drawMeteorGround(floor);
    this.drawSphinxGround(floor);
    const now = this.time.now;
    if (state.timeStop > 0) floor.fillStyle(0x1a2050, 0.45).fillRect(0, 0, WORLD_W, WORLD_H);
    if (state.timeStop > 0 && !this.wasTimeStopped) this.cameras.main.flash(200, 200, 210, 255);
    this.wasTimeStopped = state.timeStop > 0;

    const seen = new Set<string>();
    state.zones?.forEach((z: any, id: string) => {
      seen.add(id);
      const age = z.maxLife - z.life;
      const fade = Math.max(0, Math.min(1, age / 0.4, z.life / 0.6));
      if (z.kind.startsWith("fxl:pinkbeam:") && !this.zoltraks.has(id)) {
        this.zoltraks.add(id);
        const [, , , angS, lenS, widthS] = z.kind.split(":");
        this.playPinkBeam(z.x, z.y, Number(angS), Number(lenS), Number(widthS));
      }
      if (z.kind.startsWith("fxl:zoltrak:") && !this.zoltraks.has(id)) {
        this.zoltraks.add(id);
        const [, , , angS, lenS] = z.kind.split(":");
        this.playZoltrak(z.x, z.y, Number(angS), Number(lenS));
      }
      if (z.kind.startsWith("fxd:sphinx:") && !this.zoltraks.has(id)) {
        this.zoltraks.add(id);
        // it faces away from the Sand Ninja who called it
        let from: any;
        let best = Infinity;
        state.players.forEach((q: any) => {
          const d = q.hero === "gaara" ? Math.hypot(q.x - z.x, q.y - z.y) : Infinity;
          if (d < best) [best, from] = [d, q];
        });
        this.sphinxFx.push({ x: z.x, y: z.y, r: z.radius, fall: Math.max(0.2, z.life), age: 0, hit: false, flip: !!from && from.x > z.x, bits: [] });
        if (this.sphinxFx.length > 3) this.sphinxFx.shift()?.img?.destroy();
      }
      if (z.kind.startsWith("fxd:skymeteor:") && !this.zoltraks.has(id)) {
        this.zoltraks.add(id);
        this.meteorFx.push({ x: z.x, y: z.y, r: z.radius, fall: Math.max(0.2, z.life), age: 0, hit: false, bits: [] });
        if (this.meteorFx.length > 4) this.meteorFx.shift();
      }
      if (z.kind.startsWith("fxd:icefall:") && !this.zoltraks.has(id)) {
        this.zoltraks.add(id);
        this.playIcefall(z.x, z.y, z.radius, Math.max(0.1, z.life));
      }
      if (z.kind === "cthsigil" || z.kind === "cthgas" || z.kind.startsWith("cthwave:")) {
        // Cthulhu's hazards, drawn with the user's effect pictures.
        let img = this.zoneImages.get(id);
        const tex = z.kind === "cthsigil" ? "cthulhu_fx_sigil" : z.kind === "cthgas" ? "cthulhu_fx_gas" : "cthulhu_fx_wave";
        if (!img) {
          img = this.add.image(z.x, z.y, tex).setOrigin(0.5, 0.85);
          if (tex !== "cthulhu_fx_gas") img.setBlendMode(Phaser.BlendModes.ADD);
          this.zoneImages.set(id, img);
        }
        if (tex === "cthulhu_fx_sigil") {
          // The circle glows brighter until it bursts.
          const left = z.life / z.maxLife;
          floor.lineStyle(2, 0xff5a3a, 0.9).strokeCircle(z.x, z.y, z.radius * left);
          img.setScale((z.radius * 1.9) / 250).setAlpha(0.45 + 0.55 * (1 - left)).setDepth(z.y);
        } else if (tex === "cthulhu_fx_gas") {
          img.setScale((z.radius * 2.4) / 280).setAlpha(0.75 * fade * (0.85 + 0.15 * Math.sin(now / 200 + z.x))).setDepth(z.y + 30);
        } else {
          const a = Number(z.kind.split(":")[1]) || 0;
          img.setPosition(z.x, z.y + 10).setScale((z.radius * 2) / 360).setFlipX(Math.cos(a) < 0).setAlpha(Math.min(1, fade * 2)).setDepth(z.y + 12);
        }
      }
      if (z.kind === "cthburst" && !this.zoltraks.has(id)) {
        this.zoltraks.add(id);
        this.knightFx("cthulhu_fx_spikes", z.x, z.y + 6, 0.95, (z.radius * 2.4) / 233, 500, true);
      }
      if (z.kind === "cthmark") {
        // Where Cthulhu comes crashing down.
        const left = z.life / z.maxLife;
        floor.fillStyle(0x1aff6a, 0.12 + 0.1 * Math.sin(now / 70)).fillCircle(z.x, z.y, z.radius);
        floor.lineStyle(2, 0x7aff9a, 0.9).strokeCircle(z.x, z.y, z.radius);
        floor.lineStyle(2, 0xff5a3a, 0.9).strokeCircle(z.x, z.y, z.radius * left);
      }
      if (z.kind.startsWith("fxf:lotus:")) {
        // FROZEN LOTUS: the user's ice lotus opens (bud, then full bloom) and glows until it melts.
        let img = this.zoneImages.get(id);
        if (!img) {
          img = this.add.image(z.x, z.y, "lotus_0").setOrigin(0.5, 0.75).setDepth(z.y + 2).setBlendMode(Phaser.BlendModes.ADD);
          this.zoneImages.set(id, img);
        }
        const open = Math.min(1, age / 0.35);
        img.setTexture(age < 0.2 ? "lotus_0" : "lotus_1");
        img.setScale(((z.radius * 2.6) / 216) * (0.35 + 0.65 * open)).setAlpha(fade * (0.85 + 0.15 * Math.sin(now / 160)));
      }
      if (z.kind.startsWith("fxf:flowerbed:")) {
        // FLOWER FIELD: the user's flower bed picture blooms open on the ground.
        let img = this.zoneImages.get(id);
        if (!img) {
          img = this.add.image(z.x, z.y, "flowerfield").setOrigin(0.5, 0.52).setDepth(-2);
          this.zoneImages.set(id, img);
        }
        const full = Math.max(1, Math.round(((z.radius * 2.1) / img.width) * 2) / 2);
        img.setPosition(z.x, z.y).setScale(full * (0.7 + 0.3 * Math.min(1, age / 0.25))).setAlpha(fade);
      }
      if (z.kind.startsWith("fx:vortex:") && !this.zoltraks.has(id)) {
        // WAVE CRASH, part 1: the user's whirlpool frames grow round Poseidon while he calls the wave.
        this.zoltraks.add(id);
        const keys = [0, 1, 2, 3, 4, 5].map((i) => `posvortex_${i}`);
        this.playFrameList(keys, 70, z.x, z.y - 8, 0, 0.5, 0.5, (z.radius * 2.2) / 149, false, false, z.y - 1); // behind him
      }
      if (z.kind.startsWith("fxl:tidal:") && !this.zoltraks.has(id)) {
        // WAVE CRASH, part 2: the wave rolls down the lane, then crashes and splashes at its end.
        this.zoltraks.add(id);
        const [, , , angS, lenS, widthS] = z.kind.split(":");
        this.playTidalWave(z.x, z.y - 6, Number(angS), Number(lenS), Number(widthS));
      }
      if (z.kind.startsWith("fx:psychic:") && !this.zoltraks.has(id)) {
        // 100%: the user's psychic explosion frames, the burst built up round him, then the flash and the dust.
        this.zoltraks.add(id);
        const keys = [...Array(10).keys()].map((i) => `mob100_${i}`);
        this.playFrameList(keys, 75, z.x, z.y - 10, 0, 0.5, 0.62, (z.radius * 2.6) / 300, false);
        this.time.delayedCall(75 * 7, () => this.cameras.main.shake(180, 0.006));
      }
      if (z.kind.startsWith("fxc:") && z.kind.includes(":hawkcut") && !this.zoltraks.has(id)) {
        // CROSS CUT: the user's red sword-cut frames, the first cut (0-3) then the cross (4-7), in front of him.
        this.zoltraks.add(id);
        const [, , angS, , look] = z.kind.split(":");
        const a = Number(angS);
        const first = look === "hawkcut1" ? 0 : 4;
        const keys = [0, 1, 2, 3].map((i) => `hawkcut_${first + i}`);
        const scale = (z.radius * 1.15) / this.textures.get(keys[0]).getSourceImage().width;
        this.playFrameList(keys, 55, z.x + Math.cos(a) * z.radius * 0.45, z.y - 6 + Math.sin(a) * z.radius * 0.45, a, 0.5, 0.5, scale, Math.cos(a) < 0);
      }
      if (z.kind.startsWith("fxf:blaze:")) {
        this.drawBlazeField(floor, sky, z, now);
        return;
      }
      if (drawFxZone(floor, sky, z, now)) return;
      if (this.drawNewZone(state, floor, sky, z, now, fade, id)) return;
      if (z.kind === "domain") {
        // Unlimited Void: a circle of endless starfield opens around him.
        const r = z.radius * Math.min(1, 0.3 + age * 2.5);
        floor.fillStyle(0x07000f, 0.85 * fade).fillCircle(z.x, z.y, r);
        for (let i = 0; i < 70; i++) {
          const twinkle = 0.4 + 0.6 * Math.abs(Math.sin(now / 300 + i));
          const a = i * 2.399;
          const d = Math.sqrt(((i * 0.618) % 1)) * r;
          floor.fillStyle(i % 3 ? 0xffffff : 0x9f7fff, fade * twinkle).fillRect(z.x + Math.cos(a) * d, z.y + Math.sin(a) * d, 2, 2);
        }
        floor.lineStyle(3, 0x9f7fff, fade).strokeCircle(z.x, z.y, r);
        floor.lineStyle(1, 0xffffff, fade * 0.6).strokeCircle(z.x, z.y, Math.min(r, 20 + age * 260));
      } else if (z.kind === "hurricane") {
        floor.fillStyle(0x223040, 0.35 * fade).fillCircle(z.x, z.y, z.radius);
        floor.lineStyle(2, 0x9fd8ff, 0.5 * fade).strokeCircle(z.x, z.y, z.radius);
        sky.lineStyle(1, 0xaad4ff, 0.6 * fade);
        for (let i = 0; i < 40; i++) {
          const a = Math.random() * Math.PI * 2;
          const r = Math.sqrt(Math.random()) * z.radius;
          const rx = z.x + Math.cos(a) * r;
          const ry = z.y + Math.sin(a) * r;
          sky.lineBetween(rx, ry - 8, rx - 2, ry);
        }
        // The storm cloud, slowly turning.
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 2 + now / 2000;
          sky.fillStyle(i % 2 ? 0x3a4250 : 0x4a5464, 0.55 * fade);
          sky.fillCircle(z.x + Math.cos(a) * z.radius * 0.5, z.y - 70 + Math.sin(a) * z.radius * 0.15, z.radius * 0.2);
        }
        sky.fillStyle(0x2a3040, 0.6 * fade).fillCircle(z.x, z.y - 70, z.radius * 0.25);
        if (Math.random() < 0.35) {
          const a = Math.random() * Math.PI * 2;
          const r = Math.random() * z.radius;
          this.drawBolt(sky, z.x + Math.cos(a) * r, z.y + Math.sin(a) * r, fade);
        }
      } else if (z.kind === "city") {
        // Yaotsu's CREATOR: streets fill the ground and a skyline rises.
        floor.fillStyle(0x3a3e48, 0.55 * fade).fillCircle(z.x, z.y, z.radius);
        floor.lineStyle(1, 0xf2e6a0, 0.35 * fade);
        for (let d = -z.radius; d <= z.radius; d += 48) {
          const half = Math.sqrt(Math.max(0, z.radius * z.radius - d * d));
          floor.lineBetween(z.x + d, z.y - half, z.x + d, z.y + half);
          floor.lineBetween(z.x - half, z.y + d, z.x + half, z.y + d);
        }
        floor.lineStyle(3, 0xc8d4ec, 0.9 * fade).strokeCircle(z.x, z.y, z.radius);
        let img = this.zoneImages.get(id);
        if (!img) {
          img = this.add.image(z.x, z.y, "city").setOrigin(0.5, 0.72).setDepth(-2).setScale(2);
          this.zoneImages.set(id, img);
        }
        img.setAlpha(0.92 * fade);
      } else if (z.kind === "portalA" || z.kind === "portalB") {
        // PORTAL GUN: the user's swirling portal animations (blue in, pink out), standing on a glow on the ground.
        const color = z.kind === "portalA" ? "portalblue" : "portalpink";
        floor.fillStyle(z.kind === "portalA" ? 0x3aa8ff : 0xff3ad8, 0.3 * fade).fillEllipse(z.x, z.y, z.radius * 2, z.radius * 0.8);
        let img = this.zoneImages.get(id);
        if (!img) {
          img = this.add.image(z.x, z.y, `${color}_0`).setOrigin(0.5, 0.85).setDepth(z.y);
          this.zoneImages.set(id, img);
        }
        img.setTexture(`${color}_${Math.floor(now / 100) % PORTAL_FRAMES}`).setAlpha(fade);
      } else if (z.kind === "rewind") {
        floor.fillStyle(0x2a4aa0, 0.25 * fade).fillRect(0, 0, WORLD_W, WORLD_H);
      } else if (z.kind === "revive") {
        // REVIVE: a pillar of golden light where he got back up.
        sky.fillStyle(0xffe08a, 0.35 * fade).fillRect(z.x - 10, z.y - 120 * fade, 20, 120 * fade);
        sky.fillStyle(0xffffff, 0.5 * fade).fillRect(z.x - 3, z.y - 120 * fade, 6, 120 * fade);
        floor.lineStyle(2, 0xffd23f, fade).strokeCircle(z.x, z.y, z.radius * (1 - z.life / z.maxLife));
      } else if (z.kind === "truck") {
        // TRUCK SMASH: a shadow grows on the ground while the truck drops out of the sky.
        const left = z.life / z.maxLife;
        floor.fillStyle(0x000000, 0.35 * (1 - left)).fillEllipse(z.x, z.y, z.radius * 2 * (1.2 - left * 0.7), z.radius * (1.2 - left * 0.7));
        floor.lineStyle(1, 0xff4040, 0.6).strokeCircle(z.x, z.y, z.radius);
        let img = this.zoneImages.get(id);
        if (!img) {
          img = this.add.image(z.x, z.y, "truck").setOrigin(0.5, 0.9).setScale(3).setData("truck", true);
          this.zoneImages.set(id, img);
        }
        const drop = left * left * 420;
        img.setPosition(z.x, z.y - drop).setRotation(0.25 * left).setDepth(z.y + 50);
      } else if (z.kind === "frost") {
        // FROST SIGIL: a slowly turning circle of icy runes on the ground.
        const spin = now / 900;
        floor.fillStyle(0x9fe8ff, 0.14 * fade).fillCircle(z.x, z.y, z.radius);
        floor.lineStyle(2, 0xbff4ff, 0.85 * fade).strokeCircle(z.x, z.y, z.radius);
        floor.lineStyle(1, 0x6ad0ff, 0.8 * fade).strokeCircle(z.x, z.y, z.radius * 0.7);
        const star: { x: number; y: number }[] = [];
        for (let i = 0; i < 6; i++) {
          const a = spin + (i * Math.PI * 2) / 6;
          star.push({ x: z.x + Math.cos(a) * z.radius * 0.7, y: z.y + Math.sin(a) * z.radius * 0.7 });
          floor.fillStyle(0xe8fbff, fade).fillRect(z.x + Math.cos(-a) * z.radius * 0.86 - 1, z.y + Math.sin(-a) * z.radius * 0.86 - 1, 3, 3);
        }
        floor.lineStyle(1, 0xbff4ff, 0.7 * fade);
        for (let i = 0; i < 6; i++) floor.lineBetween(star[i].x, star[i].y, star[(i + 2) % 6].x, star[(i + 2) % 6].y);
      } else if (z.kind === "ice") {
        // Frozen solid: a block of ice around the victim, cracking as it thaws.
        const r = z.radius + 6;
        const thaw = z.life / z.maxLife;
        sky.fillStyle(0x9fe8ff, 0.45 * Math.min(1, thaw * 3)).fillRect(z.x - r, z.y - r * 2.2, r * 2, r * 2.4);
        sky.lineStyle(1, 0xe8fbff, 0.9 * Math.min(1, thaw * 3)).strokeRect(z.x - r, z.y - r * 2.2, r * 2, r * 2.4);
        sky.lineStyle(1, 0xffffff, 0.8 * thaw).lineBetween(z.x - r + 3, z.y - r * 2.2 + 3, z.x - r + 3, z.y - r);
        if (thaw < 0.35) sky.lineStyle(1, 0x3a8ac8, 0.8).lineBetween(z.x - r * 0.4, z.y - r * 1.8, z.x + r * 0.3, z.y - r * 0.3);
      } else if (z.kind === "castle") {
        // MOVING CASTLE: a huge walking castle, glided smoothly between server updates, with a shadow and dust.
        let img = this.zoneImages.get(id);
        if (!img) {
          img = this.add.image(z.x, z.y, "castle").setOrigin(0.5, 0.85).setScale(3.4);
          this.zoneImages.set(id, img);
          this.cameras.main.shake(200, 0.006);
        }
        const nx = img.x + (z.x - img.x) * 0.35;
        if (Math.abs(nx - img.x) > 0.01) img.setFlipX(nx < img.x);
        const gy: number = img.getData("gy") ?? z.y;
        const ny = gy + (z.y - gy) * 0.35;
        const step = Math.abs(Math.sin(now / 140));
        img.setPosition(nx, ny).setDepth(ny + 1);
        img.y = ny - step * 3;
        img.setData("gy", ny);
        img.setAlpha(Math.min(1, age / 0.3));
        floor.fillStyle(0x000000, 0.3).fillEllipse(nx, ny + 2, z.radius * 2.4, z.radius * 0.9);
        if (Math.random() < 0.4) this.sparks.explode(1, nx + (Math.random() - 0.5) * z.radius * 2, ny);
        if (Math.random() < 0.05) this.cameras.main.shake(80, 0.003);
      } else if (z.kind === "trojan") {
        // TROJAN HORSE: the wooden horse with its countdown; it shakes harder as the end nears.
        let img = this.zoneImages.get(id);
        if (!img) {
          img = this.add.image(z.x, z.y, "trojan").setOrigin(0.5, 0.92).setScale(2.4);
          this.zoneImages.set(id, img);
          const label = this.add.text(z.x, z.y, "", { fontFamily: "monospace", fontSize: "32px", color: "#ffd23f", stroke: "#000000", strokeThickness: 6 });
          this.zoneTexts.set(id, label.setOrigin(0.5, 1).setScale(0.5).setResolution(2).setDepth(1001));
          this.sparks.explode(16, z.x, z.y);
        }
        const left = Math.ceil(z.life);
        const shake = z.life < 3 ? (3 - z.life) * 1.2 : 0;
        img.setPosition(z.x + (Math.random() - 0.5) * shake, z.y).setDepth(z.y);
        if (z.life < 3 && Math.floor(now / 120) % 2 === 0) img.setTintFill(0xff6040);
        else img.clearTint();
        const label = this.zoneTexts.get(id)!;
        label.setText(String(left)).setPosition(z.x, z.y - img.displayHeight - 2).setColor(z.life < 3 ? "#ff5040" : "#ffd23f");
        floor.lineStyle(1, 0xff4040, 0.25 + (z.life < 3 ? 0.4 : 0)).strokeCircle(z.x, z.y, z.radius);
      } else if (z.kind === "tree") {
        // GROW TREE: a tree that stays for the whole round, with its healing circle.
        let img = this.zoneImages.get(id);
        if (!img) {
          img = this.add.image(z.x, z.y, "tree").setOrigin(0.5, 0.95).setScale(2.4);
          this.zoneImages.set(id, img);
          this.sparks.explode(8, z.x, z.y);
        }
        img.setDepth(z.y);
        floor.fillStyle(0x5aff8a, 0.06).fillCircle(z.x, z.y, 100);
        floor.lineStyle(1, 0x5aff8a, 0.35).strokeCircle(z.x, z.y, 100);
      } else if (z.kind === "shadow") {
        // SHADOW STEP: a dark copy of the ninja waits where the dash began.
        let img = this.zoneImages.get(id);
        if (!img) {
          const tex = this.textures.exists("hero_ninja_south") ? "hero_ninja_south" : "hero_ninja";
          const lay = heroArtLayout("ninja");
          img = this.add.image(z.x, z.y, tex).setOrigin(0.5, lay.originY).setScale(lay.scale).setTintFill(0x201030);
          this.zoneImages.set(id, img);
        }
        img.setDepth(z.y).setAlpha(0.55 + 0.15 * Math.sin(now / 120));
        floor.fillStyle(0x6a2aa0, 0.35).fillEllipse(z.x, z.y, 22, 8);
      } else if (z.kind === "smoke") {
        // A puff of smoke where the ninja vanishes or comes back.
        const t = 1 - z.life / z.maxLife;
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2;
          sky.fillStyle(0x8a8a9a, 0.6 * (1 - t)).fillCircle(z.x + Math.cos(a) * 12 * t, z.y - 8 + Math.sin(a) * 8 * t, 6 * (1 - t * 0.5));
        }
      } else if (z.kind === "holyshield") {
        // HOLY SHIELD: a golden dome spreads over the paladin's friends.
        const t = 1 - z.life / z.maxLife;
        floor.fillStyle(0xffe680, 0.25 * (1 - t)).fillCircle(z.x, z.y, z.radius * Math.min(1, t * 3));
        floor.lineStyle(3, 0xffd23f, 1 - t).strokeCircle(z.x, z.y, z.radius * Math.min(1, t * 3));
      } else if (z.kind === "landing") {
        // SKY LEAP: the shockwave ring where the monk lands.
        const t = 1 - z.life / z.maxLife;
        if (!this.zoneImages.has(id)) {
          this.zoneImages.set(id, this.add.image(z.x, z.y, "spark").setVisible(false));
          this.cameras.main.shake(200, 0.012);
          this.sparks.explode(18, z.x, z.y);
        }
        floor.fillStyle(0xffb040, 0.3 * (1 - t)).fillCircle(z.x, z.y, z.radius);
        floor.lineStyle(3, 0xffe0a0, 1 - t).strokeEllipse(z.x, z.y, z.radius * 2 * (0.5 + t * 0.7), z.radius * (0.5 + t * 0.7));
      } else if (z.kind === "petrify" || z.kind === "iceblock") {
        // REALITY: whoever is inside is now just a rock. ICE PRISON: a block of ice around them.
        const rock = z.kind === "petrify";
        let img = this.zoneImages.get(id);
        if (!img) {
          img = this.add.image(z.x, z.y, "rockstatue").setOrigin(0.5, 0.9).setScale(2.4).setVisible(rock);
          this.zoneImages.set(id, img);
          if (rock) this.sparks.explode(10, z.x, z.y - 8);
        }
        img.setPosition(z.x, z.y + 2).setDepth(z.y + 1);
        if (rock) {
          this.players.forEach((v) => {
            if (Math.hypot(v.body.x - z.x, v.body.y - z.y) < 14) {
              v.body.setAlpha(0);
              v.weapon?.setVisible(false);
              v.glitch?.forEach((g) => g.setVisible(false));
            }
          });
          this.enemies.forEach((v) => {
            if (Math.hypot(v.sprite.x - z.x, v.sprite.y - z.y) < 14) v.sprite.setAlpha(0);
          });
          if (Math.random() < 0.2) sky.fillStyle(0x2aff6a, 0.9).fillRect(z.x - 10 + Math.random() * 20, z.y - 18 + Math.random() * 16, 4, 1);
        } else {
          sky.fillStyle(0x9ad8ff, 0.4).fillRoundedRect(z.x - 13, z.y - 30, 26, 32, 3);
          sky.lineStyle(2, 0xe8f8ff, 0.9).strokeRoundedRect(z.x - 13, z.y - 30, 26, 32, 3);
          sky.lineStyle(1, 0xffffff, 0.8).lineBetween(z.x - 8, z.y - 26, z.x - 3, z.y - 14);
        }
      } else if (z.kind === "reap" || z.kind === "roar") {
        // SOUL REAP: a ghostly violet ring. DEMON ROAR: red shock rings.
        const t = 1 - z.life / z.maxLife;
        const c = z.kind === "reap" ? 0x9a4aff : 0xff3a2a;
        floor.lineStyle(4, c, 1 - t).strokeCircle(z.x, z.y, z.radius * (0.4 + 0.6 * t));
        floor.lineStyle(2, 0xffffff, 0.6 * (1 - t)).strokeCircle(z.x, z.y, z.radius * (0.2 + 0.8 * t));
        if (z.kind === "reap" && Math.random() < 0.5) sky.fillStyle(0xc8a0ff, 1 - t).fillCircle(z.x + (Math.random() - 0.5) * z.radius, z.y - Math.random() * 20 - t * 20, 2);
      } else if (z.kind === "scythecut") {
        // DEATH'S DOOR: a violet scythe slash across the victim.
        const t = 1 - z.life / z.maxLife;
        sky.lineStyle(5, 0x6a1aff, 0.7 * (1 - t)).lineBetween(z.x - 18, z.y - 26, z.x + 16, z.y + 4);
        sky.lineStyle(2, 0xf0d8ff, 1 - t).lineBetween(z.x - 18, z.y - 26, z.x + 16, z.y + 4);
      } else if (z.kind === "roots") {
        // ROOT SNARE: roots burst up in a ring.
        const t = 1 - z.life / z.maxLife;
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2 + i;
          const r = z.radius * ((i % 3) + 1) / 3.2;
          const rx = z.x + Math.cos(a) * r;
          const ry = z.y + Math.sin(a) * r * 0.6;
          const h = 14 * Math.sin(Math.min(1, t * 3) * Math.PI / 2) * (1 - t);
          sky.lineStyle(3, 0x5a3a1a, 1 - t * 0.6).lineBetween(rx, ry, rx + 3, ry - h);
          sky.lineStyle(1, 0x7fdc5a, 1 - t * 0.6).lineBetween(rx + 1, ry - h * 0.5, rx + 4, ry - h);
        }
        floor.lineStyle(2, 0x7fdc5a, 0.5 * (1 - t)).strokeCircle(z.x, z.y, z.radius);
      } else if (z.kind === "jackbox") {
        // JACK-IN-THE-BOX: a gift box, with a little ring showing how close is too close.
        let img = this.zoneImages.get(id);
        if (!img) {
          img = this.add.image(z.x, z.y, "jackbox").setOrigin(0.5, 0.9).setScale(2);
          this.zoneImages.set(id, img);
        }
        img.setDepth(z.y).setY(z.y + Math.sin(now / 150) * 0.8);
        floor.lineStyle(1, 0xc84aff, 0.35).strokeCircle(z.x, z.y, z.radius);
      } else if (z.kind === "jackpop" || z.kind === "confettiboom") {
        // The box springs (a spring and a grinning head), or the confetti bomb goes off.
        const t = 1 - z.life / z.maxLife;
        if (!this.zoneImages.has(id)) {
          this.zoneImages.set(id, this.add.image(z.x, z.y, "spark").setVisible(false));
          this.cameras.main.shake(150, 0.01);
        }
        const cols = [0xff3a5a, 0xffd23f, 0x3ad8ff, 0x7fdc5a, 0xc84aff];
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * Math.PI * 2 + i * 0.7;
          const r = z.radius * t * (0.6 + (i % 4) * 0.15);
          sky.fillStyle(cols[i % cols.length], 1 - t).fillRect(z.x + Math.cos(a) * r, z.y - 10 + Math.sin(a) * r * 0.7 + 20 * t * t, 3, 2);
        }
        if (z.kind === "jackpop") {
          const h = 26 * Math.min(1, t * 4);
          sky.lineStyle(2, 0xd8d8e0, 1 - t).lineBetween(z.x, z.y - 4, z.x, z.y - 4 - h);
          sky.fillStyle(0xffd8b0, 1 - t).fillCircle(z.x, z.y - 8 - h, 6);
          sky.fillStyle(0xc84aff, 1 - t).fillTriangle(z.x - 6, z.y - 12 - h, z.x + 6, z.y - 12 - h, z.x, z.y - 22 - h);
        }
      } else if (z.kind === "confetti") {
        // SWITCHEROO: the confetti bomb fizzing on the spot.
        const blink = Math.floor(now / 80) % 2 === 0;
        sky.fillStyle(0xc84aff, 1).fillCircle(z.x, z.y - 6, 5);
        sky.fillStyle(blink ? 0xffd23f : 0xff3a5a, 1).fillRect(z.x - 1, z.y - 13, 2, 3);
        floor.lineStyle(1, 0xffd23f, 0.6).strokeCircle(z.x, z.y, z.radius);
      } else if (z.kind === "anvil" || z.kind === "meteor" || z.kind === "dive") {
        // Something heavy comes down out of the sky: its shadow grows on the landing spot.
        const left = z.life / z.maxLife;
        floor.fillStyle(0x000000, 0.4 * (1 - left)).fillEllipse(z.x, z.y, z.radius * 2 * (1.1 - left * 0.6), z.radius * (1.1 - left * 0.6));
        floor.lineStyle(1, z.kind === "meteor" ? 0xff6a1a : 0xffd23f, 0.7).strokeCircle(z.x, z.y, z.radius);
        let img = this.zoneImages.get(id);
        if (!img) {
          img = this.add.image(z.x, z.y, z.kind === "dive" ? "spark" : z.kind).setOrigin(0.5, 0.9).setScale(z.kind === "meteor" ? 3.4 : 2.6);
          if (z.kind === "dive") img.setVisible(false);
          this.zoneImages.set(id, img);
        }
        const drop = left * left * 380;
        img.setPosition(z.x + (z.kind === "meteor" ? drop * 0.5 : 0), z.y - drop).setDepth(z.y + 50);
        if (z.kind === "meteor" && Math.random() < 0.6) this.sparks.explode(1, img.x, img.y - 10);
        if (z.kind === "dive") {
          // the lance point coming down
          const h = drop + 6;
          sky.lineStyle(3, 0x9ab8ff, 1).lineBetween(z.x, z.y - h - 30, z.x, z.y - h);
          sky.fillStyle(0xffffff, 1).fillTriangle(z.x - 3, z.y - h, z.x + 3, z.y - h, z.x, z.y - h + 7);
        }
      } else if (z.kind === "embers") {
        // METEOR crater: the ground keeps burning.
        floor.fillStyle(0x3a1a0a, 0.5 * fade).fillCircle(z.x, z.y, z.radius);
        floor.lineStyle(2, 0xff6a1a, 0.6 * fade).strokeCircle(z.x, z.y, z.radius);
        if (Math.random() < 0.5) {
          const a = Math.random() * Math.PI * 2;
          const r = Math.random() * z.radius;
          sky.fillStyle(Math.random() < 0.5 ? 0xff8a1a : 0xffd23f, fade).fillRect(z.x + Math.cos(a) * r, z.y + Math.sin(a) * r - Math.random() * 10, 2, 3);
        }
      } else if (z.kind === "flame") {
        // FLAME DASH: the trail left burning.
        const flick = 0.7 + Math.random() * 0.3;
        sky.fillStyle(0xff6a1a, 0.6 * fade * flick).fillTriangle(z.x - 6, z.y, z.x + 6, z.y, z.x + (Math.random() - 0.5) * 3, z.y - 12 * flick);
        sky.fillStyle(0xffd23f, 0.8 * fade * flick).fillTriangle(z.x - 3, z.y, z.x + 3, z.y, z.x, z.y - 7 * flick);
      } else if (z.kind === "quake") {
        // EARTHQUAKE: cracks in the ground and a constant rumble.
        if (!this.zoneImages.has(id)) this.zoneImages.set(id, this.add.image(z.x, z.y, "spark").setVisible(false));
        if (Math.random() < 0.3) this.cameras.main.shake(80, 0.004);
        floor.fillStyle(0x6a5a4a, 0.25 * fade).fillCircle(z.x, z.y, z.radius);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + 0.3;
          floor.lineStyle(2, 0x2a1a0a, 0.8 * fade).lineBetween(z.x + Math.cos(a) * 10, z.y + Math.sin(a) * 6, z.x + Math.cos(a + 0.2) * z.radius * 0.6, z.y + Math.sin(a + 0.2) * z.radius * 0.4);
          floor.lineStyle(2, 0x2a1a0a, 0.8 * fade).lineBetween(z.x + Math.cos(a + 0.2) * z.radius * 0.6, z.y + Math.sin(a + 0.2) * z.radius * 0.4, z.x + Math.cos(a - 0.1) * z.radius, z.y + Math.sin(a - 0.1) * z.radius * 0.7);
        }
        if (Math.random() < 0.4) this.sparks.explode(1, z.x + (Math.random() - 0.5) * z.radius * 1.6, z.y + (Math.random() - 0.5) * z.radius);
      } else if (z.kind === "blizzard") {
        // BLIZZARD: a whirl of snow over the area.
        floor.fillStyle(0xbfe8ff, 0.18 * fade).fillCircle(z.x, z.y, z.radius);
        floor.lineStyle(2, 0xe8f8ff, 0.5 * fade).strokeCircle(z.x, z.y, z.radius);
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * Math.PI * 2 + now / 400 + i;
          const r = z.radius * (((i * 37) % 100) / 100);
          sky.fillStyle(0xffffff, 0.9 * fade).fillRect(z.x + Math.cos(a) * r, z.y + Math.sin(a) * r * 0.8 - 10, 2, 2);
        }
      } else if (z.kind === "lancetrail") {
        // PIERCING CHARGE: speed lines along the charge.
        const t = 1 - z.life / z.maxLife;
        floor.lineStyle(10, 0x9ab8ff, 0.3 * (1 - t)).strokeCircle(z.x, z.y, 0.1);
      } else if (z.kind === "totem") {
        // HEAL TOTEM: a crucifix with a soft holy glow, green rings pulsing out over the healing area.
        let img = this.zoneImages.get(id);
        if (!img) {
          img = this.add.image(z.x, z.y, "totem").setOrigin(0.5, 0.97).setScale(1.5);
          this.zoneImages.set(id, img);
        }
        img.setDepth(z.y).setAlpha(fade);
        const pulse = (now / 500) % 1;
        // warm light behind the cross: soft layered gold discs round the head and a glow at the foot
        const breathe = 0.75 + 0.25 * Math.sin(now / 320);
        for (let i = 0; i < 4; i++) {
          floor.fillStyle(0xfff0a0, 0.07 * fade * breathe).fillCircle(z.x, z.y - 44, 12 + i * 7);
        }
        floor.fillStyle(0xffe27a, 0.16 * fade * breathe).fillEllipse(z.x, z.y, 56, 18);
        if (Math.random() < 0.25) {
          // golden motes drift up past the cross
          const mx = z.x + (Math.random() - 0.5) * 40;
          const my = z.y - 10 - Math.random() * 50;
          sky.fillStyle(0xfff3b0, 0.85 * fade).fillRect(mx, my, 1, 1);
        }
        floor.fillStyle(0x5aff8a, 0.1 * fade).fillCircle(z.x, z.y, z.radius);
        floor.lineStyle(2, 0x5aff8a, 0.7 * fade).strokeCircle(z.x, z.y, z.radius);
        floor.lineStyle(2, 0xb8ffc8, (1 - pulse) * fade).strokeCircle(z.x, z.y, z.radius * pulse);
        if (Math.random() < 0.3) {
          // little green crosses float up
          const a = Math.random() * Math.PI * 2;
          const r = Math.random() * z.radius;
          const px = z.x + Math.cos(a) * r;
          const py = z.y + Math.sin(a) * r - ((now / 10) % 12);
          sky.fillStyle(0x5aff8a, 0.9 * fade).fillRect(px - 2, py, 5, 1).fillRect(px, py - 2, 1, 5);
        }
      } else if (z.kind === "palm") {
        // GIANT PALM: a shadow grows while the huge hand comes down out of the sky.
        const left = z.life / z.maxLife;
        floor.fillStyle(0x000000, 0.4 * (1 - left)).fillEllipse(z.x, z.y, z.radius * 2 * (1.1 - left * 0.6), z.radius * (1.1 - left * 0.6));
        floor.lineStyle(1, 0xffd23f, 0.7).strokeCircle(z.x, z.y, z.radius);
        let img = this.zoneImages.get(id);
        if (!img) {
          img = this.add.image(z.x, z.y, "palm").setOrigin(0.5, 0.9).setScale(3.4).setData("slam", z.radius);
          this.zoneImages.set(id, img);
        }
        img.setPosition(z.x, z.y - left * left * 380).setDepth(z.y + 50);
      } else if (z.kind === "sticky") {
        // STICKY BOMB: a little bomb with a blinking light, getting faster.
        const blink = Math.floor(now / (40 + 160 * (z.life / z.maxLife))) % 2 === 0;
        sky.fillStyle(0x2a2a30, 1).fillCircle(z.x, z.y - 8, 4);
        sky.fillStyle(blink ? 0xff3030 : 0x601010, 1).fillRect(z.x - 1, z.y - 13, 2, 2);
        if (blink) sky.lineStyle(1, 0xff3030, 0.6).strokeCircle(z.x, z.y - 8, 7);
      } else if (z.kind === "yoyo") {
        // YOYO: the string runs from the Volt Kid's hand to the yoyo.
        let best = Infinity;
        let hand: Phaser.GameObjects.Image | undefined;
        state.players.forEach((q: any, qid: string) => {
          const v = this.players.get(qid);
          if (!v || heroOf(q.hero).skill2?.kind !== "yoyo") return;
          const d = Math.hypot(v.body.x - z.x, v.body.y - z.y);
          if (d < best) [best, hand] = [d, v.body];
        });
        if (hand) sky.lineStyle(1, 0xffffff, 0.9).lineBetween(hand.x, hand.y - 8, z.x, z.y - 6);
        sky.fillStyle(0x3aa8ff, 1).fillCircle(z.x, z.y - 6, 4);
        sky.lineStyle(1, 0xffffff, 1).strokeCircle(z.x, z.y - 6, 4);
      } else if (z.kind === "sacrifice") {
        // SACRIFICE: a blade runs through, and blood sprays.
        const t = 1 - z.life / z.maxLife;
        sky.lineStyle(3, 0xd8dce8, 1 - t).lineBetween(z.x - 14, z.y - 22, z.x + 10, z.y + 2);
        sky.lineStyle(1, 0xffffff, 1 - t).lineBetween(z.x - 14, z.y - 23, z.x + 10, z.y + 1);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          sky.fillStyle(0xd0202a, 1 - t).fillRect(z.x + Math.cos(a) * 18 * t, z.y - 10 + Math.sin(a) * 12 * t + 10 * t * t, 2, 2);
        }
      } else if (z.kind === "slam") {
        // GRAB SLAM: dust and a shockwave where the target hits the ground.
        const t = 1 - z.life / z.maxLife;
        if (!this.zoneImages.has(id)) {
          this.zoneImages.set(id, this.add.image(z.x, z.y, "spark").setVisible(false));
          this.cameras.main.shake(300, 0.02);
          this.sparks.explode(24, z.x, z.y);
        }
        floor.lineStyle(3, 0xc8a878, 1 - t).strokeEllipse(z.x, z.y, z.radius * 2 * (0.4 + t), z.radius * (0.4 + t));
        floor.fillStyle(0x6a5a4a, 0.4 * (1 - t)).fillEllipse(z.x, z.y, z.radius * 1.4, z.radius * 0.6);
      } else if (z.kind === "anchor") {
        // ODM GEAR: the hook bitten into the wall.
        sky.fillStyle(0x8a8a92, 1).fillCircle(z.x, z.y - 6, 2.5);
        sky.lineStyle(1, 0xffffff, 0.8).strokeCircle(z.x, z.y - 6, 4 * fade);
      } else if (z.kind === "parry") {
        // A shot knocked away by a swing: a bright star burst and a ring.
        const t = 1 - z.life / z.maxLife;
        sky.lineStyle(2, 0xffffff, 1 - t).strokeCircle(z.x, z.y, 3 + 12 * t);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + 0.3;
          const r0 = 2 + 8 * t;
          sky.lineStyle(2, i % 2 ? 0xffd400 : 0xffffff, 1 - t);
          sky.lineBetween(z.x + Math.cos(a) * r0, z.y + Math.sin(a) * r0, z.x + Math.cos(a) * (r0 + 6), z.y + Math.sin(a) * (r0 + 6));
        }
        if (!this.seenParry.has(id)) {
          this.seenParry.add(id);
          this.sparks.explode(6, z.x, z.y);
          if (this.seenParry.size > 200) this.seenParry.clear();
        }
      } else if (z.kind === "whip") {
        // SHADOW WHIP: a black whip lashes out from the Green Rookie, then coils around the target's legs.
        const age = z.maxLife - z.life;
        if (age < 0.35) {
          let from: any;
          let best = Infinity;
          state.players.forEach((q: any) => {
            if (q.dead || (heroOf(q.hero).formOf ?? q.hero) !== "deku") return;
            const d = Math.hypot(q.x - z.x, q.y - z.y);
            if (d < best && d > 4) [best, from] = [d, q];
          });
          if (from) {
            const reach = Math.min(1, age / 0.12);
            const ex = from.x + (z.x - from.x) * reach;
            const ey = from.y + (z.y - from.y) * reach;
            for (const [w, c] of [[4, 0x2a1240], [2, 0x0a0a0a]] as const) {
              sky.lineStyle(w, c, 1 - age / 0.35).beginPath();
              sky.moveTo(from.x, from.y - 6);
              for (let i = 1; i <= 8; i++) {
                const k = i / 8;
                const wave = Math.sin(k * Math.PI * 3 + now / 40) * 4 * (1 - k);
                const lx = from.x + (ex - from.x) * k;
                const ly = from.y - 6 + (ey - from.y) * k;
                const len = Math.hypot(ex - from.x, ey - from.y) || 1;
                sky.lineTo(lx - ((ey - from.y) / len) * wave, ly + ((ex - from.x) / len) * wave);
              }
              sky.strokePath();
            }
          }
        }
        // Coils round the legs, with a dark glow while they hold.
        const fade = Math.min(1, z.life / 0.3);
        floor.fillStyle(0x6a2aa0, 0.45 * fade).fillEllipse(z.x, z.y + 4, 34, 11);
        for (let i = 0; i < 3; i++) {
          const yy = z.y - 4 + i * 4;
          sky.lineStyle(3, 0x9a4aff, 0.5 * fade).strokeEllipse(z.x, yy, 24 + Math.sin(now / 90 + i) * 2, 7);
          sky.lineStyle(2, 0x0a0a0a, 0.95 * fade).strokeEllipse(z.x, yy, 22 + Math.sin(now / 90 + i) * 2, 6);
        }
      } else if (z.kind === "solve") {
        // SOLVE IT: a lock-on reticle snaps shut around the target.
        const t = 1 - z.life / z.maxLife;
        const r = z.radius * (1 + 2 * Math.max(0, 1 - t * 4));
        sky.lineStyle(2, 0xff2a3a, 1 - t * 0.6).strokeCircle(z.x, z.y - 8, r);
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2 + t * 2;
          sky.lineBetween(z.x + Math.cos(a) * (r - 4), z.y - 8 + Math.sin(a) * (r - 4), z.x + Math.cos(a) * (r + 6), z.y - 8 + Math.sin(a) * (r + 6));
        }
        sky.fillStyle(0xff2a3a, 1 - t).fillCircle(z.x, z.y - 8, 2);
      } else if (z.kind === "bolt") {
        // SEVENTH FORM: the lane keeps crackling with golden lightning.
        const fade = Math.min(1, z.life / 0.4);
        floor.fillStyle(0xffd400, 0.06 * fade).fillCircle(z.x, z.y, z.radius);
        if (Math.random() < 0.18) this.drawBolt(sky, z.x + (Math.random() - 0.5) * z.radius, z.y + (Math.random() - 0.5) * z.radius, fade, 0xffc400);
        sky.lineStyle(1, 0xfff07a, 0.7 * fade).beginPath();
        let bx = z.x - z.radius * 0.6;
        let by = z.y + (Math.random() - 0.5) * z.radius;
        sky.moveTo(bx, by);
        for (let i = 0; i < 4; i++) {
          bx += z.radius * 0.3;
          by = z.y + (Math.random() - 0.5) * z.radius;
          sky.lineTo(bx, by);
        }
        sky.strokePath();
      } else if (z.kind === "dashkick") {
        // FLASH KICK: the kick lands with a starburst.
        const t = 1 - z.life / z.maxLife;
        sky.lineStyle(2, 0xffffff, 1 - t);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          sky.lineBetween(z.x + Math.cos(a) * 6, z.y - 6 + Math.sin(a) * 6, z.x + Math.cos(a) * (10 + 22 * t), z.y - 6 + Math.sin(a) * (10 + 22 * t));
        }
        sky.fillStyle(0xffd23f, 0.8 * (1 - t)).fillCircle(z.x, z.y - 6, 6 + 10 * t);
      } else if (z.kind === "boom") {
        // TNT: a fireball and a shockwave ring.
        const t = 1 - z.life / z.maxLife;
        if (!this.zoneImages.has(id)) {
          this.zoneImages.set(id, this.add.image(z.x, z.y, "spark").setVisible(false));
          this.cameras.main.shake(250, 0.015);
          this.sparks.explode(30, z.x, z.y);
        }
        sky.fillStyle(0xffd23f, 0.8 * (1 - t)).fillCircle(z.x, z.y - 4, z.radius * 0.5 * (0.5 + t));
        sky.fillStyle(0xff6a2a, 0.6 * (1 - t)).fillCircle(z.x, z.y - 4, z.radius * (0.4 + 0.6 * t));
        floor.lineStyle(3, 0xffffff, 1 - t).strokeCircle(z.x, z.y, z.radius * t);
      } else if (z.kind === "rockrise") {
        // STONE WALL: the ground splits and dust bursts out as each rock shoots up.
        const t = 1 - z.life / z.maxLife;
        const seed = (z.x * 7 + z.y * 13) % 6.283;
        floor.lineStyle(1, 0x3a2a1c, 0.8 * (1 - t));
        for (let i = 0; i < 4; i++) {
          const a = seed + (i * Math.PI) / 2;
          const r = 7 + 9 * Math.min(1, t * 2.5);
          floor.lineBetween(z.x + Math.cos(a) * 4, z.y + Math.sin(a) * 2 + 3, z.x + Math.cos(a + 0.3) * r, z.y + Math.sin(a + 0.3) * r * 0.5 + 3);
        }
        for (let i = 0; i < 5; i++) {
          const a = seed + i * 1.26;
          const d = 4 + 14 * t;
          sky.fillStyle(i % 2 ? 0xc8b896 : 0xa89878, 0.55 * (1 - t)).fillCircle(z.x + Math.cos(a) * d, z.y + 4 + Math.sin(a) * d * 0.45 - 6 * t, 2.5 + 3 * t);
        }
      } else if (z.kind === "rockbreak") {
        // A STONE WALL rock crumbles: chunks hop off and tumble down, and the dust settles.
        const t = 1 - z.life / z.maxLife;
        const seed = (z.x * 7 + z.y * 13) % 6.283;
        const cols = [0x86735a, 0xa8946f, 0x5e4d3a, 0xc4b394];
        floor.fillStyle(0xb8a888, 0.5 * (1 - t)).fillEllipse(z.x, z.y + 6, 14 + 22 * t, 6 + 8 * t);
        for (let i = 0; i < 8; i++) {
          const a = seed + i * 0.785;
          const spd = 10 + ((i * 37) % 11);
          const cx = z.x + Math.cos(a) * spd * t;
          const cy = z.y - 8 + Math.sin(a) * spd * 0.4 * t - 22 * t + 34 * t * t; // up, then down
          const size = 2 + (i % 3);
          sky.fillStyle(cols[i % 4], 1 - t * t).fillRect(cx - size / 2, cy - size / 2, size, size);
        }
      } else if (z.kind === "rockhit") {
        // A foe's shot smashes on the STONE WALL: a spray of grit.
        const t = 1 - z.life / z.maxLife;
        sky.lineStyle(1, 0xe2d6b4, 1 - t);
        for (let i = 0; i < 5; i++) {
          const a = (z.x + z.y + i * 1.3) % 6.283;
          sky.lineBetween(z.x + Math.cos(a) * 2 * (1 + 3 * t), z.y + Math.sin(a) * 2 * (1 + 3 * t), z.x + Math.cos(a) * (4 + 8 * t), z.y + Math.sin(a) * (4 + 8 * t));
        }
      } else if (z.kind === "build") {
        const t = 1 - z.life / z.maxLife;
        floor.lineStyle(2, 0xc8ffc8, 1 - t).strokeRect(z.x - 10 - 8 * t, z.y - 10 - 8 * t, 20 + 16 * t, 20 + 16 * t);
      } else if (z.kind === "craftbuff") {
        // Crafted! Golden rings rise around him: damage x2 for good.
        const t = 1 - z.life / z.maxLife;
        for (let i = 0; i < 3; i++) sky.lineStyle(2, 0xffd23f, 1 - t).strokeEllipse(z.x, z.y - 40 * t - i * 10, 30, 10);
      } else if (z.kind === "asgard") {
        // Loki's illusion: golden Asgard rises out of the ground.
        floor.fillStyle(0xffd86a, 0.16 * fade).fillCircle(z.x, z.y, z.radius);
        floor.lineStyle(3, 0xe7b83a, 0.9 * fade).strokeCircle(z.x, z.y, z.radius);
        floor.lineStyle(1, 0xfff0b0, 0.6 * fade).strokeCircle(z.x, z.y, z.radius - 6 + Math.sin(now / 200) * 3);
        let img = this.zoneImages.get(id);
        if (!img) {
          img = this.add.image(z.x, z.y, "asgard").setOrigin(0.5, 0.8).setDepth(-2).setScale(2.6);
          this.zoneImages.set(id, img);
        }
        img.setAlpha(0.9 * fade);
        for (let i = 0; i < 8; i++) {
          const a = Math.random() * Math.PI * 2;
          const r = Math.random() * z.radius;
          floor.fillStyle(0xfff4c0, fade).fillRect(z.x + Math.cos(a) * r, z.y + Math.sin(a) * r, 1, 1);
        }
      }
    });
    for (const [id, img] of this.zoneImages) {
      if (seen.has(id)) continue;
      if (img.getData("slam")) {
        // The giant palm hits the ground.
        this.effects.push({ kind: "blast", x: img.x, y: img.y, aim: 0, range: img.getData("slam"), arc: 1, age: 0, life: 0.45 });
        this.cameras.main.shake(300, 0.02);
        this.sparks.explode(30, img.x, img.y);
      }
      if (img.getData("truck")) {
        // The truck hits the ground.
        this.effects.push({ kind: "blast", x: img.x, y: img.y, aim: 0, range: 60, arc: 1, age: 0, life: 0.45 });
        this.cameras.main.shake(400, 0.025);
        this.sparks.explode(40, img.x, img.y);
      }
      img.destroy();
      this.zoneImages.delete(id);
    }
    for (const id of this.zoltraks) if (!seen.has(id)) this.zoltraks.delete(id);
    for (const [id, label] of this.zoneTexts) {
      if (seen.has(id)) continue;
      label.destroy();
      this.zoneTexts.delete(id);
    }
  }

  private syncBullets(state: any, dt: number) {
    const seen = new Set<string>();
    state.bullets.forEach((b: any, id: string) => {
      seen.add(id);
      let sprite = this.bullets.get(id);
      if (!sprite) {
        const hawk = b.kind.startsWith("fxo:hawkwave");
        const roach = b.kind.startsWith("fxo:roach");
        const texture = hawk ? "hawkwave_3" : roach ? "roach_0" : b.kind.startsWith("fxo:") ? fxShotTexture(this, b.kind) : b.kind.startsWith("note:") ? this.noteTexture(b.kind) : b.kind.startsWith("card") ? b.kind : BULLET_TEXTURE[b.kind] ?? "snipe";
        sprite = this.add.image(b.x, b.y, texture).setDepth(900).setData("kind", b.kind);
        if (b.kind === "wave" || b.kind === "snipe" || b.kind === "bullet" || b.kind === "slash" || b.kind === "godslash" || b.kind === "laser" || b.kind === "knife") sprite.setRotation(Math.atan2(b.vy, b.vx));
        if (b.kind.startsWith("card")) sprite.setScale(1.3);
        if (b.kind === "wave") sprite.setScale(1.6);
        if (b.kind === "godslash") sprite.setScale(1.1); // his own slashes look like the heroes' sword waves, not the boss's red ones
        if (b.kind === "fireball") sprite.setScale(1.6);
        if (b.kind === "stone") sprite.setScale(1.2);
        if (b.kind === "sonic") sprite.setScale(1.3).setRotation(Math.atan2(b.vy, b.vx));
        if (b.kind === "boulder") sprite.setScale(1.6);
        if (b.kind === "arrow" || b.kind === "bigarrow" || b.kind === "iceshard") sprite.setRotation(Math.atan2(b.vy, b.vx));
        if (b.kind === "axe") sprite.setScale(1.6);
        if (b.kind === "ball" || b.kind === "pebble" || b.kind === "firebolt") sprite.setScale(1.3);
        if (b.kind === "bigarrow") sprite.setScale(1.3);
        if (b.kind === "leafstorm") sprite.setScale(2);
        if (b.kind === "bluebolt") sprite.setScale(1.3);
        if (b.kind.startsWith("fxo:blade") || b.kind.startsWith("fxo:spike") || roach) sprite.setRotation(Math.atan2(b.vy, b.vx));
        if (b.kind.startsWith("fxo:firearrow")) sprite.setAlpha(0).setData("fire", Math.atan2(b.vy, b.vx)); // drawn as fire by drawFireArrows
        if (roach) {
          // COCKROACH SHOT: a real-looking roach (art/props/roach_N.png, facing right), pivot on its body.
          sprite.setOrigin(ROACH_ORIGIN_X, 0.5).setScale(ROACH_SCALE * (0.85 + Math.random() * 0.3)).setDepth(899);
          sprite.setData("t", Math.random()).setData("seed", Math.random() * 6.28).setData("ox", 0).setData("oy", 0);
        }
        if (b.kind.startsWith("note:")) sprite.setScale(1.2);
        if (hawk) {
          // BLACK BLADE WAVE: the user's crimson thrust, launched with its wind-up frames where it leaves the blade.
          const a = Math.atan2(b.vy, b.vx);
          sprite.setRotation(a).setScale(0.3).setOrigin(0.75, 0.5).setBlendMode(Phaser.BlendModes.ADD);
          this.playFrameList(["hawkwave_0", "hawkwave_1", "hawkwave_2"], 60, b.x, b.y, a, 0.15, 0.5, 0.45, false);
        }
        this.bullets.set(id, sprite);
      }
      // Bullets fly in straight lines, so extrapolate locally and drift toward the server.
      if (!(state.timeStop > 0)) {
        sprite.x += b.vx * dt;
        sprite.y += b.vy * dt;
      }
      if (b.kind === "banana" || b.kind === "boulder" || b.kind === "shuriken" || b.kind === "leaf" || b.kind === "leafstorm" || b.kind === "axe" || b.kind === "pebble") sprite.rotation += dt * (b.kind === "axe" ? 20 : 12); // spinning throws
      if (b.kind.startsWith("fxo:star")) sprite.rotation += dt * 14;
      if (b.kind.startsWith("fxo:") && sprite.getData("home")) sprite.setRotation(Math.atan2(b.vy, b.vx));
      if (b.kind === "missile") {
        sprite.setRotation(Math.atan2(b.vy, b.vx)); // homing missiles turn as they chase
        if (Math.random() < 0.4) this.sparks.explode(1, sprite.x - b.vx * 0.03, sprite.y - b.vy * 0.03);
      }
      if (b.kind.startsWith("fxo:roach")) {
        // Scuttle: legs cycle fast, the body zig-zags a little and the heading twitches.
        const ox = sprite.getData("ox") as number;
        const oy = sprite.getData("oy") as number;
        sprite.x -= ox;
        sprite.y -= oy;
        const t = (sprite.getData("t") as number) + dt;
        const seed = sprite.getData("seed") as number;
        sprite.setData("t", t);
        sprite.setTexture(`roach_${Math.floor(t * ROACH_STEPS) % 4}`);
        const heading = Math.atan2(b.vy, b.vx);
        const side = Math.sin(t * 17 + seed) * ROACH_WOBBLE;
        sprite.setRotation(heading + Math.cos(t * 17 + seed) * 0.28);
        sprite.setData("ox", -Math.sin(heading) * side).setData("oy", Math.cos(heading) * side);
        sprite.x += (b.x - sprite.x) * 0.2 - Math.sin(heading) * side;
        sprite.y += (b.y - sprite.y) * 0.2 + Math.cos(heading) * side;
        return;
      }
      sprite.x += (b.x - sprite.x) * 0.2;
      sprite.y += (b.y - sprite.y) * 0.2;
    });
    for (const [id, sprite] of this.bullets) {
      if (seen.has(id)) continue;
      const kind = sprite.getData("kind");
      if (kind === "air" || kind === "dragonfire") {
        const radius = kind === "air" ? HEROES.doraemon.aoe : HEROES.flamedragon.aoe;
        this.effects.push({ kind: "blast", x: sprite.x, y: sprite.y, aim: 0, range: radius, arc: kind === "dragonfire" ? 1 : 0, age: 0, life: 0.3 });
      }
      if (kind === "missile") {
        this.effects.push({ kind: "blast", x: sprite.x, y: sprite.y, aim: 0, range: 14, arc: 1, age: 0, life: 0.25 });
        this.sparks.explode(6, sprite.x, sprite.y);
      }
      if (kind === "magic" || kind === "fireball") {
        const big = kind === "fireball";
        const radius = big ? HEROES.howl.skill.radius : HEROES.howl.aoe;
        this.effects.push({ kind: "blast", x: sprite.x, y: sprite.y, aim: 0, range: radius, arc: big ? 1 : 0, age: 0, life: big ? 0.45 : 0.3 });
        if (big) this.cameras.main.shake(180, 0.01);
      }
      if (kind === "firebolt") this.sparks.explode(3, sprite.x, sprite.y); // a small fireball just puffs out
      if (String(kind).startsWith("fxo:firearrow")) this.fireBurst(sprite.x, sprite.y, 16);
      // Enemy shots burst into sparks when they hit something or get cut down by a melee swing.
      if (kind === "enemy" || kind === "banana" || kind === "boulder" || kind === "slash") this.sparks.explode(5, sprite.x, sprite.y);
      sprite.destroy();
      this.bullets.delete(id);
    }
  }

  // ---------------------------------------------------------------- lava

  private drawLava(radius: number) {
    const r = Math.round(radius / 4) * 4;
    if (r === this.lavaDrawnRadius) return;
    this.lavaDrawnRadius = r;
    for (let ty = 0; ty < MAP_ROWS; ty++) {
      for (let tx = 0; tx < MAP_COLS; tx++) {
        const cx = tx * TILE + TILE / 2;
        const cy = ty * TILE + TILE / 2;
        if (inLava(cx, cy, r)) this.lavaLayer.putTileAt((tx + ty + this.lavaFrame) % 2, tx, ty);
        else this.lavaLayer.removeTileAt(tx, ty);
      }
    }
  }

  private animateLava() {
    this.lavaFrame = 1 - this.lavaFrame;
    this.lavaLayer.forEachTile((tile) => {
      if (tile.index >= 0) tile.index = (tile.x + tile.y + this.lavaFrame) % 2;
    });
  }
}

/**
 * Every screen shake in the game goes through here: about a third as strong and shorter than asked, never
 * stacking (a weaker shake while one runs is dropped), and none at all in low-effects mode. Many skills and
 * hits shook the screen at once, which read as lag.
 */
function calmShake(cam: Phaser.Cameras.Scene2D.Camera) {
  const c = cam as Phaser.Cameras.Scene2D.Camera & { calmed?: boolean };
  if (c.calmed) return;
  c.calmed = true;
  const shake = cam.shake.bind(cam);
  let until = 0;
  let strength = 0;
  cam.shake = ((duration = 100, intensity: number | Phaser.Math.Vector2 = 0.005) => {
    if (fxQuality.low) return cam;
    const asked = typeof intensity === "number" ? intensity : Math.max(intensity.x, intensity.y);
    const soft = Math.min(asked * 0.3, 0.004);
    const now = performance.now();
    if (now < until && soft <= strength) return cam;
    const ms = Math.min(duration * 0.6, 160);
    until = now + ms;
    strength = soft;
    return shake(ms, soft, true);
  }) as typeof cam.shake;
}
