import { Container, Sprite, type Texture } from "pixi.js";
import type { Painted } from "./art/canvas";
import { EYE_IN_HEAD, RIG, type MascotParts } from "./art/mascot";

export type MascotPose = "idle" | "gallop" | "rear" | "trot";

/**
 * Pixi rig for the horse mascot. Pure presentation: it never touches game
 * state. `update(dt)` advances the current pose; poses blend smoothly.
 */
export class MascotRig {
  readonly root = new Container();
  private readonly pivot = new Container();
  private readonly body: Sprite;
  /** Neck and head sprite plus the eyelid, rotated together. */
  private readonly neck = new Container();
  private readonly tail: Sprite;
  private readonly lid: Sprite;
  private readonly legs: Array<{ s: Sprite; front: boolean; far: boolean }>;
  private t = 0;
  private blinkIn = 2.5;
  private blinkT = 0;
  pose: MascotPose = "idle";
  private rearAmt = 0;
  private gallopAmt = 0;
  private phase = 0;
  /** Speed in world units per second (drives the gallop cadence). */
  speed = 0;

  constructor(parts: MascotParts, tex: (p: Painted) => Texture) {
    const mk = (p: Painted) => {
      const s = new Sprite(tex(p));
      s.anchor.set(p.ax / (s.texture.width || p.w), p.ay / (s.texture.height || p.h));
      return s;
    };
    this.body = mk(parts.body);
    this.tail = mk(parts.tail);
    this.lid = mk(parts.eyelid);
    this.legs = [
      { s: mk(parts.legFar), front: false, far: true },
      { s: mk(parts.legFar), front: true, far: true },
      { s: mk(parts.legNear), front: false, far: false },
      { s: mk(parts.legNear), front: true, far: false },
    ];
    // Draw order: far legs, tail, body, neck/head (+ lid), near legs.
    this.legs.filter((l) => l.far).forEach((l) => this.pivot.addChild(l.s));
    this.pivot.addChild(this.tail, this.body, this.neck);
    this.neck.addChild(mk(parts.neckHead), this.lid);
    this.lid.position.set(EYE_IN_HEAD.x, EYE_IN_HEAD.y);
    this.lid.visible = false;
    this.legs.filter((l) => !l.far).forEach((l) => this.pivot.addChild(l.s));
    this.root.addChild(this.pivot);
    // Rear pivot: the hind hooves.
    this.pivot.pivot.set(RIG.hip.x, 0);
    this.pivot.position.set(RIG.hip.x, 0);
    this.layout(0, 0, 0);
  }

  private layout(bob: number, neckRot: number, tailRot: number) {
    this.body.position.set(RIG.body.x, RIG.body.y + bob);
    this.neck.position.set(RIG.neck.x, RIG.neck.y + bob);
    this.neck.rotation = neckRot;
    this.tail.position.set(RIG.tail.x, RIG.tail.y + bob);
    this.tail.rotation = tailRot;
    for (const l of this.legs) {
      const j = l.front ? RIG.shoulder : RIG.hip;
      l.s.position.set(j.x + (l.far ? 4 : 0), j.y + bob * 0.6);
    }
  }

  /** 0 standing, 1 fully reared: the shadow shrinks toward the hind hooves. */
  get rearing(): number {
    return this.rearAmt;
  }
  /** 0..1 how airborne the gallop stride is right now: the shadow lightens at mid-stride. */
  get lift(): number {
    return Math.abs(Math.sin(this.phase)) * this.gallopAmt;
  }

  update(dt: number, reduceMotion: boolean) {
    this.t += dt;
    const targetRear = this.pose === "rear" ? 1 : 0;
    const targetGallop = this.pose === "gallop" || this.pose === "trot" ? 1 : 0;
    this.rearAmt += (targetRear - this.rearAmt) * Math.min(1, dt * 7);
    this.gallopAmt += (targetGallop - this.gallopAmt) * Math.min(1, dt * 6);
    const cadence = this.pose === "trot" ? 7 : 11;
    this.phase += dt * (reduceMotion ? 0 : cadence);

    const breathe = reduceMotion ? 0 : Math.sin(this.t * 2.1) * 0.8;
    const g = this.gallopAmt;
    const swing = 0.62 * g;
    const bob = breathe * (1 - g) - Math.abs(Math.sin(this.phase)) * 5 * g;
    const headIdle = reduceMotion ? 0 : Math.sin(this.t * 0.9) * 0.04 + Math.sin(this.t * 2.3) * 0.015;
    const neckRot = headIdle * (1 - g) + Math.sin(this.phase + 0.6) * 0.09 * g - this.rearAmt * 0.35;
    const tailRot = (reduceMotion ? 0 : Math.sin(this.t * 1.7) * 0.12) * (1 - g) + (0.45 + Math.sin(this.phase) * 0.15) * g + this.rearAmt * -0.2;
    this.layout(bob, neckRot, tailRot);
    this.body.scale.y = 1 + (reduceMotion ? 0 : Math.sin(this.t * 2.1) * 0.012 * (1 - g));

    for (const l of this.legs) {
      const off = (l.front ? 0 : Math.PI) + (l.far ? 0.5 : 0);
      let a = Math.sin(this.phase + off) * swing;
      // Rear: front legs tuck forward, hind legs plant.
      if (l.front) a = a * (1 - this.rearAmt) + this.rearAmt * (l.far ? -1.1 : -0.8);
      else a = a * (1 - this.rearAmt) + this.rearAmt * 0.35;
      l.s.rotation = a;
    }
    this.pivot.rotation = -0.62 * this.rearAmt;

    // Blink every few seconds.
    this.blinkIn -= dt;
    if (this.blinkIn <= 0) {
      this.blinkT = 0.14;
      this.blinkIn = 2.2 + Math.random() * 3.2;
    }
    if (this.blinkT > 0) this.blinkT -= dt;
    this.lid.visible = this.blinkT > 0;
  }
}
