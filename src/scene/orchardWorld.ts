import * as THREE from 'three';
import {
  FARM_GROUND_Y,
  FARMSTEAD_LAYOUT,
  PIT_HOLE_RADIUS,
  createSeededRng,
  generateOrchardPlacements,
  groundHeightAt,
  roadBlend,
  roadCenterX,
  yardFlatness,
} from '../lib/terrain.ts';
import {
  createBarnWoodTexture,
  createCorrugatedRoofTexture,
  createFoliageLeafTexture,
  createHayBaleTexture,
  createTerrainDetailTexture,
  createTimberWoodTexture,
} from './textures.ts';

export interface OrchardWorldHandle {
  group: THREE.Group;
  horizonColor: THREE.Color;
  update: (t: number, dt: number) => void;
  dispose: () => void;
}

/**
 * Builds a complete, handcrafted real-time 3D sunlit apple orchard environment
 * directly inside the Three.js WebGL scene:
 *  - Atmospheric sky dome shader with sun disc & Mie scattering
 *  - Drifting volumetric-style 3D cloud clusters
 *  - Continuous polar-grid rolling terrain with a clean circular aperture for the funnel pit
 *  - Layered distant mountain ridge silhouette ring fading seamlessly into horizon fog
 *  - Hero 3D Red Gambrel Apple Barn, Tall Galvanized Harvest Silo, Spinning 12-Blade Windmill, & East Packing Shed
 *  - Instanced multi-lobe apple orchard trees with hanging red/golden apples and wind sway
 *  - Split-rail timber fences, round hay bales, apple-filled crates, waving grass tufts, wildflowers, pollen motes & soaring birds
 */
export function buildOrchardWorld(
  anisotropy: number,
  particleTex: THREE.CanvasTexture,
  castShadows: boolean,
): OrchardWorldHandle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const register = <T extends { dispose: () => void }>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  // Matched horizon haze color used by sky dome shader, terrain fog, and mountain blend
  const horizonColor = new THREE.Color('#c9dfee');
  const sunDir = new THREE.Vector3(-0.36, 0.36, -0.86).normalize();

  // =========================================================================
  // 1. ATMOSPHERIC SKY DOME (Custom GLSL Rayleigh/Mie Daylight Gradient)
  // =========================================================================
  const skyGeo = register(new THREE.SphereGeometry(148, 36, 22));
  const skyMat = register(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uSunDir: { value: sunDir },
        uZenith: { value: new THREE.Color('#1d5ca8') },
        uMidSky: { value: new THREE.Color('#5fa3df') },
        uHorizon: { value: new THREE.Color('#e2ecf2') },
        uGroundHaze: { value: new THREE.Color('#6f8f52') },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunDir;
        uniform vec3 uZenith;
        uniform vec3 uMidSky;
        uniform vec3 uHorizon;
        uniform vec3 uGroundHaze;
        varying vec3 vWorldDir;

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = dir.y;
          vec3 skyCol = mix(uHorizon, uMidSky, smoothstep(-0.02, 0.24, h));
          skyCol = mix(skyCol, uZenith, smoothstep(0.18, 0.82, h));

          // Subtle warm low-horizon atmospheric belt
          float belt = exp(-pow(abs(h - 0.03) * 9.5, 2.0));
          skyCol = mix(skyCol, vec3(0.98, 0.91, 0.77), belt * 0.42);

          // Ground hemisphere mist beneath horizon
          if (h < 0.0) {
            skyCol = mix(uHorizon, uGroundHaze, smoothstep(0.0, -0.35, h));
          }

          // Sun Mie glow & crisp solar disc
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          float halo = pow(sunDot, 10.0) * 0.28 + pow(sunDot, 64.0) * 0.35;
          float disc = smoothstep(0.9962, 0.9982, sunDot);
          skyCol += vec3(1.0, 0.91, 0.70) * halo;
          skyCol = mix(skyCol, vec3(1.0, 0.98, 0.90), disc * 0.95);

          gl_FragColor = vec4(skyCol, 1.0);
        }
      `,
    }),
  );
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.position.set(0, FARM_GROUND_Y + 2.0, 0);
  group.add(skyDome);

  // =========================================================================
  // 2. DRIFTING 3D VOLUMETRIC-STYLE CLOUDS
  // =========================================================================
  const cloudMat = register(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      metalness: 0.0,
      emissive: 0xf4eee0,
      emissiveIntensity: 0.28,
      fog: true,
    }),
  );
  const cloudPuffGeo = register(new THREE.IcosahedronGeometry(1, 2));
  const cloudGroup = new THREE.Group();
  const cloudItems: Array<{ grp: THREE.Group; baseX: number; speed: number; range: number }> = [];
  const cloudRng = createSeededRng(7711);

  for (let i = 0; i < 18; i++) {
    const cg = new THREE.Group();
    const angle = (i / 18) * Math.PI * 2 + (cloudRng() - 0.5) * 0.28;
    const dist = 64 + cloudRng() * 44;
    const cx = Math.cos(angle) * dist;
    const cz = Math.sin(angle) * dist;
    const cy = FARM_GROUND_Y + 21 + cloudRng() * 14;
    const puffs = 5 + Math.floor(cloudRng() * 3);
    for (let p = 0; p < puffs; p++) {
      const m = new THREE.Mesh(cloudPuffGeo, cloudMat);
      const sx = 4.6 + cloudRng() * 4.5;
      const sy = 1.9 + cloudRng() * 1.9;
      const sz = 3.2 + cloudRng() * 3.0;
      m.scale.set(sx, sy, sz);
      m.position.set(
        (p - (puffs - 1) * 0.5) * 4.2 + (cloudRng() - 0.5) * 1.8,
        (cloudRng() - 0.35) * 1.6,
        (cloudRng() - 0.5) * 3.2,
      );
      cg.add(m);
    }
    cg.position.set(cx, cy, cz);
    cg.rotation.y = angle + Math.PI / 2;
    cloudGroup.add(cg);
    cloudItems.push({
      grp: cg,
      baseX: cx,
      speed: 0.45 + cloudRng() * 0.55,
      range: 18 + cloudRng() * 10,
    });
  }
  group.add(cloudGroup);

  // =========================================================================
  // 3. CONTINUOUS POLAR-GRID ROLLING 3D TERRAIN (Clean Circular Pit Opening!)
  // =========================================================================
  const radialSegs = 46;
  const angularSegs = 72;
  const rInner = PIT_HOLE_RADIUS;
  const rOuter = 112;

  const vertCount = (radialSegs + 1) * (angularSegs + 1);
  const positions = new Float32Array(vertCount * 3);
  const colors = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  const colYard = new THREE.Color('#8e7a5d'); // rich compacted harvest gravel courtyard
  const colRoad = new THREE.Color('#7a6242'); // warm farm dirt lane
  const colMeadow = new THREE.Color('#426c2a'); // deep rich orchard meadow
  const colSunSlope = new THREE.Color('#648d32'); // golden sunlit hillside
  const colDeepGrass = new THREE.Color('#2c501e'); // lush shaded green hollow
  const colFarRidge = new THREE.Color('#456847'); // hazy alpine green hill
  const tmpCol = new THREE.Color();

  for (let ri = 0; ri <= radialSegs; ri++) {
    const u = ri / radialSegs;
    // Concentrate rings near the yard, road, and farmstead for crisp curves
    const rad = rInner + Math.pow(u, 1.72) * (rOuter - rInner);
    for (let ai = 0; ai <= angularSegs; ai++) {
      const v = ai / angularSegs;
      const theta = v * Math.PI * 2;
      const x = Math.cos(theta) * rad;
      const z = Math.sin(theta) * rad;
      const y = groundHeightAt(x, z);

      const idx = ri * (angularSegs + 1) + ai;
      positions[idx * 3] = x;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = z;

      uvs[idx * 2] = x * 0.045;
      uvs[idx * 2 + 1] = z * 0.045;

      // Biome vertex coloring: yard -> dirt road -> sunlit meadow -> orchard hill
      const hRel = y - FARM_GROUND_Y;
      const yard = Math.max(0, Math.min(1, 1 - (Math.hypot((x + 2.5) / 11.8, z / 6.8) - 0.55) * 1.45));
      const road = roadBlend(x, z);
      const barnPad = Math.max(0, Math.min(1, 1 - (Math.hypot((x + 17.5) / 9.2, (z + 27.5) / 6.8) - 0.45) * 1.8));
      const macroNoise = Math.sin(x * 0.09 + 0.8) * Math.cos(z * 0.08 - 0.4) * 0.5 + 0.5;

      tmpCol.copy(colMeadow).lerp(colSunSlope, macroNoise * 0.55);
      tmpCol.lerp(colDeepGrass, Math.max(0, Math.min(1, (0.35 - macroNoise) * 1.2)));
      // Slight elevation warmth on sunlit crests
      tmpCol.lerp(colFarRidge, Math.max(0, Math.min(1, (rad - 48) / 56)) * 0.65);
      if (hRel > 6.5) tmpCol.lerp(colSunSlope, 0.22);

      // Blend dirt road & harvest courtyards
      tmpCol.lerp(colRoad, Math.min(1, road * 0.92 + barnPad * 0.72));
      tmpCol.lerp(colYard, Math.min(1, yard * 0.92));

      // Subtle grass verge right next to the stone pit collar
      const ringNearPit = Math.max(0, Math.min(1, (rad - rInner) / 1.4));
      tmpCol.lerp(colYard, (1 - ringNearPit) * 0.3);

      colors[idx * 3] = tmpCol.r;
      colors[idx * 3 + 1] = tmpCol.g;
      colors[idx * 3 + 2] = tmpCol.b;
    }
  }

  for (let ri = 0; ri < radialSegs; ri++) {
    for (let ai = 0; ai < angularSegs; ai++) {
      const a = ri * (angularSegs + 1) + ai;
      const b = a + (angularSegs + 1);
      const c = b + 1;
      const d = a + 1;
      indices.push(a, d, b);
      indices.push(d, c, b);
    }
  }

  const terrainGeo = register(new THREE.BufferGeometry());
  terrainGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  terrainGeo.setIndex(indices);
  terrainGeo.computeVertexNormals();

  const terrainTex = createTerrainDetailTexture(anisotropy);
  register(terrainTex.map);
  register(terrainTex.bumpMap);

  const terrainMat = register(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: terrainTex.map,
      bumpMap: terrainTex.bumpMap,
      bumpScale: 0.18,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // Subtle recessed earth skirt inside the circular pit opening so zero sky leaks through
  const pitSkirt = new THREE.Mesh(
    register(new THREE.CylinderGeometry(rInner + 0.04, rInner + 0.04, 3.2, 36, 1, true)),
    register(
      new THREE.MeshStandardMaterial({
        color: 0x4f3b28,
        roughness: 0.96,
        side: THREE.BackSide,
      }),
    ),
  );
  pitSkirt.position.y = FARM_GROUND_Y - 1.62;
  group.add(pitSkirt);

  // =========================================================================
  // 4. DISTANT 3D MOUNTAIN RIDGE SILHOUETTE RING (360° Vista Depth)
  // =========================================================================
  const ridgeSegs = 96;
  const ridgePos: number[] = [];
  const ridgeCol: number[] = [];
  const ridgeIdx: number[] = [];
  const mLow = new THREE.Color('#4e715b');
  const mMid = new THREE.Color('#607f99');
  const mPeak = new THREE.Color('#e3ecf2');

  for (let i = 0; i <= ridgeSegs; i++) {
    const a = (i / ridgeSegs) * Math.PI * 2;
    const rad = 116;
    const x = Math.cos(a) * rad;
    const z = Math.sin(a) * rad;
    const baseH = FARM_GROUND_Y + 3;
    const peakH =
      FARM_GROUND_Y +
      13 +
      Math.pow(Math.abs(Math.sin(a * 3.0 + 0.5)), 1.35) * 14 +
      Math.sin(a * 7.0 - 0.9) * 4.8 +
      Math.cos(a * 11.0 + 1.4) * 2.4;

    ridgePos.push(x, baseH - 7, z);
    ridgePos.push(x, peakH, z);

    ridgeCol.push(mLow.r, mLow.g, mLow.b);
    const pCol = tmpCol.copy(mMid).lerp(mPeak, Math.max(0, Math.min(1, (peakH - (FARM_GROUND_Y + 23)) / 9)));
    ridgeCol.push(pCol.r, pCol.g, pCol.b);
  }

  for (let i = 0; i < ridgeSegs; i++) {
    const b0 = i * 2;
    const t0 = b0 + 1;
    const b1 = b0 + 2;
    const t1 = b0 + 3;
    ridgeIdx.push(b0, b1, t0);
    ridgeIdx.push(t0, b1, t1);
  }

  const ridgeGeo = register(new THREE.BufferGeometry());
  ridgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(ridgePos, 3));
  ridgeGeo.setAttribute('color', new THREE.Float32BufferAttribute(ridgeCol, 3));
  ridgeGeo.setIndex(ridgeIdx);
  ridgeGeo.computeVertexNormals();

  const ridgeMat = register(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.98,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
  );
  group.add(new THREE.Mesh(ridgeGeo, ridgeMat));

  // =========================================================================
  // 5. SHARED FARMSTEAD MATERIALS
  // =========================================================================
  const barnTex = createBarnWoodTexture(anisotropy);
  register(barnTex.map);
  register(barnTex.bumpMap);
  const roofTex = createCorrugatedRoofTexture(anisotropy);
  register(roofTex.map);
  register(roofTex.bumpMap);
  const timberTex = createTimberWoodTexture(anisotropy);
  register(timberTex.map);
  register(timberTex.bumpMap);
  const hayTex = createHayBaleTexture(anisotropy);
  register(hayTex.map);
  register(hayTex.bumpMap);
  const foliageTex = createFoliageLeafTexture(anisotropy);
  register(foliageTex.map);
  register(foliageTex.bumpMap);

  const barnWallMat = register(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: barnTex.map,
      bumpMap: barnTex.bumpMap,
      bumpScale: 0.22,
      roughness: 0.86,
      metalness: 0.02,
    }),
  );
  const barnRoofMat = register(
    new THREE.MeshStandardMaterial({
      color: 0xc2cbd2,
      map: roofTex.map,
      bumpMap: roofTex.bumpMap,
      bumpScale: 0.14,
      roughness: 0.4,
      metalness: 0.62,
    }),
  );
  const whiteTrimMat = register(new THREE.MeshStandardMaterial({ color: 0xf1ece0, roughness: 0.72, metalness: 0.02 }));
  const stoneFoundMat = register(new THREE.MeshStandardMaterial({ color: 0x5c5b55, roughness: 0.92, metalness: 0.04 }));
  const siloSteelMat = register(new THREE.MeshStandardMaterial({ color: 0xadb8bf, roughness: 0.34, metalness: 0.8 }));
  const siloDarkMat = register(new THREE.MeshStandardMaterial({ color: 0x454f57, roughness: 0.46, metalness: 0.74 }));
  const ironMat = register(new THREE.MeshStandardMaterial({ color: 0x1d2022, roughness: 0.5, metalness: 0.78 }));
  const timberMat = register(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: timberTex.map,
      bumpMap: timberTex.bumpMap,
      bumpScale: 0.12,
      roughness: 0.88,
      metalness: 0.02,
    }),
  );
  const warmWindowMat = register(
    new THREE.MeshStandardMaterial({
      color: 0x334857,
      emissive: 0x22333f,
      emissiveIntensity: 0.12,
      roughness: 0.16,
      metalness: 0.56,
    }),
  );
  const hayMat = register(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: hayTex.map,
      bumpMap: hayTex.bumpMap,
      bumpScale: 0.18,
      roughness: 0.96,
      metalness: 0.0,
    }),
  );
  const barnRedAccent = register(new THREE.MeshStandardMaterial({ color: 0x99241c, roughness: 0.62, metalness: 0.12 }));

  const enableShadows = (obj: THREE.Object3D) => {
    if (!castShadows) return;
    obj.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
  };

  // =========================================================================
  // 6. HERO LANDMARK A: CLASSIC RED GAMBREL APPLE BARN
  // =========================================================================
  const barnGroup = new THREE.Group();
  const barnW = 8.4;
  const barnD = 11.4;
  const baseH = 0.75;

  // Stone foundation plinth (extends slightly downward to sit solidly on slopes)
  const found = new THREE.Mesh(register(new THREE.BoxGeometry(barnW + 0.36, baseH + 1.4, barnD + 0.36)), stoneFoundMat);
  found.position.y = baseH * 0.5 - 0.7;
  barnGroup.add(found);

  // Gambrel barn extruded shell
  const gShape = new THREE.Shape();
  gShape.moveTo(-barnW * 0.5, 0);
  gShape.lineTo(barnW * 0.5, 0);
  gShape.lineTo(barnW * 0.5, 3.8);
  gShape.lineTo(barnW * 0.32, 6.25);
  gShape.lineTo(0, 7.65);
  gShape.lineTo(-barnW * 0.32, 6.25);
  gShape.lineTo(-barnW * 0.5, 3.8);
  gShape.closePath();

  const barnBodyGeo = register(
    new THREE.ExtrudeGeometry(gShape, { depth: barnD, bevelEnabled: false }),
  );
  barnBodyGeo.translate(0, baseH, -barnD * 0.5);
  const barnBody = new THREE.Mesh(barnBodyGeo, barnWallMat);
  barnGroup.add(barnBody);

  // Crisp overhanging gambrel roof panels
  const roofPts: Array<[number, number, number, number]> = [
    [-barnW * 0.5 - 0.35, 3.65, -barnW * 0.32, 6.32],
    [-barnW * 0.32, 6.32, 0, 7.78],
    [0, 7.78, barnW * 0.32, 6.32],
    [barnW * 0.32, 6.32, barnW * 0.5 + 0.35, 3.65],
  ];
  for (const [x1, y1, x2, y2] of roofPts) {
    const len = Math.hypot(x2 - x1, y2 - y1) + 0.28;
    const ang = Math.atan2(y2 - y1, x2 - x1);
    const panel = new THREE.Mesh(register(new THREE.BoxGeometry(len, 0.22, barnD + 0.95)), barnRoofMat);
    panel.position.set((x1 + x2) * 0.5, baseH + (y1 + y2) * 0.5 + 0.08, 0);
    panel.rotation.z = ang;
    barnGroup.add(panel);
  }
  // White fascia ridge cap
  const ridgeCap = new THREE.Mesh(register(new THREE.BoxGeometry(0.28, 0.18, barnD + 1.02)), whiteTrimMat);
  ridgeCap.position.set(0, baseH + 7.9, 0);
  barnGroup.add(ridgeCap);

  // Corner white timber trims
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const trim = new THREE.Mesh(register(new THREE.BoxGeometry(0.26, 3.9, 0.26)), whiteTrimMat);
      trim.position.set(sx * (barnW * 0.5 + 0.02), baseH + 1.92, sz * (barnD * 0.5 + 0.02));
      barnGroup.add(trim);
    }
  }

  // Front cross-braced double barn doors (z = +barnD/2)
  const frontZ = barnD * 0.5 + 0.06;
  const doorFrame = new THREE.Mesh(register(new THREE.BoxGeometry(3.8, 3.1, 0.18)), whiteTrimMat);
  doorFrame.position.set(0, baseH + 1.55, frontZ);
  barnGroup.add(doorFrame);
  for (const dx of [-0.88, 0.88]) {
    const leaf = new THREE.Mesh(register(new THREE.BoxGeometry(1.66, 2.86, 0.14)), barnWallMat);
    leaf.position.set(dx, baseH + 1.5, frontZ + 0.05);
    barnGroup.add(leaf);
    // White X braces
    for (const sgn of [-1, 1]) {
      const brace = new THREE.Mesh(register(new THREE.BoxGeometry(0.14, 3.1, 0.06)), whiteTrimMat);
      brace.position.set(dx, baseH + 1.5, frontZ + 0.14);
      brace.rotation.z = sgn * 0.52;
      barnGroup.add(brace);
    }
    const hinge = new THREE.Mesh(register(new THREE.BoxGeometry(0.75, 0.12, 0.08)), ironMat);
    hinge.position.set(dx + (dx < 0 ? -0.45 : 0.45), baseH + 2.25, frontZ + 0.16);
    barnGroup.add(hinge);
  }

  // Upper Hayloft window with mullion cross + hoist beam & warm barn sconce lantern
  const loftWin = new THREE.Mesh(register(new THREE.BoxGeometry(1.95, 1.62, 0.16)), whiteTrimMat);
  loftWin.position.set(0, baseH + 4.95, frontZ);
  barnGroup.add(loftWin);
  const loftGlass = new THREE.Mesh(register(new THREE.BoxGeometry(1.56, 1.24, 0.18)), warmWindowMat);
  loftGlass.position.set(0, baseH + 4.95, frontZ + 0.02);
  barnGroup.add(loftGlass);
  const loftMullionV = new THREE.Mesh(register(new THREE.BoxGeometry(0.11, 1.32, 0.22)), whiteTrimMat);
  loftMullionV.position.set(0, baseH + 4.95, frontZ + 0.04);
  barnGroup.add(loftMullionV);
  const loftMullionH = new THREE.Mesh(register(new THREE.BoxGeometry(1.62, 0.11, 0.22)), whiteTrimMat);
  loftMullionH.position.set(0, baseH + 4.95, frontZ + 0.04);
  barnGroup.add(loftMullionH);
  const hoistBeam = new THREE.Mesh(register(new THREE.BoxGeometry(0.24, 0.24, 1.8)), whiteTrimMat);
  hoistBeam.position.set(0, baseH + 6.75, frontZ + 0.72);
  barnGroup.add(hoistBeam);
  const lanternHood = new THREE.Mesh(register(new THREE.ConeGeometry(0.24, 0.18, 10)), ironMat);
  lanternHood.position.set(0, baseH + 3.65, frontZ + 0.42);
  barnGroup.add(lanternHood);
  const lanternBulb = new THREE.Mesh(register(new THREE.SphereGeometry(0.13, 10, 8)), warmWindowMat);
  lanternBulb.position.set(0, baseH + 3.48, frontZ + 0.42);
  barnGroup.add(lanternBulb);

  // Side barn windows (left & right walls)
  for (const sx of [-1, 1]) {
    for (const wz of [-3.2, 0, 3.2]) {
      const wf = new THREE.Mesh(register(new THREE.BoxGeometry(0.16, 1.18, 1.05)), whiteTrimMat);
      wf.position.set(sx * (barnW * 0.5 + 0.05), baseH + 2.35, wz);
      barnGroup.add(wf);
      const wg = new THREE.Mesh(register(new THREE.BoxGeometry(0.2, 0.88, 0.78)), warmWindowMat);
      wg.position.set(sx * (barnW * 0.5 + 0.06), baseH + 2.35, wz);
      barnGroup.add(wg);
    }
  }

  // Rooftop Cupola & miniature weather vane
  const cupolaBase = new THREE.Mesh(register(new THREE.BoxGeometry(1.55, 1.1, 1.55)), barnWallMat);
  cupolaBase.position.set(0, baseH + 8.15, 0);
  barnGroup.add(cupolaBase);
  const cupolaTrim = new THREE.Mesh(register(new THREE.BoxGeometry(1.72, 0.14, 1.72)), whiteTrimMat);
  cupolaTrim.position.set(0, baseH + 8.72, 0);
  barnGroup.add(cupolaTrim);
  const cupolaRoof = new THREE.Mesh(register(new THREE.ConeGeometry(1.38, 1.05, 4)), barnRoofMat);
  cupolaRoof.rotation.y = Math.PI / 4;
  cupolaRoof.position.set(0, baseH + 9.25, 0);
  barnGroup.add(cupolaRoof);
  const vaneMast = new THREE.Mesh(register(new THREE.CylinderGeometry(0.04, 0.05, 0.9, 8)), ironMat);
  vaneMast.position.set(0, baseH + 10.1, 0);
  barnGroup.add(vaneMast);

  const barnY = groundHeightAt(FARMSTEAD_LAYOUT.barnPos.x, FARMSTEAD_LAYOUT.barnPos.z);
  barnGroup.position.set(FARMSTEAD_LAYOUT.barnPos.x, barnY, FARMSTEAD_LAYOUT.barnPos.z);
  barnGroup.rotation.y = FARMSTEAD_LAYOUT.barnPos.rotY;
  enableShadows(barnGroup);
  group.add(barnGroup);

  // =========================================================================
  // 7. HERO LANDMARK B: TALL GALVANIZED HARVEST SILO
  // =========================================================================
  const siloGroup = new THREE.Group();
  const siloBase = new THREE.Mesh(register(new THREE.CylinderGeometry(2.35, 2.52, 2.0, 24)), stoneFoundMat);
  siloBase.position.y = -0.35;
  siloGroup.add(siloBase);

  const siloCyl = new THREE.Mesh(register(new THREE.CylinderGeometry(2.15, 2.15, 11.4, 28)), siloSteelMat);
  siloCyl.position.y = 6.35;
  siloGroup.add(siloCyl);

  // Horizontal tension hoops wrapping the silo
  for (let i = 0; i < 8; i++) {
    const hoop = new THREE.Mesh(register(new THREE.TorusGeometry(2.18, 0.055, 8, 28)), siloDarkMat);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = 1.4 + i * 1.4;
    siloGroup.add(hoop);
  }
  // Exterior grain chute & ladder safety cage rungs
  const chute = new THREE.Mesh(register(new THREE.BoxGeometry(0.75, 10.6, 0.65)), siloDarkMat);
  chute.position.set(-1.92, 6.2, 1.05);
  chute.rotation.y = -0.5;
  siloGroup.add(chute);
  const cageHoopGeo = register(new THREE.TorusGeometry(0.42, 0.03, 6, 14));
  for (let c = 0; c < 6; c++) {
    const ch = new THREE.Mesh(cageHoopGeo, ironMat);
    ch.rotation.x = Math.PI / 2;
    ch.position.set(-2.24, 2.2 + c * 1.55, 1.32);
    siloGroup.add(ch);
  }

  // Hemispherical stainless dome cap
  const siloDome = new THREE.Mesh(
    register(new THREE.SphereGeometry(2.18, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.52)),
    register(new THREE.MeshStandardMaterial({ color: 0xd8e1e6, roughness: 0.24, metalness: 0.85 })),
  );
  siloDome.position.y = 12.0;
  siloGroup.add(siloDome);
  const siloSpire = new THREE.Mesh(register(new THREE.CylinderGeometry(0.05, 0.14, 1.1, 10)), ironMat);
  siloSpire.position.y = 14.4;
  siloGroup.add(siloSpire);

  const siloY = groundHeightAt(FARMSTEAD_LAYOUT.siloPos.x, FARMSTEAD_LAYOUT.siloPos.z);
  siloGroup.position.set(FARMSTEAD_LAYOUT.siloPos.x, siloY, FARMSTEAD_LAYOUT.siloPos.z);
  enableShadows(siloGroup);
  group.add(siloGroup);

  // =========================================================================
  // 8. HERO LANDMARK C: SPINNING 12-BLADE FARM WINDMILL
  // =========================================================================
  const windmillGroup = new THREE.Group();
  const wmH = 12.6;
  const botSpread = 1.95;
  const topSpread = 0.42;

  // 4 tapered lattice corner steel legs + concrete footings
  for (let i = 0; i < 4; i++) {
    const sx = i < 2 ? -1 : 1;
    const sz = i % 2 === 0 ? -1 : 1;
    const foot = new THREE.Mesh(register(new THREE.BoxGeometry(0.65, 1.2, 0.65)), stoneFoundMat);
    foot.position.set(sx * botSpread, -0.35, sz * botSpread);
    windmillGroup.add(foot);

    const p0 = new THREE.Vector3(sx * botSpread, 0, sz * botSpread);
    const p1 = new THREE.Vector3(sx * topSpread, wmH, sz * topSpread);
    const legGeo = register(new THREE.TubeGeometry(new THREE.LineCurve3(p0, p1), 2, 0.085, 6, false));
    windmillGroup.add(new THREE.Mesh(legGeo, siloDarkMat));
  }

  // Horizontal lattice rings + diagonal X-bracing for authentic steel truss feel
  const xBraceGeo = register(new THREE.CylinderGeometry(0.03, 0.03, 1, 5));
  const addBar = (pA: THREE.Vector3, pB: THREE.Vector3, radius: number) => {
    const dir = new THREE.Vector3().subVectors(pB, pA);
    const len = dir.length();
    const m = new THREE.Mesh(xBraceGeo, siloDarkMat);
    m.scale.set(radius / 0.03, len, radius / 0.03);
    m.position.copy(pA).addScaledVector(dir, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    windmillGroup.add(m);
  };

  const levelSpreads: Array<{ y: number; sp: number }> = [{ y: 0, sp: botSpread }];
  for (let lvl = 1; lvl <= 4; lvl++) {
    const f = lvl / 5;
    const y = f * wmH;
    const sp = botSpread + (topSpread - botSpread) * f;
    levelSpreads.push({ y, sp });
    const ringPts = [
      new THREE.Vector3(-sp, y, -sp),
      new THREE.Vector3(sp, y, -sp),
      new THREE.Vector3(sp, y, sp),
      new THREE.Vector3(-sp, y, sp),
      new THREE.Vector3(-sp, y, -sp),
    ];
    for (let s = 0; s < 4; s++) {
      addBar(ringPts[s], ringPts[s + 1], 0.05);
    }
  }
  levelSpreads.push({ y: wmH, sp: topSpread });
  for (let lvl = 0; lvl < levelSpreads.length - 1; lvl++) {
    const a = levelSpreads[lvl];
    const b = levelSpreads[lvl + 1];
    // Front & back X braces
    for (const sz of [-1, 1]) {
      addBar(new THREE.Vector3(-a.sp, a.y, sz * a.sp), new THREE.Vector3(b.sp, b.y, sz * b.sp), 0.032);
      addBar(new THREE.Vector3(a.sp, a.y, sz * a.sp), new THREE.Vector3(-b.sp, b.y, sz * b.sp), 0.032);
    }
  }

  // Wooden maintenance deck & gearbox head
  const wmDeck = new THREE.Mesh(register(new THREE.BoxGeometry(1.65, 0.16, 1.65)), timberMat);
  wmDeck.position.y = wmH - 0.85;
  windmillGroup.add(wmDeck);

  const wmHead = new THREE.Mesh(register(new THREE.BoxGeometry(1.05, 0.8, 1.45)), siloSteelMat);
  wmHead.position.y = wmH + 0.25;
  windmillGroup.add(wmHead);

  // Tail vane
  const tailArm = new THREE.Mesh(register(new THREE.BoxGeometry(0.14, 0.14, 2.9)), siloDarkMat);
  tailArm.position.set(0, wmH + 0.25, -1.9);
  windmillGroup.add(tailArm);
  const tailFin = new THREE.Mesh(register(new THREE.BoxGeometry(0.08, 1.38, 1.7)), barnRedAccent);
  tailFin.position.set(0, wmH + 0.35, -3.2);
  windmillGroup.add(tailFin);

  // Spinning 12-blade steel rotor wheel with barn-red accents
  const rotorGroup = new THREE.Group();
  rotorGroup.position.set(0, wmH + 0.25, 1.02);
  const hub = new THREE.Mesh(register(new THREE.CylinderGeometry(0.36, 0.4, 0.48, 14)), ironMat);
  hub.rotation.x = Math.PI / 2;
  rotorGroup.add(hub);
  const rimOuter = new THREE.Mesh(register(new THREE.TorusGeometry(2.95, 0.065, 8, 32)), siloSteelMat);
  rotorGroup.add(rimOuter);
  const rimInner = new THREE.Mesh(register(new THREE.TorusGeometry(1.48, 0.045, 6, 28)), siloDarkMat);
  rotorGroup.add(rimInner);

  const bladeGeo = register(new THREE.BoxGeometry(0.52, 2.38, 0.05));
  for (let b = 0; b < 12; b++) {
    const ang = (b / 12) * Math.PI * 2;
    const pivot = new THREE.Group();
    pivot.rotation.z = ang;
    const blade = new THREE.Mesh(bladeGeo, b % 4 === 0 ? barnRedAccent : b % 2 === 0 ? whiteTrimMat : siloSteelMat);
    blade.position.set(0, 1.84, 0.04);
    blade.rotation.y = 0.34;
    pivot.add(blade);
    rotorGroup.add(pivot);
  }
  windmillGroup.add(rotorGroup);

  const wmY = groundHeightAt(FARMSTEAD_LAYOUT.windmillPos.x, FARMSTEAD_LAYOUT.windmillPos.z);
  windmillGroup.position.set(FARMSTEAD_LAYOUT.windmillPos.x, wmY, FARMSTEAD_LAYOUT.windmillPos.z);
  windmillGroup.rotation.y = 0.22;
  enableShadows(windmillGroup);
  group.add(windmillGroup);

  // =========================================================================
  // 9. EAST PACKING SHED (Rich Panoramic Orbit Craft!)
  // =========================================================================
  const shedGroup = new THREE.Group();
  const shedSlab = new THREE.Mesh(register(new THREE.BoxGeometry(6.8, 1.2, 4.8)), stoneFoundMat);
  shedSlab.position.y = -0.3;
  shedGroup.add(shedSlab);
  for (const px of [-2.85, 2.85]) {
    for (const pz of [-1.9, 1.9]) {
      const post = new THREE.Mesh(register(new THREE.BoxGeometry(0.28, 3.2, 0.28)), timberMat);
      post.position.set(px, 1.85, pz);
      shedGroup.add(post);
    }
  }
  const shedBackWall = new THREE.Mesh(register(new THREE.BoxGeometry(5.9, 2.9, 0.2)), barnWallMat);
  shedBackWall.position.set(0, 1.75, -1.9);
  shedGroup.add(shedBackWall);
  const shedRoof = new THREE.Mesh(register(new THREE.BoxGeometry(7.2, 0.22, 5.4)), barnRoofMat);
  shedRoof.position.set(0, 3.65, 0);
  shedRoof.rotation.x = 0.18;
  shedGroup.add(shedRoof);

  // Sorting bench & colorful crate stack inside shed
  const shedBench = new THREE.Mesh(register(new THREE.BoxGeometry(4.4, 0.14, 1.2)), timberMat);
  shedBench.position.set(0, 1.15, -0.5);
  shedGroup.add(shedBench);
  for (const cx of [-1.6, -0.4, 0.9]) {
    const cr = new THREE.Mesh(register(new THREE.BoxGeometry(0.95, 0.65, 0.78)), timberMat);
    cr.position.set(cx, 1.54, -0.5);
    shedGroup.add(cr);
  }
  const shedY = groundHeightAt(FARMSTEAD_LAYOUT.shedPos.x, FARMSTEAD_LAYOUT.shedPos.z);
  shedGroup.position.set(FARMSTEAD_LAYOUT.shedPos.x, shedY, FARMSTEAD_LAYOUT.shedPos.z);
  shedGroup.rotation.y = FARMSTEAD_LAYOUT.shedPos.rotY;
  enableShadows(shedGroup);
  group.add(shedGroup);

  // =========================================================================
  // 10. INSTANCED MULTI-LOBE APPLE ORCHARD TREES + HANGING 3D APPLES
  // =========================================================================
  const trees = generateOrchardPlacements();
  const trunkMat = register(new THREE.MeshStandardMaterial({ color: 0x4b311d, roughness: 0.94, metalness: 0.0 }));
  const leafMat = register(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: foliageTex.map,
      bumpMap: foliageTex.bumpMap,
      bumpScale: 0.22,
      roughness: 0.84,
      metalness: 0.0,
    }),
  );
  const orchardAppleMat = register(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.28,
      metalness: 0.05,
    }),
  );
  const shadowDiscMat = register(
    new THREE.MeshBasicMaterial({
      color: 0x162b10,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    }),
  );

  const trunkGeo = register(new THREE.CylinderGeometry(0.22, 0.44, 2.85, 8));
  trunkGeo.translate(0, 1.25, 0);
  const branchGeo = register(new THREE.CylinderGeometry(0.1, 0.19, 1.75, 6));
  branchGeo.translate(0, 0.82, 0);
  const foliageGeo = register(new THREE.IcosahedronGeometry(1.0, 2));
  const miniAppleGeo = register(new THREE.SphereGeometry(0.145, 8, 6));
  const shadowDiscGeo = register(new THREE.CircleGeometry(2.45, 16));
  shadowDiscGeo.rotateX(-Math.PI / 2);

  const trunkIM = new THREE.InstancedMesh(trunkGeo, trunkMat, trees.length);
  const branchIM = new THREE.InstancedMesh(branchGeo, trunkMat, trees.length * 2);
  const foliagePerTree = 6;
  const foliageIM = new THREE.InstancedMesh(foliageGeo, leafMat, trees.length * foliagePerTree);
  const shadowIM = new THREE.InstancedMesh(shadowDiscGeo, shadowDiscMat, trees.length);
  const appleTrees = trees.filter((t) => t.hasApples);
  const applesPerTree = 7;
  const appleIM = new THREE.InstancedMesh(
    miniAppleGeo,
    orchardAppleMat,
    Math.max(1, appleTrees.length * applesPerTree),
  );

  if (castShadows) {
    trunkIM.castShadow = true;
    trunkIM.receiveShadow = true;
    foliageIM.castShadow = true;
    foliageIM.receiveShadow = true;
  }

  const dummy = new THREE.Object3D();
  const baseGreen = new THREE.Color('#356620');
  const sunlitGreen = new THREE.Color('#64962c');
  const deepCanopy = new THREE.Color('#224518');
  const applePalette = [new THREE.Color('#cb221a'), new THREE.Color('#a61818'), new THREE.Color('#dc9d24')];

  const lobeOffsets: Array<[number, number, number, number, number, number]> = [
    [0.0, 3.65, 0.0, 2.02, 1.48, 2.02],
    [1.15, 3.22, 0.58, 1.44, 1.15, 1.38],
    [-1.08, 3.3, -0.45, 1.48, 1.2, 1.42],
    [0.34, 3.4, -1.08, 1.38, 1.12, 1.32],
    [-0.45, 4.42, 0.36, 1.3, 1.0, 1.26],
    [0.48, 4.2, -0.42, 1.18, 0.92, 1.14],
  ];

  const treeRng = createSeededRng(44991);
  let branchIdx = 0;
  let foliageIdx = 0;
  let appleIdx = 0;

  for (let i = 0; i < trees.length; i++) {
    const tr = trees[i];

    // Trunk
    dummy.position.set(tr.x, tr.y - 0.18, tr.z);
    dummy.rotation.set((treeRng() - 0.5) * 0.06, tr.rotY, (treeRng() - 0.5) * 0.06);
    dummy.scale.set(tr.scale, tr.scale, tr.scale);
    dummy.updateMatrix();
    trunkIM.setMatrixAt(i, dummy.matrix);

    // Contact shadow disc grounded just above terrain under each tree
    dummy.position.set(tr.x + 0.35, tr.y + 0.05, tr.z + 0.28);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(tr.scale * 1.05);
    dummy.updateMatrix();
    shadowIM.setMatrixAt(i, dummy.matrix);

    // 2 spreading wooden limbs
    for (let b = 0; b < 2; b++) {
      const bAng = tr.rotY + b * Math.PI + (treeRng() - 0.5) * 0.7;
      dummy.position.set(tr.x, tr.y + 1.85 * tr.scale, tr.z);
      dummy.rotation.set(Math.sin(bAng) * 0.58, bAng, Math.cos(bAng) * 0.58);
      dummy.scale.setScalar(tr.scale);
      dummy.updateMatrix();
      branchIM.setMatrixAt(branchIdx++, dummy.matrix);
    }

    // 6 billowing dappled foliage canopy lobes with per-instance color variation
    for (let l = 0; l < foliagePerTree; l++) {
      const [ox, oy, oz, sx, sy, sz] = lobeOffsets[l];
      const cosR = Math.cos(tr.rotY);
      const sinR = Math.sin(tr.rotY);
      const wx = tr.x + (ox * cosR - oz * sinR) * tr.scale;
      const wz = tr.z + (ox * sinR + oz * cosR) * tr.scale;
      const wy = tr.y + oy * tr.scale;

      dummy.position.set(wx, wy, wz);
      dummy.rotation.set(treeRng() * 0.5, treeRng() * Math.PI, treeRng() * 0.5);
      dummy.scale.set(sx * tr.scale, sy * tr.scale, sz * tr.scale);
      dummy.updateMatrix();
      foliageIM.setMatrixAt(foliageIdx, dummy.matrix);

      // Sunlit top lobes vs darker shaded lower lobes
      tmpCol.copy(l >= 4 ? sunlitGreen : l === 0 ? baseGreen : deepCanopy);
      tmpCol.lerp(sunlitGreen, Math.max(0, (oy - 3.2) * 0.36));
      tmpCol.offsetHSL(tr.hueShift, (treeRng() - 0.5) * 0.06, (treeRng() - 0.5) * 0.05);
      foliageIM.setColorAt(foliageIdx, tmpCol);
      foliageIdx++;
    }

    // Hanging 3D apples seated directly onto the surface of actual foliage lobes (never floating in mid-air)
    if (tr.hasApples) {
      const aCol = applePalette[tr.appleVariant % applePalette.length];
      const cosR = Math.cos(tr.rotY);
      const sinR = Math.sin(tr.rotY);
      for (let a = 0; a < applesPerTree; a++) {
        const lobe = lobeOffsets[(a + tr.appleVariant) % lobeOffsets.length];
        const [ox, oy, oz, sx, sy, sz] = lobe;
        const dirAng = treeRng() * Math.PI * 2;
        const elev = -0.35 + treeRng() * 0.65; // lower/side crown surface where real apples hang
        const cosE = Math.cos(elev);
        const lx = ox + Math.cos(dirAng) * cosE * sx * 0.88;
        const ly = oy + Math.sin(elev) * sy * 0.86;
        const lz = oz + Math.sin(dirAng) * cosE * sz * 0.88;
        const ax = tr.x + (lx * cosR - lz * sinR) * tr.scale;
        const az = tr.z + (lx * sinR + lz * cosR) * tr.scale;
        const ay = tr.y + ly * tr.scale;
        dummy.position.set(ax, ay, az);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(tr.scale * (0.85 + treeRng() * 0.25));
        dummy.updateMatrix();
        appleIM.setMatrixAt(appleIdx, dummy.matrix);
        appleIM.setColorAt(appleIdx, aCol);
        appleIdx++;
      }
    }
  }

  trunkIM.instanceMatrix.needsUpdate = true;
  shadowIM.instanceMatrix.needsUpdate = true;
  branchIM.instanceMatrix.needsUpdate = true;
  foliageIM.instanceMatrix.needsUpdate = true;
  if (foliageIM.instanceColor) foliageIM.instanceColor.needsUpdate = true;
  appleIM.count = appleIdx;
  appleIM.instanceMatrix.needsUpdate = true;
  if (appleIM.instanceColor) appleIM.instanceColor.needsUpdate = true;

  const foliagePivot = new THREE.Group();
  foliagePivot.add(foliageIM, appleIM);
  group.add(shadowIM, trunkIM, branchIM, foliagePivot);

  // =========================================================================
  // 11. EXTENDED SPLIT-RAIL FENCES, HAY BALES & HARVEST CRATES
  // =========================================================================
  const addFenceRun = (pts: Array<[number, number]>) => {
    const postGeo = register(new THREE.BoxGeometry(0.18, 1.45, 0.18));
    for (let i = 0; i < pts.length; i++) {
      const [px, pz] = pts[i];
      const py = groundHeightAt(px, pz);
      const post = new THREE.Mesh(postGeo, timberMat);
      post.position.set(px, py + 0.58, pz);
      if (castShadows) post.castShadow = true;
      group.add(post);

      if (i < pts.length - 1) {
        const [nx, nz] = pts[i + 1];
        const ny = groundHeightAt(nx, nz);
        const midX = (px + nx) * 0.5;
        const midZ = (pz + nz) * 0.5;
        const midY = (py + ny) * 0.5;
        const span = Math.hypot(nx - px, nz - pz);
        const yaw = Math.atan2(nx - px, nz - pz);
        const slope = Math.atan2(ny - py, span);
        for (const railH of [0.48, 0.96]) {
          const rail = new THREE.Mesh(register(new THREE.BoxGeometry(0.09, 0.12, span + 0.08)), timberMat);
          rail.position.set(midX, midY + railH, midZ);
          rail.rotation.order = 'YXZ';
          rail.rotation.y = yaw;
          rail.rotation.x = -slope;
          if (castShadows) rail.castShadow = true;
          group.add(rail);
        }
      }
    }
  };

  // Left curving yard fence seamlessly joined to the back fence left corner post (-12.5, -5.8)
  addFenceRun([
    [-12.5, -5.8],
    [-15.2, -5.8],
    [-15.8, -10.5],
    [-16.4, -15.2],
    [-17.2, -19.8],
  ]);
  // Right curved orchard edge fence seamlessly joined to the back fence right corner post (6.5, -5.8)
  addFenceRun([
    [6.5, -5.8],
    [9.4, -5.8],
    [12.8, -8.5],
    [14.8, -12.6],
    [15.4, -17.2],
  ]);
  // Dirt road right-side border fence posts
  const roadFencePts: Array<[number, number]> = [];
  for (let z = -7; z >= -23; z -= 4) {
    roadFencePts.push([roadCenterX(z) + 3.2, z]);
  }
  addFenceRun(roadFencePts);

  // Round Golden Hay Bales clustered near the barn and east packing shed
  const hayGeo = register(new THREE.CylinderGeometry(0.76, 0.76, 1.38, 18));
  hayGeo.rotateZ(Math.PI / 2);
  const twineGeo = register(new THREE.TorusGeometry(0.77, 0.025, 6, 18));
  const haySpots: Array<[number, number, number, number]> = [
    [-25.2, -23.5, 0.35, 0],
    [-26.2, -24.8, 0.62, 0],
    [-25.5, -24.1, 0.48, 1.32],
    [10.2, -20.8, -0.35, 0],
    [11.4, -19.9, 0.15, 0],
    [-16.0, -4.4, 0.52, 0],
  ];
  for (const [hx, hz, hyRot, lift] of haySpots) {
    const hg = new THREE.Group();
    const bale = new THREE.Mesh(hayGeo, hayMat);
    hg.add(bale);
    for (const tx of [-0.36, 0.36]) {
      const twine = new THREE.Mesh(twineGeo, timberMat);
      twine.rotation.y = Math.PI / 2;
      twine.position.x = tx;
      hg.add(twine);
    }
    const hy = groundHeightAt(hx, hz) + 0.74 + lift;
    hg.position.set(hx, hy, hz);
    hg.rotation.y = hyRot;
    enableShadows(hg);
    group.add(hg);
  }

  // Slatted wooden apple harvest crates overflowing with glossy red & golden apples
  const crateAppleGeo = register(new THREE.SphereGeometry(0.115, 8, 6));
  const crateInnerMat = register(new THREE.MeshStandardMaterial({ color: 0x352214, roughness: 0.96 }));
  const buildSlattedCrate = (vCol: number) => {
    const cg = new THREE.Group();
    const w = 1.24;
    const h = 0.72;
    const d = 0.92;
    // Recessed dark interior
    const inner = new THREE.Mesh(register(new THREE.BoxGeometry(w - 0.14, h - 0.08, d - 0.14)), crateInnerMat);
    inner.position.y = h * 0.5 - 0.02;
    cg.add(inner);
    // 4 corner posts
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const post = new THREE.Mesh(register(new THREE.BoxGeometry(0.11, h + 0.02, 0.11)), timberMat);
        post.position.set(sx * (w * 0.5 - 0.055), h * 0.5, sz * (d * 0.5 - 0.055));
        cg.add(post);
      }
    }
    // 3 horizontal side slats around all 4 sides
    for (const sy of [0.14, 0.36, 0.58]) {
      for (const sz of [-1, 1]) {
        const sFront = new THREE.Mesh(register(new THREE.BoxGeometry(w, 0.14, 0.05)), timberMat);
        sFront.position.set(0, sy, sz * (d * 0.5 - 0.02));
        cg.add(sFront);
      }
      for (const sx of [-1, 1]) {
        const sSide = new THREE.Mesh(register(new THREE.BoxGeometry(0.05, 0.14, d)), timberMat);
        sSide.position.set(sx * (w * 0.5 - 0.02), sy, 0);
        cg.add(sSide);
      }
    }
    // Glossy apple mound overflowing the crate top
    const aMat = register(new THREE.MeshStandardMaterial({ color: vCol, roughness: 0.25, metalness: 0.04 }));
    const aMat2 = register(new THREE.MeshStandardMaterial({ color: vCol === 0xc8261e ? 0xde9e2a : 0xc8261e, roughness: 0.28 }));
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 4; c++) {
        const ap = new THREE.Mesh(crateAppleGeo, (r + c) % 5 === 0 ? aMat2 : aMat);
        const mound = r === 1 && (c === 1 || c === 2) ? 0.1 : 0;
        ap.position.set(-0.36 + c * 0.24, 0.72 + mound + ((r + c) % 2) * 0.03, -0.24 + r * 0.24);
        cg.add(ap);
      }
    }
    return cg;
  };

  for (const [cx, cz, cyRot, vCol] of [
    [-14.2, 2.85, 0.25, 0xc8261e],
    [-15.3, 1.55, -0.18, 0xde9e2a],
    [8.2, -2.1, 0.42, 0xb8221b],
    [-6.6, -4.4, -0.28, 0xc8261e],
  ] as Array<[number, number, number, number]>) {
    const cg = buildSlattedCrate(vCol);
    cg.position.set(cx, groundHeightAt(cx, cz), cz);
    cg.rotation.y = cyRot;
    enableShadows(cg);
    group.add(cg);
  }

  // =========================================================================
  // 12. INSTANCED CROSSED-BLADE GRASS TUFTS (No Floating Single Cones!)
  // =========================================================================
  const grassBladeGeo = register(new THREE.PlaneGeometry(0.18, 0.52, 1, 2));
  const bPos = grassBladeGeo.attributes.position as THREE.BufferAttribute;
  for (let vi = 0; vi < bPos.count; vi++) {
    const y = bPos.getY(vi) + 0.26; // shift base to 0
    const t = Math.max(0, y / 0.52);
    bPos.setY(vi, y);
    bPos.setX(vi, bPos.getX(vi) * (1 - t * 0.85)); // natural tapered tip
    bPos.setZ(vi, t * t * 0.11); // subtle curve
  }
  grassBladeGeo.computeVertexNormals();

  const tuftCount = 340;
  const bladesPerTuft = 3;
  const grassMat = register(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      side: THREE.DoubleSide,
    }),
  );
  const grassIM = new THREE.InstancedMesh(grassBladeGeo, grassMat, tuftCount * bladesPerTuft);
  const gRng = createSeededRng(51903);
  let gi = 0;
  const gCols = [new THREE.Color('#3b6a25'), new THREE.Color('#52802e'), new THREE.Color('#2c521c')];

  for (let i = 0; i < tuftCount * 3 && gi < tuftCount; i++) {
    const rad = 4.6 + gRng() * 34;
    const ang = gRng() * Math.PI * 2;
    const gx = Math.cos(ang) * rad;
    const gz = Math.sin(ang) * rad;
    if (yardFlatness(gx, gz) > 0.8 && Math.hypot(gx, gz) > 5.0) continue;
    if (roadBlend(gx, gz) > 0.22) continue;
    const gy = groundHeightAt(gx, gz);
    const gs = 0.65 + gRng() * 0.95;
    const col = gCols[gi % gCols.length];
    const baseYaw = gRng() * Math.PI;
    for (let b = 0; b < bladesPerTuft; b++) {
      dummy.position.set(gx, gy - 0.03, gz);
      dummy.rotation.set(0.18 + (gRng() - 0.5) * 0.18, baseYaw + (b / bladesPerTuft) * Math.PI, 0);
      dummy.scale.set(gs, gs * (0.75 + gRng() * 0.55), gs);
      dummy.updateMatrix();
      const idx = gi * bladesPerTuft + b;
      grassIM.setMatrixAt(idx, dummy.matrix);
      grassIM.setColorAt(idx, col);
    }
    gi++;
  }
  grassIM.count = gi * bladesPerTuft;
  grassIM.instanceMatrix.needsUpdate = true;
  if (grassIM.instanceColor) grassIM.instanceColor.needsUpdate = true;
  group.add(grassIM);

  // =========================================================================
  // 13. ANIMATED 3D SOARING BIRDS (Dust/pollen particle cloud removed)
  // =========================================================================
  const birdMat = register(new THREE.MeshBasicMaterial({ color: 0x2a3338, side: THREE.DoubleSide }));
  const wingGeo = register(new THREE.PlaneGeometry(0.95, 0.26));
  const birds: Array<{
    grp: THREE.Group;
    wingL: THREE.Mesh;
    wingR: THREE.Mesh;
    radius: number;
    speed: number;
    phase: number;
    alt: number;
  }> = [];

  for (let i = 0; i < 7; i++) {
    const bg = new THREE.Group();
    const wL = new THREE.Mesh(wingGeo, birdMat);
    wL.position.x = -0.45;
    wL.rotation.x = Math.PI / 2;
    const wR = new THREE.Mesh(wingGeo, birdMat);
    wR.position.x = 0.45;
    wR.rotation.x = Math.PI / 2;
    bg.add(wL, wR);
    group.add(bg);
    birds.push({
      grp: bg,
      wingL: wL,
      wingR: wR,
      radius: 26 + i * 5.2,
      speed: 0.14 + (i % 3) * 0.035,
      phase: i * 1.15,
      alt: FARM_GROUND_Y + 23 + (i % 4) * 3.8,
    });
  }

  function update(t: number, dt: number) {
    // Windmill gentle steady rotation
    rotorGroup.rotation.z -= dt * 0.62;

    // Drifting clouds
    for (let i = 0; i < cloudItems.length; i++) {
      const c = cloudItems[i];
      c.grp.position.x = c.baseX + Math.sin(t * 0.035 * c.speed + i) * c.range;
    }

    // Soaring 3D birds
    for (let i = 0; i < birds.length; i++) {
      const b = birds[i];
      const ang = t * b.speed + b.phase;
      const bx = -8 + Math.cos(ang) * b.radius;
      const bz = -24 + Math.sin(ang) * (b.radius * 0.68);
      const by = b.alt + Math.sin(t * 0.9 + b.phase) * 0.9;
      b.grp.position.set(bx, by, bz);
      b.grp.rotation.y = -ang + Math.PI;
      const flap = Math.sin(t * 5.2 + b.phase * 2.1) * 0.42;
      b.wingL.rotation.z = flap;
      b.wingR.rotation.z = -flap;
    }
  }

  function dispose() {
    for (const d of disposables) d.dispose();
  }

  return { group, horizonColor, update, dispose };
}
