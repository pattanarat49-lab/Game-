// Types of the Phaser stand-in the web game's effect code is ported onto (tools/port-web.mjs).
// Only for type checking the staged copy; at run time src/shared/webphaser.ts does the work and
// must offer the same names. Keep the two in step.

export interface WZone { kind: string; x: number; y: number; radius: number; life: number; maxLife: number }
export interface WBullet { kind: string; x: number; y: number; vx: number; vy: number; hostile: boolean }
export interface WEnemy { kind: string; x: number; y: number; stun: number; hp: number; maxHp: number }
export interface WPlayer { hero: string; x: number; y: number; dead: boolean; mode: number; buff: number; titan: number; stun: number; aim: number; owner: string; domain: number; active2: number; shield: number; big: number; stand: boolean; barrier: number; beam: number; latch: number; silence: number; taunt: number; revive: number }
export interface WPlayerView { body: WImage; heroId: string; spin?: number; weapon?: WImage; glitch?: WImage[]; attackSeq: number; skillSeq: number; skill2Seq: number }
export interface WState {
  stage: string;
  map: number;
  timeStop: number;
  timeStopBy: string;
  players: Map<string, WPlayer>;
  zones: Map<string, WZone>;
  bullets: Map<string, WBullet>;
  enemies: Map<string, WEnemy>;
}

export declare class WImage {
  x: number;
  y: number;
  alpha: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  width: number;
  height: number;
  visible: boolean;
  active: boolean;
  depth: number;
  scene: boolean;
  texture: { key: string };
  get scale(): number;
  get displayWidth(): number;
  get displayHeight(): number;
  setOrigin(x: number, y?: number): this;
  setScale(x: number, y?: number): this;
  setRotation(r: number): this;
  setAngle(d: number): this;
  setAlpha(a: number): this;
  setDepth(d: number): this;
  setTint(c: number): this;
  setTintFill(c: number): this;
  clearTint(): this;
  setBlendMode(m: number): this;
  setPosition(x: number, y?: number): this;
  setX(x: number): this;
  setY(y: number): this;
  setVisible(v: boolean): this;
  setTexture(key: string): this;
  setFlipX(v: boolean): this;
  setFlipY(v: boolean): this;
  setData(key: string, v: unknown): this;
  getData<T = unknown>(key: string): T;
  destroy(): void;
}

export declare class WText extends WImage {
  setText(s: string): this;
  setColor(c: string): this;
  setResolution(r: number): this;
}

export interface Pt { x: number; y: number }
export declare class WGraphics {
  clear(): this;
  fillStyle(color: number, alpha?: number): this;
  lineStyle(width: number, color: number, alpha?: number): this;
  fillCircle(x: number, y: number, r: number): this;
  strokeCircle(x: number, y: number, r: number): this;
  fillEllipse(x: number, y: number, w: number, h: number): this;
  strokeEllipse(x: number, y: number, w: number, h: number): this;
  fillRect(x: number, y: number, w: number, h: number): this;
  strokeRect(x: number, y: number, w: number, h: number): this;
  fillRoundedRect(x: number, y: number, w: number, h: number, r?: number): this;
  strokeRoundedRect(x: number, y: number, w: number, h: number, r?: number): this;
  lineBetween(x1: number, y1: number, x2: number, y2: number): this;
  fillTriangle(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number): this;
  strokeTriangle(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number): this;
  fillPoints(pts: Pt[], close?: boolean): this;
  strokePoints(pts: Pt[], close?: boolean): this;
  beginPath(): this;
  moveTo(x: number, y: number): this;
  lineTo(x: number, y: number): this;
  arc(x: number, y: number, r: number, a0: number, a1: number, anticlockwise?: boolean): this;
  slice(x: number, y: number, r: number, a0: number, a1: number, anticlockwise?: boolean): this;
  closePath(): this;
  strokePath(): this;
  fillPath(): this;
  setDepth(d: number): this;
}

export interface WSparks { explode(n: number, x: number, y: number): void }
export interface TweenProp { value?: number; from?: number; to?: number; ease?: string; duration?: number; delay?: number }
export interface TweenConfig {
  targets: unknown;
  duration?: number;
  delay?: number;
  ease?: string;
  yoyo?: boolean;
  repeat?: number;
  hold?: number;
  onComplete?: () => void;
  onUpdate?: () => void;
  [prop: string]: unknown;
}
export interface WTimer { remove(dispatch?: boolean): void; destroy(): void }
export interface WTimerConfig { delay: number; repeat?: number; loop?: boolean; callback: () => void }
export interface WRect { x: number; y: number; width: number; height: number; right: number; bottom: number; centerX: number; centerY: number }
export interface WCamera { shake(ms: number, intensity?: number): void; flash(ms: number, r?: number, g?: number, b?: number): void; worldView: WRect; zoom: number }

export declare class WebBase {
  room?: { sessionId: string; state: WState };
  players: Map<string, WPlayerView>;
  enemies: Map<string, { sprite: WImage }>;
  bullets: Map<string, WImage>;
  sparks: WSparks;
  fx: WGraphics;
  zoneFloor: WGraphics;
  zoneSky: WGraphics;
  beams: WGraphics;
  aim: number;
  charge2: number;
  pingMs: number;
  localAttackTimer: number;
  predicted: { x: number; y: number };
  add: {
    image(x: number, y: number, key: string): WImage;
    sprite(x: number, y: number, key: string): WImage;
    text(x: number, y: number, s: string, style?: Record<string, unknown>): WText;
    circle(x: number, y: number, r: number, color?: number, alpha?: number): WImage;
  };
  tweens: { add(cfg: TweenConfig): unknown };
  time: { now: number; delayedCall(ms: number, cb: () => void): WTimer; addEvent(cfg: WTimerConfig): WTimer };
  cameras: { main: WCamera };
  textures: { exists(key: string): boolean; get(key: string): { getSourceImage(): { width: number; height: number } } };
  nearness(x: number, y: number): number;
  noteTexture(kind: string): string;
}

export declare namespace Phaser {
  const BlendModes: { ADD: number; NORMAL: number; MULTIPLY: number; SCREEN: number };
  type Scene = WebBase;
  namespace GameObjects {
    type Image = WImage;
    type Sprite = WImage;
    type Arc = WImage;
    type Text = WText;
    type Graphics = WGraphics;
  }
  namespace Display {
    namespace Color {
      function GetColor(r: number, g: number, b: number): number;
      function HSVToRGB(h: number, s: number, v: number): { r: number; g: number; b: number };
    }
  }
  namespace Types {
    namespace Display {
      type ColorObject = { r: number; g: number; b: number };
    }
  }
}

export declare function heroFxStyle(id: string): { color: number; core: number; attack: string; bits: string[]; ring: string };
export declare function fxShotTexture(scene: WebBase, kind: string): string;
export declare function dashSound(...args: unknown[]): void;
export declare function heroArtLayout(id: string): { scale: number; originY: number };
