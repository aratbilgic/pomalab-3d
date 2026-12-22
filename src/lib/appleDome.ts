import { APPLE_PHYS_CONST } from './applePhysics.ts';

export interface DomeSlot {
  id: number;
  x: number;
  y: number;
  z: number;
  scale: number;
  radius: number;
  beltHalfHeight: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  isHero: boolean;
  isBase: boolean;
}

export const HOPPER_RIM_Y = 31.32;
export const HOPPER_DOME_HEIGHT = 1.05;
export const BASE_FILL_CUTOFF_Y = 0;
export const DOME_MAX_CENTER_Y = 32.3;

/**
 * Generates a tightly nested, zero-overlap 3D apple pile filling the entire
 * conical hopper and glass cylinder right up to the black rim (y = 31.32),
 * rising cleanly into a rounded dome above the rim without spilling over.
 */
export function generateHopperDomeSlots(): DomeSlot[] {
  const topR = APPLE_PHYS_CONST.hopperTopR;
  const botY = APPLE_PHYS_CONST.hopperCylBottomY;
  const coneBotY = APPLE_PHYS_CONST.coneBottomY;
  const coneBotR = APPLE_PHYS_CONST.coneBottomR;
  const coneDr = topR - coneBotR;

  interface RawSlot {
    x: number;
    y: number;
    z: number;
    scale: number;
    radius: number;
  }

  const raw: RawSlot[] = [];
  const layerDefs: Array<{ y: number; maxR: number }> = [
    { y: 25.64, maxR: 1.02 },
    { y: 26.44, maxR: 1.62 },
    { y: 27.24, maxR: 2.18 },
    { y: 28.04, maxR: 2.8 },
    { y: 28.84, maxR: 2.8 },
    { y: 29.64, maxR: 2.8 },
    { y: 30.38, maxR: 2.8 },
    { y: 31.1, maxR: 2.72 },
    { y: 31.78, maxR: 1.88 },
    { y: 32.18, maxR: 0.96 },
  ];

  const spacing = 1.13;
  const dyRow = (spacing * Math.sqrt(3)) / 2;

  for (let li = 0; li < layerDefs.length; li++) {
    const { y, maxR } = layerDefs[li];
    if (li === layerDefs.length - 1) {
      // Keep dome crown strictly below belt apple launch height (~32.47m) so apples only fall downward
      const cap: Array<[number, number, number]> = [
        [0, 32.26, 0],
        [1.08, 31.94, 0],
        [-1.08, 31.94, 0],
        [0.34, 31.94, 1.02],
        [-0.87, 31.94, 0.64],
        [-0.87, 31.94, -0.64],
        [0.34, 31.94, -1.02],
      ];
      for (const [x, py, z] of cap) {
        const idx = raw.length;
        const scale = 0.55 + (((idx * 37) % 100) / 100) * 0.07;
        raw.push({ x, y: py, z, scale, radius: APPLE_PHYS_CONST.meshEquatorR * scale });
      }
      continue;
    }

    const offX = (li % 2) * (spacing * 0.5);
    const offZ = (li % 2) * (dyRow * 0.33);
    for (let row = -4; row <= 4; row++) {
      const z = row * dyRow + offZ;
      const xShift = (row % 2 === 0 ? 0 : spacing * 0.5) + offX;
      for (let col = -4; col <= 4; col++) {
        const x = col * spacing + xShift;
        if (Math.hypot(x, z) <= maxR) {
          const idx = raw.length;
          const scale = 0.55 + (((idx * 37) % 100) / 100) * 0.07;
          raw.push({ x, y, z, scale, radius: APPLE_PHYS_CONST.meshEquatorR * scale });
        }
      }
    }
  }

  // Designate and pin the single crown hero apple BEFORE relaxing so zero overlap remains around it
  let heroIdx = raw.length - 1;
  let bestScore = -Infinity;
  for (let i = Math.max(0, raw.length - 12); i < raw.length; i++) {
    const s = raw[i].y - Math.hypot(raw[i].x, raw[i].z) * 0.65;
    if (s > bestScore) {
      bestScore = s;
      heroIdx = i;
    }
  }
  const heroSlot = raw.splice(heroIdx, 1)[0];
  heroSlot.scale = 0.64;
  heroSlot.radius = APPLE_PHYS_CONST.meshEquatorR * heroSlot.scale;
  heroSlot.x = 0;
  heroSlot.z = 0;
  heroSlot.y = DOME_MAX_CENTER_Y;
  raw.push(heroSlot);
  const pinnedIdx = raw.length - 1;

  // Relax pairs & project strictly inside cone / cylinder / dome ellipsoid around the pinned hero crown
  for (let it = 0; it < 42; it++) {
    for (let i = 0; i < raw.length; i++) {
      const a = raw[i];
      for (let j = i + 1; j < raw.length; j++) {
        const b = raw[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dz = b.z - a.z;
        const minD = a.radius + b.radius + 0.012;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < minD * minD && d2 > 1e-8) {
          const d = Math.sqrt(d2);
          const overlap = minD - d;
          const aPinned = i === pinnedIdx;
          const bPinned = j === pinnedIdx;
          const wa = aPinned ? 0 : bPinned ? 1 : 0.5;
          const wb = bPinned ? 0 : aPinned ? 1 : 0.5;
          const nx = dx / d;
          const ny = dy / d;
          const nz = dz / d;
          a.x -= nx * overlap * wa;
          a.y -= ny * overlap * wa;
          a.z -= nz * overlap * wa;
          b.x += nx * overlap * wb;
          b.y += ny * overlap * wb;
          b.z += nz * overlap * wb;
        }
      }
    }

    for (let i = 0; i < raw.length; i++) {
      if (i === pinnedIdx) continue;
      const b = raw[i];
      const rxz = Math.hypot(b.x, b.z);
      const minY = APPLE_PHYS_CONST.gateY + b.radius * 0.94;
      if (b.y < minY) b.y = minY;
      if (b.y > DOME_MAX_CENTER_Y - 0.14) b.y = DOME_MAX_CENTER_Y - 0.14;

      if (b.y >= botY && b.y <= HOPPER_RIM_Y) {
        const maxR = topR - b.radius - 0.03;
        if (rxz > maxR) {
          b.x *= maxR / rxz;
          b.z *= maxR / rxz;
        }
      } else if (b.y > HOPPER_RIM_Y) {
        const maxR = topR - b.radius - 0.03;
        const nr = rxz / maxR;
        const ny = (b.y - HOPPER_RIM_Y) / HOPPER_DOME_HEIGHT;
        const d2 = nr * nr + ny * ny;
        if (d2 > 1) {
          const inv = 1 / Math.sqrt(d2);
          b.x *= inv;
          b.z *= inv;
          b.y = HOPPER_RIM_Y + (b.y - HOPPER_RIM_Y) * inv;
        }
      } else {
        const fT = Math.max(0, Math.min(1, (b.y - coneBotY) / 3.5));
        const maxR = Math.max(0.25, coneBotR + coneDr * fT - b.radius - 0.05);
        if (rxz > maxR) {
          b.x *= maxR / rxz;
          b.z *= maxR / rxz;
        }
      }
    }
  }

  // Sort non-hero apples bottom-to-top (and outer-to-inner within upper layers), keeping hero last at crown
  const nonHero = raw.slice(0, raw.length - 1);
  nonHero.sort((a, b) => {
    const dy = a.y - b.y;
    if (Math.abs(dy) > 0.35) return dy;
    return Math.hypot(b.x, b.z) - Math.hypot(a.x, a.z);
  });
  const ordered = [...nonHero, heroSlot];

  return ordered.map((s, id) => {
    const isHero = id === ordered.length - 1;
    const h1 = ((id * 73 + 19) % 100) / 100;
    const h2 = ((id * 41 + 7) % 100) / 100;
    const h3 = ((id * 97 + 13) % 100) / 100;
    return {
      id,
      x: s.x,
      y: s.y,
      z: s.z,
      scale: s.scale,
      radius: s.radius,
      beltHalfHeight: APPLE_PHYS_CONST.meshBottomH * s.scale,
      rotX: isHero ? 0 : (h1 - 0.5) * 0.55,
      rotY: h2 * Math.PI * 2,
      rotZ: isHero ? 0 : (h3 - 0.5) * 0.55,
      isHero,
      isBase: !isHero && s.y < BASE_FILL_CUTOFF_Y,
    };
  });
}

export function measureDomeOverlap(slots: DomeSlot[]): number {
  let maxOv = 0;
  for (let i = 0; i < slots.length; i++) {
    const a = slots[i];
    for (let j = i + 1; j < slots.length; j++) {
      const b = slots[j];
      const ov = a.radius + b.radius - Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      if (ov > maxOv) maxOv = ov;
    }
  }
  return maxOv;
}
