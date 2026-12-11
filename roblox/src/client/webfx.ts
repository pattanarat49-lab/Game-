// Runs the web game's own effect code (src/shared/gen/web_*.ts, copied out of the Phaser client by
// tools/port-web.mjs) on Roblox: every shot with its own picture, every basic attack, skill cast
// and skill zone drawn as the web game draws it. This file only hands that code the game state
// in the shape the web client has it (Colyseus objects), and the heroes' positions on screen.

import { WebScene } from "shared/gen/web_webscene";
import { playHitFx } from "shared/gen/web_herofx";
import { heroOf, SkillDef } from "shared/gen/game";
import { classicMap } from "shared/gen/maps";
import { ROYALE_MAP } from "shared/gen/royale";
import { Gfx } from "shared/gfx";
import { depthHeight } from "shared/webphaser";
import { JSMap } from "shared/js";
import { WBullet, WebWorld, WEnemy, WImage, WPlayer, WPlayerView, WState, WZone } from "shared/webphaser";
import { B, E, P, Row, Snapshot, Z } from "shared/net";

export class WebFx {
	readonly world: WebWorld;
	readonly scene: WebScene;
	private state: WState = {
		stage: "",
		map: 0,
		timeStop: 0,
		timeStopBy: "",
		players: new JSMap<string, WPlayer>(),
		zones: new JSMap<string, WZone>(),
		bullets: new JSMap<string, WBullet>(),
		enemies: new JSMap<string, WEnemy>(),
	};

	/** The aim guide under our hero while a skill is held (the web's aimGuide, depth -1). */
	private guideGfx: Gfx;

	constructor(folder: Instance) {
		this.guideGfx = new Gfx(folder, depthHeight(-1));
		this.world = new WebWorld(folder);
		this.scene = new WebScene(this.world);
		this.scene.room = { sessionId: "", state: this.state };
	}

	/** A new snapshot from the server: the state objects the web code reads. */
	setSnapshot(snap: Snapshot) {
		const st = this.state;
		st.stage = snap.stage;
		st.map = snap.map ?? 0;
		st.timeStop = snap.timeStop;
		st.timeStopBy = snap.timeStopBy;
		this.scene.room!.sessionId = snap.you;
		const seen = new Set<string>();
		for (const r of snap.players) {
			const id = r[P.id] as string;
			seen.add(id);
			let p = st.players.get(id);
			if (!p) {
				p = { hero: "", x: 0, y: 0, dead: false, mode: 0, buff: 0, titan: 0, stun: 0, aim: 0, owner: "", domain: 0, active2: 0, shield: 0, big: 0, stand: false, barrier: 0, beam: 0, latch: 0, silence: 0, taunt: 0, revive: 0 };
				st.players.set(id, p);
			}
			p.hero = r[P.hero] as string;
			if (!this.scene.players.has(id)) {
				p.x = r[P.x] as number;
				p.y = r[P.y] as number;
			}
			p.dead = ((r[P.flags] as number) & 1) !== 0;
			p.mode = r[P.mode] as number;
			p.buff = r[P.buff] as number;
			p.titan = (r[P.titan] as number) ?? 0;
			p.stun = r[P.stun] as number;
			p.aim = r[P.aim] as number;
			p.owner = r[P.owner] as string;
			p.domain = (r[P.domain] as number) ?? 0;
			const flags = r[P.flags] as number;
			p.active2 = r[P.active2] as number;
			p.shield = (r[P.shield] as number) ?? 0;
			p.big = (r[P.big] as number) ?? 0;
			p.stand = (flags & 64) !== 0;
			p.barrier = (flags & 32) !== 0 ? 1 : 0;
			p.beam = (r[P.beam] as number) ?? 0;
			p.latch = (r[P.latch] as number) ?? 0;
			p.silence = (r[P.silence] as number) ?? 0;
			p.taunt = (r[P.taunt] as number) ?? 0;
			p.revive = (r[P.revive] as number) ?? 0;
		}
		for (const [id] of st.players.entries()) if (!seen.has(id)) st.players.delete(id);
		syncMap(st.zones, snap.zones, Z.id, (r, z) => {
			z.kind = r[Z.kind] as string;
			z.x = r[Z.x] as number;
			z.y = r[Z.y] as number;
			z.radius = r[Z.radius] as number;
			z.life = r[Z.life] as number;
			z.maxLife = r[Z.maxLife] as number;
		}, () => ({ kind: "", x: 0, y: 0, radius: 0, life: 0, maxLife: 0 }));
		syncMap(st.bullets, snap.bullets, B.id, (r, b) => {
			b.kind = r[B.kind] as string;
			b.vx = r[B.vx] as number;
			b.vy = r[B.vy] as number;
			b.hostile = r[B.hostile] === true;
		}, (r) => ({ kind: "", x: r[B.x] as number, y: r[B.y] as number, vx: 0, vy: 0, hostile: false }));
		syncMap(st.enemies, snap.enemies, E.id, (r, e) => {
			e.kind = r[E.kind] as string;
			e.x = r[E.x] as number;
			e.y = r[E.y] as number;
			e.hp = r[E.hp] as number;
			e.maxHp = r[E.maxHp] as number;
			e.stun = (r[E.stun] as number) ?? 0;
		}, () => ({ kind: "", x: 0, y: 0, stun: 0, hp: 0, maxHp: 0 }));
		const views = this.scene.enemies;
		for (const [id, e] of st.enemies.entries()) {
			let v = views.get(id);
			if (!v) {
				const sprite = this.proxy(e.x, e.y, 20, 20);
				v = { sprite };
				views.set(id, v);
			}
			v.sprite.x = e.x;
			v.sprite.y = e.y;
		}
		for (const [id] of views.entries()) if (!st.enemies.has(id)) views.delete(id);
	}

	private proxy(x: number, y: number, w: number, h: number) {
		const img = new WImage(this.world, x, y, "");
		img.proxy = true;
		img.width = w;
		img.height = h;
		return img;
	}

	/** Where a hero is drawn this frame (body.x/y in the web client: the feet). */
	heroAt(id: string, hero: string, x: number, y: number, w: number, h: number) {
		let v = this.scene.players.get(id);
		if (!v || v.heroId !== hero) {
			v = { body: this.proxy(x, y, w, h), heroId: hero, attackSeq: 0, skillSeq: 0, skill2Seq: 0 } as WPlayerView;
			this.scene.players.set(id, v);
		}
		v.body.x = x;
		v.body.y = y;
		v.body.width = w;
		v.body.height = h;
		v.body.alpha = 1;
		const p = this.state.players.get(id);
		if (p) {
			p.x = x;
			p.y = y;
		}
	}

	heroGone(id: string) {
		const v = this.scene.players.get(id);
		if (v) v.body.active = false;
		this.scene.players.delete(id);
	}

	/** Is the hero turned to stone (REALITY) or otherwise hidden by an effect this frame? */
	heroAlpha(id: string) {
		return this.scene.players.get(id)?.body.alpha ?? 1;
	}

	playAttack(id: string, x: number, y: number, aim: number) {
		const p = this.state.players.get(id);
		if (p) this.scene.playAttack(p, x, y, aim);
	}

	playSkill(id: string, slot: "skill" | "skill2", x: number, y: number, aim: number) {
		const p = this.state.players.get(id);
		if (!p) return;
		const hero = heroOf(p.hero);
		const skill = slot === "skill" ? hero.skill : hero.skill2;
		if (skill) this.scene.playSkillEffect(skill, x, y, aim, this.scene.players.get(id) as never);
	}

	playHit(x: number, y: number) {
		playHitFx(this.scene, x, y);
	}

	playDash(x: number, y: number, angle: number) {
		this.scene.playDashBurst(x, y, angle);
	}

	dust(x: number, y: number, px: number) {
		this.scene.walkDust(x, y, px);
	}

	guide() {
		return this.guideGfx;
	}

	/** Every frame. `bulletAt` gives a shot's position as drawn (the same clock as the heroes). */
	step(dt: number, view: [number, number, number, number], bulletAt: (id: string) => Vector2 | undefined) {
		const st = this.state;
		for (const [id, b] of st.bullets.entries()) {
			const p = bulletAt(id);
			if (p) {
				b.x = p.X;
				b.y = p.Y;
			}
		}
		// Zones count down between snapshots, as they do on the web client's own clock.
		for (const [, z] of st.zones.entries()) z.life = math.max(0.0001, z.life - dt);
		this.world.view = { x: view[0], y: view[1], width: view[2], height: view[3], right: view[0] + view[2], bottom: view[1] + view[3], centerX: view[0] + view[2] / 2, centerY: view[1] + view[3] / 2 };
		const sc = this.scene;
		sc.beginFrame(view);
		// The web client's order (GameScene.update).
		sc.syncBullets(st, dt);
		sc.drawEffects(dt);
		// Skill auras round each hero (on the same layer, as the web draws them on each hero's bar).
		for (const [id, v] of sc.players.entries()) {
			const p = st.players.get(id);
			if (!p || !v.body.active) continue;
			const k = 1.5;
			sc.drawHeroAura(st, id, p, { body: v.body, bar: sc.fx, label: { y: v.body.y - v.body.height - 8 } }, p.aim, k);
		}
		sc.drawZones(st, dt);
		sc.endFrame();
		this.world.step(dt, view);
	}
}

/** What is being aimed, for the web game's own skill guide (GameScene.drawSkillGuide). */
export interface GuideAim {
	skill: SkillDef;
	heroRange: number;
	x: number;
	y: number;
	aim: number;
	reach: number;
	charging: boolean;
	charge2: number;
	chargeFull: number;
	stage: string;
	map: number;
}

export function drawGuide(fx: WebFx, a: GuideAim | undefined, view: [number, number, number, number], zoom: number) {
	const sc = fx.scene;
	const g = fx.guide();
	sc.pierceLabel?.setVisible(false);
	g.begin(view[0], view[1], view[2], view[3]);
	if (a) {
		sc.aim = a.aim;
		sc.reach = a.reach;
		sc.charging2 = a.charging;
		sc.charge2 = a.charge2;
		sc.chargeFull = a.chargeFull;
		sc.guideMap = a.stage === "classic" ? classicMap(a.map) : a.stage === "royale" ? ROYALE_MAP : undefined;
		// Lines a set number of screen pixels thick, as on the web (guidePx = 1 / zoom).
		const z = sc.cameras.main.zoom;
		sc.cameras.main.zoom = zoom;
		sc.drawSkillGuide(g as never, a.skill, a.heroRange, a.x, a.y);
		sc.cameras.main.zoom = z;
	}
	g.end();
}

function syncMap<T extends object>(map: JSMap<string, T>, rows: Row[], idIdx: number, apply: (r: Row, v: T) => void, make: (r: Row) => T) {
	const seen = new Set<string>();
	for (const r of rows) {
		const id = r[idIdx] as string;
		seen.add(id);
		let v = map.get(id);
		if (!v) {
			v = make(r);
			map.set(id, v);
		}
		apply(r, v);
	}
	for (const [id] of map.entries()) if (!seen.has(id)) map.delete(id);
}
