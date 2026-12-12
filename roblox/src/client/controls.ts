// Player controls, turned into the game's PlayerInput.
// PC: WASD / arrows to move, mouse to aim, left click to attack; Q, E and Space / Shift (dash) are
// held to aim at the mouse (an aim arrow shows on the ground) and fire when let go.
// Phones and tablets: a move stick on the left, ATTACK / Q / E / DASH buttons on the right, each
// skill button showing its skill's name. Drag from a skill or DASH button to aim it, let go to fire;
// a tap without dragging aims at the nearest foe (user request 2026-12-11).

import { UserInputService, Workspace } from "@rbxts/services";
import { CHARGE_SLOW, chargeTimeOf, heroOf, isChargeSkill, placeRangeOf, PlayerInput, SkillDef } from "shared/gen/game";
import { S } from "./sprites";

const CAST_PULSE = 0.16; // seconds a released skill keeps "skill" true, so the server surely sees it
/** Touch: drags shorter than this (px) are a tap (auto-aim). */
const DRAG_DEAD = 14;
type Slot = "skill" | "skill2" | "dash";

export class Controls {
	readonly touch = UserInputService.TouchEnabled && !UserInputService.KeyboardEnabled;
	private held = { skill: false, skill2: false, attack: false, dash: false };
	private castUntil = { skill: 0, skill2: 0, dash: 0 };
	/** Touch: the aim dragged out of a skill / DASH button (undefined = auto-aim). */
	private drag?: { aim: number; reach: number };
	/** A dash fired while aimed: movement keys are ignored for the pulse so it goes where it was aimed. */
	private aimedDash = false;
	private arrow?: Part;
	private ring?: Part;
	/** CANCEL: touch = drop zone shown while drag-aiming; PC = "X: CANCEL" hint while holding. */
	private cancelBox?: Frame;
	private cancelText?: TextLabel;
	/** Touch: the aiming finger is over the CANCEL zone (letting go there cancels). */
	private overCancel = false;
	private touchButtons: { slot: Slot; name: TextLabel; key: TextLabel; cd: TextLabel; shade: Frame }[] = [];
	private chargeStart = 0;
	private charge2 = 0;
	private reach = 1;
	private stick = Vector2.zero;
	aim = 0;
	gui?: ScreenGui;
	/** SETTING > ATTACK BUTTON: DEFAULT aims for you, ADVANCE makes the attack button an aim stick. */
	attackMode: "default" | "advance" = "default";
	/** Set by the game each frame: our hero and the nearest foe (for touch auto-aim). */
	me?: { x: number; y: number; hero: string; skillCd: number; skill2Cd: number; dashCd: number; dead: boolean };
	nearestFoe?: Vector2;

	constructor(parent: Instance) {
		UserInputService.InputBegan.Connect((input, processed) => {
			if (processed) return;
			const k = input.KeyCode;
			if (input.UserInputType === Enum.UserInputType.MouseButton1) this.held.attack = true;
			if (input.UserInputType === Enum.UserInputType.MouseButton2 || k === Enum.KeyCode.Q || k === Enum.KeyCode.One) this.press("skill");
			if (k === Enum.KeyCode.E || k === Enum.KeyCode.Two) this.press(this.hasSkill2() ? "skill2" : "skill");
			if (k === Enum.KeyCode.Space || k === Enum.KeyCode.LeftShift) this.held.dash = true;
			// X while holding Q / E / DASH: put the skill away without casting it.
			if (k === Enum.KeyCode.X || k === Enum.KeyCode.Backspace) this.cancel();
		});
		UserInputService.InputEnded.Connect((input) => {
			const k = input.KeyCode;
			if (input.UserInputType === Enum.UserInputType.MouseButton1) this.held.attack = false;
			if (input.UserInputType === Enum.UserInputType.MouseButton2 || k === Enum.KeyCode.Q || k === Enum.KeyCode.One) this.release("skill");
			if (k === Enum.KeyCode.E || k === Enum.KeyCode.Two) {
				this.release("skill2");
				this.release("skill");
			}
			if (k === Enum.KeyCode.Space || k === Enum.KeyCode.LeftShift) this.releaseDash(true);
		});
		this.buildCancel(parent);
		if (this.touch) this.buildTouch(parent);
	}

	/** Drop whatever skill / DASH is being aimed or charged: nothing is cast. */
	cancel() {
		if (!this.held.skill && !this.held.skill2 && !this.held.dash) return;
		this.held.skill = false;
		this.held.skill2 = false;
		this.held.dash = false;
		this.charge2 = 0;
		this.drag = undefined;
	}

	private aiming() {
		return this.held.skill || this.held.skill2 || this.held.dash;
	}

	private buildCancel(parent: Instance) {
		const gui = new Instance("ScreenGui");
		gui.Name = "SkillCancel";
		gui.ResetOnSpawn = false;
		gui.IgnoreGuiInset = true;
		gui.DisplayOrder = 6;
		gui.Parent = parent;
		const box = new Instance("Frame");
		box.Name = "Cancel";
		box.AnchorPoint = new Vector2(0.5, 0.5);
		// Touch: above the skill buttons, where a thumb can slide to it. PC: a small hint at the bottom.
		box.Size = this.touch ? UDim2.fromOffset(130, 54) : UDim2.fromOffset(150, 34);
		box.Position = this.touch ? new UDim2(1, -150, 1, -330) : new UDim2(0.5, 0, 1, -70);
		box.BackgroundColor3 = Color3.fromHex("1a0f14");
		box.BackgroundTransparency = 0.35;
		box.Visible = false;
		box.Parent = gui;
		new Instance("UICorner", box).CornerRadius = new UDim(0, 12);
		const stroke = new Instance("UIStroke");
		stroke.Color = Color3.fromHex("ff6b6b");
		stroke.Thickness = 2;
		stroke.Parent = box;
		const t = new Instance("TextLabel");
		t.BackgroundTransparency = 1;
		t.Size = UDim2.fromScale(1, 1);
		t.Font = Enum.Font.GothamBlack;
		t.TextScaled = true;
		t.TextColor3 = Color3.fromHex("ffb4b4");
		t.Text = this.touch ? "✕ CANCEL" : "X : CANCEL";
		t.Parent = box;
		const pad = new Instance("UIPadding");
		pad.PaddingTop = new UDim(0, 10);
		pad.PaddingBottom = new UDim(0, 10);
		pad.PaddingLeft = new UDim(0, 10);
		pad.PaddingRight = new UDim(0, 10);
		pad.Parent = t;
		this.cancelBox = box;
		this.cancelText = t;
	}

	/** Is this screen point on the CANCEL zone (a little slack round it)? */
	private onCancel(p: Vector2) {
		const box = this.cancelBox;
		if (!box) return false;
		const a = box.AbsolutePosition.sub(new Vector2(16, 16));
		const b = box.AbsolutePosition.add(box.AbsoluteSize).add(new Vector2(16, 16));
		return p.X >= a.X && p.X <= b.X && p.Y >= a.Y && p.Y <= b.Y;
	}

	private updateCancel() {
		const box = this.cancelBox;
		if (!box) return;
		const alive = !!this.me && !this.me.dead;
		// Touch: shown once the finger starts dragging (a quick tap is never cancelled). PC: while held.
		box.Visible = alive && this.aiming() && (!this.touch || this.drag !== undefined || this.overCancel);
		box.BackgroundColor3 = this.overCancel ? Color3.fromHex("d93b3b") : Color3.fromHex("1a0f14");
		box.BackgroundTransparency = this.overCancel ? 0.1 : 0.35;
		this.cancelText!.TextColor3 = this.overCancel ? new Color3(1, 1, 1) : Color3.fromHex("ffb4b4");
	}

	private hasSkill2() {
		return !!this.me && heroOf(this.me.hero).skill2 !== undefined;
	}

	private skillOf(slot: "skill" | "skill2"): SkillDef | undefined {
		if (!this.me) return undefined;
		const def = heroOf(this.me.hero);
		return slot === "skill" ? def.skill : def.skill2;
	}

	private press(slot: "skill" | "skill2") {
		if (this.held[slot]) return;
		this.held[slot] = true;
		this.chargeStart = os.clock();
		this.charge2 = 0;
	}

	private release(slot: "skill" | "skill2") {
		if (!this.held[slot]) return;
		this.held[slot] = false;
		this.castUntil[slot] = os.clock() + CAST_PULSE;
	}

	/** DASH let go: dash now, toward the aim if it was aimed (PC: always the mouse). */
	private releaseDash(aimed: boolean) {
		if (!this.held.dash) return;
		this.held.dash = false;
		this.aimedDash = aimed;
		this.castUntil.dash = os.clock() + CAST_PULSE;
	}

	/** The skill slot being held (aimed / charged), if any. */
	holding(): "skill" | "skill2" | undefined {
		return this.held.skill ? "skill" : this.held.skill2 ? "skill2" : undefined;
	}

	chargeShare(): number {
		const slot = this.holding();
		const sk = slot ? this.skillOf(slot) : undefined;
		return sk && isChargeSkill(sk) ? math.min(1, this.charge2 / chargeTimeOf(sk)) : 0;
	}

	/** How fast our hero walks while a charge skill is held (the skill's own chargeSlow, as the web client does): 1 when not charging. */
	chargeSlow(): number {
		if (this.chargeShare() <= 0) return 1;
		const slot = this.holding();
		const sk = slot ? this.skillOf(slot) : undefined;
		return sk?.chargeSlow ?? CHARGE_SLOW;
	}

	read(): PlayerInput {
		const me = this.me;
		const alive = !!me && !me.dead;
		const now = os.clock();
		// Charge builds while a charge skill is held and ready.
		const slot = this.holding();
		const sk = slot ? this.skillOf(slot) : undefined;
		const ready = slot === "skill" ? (me?.skillCd ?? 1) <= 0 : (me?.skill2Cd ?? 1) <= 0;
		if (slot && sk && isChargeSkill(sk) && ready) this.charge2 = math.min(chargeTimeOf(sk), now - this.chargeStart);

		let left = false, right = false, up = false, down = false;
		if (this.touch) {
			left = this.stick.X < -0.35;
			right = this.stick.X > 0.35;
			up = this.stick.Y < -0.35;
			down = this.stick.Y > 0.35;
			if (this.drag) {
				this.aim = this.drag.aim;
				this.reach = this.drag.reach;
			} else {
				if (me && this.nearestFoe) this.aim = math.atan2(this.nearestFoe.Y - me.y, this.nearestFoe.X - me.x);
				else if (this.stick.Magnitude > 0.3) this.aim = math.atan2(this.stick.Y, this.stick.X);
				this.reach = 1;
			}
		} else {
			const key = (k: Enum.KeyCode) => UserInputService.IsKeyDown(k);
			left = key(Enum.KeyCode.A) || key(Enum.KeyCode.Left);
			right = key(Enum.KeyCode.D) || key(Enum.KeyCode.Right);
			up = key(Enum.KeyCode.W) || key(Enum.KeyCode.Up);
			down = key(Enum.KeyCode.S) || key(Enum.KeyCode.Down);
			const cursor = this.cursorWorld();
			if (me && cursor) {
				this.aim = math.atan2(cursor.Y - me.y, cursor.X - me.x);
				const range = placeRangeOf(sk) || placeRangeOf(this.skillOf("skill")) || placeRangeOf(this.skillOf("skill2"));
				if (range > 0) this.reach = math.min(1, cursor.sub(new Vector2(me.x, me.y)).Magnitude / range);
			}
		}
		const dashing = now < this.castUntil.dash;
		if (dashing && this.aimedDash) [left, right, up, down] = [false, false, false, false];
		// Skills get the web game's own guide (aimGuide(), drawn by the world); DASH keeps the arrow.
		this.preview(!this.overCancel && !slot && this.held.dash ? "dash" : undefined);
		this.updateButtons();
		this.updateCancel();
		return {
			left: alive && left,
			right: alive && right,
			up: alive && up,
			down: alive && down,
			aim: math.round(this.aim * 1000) / 1000,
			shoot: alive && this.held.attack,
			dash: alive && dashing,
			skill: alive && now < this.castUntil.skill,
			skill2: alive && now < this.castUntil.skill2,
			charge2: math.round(this.charge2 * 10) / 10,
			reach: math.round(this.reach * 100) / 100,
		};
	}

	/** The skill being aimed now, for the web's skill guide (undefined: none, or over CANCEL / a tap with nobody to aim at). */
	aimGuide(): { skill: SkillDef; aim: number; reach: number; charging: boolean; charge2: number; chargeFull: number } | undefined {
		const me = this.me;
		const slot = this.holding();
		if (!slot || !me || me.dead || this.overCancel) return undefined;
		if (this.touch && !this.drag && !this.nearestFoe) return undefined;
		const sk = this.skillOf(slot);
		if (!sk) return undefined;
		const ready = slot === "skill" ? me.skillCd <= 0 : me.skill2Cd <= 0;
		return { skill: sk, aim: this.aim, reach: this.reach, charging: isChargeSkill(sk) && ready, charge2: this.charge2, chargeFull: chargeTimeOf(sk) };
	}

	/** The point on the ground under the mouse, in world pixels. */
	private cursorWorld(): Vector2 | undefined {
		const cam = Workspace.CurrentCamera;
		if (!cam) return undefined;
		const m = UserInputService.GetMouseLocation(); // viewport pixels, like ViewportPointToRay wants
		const ray = cam.ViewportPointToRay(m.X, m.Y);
		if (math.abs(ray.Direction.Y) < 1e-4) return undefined;
		const t = -ray.Origin.Y / ray.Direction.Y;
		const hit = ray.Origin.add(ray.Direction.mul(t));
		return new Vector2(hit.X / S, hit.Z / S);
	}

	/** While a skill or DASH is held: an arrow on the ground from our hero along the aim (and a ring where a placed skill lands). */
	private preview(slot: Slot | undefined) {
		const me = this.me;
		if (!this.arrow) {
			const mk = (shape: Enum.PartType) => {
				const p = new Instance("Part");
				p.Anchored = true;
				p.CanCollide = false;
				p.CanQuery = false;
				p.CanTouch = false;
				p.CastShadow = false;
				p.Material = Enum.Material.Neon;
				p.Shape = shape;
				p.Transparency = 1;
				p.Parent = Workspace;
				return p;
			};
			this.arrow = mk(Enum.PartType.Block);
			this.ring = mk(Enum.PartType.Cylinder);
		}
		const arrow = this.arrow;
		const ring = this.ring!;
		const touchTap = this.touch && !this.drag;
		if (!slot || !me || me.dead || (touchTap && !this.nearestFoe)) {
			arrow.Transparency = 1;
			ring.Transparency = 1;
			return;
		}
		const sk = slot === "dash" ? undefined : this.skillOf(slot);
		const place = placeRangeOf(sk);
		const len = slot === "dash" ? 110 : place > 0 ? place * this.reach : 160;
		const dir = new Vector2(math.cos(this.aim), math.sin(this.aim));
		const color = slot === "dash" ? Color3.fromHex("5aa0ff") : slot === "skill" ? Color3.fromHex("a08cff") : Color3.fromHex("6ad0f0");
		const mid = new Vector2(me.x, me.y).add(dir.mul(len / 2));
		arrow.Color = color;
		arrow.Transparency = 0.45;
		arrow.Size = new Vector3(len * S, 0.05, 0.5);
		arrow.CFrame = new CFrame(new Vector3(mid.X * S, 0.12, mid.Y * S)).mul(CFrame.Angles(0, -this.aim, 0));
		if (place > 0) {
			const tip = new Vector2(me.x, me.y).add(dir.mul(len));
			ring.Color = color;
			ring.Transparency = 0.5;
			ring.Size = new Vector3(0.06, 5, 5);
			ring.CFrame = new CFrame(new Vector3(tip.X * S, 0.13, tip.Y * S)).mul(CFrame.Angles(0, 0, math.pi / 2));
		} else ring.Transparency = 1;
	}

	/** Touch buttons: the hero's skill names, and cooldown seconds over a dark cover. */
	private updateButtons() {
		const me = this.me;
		if (!me || this.touchButtons.size() === 0) return;
		const def = heroOf(me.hero);
		for (const b of this.touchButtons) {
			const sk = b.slot === "skill" ? def.skill : b.slot === "skill2" ? def.skill2 ?? def.skill : undefined;
			b.name.Text = b.slot === "dash" ? "DASH" : sk ? sk.name : "";
			const cd = b.slot === "dash" ? me.dashCd : b.slot === "skill" ? me.skillCd : def.skill2 ? me.skill2Cd : me.skillCd;
			b.shade.Visible = cd > 0.05;
			b.cd.Text = cd > 0.05 ? (cd >= 1 ? `${math.ceil(cd)}` : string.format("%.1f", cd)) : "";
		}
	}

	// ---------------------------------------------------------------- touch

	private buildTouch(parent: Instance) {
		const gui = new Instance("ScreenGui");
		gui.Name = "TouchControls";
		gui.ResetOnSpawn = false;
		gui.IgnoreGuiInset = true;
		gui.Parent = parent;
		this.gui = gui;

		// Move stick: touch anywhere on the left half.
		const pad = new Instance("Frame");
		pad.BackgroundTransparency = 1;
		pad.Size = UDim2.fromScale(0.5, 1);
		pad.Parent = gui;
		const base = new Instance("Frame");
		base.Size = UDim2.fromOffset(130, 130);
		base.AnchorPoint = new Vector2(0.5, 0.5);
		base.Position = new UDim2(0, 120, 1, -130);
		base.BackgroundColor3 = new Color3(1, 1, 1);
		base.BackgroundTransparency = 0.8;
		base.Parent = gui;
		new Instance("UICorner", base).CornerRadius = new UDim(0.5, 0);
		const knob = new Instance("Frame");
		knob.Size = UDim2.fromOffset(56, 56);
		knob.AnchorPoint = new Vector2(0.5, 0.5);
		knob.Position = UDim2.fromScale(0.5, 0.5);
		knob.BackgroundColor3 = new Color3(1, 1, 1);
		knob.BackgroundTransparency = 0.35;
		knob.Parent = base;
		new Instance("UICorner", knob).CornerRadius = new UDim(0.5, 0);
		let stickInput: InputObject | undefined;
		let center = Vector2.zero;
		pad.InputBegan.Connect((input) => {
			if (input.UserInputType !== Enum.UserInputType.Touch || stickInput) return;
			stickInput = input;
			center = new Vector2(input.Position.X, input.Position.Y);
			base.Position = UDim2.fromOffset(center.X, center.Y);
		});
		UserInputService.TouchMoved.Connect((input) => {
			if (input !== stickInput) return;
			const d = new Vector2(input.Position.X, input.Position.Y).sub(center);
			const r = 55;
			const v = d.Magnitude > r ? d.Unit.mul(r) : d;
			knob.Position = new UDim2(0.5, v.X, 0.5, v.Y);
			this.stick = v.div(r);
		});
		UserInputService.TouchEnded.Connect((input) => {
			if (input !== stickInput) return;
			stickInput = undefined;
			this.stick = Vector2.zero;
			knob.Position = UDim2.fromScale(0.5, 0.5);
			base.Position = new UDim2(0, 120, 1, -130);
		});

		const circle = (size: number, x: number, y: number, color: string) => {
			const b = new Instance("Frame");
			b.BackgroundColor3 = Color3.fromHex(color);
			b.BackgroundTransparency = 0.2;
			b.Size = UDim2.fromOffset(size, size);
			b.AnchorPoint = new Vector2(0.5, 0.5);
			b.Position = new UDim2(1, x, 1, y);
			b.Active = true;
			b.Parent = gui;
			new Instance("UICorner", b).CornerRadius = new UDim(0.5, 0);
			const stroke = new Instance("UIStroke");
			stroke.Color = new Color3(1, 1, 1);
			stroke.Transparency = 0.55;
			stroke.Thickness = 2;
			stroke.Parent = b;
			return b;
		};
		const text = (parent: Instance, s: string, font: Enum.Font, size: UDim2, pos: UDim2, maxSize: number) => {
			const t = new Instance("TextLabel");
			t.BackgroundTransparency = 1;
			t.Text = s;
			t.Font = font;
			t.TextScaled = true;
			t.TextWrapped = true;
			t.TextColor3 = new Color3(1, 1, 1);
			t.TextStrokeTransparency = 0.5;
			t.Size = size;
			t.AnchorPoint = new Vector2(0.5, 0.5);
			t.Position = pos;
			t.ZIndex = 3;
			t.Parent = parent;
			const c = new Instance("UITextSizeConstraint");
			c.MaxTextSize = maxSize;
			c.Parent = t;
			return t;
		};

		// ATTACK: hold to keep attacking (aims for you).
		const atk = circle(96, -100, -110, "e0463c");
		text(atk, "ATK", Enum.Font.GothamBlack, UDim2.fromScale(0.62, 0.36), UDim2.fromScale(0.5, 0.5), 30);
		atk.InputBegan.Connect((i) => {
			if (i.UserInputType === Enum.UserInputType.Touch) this.held.attack = true;
		});
		atk.InputEnded.Connect((i) => {
			if (i.UserInputType === Enum.UserInputType.Touch) this.held.attack = false;
		});

		// Q, E, DASH: press, drag to aim (a knob follows the finger, an arrow shows on the ground), let go to fire.
		const aimButton = (slot: Slot, key: string, size: number, x: number, y: number, color: string) => {
			const b = circle(size, x, y, color);
			const keyLabel = text(b, key, Enum.Font.GothamBlack, UDim2.fromScale(0.3, 0.22), UDim2.fromScale(0.5, 0.2), 14);
			const name = text(b, key, Enum.Font.GothamBold, UDim2.fromScale(0.8, 0.42), UDim2.fromScale(0.5, 0.58), 16);
			const shade = new Instance("Frame");
			shade.BackgroundColor3 = new Color3(0, 0, 0);
			shade.BackgroundTransparency = 0.45;
			shade.Size = UDim2.fromScale(1, 1);
			shade.Visible = false;
			shade.ZIndex = 4;
			shade.Parent = b;
			new Instance("UICorner", shade).CornerRadius = new UDim(0.5, 0);
			const cd = text(shade, "", Enum.Font.GothamBlack, UDim2.fromScale(0.6, 0.45), UDim2.fromScale(0.5, 0.5), 28);
			cd.ZIndex = 5;
			const dot = new Instance("Frame");
			dot.Size = UDim2.fromOffset(size * 0.36, size * 0.36);
			dot.AnchorPoint = new Vector2(0.5, 0.5);
			dot.Position = UDim2.fromScale(0.5, 0.5);
			dot.BackgroundColor3 = new Color3(1, 1, 1);
			dot.BackgroundTransparency = 0.3;
			dot.Visible = false;
			dot.ZIndex = 6;
			dot.Parent = b;
			new Instance("UICorner", dot).CornerRadius = new UDim(0.5, 0);
			this.touchButtons.push({ slot, name, key: keyLabel, cd, shade });

			let finger: InputObject | undefined;
			let from = Vector2.zero;
			const reachPx = size * 1.3;
			b.InputBegan.Connect((i) => {
				if (i.UserInputType !== Enum.UserInputType.Touch || finger) return;
				finger = i;
				from = new Vector2(i.Position.X, i.Position.Y);
				this.drag = undefined;
				if (slot === "dash") this.held.dash = true;
				else this.press(slot === "skill2" && !this.hasSkill2() ? "skill" : slot);
			});
			UserInputService.TouchMoved.Connect((i) => {
				if (i !== finger) return;
				const at = new Vector2(i.Position.X, i.Position.Y);
				// Over the CANCEL zone: keep the last aim, but letting go here casts nothing.
				this.overCancel = this.aiming() && this.onCancel(at);
				if (this.overCancel) {
					dot.Visible = false;
					return;
				}
				const d = at.sub(from);
				if (d.Magnitude < DRAG_DEAD) {
					this.drag = undefined;
					dot.Visible = false;
					return;
				}
				this.drag = { aim: math.atan2(d.Y, d.X), reach: math.clamp(d.Magnitude / reachPx, 0.15, 1) };
				const v = d.Magnitude > size / 2 ? d.Unit.mul(size / 2) : d;
				dot.Visible = true;
				dot.Position = new UDim2(0.5, v.X, 0.5, v.Y);
			});
			UserInputService.TouchEnded.Connect((i) => {
				if (i !== finger) return;
				finger = undefined;
				dot.Visible = false;
				if (this.overCancel || this.onCancel(new Vector2(i.Position.X, i.Position.Y))) {
					this.overCancel = false;
					this.cancel();
					return;
				}
				const aimed = this.drag !== undefined;
				if (aimed) {
					// fire along the dragged aim (read() keeps using it for this frame's input)
					this.aim = this.drag!.aim;
					this.reach = this.drag!.reach;
				}
				if (slot === "dash") this.releaseDash(aimed);
				else {
					this.release("skill2");
					this.release("skill");
				}
				// keep the dragged aim through the cast pulse, then go back to auto-aim
				const kept = this.drag;
				task.delay(CAST_PULSE, () => {
					if (this.drag === kept) this.drag = undefined;
				});
			});
		};
		aimButton("skill", "Q", 78, -205, -62, "7c5cff");
		aimButton("skill2", "E", 78, -190, -172, "3cb4e0");
		aimButton("dash", "", 64, -88, -226, "2f6fe0");
	}
}
