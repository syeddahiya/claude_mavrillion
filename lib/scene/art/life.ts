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
