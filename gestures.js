// Turns hand positions into actions on the scan.
import { N, S, setSlice, redraw } from "./head.js";

export const events = { say() {}, hold() {}, confirm() {} };
export const info = { style: "A", frames: 0, lost: 0, light: null };
export const NAMES = { A: "Pinch and drag", B: "Hand height" };
export const HELP = {
  A: "Pinch thumb and index finger to grab the scan. Move up or down to change the slice. Let go to stop. Thumbs up, held, confirms.",
  B: "Hold your open hand in view. Its height sets the slice. Make a fist to lock it. Thumbs up, held, confirms."
};
const HOLD_SECONDS = 0.8;

// One Euro filter: calm when the hand rests, quick when it moves
class OneEuro {
  constructor(minCutoff = 1.2, beta = 1.5) { this.min = minCutoff; this.beta = beta; this.x = null; }
  alpha(cutoff, dt) { const r = 2 * Math.PI * cutoff * dt; return r / (r + 1); }
  filter(x, t) {
    if (this.x === null || t - this.t > 0.4) { this.x = x; this.dx = 0; this.t = t; return x; }
    const dt = Math.max(0.001, t - this.t);
    this.t = t;
    this.dx += this.alpha(1, dt) * ((x - this.x) / dt - this.dx);
    this.x += this.alpha(this.min + this.beta * Math.abs(this.dx), dt) * (x - this.x);
    return this.x;
  }
}
const smoothX = new OneEuro(), smoothY = new OneEuro();

let pinch = [false, false], grab = null, zoomStart = null;
let history = [], thumbSince = 0, confirmed = false, mode = "none";
export const isPinching = i => pinch[i];

export function reset() {
  grab = zoomStart = null;
  history = [];
  mode = "none";
  smoothX.x = smoothY.x = null;
}
export function setStyle(style) { info.style = style; reset(); }

const distance = (a, b) => Math.hypot((a.x - b.x) * 4 / 3, a.y - b.y);

function readHand(h, wasPinching) {
  const size = Math.max(0.02, distance(h[0], h[9]));
  // A finger is folded when its tip is not farther from the wrist than its middle joint
  const fist = [[8, 6], [12, 10], [16, 14], [20, 18]]
    .every(([tip, joint]) => distance(h[tip], h[0]) < distance(h[joint], h[0]) * 1.08);
  const thumbUp = fist && h[4].y < h[5].y - 0.35 * size && h[4].y < h[3].y;
  const gap = distance(h[4], h[8]) / size;
  return { fist, thumbUp, pinch: !fist && gap < (wasPinching ? 0.55 : 0.35) };
}

// Opening or closing the hand moves it a little, so go back to just before that
function undoDrift(t, seconds) {
  let value = S.slice;
  for (const p of history) if (p.t <= t - seconds) value = p.slice;
  setSlice(value);
  history = [];
}
function remember(t) {
  history.push({ t, slice: S.slice });
  if (history.length > 40) history.shift();
}

export function useHands(hands, t) {
  info.frames++;
  if (!hands.length) {
    info.lost++;
    pinch = [false, false];
    grab = zoomStart = null;
    thumbSince = 0;
    confirmed = false;
    mode = "none";
    events.hold(0);
    return events.say("No hand visible", "bad");
  }
  const read = hands.map((h, i) => readHand(h, pinch[i]));
  pinch = [read[0].pinch, Boolean(read[1]?.pinch)];

  // Both hands pinch: zoom
  if (pinch[0] && pinch[1]) {
    const d = distance(hands[0][8], hands[1][8]);
    zoomStart ??= { d, zoom: S.zoom };
    S.zoom = Math.min(3, Math.max(0.8, zoomStart.zoom * d / zoomStart.d));
    redraw();
    grab = null;
    thumbSince = 0;
    mode = "zoom";
    events.hold(0);
    return events.say("Zoom", "active");
  }
  zoomStart = null;

  // Thumbs up, held: confirm
  if (read.some(r => r.thumbUp)) {
    if (mode === "move") undoDrift(t, 0.15);
    mode = "confirm";
    grab = null;
    if (confirmed) return events.say(confirmed, confirmed === "Confirmed" ? "ok" : "bad");
    thumbSince ||= t;
    const part = Math.min(1, (t - thumbSince) / HOLD_SECONDS);
    events.hold(part);
    if (part < 1) return events.say("Hold to confirm", "ok");
    confirmed = events.confirm() || "Confirmed";
    events.hold(0);
    events.say("Confirmed", "ok");
    return;
  }
  thumbSince = 0;
  confirmed = false;
  events.hold(0);

  const i = Math.max(0, read.findIndex(r => r.pinch));
  const h = hands[i], r = read[i];

  if (info.style === "A") {
    if (!r.pinch) {
      if (mode === "move") undoDrift(t, 0.1);
      grab = null;
      mode = "idle";
      smoothX.x = smoothY.x = null;
      return events.say("Pinch to grab the scan");
    }
    const x = smoothX.filter((h[4].x + h[8].x) / 2, t);
    const y = smoothY.filter((h[4].y + h[8].y) / 2, t);
    grab ??= { x, y, slice: S.slice, yaw: S.yaw };
    setSlice(grab.slice + (grab.y - y) * N * 1.3);
    S.yaw = grab.yaw - (grab.x - x) * 3;
    remember(t);
    mode = "move";
    return events.say("Moving", "active");
  }

  if (r.fist) {
    if (mode === "move") undoDrift(t, 0.15);
    mode = "locked";
    return events.say("Locked. Thumb up to confirm");
  }
  const y = smoothY.filter(h[9].y, t);
  setSlice((0.78 - y) / 0.56 * (N - 1));
  remember(t);
  mode = "move";
  events.say("Slice follows your hand", "active");
}
