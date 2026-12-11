# Riftborn on Roblox

The same game as the web version, running on Roblox. Roblox only runs Luau, so the
TypeScript game code in `../shared` (heroes, skills, balance, the whole `RiftSim`
simulation) is **compiled** to Luau instead of rewritten:

1. `tools/port-shared.mjs` reads `../shared/*.ts` with the TypeScript type checker and
   rewrites only what Roblox lacks (Math, string/array methods, Map/Set order, object
   key order, `typeof`, getters...) into calls to `src/shared/js.ts`, a small
   JavaScript compatibility layer. Output: `src/shared/gen/` (generated, git-ignored).
2. `tools/embed-sprites.mjs` turns the hero pictures (`client/src/heroArt.data.ts`,
   `client/src/art.ts`) into pixel runs that Roblox draws as Frames on billboards, so
   no image upload is needed. Output: `src/shared/sprites.ts` (generated).
3. `npm run grounds` draws the stage floors (boxing ring, dojo, Classic maps) with the
   web game's own drawing code in headless Chromium (`tools/render-grounds.mjs`, needs
   `npm install` in `../client` and Playwright) and turns them into one-colour rectangles
   (`tools/embed-grounds.mjs`), drawn as Frames on flat SurfaceGuis. Output:
   `src/shared/grounds.ts`, kept in git so a normal build needs no browser.
4. Effects: `tools/port-web.mjs` copies the web client's own effect code out of
   `client/src/scenes/GameScene.ts` (playAttack, playSkillEffect, drawEffects, drawZones,
   syncBullets and every helper they call), `client/src/fx.ts` and `client/src/heroFx.ts`,
   and port-shared rewrites it like the shared code (`src/shared/gen/web_*.ts`). It runs
   on a Phaser stand-in, `src/shared/webphaser.ts` (types in `tools/web/phaser.ts`):
   images are BillboardGuis made of Frames, Graphics are `src/shared/gfx.ts` layers, plus
   tweens, timers, sparks, camera shake and flash. `src/client/webfx.ts` feeds it the state.
   The web game's textures (shots, effect pictures, the user's GIF frames) are rendered by
   `npm run textures` (`tools/render-textures.mjs` runs the real BootScene in headless
   Chromium; `tools/embed-textures.mjs` makes pixel runs) into `src/shared/textures.ts`,
   kept in git. `tools/kinds.json` (from `npx tsx tools/collect-kinds.ts`) lists the shot
   and zone kinds each hero makes.
5. [roblox-ts](https://roblox-ts.com) compiles everything to Luau in `out/`, and
   [Rojo](https://rojo.space) builds the place file.

Change the game in `../shared` as usual, then rebuild: Roblox gets the same change.

| Folder | What it is |
| --- | --- |
| `src/server/` | Runs RiftSim in rooms (one per match), matches players, sends snapshots 20x a second. |
| `src/client/` | Menu (mode + hero), the stage seen straight from above like the web game, HUD, PC and touch controls. Own hero moves at once on the device (`predict.ts`, as the web client does); others are replayed evenly by the snapshots' game clock. |
| `src/shared/` | `js.ts` (JavaScript layer), `simHost.ts` (RiftSim host), `net.ts` (messages). |
| `test/` | Headless tests with [Lune](https://lune-org.github.io/docs). |

Modes on Roblox: Bot Duel, PvP Arena (1v1 with another player in the server),
Training, Classic 3v3, Battle Royale, Tutorial, and the three boss rooms.

## Open it in Roblox Studio and publish

Using the ready-made place file `Riftborn.rbxlx`:

1. Open **Roblox Studio** and sign in.
2. **File > Open from File...** and pick `Riftborn.rbxlx`.
3. Press **Play** (F5) to try it in Studio.
4. **File > Publish to Roblox As...**, create a new experience, name it, and publish.
5. On the [Creator Dashboard](https://create.roblox.com/dashboard/creations), open the
   experience, fill in **Questionnaire** (maturity), and set it **Public** when you want
   others to play.

## Matchmaking (Classic 1v1 / Classic 3v3)

START GAME has two FIND MATCH cards. Players who press one, on any server of the game, are
matched automatically (src/server/matchmaking.ts): a queue in MemoryStoreService shared by all
servers, then everyone in a match is teleported to a reserved server made for it
(TeleportOptions.ReservedServerId), where the match opens on PLAYER SELECT. 1v1 needs 2 players
and is fought in the boxing ring (PvP Arena stage, first to 3 KOs).
3v3 needs 6, or starts after 30 s with whoever is waiting (at least 2) and bots in the empty slots.
If everyone matched is on the same server already, the match starts there with no teleport.

This only works in the **published** game: memory stores and teleports are off in Studio. In
Studio the queue covers that one server (try it with Test > Clients and Servers, 2 players; a
lone tester's 3v3 also starts after 30 s with bots). Nothing has to be switched on: published
servers always have memory stores and teleports to their own game.


Needs Node 20+ and [Rojo 7](https://github.com/rojo-rbx/rojo/releases).

```sh
cd roblox
npm install
npm run build                 # port shared code + sprites, compile to out/
rojo build -o Riftborn.rbxlx  # the place file
```

Live sync while editing: `rojo serve`, then connect from the Rojo plugin in Studio.

## Tests

With [Lune](https://github.com/lune-org/lune/releases) 0.8:

```sh
lune run test/headless.luau fuzz          # every hero plays 25 s of random input in each mode
lune run test/headless.luau fuzz pvp v    # one mode, one line per hero
lune run test/headless.luau server        # the Roblox server script with fake services
lune run test/headless.luau mm            # matchmaking across three fake servers (published-game path)
lune run test/headless.luau client        # menu + every mode rendered with fake instances
lune run test/headless.luau client fx     # ...then every hero attacks and casts in a Bot Duel
npx tsx test/crosscheck.ts duel > js.txt  # the same games with the original TypeScript
```

`crosscheck.ts` and `fuzz <mode> v` print the same seeded games; their results match
tick for tick (only last-digit floating point noise can differ after many seconds).

## Known limits (first version)

- Monsters are plain shapes. Additive blending is approximated (pictures lit toward white).
- No accounts, unlocks, ranked or open world on Roblox yet.
