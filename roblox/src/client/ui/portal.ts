// The Open World's dungeon portal panel (web worldUi.ts #wu-portal): shown while standing at the cave,
// with how many heroes are there and ready; everyone there presses READY to go in together.

import { OPEN_WORLD, PORTAL_RADIUS } from "shared/gen/world";
import { FLAG, P, Snapshot } from "shared/net";
import { border, box, corner, cssButton, hex, label, pad } from "./kit";

export class PortalPanel {
	private gui = new Instance("ScreenGui");
	private panel: Frame;
	private note: TextLabel;
	private btn: TextButton;
	private meReady = false;

	constructor(parent: Instance, private setReady: (ready: boolean) => void) {
		this.gui.Name = "RiftbornPortal";
		this.gui.ResetOnSpawn = false;
		this.gui.IgnoreGuiInset = true;
		this.gui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling;
		this.gui.DisplayOrder = 7;
		this.gui.Parent = parent;
		// #wu-portal { left: 50%; top: 70px; background: rgba(14, 10, 30, 0.88); border: 2px solid #5a8aff; border-radius: 6px; padding: 10px 14px }
		this.panel = box(this.gui, {
			AnchorPoint: new Vector2(0.5, 0),
			Position: new UDim2(0.5, 0, 0, 70),
			Size: UDim2.fromOffset(330, 108),
			BackgroundTransparency: 0.12,
			BackgroundColor3: hex("#0e0a1e"),
			Visible: false,
		});
		border(this.panel, "#5a8aff", 2);
		corner(this.panel, 6);
		pad(this.panel, 10, 14);
		label(this.panel, "DUNGEON PORTAL", 10, "#8ab4ff", { Size: new UDim2(1, 0, 0, 14) });
		this.note = label(this.panel, "", 8, "#c9b8c0", { Position: UDim2.fromOffset(0, 20), Size: new UDim2(1, 0, 0, 30), LineHeight: 1.6 });
		this.btn = cssButton(this.panel, "READY", { size: UDim2.fromOffset(110, 30), font: 10, bg: "#ffd23f", color: "#1a1220", border: "#b8901a", borderW: 2, radius: 3, shadow: 0 });
		const holder = this.btn.Parent as Frame;
		holder.AnchorPoint = new Vector2(0.5, 1);
		holder.Position = new UDim2(0.5, 0, 1, 0);
		this.btn.Activated.Connect(() => this.setReady(!this.meReady));
	}

	update(snap: Snapshot | undefined) {
		if (!snap || snap.stage !== "world") {
			this.panel.Visible = false;
			return;
		}
		const near = (r: (string | number | boolean)[]) =>
			!r[P.owner] && math.sqrt(((r[P.x] as number) - OPEN_WORLD.portal.x) ** 2 + ((r[P.y] as number) - OPEN_WORLD.portal.y) ** 2) <= PORTAL_RADIUS + 12;
		const me = snap.players.find((r) => r[P.id] === snap.you);
		const show = me !== undefined && near(me);
		this.panel.Visible = show;
		if (!show) return;
		const here = snap.players.filter((r) => near(r));
		const ready = here.filter((r) => ((r[P.flags] as number) & FLAG.ready) !== 0).size();
		this.meReady = (((me![P.flags] as number) & FLAG.ready) !== 0);
		const n = here.size();
		this.note.Text = snap.notice !== "" ? snap.notice : `${n} hero${n === 1 ? "" : "es"} at the portal · ${ready} ready\nEveryone here presses READY to go in together`;
		this.btn.Text = this.meReady ? "CANCEL" : "READY";
		this.btn.BackgroundColor3 = hex(this.meReady ? "#7a6a8a" : "#ffd23f");
		this.btn.TextColor3 = hex(this.meReady ? "#ffffff" : "#1a1220");
	}
}
