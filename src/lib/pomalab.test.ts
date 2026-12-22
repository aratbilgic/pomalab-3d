import assert from 'node:assert/strict';
import test from 'node:test';
import { TRAINED_MODEL, REFERENCE_CHECKS } from '../data/pomalabModel.ts';
import { predict, predictDetailed, validate } from './inference.ts';
import {
  APPLE_PHYS_CONST,
  areAllBodiesResting,
  isHopperFullAndDelivered,
  measureMaxOverlap,
  measureMaxWallPenetration,
  stepAppleBodies,
  type PhysicsBody,
} from './applePhysics.ts';
import {
  HOPPER_RIM_Y,
  generateHopperDomeSlots,
  measureDomeOverlap,
} from './appleDome.ts';
import {
  FARM_GROUND_Y,
  FARMSTEAD_LAYOUT,
  generateOrchardPlacements,
  groundHeightAt,
  isClearForTree,
} from './terrain.ts';

test('all Python reference checks match JS RBF SVC inference within 1e-9', () => {
  assert.ok(REFERENCE_CHECKS.length >= 10, 'Expected at least 10 reference checks');
  for (const check of REFERENCE_CHECKS) {
    const res = predict(TRAINED_MODEL, check.inputs);
    const diff = Math.abs(res.probabilities.bad - check.p_bad);
    assert.equal(res.quality, check.quality, `Quality mismatch for check ${JSON.stringify(check.inputs)}`);
    assert.ok(diff < 1e-9, `Probability diff too high: ${diff}`);
    assert.ok(Math.abs(res.probabilities.good + res.probabilities.bad - 1) < 1e-12);
  }
});

test('predictDetailed exposes finite score, logit, and scaled vector matching predict', () => {
  const sample = TRAINED_MODEL.examples.good;
  const p = predict(TRAINED_MODEL, sample);
  const d = predictDetailed(TRAINED_MODEL, sample);
  assert.equal(d.quality, p.quality);
  assert.ok(Math.abs(d.probabilities.bad - p.probabilities.bad) < 1e-12);
  assert.ok(Number.isFinite(d.decisionScore));
  assert.ok(Number.isFinite(d.calibratedLogit));
  assert.equal(d.scaled.length, TRAINED_MODEL.features.length);
});

test('validate rejects non-objects, NaN, and out-of-range values', () => {
  assert.ok(validate(TRAINED_MODEL, null));
  assert.ok(validate(TRAINED_MODEL, []));
  assert.equal(validate(TRAINED_MODEL, TRAINED_MODEL.examples.good), null);

  const badNaN = { ...TRAINED_MODEL.examples.good, Size: Number.NaN };
  assert.ok(validate(TRAINED_MODEL, badNaN)?.fields?.Size);

  const outOfRange = { ...TRAINED_MODEL.examples.good, Sweetness: 999 };
  assert.ok(validate(TRAINED_MODEL, outOfRange)?.fields?.Sweetness);
});

test('terrain heightfield is finite, flat on conveyor pad, and rises into surrounding hills', () => {
  for (const [x, z] of [
    [-12, 0],
    [-7, 0],
    [0, 0],
    [4.9, -3.9],
  ]) {
    const h = groundHeightAt(x, z);
    assert.ok(Number.isFinite(h));
    assert.ok(Math.abs(h - FARM_GROUND_Y) < 0.05, `Expected flat yard at (${x},${z}), got ${h}`);
  }

  const backHill = groundHeightAt(0, -48);
  assert.ok(backHill > FARM_GROUND_Y + 4.0, `Expected rising hill behind yard, got ${backHill}`);
  assert.ok(Number.isFinite(groundHeightAt(FARMSTEAD_LAYOUT.barnPos.x, FARMSTEAD_LAYOUT.barnPos.z)));
});

test('orchard tree placements stay clear of sorting yard, camera corridor, and farmstead', () => {
  const trees = generateOrchardPlacements();
  assert.ok(trees.length >= 60, `Expected lush orchard (>=60 trees), got ${trees.length}`);
  for (const t of trees) {
    assert.ok(Number.isFinite(t.x) && Number.isFinite(t.y) && Number.isFinite(t.z));
    assert.ok(isClearForTree(t.x, t.z), `Tree at (${t.x}, ${t.z}) violates clear zone`);
    assert.ok(Math.hypot(t.x, t.z) >= 9.5, `Tree too close to funnel pit: (${t.x}, ${t.z})`);
  }
});

test('72 apples fill the glass hopper past the mid-collar and stop cleanly with zero overlap or clipping', () => {
  const prewarmSpots: Array<[number, number]> = [
    [-3.8, 0.0],
    [-5.5, 0.42],
    [-7.1, -0.38],
    [-8.7, 0.40],
    [-10.4, -0.35],
  ];
  const spawnInterval = 0.29;
  const bodies: PhysicsBody[] = [];
  for (let i = 0; i < 72; i++) {
    const isHero = i === 0;
    const scale = isHero ? 0.66 : 0.52 + (((i * 37) % 100) / 100) * 0.14;
    const radius = APPLE_PHYS_CONST.meshEquatorR * scale;
    const beltHalfHeight = APPLE_PHYS_CONST.meshBottomH * scale;
    const beltRestY = APPLE_PHYS_CONST.beltTopY + beltHalfHeight;
    const isPrewarm = i < prewarmSpots.length;
    const x = isPrewarm ? prewarmSpots[i][0] : -11.35;
    const y = isPrewarm ? beltRestY : beltRestY + 0.04;
    const z = isPrewarm ? prewarmSpots[i][1] : i % 2 === 0 ? -0.36 : 0.36;
    const vx = isPrewarm ? APPLE_PHYS_CONST.beltSpeed : 4.8;
    bodies.push({
      id: i,
      isHero,
      scale,
      radius,
      beltHalfHeight,
      pos: { x, y, z },
      prevPos: { x, y, z },
      vel: { x: vx, y: 0, z: 0 },
      angVel: { x: 0, y: 0, z: 0 },
      spawnTime: isHero || isPrewarm ? 0 : spawnInterval + (i - 5) * spawnInterval,
      spawned: isPrewarm,
      resting: false,
      inContact: false,
    });
  }

  const dt = 1 / 60;
  let simTime = 0;
  let maxOverlapEver = 0;
  let maxWallPenEver = 0;
  let deliveredAt = -1;
  let settledAt = -1;
  for (let frame = 0; frame < 1800; frame++) {
    simTime += dt;
    stepAppleBodies(bodies, dt, simTime, false);
    const ov = measureMaxOverlap(bodies);
    const wp = measureMaxWallPenetration(bodies);
    if (ov > maxOverlapEver) maxOverlapEver = ov;
    if (wp > maxWallPenEver) maxWallPenEver = wp;
    if (deliveredAt < 0 && isHopperFullAndDelivered(bodies)) {
      deliveredAt = simTime;
    }
    if (deliveredAt >= 0 && settledAt < 0 && areAllBodiesResting(bodies)) {
      settledAt = simTime;
    }
  }

  assert.ok(deliveredAt > 0 && deliveredAt < 25, `Expected hopper delivery before 25s, got ${deliveredAt.toFixed(2)}s`);
  assert.ok(settledAt > 0, 'Expected all 72 apples to come completely to rest within 30s');
  const maxY = Math.max(...bodies.map((b) => b.pos.y));
  assert.ok(maxY > 28.5, `Expected hopper to fill above mid-collar (27.9m), got maxY=${maxY.toFixed(2)}m`);
  assert.ok(maxY < 30.8, `Expected pile below discharge chute lip, got maxY=${maxY.toFixed(2)}m`);
  assert.ok(
    maxOverlapEver < 0.03,
    `Expected peak apple-apple overlap < 0.03m during fill, got ${maxOverlapEver.toFixed(4)}m`,
  );
  assert.ok(
    maxWallPenEver < 0.03,
    `Expected peak wall penetration < 0.03m during fill, got ${maxWallPenEver.toFixed(4)}m`,
  );
  for (const b of bodies) {
    assert.ok(b.spawned, `Apple ${b.id} failed to spawn`);
    assert.ok(
      Number.isFinite(b.pos.x) && Number.isFinite(b.pos.y) && Number.isFinite(b.pos.z),
      `Apple ${b.id} position became non-finite`,
    );
    assert.ok(b.pos.y >= 25.0, `Apple ${b.id} sunk below iris gate: y=${b.pos.y.toFixed(3)}`);
  }
});

test('hopper dome fills past the black rim into a rounded non-overflowing crown strictly below belt launch height', () => {
  const slots = generateHopperDomeSlots();
  assert.ok(slots.length >= 130, `Expected >=130 dome apples, got ${slots.length}`);
  assert.equal(slots.filter((s) => s.isBase).length, 0, 'Expected hopper to start completely empty');
  const aboveRim = slots.filter((s) => s.y > HOPPER_RIM_Y);
  assert.ok(aboveRim.length >= 12, `Expected >=12 apples above rim (${HOPPER_RIM_Y}), got ${aboveRim.length}`);

  const centerMaxY = Math.max(...slots.filter((s) => Math.hypot(s.x, s.z) < 1.1).map((s) => s.y));
  const edgeMaxY = Math.max(...slots.filter((s) => Math.hypot(s.x, s.z) > 2.2).map((s) => s.y));
  assert.ok(
    centerMaxY > HOPPER_RIM_Y + 0.9,
    `Expected dome peak at least 0.9m above rim, got ${centerMaxY.toFixed(2)}`,
  );
  assert.ok(
    centerMaxY > edgeMaxY + 0.75,
    `Expected rounded dome taller at center (${centerMaxY.toFixed(2)}) than rim edge (${edgeMaxY.toFixed(2)})`,
  );
  for (const s of slots) {
    const beltLaunchY = APPLE_PHYS_CONST.beltTopY + s.beltHalfHeight;
    assert.ok(
      s.y < beltLaunchY,
      `Apple ${s.id} dome target (${s.y.toFixed(2)}) is above its belt launch height (${beltLaunchY.toFixed(2)})`,
    );
  }

  const maxOuterR = Math.max(...slots.map((s) => Math.hypot(s.x, s.z) + s.radius));
  assert.ok(
    maxOuterR <= APPLE_PHYS_CONST.hopperTopR,
    `Expected no apples spilling outside glass wall (${APPLE_PHYS_CONST.hopperTopR}), got ${maxOuterR.toFixed(3)}`,
  );

  const maxOv = measureDomeOverlap(slots);
  assert.ok(maxOv < 0.025, `Expected near-zero overlap in dome slots (<0.025m), got ${maxOv.toFixed(5)}m`);
  assert.ok(slots[slots.length - 1].isHero, 'Expected final crown apple to be the hero sample');
});
