/**
 * "Dash": Mavrillion's original horse mascot, a cheerful buckskin with a
 * dark wind-swept mane and a blue neckerchief. Painted as separate rig parts
 * (body, legs, neck+head, tail, eyelid) so the scene can animate idle
 * breathing, blinking, a gallop cycle and a short rear. Not based on any
 * existing mascot artwork.
 */
import { type Ctx, type Painted, hex, mix, paint, rgb, shade } from "./canvas";

const COAT = hex("#d49a5a");
const COAT_LIGHT = hex("#ecc58c");
const COAT_DARK = hex("#a8703f");
const MANE = hex("#4a2c20");
const MANE_LIGHT = hex("#7a4a32");
const CREAM = hex("#f1dfc0");
const HOOF = hex("#3a2c26");
const SCARF = hex("#2c5d9b");
const SCARF_TRIM = hex("#e9853b");

/** Joint positions (units) relative to the rig origin at ground level under the body centre. */
export const RIG = {
  body: { x: 0, y: -66 },
  shoulder: { x: 22, y: -60 },
  hip: { x: -24, y: -62 },
  neck: { x: 24, y: -72 },
  tail: { x: -38, y: -76 },
  legLen: 54,
  eye: { x: 26, y: -50 }, // relative to the neck joint
};

export interface MascotParts {
  body: Painted;
  legNear: Painted;
  legFar: Painted;
  neckHead: Painted;
  tail: Painted;
  eyelid: Painted;
}

function bodyPaint(g: Ctx) {
  // Barrel: from chest (right) to rump (left), anchor at centre (60, 30)
  const gr = g.createLinearGradient(0, 4, 0, 58);
  gr.addColorStop(0, rgb(COAT_LIGHT));
  gr.addColorStop(0.55, rgb(COAT));
  gr.addColorStop(1, rgb(COAT_DARK));
  g.fillStyle = gr;
  g.beginPath();
  g.moveTo(22, 18);
  g.bezierCurveTo(30, 6, 70, 4, 90, 10); // back
  g.bezierCurveTo(104, 14, 112, 26, 108, 40); // chest
  g.bezierCurveTo(104, 52, 88, 54, 72, 52); // girth
  g.bezierCurveTo(56, 54, 40, 54, 28, 50); // belly
  g.bezierCurveTo(12, 48, 6, 34, 10, 24); // hindquarter
  g.bezierCurveTo(13, 18, 17, 17, 22, 18);
  g.closePath();
  g.fill();
  // Rump highlight and muscle shading
  g.fillStyle = rgb(COAT_LIGHT, 0.6);
  g.beginPath();
  g.ellipse(30, 22, 16, 8, -0.3, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = rgb(COAT_DARK, 0.35);
  g.beginPath();
  g.ellipse(92, 40, 12, 10, 0.4, 0, Math.PI * 2);
  g.fill();
}

export function paintMascot(scale: number): MascotParts {
  const body = paint(120, 62, scale, bodyPaint, [60, 30]);

  const leg = (far: boolean) =>
    paint(24, RIG.legLen + 8, scale, (g) => {
      const c = far ? shade(COAT, 0.76) : COAT;
      const sock = far ? shade(CREAM, 0.8) : CREAM;
      const gr = g.createLinearGradient(0, 0, 0, RIG.legLen);
      gr.addColorStop(0, rgb(shade(c, 1.04)));
      gr.addColorStop(0.62, rgb(shade(c, 0.9)));
      gr.addColorStop(0.64, rgb(sock));
      gr.addColorStop(1, rgb(sock));
      g.fillStyle = gr;
      g.beginPath();
      // Muscled forearm tapering to a slim cannon, a knee bump, then the fetlock.
      g.moveTo(2, 2);
      g.bezierCurveTo(4, -3, 20, -3, 22, 2);
      g.bezierCurveTo(21, 14, 17, 22, 16, 28);
      g.bezierCurveTo(17.5, 31, 17, 34, 15.5, 36);
      g.lineTo(15.5, RIG.legLen - 6);
      g.bezierCurveTo(16.5, RIG.legLen - 4, 16, RIG.legLen - 3, 15, RIG.legLen - 3);
      g.lineTo(7, RIG.legLen - 3);
      g.lineTo(7.5, 36);
      g.bezierCurveTo(6, 33, 6.5, 30, 8, 28);
      g.bezierCurveTo(6, 20, 2, 12, 2, 2);
      g.fill();
      g.fillStyle = rgb(HOOF);
      g.beginPath();
      g.roundRect(5.5, RIG.legLen - 4, 12.5, 6.5, [1.5, 1.5, 2.5, 2.5]);
      g.fill();
    }, [12, 4]);

  const neckHead = paint(120, 112, scale, (g) => {
    // Anchor at the neck base (18, 96). Big friendly head, thick arched neck.
    const coatGrad = g.createLinearGradient(0, 0, 0, 100);
    coatGrad.addColorStop(0, rgb(COAT_LIGHT));
    coatGrad.addColorStop(1, rgb(COAT));
    // Mane locks behind the neck (fall back and to the left, wind-swept).
    const lock = (x: number, y: number, len: number, w: number, ang: number, c: typeof MANE) => {
      g.save();
      g.translate(x, y);
      g.rotate(ang);
      g.fillStyle = rgb(c);
      g.beginPath();
      g.moveTo(0, -w / 2);
      g.bezierCurveTo(-len * 0.45, -w * 0.9, -len * 0.8, -w * 0.2, -len, w * 0.35);
      g.bezierCurveTo(-len * 0.7, w * 0.25, -len * 0.4, w * 0.7, 0, w / 2);
      g.closePath();
      g.fill();
      g.restore();
    };
    lock(16, 74, 30, 15, 0.55, MANE);
    lock(24, 58, 32, 16, 0.35, MANE_LIGHT);
    lock(32, 44, 32, 16, 0.2, MANE);
    lock(42, 32, 30, 15, 0.05, MANE_LIGHT);
    lock(50, 22, 26, 13, -0.1, MANE);
    // Neck
    g.fillStyle = coatGrad;
    g.beginPath();
    g.moveTo(0, 100);
    g.bezierCurveTo(2, 70, 20, 42, 46, 26);
    g.lineTo(72, 40);
    g.bezierCurveTo(56, 54, 46, 74, 44, 104);
    g.closePath();
    g.fill();
    // Throat shade
    g.fillStyle = rgb(COAT_DARK, 0.35);
    g.beginPath();
    g.moveTo(44, 104);
    g.bezierCurveTo(46, 76, 56, 56, 70, 44);
    g.lineTo(72, 48);
    g.bezierCurveTo(60, 60, 52, 80, 50, 104);
    g.fill();
    // Head: rounded cranium + muzzle
    g.fillStyle = rgb(COAT_LIGHT);
    g.beginPath();
    g.ellipse(64, 30, 23, 21, 0, 0, Math.PI * 2);
    g.fill();
    g.save();
    g.translate(88, 46);
    g.rotate(0.38);
    g.fillStyle = rgb(mix(COAT_LIGHT, COAT, 0.4));
    g.beginPath();
    g.ellipse(0, 0, 21, 15, 0, 0, Math.PI * 2);
    g.fill();
    // Cream muzzle
    g.fillStyle = rgb(CREAM);
    g.beginPath();
    g.ellipse(6, 2, 15, 12, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
    // Blaze
    g.fillStyle = rgb(CREAM);
    g.beginPath();
    g.moveTo(64, 12);
    g.bezierCurveTo(70, 14, 80, 26, 86, 38);
    g.lineTo(80, 40);
    g.bezierCurveTo(74, 30, 68, 22, 61, 15);
    g.closePath();
    g.fill();
    // Cheek blush and shading
    g.fillStyle = "rgba(232,140,110,0.28)";
    g.beginPath();
    g.ellipse(66, 44, 7, 4.5, 0.2, 0, Math.PI * 2);
    g.fill();
    // Nostril + smile
    g.fillStyle = rgb(shade(COAT_DARK, 0.65));
    g.beginPath();
    g.ellipse(100, 47, 2.6, 1.7, 0.6, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = rgb(shade(COAT_DARK, 0.65));
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(85, 59);
    g.quadraticCurveTo(92, 63, 99, 58);
    g.stroke();
    // Ears
    for (const [x, tilt, dark] of [[52, -0.32, true], [62, -0.05, false]] as const) {
      g.save();
      g.translate(x, 12);
      g.rotate(tilt);
      g.fillStyle = rgb(dark ? COAT : COAT_LIGHT);
      g.beginPath();
      g.moveTo(-5, 3);
      g.quadraticCurveTo(-3, -14, 2, -17);
      g.quadraticCurveTo(6, -9, 5, 3);
      g.fill();
      g.fillStyle = rgb(mix(COAT_DARK, hex("#e0a090"), 0.5));
      g.beginPath();
      g.moveTo(-2, 1);
      g.quadraticCurveTo(-1, -9, 1.8, -12);
      g.quadraticCurveTo(3.4, -6, 2.6, 1);
      g.fill();
      g.restore();
    }
    // Forelock
    g.fillStyle = rgb(MANE);
    g.beginPath();
    g.moveTo(54, 10);
    g.bezierCurveTo(62, 4, 72, 8, 74, 18);
    g.bezierCurveTo(68, 14, 64, 16, 62, 22);
    g.bezierCurveTo(60, 16, 56, 14, 54, 10);
    g.fill();
    // Eye (big, friendly), with lashes
    g.fillStyle = "#fffaf0";
    g.beginPath();
    g.ellipse(72, 28, 7.5, 8.5, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#2a1a14";
    g.beginPath();
    g.ellipse(74, 29, 5.4, 6.6, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#fff";
    g.beginPath();
    g.arc(76, 26, 2.1, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.arc(72.5, 32.5, 1, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#2a1a14";
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(66, 21);
    g.lineTo(63.5, 18.5);
    g.moveTo(69, 19.5);
    g.lineTo(67.5, 16.5);
    g.stroke();
    // Neckerchief
    g.fillStyle = rgb(SCARF);
    g.beginPath();
    g.moveTo(0, 88);
    g.quadraticCurveTo(22, 96, 46, 88);
    g.lineTo(45, 97);
    g.lineTo(34, 112);
    g.lineTo(24, 98);
    g.quadraticCurveTo(10, 98, 0, 96);
    g.closePath();
    g.fill();
    g.strokeStyle = rgb(SCARF_TRIM);
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(1, 90);
    g.quadraticCurveTo(22, 98, 45, 90);
    g.stroke();
  }, [18, 96]);

  const tail = paint(60, 64, scale, (g) => {
    // anchor at root (54, 6); flows down-left
    const gr = g.createLinearGradient(54, 0, 4, 60);
    gr.addColorStop(0, rgb(MANE_LIGHT));
    gr.addColorStop(1, rgb(MANE));
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(56, 4);
    g.bezierCurveTo(30, 0, 14, 20, 4, 58);
    g.bezierCurveTo(16, 46, 20, 44, 24, 52);
    g.bezierCurveTo(30, 36, 40, 22, 56, 12);
    g.closePath();
    g.fill();
  }, [54, 6]);

  const eyelid = paint(20, 20, scale, (g) => {
    g.fillStyle = rgb(COAT_LIGHT);
    g.beginPath();
    g.ellipse(10, 10, 8.6, 9.6, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#2a1a14";
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(2.5, 11);
    g.quadraticCurveTo(10, 16, 17.5, 11);
    g.stroke();
  }, [10, 10]);

  return { body, legNear: leg(false), legFar: leg(true), neckHead, tail, eyelid };
}

/** Eye centre within the neck/head part, relative to its anchor. */
export const EYE_IN_HEAD = { x: 72 - 18, y: 28 - 96 };
