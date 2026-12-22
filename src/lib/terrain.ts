/**
 * Pure deterministic terrain heightfield & orchard layout helpers.
 * Shared by terrain mesh generation and every grounded prop (barn, silo,
 * windmill, trees, fences, hay bales, grass tufts) so nothing ever floats.
 */

export const FARM_GROUND_Y = 26.8;
export const PIT_HOLE_RADIUS = 3.56;

export interface TreePlacement {
  x: number;
  z: number;
  y: number;
  scale: number;
  rotY: number;
  hueShift: number;
  hasApples: boolean;
  appleVariant: number;
}

export interface BarnLayout {
  barnPos: { x: number; z: number; rotY: number };
  siloPos: { x: number; z: number };
  windmillPos: { x: number; z: number };
  shedPos: { x: number; z: number; rotY: number };
}

export const FARMSTEAD_LAYOUT: BarnLayout = {
  barnPos: { x: -19.2, z: -26.8, rotY: 0.44 },
  siloPos: { x: -11.8, z: -29.4 },
  windmillPos: { x: -5.8, z: -25.6 },
  shedPos: { x: 14.5, z: -23.0, rotY: -0.46 },
};

function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v));
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Signed distance to the curved dirt access road linking the barn courtyard
 * to the sorting yard near the conveyor belt.
 */
export function roadCenterX(z: number): number {
  return -10.5 + Math.sin((z + 6) * 0.085) * 4.2 + (z + 6) * 0.24;
}

export function roadBlend(x: number, z: number): number {
  if (z > -2.5 || z < -31.5) return 0;
  const cx = roadCenterX(z);
  const d = Math.abs(x - cx);
  const width = z < -18 ? 2.4 : 2.0;
  const mask = 1 - smoothstep(width * 0.55, width * 1.45, d);
  const endFade = smoothstep(-31.5, -26.5, z) * (1 - smoothstep(-6.0, -2.5, z));
  return mask * endFade;
}

/**
 * Returns 1 inside the flattened harvest yard around the conveyor, funnel,
 * and kiosk, fading smoothly to 0 in the rolling hills.
 */
export function yardFlatness(x: number, z: number): number {
  // Elliptical pad centered near the conveyor + funnel
  const dx = (x + 2.6) / 14.2;
  const dz = (z + 0.5) / 8.8;
  const dPad = Math.hypot(dx, dz);
  const padMask = 1 - smoothstep(0.68, 1.32, dPad);

  // Secondary flattened terrace for the barn & silo farmstead
  const bd = Math.hypot((x + 14.0) / 11.5, (z + 27.5) / 8.5);
  const barnMask = 1 - smoothstep(0.62, 1.25, bd);

  // Slight flatten around windmill base
  const wd = Math.hypot((x - FARMSTEAD_LAYOUT.windmillPos.x) / 4.2, (z - FARMSTEAD_LAYOUT.windmillPos.z) / 4.2);
  const windMask = 1 - smoothstep(0.55, 1.25, wd);

  // Small pad for east packing shed
  const sd = Math.hypot((x - FARMSTEAD_LAYOUT.shedPos.x) / 6.2, (z - FARMSTEAD_LAYOUT.shedPos.z) / 5.5);
  const shedMask = 1 - smoothstep(0.55, 1.2, sd);

  return Math.max(padMask, barnMask, windMask, shedMask, roadBlend(x, z) * 0.8);
}

/**
 * Deterministic multi-octave rolling countryside heightfield relative to FARM_GROUND_Y.
 * Guaranteed completely flat on the conveyor/funnel yard and gentle hills behind it.
 */
export function groundHeightAt(x: number, z: number): number {
  const flat = yardFlatness(x, z);
  const r = Math.hypot(x, z);

  // Multi-wave rolling orchard hills
  const n1 = Math.sin(x * 0.048 + 0.6) * Math.cos(z * 0.044 - 0.3) * 3.2;
  const n2 = Math.sin(x * 0.092 - z * 0.068 + 1.2) * 1.25;
  const n3 = Math.cos((x * 0.025 + z * 0.032) * 1.4) * 1.85;
  const ridge = Math.pow(smoothstep(24, 92, r), 1.4) * 9.2;

  // Lift the rear valley gently so the barn and orchard rows read clearly without hiding the sky
  const backLift = smoothstep(-8, -58, z) * 5.2;

  // Subtle depression right in front of the camera so the near foreground never blocks the view
  const frontSlope = smoothstep(8, 36, z) * 1.25;

  const raw = n1 * 0.6 + n2 * 0.36 + n3 * 0.42 + backLift + ridge - frontSlope;
  return FARM_GROUND_Y + raw * (1 - flat) + (backLift * 0.24) * flat * smoothstep(-10, -24, z);
}

/**
 * Creates a deterministic seeded pseudo-random generator.
 */
export function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Returns true if (x, z) is clear of the sorting yard, pit, road, farmstead
 * buildings, and primary hero camera corridor.
 */
export function isClearForTree(x: number, z: number): boolean {
  const rOrigin = Math.hypot(x, z);
  if (rOrigin < 9.5) return false;

  // Keep sorting yard, conveyor, kiosk, crates clear
  if (x > -17.5 && x < 11.5 && z > -8.6 && z < 8.5) return false;

  // Keep primary hero camera sightline corridor open (front-left toward conveyor & barn)
  if (x > -12.0 && x < 7.0 && z > 2.0 && z < 24.0) return false;

  // Keep open vista right in front of the red barn & silo so they shine!
  if (Math.hypot(x - FARMSTEAD_LAYOUT.barnPos.x, z - FARMSTEAD_LAYOUT.barnPos.z) < 9.4) return false;
  if (Math.hypot(x - FARMSTEAD_LAYOUT.siloPos.x, z - FARMSTEAD_LAYOUT.siloPos.z) < 5.6) return false;
  if (Math.hypot(x - FARMSTEAD_LAYOUT.windmillPos.x, z - FARMSTEAD_LAYOUT.windmillPos.z) < 5.2) return false;
  if (Math.hypot(x - FARMSTEAD_LAYOUT.shedPos.x, z - FARMSTEAD_LAYOUT.shedPos.z) < 6.4) return false;

  // Keep dirt road lane open
  if (roadBlend(x, z) > 0.16) return false;

  // Keep a narrow clear sightline from default camera (-4.5, 13.8) to the barn (-19.5, -27.5)
  if (z < 8 && z > -24) {
    const t = (z - 13.8) / (-27.5 - 13.8);
    const sightX = -4.5 + (-19.5 + 4.5) * t;
    if (Math.abs(x - sightX) < 4.2) return false;
    const sightWindX = -4.5 + (-1.8 + 4.5) * t;
    if (Math.abs(x - sightWindX) < 3.4) return false;
  }

  return true;
}

/**
 * Generates curved orchard rows and hillside woodland trees with natural jitter.
 */
export function generateOrchardPlacements(): TreePlacement[] {
  const rng = createSeededRng(202604);
  const trees: TreePlacement[] = [];

  // 1. Structured Apple Orchard Rows flanking left, rear-center-right, and east valley slopes
  const rowDefs = [
    // Left foreground & midground orchard rows
    { x0: -38, x1: -16, zBase: -8, count: 6, curve: 1.8 },
    { x0: -44, x1: -18, zBase: -15, count: 7, curve: 2.2 },
    { x0: -52, x1: -28, zBase: -23, count: 6, curve: 2.4 },
    { x0: -56, x1: -28, zBase: -31, count: 7, curve: 2.2 },
    // Back hillside apple orchard rows above the farmstead
    { x0: -42, x1: 38, zBase: -40, count: 16, curve: 3.4 },
    { x0: -50, x1: 48, zBase: -49, count: 18, curve: 4.0 },
    { x0: -56, x1: 56, zBase: -59, count: 19, curve: 4.5 },
    // Right orchard rows (visible when orbiting or looking past the kiosk)
    { x0: 14, x1: 42, zBase: -10, count: 7, curve: -1.8 },
    { x0: 18, x1: 48, zBase: -17, count: 7, curve: -2.0 },
    { x0: 22, x1: 52, zBase: -26, count: 7, curve: -2.2 },
    // Gentle outer ring framing rear/side/front orbit angles
    { x0: -34, x1: 34, zBase: 16, count: 12, curve: -3.2 },
  ];

  for (const row of rowDefs) {
    for (let i = 0; i < row.count; i++) {
      const u = row.count > 1 ? i / (row.count - 1) : 0.5;
      const x = row.x0 + (row.x1 - row.x0) * u + (rng() - 0.5) * 1.35;
      const z = row.zBase + Math.sin(u * Math.PI) * row.curve + (rng() - 0.5) * 1.25;
      if (!isClearForTree(x, z)) continue;

      const y = groundHeightAt(x, z);
      const dist = Math.hypot(x, z);
      trees.push({
        x,
        z,
        y,
        scale: 0.84 + rng() * 0.42,
        rotY: rng() * Math.PI * 2,
        hueShift: (rng() - 0.5) * 0.08,
        hasApples: dist < 44 && rng() > 0.25,
        appleVariant: Math.floor(rng() * 3),
      });
    }
  }

  // 2. Scattered outer hillside grove trees for lush panoramic horizon fill
  for (let i = 0; i < 64; i++) {
    const angle = rng() * Math.PI * 2;
    const radius = 38 + rng() * 36;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    if (!isClearForTree(x, z)) continue;
    // Avoid overlapping existing trees too closely
    if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < 3.6)) continue;

    trees.push({
      x,
      z,
      y: groundHeightAt(x, z),
      scale: 0.92 + rng() * 0.65,
      rotY: rng() * Math.PI * 2,
      hueShift: (rng() - 0.5) * 0.11,
      hasApples: false,
      appleVariant: 0,
    });
  }

  return trees;
}
