import * as THREE from 'three';
import {
  createAppleTextures,
  createBrushedMetalTexture,
  createConcretePadTexture,
  createConveyorBeltTexture,
  createHazardStripeTexture,
  createLabFloorTexture,
  createLiveMonitorTexture,
  createRadialAlphaFadeTexture,
  createRollerCylinderTexture,
  createSoftParticleTexture,
  createTimberWoodTexture,
} from './textures.ts';

export interface SharedMaterials {
  particleTex: THREE.CanvasTexture;
  steel: THREE.MeshStandardMaterial;
  darkSteel: THREE.MeshStandardMaterial;
  labBody: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  clearGlass: THREE.MeshStandardMaterial;
}

export function createSharedMaterials(anisotropy: number): SharedMaterials {
  const brushedTex = createBrushedMetalTexture(anisotropy);
  const particleTex = createSoftParticleTexture();
  return {
    particleTex,
    steel: new THREE.MeshStandardMaterial({
      color: 0xbac7cf,
      map: brushedTex,
      roughness: 0.28,
      metalness: 0.86,
    }),
    darkSteel: new THREE.MeshStandardMaterial({
      color: 0x202833,
      roughness: 0.4,
      metalness: 0.8,
    }),
    labBody: new THREE.MeshStandardMaterial({
      color: 0x121924,
      roughness: 0.5,
      metalness: 0.5,
    }),
    brass: new THREE.MeshStandardMaterial({
      color: 0xdab464,
      roughness: 0.26,
      metalness: 0.88,
    }),
    clearGlass: new THREE.MeshStandardMaterial({
      color: 0xd4f4ff,
      transparent: true,
      opacity: 0.24,
      roughness: 0.08,
      metalness: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  };
}

function createAppleBodyGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const steps = 26;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const theta = t * Math.PI;
    let r = Math.sin(theta);
    const shoulder = 1.0 + 0.14 * Math.sin(theta * 1.15 - 0.35) - 0.11 * Math.cos(theta);
    r = Math.pow(Math.max(0, r), 0.88) * 0.78 * shoulder;
    let y = -Math.cos(theta) * 0.74;
    if (t < 0.18) {
      const d = (0.18 - t) / 0.18;
      y += d * d * 0.17;
    }
    if (t > 0.8) {
      const d = (t - 0.8) / 0.2;
      y -= d * d * 0.24;
    }
    pts.push(new THREE.Vector2(Math.max(0.002, r), y));
  }

  const geom = new THREE.LatheGeometry(pts, 28);
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const rad = Math.hypot(x, z);
    if (rad > 0.02) {
      const angle = Math.atan2(z, x);
      const hNorm = Math.max(0, 1 - Math.abs(y) / 0.85);
      const lobe = 1.0 + 0.036 * Math.cos(5 * angle + 0.4) * hNorm + 0.018 * Math.sin(3 * angle);
      pos.setX(i, x * lobe);
      pos.setZ(i, z * lobe);
    }
  }
  geom.computeVertexNormals();
  return geom;
}

function createAppleStemGeometry(): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.5, 0),
    new THREE.Vector3(0.02, 0.68, 0.01),
    new THREE.Vector3(0.07, 0.84, 0.04),
    new THREE.Vector3(0.13, 0.94, 0.06),
  ]);
  return new THREE.TubeGeometry(curve, 10, 0.032, 6, false);
}

function createAppleLeafGeometry(): THREE.ShapeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(0.12, 0.08, 0.34, 0.12, 0.46, 0.0);
  shape.bezierCurveTo(0.32, -0.14, 0.12, -0.1, 0, 0);
  const geom = new THREE.ShapeGeometry(shape, 8);
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    pos.setZ(i, Math.sin((x / 0.46) * Math.PI) * 0.08 - x * x * 0.28 + Math.abs(y) * 0.32);
  }
  geom.computeVertexNormals();
  return geom;
}

export interface AppleMeshGroup extends THREE.Group {
  userData: {
    bodyMesh: THREE.Mesh;
    bodyMat: THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial;
    leafMesh: THREE.Mesh;
    isHero: boolean;
  };
}

export function createAppleFactory(anisotropy: number) {
  const bodyGeom = createAppleBodyGeometry();
  const stemGeom = createAppleStemGeometry();
  const leafGeom = createAppleLeafGeometry();
  const calyxGeom = new THREE.ConeGeometry(0.07, 0.08, 6);

  const variantColorTex = [0, 1, 2].map((v) => createAppleTextures(v, anisotropy));
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x4b331d, roughness: 0.88, metalness: 0.02 });
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0x5d9c3a,
    roughness: 0.46,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });

  const pileMats = variantColorTex.map(
    (tex) => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.28, metalness: 0.04 }),
  );

  function createApple(variant = 0, isHero = false, castShadows = true): AppleMeshGroup {
    const group = new THREE.Group() as AppleMeshGroup;
    const bodyMat = isHero
      ? new THREE.MeshPhysicalMaterial({
          map: variantColorTex[0],
          roughness: 0.24,
          metalness: 0.02,
          clearcoat: 0.55,
          clearcoatRoughness: 0.22,
          emissive: new THREE.Color(0x000000),
          emissiveIntensity: 0,
        })
      : pileMats[variant % pileMats.length];

    const body = new THREE.Mesh(bodyGeom, bodyMat);
    body.castShadow = isHero && castShadows;
    body.receiveShadow = isHero && castShadows;
    group.add(body);
    group.add(new THREE.Mesh(stemGeom, stemMat));

    const leaf = new THREE.Mesh(leafGeom, leafMat);
    leaf.position.set(0.05, 0.76, 0.02);
    leaf.rotation.set(-0.55, 0.4, 0.38);
    group.add(leaf);

    const calyx = new THREE.Mesh(calyxGeom, stemMat);
    calyx.position.y = -0.6;
    calyx.rotation.x = Math.PI;
    group.add(calyx);

    group.userData = { bodyMesh: body, bodyMat, leafMesh: leaf, isHero };
    return group;
  }

  function createPileInstancer(variants: number[]) {
    const count = variants.length;
    const varIndices: number[][] = [[], [], []];
    for (let i = 0; i < count; i++) {
      varIndices[variants[i] % 3].push(i);
    }

    const group = new THREE.Group();
    const bodyMeshes = varIndices.map((idxs, v) => {
      const im = new THREE.InstancedMesh(bodyGeom, pileMats[v], Math.max(1, idxs.length));
      im.count = idxs.length;
      im.frustumCulled = false;
      group.add(im);
      return im;
    });
    const localSlotOf = new Int32Array(count);
    const variantOf = new Int8Array(count);
    varIndices.forEach((idxs, v) => {
      idxs.forEach((globalIdx, localIdx) => {
        localSlotOf[globalIdx] = localIdx;
        variantOf[globalIdx] = v;
      });
    });

    const stemIm = new THREE.InstancedMesh(stemGeom, stemMat, count);
    const leafIm = new THREE.InstancedMesh(leafGeom, leafMat, count);
    const calyxIm = new THREE.InstancedMesh(calyxGeom, stemMat, count);
    stemIm.frustumCulled = false;
    leafIm.frustumCulled = false;
    calyxIm.frustumCulled = false;
    group.add(stemIm, leafIm, calyxIm);

    const leafLocal = new THREE.Matrix4().compose(
      new THREE.Vector3(0.05, 0.76, 0.02),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.55, 0.4, 0.38)),
      new THREE.Vector3(1, 1, 1),
    );
    const calyxLocal = new THREE.Matrix4().compose(
      new THREE.Vector3(0, -0.6, 0),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI, 0, 0)),
      new THREE.Vector3(1, 1, 1),
    );

    const tmpPos = new THREE.Vector3();
    const tmpQuat = new THREE.Quaternion();
    const tmpEuler = new THREE.Euler();
    const tmpScale = new THREE.Vector3();
    const tmpMat = new THREE.Matrix4();
    const tmpChildMat = new THREE.Matrix4();
    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);

    function setTransform(
      idx: number,
      x: number,
      y: number,
      z: number,
      rx: number,
      ry: number,
      rz: number,
      scale: number,
      visible: boolean,
    ) {
      const v = variantOf[idx];
      const li = localSlotOf[idx];
      if (!visible) {
        bodyMeshes[v].setMatrixAt(li, zeroMat);
        stemIm.setMatrixAt(idx, zeroMat);
        leafIm.setMatrixAt(idx, zeroMat);
        calyxIm.setMatrixAt(idx, zeroMat);
        return;
      }
      tmpPos.set(x, y, z);
      tmpEuler.set(rx, ry, rz);
      tmpQuat.setFromEuler(tmpEuler);
      tmpScale.setScalar(scale);
      tmpMat.compose(tmpPos, tmpQuat, tmpScale);

      bodyMeshes[v].setMatrixAt(li, tmpMat);
      stemIm.setMatrixAt(idx, tmpMat);
      tmpChildMat.multiplyMatrices(tmpMat, leafLocal);
      leafIm.setMatrixAt(idx, tmpChildMat);
      tmpChildMat.multiplyMatrices(tmpMat, calyxLocal);
      calyxIm.setMatrixAt(idx, tmpChildMat);
    }

    function commit() {
      for (const bm of bodyMeshes) bm.instanceMatrix.needsUpdate = true;
      stemIm.instanceMatrix.needsUpdate = true;
      leafIm.instanceMatrix.needsUpdate = true;
      calyxIm.instanceMatrix.needsUpdate = true;
    }

    return { group, setTransform, commit };
  }

  return { createApple, createPileInstancer, bodyGeom };
}

export function buildIndustrialFactory(
  materials: SharedMaterials,
  anisotropy: number,
  castShadows: boolean,
) {
  const group = new THREE.Group();
  const beltTex = createConveyorBeltTexture(anisotropy);
  const rollerTex = createRollerCylinderTexture(anisotropy);
  const hazardTex = createHazardStripeTexture(anisotropy);
  const scadaMonitor = createLiveMonitorTexture('factory');
  const concreteTex = createConcretePadTexture(anisotropy);
  const timberYardTex = createTimberWoodTexture(anisotropy);

  const hazardMat = new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.55, metalness: 0.15 });
  const paintedYellow = new THREE.MeshStandardMaterial({ color: 0xdfa02a, roughness: 0.4, metalness: 0.35 });
  const industrialChassis = new THREE.MeshStandardMaterial({ color: 0x242c2a, roughness: 0.48, metalness: 0.58 });
  const timberMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: timberYardTex.map,
    bumpMap: timberYardTex.bumpMap,
    bumpScale: 0.12,
    roughness: 0.86,
    metalness: 0.02,
  });
  const stonePadMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: concreteTex.map,
    bumpMap: concreteTex.bumpMap,
    bumpScale: 0.16,
    roughness: 0.88,
    metalness: 0.04,
  });
  const rollerMat = new THREE.MeshStandardMaterial({ map: rollerTex, roughness: 0.32, metalness: 0.82 });
  const rubberCleatMat = new THREE.MeshStandardMaterial({ color: 0x22272b, roughness: 0.82, metalness: 0.08 });
  const amberBeaconMat = new THREE.MeshStandardMaterial({
    color: 0xffae2b,
    emissive: 0xff8c12,
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });

  // Note: No floating RingGeometry ground disc here — continuous 3D rolling orchard terrain sits at y = 26.8!

  // Compact textured brushed-concrete foundation pad clear of the circular borehole collar (outer r = 4.04)
  const pad = new THREE.Mesh(new THREE.BoxGeometry(9.65, 0.18, 4.0), stonePadMat);
  pad.position.set(-9.05, 26.89, 0);
  pad.receiveShadow = castShadows;
  group.add(pad);

  // Subtle steel curbing apron around pad edge (ends at x = -4.125, outside collar outer lip -4.04)
  const padCurb = new THREE.Mesh(new THREE.BoxGeometry(9.85, 0.12, 4.2), materials.darkSteel);
  padCurb.position.set(-9.05, 26.83, 0);
  padCurb.receiveShadow = castShadows;
  group.add(padCurb);

  // Stone & Steel Underground Borehole Well Collar surrounding the funnel pit mouth
  const wellCollar = new THREE.Mesh(new THREE.TorusGeometry(3.76, 0.28, 12, 40), stonePadMat);
  wellCollar.rotation.x = Math.PI / 2;
  wellCollar.position.y = 26.92;
  wellCollar.receiveShadow = castShadows;
  wellCollar.castShadow = castShadows;
  group.add(wellCollar);

  const pitHazard = new THREE.Mesh(new THREE.CylinderGeometry(3.58, 3.62, 0.24, 32, 1, true), hazardMat);
  pitHazard.position.y = 26.98;
  group.add(pitHazard);

  // Recessed steel reinforcement ribs inside the borehole throat for architectural depth
  const throatMat = new THREE.MeshStandardMaterial({
    color: 0x1b2229,
    roughness: 0.65,
    metalness: 0.55,
    side: THREE.BackSide,
  });
  const throatWall = new THREE.Mesh(new THREE.CylinderGeometry(3.48, 3.48, 2.2, 32, 1, true), throatMat);
  throatWall.position.y = 25.85;
  group.add(throatWall);
  for (const ry of [26.45, 25.75, 25.05]) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(3.44, 0.06, 8, 36), materials.darkSteel);
    rib.rotation.x = Math.PI / 2;
    rib.position.y = ry;
    group.add(rib);
  }

  // Warm Natural Timber Fence Posts framing back edge of sorting pad
  for (let i = 0; i < 6; i++) {
    const fx = -12.5 + i * 3.8;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.55, 0.2), timberMat);
    post.position.set(fx, 27.55, -5.8);
    post.castShadow = castShadows;
    group.add(post);
  }
  for (const fy of [27.35, 27.95]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(19.6, 0.14, 0.09), timberMat);
    rail.position.set(-3.0, fy, -5.8);
    rail.castShadow = castShadows;
    group.add(rail);
  }

  // Industrial Conveyor Belt Machine
  const conveyorGroup = new THREE.Group();
  const beltSpan = 9.8;
  const tailX = -12.0;
  const headX = -2.2;
  const beltMidX = (tailX + headX) / 2;
  const beltY = 31.72;
  const drumRadius = 0.34;
  const beltWidth = 2.18;

  const beltMat = new THREE.MeshStandardMaterial({ map: beltTex, roughness: 0.74, metalness: 0.08 });
  const topBelt = new THREE.Mesh(new THREE.BoxGeometry(beltSpan, 0.08, beltWidth), beltMat);
  topBelt.position.set(beltMidX, beltY + drumRadius, 0);
  topBelt.receiveShadow = castShadows;
  topBelt.castShadow = castShadows;
  conveyorGroup.add(topBelt);

  const bottomBelt = new THREE.Mesh(new THREE.BoxGeometry(beltSpan, 0.07, beltWidth), beltMat);
  bottomBelt.position.set(beltMidX, beltY - drumRadius, 0);
  conveyorGroup.add(bottomBelt);

  const headWrap = new THREE.Mesh(
    new THREE.CylinderGeometry(drumRadius + 0.035, drumRadius + 0.035, beltWidth, 20, 1, true, 0, Math.PI),
    beltMat,
  );
  headWrap.rotation.x = Math.PI / 2;
  headWrap.position.set(headX, beltY, 0);
  conveyorGroup.add(headWrap);

  const tailWrap = new THREE.Mesh(
    new THREE.CylinderGeometry(drumRadius + 0.035, drumRadius + 0.035, beltWidth, 20, 1, true, Math.PI, Math.PI),
    beltMat,
  );
  tailWrap.rotation.x = Math.PI / 2;
  tailWrap.position.set(tailX, beltY, 0);
  conveyorGroup.add(tailWrap);

  const beltCleats: Array<{ mesh: THREE.Mesh; offset: number }> = [];
  const cleatGeom = new THREE.BoxGeometry(0.085, 0.055, beltWidth - 0.14);
  for (let i = 0; i < 18; i++) {
    const cleat = new THREE.Mesh(cleatGeom, rubberCleatMat);
    conveyorGroup.add(cleat);
    beltCleats.push({ mesh: cleat, offset: i / 18 });
  }

  const spinningCylinders: Array<{ mesh: THREE.Mesh; speed: number }> = [];
  const drumGeom = new THREE.CylinderGeometry(drumRadius, drumRadius, beltWidth + 0.12, 22);
  const axleGeom = new THREE.CylinderGeometry(0.095, 0.095, beltWidth + 0.72, 12);
  for (const dx of [tailX, headX]) {
    const drum = new THREE.Mesh(drumGeom, rollerMat);
    drum.rotation.x = Math.PI / 2;
    drum.position.set(dx, beltY, 0);
    conveyorGroup.add(drum);
    spinningCylinders.push({ mesh: drum, speed: 3.6 });

    const axle = new THREE.Mesh(axleGeom, materials.steel);
    axle.rotation.x = Math.PI / 2;
    axle.position.set(dx, beltY, 0);
    conveyorGroup.add(axle);

    for (const bz of [-1.32, 1.32]) {
      const bearing = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.18), industrialChassis);
      bearing.position.set(dx, beltY, bz);
      conveyorGroup.add(bearing);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.22, 12), materials.brass);
      cap.rotation.x = Math.PI / 2;
      cap.position.set(dx, beltY, bz);
      conveyorGroup.add(cap);
    }
  }

  const idlerGeom = new THREE.CylinderGeometry(0.16, 0.16, beltWidth + 0.14, 16);
  for (let i = 1; i <= 7; i++) {
    const rx = tailX + (i / 8) * beltSpan;
    const idler = new THREE.Mesh(idlerGeom, rollerMat);
    idler.rotation.x = Math.PI / 2;
    idler.position.set(rx, beltY - 0.16, 0);
    conveyorGroup.add(idler);
    spinningCylinders.push({ mesh: idler, speed: 7.2 });
  }

  const railTubeGeom = new THREE.CylinderGeometry(0.032, 0.032, beltSpan + 0.3, 8);
  const stanGeom = new THREE.CylinderGeometry(0.034, 0.04, 0.64, 8);
  for (const sz of [-1.2, 1.2]) {
    const sideBeam = new THREE.Mesh(new THREE.BoxGeometry(beltSpan + 0.55, 0.52, 0.14), industrialChassis);
    sideBeam.position.set(beltMidX, beltY - 0.04, sz);
    sideBeam.castShadow = castShadows;
    conveyorGroup.add(sideBeam);

    const topFlange = new THREE.Mesh(new THREE.BoxGeometry(beltSpan + 0.55, 0.06, 0.2), materials.steel);
    topFlange.position.set(beltMidX, beltY + 0.24, sz);
    conveyorGroup.add(topFlange);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(beltSpan - 0.6, 0.11, 0.03), hazardMat);
    trim.position.set(beltMidX, beltY - 0.04, sz + Math.sign(sz) * 0.075);
    conveyorGroup.add(trim);

    for (const gy of [beltY + 0.6, beltY + 0.84]) {
      const railTube = new THREE.Mesh(railTubeGeom, materials.steel);
      railTube.rotation.z = Math.PI / 2;
      railTube.position.set(beltMidX, gy, sz * 0.96);
      conveyorGroup.add(railTube);
    }
    for (let p = 0; p < 5; p++) {
      const px = tailX + 0.5 + (p / 4) * (beltSpan - 1.0);
      const stanchion = new THREE.Mesh(stanGeom, materials.darkSteel);
      stanchion.position.set(px, beltY + 0.55, sz);
      conveyorGroup.add(stanchion);
    }
  }

  // 3-Phase Ribbed Drive Motor + Yellow Gearbox
  const gearbox = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 0.44), paintedYellow);
  gearbox.position.set(headX, beltY, 1.56);
  conveyorGroup.add(gearbox);
  const motorBody = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.9, 14), industrialChassis);
  motorBody.rotation.z = Math.PI / 2;
  motorBody.position.set(headX - 0.56, beltY - 0.04, 1.78);
  conveyorGroup.add(motorBody);
  for (let f = -2; f <= 2; f++) {
    const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 14), materials.steel);
    fin.rotation.z = Math.PI / 2;
    fin.position.set(headX - 0.56 + f * 0.14, beltY - 0.04, 1.78);
    conveyorGroup.add(fin);
  }

  // Braced H-Frame Support Legs anchored cleanly on the stone pad (all outside the borehole pit collar)
  const legGeom = new THREE.BoxGeometry(0.22, 4.75, 0.22);
  const footGeom = new THREE.BoxGeometry(0.46, 0.08, 0.46);
  for (const lx of [-11.4, -7.9, -4.55]) {
    for (const lz of [-1.16, 1.16]) {
      const leg = new THREE.Mesh(legGeom, industrialChassis);
      leg.position.set(lx, 29.18, lz);
      leg.castShadow = castShadows;
      conveyorGroup.add(leg);
      const foot = new THREE.Mesh(footGeom, materials.steel);
      foot.position.set(lx, 26.98, lz);
      conveyorGroup.add(foot);
    }
    const cross = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 2.32), industrialChassis);
    cross.position.set(lx, 28.4, 0);
    conveyorGroup.add(cross);
  }
  // Angled steel knee-braces supporting the cantilevered conveyor head overhanging the borehole lip
  for (const lz of [-1.16, 1.16]) {
    const braceStart = new THREE.Vector3(-4.55, 29.75, lz);
    const braceEnd = new THREE.Vector3(-2.55, 31.46, lz);
    const braceLen = braceStart.distanceTo(braceEnd);
    const brace = new THREE.Mesh(new THREE.BoxGeometry(braceLen, 0.16, 0.14), industrialChassis);
    brace.position.copy(braceStart).add(braceEnd).multiplyScalar(0.5);
    brace.rotation.z = Math.atan2(braceEnd.y - braceStart.y, braceEnd.x - braceStart.x);
    brace.castShadow = castShadows;
    conveyorGroup.add(brace);
  }

  const chuteLip = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.1, 2.28), materials.steel);
  chuteLip.position.set(-1.68, 31.52, 0);
  chuteLip.rotation.z = -0.46;
  conveyorGroup.add(chuteLip);

  // Compact Optical Vision Pre-Scanner Hood
  const gateGroup = new THREE.Group();
  gateGroup.position.set(-5.8, beltY + drumRadius, 0);
  const hoodArchL = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.88, 0.18), industrialChassis);
  hoodArchL.position.set(0, 0.9, 1.28);
  hoodArchL.castShadow = castShadows;
  gateGroup.add(hoodArchL);
  const hoodArchR = hoodArchL.clone();
  hoodArchR.position.z = -1.28;
  gateGroup.add(hoodArchR);
  const hoodRoof = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.4, 2.8), industrialChassis);
  hoodRoof.position.set(0, 1.9, 0);
  hoodRoof.castShadow = castShadows;
  gateGroup.add(hoodRoof);
  const hoodTrim = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.1, 2.84), paintedYellow);
  hoodTrim.position.set(0, 1.68, 0);
  gateGroup.add(hoodTrim);

  const preScanMat = new THREE.MeshBasicMaterial({
    color: 0xc9f480,
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const preScanBeam = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 1.72), preScanMat);
  preScanBeam.rotation.y = Math.PI / 2;
  preScanBeam.position.set(0, 0.9, 0);
  gateGroup.add(preScanBeam);
  conveyorGroup.add(gateGroup);

  // Harvest Silo Feeder with domed roof, tapered discharge funnel & 4 grounded support legs
  const siloX = -11.9;
  const feederSilo = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.06, 3.1, 20), materials.steel);
  feederSilo.position.set(siloX, 35.85, 0);
  feederSilo.castShadow = castShadows;
  conveyorGroup.add(feederSilo);

  const siloRoof = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 1.28, 0.56, 20), materials.darkSteel);
  siloRoof.position.set(siloX, 37.67, 0);
  siloRoof.castShadow = castShadows;
  conveyorGroup.add(siloRoof);

  const siloBand = new THREE.Mesh(new THREE.CylinderGeometry(1.13, 1.09, 0.34, 20), hazardMat);
  siloBand.position.set(siloX, 34.68, 0);
  conveyorGroup.add(siloBand);

  const siloFunnel = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 0.52, 1.22, 18), industrialChassis);
  siloFunnel.position.set(siloX, 33.7, 0);
  siloFunnel.castShadow = castShadows;
  conveyorGroup.add(siloFunnel);

  const siloLegGeo = new THREE.BoxGeometry(0.16, 7.52, 0.16);
  const siloFootGeo = new THREE.BoxGeometry(0.36, 0.08, 0.36);
  for (const sx of [siloX - 1.15, siloX + 1.15]) {
    for (const sz of [-1.48, 1.48]) {
      const sLeg = new THREE.Mesh(siloLegGeo, industrialChassis);
      sLeg.position.set(sx, 30.74, sz);
      sLeg.castShadow = castShadows;
      conveyorGroup.add(sLeg);
      const sFoot = new THREE.Mesh(siloFootGeo, materials.steel);
      sFoot.position.set(sx, 26.98, sz);
      conveyorGroup.add(sFoot);
    }
    const sideTie = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 3.04), industrialChassis);
    sideTie.position.set(sx, 34.42, 0);
    conveyorGroup.add(sideTie);
  }
  for (const sz of [-1.48, 1.48]) {
    const frontTie = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.18, 0.14), industrialChassis);
    frontTie.position.set(siloX, 34.42, sz);
    conveyorGroup.add(frontTie);
    const lowTie = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.14, 0.12), industrialChassis);
    lowTie.position.set(siloX, 28.4, sz);
    conveyorGroup.add(lowTie);
  }

  group.add(conveyorGroup);

  // Glass Hopper Funnel
  const funnelGlassMat = new THREE.MeshStandardMaterial({
    color: 0xeef9f4,
    transparent: true,
    opacity: 0.26,
    roughness: 0.1,
    metalness: 0.12,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const funnelCone = new THREE.Mesh(new THREE.CylinderGeometry(3.45, 1.15, 3.5, 28, 1, true), funnelGlassMat);
  funnelCone.position.y = 26.15;
  group.add(funnelCone);

  const hopperWall = new THREE.Mesh(new THREE.CylinderGeometry(3.48, 3.48, 3.4, 28, 1, true), funnelGlassMat);
  hopperWall.position.y = 29.6;
  group.add(hopperWall);

  const upperCollar = new THREE.Mesh(new THREE.TorusGeometry(3.52, 0.15, 10, 36), industrialChassis);
  upperCollar.rotation.x = Math.PI / 2;
  upperCollar.position.y = 31.32;
  upperCollar.castShadow = castShadows;
  group.add(upperCollar);

  const midCollar = new THREE.Mesh(new THREE.TorusGeometry(3.54, 0.12, 10, 36), paintedYellow);
  midCollar.rotation.x = Math.PI / 2;
  midCollar.position.y = 27.9;
  group.add(midCollar);

  const neckCollar = new THREE.Mesh(new THREE.TorusGeometry(1.24, 0.15, 10, 28), materials.darkSteel);
  neckCollar.rotation.x = Math.PI / 2;
  neckCollar.position.y = 24.45;
  group.add(neckCollar);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    group.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(
          new THREE.LineCurve3(
            new THREE.Vector3(Math.cos(a) * 3.54, 31.32, Math.sin(a) * 3.54),
            new THREE.Vector3(Math.cos(a) * 3.54, 27.9, Math.sin(a) * 3.54),
          ),
          2,
          0.075,
          6,
          false,
        ),
        materials.steel,
      ),
    );
    group.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(
          new THREE.LineCurve3(
            new THREE.Vector3(Math.cos(a) * 3.52, 27.9, Math.sin(a) * 3.52),
            new THREE.Vector3(Math.cos(a) * 1.22, 24.45, Math.sin(a) * 1.22),
          ),
          2,
          0.075,
          6,
          false,
        ),
        materials.darkSteel,
      ),
    );
  }

  for (const bx of [-3.54, 3.54]) {
    const bStand = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 0.4, 8), industrialChassis);
    bStand.position.set(bx, 31.5, 0);
    group.add(bStand);
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.25, 10), amberBeaconMat);
    beacon.position.set(bx, 31.8, 0);
    group.add(beacon);
  }

  const funnelIrisGroup = new THREE.Group();
  funnelIrisGroup.position.y = 25.05;
  const funnelBlades: THREE.Group[] = [];
  for (let i = 0; i < 6; i++) {
    const pivot = new THREE.Group();
    const angle = (i / 6) * Math.PI * 2;
    pivot.position.set(Math.cos(angle) * 1.08, 0, Math.sin(angle) * 1.08);
    pivot.rotation.y = -angle;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.09, 0.68), materials.darkSteel);
    blade.position.set(-0.56, 0, 0.12);
    pivot.add(blade);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.04, 0.05), paintedYellow);
    edge.position.set(-0.56, 0.05, -0.2);
    pivot.add(edge);
    funnelIrisGroup.add(pivot);
    funnelBlades.push(pivot);
  }
  group.add(funnelIrisGroup);

  // Field Telemetry Kiosk + Stacked Wooden Harvest Crates
  const consoleGroup = new THREE.Group();
  consoleGroup.position.set(4.9, 26.8, -3.9);
  consoleGroup.rotation.y = -0.58;
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.7, 0.85), industrialChassis);
  cab.position.y = 1.35;
  cab.castShadow = castShadows;
  consoleGroup.add(cab);
  const scadaScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(1.95, 1.08),
    new THREE.MeshBasicMaterial({ map: scadaMonitor.tex }),
  );
  scadaScreen.position.set(0, 1.85, 0.45);
  consoleGroup.add(scadaScreen);
  group.add(consoleGroup);

  let lastScadaDraw = -1;
  let beltPhase = 0;
  function updateFactoryAnimations(t: number, dt: number, beltSpeedFactor = 1) {
    const sf = Math.max(0, Math.min(1, beltSpeedFactor));
    beltTex.offset.x -= dt * 1.48 * sf;
    beltPhase = (beltPhase + dt * 0.52 * sf) % 1;
    for (let i = 0; i < beltCleats.length; i++) {
      const c = beltCleats[i];
      const u = (beltPhase + c.offset) % 1;
      if (u < 0.5) c.mesh.position.set(tailX + u * 2 * beltSpan, beltY + drumRadius + 0.055, 0);
      else c.mesh.position.set(headX - (u - 0.5) * 2 * beltSpan, beltY - drumRadius - 0.055, 0);
    }
    for (let i = 0; i < spinningCylinders.length; i++) {
      spinningCylinders[i].mesh.rotation.y += dt * spinningCylinders[i].speed * sf;
    }

    if (sf > 0.02) {
      preScanBeam.position.x = Math.sin(t * 4.0) * 0.22 * sf;
      preScanMat.opacity = (0.2 + 0.15 * Math.abs(Math.sin(t * 5.0))) * sf;
      amberBeaconMat.emissiveIntensity = 1.0 + 0.9 * (0.5 + 0.5 * Math.sin(t * 5.8)) * sf;
    } else {
      preScanBeam.position.x = 0;
      preScanMat.opacity = 0;
      amberBeaconMat.emissiveIntensity = 0.25;
    }

    if (t - lastScadaDraw > 0.12) {
      lastScadaDraw = t;
      scadaMonitor.draw(t, sf > 0.02 ? '#c9f480' : '#7ef9d6');
    }
  }

  return { group, funnelBlades, updateFactoryAnimations };
}

export function buildUndergroundShaft(materials: SharedMaterials) {
  const group = new THREE.Group();

  // Continuous glass transport shaft spanning from the borehole iris (y = 25.0) straight to the lab entrance (y = 3.2)
  const shaftHeight = 21.8;
  const shaftCenterY = 14.1;

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, shaftHeight, 8), materials.darkSteel);
    rail.position.set(Math.cos(a) * 1.66, shaftCenterY, Math.sin(a) * 1.66);
    group.add(rail);
  }

  const glassTube = new THREE.Mesh(
    new THREE.CylinderGeometry(1.36, 1.36, shaftHeight, 24, 1, true),
    new THREE.MeshStandardMaterial({
      color: 0xb6e8f8,
      transparent: true,
      opacity: 0.14,
      roughness: 0.1,
      metalness: 0.15,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  glassTube.position.y = shaftCenterY;
  group.add(glassTube);

  const depthRings: Array<{ ring: THREE.Mesh; mat: THREE.MeshStandardMaterial; y: number }> = [];
  const portalDefs = [
    { y: 23.0, col: 0xd99b4e },
    { y: 18.0, col: 0x52e5ff },
    { y: 13.0, col: 0x52e5ff },
    { y: 8.0, col: 0x7ef9d6 },
    { y: 3.6, col: 0x7ef9d6 },
  ];
  portalDefs.forEach((pd) => {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(1.72, 0.11, 8, 28), materials.darkSteel);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = pd.y;
    group.add(collar);

    const ledMat = new THREE.MeshStandardMaterial({
      color: pd.col,
      emissive: pd.col,
      emissiveIntensity: 0.78,
      roughness: 0.25,
    });
    const ledRing = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.032, 8, 28), ledMat);
    ledRing.rotation.x = Math.PI / 2;
    ledRing.position.y = pd.y;
    group.add(ledRing);
    depthRings.push({ ring: ledRing, mat: ledMat, y: pd.y });
  });

  const airlockGroup = new THREE.Group();
  airlockGroup.position.y = 18.0;
  const airlockBlades: THREE.Group[] = [];
  for (let i = 0; i < 8; i++) {
    const pivot = new THREE.Group();
    const angle = (i / 8) * Math.PI * 2;
    pivot.position.set(Math.cos(angle) * 1.54, 0, Math.sin(angle) * 1.54);
    pivot.rotation.y = -angle;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.11, 0.6), materials.darkSteel);
    blade.position.set(-0.68, 0, 0.14);
    pivot.add(blade);
    const edge = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.035, 0.045),
      new THREE.MeshBasicMaterial({ color: 0x52e5ff }),
    );
    edge.position.set(-0.68, 0.055, -0.16);
    pivot.add(edge);
    airlockGroup.add(pivot);
    airlockBlades.push(pivot);
  }
  group.add(airlockGroup);

  return { group, airlockBlades, depthRings };
}

export function buildUndergroundLab(materials: SharedMaterials, anisotropy: number) {
  const group = new THREE.Group();
  const labMonitor = createLiveMonitorTexture('lab');
  const softEdgeAlpha = createRadialAlphaFadeTexture(0.36, 0.94);

  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x52e5ff,
    emissive: 0x52e5ff,
    emissiveIntensity: 1.35,
    roughness: 0.25,
    metalness: 0.12,
  });

  const floorTex = createLabFloorTexture(anisotropy);
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(10.5, 44),
    new THREE.MeshStandardMaterial({
      map: floorTex,
      alphaMap: softEdgeAlpha,
      transparent: true,
      roughness: 0.28,
      metalness: 0.25,
      depthWrite: true,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  [2.32, 3.85, 5.75].forEach((radius, i) => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius - 0.022, radius + 0.022, 48),
      i === 0
        ? accentMat
        : new THREE.MeshBasicMaterial({
            color: 0x264b6b,
            transparent: true,
            opacity: 0.45,
            side: THREE.DoubleSide,
          }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.012;
    group.add(ring);
  });

  const pedestalGroup = new THREE.Group();
  const pedBase = new THREE.Mesh(new THREE.CylinderGeometry(2.12, 2.46, 0.34, 32), materials.darkSteel);
  pedBase.position.y = 0.17;
  pedBase.receiveShadow = true;
  pedestalGroup.add(pedBase);

  const pedMid = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.88, 0.42, 32), materials.labBody);
  pedMid.position.y = 0.54;
  pedestalGroup.add(pedMid);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.54, 8), materials.steel);
    p.position.set(Math.cos(a) * 1.84, 0.42, Math.sin(a) * 1.84);
    p.rotation.z = Math.cos(a) * 0.25;
    p.rotation.x = -Math.sin(a) * 0.25;
    pedestalGroup.add(p);
  }

  const pedGlowRing = new THREE.Mesh(new THREE.TorusGeometry(1.54, 0.036, 10, 40), accentMat);
  pedGlowRing.rotation.x = Math.PI / 2;
  pedGlowRing.position.y = 0.77;
  pedestalGroup.add(pedGlowRing);

  const turntable = new THREE.Group();
  turntable.position.y = 0.82;
  const platen = new THREE.Mesh(new THREE.CylinderGeometry(1.36, 1.44, 0.12, 32), materials.steel);
  platen.receiveShadow = true;
  turntable.add(platen);
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const tick = new THREE.Mesh(
      new THREE.BoxGeometry(i % 5 === 0 ? 0.16 : 0.08, 0.015, 0.025),
      accentMat,
    );
    tick.position.set(Math.cos(a) * 1.2, 0.066, Math.sin(a) * 1.2);
    tick.rotation.y = -a;
    turntable.add(tick);
  }
  const opticalGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.92, 0.92, 0.03, 28),
    new THREE.MeshStandardMaterial({
      color: 0xbef2ff,
      transparent: true,
      opacity: 0.32,
      roughness: 0.1,
      metalness: 0.15,
    }),
  );
  opticalGlass.position.y = 0.066;
  turntable.add(opticalGlass);
  pedestalGroup.add(turntable);
  group.add(pedestalGroup);

  const chemBubbles: Array<{ mesh: THREE.Mesh; x: number; z: number; baseY: number; offset: number }> = [];
  const bioreactors: Array<{ collar: THREE.Mesh; offset: number }> = [];
  const centrifugeRotors: THREE.Group[] = [];

  const archMesh = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.18, 10, 36, Math.PI), materials.labBody);
  archMesh.position.set(0, 1.0, -5.8);
  group.add(archMesh);
  const archGlow = new THREE.Mesh(new THREE.TorusGeometry(4.38, 0.045, 8, 36, Math.PI), accentMat);
  archGlow.position.set(0, 1.0, -5.75);
  group.add(archGlow);

  const centerBench = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.05, 1.15), materials.darkSteel);
  centerBench.position.set(0, 0.525, -5.6);
  group.add(centerBench);

  const monFrame = new THREE.Mesh(new THREE.BoxGeometry(2.65, 1.52, 0.12), materials.darkSteel);
  monFrame.position.set(0, 2.85, -5.95);
  group.add(monFrame);
  const monScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(2.48, 1.36),
    new THREE.MeshBasicMaterial({ map: labMonitor.tex }),
  );
  monScreen.position.set(0, 2.85, -5.87);
  group.add(monScreen);

  const flaskDefs = [
    { x: -1.45, color: 0x38e8d6, r: 0.24 },
    { x: -0.92, color: 0xb57cff, r: 0.19 },
    { x: 1.35, color: 0xc9f480, r: 0.22 },
  ];
  flaskDefs.forEach((f, idx) => {
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(f.r, 14, 12), materials.clearGlass);
    bulb.position.set(f.x, 1.28, -5.5);
    group.add(bulb);
    const liq = new THREE.Mesh(
      new THREE.SphereGeometry(f.r * 0.84, 12, 10, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.65),
      new THREE.MeshStandardMaterial({
        color: f.color,
        emissive: f.color,
        emissiveIntensity: 0.85,
        transparent: true,
        opacity: 0.82,
      }),
    );
    liq.position.set(f.x, 1.26, -5.5);
    group.add(liq);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.32, 10), materials.clearGlass);
    neck.position.set(f.x, 1.28 + f.r + 0.12, -5.5);
    group.add(neck);

    const bub = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), new THREE.MeshBasicMaterial({ color: f.color }));
    group.add(bub);
    chemBubbles.push({ mesh: bub, x: f.x, z: -5.5, baseY: 1.15, offset: idx * 0.37 });
  });

  const condCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.45, 1.66, -5.5),
    new THREE.Vector3(-1.18, 2.02, -5.5),
    new THREE.Vector3(-0.92, 1.6, -5.5),
  ]);
  group.add(new THREE.Mesh(new THREE.TubeGeometry(condCurve, 14, 0.03, 6, false), materials.clearGlass));

  const centBase = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 0.28, 16), materials.steel);
  centBase.position.set(0.45, 1.2, -5.45);
  group.add(centBase);
  const centRotor = new THREE.Group();
  centRotor.position.set(0.45, 1.38, -5.45);
  for (let r = 0; r < 4; r++) {
    const ra = (r / 4) * Math.PI * 2;
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.04, 0.26, 8), accentMat);
    tube.position.set(Math.cos(ra) * 0.19, 0.04, Math.sin(ra) * 0.19);
    tube.rotation.z = Math.cos(ra) * 0.32;
    centRotor.add(tube);
  }
  group.add(centRotor);
  centrifugeRotors.push(centRotor);

  for (const side of [-1, 1]) {
    const gx = side * 4.45;
    const gz = -3.85;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.78, 0.42, 18), materials.darkSteel);
    base.position.set(gx, 0.21, gz);
    group.add(base);

    const glassCol = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 3.6, 18, 1, true), materials.clearGlass);
    glassCol.position.set(gx, 2.22, gz);
    group.add(glassCol);

    const liqColor = side < 0 ? 0x32e0f0 : 0x7ef9b0;
    const liqCol = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 3.05, 16),
      new THREE.MeshStandardMaterial({
        color: liqColor,
        emissive: liqColor,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.48,
      }),
    );
    liqCol.position.set(gx, 1.98, gz);
    group.add(liqCol);

    const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.56, 0.34, 18), materials.darkSteel);
    topCap.position.set(gx, 4.15, gz);
    group.add(topCap);

    const scanCollar = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.036, 8, 24), accentMat);
    scanCollar.rotation.x = Math.PI / 2;
    scanCollar.position.set(gx, 2.2, gz);
    group.add(scanCollar);
    bioreactors.push({ collar: scanCollar, offset: side * 1.1 });

    const pipeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(gx, 4.15, gz),
      new THREE.Vector3(gx * 0.85, 4.65, gz - 0.5),
      new THREE.Vector3(gx * 0.68, 0.3, gz - 1.2),
    ]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(pipeCurve, 14, 0.05, 6, false), materials.steel));
  }

  let lastMonDraw = -1;
  function updateLabBackgroundAnimations(t: number, dt: number, accentColor?: THREE.Color) {
    for (let i = 0; i < bioreactors.length; i++) {
      bioreactors[i].collar.position.y = 2.25 + Math.sin(t * 1.4 + bioreactors[i].offset) * 1.2;
    }
    for (let i = 0; i < centrifugeRotors.length; i++) centrifugeRotors[i].rotation.y += dt * 9.5;
    for (let i = 0; i < chemBubbles.length; i++) {
      const b = chemBubbles[i];
      const u = (t * 0.65 + b.offset) % 1;
      b.mesh.position.set(b.x + Math.sin(t * 4 + i) * 0.04, b.baseY + u * 0.42, b.z);
    }

    if (t - lastMonDraw > 0.12) {
      lastMonDraw = t;
      labMonitor.draw(t, accentColor ? '#' + accentColor.getHexString() : '#52e5ff');
    }
  }

  return { group, turntable, pedestalGroup, accentMat, updateLabBackgroundAnimations };
}
