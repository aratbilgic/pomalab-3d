import * as THREE from 'three';
import type { ModelData } from '../data/pomalabModel.ts';
import type { SharedMaterials } from './pomalabAssets.ts';

interface RigFeedback {
  appleYOffset: number;
  appleSquash: number;
  appleSqueeze: number;
  uvShimmer: number;
}

interface InstrumentRig {
  group: THREE.Group;
  restOffset: THREE.Vector3;
  appleYOffset?: number;
  appleSquash?: number;
  appleSqueeze?: number;
  uvShimmer?: number;
  update: (t: number, dt: number, progress: number, paramNorm?: number) => void;
}

export interface InstrumentManager {
  root: THREE.Group;
  updateAll: (
    activeKey: string | null | undefined,
    t: number,
    dt: number,
    featureNorms?: Record<string, number>,
  ) => RigFeedback;
}

export function createInstrumentManager(
  materials: SharedMaterials,
  model: ModelData,
): InstrumentManager {
  const root = new THREE.Group();
  const rigs: Record<string, InstrumentRig> = {};

  function glowMat(hex: number, intensity = 1.45, opacity = 1.0) {
    return new THREE.MeshStandardMaterial({
      color: hex,
      emissive: hex,
      emissiveIntensity: intensity,
      roughness: 0.22,
      metalness: 0.12,
      transparent: opacity < 1.0,
      opacity,
    });
  }

  function addUmbilicalCable(parent: THREE.Group, pts: number[][], accentHex: number) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
    const cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.036, 8, false), materials.darkSteel);
    parent.add(cable);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.018, 8, 16), glowMat(accentHex, 1.5));
    collar.rotation.x = Math.PI / 2;
    collar.position.copy(curve.getPoint(1)).add(new THREE.Vector3(0, 0.03, 0));
    parent.add(collar);
  }

  function addBoltedFlange(parent: THREE.Group, y: number, radius: number, count = 8) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.06, 6), materials.brass);
      bolt.position.set(Math.cos(a) * radius, y, Math.sin(a) * radius);
      parent.add(bolt);
    }
  }

  // 0. OVERVIEW
  {
    const g = new THREE.Group();
    const count = 160;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const goodC = new THREE.Color(0xc9f480);
    const badC = new THREE.Color(0xff8080);

    for (let i = 0; i < count; i++) {
      const isTrain = i < Math.floor(count * 0.8);
      const isGood = i % 2 === 0;
      const angle = (i * 2.39996) % (Math.PI * 2);
      const rad = isTrain ? 2.55 + (i % 9) * 0.08 : 1.95 + (i % 5) * 0.05;
      const y = 1.65 + Math.sin(angle * 3 + i * 0.2) * (isTrain ? 0.45 : 0.18);
      pos[i * 3] = Math.cos(angle) * rad;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = Math.sin(angle) * rad;
      const c = isGood ? goodC : badC;
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const trainOrbit = new THREE.Mesh(new THREE.TorusGeometry(2.88, 0.018, 8, 64), glowMat(0xc9f480, 1.0, 0.55));
    trainOrbit.rotation.x = Math.PI / 2;
    trainOrbit.position.y = 1.65;
    g.add(trainOrbit);

    const testOrbit = new THREE.Mesh(new THREE.TorusGeometry(1.94, 0.016, 8, 56), glowMat(0x7ef9d6, 1.15, 0.65));
    testOrbit.rotation.x = Math.PI / 2 + 0.14;
    testOrbit.position.y = 1.65;
    g.add(testOrbit);

    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const pod = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), glowMat(0xc9f480, 1.4));
      pod.position.set(Math.cos(a) * 2.88, 1.65, Math.sin(a) * 2.88);
      g.add(pod);
    }

    rigs.overview = {
      group: g,
      restOffset: new THREE.Vector3(0, -2.5, 0),
      update(t, _dt, progress) {
        trainOrbit.rotation.z = t * 0.18;
        testOrbit.rotation.z = -t * 0.35;
        g.scale.setScalar(0.55 + 0.45 * progress);
      },
    };
    root.add(g);
  }

  // 1. SIZE
  {
    const g = new THREE.Group();
    const cyanGlow = glowMat(0x7ef9d6, 1.85);
    for (const rz of [-1.22, 1.22]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.14, 0.16), materials.steel);
      rail.position.set(0, 0.88, rz);
      g.add(rail);
      for (const rx of [-2.56, 2.56]) {
        const block = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.32), materials.darkSteel);
        block.position.set(rx, 0.9, rz);
        g.add(block);
      }
    }
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 5.1, 10), materials.brass);
    screw.rotation.z = Math.PI / 2;
    screw.position.set(0, 0.86, 1.02);
    g.add(screw);

    const vernierDrum = new THREE.Group();
    vernierDrum.position.set(2.88, 0.86, 1.02);
    const drumBody = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.44, 18), materials.brass);
    drumBody.rotation.z = Math.PI / 2;
    vernierDrum.add(drumBody);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.02, 0.02), materials.darkSteel);
      rib.position.set(0, Math.cos(a) * 0.16, Math.sin(a) * 0.16);
      vernierDrum.add(rib);
    }
    g.add(vernierDrum);

    for (let i = -11; i <= 11; i++) {
      const tick = new THREE.Mesh(
        new THREE.BoxGeometry(0.022, 0.032, i % 4 === 0 ? 0.14 : 0.07),
        cyanGlow,
      );
      tick.position.set(i * 0.2, 0.96, 1.22);
      g.add(tick);
    }

    const makeJaw = (dir: number) => {
      const jaw = new THREE.Group();
      const carriage = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 2.75), materials.darkSteel);
      carriage.position.set(0, 0.93, 0);
      jaw.add(carriage);
      const servo = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.34, 14), materials.labBody);
      servo.rotation.z = Math.PI / 2;
      servo.position.set(dir * 0.32, 1.04, 0.72);
      jaw.add(servo);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.15, 0.26), materials.steel);
      arm.position.set(0, 2.02, 0);
      jaw.add(arm);
      const gusset = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 0.2), materials.darkSteel);
      gusset.position.set(dir * 0.12, 1.24, 0);
      jaw.add(gusset);
      const tipMid = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.11, 0.18), materials.brass);
      tipMid.position.set(-dir * 0.26, 1.68, 0);
      jaw.add(tipMid);
      const tipTop = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.1, 0.14), materials.steel);
      tipTop.position.set(-dir * 0.22, 2.52, 0);
      jaw.add(tipTop);
      const diode = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.16, 14), cyanGlow);
      diode.rotation.z = Math.PI / 2;
      diode.position.set(-dir * 0.14, 2.16, 0);
      jaw.add(diode);
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.014, 0.62, 8),
        new THREE.MeshBasicMaterial({ color: 0x7ef9d6, transparent: true, opacity: 0.85 }),
      );
      beam.rotation.z = Math.PI / 2;
      beam.position.set(-dir * 0.45, 2.16, 0);
      jaw.add(beam);
      return jaw;
    };

    const leftJaw = makeJaw(-1);
    const rightJaw = makeJaw(1);
    g.add(leftJaw, rightJaw);

    const scanRingA = new THREE.Mesh(
      new THREE.TorusGeometry(1.06, 0.025, 10, 48),
      new THREE.MeshBasicMaterial({ color: 0x7ef9d6, transparent: true, opacity: 0.92 }),
    );
    scanRingA.rotation.x = Math.PI / 2;
    g.add(scanRingA);

    const scanRingB = new THREE.Mesh(
      new THREE.TorusGeometry(1.02, 0.016, 8, 48),
      new THREE.MeshBasicMaterial({ color: 0xc9f480, transparent: true, opacity: 0.7 }),
    );
    scanRingB.rotation.x = Math.PI / 2;
    g.add(scanRingB);

    const meridian = new THREE.Mesh(
      new THREE.SphereGeometry(1.08, 18, 14),
      new THREE.MeshBasicMaterial({ color: 0x7ef9d6, wireframe: true, transparent: true, opacity: 0.16 }),
    );
    meridian.position.y = 1.68;
    g.add(meridian);

    const topBar = new THREE.Group();
    topBar.add(new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.07, 0.1), materials.steel));
    const barLaser = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.02, 0.02), cyanGlow);
    barLaser.position.y = -0.06;
    topBar.add(barLaser);
    g.add(topBar);

    addUmbilicalCable(g, [[-2.5, 0.85, 1.2], [-2.9, 0.42, 1.7], [-3.2, 0.02, 2.1]], 0x7ef9d6);
    addUmbilicalCable(g, [[2.5, 0.85, -1.2], [2.9, 0.42, -1.7], [3.2, 0.02, -2.1]], 0x7ef9d6);

    rigs.Size = {
      group: g,
      restOffset: new THREE.Vector3(0, -3.5, 0),
      update(t, _dt, progress, paramNorm = 0.55) {
        const targetRadius = 0.72 + paramNorm * 0.34;
        const breathe = Math.sin(t * 2.2) * 0.075;
        const openAmt = (1 - progress) * 1.4;
        const jawX = targetRadius + 0.48 + breathe + openAmt;
        leftJaw.position.x = -jawX;
        rightJaw.position.x = jawX;
        vernierDrum.rotation.x = t * 2.8;
        screw.rotation.x = t * 2.8;
        const sweepA = 1.66 + Math.sin(t * 2.4) * 0.78;
        const sweepB = 1.66 - Math.sin(t * 2.4) * 0.78;
        scanRingA.position.y = sweepA;
        scanRingB.position.y = sweepB;
        const profileA = Math.sqrt(Math.max(0.15, 1 - Math.pow((sweepA - 1.66) / 0.92, 2)));
        const profileB = Math.sqrt(Math.max(0.15, 1 - Math.pow((sweepB - 1.66) / 0.92, 2)));
        scanRingA.scale.setScalar((targetRadius / 0.85) * (0.45 + 0.65 * profileA));
        scanRingB.scale.setScalar((targetRadius / 0.85) * (0.45 + 0.65 * profileB));
        meridian.rotation.y = t * 0.55;
        meridian.scale.setScalar(targetRadius / 0.86);
        topBar.position.y = 1.66 + targetRadius * 1.15 + 0.16 + breathe * 0.32;
      },
    };
    root.add(g);
  }

  // 2. WEIGHT
  {
    const g = new THREE.Group();
    const amberGlow = glowMat(0xf5c45e, 1.6);
    const scaleBase = new THREE.Mesh(new THREE.CylinderGeometry(1.98, 2.26, 0.3, 8), materials.darkSteel);
    scaleBase.position.y = 0.85;
    g.add(scaleBase);
    addBoltedFlange(g, 1.01, 1.85, 8);

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.45, 10), materials.steel);
      post.position.set(Math.cos(a) * 1.72, 2.15, Math.sin(a) * 1.72);
      g.add(post);
    }
    const shieldTop = new THREE.Mesh(new THREE.TorusGeometry(1.72, 0.055, 10, 32), materials.brass);
    shieldTop.rotation.x = Math.PI / 2;
    shieldTop.position.y = 3.38;
    g.add(shieldTop);

    const makeSpring = (rad: number, thick: number, mat: THREE.Material) => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 66; i++) {
        const u = i / 66;
        const a = u * Math.PI * 2 * 5.5;
        pts.push(new THREE.Vector3(Math.cos(a) * rad, u * 0.52, Math.sin(a) * rad));
      }
      return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 72, thick, 8, false), mat);
    };
    const outerSpring = makeSpring(0.64, 0.044, materials.brass);
    outerSpring.position.y = 0.94;
    g.add(outerSpring);
    const innerSpring = makeSpring(0.36, 0.032, materials.steel);
    innerSpring.position.y = 0.94;
    g.add(innerSpring);

    const loadCell = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.52, 16), amberGlow);
    loadCell.position.y = 1.15;
    g.add(loadCell);

    const panGroup = new THREE.Group();
    panGroup.add(new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.32, 0.13, 40), materials.steel));
    const panRim = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.045, 10, 40), materials.brass);
    panRim.rotation.x = Math.PI / 2;
    panRim.position.y = 0.05;
    panGroup.add(panRim);
    const loadGlow = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.026, 8, 40), amberGlow);
    loadGlow.rotation.x = Math.PI / 2;
    loadGlow.position.y = 0.07;
    panGroup.add(loadGlow);
    g.add(panGroup);

    const dialGroup = new THREE.Group();
    dialGroup.position.set(-1.55, 1.56, 1.28);
    dialGroup.rotation.y = 0.42;
    const dialStand = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.1, 0.78, 12), materials.darkSteel);
    dialStand.position.y = -0.38;
    dialGroup.add(dialStand);
    const dialBody = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.65, 0.18, 32), materials.brass);
    dialBody.rotation.x = Math.PI / 2;
    dialGroup.add(dialBody);
    const dialFace = new THREE.Mesh(
      new THREE.CircleGeometry(0.53, 32),
      new THREE.MeshStandardMaterial({ color: 0x0d1512, roughness: 0.35 }),
    );
    dialFace.position.z = 0.095;
    dialGroup.add(dialFace);
    const dialGlass = new THREE.Mesh(new THREE.CircleGeometry(0.54, 32), materials.clearGlass);
    dialGlass.position.z = 0.13;
    dialGroup.add(dialGlass);
    for (let i = 0; i <= 12; i++) {
      const a = Math.PI * 0.85 - (i / 12) * Math.PI * 1.4;
      const tick = new THREE.Mesh(
        new THREE.BoxGeometry(0.024, i % 4 === 0 ? 0.12 : 0.06, 0.01),
        amberGlow,
      );
      tick.position.set(Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0.102);
      tick.rotation.z = a - Math.PI / 2;
      dialGroup.add(tick);
    }
    const needlePivot = new THREE.Group();
    needlePivot.position.z = 0.11;
    const needle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.43, 0.015), glowMat(0xff7d5c, 1.9));
    needle.position.y = 0.16;
    needlePivot.add(needle);
    const fineNeedle = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.34, 0.012), amberGlow);
    fineNeedle.position.y = 0.12;
    fineNeedle.rotation.z = 0.5;
    needlePivot.add(fineNeedle);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 14), materials.brass);
    cap.rotation.x = Math.PI / 2;
    needlePivot.add(cap);
    dialGroup.add(needlePivot);
    g.add(dialGroup);

    const loadWaveMat = new THREE.MeshBasicMaterial({
      color: 0xf5c45e,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    });
    const loadWave = new THREE.Mesh(new THREE.RingGeometry(1.4, 1.52, 40), loadWaveMat);
    loadWave.rotation.x = -Math.PI / 2;
    loadWave.position.y = 1.01;
    g.add(loadWave);

    addUmbilicalCable(g, [[-1.55, 0.9, 1.28], [-2.1, 0.42, 1.85], [-2.6, 0.02, 2.2]], 0xf5c45e);

    rigs.Weight = {
      group: g,
      restOffset: new THREE.Vector3(0, -3.5, 0),
      appleYOffset: 0,
      update(t, _dt, progress, paramNorm = 0.5) {
        const cycle = t % 3.6;
        const damped = Math.exp(-cycle * 2.1) * Math.cos(cycle * 9.5) * 0.14;
        const loadDepress = 0.1 + paramNorm * 0.22 + damped;
        const panY = 1.38 - loadDepress;
        panGroup.position.y = panY;
        const springHeight = Math.max(0.18, panY - 0.94);
        outerSpring.scale.y = springHeight / 0.52;
        innerSpring.scale.y = springHeight / 0.52;
        loadCell.scale.y = springHeight / 0.52;
        rigs.Weight.appleYOffset = panY + 0.065 - 0.88;
        const normAngle = Math.max(0, Math.min(1, paramNorm + damped * 1.4));
        needlePivot.rotation.z = Math.PI * 0.65 - normAngle * Math.PI * 1.3;
        fineNeedle.rotation.z = -t * 1.8;
        const p = (t * 0.72) % 1;
        loadWave.scale.setScalar(1.0 + p * 0.55);
        loadWaveMat.opacity = (1 - p) * 0.55 * progress;
      },
    };
    root.add(g);
  }

  // 3. SWEETNESS
  {
    const g = new THREE.Group();
    const honeyGlow = glowMat(0xffb347, 1.9);
    const emitterGroup = new THREE.Group();
    emitterGroup.position.set(-2.12, 0.85, 0.24);
    const emBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.22, 16), materials.darkSteel);
    emBase.position.y = 0.11;
    emitterGroup.add(emBase);
    const emStand = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.95, 14), materials.steel);
    emStand.position.y = 0.62;
    emitterGroup.add(emStand);

    const emHead = new THREE.Group();
    emHead.position.set(0, 1.05, 0);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 1.02, 18), materials.steel);
    barrel.rotation.z = Math.PI / 2;
    emHead.add(barrel);
    for (let f = -3; f <= 2; f++) {
      const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.04, 18), materials.darkSteel);
      fin.rotation.z = Math.PI / 2;
      fin.position.x = f * 0.12;
      emHead.add(fin);
    }
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.08, 16), honeyGlow);
    lens.rotation.z = Math.PI / 2;
    lens.position.x = 0.52;
    emHead.add(lens);
    emitterGroup.add(emHead);
    g.add(emitterGroup);

    const inBeamMat = new THREE.MeshBasicMaterial({
      color: 0xffc057,
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const inBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.056, 1.72, 12), inBeamMat);
    inBeam.rotation.z = Math.PI / 2;
    inBeam.position.set(-0.98, 1.88, 0.16);
    g.add(inBeam);

    const goniometer = new THREE.Group();
    goniometer.position.set(1.66, 0.85, 0.12);
    const gonBase = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 0.72, 20), materials.darkSteel);
    gonBase.position.y = 0.36;
    goniometer.add(gonBase);
    const gonDial = new THREE.Mesh(new THREE.TorusGeometry(0.49, 0.045, 10, 28), materials.brass);
    gonDial.rotation.x = Math.PI / 2;
    gonDial.position.y = 0.74;
    goniometer.add(gonDial);

    const prism = new THREE.Mesh(
      new THREE.CylinderGeometry(0.39, 0.39, 0.84, 3),
      new THREE.MeshPhysicalMaterial({
        color: 0xfff3d4,
        transparent: true,
        opacity: 0.5,
        roughness: 0.03,
        metalness: 0.1,
        clearcoat: 1.0,
      }),
    );
    prism.position.y = 1.08;
    goniometer.add(prism);
    g.add(goniometer);

    const midBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 1.15, 10), inBeamMat);
    midBeam.rotation.z = Math.PI / 2;
    midBeam.position.set(1.08, 1.88, 0.12);
    g.add(midBeam);

    const fanGroup = new THREE.Group();
    fanGroup.position.set(1.72, 1.9, 0.12);
    const bandColors = [0xff4b5c, 0xff7b3b, 0xffb347, 0xffe259, 0xc9f480, 0x4ef2b8, 0x5cc8ff];
    const fanRays: THREE.MeshBasicMaterial[] = [];
    bandColors.forEach((hex, idx) => {
      const ang = (idx - 3) * 0.125;
      const rayMat = new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0.68,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ray = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 0.11), rayMat);
      ray.position.set(Math.cos(ang) * 0.56, Math.sin(ang) * 0.56, 0);
      ray.rotation.z = ang;
      fanGroup.add(ray);
      fanRays.push(rayMat);
    });
    g.add(fanGroup);

    const collectorArc = new THREE.Mesh(
      new THREE.TorusGeometry(1.14, 0.07, 10, 28, Math.PI * 0.6),
      materials.darkSteel,
    );
    collectorArc.position.set(1.7, 1.9, 0.12);
    collectorArc.rotation.z = -Math.PI * 0.3;
    g.add(collectorArc);

    const pCount = 22;
    const pGeo = new THREE.BufferGeometry();
    const pPos = new Float32Array(pCount * 3);
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const brixParticles = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({
        color: 0xffd86b,
        map: materials.particleTex,
        size: 0.15,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    g.add(brixParticles);

    addUmbilicalCable(g, [[-2.12, 0.85, 0.24], [-2.55, 0.42, 0.72], [-2.95, 0.02, 1.25]], 0xffb347);

    rigs.Sweetness = {
      group: g,
      restOffset: new THREE.Vector3(0, -3.8, 0),
      update(t, _dt, _progress, paramNorm = 0.55) {
        prism.rotation.y = t * 0.85;
        gonDial.rotation.z = -t * 0.6;
        emHead.rotation.z = Math.sin(t * 1.4) * 0.055;
        inBeamMat.opacity = 0.62 + 0.26 * Math.sin(t * 5.2);
        fanRays.forEach((m, i) => {
          m.opacity = (0.42 + 0.36 * Math.sin(t * 3.8 + i * 0.8)) * (0.5 + 0.5 * paramNorm);
        });
        const attr = brixParticles.geometry.attributes.position as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;
        for (let i = 0; i < pCount; i++) {
          const phase = (t * (0.45 + paramNorm * 0.35) + i / pCount) % 1;
          if (phase < 0.65) {
            const u = phase / 0.65;
            const x = -1.68 + u * 3.32;
            const spiral = u > 0.34 && u < 0.68 ? 0.28 : 0.05;
            arr[i * 3] = x;
            arr[i * 3 + 1] = 1.88 + Math.sin(t * 4.2 + i * 1.7) * spiral;
            arr[i * 3 + 2] = 0.14 + Math.cos(t * 4.2 + i * 1.7) * spiral;
          } else {
            const u = (phase - 0.65) / 0.35;
            const ang = ((i % 7) - 3) * 0.125;
            arr[i * 3] = 1.72 + Math.cos(ang) * u * 1.1;
            arr[i * 3 + 1] = 1.9 + Math.sin(ang) * u * 1.1;
            arr[i * 3 + 2] = 0.12 + Math.sin(i * 3 + t * 5) * 0.05;
          }
        }
        attr.needsUpdate = true;
      },
    };
    root.add(g);
  }

  // 4. CRUNCHINESS
  {
    const g = new THREE.Group();
    const blueGlow = glowMat(0x5cc8ff, 1.8);
    const leadScrews: THREE.Mesh[] = [];
    for (const cx of [-1.72, 1.72]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.7, 16), materials.steel);
      col.position.set(cx, 2.6, 0);
      g.add(col);
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.22, 14), materials.darkSteel);
      foot.position.set(cx, 0.92, 0);
      g.add(foot);
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 3.4, 8), materials.brass);
      screw.position.set(cx + (cx > 0 ? -0.22 : 0.22), 2.55, 0);
      g.add(screw);
      leadScrews.push(screw);
    }
    const topCrown = new THREE.Mesh(new THREE.BoxGeometry(3.92, 0.3, 0.48), materials.darkSteel);
    topCrown.position.set(0, 4.45, 0);
    g.add(topCrown);
    const accum = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.4, 0.68, 20), materials.steel);
    accum.position.set(0, 4.85, 0);
    g.add(accum);

    const probeGroup = new THREE.Group();
    const crosshead = new THREE.Mesh(new THREE.BoxGeometry(3.68, 0.24, 0.36), materials.labBody);
    crosshead.position.y = 1.25;
    probeGroup.add(crosshead);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.25, 14), materials.steel);
    shaft.position.y = 0.62;
    probeGroup.add(shaft);
    const forceCell = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.18, 16), blueGlow);
    forceCell.position.y = 0.16;
    probeGroup.add(forceCell);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.28, 14), materials.brass);
    tip.rotation.x = Math.PI;
    tip.position.y = -0.1;
    probeGroup.add(tip);
    probeGroup.position.set(0, 3.1, 0);
    g.add(probeGroup);

    const waveRings: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }> = [];
    for (let i = 0; i < 4; i++) {
      const wMat = new THREE.MeshBasicMaterial({
        color: 0x5cc8ff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
      });
      const w = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.3, 40), wMat);
      w.rotation.x = -Math.PI / 2;
      w.position.y = 2.34;
      g.add(w);
      waveRings.push({ mesh: w, mat: wMat });
    }

    const micGroup = new THREE.Group();
    micGroup.position.set(-1.72, 1.98, 0.92);
    micGroup.rotation.y = 0.45;
    const dish = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.42),
      materials.darkSteel,
    );
    dish.rotation.z = -Math.PI / 2;
    micGroup.add(dish);
    const phaseRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.024, 8, 28), blueGlow);
    phaseRing.rotation.y = Math.PI / 2;
    phaseRing.position.x = 0.18;
    micGroup.add(phaseRing);
    const micTip = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 12), blueGlow);
    micTip.position.x = 0.22;
    micGroup.add(micTip);
    g.add(micGroup);

    const eqBars: THREE.Mesh[] = [];
    const eqGroup = new THREE.Group();
    eqGroup.position.set(-1.55, 0.9, 1.32);
    eqGroup.rotation.y = 0.42;
    const greenGlow = glowMat(0xc9f480, 1.6);
    for (let i = 0; i < 16; i++) {
      const row = Math.floor(i / 8);
      const col = i % 8;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.72, 0.085), row === 0 ? blueGlow : greenGlow);
      bar.position.set((col - 3.5) * 0.135, 0.36, row * 0.14);
      eqGroup.add(bar);
      eqBars.push(bar);
    }
    g.add(eqGroup);

    addUmbilicalCable(g, [[-1.72, 0.95, 0], [-2.4, 0.45, 0.8], [-2.8, 0.02, 1.5]], 0x5cc8ff);

    rigs.Crunchiness = {
      group: g,
      restOffset: new THREE.Vector3(0, 4.5, 0),
      appleSquash: 0,
      update(t, dt, progress, paramNorm = 0.6) {
        const period = 2.15;
        const phase = (t % period) / period;
        let probeY = 3.16;
        let squash = 0;
        let shockTime = -1;
        let screwDir = 0;

        if (phase < 0.25) {
          const u = phase / 0.25;
          probeY = 3.16 - u * u * 0.64;
          screwDir = 1;
        } else if (phase < 0.36) {
          const u = (phase - 0.25) / 0.11;
          const press = Math.sin(u * Math.PI);
          probeY = 2.52 - press * 0.12;
          squash = press * (0.068 + (1 - paramNorm) * 0.045);
          shockTime = phase - 0.25;
        } else if (phase < 0.72) {
          const u = (phase - 0.36) / 0.36;
          probeY = 2.52 + (1 - Math.pow(1 - u, 2)) * 0.64;
          shockTime = phase - 0.25;
          screwDir = -1;
        } else {
          shockTime = phase - 0.25;
        }

        probeGroup.position.y = probeY;
        leadScrews.forEach((s) => {
          s.rotation.y += dt * screwDir * 9.0;
        });
        phaseRing.rotation.x = t * 2.2;
        rigs.Crunchiness.appleSquash = squash;

        waveRings.forEach((w, idx) => {
          const st = shockTime - idx * 0.065;
          if (st > 0 && st < 0.52) {
            const u = st / 0.52;
            w.mesh.scale.setScalar(0.5 + u * 5.8);
            w.mat.opacity = (1 - u) * 0.88 * progress;
          } else {
            w.mat.opacity = 0;
          }
        });

        const energy = shockTime > 0 && shockTime < 0.65 ? Math.exp(-shockTime * 4.4) : 0.09;
        eqBars.forEach((bar, i) => {
          const freq = Math.abs(Math.sin(t * 22 + i * 1.25)) * energy * (0.72 + paramNorm * 0.78) + 0.11;
          bar.scale.y = Math.max(0.08, freq);
          bar.position.y = 0.36 * bar.scale.y;
        });
      },
    };
    root.add(g);
  }

  // 5. JUICINESS
  {
    const g = new THREE.Group();
    const aquaGlow = glowMat(0x38e8d6, 1.65);

    const makePlate = (side: number) => {
      const pg = new THREE.Group();
      const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.82, 16), materials.darkSteel);
      housing.rotation.z = Math.PI / 2;
      housing.position.set(side * 2.02, 1.72, 0);
      pg.add(housing);
      const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 16), materials.brass);
      gauge.rotation.x = Math.PI / 2;
      gauge.position.set(side * 2.02, 2.04, 0.08);
      pg.add(gauge);
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 0.92, 12), materials.darkSteel);
      stand.position.set(side * 2.18, 1.25, 0);
      pg.add(stand);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.92, 12), materials.steel);
      rod.rotation.z = Math.PI / 2;
      rod.position.set(side * 1.44, 1.72, 0);
      pg.add(rod);
      const curvedJaw = new THREE.Mesh(
        new THREE.CylinderGeometry(
          1.04,
          1.04,
          1.18,
          18,
          1,
          true,
          side > 0 ? -Math.PI * 0.25 : Math.PI * 0.75,
          Math.PI * 0.5,
        ),
        materials.clearGlass,
      );
      curvedJaw.position.set(side * 0.06, 1.72, 0);
      pg.add(curvedJaw);
      const rim = new THREE.Mesh(new THREE.BoxGeometry(0.065, 1.22, 0.065), aquaGlow);
      rim.position.set(side * 1.04, 1.72, 0);
      pg.add(rim);
      return pg;
    };

    const leftPlate = makePlate(-1);
    const rightPlate = makePlate(1);
    g.add(leftPlate, rightPlate);

    const spoutCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.0, 0.95, 0.55),
      new THREE.Vector3(-0.62, 0.88, 0.92),
      new THREE.Vector3(-1.32, 0.84, 1.24),
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(spoutCurve, 18, 0.07, 10, false), materials.clearGlass));

    const cuvetteGroup = new THREE.Group();
    cuvetteGroup.position.set(-1.46, 0.02, 1.32);
    const cuvBase = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.64, 0.16, 24), materials.darkSteel);
    cuvBase.position.y = 0.08;
    cuvetteGroup.add(cuvBase);
    const cuvTube = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 1.6, 28, 1, true), materials.clearGlass);
    cuvTube.position.y = 0.96;
    cuvetteGroup.add(cuvTube);

    for (const [vx, vz, vh] of [
      [-0.44, -0.22, 0.72],
      [0.44, -0.22, 0.45],
    ]) {
      const vt = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.95, 14, 1, true), materials.clearGlass);
      vt.position.set(vx, 0.62, vz);
      cuvetteGroup.add(vt);
      const vl = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, vh, 12), aquaGlow);
      vl.position.set(vx, 0.18 + vh / 2, vz);
      cuvetteGroup.add(vl);
    }

    for (let i = 1; i <= 6; i++) {
      const tick = new THREE.Mesh(new THREE.TorusGeometry(0.356, 0.009, 6, 24, Math.PI * 0.7), aquaGlow);
      tick.rotation.x = Math.PI / 2;
      tick.position.y = 0.25 + i * 0.21;
      cuvetteGroup.add(tick);
    }

    const liquidCol = new THREE.Mesh(
      new THREE.CylinderGeometry(0.315, 0.315, 1.34, 24),
      new THREE.MeshPhysicalMaterial({
        color: 0x38e8d6,
        emissive: 0x168f84,
        emissiveIntensity: 1.0,
        transparent: true,
        opacity: 0.84,
        roughness: 0.1,
      }),
    );
    cuvetteGroup.add(liquidCol);

    const meniscus = new THREE.Mesh(new THREE.CircleGeometry(0.31, 24), aquaGlow);
    meniscus.rotation.x = -Math.PI / 2;
    cuvetteGroup.add(meniscus);

    const bubbles: Array<{ mesh: THREE.Mesh; ang: number; rad: number; speed: number; offset: number }> = [];
    for (let i = 0; i < 12; i++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.028 + (i % 3) * 0.01, 8, 8), aquaGlow);
      cuvetteGroup.add(b);
      bubbles.push({
        mesh: b,
        ang: i * 1.9,
        rad: 0.06 + (i % 4) * 0.052,
        speed: 0.48 + (i % 3) * 0.22,
        offset: i * 0.11,
      });
    }
    g.add(cuvetteGroup);

    const droplets: Array<{ mesh: THREE.Mesh; offset: number }> = [];
    for (let i = 0; i < 7; i++) {
      const d = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 10), aquaGlow);
      d.scale.set(0.85, 1.38, 0.85);
      g.add(d);
      droplets.push({ mesh: d, offset: i / 7 });
    }

    addUmbilicalCable(g, [[-2.18, 0.9, 0], [-2.65, 0.42, 0.55], [-3.0, 0.02, 1.15]], 0x38e8d6);

    rigs.Juiciness = {
      group: g,
      restOffset: new THREE.Vector3(0, -3.5, 0),
      appleSqueeze: 0,
      update(t, _dt, progress, paramNorm = 0.65) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 2.4);
        leftPlate.position.x = -0.32 + pulse * 0.24 - (1 - progress) * 1.1;
        rightPlate.position.x = 0.32 - pulse * 0.24 + (1 - progress) * 1.1;
        rigs.Juiciness.appleSqueeze = pulse * 0.052;
        const fill = Math.max(0.14, Math.min(0.95, 0.22 + paramNorm * 0.64 + Math.sin(t * 0.9) * 0.08));
        liquidCol.scale.y = fill;
        liquidCol.position.y = 0.16 + (1.34 * fill) / 2;
        meniscus.position.y = 0.16 + 1.34 * fill + 0.005;
        const topSurfaceY = 0.16 + 1.34 * fill;
        droplets.forEach((d) => {
          const u = (t * (0.68 + paramNorm * 0.45) + d.offset) % 1;
          if (u < 0.55) {
            d.mesh.position.copy(spoutCurve.getPoint(u / 0.55));
          } else {
            const f = (u - 0.55) / 0.45;
            d.mesh.position.set(-1.46, 0.84 - (0.84 - topSurfaceY) * (f * f) + 0.72 * (1 - f), 1.32);
          }
        });
        bubbles.forEach((b) => {
          const bu = (t * b.speed + b.offset) % 1;
          b.mesh.position.set(
            Math.cos(b.ang + t) * b.rad,
            0.2 + bu * (1.28 * fill),
            Math.sin(b.ang + t) * b.rad,
          );
        });
      },
    };
    root.add(g);
  }

  // 6. RIPENESS
  {
    const g = new THREE.Group();
    const uvGlow = glowMat(0xb57cff, 1.95);
    const domeWall = new THREE.Mesh(
      new THREE.CylinderGeometry(1.56, 1.56, 2.86, 36, 1, true),
      new THREE.MeshPhysicalMaterial({
        color: 0xe8d6ff,
        transparent: true,
        opacity: 0.22,
        roughness: 0.07,
        metalness: 0.08,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    domeWall.position.y = 2.34;
    g.add(domeWall);
    const botCollar = new THREE.Mesh(new THREE.TorusGeometry(1.58, 0.1, 12, 40), materials.darkSteel);
    botCollar.rotation.x = Math.PI / 2;
    botCollar.position.y = 0.92;
    g.add(botCollar);
    addBoltedFlange(g, 0.98, 1.62, 10);
    const topCap = new THREE.Mesh(new THREE.CylinderGeometry(1.36, 1.62, 0.36, 36), materials.darkSteel);
    topCap.position.y = 3.86;
    g.add(topCap);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 2.55, 10), uvGlow);
      tube.position.set(Math.cos(a) * 1.42, 2.32, Math.sin(a) * 1.42);
      g.add(tube);
    }
    const turbine = new THREE.Group();
    turbine.position.y = 3.65;
    for (let i = 0; i < 6; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.045, 0.14), materials.steel);
      const a = (i / 6) * Math.PI * 2;
      blade.position.set(Math.cos(a) * 0.38, 0, Math.sin(a) * 0.38);
      blade.rotation.y = -a;
      blade.rotation.x = 0.32;
      turbine.add(blade);
    }
    g.add(turbine);

    const gcPipeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.9, 3.92, 0.2),
      new THREE.Vector3(-1.85, 3.92, 0.5),
      new THREE.Vector3(-2.15, 3.25, 0.65),
      new THREE.Vector3(-2.15, 2.35, 0.65),
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(gcPipeCurve, 22, 0.075, 10, false), materials.clearGlass));

    const gcTower = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 1.55, 18), materials.labBody);
    gcTower.position.set(-2.15, 1.62, 0.65);
    g.add(gcTower);
    const gcRingMat = glowMat(0xb57cff, 1.7);
    for (let r = 0; r < 3; r++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.025, 8, 24), gcRingMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(-2.15, 1.2 + r * 0.4, 0.65);
      g.add(ring);
    }

    const uvBand = new THREE.Mesh(
      new THREE.CylinderGeometry(1.18, 1.18, 0.24, 32, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xc28eff,
        transparent: true,
        opacity: 0.48,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    g.add(uvBand);

    const gasCount = 24;
    const gasGeo = new THREE.BufferGeometry();
    const gasPos = new Float32Array(gasCount * 3);
    gasGeo.setAttribute('position', new THREE.BufferAttribute(gasPos, 3));
    const gasParticles = new THREE.Points(
      gasGeo,
      new THREE.PointsMaterial({
        color: 0xdcaaff,
        map: materials.particleTex,
        size: 0.16,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    g.add(gasParticles);

    rigs.Ripeness = {
      group: g,
      restOffset: new THREE.Vector3(0, 5.0, 0),
      uvShimmer: 0,
      update(t, _dt, progress, paramNorm = 0.55) {
        turbine.rotation.y = t * (3.4 + paramNorm * 2.5);
        uvBand.position.y = 1.72 + Math.sin(t * 2.1) * 0.82;
        uvGlow.emissiveIntensity = 1.45 + 0.6 * Math.sin(t * 4.2);
        gcRingMat.emissiveIntensity = 1.2 + 0.8 * Math.sin(t * 5.5);
        rigs.Ripeness.uvShimmer = (0.28 + 0.22 * Math.sin(t * 4.0)) * progress;
        const attr = gasParticles.geometry.attributes.position as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;
        for (let i = 0; i < gasCount; i++) {
          const u = (t * (0.25 + paramNorm * 0.28) + i / gasCount) % 1;
          const ang = u * Math.PI * 4 + i * 1.3;
          const rad = 0.78 - u * 0.28 + Math.sin(i * 2.1) * 0.18;
          arr[i * 3] = Math.cos(ang) * rad;
          arr[i * 3 + 1] = 1.35 + u * 2.38;
          arr[i * 3 + 2] = Math.sin(ang) * rad;
        }
        attr.needsUpdate = true;
      },
    };
    root.add(g);
  }

  // 7. ACIDITY
  {
    const g = new THREE.Group();
    const indicatorMat = new THREE.MeshStandardMaterial({
      color: 0xff6b8b,
      emissive: 0xff4b73,
      emissiveIntensity: 1.15,
      transparent: true,
      opacity: 0.85,
      roughness: 0.14,
    });
    const buretteGroup = new THREE.Group();
    buretteGroup.position.set(-1.42, 0.88, 0.96);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.085, 3.5, 12), materials.darkSteel);
    post.position.set(-0.46, 1.75, 0);
    buretteGroup.add(post);
    const flask = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, 0.65, 16), materials.clearGlass);
    flask.position.set(-0.78, 0.34, -0.15);
    buretteGroup.add(flask);
    const flaskFluid = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 0.42, 16), indicatorMat);
    flaskFluid.position.set(-0.78, 0.23, -0.15);
    buretteGroup.add(flaskFluid);
    const clampMesh = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 0.14), materials.steel);
    clampMesh.position.set(-0.16, 2.58, 0);
    buretteGroup.add(clampMesh);
    const glassCol = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 2.25, 18), materials.clearGlass);
    glassCol.position.set(0.14, 2.36, 0);
    buretteGroup.add(glassCol);
    const buretteFluid = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 1.65, 14), indicatorMat);
    buretteFluid.position.set(0.14, 2.15, 0);
    buretteGroup.add(buretteFluid);
    const valve = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.09, 0.09), materials.brass);
    valve.position.set(0.14, 1.24, 0);
    buretteGroup.add(valve);
    const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.28, 12), materials.clearGlass);
    nozzle.rotation.x = Math.PI;
    nozzle.position.set(0.14, 1.05, 0);
    buretteGroup.add(nozzle);
    g.add(buretteGroup);

    const dishGroup = new THREE.Group();
    dishGroup.position.set(-1.28, 0.9, 0.96);
    const stirrerPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.7, 0.1, 24), materials.darkSteel);
    stirrerPlate.position.y = 0.02;
    dishGroup.add(stirrerPlate);
    const dishRim = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.54, 0.34, 28, 1, true), materials.clearGlass);
    dishRim.position.y = 0.24;
    dishGroup.add(dishRim);
    const dishLiquid = new THREE.Mesh(new THREE.CylinderGeometry(0.53, 0.51, 0.2, 28), indicatorMat);
    dishLiquid.position.y = 0.17;
    dishGroup.add(dishLiquid);
    const stirBar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, 0.34, 10),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 }),
    );
    stirBar.rotation.z = Math.PI / 2;
    stirBar.position.y = 0.11;
    dishGroup.add(stirBar);
    const rippleMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });
    const ripple = new THREE.Mesh(new THREE.RingGeometry(0.08, 0.15, 32), rippleMat);
    ripple.rotation.x = -Math.PI / 2;
    ripple.position.y = 0.28;
    dishGroup.add(ripple);
    g.add(dishGroup);

    const reagentDrop = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), indicatorMat);
    reagentDrop.scale.set(0.85, 1.4, 0.85);
    g.add(reagentDrop);

    const probeArm = new THREE.Group();
    probeArm.position.set(1.56, 0.88, 0.52);
    const pStand = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.11, 2.25, 12), materials.darkSteel);
    pStand.position.y = 1.12;
    probeArm.add(pStand);
    const hinge = new THREE.Group();
    hinge.position.set(0, 2.18, 0);
    const armRod = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.09, 0.12), materials.steel);
    armRod.position.x = -0.78;
    hinge.add(armRod);
    const electrode = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.042, 1.08, 12), materials.clearGlass);
    electrode.position.set(-1.42, -0.52, 0);
    hinge.add(electrode);
    const tempProbe = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.025, 0.92, 10), materials.brass);
    tempProbe.position.set(-1.26, -0.45, 0.06);
    hinge.add(tempProbe);
    const phBulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 14), indicatorMat);
    phBulb.position.set(-1.42, -1.08, 0);
    hinge.add(phBulb);
    probeArm.add(hinge);
    g.add(probeArm);

    const phHaloMat = new THREE.MeshBasicMaterial({
      color: 0xff6b8b,
      transparent: true,
      opacity: 0.58,
      side: THREE.DoubleSide,
    });
    const phHalo = new THREE.Mesh(new THREE.RingGeometry(1.16, 1.25, 48), phHaloMat);
    phHalo.rotation.x = -Math.PI / 2;
    phHalo.position.y = 1.02;
    g.add(phHalo);

    const colAcid = new THREE.Color(0xff5b7f);
    const colMid = new THREE.Color(0xf7be57);
    const colBal = new THREE.Color(0xc9f480);
    const colTemp = new THREE.Color();

    rigs.Acidity = {
      group: g,
      restOffset: new THREE.Vector3(0, -3.5, 0),
      update(t, dt, progress, paramNorm = 0.5) {
        const dropPhase = (t * 0.82) % 1;
        reagentDrop.position.set(-1.28, 1.82 - dropPhase * dropPhase * 0.68, 0.96);
        reagentDrop.scale.setScalar(dropPhase < 0.92 ? 1.0 : 0.01);
        stirBar.rotation.y += dt * 13.5;
        const rPhase = (dropPhase + 0.08) % 1;
        ripple.scale.setScalar(0.5 + rPhase * 3.4);
        rippleMat.opacity = (1 - rPhase) * 0.8 * progress;
        valve.rotation.y = Math.sin(t * 2.5) * 0.28;
        hinge.rotation.z = Math.sin(t * 1.4) * 0.04;
        const phShift = Math.max(0, Math.min(1, paramNorm * 0.7 + (0.5 + 0.5 * Math.sin(t * 1.1)) * 0.3));
        if (phShift < 0.5) colTemp.lerpColors(colAcid, colMid, phShift * 2);
        else colTemp.lerpColors(colMid, colBal, (phShift - 0.5) * 2);
        indicatorMat.color.copy(colTemp);
        indicatorMat.emissive.copy(colTemp);
        phHaloMat.color.copy(colTemp);
        phHalo.rotation.z = t * 0.45;
      },
    };
    root.add(g);
  }

  // 8. RBF SVC CORE
  {
    const g = new THREE.Group();
    const svs = model.support_vectors;
    const duals = model.dual_coef;
    const indexed = duals.map((d, i) => ({ i, d, abs: Math.abs(d) }));
    indexed.sort((a, b) => b.abs - a.abs);
    const topSVs = indexed.slice(0, 90);
    const posArr = new Float32Array(topSVs.length * 3);
    const colArr = new Float32Array(topSVs.length * 3);
    const goodCol = new THREE.Color(0xc9f480);
    const badCol = new THREE.Color(0xff7878);
    const svWorldPts: Array<{ v: THREE.Vector3; isBad: boolean }> = [];

    topSVs.forEach((item, idx) => {
      const sv = svs[item.i];
      const x0 = (sv[0] - 0.5) * 2.4 + (sv[4] - 0.5) * 1.4;
      const y0 = (sv[2] - 0.5) * 2.0 - (sv[5] - 0.5) * 1.6;
      const z0 = (sv[1] - 0.5) * 1.8 + (sv[3] - 0.5) * 1.2 + (sv[6] - 0.5) * 1.2;
      const v = new THREE.Vector3(x0, y0, z0);
      const len = Math.max(0.2, v.length());
      v.multiplyScalar((2.05 + len * 0.65) / len);
      v.y += 1.72;
      posArr[idx * 3] = v.x;
      posArr[idx * 3 + 1] = v.y;
      posArr[idx * 3 + 2] = v.z;
      svWorldPts.push({ v, isBad: item.d > 0 });
      const c = item.d > 0 ? badCol : goodCol;
      colArr[idx * 3] = c.r;
      colArr[idx * 3 + 1] = c.g;
      colArr[idx * 3 + 2] = c.b;
    });

    const svGeo = new THREE.BufferGeometry();
    svGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    svGeo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
    const svCloud = new THREE.Points(
      svGeo,
      new THREE.PointsMaterial({
        size: 0.16,
        map: materials.particleTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    g.add(svCloud);

    const planeGeo = new THREE.PlaneGeometry(4.8, 4.8, 22, 22);
    const pAttr = planeGeo.attributes.position;
    for (let i = 0; i < pAttr.count; i++) {
      const px = pAttr.getX(i);
      const py = pAttr.getY(i);
      const r2 = px * px + py * py;
      pAttr.setZ(i, Math.exp(-r2 * 0.25) * 0.95 - 0.35 + Math.sin(px * 1.3) * Math.cos(py * 1.3) * 0.22);
    }
    planeGeo.computeVertexNormals();
    const boundaryMesh = new THREE.Mesh(
      planeGeo,
      new THREE.MeshBasicMaterial({ color: 0xc9f480, wireframe: true, transparent: true, opacity: 0.24 }),
    );
    boundaryMesh.rotation.x = -Math.PI / 2 + 0.32;
    boundaryMesh.position.y = 1.65;
    g.add(boundaryMesh);

    const filPts: number[] = [];
    for (let i = 0; i < 12; i++) {
      const pt = svWorldPts[i * 7].v;
      filPts.push(0, 1.68, 0, pt.x, pt.y, pt.z);
    }
    const filGeo = new THREE.BufferGeometry();
    filGeo.setAttribute('position', new THREE.Float32BufferAttribute(filPts, 3));
    const filMat = new THREE.LineBasicMaterial({ color: 0xc9f480, transparent: true, opacity: 0.44 });
    const filaments = new THREE.LineSegments(filGeo, filMat);
    g.add(filaments);

    rigs.model = {
      group: g,
      restOffset: new THREE.Vector3(0, -3.5, 0),
      update(t, _dt, progress) {
        svCloud.rotation.y = t * 0.22;
        filaments.rotation.y = t * 0.22;
        boundaryMesh.rotation.z = t * 0.16;
        filMat.opacity = (0.25 + 0.32 * (0.5 + 0.5 * Math.sin(t * 3.4))) * progress;
        g.scale.setScalar(0.45 + 0.55 * progress);
      },
    };
    root.add(g);
  }

  // 9. PERFORMANCE
  {
    const g = new THREE.Group();
    const cm = model.metrics.confusion_matrix;
    const maxVal = 360;
    const chartGroup = new THREE.Group();
    chartGroup.position.set(0.3, 0.88, -1.75);
    const barDefs = [
      { val: cm[0][0], x: -1.35, color: 0xc9f480 },
      { val: cm[0][1], x: -0.45, color: 0xff8c82 },
      { val: cm[1][0], x: 0.45, color: 0xffb36b },
      { val: cm[1][1], x: 1.35, color: 0x62f2c5 },
    ];
    const bars: Array<{ mesh: THREE.Mesh; cap: THREE.Mesh; targetH: number }> = [];
    barDefs.forEach((b) => {
      const targetH = Math.max(0.28, (b.val / maxVal) * 2.65);
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, targetH, 0.56),
        glowMat(b.color, 0.9, 0.88),
      );
      mesh.position.set(b.x, targetH / 2, 0);
      chartGroup.add(mesh);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.045, 0.6), glowMat(b.color, 1.85));
      cap.position.set(b.x, targetH, 0);
      chartGroup.add(cap);
      bars.push({ mesh, cap, targetH });
    });

    const baseBar = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.1, 1.15), materials.darkSteel);
    baseBar.position.y = 0.05;
    chartGroup.add(baseBar);

    const rocPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      const fpr = i / 24;
      const tpr = 1 - Math.pow(1 - fpr, 1 / 0.0375);
      rocPts.push(new THREE.Vector3(-1.6 + fpr * 3.2, 0.35 + tpr * 2.55, -0.78));
    }
    chartGroup.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rocPts), 40, 0.05, 10, false),
        glowMat(0xc9f480, 1.85),
      ),
    );
    const diagGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-1.6, 0.35, -0.78),
      new THREE.Vector3(1.6, 2.9, -0.78),
    ]);
    chartGroup.add(
      new THREE.Line(
        diagGeo,
        new THREE.LineBasicMaterial({ color: 0x5c7566, transparent: true, opacity: 0.65 }),
      ),
    );
    g.add(chartGroup);

    rigs.performance = {
      group: g,
      restOffset: new THREE.Vector3(0, -3.5, 0),
      update(t, _dt, progress) {
        bars.forEach((b, idx) => {
          const wave = 1 + Math.sin(t * 2.2 + idx * 0.9) * 0.025;
          const s = Math.max(0.02, progress * wave);
          b.mesh.scale.y = s;
          b.mesh.position.y = (b.targetH * s) / 2 + 0.09;
          b.cap.position.y = b.targetH * s + 0.09;
        });
        chartGroup.rotation.y = Math.sin(t * 0.5) * 0.08;
      },
    };
    root.add(g);
  }

  const rigState: Record<string, { progress: number }> = {};
  Object.keys(rigs).forEach((k) => {
    rigState[k] = { progress: 0 };
    rigs[k].group.visible = false;
  });

  function updateAll(
    activeKey: string | null | undefined,
    t: number,
    dt: number,
    featureNorms: Record<string, number> = {},
  ): RigFeedback {
    let appleYOffset = 0;
    let appleSquash = 0;
    let appleSqueeze = 0;
    let uvShimmer = 0;

    for (const key of Object.keys(rigs)) {
      const st = rigState[key];
      const target = key === activeKey ? 1 : 0;
      const speed = target > st.progress ? 4.4 : 5.8;
      st.progress += (target - st.progress) * Math.min(1, dt * speed);
      if (Math.abs(target - st.progress) < 0.002) st.progress = target;

      const rig = rigs[key];
      if (st.progress <= 0.003) {
        rig.group.visible = false;
        continue;
      }
      rig.group.visible = true;
      const e = 1 - Math.pow(1 - st.progress, 3);
      rig.group.position.copy(rig.restOffset).multiplyScalar(1 - e);

      const paramNorm = featureNorms[key] !== undefined ? featureNorms[key] : 0.55;
      rig.update(t, dt, e, paramNorm);

      if (key === 'Weight') appleYOffset += (rig.appleYOffset || 0) * e;
      if (key === 'Crunchiness') appleSquash += (rig.appleSquash || 0) * e;
      if (key === 'Juiciness') appleSqueeze += (rig.appleSqueeze || 0) * e;
      if (key === 'Ripeness') uvShimmer += (rig.uvShimmer || 0) * e;
    }

    return { appleYOffset, appleSquash, appleSqueeze, uvShimmer };
  }

  return { root, updateAll };
}
