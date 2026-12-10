// Runs the web game's BootScene (which makes every texture) in a bare Phaser game and hands the
// textures to render-textures.mjs as PNG data URLs.
import Phaser from "phaser";
import { BootScene } from "../../../client/src/scenes/BootScene";
import { GameScene } from "../../../client/src/scenes/GameScene";
import { fxShotTexture } from "../../../client/src/fx";
import { HEROES } from "../../../shared/game";

/** Every combo shot kind any hero can fire, read from the hero tables (steps "shots" and their splits). */
function allShotKinds(): string[] {
  const out = new Set<string>();
  const seen = new Set<unknown>();
  const walk = (o: any) => {
    if (!o || typeof o !== "object" || seen.has(o)) return;
    seen.add(o);
    if (o.do === "shots" && o.color) out.add(`fxo:${o.shape ?? "orb"}:${o.color}:${o.size ?? 3}`);
    if (o.split && o.split.color) out.add(`fxo:${o.split.shape}:${o.split.color}:${o.split.size}`);
    if (typeof o.shot === "string") out.add(o.shot);
    for (const v of Object.values(o)) walk(v);
  };
  walk(HEROES);
  return [...out];
}

class Grab extends Phaser.Scene {
  constructor() {
    super("Game");
  }
  create() {
    // Shot textures the web game makes when first needed (render-textures.mjs passes the kinds).
    for (const kind of [...new Set([...(((window as any).__kinds ?? []) as string[]), ...allShotKinds()])]) {
      try {
        if (kind.startsWith("fxo:")) fxShotTexture(this, kind);
        else if (kind.startsWith("note:")) (GameScene.prototype as any).noteTexture.call(this, kind);
      } catch (e) {
        console.warn("texture", kind, e);
      }
    }
    const out: Record<string, { w: number; h: number; url: string }> = {};
    for (const key of this.textures.getTextureKeys()) {
      const src = this.textures.get(key).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
      const w = src.width;
      const h = src.height;
      if (!w || !h) continue;
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      c.getContext("2d")!.drawImage(src, 0, 0);
      out[key] = { w, h, url: c.toDataURL() };
    }
    (window as any).__textures = out;
  }
}
new Phaser.Game({ type: Phaser.CANVAS, width: 64, height: 64, scene: [BootScene, Grab], banner: false, audio: { noAudio: true } });
