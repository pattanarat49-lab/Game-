// The real web client in a Bot Duel with a chosen hero that keeps attacking and casting (for
// side-by-side checks with Roblox): ?hero=<id>&bot=<id>. window.__step drives the input.
import Phaser from "phaser";
import { BootScene } from "../../../client/src/scenes/BootScene";
import { GameScene } from "../../../client/src/scenes/GameScene";
import { HudScene } from "../../../client/src/scenes/HudScene";

const q = new URLSearchParams(location.search);
const w = window as any;
w.__in = { shoot: true, skill: false, skill2: false };
(GameScene.prototype as any).readInput = function () {
  const me = this.room?.state.players.get(this.room.sessionId);
  let foe: any;
  this.room?.state.players.forEach((p: any, id: string) => {
    if (id !== this.room.sessionId) foe = p;
  });
  const aim = me && foe ? Math.atan2(foe.y - me.y, foe.x - me.x) : 0;
  this.aim = aim;
  return { left: false, right: false, up: false, down: false, aim, shoot: w.__in.shoot, dash: false, skill: w.__in.skill, skill2: w.__in.skill2, charge2: 3, reach: 1 };
};
const game = new Phaser.Game({ type: Phaser.CANVAS, parent: "game", width: 1067, height: 600, backgroundColor: "#120b0f", pixelArt: true, scene: [BootScene, GameScene, HudScene], audio: { noAudio: true } });
game.registry.set("playerName", "Tester");
game.registry.set("token", "");
game.registry.set("solo", true);
game.registry.set("hero", q.get("hero") ?? "superman");
game.registry.set("botHero", q.get("bot") ?? "superman");
game.registry.set("stage", "duel");
game.registry.set("roomCode", "");
game.registry.set("roomId", "");
w.riftGame = game;
