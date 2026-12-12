// The own hero moves on this device at once (as in the web client's predictLocal), and the
// server follows within the hero's speed. Without this, our hero would only move when a
// snapshot came back, and jump between them.

import {
	areaOf,
	DASH_COOLDOWN,
	DASH_SPEED,
	DASH_TIME,
	heroOf,
	heroSpeed,
	inputDirection,
	KNOCKBACK_DECAY,
	moveCircle,
	movesInStoppedTime,
	PLAYER_RADIUS,
	PlayerInput,
} from "shared/gen/game";
import { FLAG, P, Row, Snapshot, Z } from "shared/net";

export class Predictor {
	pos?: Vector2;
	warp = -1;
	private dashTimer = 0;
	private dashCooldown = 0;
	private dashDir = Vector2.zero;
	private kbSeq = -1;
	private kbVel = Vector2.zero;
	private driftTime = 0;

	reset() {
		this.pos = undefined;
		this.warp = -1;
		this.kbSeq = -1;
	}

	step(dt: number, input: PlayerInput, me: Row, snap: Snapshot, chargeSlow: number): Vector2 {
		const sx = me[P.x] as number;
		const sy = me[P.y] as number;
		const hero = me[P.hero] as string;
		const flags = me[P.flags] as number;
		const warp = me[P.warp] as number;
		this.dashCooldown = math.max(0, this.dashCooldown - dt);
		const speedOf = () =>
			heroSpeed({
				hero,
				big: me[P.big] as number,
				active2: me[P.active2] as number,
				buff: me[P.buff] as number,
				slow: me[P.slow] as number,
				slowPct: me[P.slowPct] as number,
				root: me[P.root] as number,
				mode: me[P.mode] as number,
			});
		const s2 = heroOf(hero).skill2?.kind;
		const carried = (me[P.active2] as number) > 0 && (s2 === "error" || s2 === "dive");
		const stun = me[P.stun] as number;
		const frozen = (snap.timeStop > 0 && snap.timeStopBy !== snap.you && !movesInStoppedTime(hero)) || stun > 0 || carried;
		const kbSeq = me[P.kbSeq] as number;
		const newKb = () => {
			if (kbSeq !== this.kbSeq) {
				if (this.kbSeq >= 0) this.kbVel = new Vector2(me[P.kbx] as number, me[P.kby] as number);
				this.kbSeq = kbSeq;
			}
		};
		const area = areaOf(snap.stage, snap.map);
		let pos = this.pos;
		if (!pos || (flags & FLAG.dead) !== 0 || warp !== this.warp) {
			this.warp = warp;
			this.dashTimer = 0;
			this.kbSeq = kbSeq;
			pos = new Vector2(sx, sy);
		} else if ((me[P.latch] as number) > 0 || (me[P.taunt] as number) > 0 || (flags & FLAG.vanish) !== 0) {
			// Something else moves us (BLOOD LATCH, taunts...): ride along with the server.
			pos = pos.Lerp(new Vector2(sx, sy), math.min(1, dt * 20));
			this.dashTimer = 0;
		} else if (frozen) {
			this.dashTimer = 0;
			if (stun > 0 && !(snap.timeStop > 0)) {
				newKb();
				if (math.abs(this.kbVel.X) + math.abs(this.kbVel.Y) > 1) {
					const m = moveCircle(pos.X, pos.Y, this.kbVel.X * dt, this.kbVel.Y * dt, PLAYER_RADIUS, area);
					pos = new Vector2(m.x, m.y);
					this.kbVel = this.kbVel.mul(math.exp(-KNOCKBACK_DECAY * dt));
				}
			}
		} else {
			const dir = inputDirection(input);
			if (input.dash && this.dashTimer <= 0 && this.dashCooldown <= 0 && (me[P.dashCd] as number) <= 0 && !((me[P.root] as number) > 0)) {
				this.dashDir = dir.x !== 0 || dir.y !== 0 ? new Vector2(dir.x, dir.y) : new Vector2(math.cos(input.aim), math.sin(input.aim));
				this.dashTimer = DASH_TIME;
				this.dashCooldown = DASH_COOLDOWN;
			}
			const slow = chargeSlow; // the held charge skill's own walking speed (SLINGSHOT stands still)
			const speed = speedOf();
			let vx = dir.x * speed * slow;
			let vy = dir.y * speed * slow;
			if (this.dashTimer > 0) {
				this.dashTimer -= dt;
				vx = this.dashDir.X * DASH_SPEED;
				vy = this.dashDir.Y * DASH_SPEED;
			}
			newKb();
			if (math.abs(this.kbVel.X) + math.abs(this.kbVel.Y) > 1) {
				vx += this.kbVel.X;
				vy += this.kbVel.Y;
				this.kbVel = this.kbVel.mul(math.exp(-KNOCKBACK_DECAY * dt));
			}
			const before = pos;
			const m = moveCircle(pos.X, pos.Y, vx * dt, vy * dt, PLAYER_RADIUS, area);
			pos = keepInside(new Vector2(m.x, m.y), before, me, snap);
			// Safety net: if the server keeps us somewhere else, ease back to it.
			const err = new Vector2(sx, sy).sub(pos).Magnitude;
			this.driftTime = err > speed * 0.5 + 40 ? this.driftTime + dt : 0;
			if (this.driftTime > 0.4) pos = pos.Lerp(new Vector2(sx, sy), 1 - math.exp(-8 * dt));
		}
		this.pos = pos;
		return pos;
	}
}

/**
 * As the web client's keepInside: inside a CURSED ARENA (domainx) we stay in its circle, and a STRING CAGE
 * that closed on us keeps us in; walking out would only be pulled back by the server.
 */
function keepInside(pos: Vector2, before: Vector2, me: Row, snap: Snapshot): Vector2 {
	const myId = snap.you;
	const domain = ((me[P.domain] as number) ?? 0) > 0;
	for (const z of snap.zones) {
		const kind = z[Z.kind] as string;
		const zx = z[Z.x] as number;
		const zy = z[Z.y] as number;
		const r = (z[Z.radius] as number) - PLAYER_RADIUS;
		const parts = kind.split(":");
		const clamp = () => {
			const d = pos.sub(new Vector2(zx, zy));
			const m = d.Magnitude;
			if (m > r && m > 0) pos = new Vector2(zx, zy).add(d.mul(r / m));
		};
		if (domain && parts[0] === "domainx" && parts.includes(myId)) clamp();
		if (parts[3] === "cage" && parts[4] !== myId && before.sub(new Vector2(zx, zy)).Magnitude <= r + 1) clamp();
	}
	return pos;
}
