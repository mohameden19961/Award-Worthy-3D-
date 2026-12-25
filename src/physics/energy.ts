import type { Vec3 } from './vec';

/** The parts of a rigid body the ledger needs. A Rapier body satisfies it as is. */
export interface EnergyBody {
  mass(): number;
  worldCom(): Vec3;
  linvel(): Vec3;
  angvel(): Vec3;
  rotation(): { x: number; y: number; z: number; w: number };
  principalInertia(): Vec3;
  principalInertiaLocalFrame(): { x: number; y: number; z: number; w: number };
}

type Quat = { x: number; y: number; z: number; w: number };

const multiply = (a: Quat, b: Quat): Quat => ({
  x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
  y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
  z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
  w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
});

/** Rotates v by the inverse of q. */
const unrotate = (q: Quat, v: Vec3): Vec3 => {
  const tx = 2 * (v.y * q.z - v.z * q.y);
  const ty = 2 * (v.z * q.x - v.x * q.z);
  const tz = 2 * (v.x * q.y - v.y * q.x);
  return {
    x: v.x + q.w * tx + (ty * q.z - tz * q.y),
    y: v.y + q.w * ty + (tz * q.x - tx * q.z),
    z: v.z + q.w * tz + (tx * q.y - ty * q.x),
  };
};

/** Energy of travelling plus energy of spinning. */
export function kineticEnergy(body: EnergyBody): number {
  const v = body.linvel();
  const w = unrotate(multiply(body.rotation(), body.principalInertiaLocalFrame()), body.angvel());
  const i = body.principalInertia();
  return 0.5 * body.mass() * (v.x * v.x + v.y * v.y + v.z * v.z) + 0.5 * (i.x * w.x * w.x + i.y * w.y * w.y + i.z * w.z * w.z);
}

/**
 * Height energy above `rest`, the lowest the centre of mass can sit.
 *
 * The solver updates velocity before position, so it does not conserve ½mv² + mgy exactly.
 * It conserves the same sum with the height taken half a substep earlier. Using that height
 * keeps the integrator's own rounding out of the heat reading.
 */
export function potentialEnergy(body: EnergyBody, gravity: number, rest: number, substep: number): number {
  return body.mass() * gravity * (body.worldCom().y - 0.5 * substep * body.linvel().y - rest);
}

/**
 * Follows energy through a simulation. Whatever leaves motion and height while nobody is
 * touching anything has become heat. Energy supplied from outside is never counted.
 */
export class EnergyLedger {
  heat = 0;
  private before = 0;

  reset() {
    this.heat = 0;
  }
  open(mechanical: number) {
    this.before = mechanical;
  }
  close(mechanical: number, touched: boolean) {
    if (!touched) this.heat = Math.max(0, this.heat + this.before - mechanical);
  }
}
