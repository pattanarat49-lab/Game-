// Draws the web game's stage floors with the web game's own code, for embed-grounds.mjs.
import { BootScene } from "../../../client/src/scenes/BootScene";
import { drawClassicGround } from "../../../client/src/classicMap";
import { CLASSIC_MAPS, classicMap } from "../../../shared/maps";

const boot = BootScene.prototype as any;
const out: Record<string, string> = {};
out.ring = boot.drawRing.call(boot).toDataURL();
out.dojo = boot.drawDojo.call(boot).toDataURL();
CLASSIC_MAPS.forEach((_, i) => (out[`classic${i}`] = drawClassicGround(classicMap(i)).toDataURL()));
(window as any).__grounds = out;
