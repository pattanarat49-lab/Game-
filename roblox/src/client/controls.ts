// Player controls, turned into the game's PlayerInput.
// PC: WASD / arrows to move, mouse to aim, left click to attack, Q and E for skills
// (aimed while held, cast on release, like the web game), Space or Shift to dash.
// Phones and tablets: a move stick on the left, ATTACK / Q / E / DASH buttons on the right;
// attacks and skills aim at the nearest foe.

import { UserInputService, Workspace } from "@rbxts/services";
import { chargeTimeOf, heroOf, isChargeSkill, placeRangeOf, PlayerInput, SkillDef } from "shared/gen/game";
import { S } from "./sprites";

const CAST_PULSE = 0.16; // seconds a released skill keeps "skill" true, so the server surely sees it

export class Controls {
	readonly touch = UserInputService.TouchEnabled && !UserInputService.KeyboardEnabled;
	private held = { skill: false, skill2: false, attack: false, dash: false };
	private castUntil = { skill: 0, skill2: 0 };
	private chargeStart = 0;
	private charge2 = 0;
	private reach = 1;
	private stick = Vector2.zero;
	aim = 0;
	gui?: ScreenGui;
	/** SETTING > ATTACK BUTTON: DEFAULT aims for you, ADVANCE makes the attack button an aim stick. */
	attackMode: "default" | "advance" = "default";
	/** Set by the game each frame: our hero and the nearest foe (for touch auto-aim). */
	me?: { x: number; y: number; hero: string; skillCd: number; skill2Cd: number; dead: boolean };
	nearestFoe?: Vector2;

	constructor(parent: Instance) {
		UserInputService.InputBegan.Connect((input, processed) => {
			if (processed) return;
			const k = input.KeyCode;
			if (input.UserInputType === Enum.UserInputType.MouseButton1) this.held.attack = true;
			if (input.UserInputType === Enum.UserInputType.MouseButton2 || k === Enum.KeyCode.Q || k === Enum.KeyCode.One) this.press("skill");
			if (k === Enum.KeyCode.E || k === Enum.KeyCode.Two) this.press(this.hasSkill2() ? "skill2" : "skill");
			if (k === Enum.KeyCode.Space || k === Enum.KeyCode.LeftShift) this.held.dash = true;
		});
		UserInputService.InputEnded.Connect((input) => {
			const k = input.KeyCode;
			if (input.UserInputType === Enum.UserInputType.MouseButton1) this.held.attack = false;
			if (input.UserInputType === Enum.UserInputType.MouseButton2 || k === Enum.KeyCode.Q || k === Enum.KeyCode.One) this.release("skill");
			if (k === Enum.KeyCode.E || k === Enum.KeyCode.Two) {
				this.release("skill2");
				this.release("skill");
			}
			if (k === Enum.KeyCode.Space || k === Enum.KeyCode.LeftShift) this.held.dash = false;
		});
		if (this.touch) this.buildTouch(parent);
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

	/** The skill slot being held (aimed / charged), if any. */
	holding(): "skill" | "skill2" | undefined {
		return this.held.skill ? "skill" : this.held.skill2 ? "skill2" : undefined;
	}

	chargeShare(): number {
		const slot = this.holding();
		const sk = slot ? this.skillOf(slot) : undefined;
		return sk && isChargeSkill(sk) ? math.min(1, this.charge2 / chargeTimeOf(sk)) : 0;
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
			if (me && this.nearestFoe) this.aim = math.atan2(this.nearestFoe.Y - me.y, this.nearestFoe.X - me.x);
			else if (this.stick.Magnitude > 0.3) this.aim = math.atan2(this.stick.Y, this.stick.X);
			this.reach = 1;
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
		return {
			left: alive && left,
			right: alive && right,
			up: alive && up,
			down: alive && down,
			aim: math.round(this.aim * 1000) / 1000,
			shoot: alive && this.held.attack,
			dash: alive && this.held.dash,
			skill: alive && now < this.castUntil.skill,
			skill2: alive && now < this.castUntil.skill2,
			charge2: math.round(this.charge2 * 10) / 10,
			reach: math.round(this.reach * 100) / 100,
		};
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

		const button = (text: string, size: number, x: number, y: number, color: string, down: () => void, up: () => void) => {
			const b = new Instance("TextButton");
			b.Text = text;
			b.Font = Enum.Font.GothamBlack;
			b.TextScaled = true;
			b.TextColor3 = new Color3(1, 1, 1);
			b.BackgroundColor3 = Color3.fromHex(color);
			b.BackgroundTransparency = 0.25;
			b.AutoButtonColor = false;
			b.Size = UDim2.fromOffset(size, size);
			b.AnchorPoint = new Vector2(0.5, 0.5);
			b.Position = new UDim2(1, x, 1, y);
			b.Parent = gui;
			new Instance("UICorner", b).CornerRadius = new UDim(0.5, 0);
			const pad2 = new Instance("UIPadding", b);
			pad2.PaddingLeft = new UDim(0.18, 0);
			pad2.PaddingRight = new UDim(0.18, 0);
			b.InputBegan.Connect((i) => {
				if (i.UserInputType === Enum.UserInputType.Touch) down();
			});
			b.InputEnded.Connect((i) => {
				if (i.UserInputType === Enum.UserInputType.Touch) up();
			});
			return b;
		};
		button("ATK", 96, -100, -110, "e0463c", () => (this.held.attack = true), () => (this.held.attack = false));
		button("Q", 66, -200, -70, "7c5cff", () => this.press("skill"), () => this.release("skill"));
		button("E", 66, -180, -170, "3cb4e0", () => this.press(this.hasSkill2() ? "skill2" : "skill"), () => {
			this.release("skill2");
			this.release("skill");
		});
		button("DASH", 58, -90, -215, "2f6fe0", () => (this.held.dash = true), () => (this.held.dash = false));
	}
}
