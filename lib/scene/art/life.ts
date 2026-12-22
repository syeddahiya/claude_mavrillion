/**
 * Campus life: students and wildlife. Each is a few small frames painted once;
 * behaviour lives in lib/scene/ambient.ts.
 */
import { UNITS_PER_METRE as U } from "../projection";
import { type Painted, hex, mix, paint, rgb, rng, softShadow } from "./canvas";

const SHIRTS = ["#2f5f93", "#e07a3a", "#f1ede3", "#6b8f5e", "#8a5a8c", "#d9b44a", "#3f4a5c", "#c4554d"];
const PANTS = ["#33415c", "#3b3f47", "#6d6152", "#2a3550", "#8a7f6e"];
const SKIN = ["#f1c9a5", "#d9a57c", "#b37a52", "#8a5a3a", "#5e3d29"];
const HAIR = ["#2a1f19", "#4a3324", "#7b5233", "#c79a5a", "#1c1c22"];
const PACKS = ["#24497a", "#c24f3a", "#3e3e46", "#5f7d55", "#d08a35"];

/** A student seen side-on, walking right. `frame` 0..5 drives the stride. Anchor = feet. */
export function paintStudent(variant: number, frame: number, scale: number): Painted {
  const r = rng(variant * 97 + 3);
  const hM = 1.62 + r() * 0.2;
  const h = hM * U * 0.94;
  const w = 34;
  const shirt = SHIRTS[variant % SHIRTS.length];
  const pants = PANTS[Math.floor(r() * PANTS.length)];
  const skin = SKIN[Math.floor(r() * SKIN.length)];
  const hair = HAIR[Math.floor(r() * HAIR.length)];
  const pack = PACKS[Math.floor(r() * PACKS.length)];
  const longHair = r() < 0.45;
  return paint(w, h + 4, scale, (g) => {
    const cx = w / 2;
    const foot = h + 1;
    const hip = foot - h * 0.47;
    const shoulder = foot - h * 0.8;
    const t = (frame / 6) * Math.PI * 2;
    const swing = Math.sin(t) * 0.45;
    softShadow(g, cx + 3, foot + 1, 9, 2.2, 0.3);
    const leg = (a: number, col: string) => {
      g.strokeStyle = col;
      g.lineWidth = 4.2;
      g.beginPath();
      g.moveTo(cx, hip);
      const kx = cx + Math.sin(a) * h * 0.24;
      const ky = hip + Math.cos(a) * h * 0.24;
      g.lineTo(kx, ky);
      const bend = a < 0 ? 0.35 : 0;
      g.lineTo(kx + Math.sin(a - bend) * h * 0.23, ky + Math.cos(a - bend) * h * 0.23);
      g.stroke();
      g.fillStyle = "#2b2b30";
      g.beginPath();
      g.ellipse(kx + Math.sin(a - bend) * h * 0.23 + 2, ky + Math.cos(a - bend) * h * 0.23, 3.2, 1.6, 0, 0, Math.PI * 2);
      g.fill();
    };
    const arm = (a: number, col: string) => {
      g.strokeStyle = col;
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(cx, shoulder + 2);
      g.lineTo(cx + Math.sin(a) * h * 0.2, shoulder + 2 + Math.cos(a) * h * 0.2);
      g.lineTo(cx + Math.sin(a + 0.3) * h * 0.36, shoulder + 2 + Math.cos(a) * h * 0.36);
      g.stroke();
    };
    const far = rgb(mix(hex(pants), [20, 20, 30], 0.25));
    leg(-swing, far);
    arm(swing, rgb(mix(hex(shirt), [20, 20, 30], 0.3)));
    // backpack
    g.fillStyle = pack;
    g.beginPath();
    g.roundRect(cx - 10, shoulder, 8, h * 0.28, 3);
    g.fill();
    // torso
    g.fillStyle = shirt;
    g.beginPath();
    g.roundRect(cx - 4.5, shoulder - 1, 9, hip - shoulder + 3, 3);
    g.fill();
    leg(swing, pants);
    arm(-swing, shirt);
    // head
    g.fillStyle = skin;
    g.beginPath();
    g.arc(cx + 0.8, shoulder - h * 0.09, h * 0.075, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = hair;
    g.beginPath();
    g.arc(cx, shoulder - h * 0.11, h * 0.075, Math.PI * 0.9, Math.PI * 2.15);
    g.fill();
    if (longHair) g.fillRect(cx - h * 0.075, shoulder - h * 0.11, h * 0.06, h * 0.12);
  }, [w / 2, h + 1]);
}

export function paintDuck(frame: number, scale: number, drake = true): Painted {
  return paint(30, 20, scale, (g) => {
    const bob = frame ? 0.8 : 0;
    g.fillStyle = "rgba(255,255,255,0.35)";
    g.beginPath();
    g.ellipse(14, 16, 13, 2.2, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = drake ? "#8d7f6c" : "#9b7f5c";
    g.beginPath();
    g.ellipse(13, 12 + bob, 10, 4.6, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = drake ? "#d9d3c4" : "#b8986f";
    g.beginPath();
    g.ellipse(12, 11 + bob, 7, 2.8, -0.1, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#3c3c3c";
    g.beginPath();
    g.moveTo(3, 11 + bob);
    g.lineTo(7, 9 + bob);
    g.lineTo(7, 13 + bob);
    g.fill();
    g.fillStyle = drake ? "#2f6b4a" : "#8a6c4c";
    g.beginPath();
    g.arc(22, 6 + bob, 3.6, 0, Math.PI * 2);
    g.fill();
    g.fillRect(19.5, 6 + bob, 4, 6);
    g.fillStyle = "#e6a93a";
    g.beginPath();
    g.ellipse(26.5, 6.8 + bob, 2.4, 1.1, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#111";
    g.fillRect(22.5, 5 + bob, 1.1, 1.1);
  }, [14, 14]);
}

export function paintTurtle(scale: number, swimming = false): Painted {
  return paint(26, 14, scale, (g) => {
    if (swimming) {
      g.fillStyle = "rgba(255,255,255,0.35)";
      g.beginPath();
      g.ellipse(12, 10, 11, 2, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = "#4c5b3c";
    g.beginPath();
    g.ellipse(12, 9, 9, swimming ? 2.8 : 5, 0, Math.PI, 0);
    g.fill();
    g.fillStyle = "#6b7a4c";
    g.beginPath();
    g.ellipse(11, 7.5, 5, swimming ? 1.5 : 2.6, 0, Math.PI, 0);
    g.fill();
    g.fillStyle = "#5b6b45";
    g.beginPath();
    g.ellipse(22, 8, 2.6, 1.8, 0.2, 0, Math.PI * 2);
    g.fill();
    if (!swimming) {
      g.fillStyle = "#c9a64a";
      g.fillRect(20, 7.4, 3, 0.8);
    }
  }, [12, 9]);
}

/** Flying bird silhouette; frames 0..2 = wings up / level / down. */
export function paintBird(frame: number, scale: number): Painted {
  return paint(24, 14, scale, (g) => {
    g.strokeStyle = "#3d4656";
    g.lineWidth = 1.6;
    const wy = [-5, 0, 4][frame];
    g.beginPath();
    g.moveTo(2, 7 + wy);
    g.quadraticCurveTo(7, 7 + wy * 0.3, 12, 7);
    g.quadraticCurveTo(17, 7 + wy * 0.3, 22, 7 + wy);
    g.stroke();
    g.fillStyle = "#3d4656";
    g.beginPath();
    g.ellipse(12, 7.5, 3, 1.4, 0, 0, Math.PI * 2);
    g.fill();
  }, [12, 7]);
}

export function paintSquirrel(frame: number, scale: number): Painted {
  return paint(30, 22, scale, (g) => {
    const hop = frame === 1;
    softShadow(g, 14, 20, 8, 1.6, 0.25);
    g.fillStyle = "#8a6446";
    // tail
    g.beginPath();
    g.moveTo(10, 17);
    g.bezierCurveTo(-2, 16, 0, 0, 9, hop ? 4 : 2);
    g.bezierCurveTo(6, 8, 8, 12, 13, 15);
    g.fill();
    g.fillStyle = "#a07b56";
    g.beginPath();
    g.ellipse(16, hop ? 14 : 15, 6, hop ? 3.6 : 4.5, hop ? -0.3 : -0.6, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.arc(21, hop ? 11 : 10, 3.2, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#e7d3b5";
    g.beginPath();
    g.ellipse(18, 16, 3, 2, -0.4, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#111";
    g.fillRect(22, hop ? 10 : 9, 1.1, 1.1);
    g.fillStyle = "#8a6446";
    g.beginPath();
    g.moveTo(19.5, hop ? 8.5 : 7.5);
    g.lineTo(20.5, hop ? 6 : 5);
    g.lineTo(21.5, hop ? 8.5 : 7.5);
    g.fill();
  }, [15, 19]);
}

export { rgb };

/**
 * A campus shuttle bus seen from the lot, three-quarter side (generic livery,
 * no UTA marks). Facing right; flip x for the other direction. Size in lot units,
 * scale the sprite by the layer's parallax. Anchor = middle of the wheel line.
 */
export function paintShuttle(scale: number): Painted {
  const L = 10.5 * U;
  const Hb = 3.0 * U * 0.94;
  const roof = 0.55 * U;
  const w = L + 10;
  const h = Hb + roof + 14;
  return paint(w, h, scale, (g) => {
    const x0 = 4;
    const top = 4 + roof;
    const base = top + Hb;
    // Roof (seen from slightly above)
    g.fillStyle = "#e9edf0";
    g.beginPath();
    g.moveTo(x0 + 12, top);
    g.lineTo(x0 + 26, 4);
    g.lineTo(x0 + L - 8, 4);
    g.lineTo(x0 + L, top);
    g.closePath();
    g.fill();
    // Body
    g.fillStyle = "#f6f7f5";
    g.beginPath();
    g.moveTo(x0 + 10, top);
    g.lineTo(x0 + L - 2, top);
    g.quadraticCurveTo(x0 + L + 4, top + 4, x0 + L + 4, top + 18);
    g.lineTo(x0 + L + 4, base - 6);
    g.lineTo(x0, base - 6);
    g.lineTo(x0, top + 14);
    g.quadraticCurveTo(x0, top, x0 + 10, top);
    g.fill();
    // Livery: blue skirt and an orange stripe
    g.fillStyle = "#2f5e8f";
    g.fillRect(x0, base - Hb * 0.36, L + 4, Hb * 0.36 - 6);
    g.fillStyle = "#e0782f";
    g.fillRect(x0, base - Hb * 0.4, L + 4, 4);
    // Windows (tinted), windshield at the front
    const wy = top + 6;
    const wh = Hb * 0.36;
    for (let i = 0; i < 6; i++) {
      const wx = x0 + 18 + i * ((L - 60) / 6);
      g.fillStyle = "#3c5670";
      g.fillRect(wx, wy, (L - 60) / 6 - 5, wh);
      g.fillStyle = "rgba(255,255,255,0.22)";
      g.fillRect(wx + 2, wy + 2, 6, wh - 4);
    }
    g.fillStyle = "#33495f";
    g.fillRect(x0 + L - 30, wy - 2, 30, wh + 10);
    g.fillStyle = "rgba(255,255,255,0.25)";
    g.fillRect(x0 + L - 26, wy, 8, wh + 4);
    // Door
    g.fillStyle = "#2b3d50";
    g.fillRect(x0 + L - 48, wy, 14, Hb - 14);
    // Wheels
    for (const wx of [x0 + 28, x0 + L - 34]) {
      g.fillStyle = "#1e2126";
      g.beginPath();
      g.arc(wx, base - 6, 9, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#9aa1a8";
      g.beginPath();
      g.arc(wx, base - 6, 4, 0, Math.PI * 2);
      g.fill();
    }
    // Head and tail lights
    g.fillStyle = "#fff4c8";
    g.fillRect(x0 + L + 1, base - 16, 3, 4);
    g.fillStyle = "#c43a2e";
    g.fillRect(x0, base - 18, 3, 5);
  }, [4 + L / 2, 4 + roof + Hb - 2]);
}

/** A cyclist riding right, side-on. `frame` 0..3 turns the pedals. Anchor = wheel contact. */
export function paintCyclist(variant: number, frame: number, scale: number): Painted {
  const r = rng(variant * 53 + 11);
  const shirt = SHIRTS[(variant + 3) % SHIRTS.length];
  const skin = SKIN[Math.floor(r() * SKIN.length)];
  const frameCol = ["#2f5e8f", "#c4554d", "#3f4a5c", "#6b8f5e"][variant % 4];
  const w = 1.9 * U;
  const h = 1.75 * U * 0.94;
  return paint(w + 6, h + 4, scale, (g) => {
    const ground = h + 2;
    const wr = 0.34 * U;
    const back = 3 + wr;
    const front = w + 3 - wr;
    // Wheels
    g.strokeStyle = "#23262b";
    g.lineWidth = 2;
    for (const x of [back, front]) {
      g.beginPath();
      g.arc(x, ground - wr, wr, 0, Math.PI * 2);
      g.stroke();
    }
    // Frame
    const crank = { x: (back + front) / 2 - 3, y: ground - wr };
    const seat = { x: crank.x - 6, y: ground - wr - 0.55 * U };
    const bar = { x: front - 6, y: ground - wr - 0.62 * U };
    g.strokeStyle = frameCol;
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(back, ground - wr);
    g.lineTo(crank.x, crank.y);
    g.lineTo(seat.x, seat.y);
    g.lineTo(back, ground - wr);
    g.moveTo(crank.x, crank.y);
    g.lineTo(bar.x, bar.y);
    g.lineTo(front, ground - wr);
    g.moveTo(seat.x, seat.y);
    g.lineTo(bar.x, bar.y);
    g.stroke();
    // Rider: legs follow the pedals
    const a = (frame / 4) * Math.PI * 2;
    const pedal = (k: number) => ({ x: crank.x + Math.cos(a + k) * 6, y: crank.y + Math.sin(a + k) * 6 });
    const hip = { x: seat.x + 1, y: seat.y - 3 };
    g.strokeStyle = PANTS[variant % PANTS.length];
    g.lineWidth = 3.2;
    g.lineCap = "round";
    for (const k of [0, Math.PI]) {
      const p = pedal(k);
      const knee = { x: (hip.x + p.x) / 2 + 6, y: (hip.y + p.y) / 2 - 4 };
      g.beginPath();
      g.moveTo(hip.x, hip.y);
      g.lineTo(knee.x, knee.y);
      g.lineTo(p.x, p.y);
      g.stroke();
    }
    // Torso leaning forward, arm to the bars, head
    const sh = { x: hip.x + 10, y: hip.y - 0.5 * U };
    g.strokeStyle = shirt;
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(hip.x, hip.y);
    g.lineTo(sh.x, sh.y);
    g.stroke();
    g.strokeStyle = skin;
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(sh.x, sh.y);
    g.lineTo(bar.x, bar.y);
    g.stroke();
    g.fillStyle = skin;
    g.beginPath();
    g.arc(sh.x + 4, sh.y - 7, 4.4, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = ["#f1ede3", "#2f5e8f", "#e07a3a"][variant % 3]; // helmet
    g.beginPath();
    g.arc(sh.x + 4, sh.y - 8.5, 4.8, Math.PI, Math.PI * 2);
    g.fill();
  }, [(w + 6) / 2, h + 2]);
}

/** A small butterfly; `frame` 0..1 for wing beats. */
export function paintButterfly(frame: number, scale: number, color = "#f2a23a"): Painted {
  return paint(14, 12, scale, (g) => {
    const open = frame === 0 ? 1 : 0.35;
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(7 - 3.4 * open, 5, 3.4 * open, 3.4, -0.3, 0, Math.PI * 2);
    g.ellipse(7 + 3.4 * open, 5, 3.4 * open, 3.4, 0.3, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#2a2a2a";
    g.fillRect(6.4, 2.5, 1.2, 7);
  }, [7, 6]);
}

/** A sunlit mote of pollen or dust: a tiny soft glow. */
export function paintMote(scale: number): Painted {
  return paint(12, 12, scale, (g) => {
    const gr = g.createRadialGradient(6, 6, 0, 6, 6, 6);
    gr.addColorStop(0, "rgba(255,248,220,0.95)");
    gr.addColorStop(0.4, "rgba(255,240,200,0.45)");
    gr.addColorStop(1, "rgba(255,240,200,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 12, 12);
  }, [6, 6]);
}

/** A drifting leaf. */
export function paintLeaf(seed: number, scale: number): Painted {
  const c = ["#7da04a", "#a8b84c", "#c99a3c", "#5f8a3e"][seed % 4];
  return paint(12, 8, scale, (g) => {
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(1, 4);
    g.quadraticCurveTo(6, -1, 11, 4);
    g.quadraticCurveTo(6, 9, 1, 4);
    g.fill();
    g.strokeStyle = "rgba(60,70,30,0.6)";
    g.lineWidth = 0.6;
    g.beginPath();
    g.moveTo(1.5, 4);
    g.lineTo(10.5, 4);
    g.stroke();
  }, [6, 4]);
}
