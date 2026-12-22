export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface PhysicsBody {
  id: number;
  isHero: boolean;
  scale: number;
  /** True outer equatorial bounding radius matching createAppleBodyGeometry() (~0.89 * scale). */
  radius: number;
  /** Upright half-height used while riding smoothly along the flat conveyor belt. */
  beltHalfHeight: number;
  pos: Vec3;
  prevPos: Vec3;
  vel: Vec3;
  angVel: Vec3;
  spawnTime: number;
  spawned: boolean;
  resting: boolean;
  inContact: boolean;
}

export const APPLE_PHYS_CONST = {
  gravity: -18.5,
  beltTailX: -12.0,
  beltHeadX: -2.05,
  beltTopY: 32.1,
  beltHalfZ: 1.04,
  beltSpeed: 5.0,
  chuteStartX: -2.15,
  chuteEndX: -1.18,
  chuteStartY: 31.8,
  chuteEndY: 31.34,
  hopperCylBottomY: 27.9,
  hopperCylTopY: 31.65,
  hopperTopR: 3.44,
  coneBottomY: 24.4,
  coneBottomR: 1.15,
  gateY: 25.1,
  yardGroundY: 27.05,
  substeps: 4,
  solverIters: 8,
  /** True equatorial radius of createAppleBodyGeometry() before instance scale. */
  meshEquatorR: 0.89,
  /** True bottom half-height of createAppleBodyGeometry() before instance scale. */
  meshBottomH: 0.67,
};

const CONE_DR = APPLE_PHYS_CONST.hopperTopR - APPLE_PHYS_CONST.coneBottomR; // 2.30
const CONE_DY = APPLE_PHYS_CONST.hopperCylBottomY - APPLE_PHYS_CONST.coneBottomY; // 3.50
const CONE_LEN = Math.hypot(CONE_DR, CONE_DY);
// Inward-pointing unit normal component along radial & vertical axes for the sloped cone wall
const CONE_NR = -CONE_DY / CONE_LEN;
const CONE_NY = CONE_DR / CONE_LEN;

function projectAgainstWalls(b: PhysicsBody, onContact: (nx: number, ny: number, nz: number) => void): void {
  const C = APPLE_PHYS_CONST;
  const r = b.radius;

  // 1. Flat conveyor belt + tail backstop + side guard rails
  if (b.pos.x >= C.beltTailX - 0.6 && b.pos.x <= C.beltHeadX + 0.15 && b.pos.y > C.beltTopY - 0.5 && Math.abs(b.pos.z) < 1.35) {
    // Tail backstop rail keeps apples from ever rolling off the left end
    const minX = C.beltTailX + r;
    if (b.pos.x < minX) {
      b.pos.x = minX;
      onContact(1, 0, 0);
    }
    const minY = C.beltTopY + b.beltHalfHeight;
    if (b.pos.y < minY) {
      b.pos.y = minY;
      onContact(0, 1, 0);
    }
    const maxZ = C.beltHalfZ - r;
    if (b.pos.z > maxZ) {
      b.pos.z = maxZ;
      onContact(0, 0, -1);
    } else if (b.pos.z < -maxZ) {
      b.pos.z = -maxZ;
      onContact(0, 0, 1);
    }
  }

  // 2. Angled steel discharge chute lip handing apples smoothly from belt into glass hopper
  if (b.pos.x > C.chuteStartX && b.pos.x < C.chuteEndX && b.pos.y > 30.8 && b.pos.y < 32.6 && Math.abs(b.pos.z) < 1.25) {
    const t = Math.max(0, Math.min(1, (b.pos.x - C.chuteStartX) / (C.chuteEndX - C.chuteStartX)));
    const lipY = C.chuteStartY + (C.chuteEndY - C.chuteStartY) * t + b.beltHalfHeight;
    if (b.pos.y < lipY) {
      b.pos.y = lipY;
      onContact(0.45, 0.89, 0);
    }
  }

  // 3. Glass hopper upper cylinder (y in [27.9, 31.65]) once clear of the chute lip
  if (b.pos.y < C.hopperCylTopY && b.pos.y >= C.hopperCylBottomY && (b.pos.x > C.chuteStartX || b.pos.y < 31.1)) {
    const rXZ = Math.hypot(b.pos.x, b.pos.z);
    const maxR = Math.max(0.25, C.hopperTopR - r);
    if (rXZ > maxR) {
      const rx = b.pos.x / (rXZ || 1);
      const rz = b.pos.z / (rXZ || 1);
      b.pos.x = rx * maxR;
      b.pos.z = rz * maxR;
      onContact(-rx, 0, -rz);
    }
  }

  // 4. Glass hopper true sloped conical wall (exact perpendicular signed distance)
  if (
    b.pos.y < C.hopperCylBottomY &&
    b.pos.y > C.coneBottomY - 0.5 &&
    b.pos.x > -3.75 &&
    b.pos.x < 3.75 &&
    Math.hypot(b.pos.x, b.pos.z) < 4.2
  ) {
    const rXZ = Math.hypot(b.pos.x, b.pos.z);
    const rx = rXZ > 1e-6 ? b.pos.x / rXZ : 1;
    const rz = rXZ > 1e-6 ? b.pos.z / rXZ : 0;
    // Signed distance inward from the cone surface (positive = safely inside the funnel)
    const sd = (rXZ - C.coneBottomR) * CONE_NR + (b.pos.y - C.coneBottomY) * CONE_NY;
    if (sd < r) {
      const push = r - sd;
      b.pos.x += rx * CONE_NR * push;
      b.pos.z += rz * CONE_NR * push;
      b.pos.y += CONE_NY * push;
      onContact(rx * CONE_NR, CONE_NY, rz * CONE_NR);
    }
  }

  // 5. Closed iris floor blades at bottom of the throat
  const floorY = C.gateY + r * 0.94;
  if (b.pos.x > -3.6 && Math.hypot(b.pos.x, b.pos.z) < 3.8 && b.pos.y < floorY) {
    b.pos.y = floorY;
    onContact(0, 1, 0);
  }

  // 6. Safety yard ground clamp outside the borehole pit
  const groundY = C.yardGroundY + r;
  if (b.pos.x <= -3.6 && b.pos.y < groundY) {
    b.pos.y = groundY;
    onContact(0, 1, 0);
  }
}

export function stepAppleBodies(
  bodies: PhysicsBody[],
  dt: number,
  factoryTimer: number,
  heroInTube: boolean,
): void {
  const C = APPLE_PHYS_CONST;
  const clampedDt = Math.min(Math.max(dt, 0), 0.04);
  if (clampedDt === 0) return;
  const h = clampedDt / C.substeps;

  for (let step = 0; step < C.substeps; step++) {
    // 1. Activate newly spawned apples & predict positions
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      if (!b.spawned) {
        if (factoryTimer >= b.spawnTime) {
          b.spawned = true;
        } else continue;
      }
      if (b.isHero && heroInTube) continue;

      b.prevPos.x = b.pos.x;
      b.prevPos.y = b.pos.y;
      b.prevPos.z = b.pos.z;
      b.inContact = false;

      b.vel.y += C.gravity * h;
      // Mild aerodynamic drag prevents runaway velocities
      const drag = 1 - Math.min(0.25, 0.22 * h);
      b.vel.x *= drag;
      b.vel.z *= drag;

      b.pos.x += b.vel.x * h;
      b.pos.y += b.vel.y * h;
      b.pos.z += b.vel.z * h;
    }

    // 2. Multi-pass Position-Based Dynamics (Gauss-Seidel) constraint projection
    for (let iter = 0; iter < C.solverIters; iter++) {
      // Sphere–sphere overlap projection (symmetrical equal-mass rigid spheres)
      for (let i = 0; i < bodies.length; i++) {
        const a = bodies[i];
        if (!a.spawned || (a.isHero && heroInTube)) continue;
        for (let j = i + 1; j < bodies.length; j++) {
          const b = bodies[j];
          if (!b.spawned || (b.isHero && heroInTube)) continue;

          const dx = b.pos.x - a.pos.x;
          const dy = b.pos.y - a.pos.y;
          const dz = b.pos.z - a.pos.z;
          const minDist = a.radius + b.radius;
          const distSq = dx * dx + dy * dy + dz * dz;

          if (distSq < minDist * minDist) {
            a.inContact = true;
            b.inContact = true;
            let nx: number;
            let ny: number;
            let nz: number;
            let dist: number;
            if (distSq > 1e-8) {
              dist = Math.sqrt(distSq);
              nx = dx / dist;
              ny = dy / dist;
              nz = dz / dist;
            } else {
              // Exact center overlap safeguard: separate vertically
              dist = 0;
              nx = 0;
              ny = 1;
              nz = 0;
            }
            const corr = (minDist - dist) * 0.5;
            a.pos.x -= nx * corr;
            a.pos.y -= ny * corr;
            a.pos.z -= nz * corr;
            b.pos.x += nx * corr;
            b.pos.y += ny * corr;
            b.pos.z += nz * corr;
          }
        }
      }

      // Re-project every body against static belt/chute/cylinder/cone/gate boundaries
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        if (!b.spawned || (b.isHero && heroInTube)) continue;
        projectAgainstWalls(b, () => {
          b.inContact = true;
        });
      }
    }

    // 3. Derive true post-constraint velocities from (pos - prevPos) / h + realistic friction & belt drive
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      if (!b.spawned || (b.isHero && heroInTube)) continue;

      const invH = 1 / h;
      b.vel.x = (b.pos.x - b.prevPos.x) * invH;
      b.vel.y = (b.pos.y - b.prevPos.y) * invH;
      b.vel.z = (b.pos.z - b.prevPos.z) * invH;

      const onBelt =
        b.pos.x >= C.beltTailX - 0.1 &&
        b.pos.x <= C.beltHeadX + 0.1 &&
        b.pos.y >= C.beltTopY + b.beltHalfHeight - 0.08 &&
        b.pos.y <= C.beltTopY + b.beltHalfHeight + 0.16 &&
        Math.abs(b.pos.z) <= C.beltHalfZ + 0.1;

      if (onBelt) {
        // Rubber belt actively conveys apples forward upright so oblate bottoms stay flush with the belt cleats
        b.vel.x += (C.beltSpeed - b.vel.x) * Math.min(1, 10 * h);
        b.vel.z *= Math.max(0, 1 - 6 * h);
        b.angVel.x = 0;
        b.angVel.y = 0;
        b.angVel.z = 0;
      } else if (b.inContact) {
        // Strong damping when settled against the funnel cone, gate, or stacked neighbor apples
        const damp = Math.max(0, 1 - 7.5 * h);
        b.vel.x *= damp;
        b.vel.z *= damp;
        if (b.vel.y > 0) b.vel.y *= damp;
        // Derive physical rolling angular velocity from horizontal translation only — zero ghost spinning!
        const speedXZ = Math.hypot(b.vel.x, b.vel.z);
        if (speedXZ > 0.12) {
          b.angVel.z = -b.vel.x / Math.max(0.2, b.radius);
          b.angVel.x = b.vel.z / Math.max(0.2, b.radius);
          b.angVel.y *= Math.max(0, 1 - 8 * h);
        } else {
          b.angVel.x *= Math.max(0, 1 - 12 * h);
          b.angVel.y *= Math.max(0, 1 - 12 * h);
          b.angVel.z *= Math.max(0, 1 - 12 * h);
        }

        // Clean sleep lock once resting calmly in the hopper
        const speedSq = b.vel.x * b.vel.x + b.vel.y * b.vel.y + b.vel.z * b.vel.z;
        const angSq = b.angVel.x * b.angVel.x + b.angVel.y * b.angVel.y + b.angVel.z * b.angVel.z;
        if (speedSq < 0.08 && angSq < 0.08) {
          b.vel.x = 0;
          b.vel.y = 0;
          b.vel.z = 0;
          b.angVel.x = 0;
          b.angVel.y = 0;
          b.angVel.z = 0;
          b.resting = true;
        } else {
          b.resting = false;
        }
      } else {
        b.resting = false;
        // Light air resistance on spin while airborne inside the hopper
        const airDamp = Math.max(0, 1 - 1.5 * h);
        b.angVel.x *= airDamp;
        b.angVel.y *= airDamp;
        b.angVel.z *= airDamp;
      }
    }
  }
}

export function measureMaxOverlap(bodies: PhysicsBody[]): number {
  let maxOv = 0;
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    if (!a.spawned) continue;
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j];
      if (!b.spawned) continue;
      const d = Math.hypot(b.pos.x - a.pos.x, b.pos.y - a.pos.y, b.pos.z - a.pos.z);
      const ov = a.radius + b.radius - d;
      if (ov > maxOv) maxOv = ov;
    }
  }
  return maxOv;
}

export function measureMaxWallPenetration(bodies: PhysicsBody[]): number {
  const C = APPLE_PHYS_CONST;
  let maxPen = 0;
  for (const b of bodies) {
    if (!b.spawned) continue;
    if (
      b.pos.y < C.hopperCylBottomY &&
      b.pos.x > -3.75 &&
      b.pos.x < 3.75 &&
      Math.hypot(b.pos.x, b.pos.z) < 4.2
    ) {
      const rXZ = Math.hypot(b.pos.x, b.pos.z);
      const sd = (rXZ - C.coneBottomR) * CONE_NR + (b.pos.y - C.coneBottomY) * CONE_NY;
      if (b.radius - sd > maxPen) maxPen = b.radius - sd;
    } else if (b.pos.y < C.hopperCylTopY && b.pos.y >= C.hopperCylBottomY && b.pos.x > C.chuteStartX) {
      const rXZ = Math.hypot(b.pos.x, b.pos.z);
      const pen = rXZ - (C.hopperTopR - b.radius);
      if (pen > maxPen) maxPen = pen;
    }
    if (b.pos.x > -3.6 && Math.hypot(b.pos.x, b.pos.z) < 3.8 && b.pos.y < C.gateY + b.radius * 0.94) {
      const pen = C.gateY + b.radius * 0.94 - b.pos.y;
      if (pen > maxPen) maxPen = pen;
    }
  }
  return maxPen;
}

export function isHopperFullAndDelivered(bodies: PhysicsBody[]): boolean {
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    if (!b.spawned) return false;
    if (b.pos.x <= -1.35 && b.pos.y >= 31.3) return false;
  }
  return true;
}

export function areAllBodiesResting(bodies: PhysicsBody[]): boolean {
  for (let i = 0; i < bodies.length; i++) {
    if (!bodies[i].spawned || !bodies[i].resting) return false;
  }
  return true;
}
