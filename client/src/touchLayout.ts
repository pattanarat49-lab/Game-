// Where the touch buttons sit on the screen. Players can move them (SETTING > CUSTOMIZE) and the spots are kept on this device.
import { attackMode } from "./settings";
import { uiClick } from "./audio";

export type TouchKey = "skill" | "skill2" | "attack" | "dash";
export interface Spot {
  x: number;
  y: number;
  r: number;
}
export type TouchLayout = Record<TouchKey, Spot>;

const KEY = "uv-touch-layout";
const NAMES: Record<TouchKey, string> = { skill: "SKILL 1", skill2: "SKILL 2", attack: "ATTACK", dash: "DASH" };
const COLORS: Record<TouchKey, string> = { skill: "#f07a22", skill2: "#f07a22", attack: "#6a2a2a", dash: "#2f8cff" };

/** The game's size in game pixels for this screen (the HUD lays out in these). */
export function gameSize(touch: boolean): { width: number; height: number } {
  const vw = visualViewport?.width ?? innerWidth;
  const vh = visualViewport?.height ?? innerHeight;
  const aspect = Math.max(vw, vh) / Math.max(1, Math.min(vw, vh));
  let height = touch ? 440 : 600;
  let width = Math.round(height * aspect);
  if (width < 1000) [width, height] = [1000, Math.round(1000 / aspect)]; // wide enough for the HUD's top row
  if (width > 1300) [width, height] = [1300, Math.max(360, Math.round(1300 / aspect))];
  return { width, height };
}

/** The standard spots: skills over the sword in the bottom-right corner, the blue dash button under the skills. */
export function defaultLayout(width: number, height: number, advanced = attackMode() === "advance"): TouchLayout {
  // DEFAULT mode's sword button is 1.5x bigger, so it sits lower right and the skills move up.
  // ADVANCE mode's attack stick is 2x bigger, so the skills sit higher above it.
  return advanced
    ? {
        skill: { x: width - 62, y: height - 240, r: 40 },
        skill2: { x: width - 202, y: height - 214, r: 36 },
        attack: { x: width - 112, y: height - 102, r: 92 },
        dash: { x: width - 252, y: height - 104, r: 32 },
      }
    : {
        skill: { x: width - 62, y: height - 205, r: 40 },
        skill2: { x: width - 172, y: height - 192, r: 36 },
        attack: { x: width - 92, y: height - 80, r: 69 },
        dash: { x: width - 202, y: height - 86, r: 32 },
      };
}

/** Saved spots are kept as distances from the bottom-right corner, so they still fit when the screen shape changes. */
type Saved = Partial<Record<TouchKey, { right: number; bottom: number }>>;

function loadSaved(): Saved {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}") as Saved;
  } catch {
    return {};
  }
}

/** The spots to use: the player's own where they moved a button, the standard ones otherwise. */
export function touchLayout(width: number, height: number, advanced?: boolean): TouchLayout {
  const layout = defaultLayout(width, height, advanced);
  const saved = loadSaved();
  for (const k of Object.keys(layout) as TouchKey[]) {
    const s = saved[k];
    if (!s) continue;
    const b = layout[k];
    b.x = Math.min(width - b.r, Math.max(b.r, width - s.right));
    b.y = Math.min(height - b.r, Math.max(b.r, height - s.bottom));
  }
  return layout;
}

function save(layout: TouchLayout, width: number, height: number) {
  const out: Saved = {};
  for (const k of Object.keys(layout) as TouchKey[]) out[k] = { right: Math.round(width - layout[k].x), bottom: Math.round(height - layout[k].y) };
  try {
    localStorage.setItem(KEY, JSON.stringify(out));
  } catch {
    // private mode: not kept
  }
}

function clear() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // nothing kept anyway
  }
}

/** CUSTOMIZE: a full-screen copy of the game screen where each button can be dragged to a new spot. */
export function showLayoutEditor() {
  const { width, height } = gameSize(true);
  let layout = touchLayout(width, height);
  const wrap = document.createElement("div");
  wrap.style.cssText = "position:fixed;inset:0;z-index:9999;background:#0b0710;touch-action:none;user-select:none;font-family:'Press Start 2P',monospace";
  const stage = document.createElement("div");
  stage.style.cssText = `position:absolute;left:50%;top:50%;width:${width}px;height:${height}px;transform-origin:0 0;background:linear-gradient(#2a3a2a,#1d2a1f);outline:2px solid #ffffff33;overflow:hidden`;
  stage.innerHTML = `<div style="position:absolute;left:0;top:0;width:50%;height:100%;display:flex;align-items:center;justify-content:center;color:#ffffff55;font-size:10px;text-align:center;line-height:2">MOVE STICK<br>(left half)</div>
    <div style="position:absolute;left:0;right:0;top:56px;text-align:center;color:#fff;font-size:10px;line-height:2">DRAG THE BUTTONS WHERE YOU WANT THEM</div>`;
  const bar = document.createElement("div");
  bar.style.cssText = "position:absolute;left:0;right:0;top:12px;display:flex;justify-content:center;gap:10px";
  stage.append(bar);
  const btn = (label: string, bg: string, fn: () => void) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.style.cssText = `font:inherit;font-size:10px;padding:8px 14px;border:2px solid #fff;border-radius:6px;background:${bg};color:#fff;cursor:pointer`;
    b.addEventListener("click", () => {
      uiClick();
      fn();
    });
    bar.append(b);
  };
  const circles: Partial<Record<TouchKey, HTMLDivElement>> = {};
  const place = () => {
    for (const k of Object.keys(layout) as TouchKey[]) {
      const s = layout[k];
      const c = circles[k]!;
      c.style.left = `${s.x - s.r}px`;
      c.style.top = `${s.y - s.r}px`;
    }
  };
  for (const k of Object.keys(layout) as TouchKey[]) {
    const s = layout[k];
    const c = document.createElement("div");
    c.textContent = NAMES[k];
    c.style.cssText = `position:absolute;width:${s.r * 2}px;height:${s.r * 2}px;border-radius:50%;background:${COLORS[k]}cc;border:3px solid #ffd23f;color:#fff;font-size:8px;display:flex;align-items:center;justify-content:center;text-align:center;cursor:grab;touch-action:none`;
    let grab: { id: number; dx: number; dy: number } | undefined;
    c.addEventListener("pointerdown", (e) => {
      const p = toGame(e);
      grab = { id: e.pointerId, dx: layout[k].x - p.x, dy: layout[k].y - p.y };
      c.setPointerCapture(e.pointerId);
      c.style.borderColor = "#ffffff";
    });
    c.addEventListener("pointermove", (e) => {
      if (!grab || grab.id !== e.pointerId) return;
      const p = toGame(e);
      const b = layout[k];
      b.x = Math.min(width - b.r, Math.max(b.r, p.x + grab.dx));
      b.y = Math.min(height - b.r, Math.max(b.r, p.y + grab.dy));
      place();
    });
    const drop = () => {
      grab = undefined;
      c.style.borderColor = "#ffd23f";
    };
    c.addEventListener("pointerup", drop);
    c.addEventListener("pointercancel", drop);
    circles[k] = c;
    stage.append(c);
  }
  btn("RESET", "#5a2a2a", () => {
    layout = defaultLayout(width, height);
    place();
  });
  btn("SAVE", "#2a6a3a", () => {
    save(layout, width, height);
    close();
  });
  btn("CANCEL", "#3a3a4a", () => close());
  let scale = 1;
  const fit = () => {
    scale = Math.min(innerWidth / width, innerHeight / height);
    stage.style.transform = `scale(${scale}) translate(-50%,-50%)`;
  };
  const toGame = (e: PointerEvent) => {
    const r = stage.getBoundingClientRect();
    return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
  };
  const close = () => {
    removeEventListener("resize", fit);
    wrap.remove();
  };
  addEventListener("resize", fit);
  fit();
  place();
  wrap.append(stage);
  document.body.append(wrap);
}
