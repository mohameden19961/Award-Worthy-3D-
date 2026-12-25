import type * as RapierModule from '@dimforge/rapier3d-compat';

type Rapier = typeof RapierModule;

interface Letter {
  el: HTMLElement;
  body: RapierModule.RigidBody;
  /** Resting centre, in stage pixels. */
  home: { x: number; y: number };
}

/** Pixels per simulated metre. */
const PX = 90;
const STEP = 1 / 120;

/**
 * Rigid-body physics for ordinary DOM text. Each glyph becomes a cuboid the size of its
 * ink, locked to the plane of the page, and its CSS transform follows the body.
 */
export class LetterWorld {
  private world: RapierModule.World;
  private letters: Letter[] = [];
  private debt = 0;
  private held: { letter: Letter; local: { x: number; y: number }; target: { x: number; y: number } } | null = null;

  constructor(
    private rapier: Rapier,
    stage: HTMLElement,
    glyphs: HTMLElement[],
    /** Pixels kept clear at the top of the stage, e.g. for a fixed header. */
    ceiling = 0,
  ) {
    this.world = new rapier.World({ x: 0, y: 0, z: 0 });
    this.world.timestep = STEP;
    const frame = stage.getBoundingClientRect();
    this.walls(frame.width, frame.height, ceiling / PX);

    for (const el of glyphs) {
      const r = el.getBoundingClientRect();
      if (!el.textContent?.trim() || r.width < 2) continue;
      const home = { x: r.left - frame.left + r.width / 2, y: r.top - frame.top + r.height / 2 };
      const half = { x: (r.width * 0.44) / PX, y: (r.height * 0.37) / PX };
      const body = this.world.createRigidBody(
        rapier.RigidBodyDesc.dynamic()
          .setTranslation(home.x / PX, -home.y / PX, 0)
          .enabledTranslations(true, true, false)
          .enabledRotations(false, false, true)
          .setAngularDamping(0.4)
          .setLinearDamping(0.05)
          .setCcdEnabled(true),
      );
      this.world.createCollider(rapier.ColliderDesc.roundCuboid(half.x * 0.94, half.y * 0.94, 0.3, 0.02).setRestitution(0.35).setFriction(0.5), body);
      this.letters.push({ el, body, home });
    }
  }

  private walls(width: number, height: number, top: number) {
    const w = width / PX;
    const h = height / PX;
    const t = 2;
    const add = (x: number, y: number, hx: number, hy: number) =>
      this.world.createCollider(this.rapier.ColliderDesc.cuboid(hx, hy, 2).setTranslation(x, y, 0).setFriction(0.6).setRestitution(0.3));
    add(w / 2, t - top, w, t);
    add(w / 2, -h - t, w, t);
    add(-t, -h / 2, t, h * 2);
    add(w + t, -h / 2, t, h * 2);
  }

  setGravity(g: number) {
    this.world.gravity = { x: 0, y: g, z: 0 };
    this.letters.forEach(({ body }) => body.wakeUp());
  }

  /** Break the letters out of formation, spreading from a point on the stage. */
  shatter(x: number, y: number) {
    for (const { body } of this.letters) {
      const p = body.translation();
      const dx = p.x - x / PX;
      const dy = p.y + y / PX;
      const d = Math.max(0.6, Math.hypot(dx, dy));
      const k = (3.4 / d) * body.mass();
      body.applyImpulse({ x: dx * k, y: dy * k, z: 0 }, true);
      body.setAngvel({ x: 0, y: 0, z: (dx / d) * -2.4 }, true);
    }
  }

  grab(el: HTMLElement, x: number, y: number) {
    const letter = this.letters.find((l) => l.el === el);
    if (!letter) return false;
    const p = letter.body.translation();
    const angle = this.angle(letter.body);
    const dx = x / PX - p.x;
    const dy = -y / PX - p.y;
    this.held = {
      letter,
      local: { x: dx * Math.cos(-angle) - dy * Math.sin(-angle), y: dx * Math.sin(-angle) + dy * Math.cos(-angle) },
      target: { x: x / PX, y: -y / PX },
    };
    return true;
  }

  moveHand(x: number, y: number) {
    if (this.held) this.held.target = { x: x / PX, y: -y / PX };
  }

  drop() {
    this.held = null;
  }

  private angle(body: RapierModule.RigidBody) {
    const q = body.rotation();
    return 2 * Math.atan2(q.z, q.w);
  }

  private pull() {
    if (!this.held) return;
    const { letter, local, target } = this.held;
    const { body } = letter;
    const p = body.translation();
    const a = this.angle(body);
    const arm = { x: local.x * Math.cos(a) - local.y * Math.sin(a), y: local.x * Math.sin(a) + local.y * Math.cos(a) };
    const v = body.linvel();
    const w = body.angvel().z;
    const m = body.mass() * STEP;
    const k = 180;
    const c = 22;
    body.applyImpulseAtPoint(
      {
        x: m * (k * (target.x - p.x - arm.x) - c * (v.x - w * arm.y)),
        y: m * (k * (target.y - p.y - arm.y) - c * (v.y + w * arm.x)),
        z: 0,
      },
      { x: p.x + arm.x, y: p.y + arm.y, z: 0 },
      true,
    );
  }

  /** Advances real time and writes the transforms. */
  update(dt: number) {
    this.debt = Math.min(this.debt + dt, 0.08);
    while (this.debt >= STEP) {
      this.pull();
      this.world.step();
      this.debt -= STEP;
    }
    for (const { el, body, home } of this.letters) {
      const p = body.translation();
      const degrees = (-this.angle(body) * 180) / Math.PI;
      el.style.transform = `translate(${(p.x * PX - home.x).toFixed(2)}px, ${(-p.y * PX - home.y).toFixed(2)}px) rotate(${degrees.toFixed(2)}deg)`;
    }
  }

  dispose() {
    this.world.free();
    this.letters = [];
    this.held = null;
  }
}
