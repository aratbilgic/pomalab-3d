import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { TRAINED_MODEL } from '../data/pomalabModel.ts';
import { FEATURE_META, MAX_STAGE, STAGES, fmt } from '../data/stages.ts';
import { predictDetailed, type DetailedPredictionResult } from '../lib/inference.ts';
import { APPLE_PHYS_CONST } from '../lib/applePhysics.ts';
import { generateHopperDomeSlots, type DomeSlot } from '../lib/appleDome.ts';
import { buildOrchardWorld } from './orchardWorld.ts';
import { createInstrumentManager } from './instruments.ts';
import {
  buildIndustrialFactory,
  buildUndergroundLab,
  buildUndergroundShaft,
  createAppleFactory,
  createSharedMaterials,
  type AppleMeshGroup,
} from './pomalabAssets.ts';

export interface HudSnapshot {
  stageIndex: number;
  scrollRatio: number;
  depthText: string;
  zoneText: string;
  theme: 'factory' | 'tunnel' | 'lab';
  accentHex: string;
  introStatus: string;
  descentPct: number;
  descentText: string;
  descentU: number;
}

export interface ControllerCallbacks {
  onHudUpdate: (snap: HudSnapshot) => void;
  onWebGLFailed: () => void;
  onAutoPlayChange?: (on: boolean) => void;
  onAutoSpinChange?: (spin: boolean) => void;
}

export interface PomalabController {
  scrollToStage: (index: number, instant?: boolean) => void;
  replayFactory: () => void;
  setAutoPlay: (on: boolean) => void;
  setPanelCollapsed: (collapsed: boolean) => void;
  setControlMode: (mode: 'apple' | 'camera') => void;
  setAutoSpin: (spin: boolean) => void;
  triggerBounce: () => void;
  resetAppleView: () => void;
  setLiveInputs: (inputs: Record<string, number>, activeInstrument?: string | null) => void;
  setActiveInstrument: (activeInstrument: string | null) => void;
  getLiveInputs: () => Record<string, number>;
  getLiveResult: () => DetailedPredictionResult;
  getStateSummary: () => {
    stageIndex: number;
    camYaw: number;
    camPitch: number;
    camPos: [number, number, number];
    scrollProgress: number;
    appleCountVisible: number;
    isSoftwareGl: boolean;
  };
  dispose: () => void;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

interface DomeApple {
  slot: DomeSlot;
  pileIdx: number;
  labScale: number;
  visible: boolean;
  phase: 'base' | 'waiting' | 'belt' | 'arc' | 'settled';
  spawnTime: number;
  beltX: number;
  laneZ: number;
  arcTime: number;
  arcDur: number;
  arcStartX: number;
  arcStartY: number;
  arcStartZ: number;
  arcPeakLift: number;
  landBounce: number;
  spinAxisX: number;
  spinAxisZ: number;
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
}

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return false;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || '');
    return /swiftshader|llvmpipe|software|mesa offscreen|basic render/i.test(name);
  } catch {
    return false;
  }
}

export function mountPomalabScene(
  mountEl: HTMLElement,
  callbacks: ControllerCallbacks,
): PomalabController | null {
  const isSoftwareGl = detectSoftwareGl();

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'default',
      preserveDrawingBuffer: false,
    });
  } catch {
    callbacks.onWebGLFailed();
    return null;
  }

  const canvas = renderer.domElement;
  canvas.style.display = 'block';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.setAttribute('aria-label', 'PomaLab 3D Elma Bahçesi ve Yeraltı Kimyasal Laboratuvar Sunumu');
  mountEl.innerHTML = '';
  mountEl.appendChild(canvas);

  const dpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.96;

  const anisotropy = isSoftwareGl ? 1 : renderer.capabilities.getMaxAnisotropy();

  let contextLost = false;
  const onCtxLost = (e: Event) => {
    e.preventDefault();
    contextLost = true;
  };
  const onCtxRestored = () => {
    contextLost = false;
    renderer.setSize(window.innerWidth, window.innerHeight);
  };
  canvas.addEventListener('webglcontextlost', onCtxLost, false);
  canvas.addEventListener('webglcontextrestored', onCtxRestored, false);

  const scene = new THREE.Scene();

  // Studio IBL reflections via RoomEnvironment + PMREMGenerator
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.42;
  pmrem.dispose();

  // Wide far plane (260) & slightly wider FOV (46) so sky dome, clouds, mountains & full landmarks read cleanly
  const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.1, 260);
  camera.position.set(-4.0, 32.3, 16.6);

  // =========================================================================
  // LIGHTING RIG: Crisp Golden Sunlit Daylight -> Earth Transition -> Chemical Lab
  // =========================================================================
  const hemiLight = new THREE.HemisphereLight(0xbce0ff, 0x3b5822, 0.62);
  scene.add(hemiLight);

  const factorySun = new THREE.DirectionalLight(0xffeed0, 2.55);
  factorySun.position.set(-18, 46, 14);
  factorySun.castShadow = !isSoftwareGl;
  factorySun.shadow.mapSize.set(1024, 1024);
  factorySun.shadow.bias = -0.0005;
  factorySun.shadow.normalBias = 0.04;
  factorySun.shadow.camera.near = 6;
  factorySun.shadow.camera.far = 96;
  factorySun.shadow.camera.left = -36;
  factorySun.shadow.camera.right = 30;
  factorySun.shadow.camera.top = 34;
  factorySun.shadow.camera.bottom = -24;
  factorySun.target.position.set(-6, 28, -10);
  scene.add(factorySun, factorySun.target);

  const factoryAmberFill = new THREE.PointLight(0xffe7b2, 0.42, 28, 1.4);
  factoryAmberFill.position.set(-6.5, 35.8, 6.2);
  scene.add(factoryAmberFill);

  const labKeySpot = new THREE.SpotLight(0xf2faff, 0.0, 26, Math.PI / 4, 0.55, 1.1);
  labKeySpot.position.set(2.5, 9.2, 4.5);
  labKeySpot.castShadow = false;
  labKeySpot.target.position.set(0, 1.5, 0);
  scene.add(labKeySpot, labKeySpot.target);

  const labRimLight = new THREE.PointLight(0x52e5ff, 0.0, 18, 1.4);
  labRimLight.position.set(-3.8, 3.8, -3.2);
  scene.add(labRimLight);

  const labUnderLight = new THREE.PointLight(0x52e5ff, 0.0, 9, 1.6);
  labUnderLight.position.set(0, 1.05, 0.35);
  scene.add(labUnderLight);

  const tunnelFollowLight = new THREE.PointLight(0x52e5ff, 0.0, 14, 1.3);
  tunnelFollowLight.position.set(0, 20, 1.0);
  scene.add(tunnelFollowLight);

  // =========================================================================
  // BUILD REAL-TIME 3D ORCHARD WORLD, FACTORY, SHAFT, LAB & INSTRUMENTS
  // =========================================================================
  const materials = createSharedMaterials(anisotropy);
  const appleFactory = createAppleFactory(anisotropy);
  const orchard = buildOrchardWorld(anisotropy, materials.particleTex, !isSoftwareGl);
  const factory = buildIndustrialFactory(materials, anisotropy, !isSoftwareGl);
  const shaft = buildUndergroundShaft(materials);
  const lab = buildUndergroundLab(materials, anisotropy);
  const instruments = createInstrumentManager(materials, TRAINED_MODEL);

  // Matched exponential atmospheric fog — light & crisp so farmstead colors remain rich
  const orchardFog = new THREE.FogExp2(orchard.horizonColor.getHex(), 0.0044);
  scene.fog = orchardFog;

  scene.add(orchard.group);
  scene.add(factory.group);
  scene.add(shaft.group);
  scene.add(lab.group);
  scene.add(instruments.root);

  // =========================================================================
  // FULL GLASS HOPPER & ROUNDED APPLE DOME (InstancedMesh: 6 draw calls total!)
  // =========================================================================
  const domeSlots = generateHopperDomeSlots();
  const pileSlots = domeSlots.slice(0, domeSlots.length - 1);
  const pileVariants = pileSlots.map((_, i) => i % 3);
  const pileInstancer = appleFactory.createPileInstancer(pileVariants);
  scene.add(pileInstancer.group);

  const heroMesh: AppleMeshGroup = appleFactory.createApple(0, true, !isSoftwareGl);
  scene.add(heroMesh);

  const domeApples: DomeApple[] = [];
  const BELT_SPEED = 6.8;
  const SPAWN_INTERVAL = 0.15;
  const BELT_TAIL_SPAWN_X = -11.35;
  const BELT_HEAD_LAUNCH_X = -2.0;

  let pourOrder = 0;
  for (let i = 0; i < domeSlots.length; i++) {
    const slot = domeSlots[i];
    const labScale = slot.isHero ? 0.96 : slot.scale;
    const spawnTime = slot.isBase ? 0 : pourOrder < 5 ? 0 : SPAWN_INTERVAL + (pourOrder - 5) * SPAWN_INTERVAL;
    const laneZ = slot.isBase ? 0 : pourOrder % 2 === 0 ? -0.38 : 0.38;
    if (!slot.isBase) pourOrder++;

    domeApples.push({
      slot,
      pileIdx: slot.isHero ? -1 : i,
      labScale,
      visible: slot.isBase,
      phase: slot.isBase ? 'base' : 'waiting',
      spawnTime,
      beltX: BELT_TAIL_SPAWN_X,
      laneZ,
      arcTime: 0,
      arcDur: 0.56,
      arcStartX: BELT_HEAD_LAUNCH_X,
      arcStartY: APPLE_PHYS_CONST.beltTopY + slot.beltHalfHeight,
      arcStartZ: laneZ,
      arcPeakLift: 1.15,
      landBounce: 0,
      spinAxisX: ((i * 29) % 100) / 100 - 0.5,
      spinAxisZ: ((i * 53) % 100) / 100 - 0.5,
      x: slot.x,
      y: slot.y,
      z: slot.z,
      rx: slot.rotX,
      ry: slot.rotY,
      rz: slot.rotZ,
    });
  }
  const heroApple = domeApples[domeApples.length - 1];
  let pileDirty = true;

  function syncAppleTransform(a: DomeApple) {
    if (a.slot.isHero) {
      heroMesh.visible = a.visible;
      heroMesh.position.set(a.x, a.y, a.z);
      heroMesh.rotation.set(a.rx, a.ry, a.rz);
    } else {
      pileInstancer.setTransform(a.pileIdx, a.x, a.y, a.z, a.rx, a.ry, a.rz, a.slot.scale, a.visible);
      pileDirty = true;
    }
  }

  const state = {
    targetProgress: 0,
    scrollProgress: 0,
    activeStageIndex: -1,
    factoryTimer: 0,
    autoPlay: false,
    panelCollapsed: false,
    themeDepth: 0,
    currentAccent: new THREE.Color(0x4c8c38),
    targetAccent: new THREE.Color(0x4c8c38),
    camPosCurr: new THREE.Vector3(-4.0, 32.3, 16.6),
    camTargetCurr: new THREE.Vector3(-3.0, 31.3, -2.5),
    controlMode: 'apple' as 'apple' | 'camera',
    appleAutoSpin: true,
    appleYaw: 0,
    applePitch: 0,
    appleBounceY: 0,
    appleBounceVel: 0,
    camYaw: 0,
    camPitch: 0,
    zoomDelta: 0,
    isDragging: false,
    dragRightBtn: false,
    lastPtr: { x: 0, y: 0 },
    keysDown: {} as Record<string, boolean>,
    liveInputs: { ...TRAINED_MODEL.examples.good },
    liveActiveInstrument: 'model' as string | null,
    liveResult: predictDetailed(TRAINED_MODEL, TRAINED_MODEL.examples.good),
    liveScanPulse: 0,
    pendingFactoryReset: false,
    hopperDelivered: false,
    hopperSettled: false,
    settledWaitTimer: 0,
    beltSpeedFactor: 1,
  };

  function setAutoPlayInternal(on: boolean) {
    if (state.autoPlay === on) return;
    state.autoPlay = on;
    callbacks.onAutoPlayChange?.(on);
  }

  function setAutoSpinInternal(spin: boolean) {
    if (state.appleAutoSpin === spin) return;
    state.appleAutoSpin = spin;
    callbacks.onAutoSpinChange?.(spin);
  }

  function resetFactoryPhysics() {
    state.factoryTimer = 0;
    state.pendingFactoryReset = false;
    state.hopperDelivered = false;
    state.hopperSettled = false;
    state.settledWaitTimer = 0;
    state.beltSpeedFactor = 1;
    heroMesh.scale.setScalar(heroApple.slot.scale);
    heroMesh.userData.bodyMat.emissive.setHex(0x000000);
    heroMesh.userData.bodyMat.emissiveIntensity = 0;

    const prewarmBeltSpots: Array<[number, number]> = [
      [-3.7, 0.0],
      [-5.4, 0.38],
      [-7.1, -0.38],
      [-8.8, 0.38],
      [-10.5, -0.38],
    ];

    let pIdx = 0;
    for (const a of domeApples) {
      const s = a.slot;
      a.arcTime = 0;
      a.landBounce = 0;

      if (s.isBase) {
        a.phase = 'base';
        a.visible = true;
        a.x = s.x;
        a.y = s.y;
        a.z = s.z;
        a.rx = s.rotX;
        a.ry = s.rotY;
        a.rz = s.rotZ;
      } else {
        const restY = APPLE_PHYS_CONST.beltTopY + s.beltHalfHeight;
        if (pIdx < prewarmBeltSpots.length) {
          const [bx, bz] = prewarmBeltSpots[pIdx];
          a.phase = 'belt';
          a.beltX = bx;
          a.laneZ = bz;
          a.visible = true;
          a.x = bx;
          a.y = restY;
          a.z = bz;
          a.rx = 0;
          a.ry = s.rotY;
          a.rz = 0;
        } else {
          a.phase = 'waiting';
          a.beltX = BELT_TAIL_SPAWN_X;
          a.visible = false;
          a.x = BELT_TAIL_SPAWN_X;
          a.y = restY;
          a.z = a.laneZ;
          a.rx = 0;
          a.ry = s.rotY;
          a.rz = 0;
        }
        pIdx++;
      }
      syncAppleTransform(a);
    }
    pileInstancer.commit();
    pileDirty = false;
  }

  function stepFactoryPhysics(dt: number, heroInTube: boolean) {
    const clampedDt = Math.min(Math.max(dt, 0), 0.045);
    let anyOnBeltOrWaiting = false;
    let anyInFlight = false;

    for (const a of domeApples) {
      const s = a.slot;
      if (s.isHero && heroInTube) continue;

      if (a.phase === 'waiting') {
        anyOnBeltOrWaiting = true;
        if (state.factoryTimer >= a.spawnTime) {
          a.phase = 'belt';
          a.beltX = BELT_TAIL_SPAWN_X;
          a.visible = true;
          a.x = a.beltX;
          a.y = APPLE_PHYS_CONST.beltTopY + s.beltHalfHeight;
          a.z = a.laneZ;
          a.rx = 0;
          a.ry = s.rotY;
          a.rz = 0;
          syncAppleTransform(a);
        }
        continue;
      }

      if (a.phase === 'belt') {
        anyOnBeltOrWaiting = true;
        a.beltX += BELT_SPEED * clampedDt;
        const restY = APPLE_PHYS_CONST.beltTopY + s.beltHalfHeight;
        if (a.beltX >= BELT_HEAD_LAUNCH_X) {
          a.phase = 'arc';
          a.arcTime = 0;
          a.arcStartX = BELT_HEAD_LAUNCH_X;
          a.arcStartY = restY;
          a.arcStartZ = a.laneZ;
          const distXZ = Math.hypot(s.x - a.arcStartX, s.z - a.arcStartZ);
          a.arcDur = Math.max(0.38, Math.min(0.68, 0.24 + distXZ * 0.1));
          a.arcPeakLift = 0;
        } else {
          a.x = a.beltX;
          a.y = restY;
          a.z = a.laneZ;
          a.rx = 0;
          a.ry = s.rotY;
          a.rz = 0;
          syncAppleTransform(a);
        }
        continue;
      }

      if (a.phase === 'arc') {
        anyInFlight = true;
        a.arcTime += clampedDt;
        const u = clamp(a.arcTime / a.arcDur, 0, 1);
        a.x = lerp(a.arcStartX, s.x, u);
        a.z = lerp(a.arcStartZ, s.z, u);
        // Pure gravity parabola leaving belt horizontally (dy/du = 0 at u=0, never rises above belt!)
        const drop = Math.max(0, a.arcStartY - s.y);
        a.y = a.arcStartY - drop * u * u;
        const rotLerp = smoothstep(0.55, 1.0, u);
        a.rx = lerp(a.spinAxisX * u * 3.0, s.rotX, rotLerp);
        a.ry = s.rotY;
        a.rz = lerp(a.spinAxisZ * u * 3.0, s.rotZ, rotLerp);
        if (u >= 1) {
          a.phase = 'settled';
          a.landBounce = 0.04;
          a.x = s.x;
          a.y = s.y;
          a.z = s.z;
          a.rx = s.rotX;
          a.ry = s.rotY;
          a.rz = s.rotZ;
        }
        syncAppleTransform(a);
        continue;
      }

      if (a.phase === 'settled' && a.landBounce > 0.001) {
        anyInFlight = true;
        a.landBounce = Math.max(0, a.landBounce - clampedDt * 0.65);
        const bWave = Math.sin(a.landBounce * Math.PI * 10) * a.landBounce * 0.5;
        a.x = s.x;
        a.y = a.landBounce <= 0.001 ? s.y : s.y + Math.abs(bWave);
        a.z = s.z;
        if (a.landBounce <= 0.001) a.landBounce = 0;
        syncAppleTransform(a);
      }
    }

    if (pileDirty) {
      pileInstancer.commit();
      pileDirty = false;
    }

    if (!anyOnBeltOrWaiting) {
      state.hopperDelivered = true;
      if (!anyInFlight) {
        state.hopperSettled = true;
      }
    }
  }

  function getFeatureNorms(): Record<string, number> {
    const norms: Record<string, number> = {};
    for (const f of TRAINED_MODEL.features) {
      const { min, max } = TRAINED_MODEL.ranges[f];
      norms[f] = clamp((state.liveInputs[f] - min) / (max - min), 0, 1);
    }
    return norms;
  }

  const getMaxScroll = () => Math.max(1, document.documentElement.scrollHeight - window.innerHeight);

  const readScrollProgress = () => {
    const ratio = clamp(window.scrollY / getMaxScroll(), 0, 1);
    state.targetProgress = ratio * MAX_STAGE;
  };

  const scrollToStage = (index: number, instant = false) => {
    const clamped = clamp(index, 0, MAX_STAGE);
    const y = (clamped / MAX_STAGE) * getMaxScroll();
    window.scrollTo({ top: y, behavior: instant ? 'auto' : 'smooth' });
    if (instant) {
      state.targetProgress = clamped;
      state.scrollProgress = clamped;
      if (clamped < 0.82) {
        state.themeDepth = 0;
        const tgtX = state.panelCollapsed ? -4.5 : -2.9;
        state.camTargetCurr.set(tgtX, 31.35, -2.5);
        state.camPosCurr.set(tgtX + Math.sin(-0.14) * 17.8, 32.1, -2.5 + Math.cos(-0.14) * 17.8);
      } else if (clamped >= 1.92) {
        state.themeDepth = 1;
        const st = STAGES[Math.round(clamped)] || STAGES[2];
        const cp = st.camPos || [1.0, 3.15, 7.55];
        const ct = st.camTarget || [1.25, 1.75, 0];
        state.camTargetCurr.set(state.panelCollapsed ? 0 : ct[0], ct[1], ct[2]);
        state.camPosCurr.set(cp[0], cp[1], cp[2]);
      } else {
        const u = clamp((clamped - 0.82) / (1.92 - 0.82), 0, 1);
        state.themeDepth = smoothstep(0.02, 0.86, u);
        const appleY = lerp(25.0, 1.66, smoothstep(0, 1, u));
        state.camTargetCurr.set(0, appleY - 0.15, 0);
        state.camPosCurr.set(Math.sin(Math.sin(u * Math.PI) * 0.16) * 5.4, appleY + 1.05, Math.cos(Math.sin(u * Math.PI) * 0.16) * 5.4);
      }
      camera.position.copy(state.camPosCurr);
      camera.lookAt(state.camTargetCurr);
    }
    state.camYaw = 0;
    state.camPitch = 0;
    state.zoomDelta = 0;
  };

  const onScroll = () => readScrollProgress();
  const onResize = () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  };
  const onContextMenu = (e: Event) => e.preventDefault();
  const onPointerDown = (e: PointerEvent) => {
    state.isDragging = true;
    state.dragRightBtn = e.button === 2;
    state.lastPtr = { x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!state.isDragging) return;
    const dx = e.clientX - state.lastPtr.x;
    const dy = e.clientY - state.lastPtr.y;
    state.lastPtr = { x: e.clientX, y: e.clientY };

    const inLab = state.scrollProgress >= 1.85;
    if (inLab && state.controlMode === 'apple' && !state.dragRightBtn) {
      setAutoSpinInternal(false);
      state.appleYaw += dx * 0.012;
      state.applePitch = clamp(state.applePitch + dy * 0.01, -1.25, 1.25);
    } else {
      state.camYaw = clamp(state.camYaw - dx * 0.006, -2.4, 2.4);
      state.camPitch = clamp(state.camPitch + dy * 0.004, -0.32, 0.65);
    }
  };
  const onPointerUp = () => {
    state.isDragging = false;
  };
  const onDblClick = () => {
    if (state.scrollProgress >= 1.85) {
      state.appleBounceVel = 4.6;
      state.liveScanPulse = 0.85;
    }
  };
  const onUserScrollIntent = () => {
    if (state.autoPlay) setAutoPlayInternal(false);
  };
  const onWindowBlur = () => {
    state.keysDown = {};
    state.isDragging = false;
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    state.keysDown[e.key.toLowerCase()] = true;
  };
  const onKeyUp = (e: KeyboardEvent) => {
    state.keysDown[e.key.toLowerCase()] = false;
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('wheel', onUserScrollIntent, { passive: true });
  window.addEventListener('touchstart', onUserScrollIntent, { passive: true });
  window.addEventListener('blur', onWindowBlur);
  window.addEventListener('resize', onResize);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('contextmenu', onContextMenu);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('dblclick', onDblClick);

  resetFactoryPhysics();
  readScrollProgress();

  // Optional ?stage=N deep-link support for direct inspection
  const urlStage = Number(new URLSearchParams(window.location.search).get('stage'));
  if (Number.isFinite(urlStage) && urlStage > 0 && urlStage <= MAX_STAGE) {
    scrollToStage(urlStage, true);
  }

  // Pre-compile shaders once on GPU (skip on software WebGL for faster startup)
  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  const hemiSkyFactory = new THREE.Color(0xbce0ff);
  const hemiSkyLab = new THREE.Color(0xaed8ff);
  const hemiGndFactory = new THREE.Color(0x3b5822);
  const hemiGndLab = new THREE.Color(0x070d16);

  const desiredCamPos = new THREE.Vector3();
  const desiredCamTarget = new THREE.Vector3();
  const tmpPosA = new THREE.Vector3();
  const tmpPosB = new THREE.Vector3();
  const tmpTgtA = new THREE.Vector3();
  const tmpTgtB = new THREE.Vector3();
  const tmpOffsetVec = new THREE.Vector3();

  let rafId = 0;
  let timerId = 0;
  let disposed = false;
  let lastHudEmit = -1;
  let lastThemeAttr = '';
  let lastAccentVar = '';
  let lastDescentUVar = '';
  let pageHidden = document.hidden;

  let startMs = performance.now();
  let lastMs = startMs;

  const onVisibility = () => {
    pageHidden = document.hidden;
    if (!pageHidden) lastMs = performance.now();
  };
  document.addEventListener('visibilitychange', onVisibility);

  const afterDraw = (fn: () => void) => {
    if (!isSoftwareGl) {
      rafId = requestAnimationFrame(fn);
      return;
    }
    const gl = renderer.getContext();
    gl.flush();
    timerId = window.setTimeout(() => {
      rafId = requestAnimationFrame(fn);
    }, 90);
  };

  function tick() {
    if (disposed) return;
    if (pageHidden || contextLost) {
      afterDraw(tick);
      return;
    }

    const nowMs = performance.now();
    const dt = Math.min((nowMs - lastMs) / 1000, 0.05);
    lastMs = nowMs;
    const t = (nowMs - startMs) / 1000;

    if (state.autoPlay) {
      const maxS = getMaxScroll();
      const speed = state.scrollProgress >= 0.85 && state.scrollProgress <= 2.05 ? 0.22 : 0.16;
      const nextY = window.scrollY + (maxS / MAX_STAGE) * speed * dt;
      if (nextY >= maxS) {
        window.scrollTo({ top: maxS });
        setAutoPlayInternal(false);
      } else {
        window.scrollTo({ top: nextY });
      }
      readScrollProgress();
    }

    const scrollAlpha = 1 - Math.exp(-11.0 * dt);
    state.scrollProgress += (state.targetProgress - state.scrollProgress) * scrollAlpha;
    if (Math.abs(state.targetProgress - state.scrollProgress) < 0.0008) {
      state.scrollProgress = state.targetProgress;
    }
    const p = state.scrollProgress;

    if (state.pendingFactoryReset && p < 0.25) {
      resetFactoryPhysics();
    }

    let hudStageIdx = 0;
    if (p < 0.82) hudStageIdx = 0;
    else if (p < 1.9) hudStageIdx = 1;
    else hudStageIdx = clamp(Math.round(p), 2, MAX_STAGE);
    state.activeStageIndex = hudStageIdx;

    const stage = STAGES[hudStageIdx];
    const featureNorms = getFeatureNorms();

    // Zone visibility culling — cleanly hand off from orchard/hopper to continuous glass shaft to underground lab
    const showFactory = p < 1.02;
    const showShaft = p >= 0.65 && p < 1.98;
    const showLab = p >= 1.40;
    const showOrchard = p < 0.90 && camera.position.y > 26.75;

    orchard.group.visible = showOrchard;
    factory.group.visible = showFactory;
    shaft.group.visible = showShaft;
    lab.group.visible = showLab;
    instruments.root.visible = p >= 1.88;
    // Fog strictly active while viewing the open-air 3D apple orchard scene
    scene.fog = showOrchard ? orchardFog : null;
    if (showOrchard) {
      orchardFog.density = lerp(0.0044, 0.018, smoothstep(0.55, 0.90, p));
    }

    factorySun.castShadow = !isSoftwareGl && p < 1.0;

    pileInstancer.group.visible = showFactory;

    if (orchard.group.visible) orchard.update(t, dt);
    if (showFactory) factory.updateFactoryAnimations(t, dt, state.beltSpeedFactor);
    if (showLab) lab.updateLabBackgroundAnimations(t, dt, state.currentAccent);

    const heroInTube = p >= 0.82;
    if (showFactory) {
      if (!state.hopperSettled) {
        state.factoryTimer += dt;
        if (heroInTube) {
          // Ensure every dome apple is seated cleanly when user skips ahead to the shaft
          for (const a of domeApples) {
            if (!a.slot.isHero && a.phase !== 'settled' && a.phase !== 'base') {
              a.phase = 'settled';
              a.landBounce = 0;
              a.visible = true;
              a.x = a.slot.x;
              a.y = a.slot.y;
              a.z = a.slot.z;
              a.rx = a.slot.rotX;
              a.ry = a.slot.rotY;
              a.rz = a.slot.rotZ;
              syncAppleTransform(a);
            }
          }
          if (pileDirty) {
            pileInstancer.commit();
            pileDirty = false;
          }
          state.hopperDelivered = true;
          state.hopperSettled = true;
        } else {
          stepFactoryPhysics(dt, false);
        }
      }

      const targetSpeed = state.hopperDelivered ? 0 : 1;
      state.beltSpeedFactor += (targetSpeed - state.beltSpeedFactor) * Math.min(1, dt * 3.8);
      if (state.beltSpeedFactor < 0.01 && targetSpeed === 0) state.beltSpeedFactor = 0;
    }

    let funnelOpen = 0;
    let airlockOpen = 0;
    let targetFov = 44;
    let activeRigKey: string | null | undefined = null;
    let accentHex = stage.accent;
    let descentPct = 0;
    let descentText = 'Yüzeyden toprak katmanına giriliyor';
    let descentU = 0;
    let introStatus = 'Çiftlik ayırma bandından elmalar huniyi kubbe şeklinde dolduruyor…';

    if (p < 0.82) {
      const fU = smoothstep(0.0, 0.82, p);
      state.themeDepth += (0 - state.themeDepth) * Math.min(1, dt * 5);
      descentU = 0;

      const orb = Math.sin(t * 0.16) * 0.06 + state.camYaw;
      const dist = lerp(17.8, 12.2, fU) + state.zoomDelta;
      const factoryTgtX = state.panelCollapsed ? lerp(-4.5, -0.5, fU) : lerp(-2.9, 0.85, fU);
      desiredCamTarget.set(factoryTgtX, lerp(31.35, 29.0, fU), lerp(-2.5, 0.0, fU));
      desiredCamPos.set(
        desiredCamTarget.x + Math.sin(orb + lerp(-0.14, 0.42, fU)) * dist,
        lerp(32.1, 31.8, fU) + state.camPitch * 4.5,
        desiredCamTarget.z + Math.cos(orb + lerp(-0.14, 0.42, fU)) * dist,
      );
      targetFov = lerp(46, 44, fU);

      if (state.hopperSettled) {
        introStatus = 'Huni ağzına kadar doldu ve bant durdu — aşağı kaydırarak inin ↓';
      } else if (state.hopperDelivered) {
        introStatus = 'Son elma kubbeye yerleşiyor, bant duruyor…';
      }
    } else if (p < 1.92) {
      const u = clamp((p - 0.82) / (1.92 - 0.82), 0, 1);
      descentU = u;
      descentPct = u * 100;
      funnelOpen = smoothstep(0.0, 0.14, u);
      airlockOpen = smoothstep(0.28, 0.46, u);

      // Single continuous eased descent from borehole iris (y=25.0) straight onto the lab pedestal (y=1.66)
      const easeU = smoothstep(0, 1, u);
      const appleY = lerp(25.0, 1.66, easeU);
      const gentleSpin = u * Math.PI * 3.0;

      heroMesh.visible = true;
      heroMesh.scale.setScalar(lerp(heroApple.slot.scale, heroApple.labScale, smoothstep(0.0, 0.35, u)));
      heroMesh.position.set(0, appleY, 0);
      heroMesh.rotation.set(Math.sin(u * Math.PI) * 0.18, gentleSpin, 0);
      heroMesh.userData.bodyMat.emissiveIntensity = 0;

      shaft.depthRings.forEach((dr) => {
        const distY = Math.abs(dr.y - appleY);
        dr.mat.emissiveIntensity = distY < 2.2 ? 1.35 - distY * 0.25 : 0.65;
      });

      tunnelFollowLight.position.set(0.6, appleY + 0.8, 1.5);
      tunnelFollowLight.color.setHex(u < 0.38 ? 0xd99b4e : 0x52e5ff);

      const labStartPos = STAGES[2].camPos || [1.0, 3.15, 7.55];
      const labStartTgt = STAGES[2].camTarget || [1.25, 1.75, 0];
      const labEndX = state.panelCollapsed ? 0 : labStartTgt[0];
      const blendToLab = smoothstep(0.68, 1.0, u);

      targetFov = lerp(45, 44, u);
      const camOrbit = Math.sin(u * Math.PI) * 0.16 + state.camYaw * 0.45;
      const camDist = lerp(5.4, labStartPos[2], blendToLab);
      const camY = lerp(appleY + 1.05, labStartPos[1], blendToLab);

      desiredCamPos.set(
        lerp(Math.sin(camOrbit) * camDist, labEndX + Math.sin(Math.atan2(labStartPos[0] - labStartTgt[0], labStartPos[2] - labStartTgt[2])) * 7.55, blendToLab),
        camY,
        lerp(Math.cos(camOrbit) * camDist, labStartPos[2], blendToLab),
      );
      desiredCamTarget.set(
        lerp(0, labEndX, blendToLab),
        lerp(appleY - 0.15, labStartTgt[1], blendToLab),
        0,
      );

      state.themeDepth = smoothstep(0.02, 0.86, u);
      if (u < 0.22) descentText = 'Çiftlik yüzeyinden toprak ve kök katmanına giriliyor';
      else if (u < 0.46) descentText = 'Kil ve bazalt kaya tabakalarından yeraltına iniliyor';
      else if (u < 0.68) descentText = 'Yeraltı zırhlı hava kilidi açılıyor';
      else if (u < 0.86) descentText = 'Yeraltı laboratuvar girişine yaklaşılıyor';
      else descentText = 'Numune kimyasal analiz platformuna yerleştiriliyor';
    } else {
      state.themeDepth += (1 - state.themeDepth) * (1 - Math.exp(-8.0 * dt));
      descentU = 1;
      funnelOpen = 0.85;
      airlockOpen = 0.9;

      if (state.appleAutoSpin) lab.turntable.rotation.y += dt * 0.24;
      if (state.keysDown['a']) {
        setAutoSpinInternal(false);
        state.appleYaw -= dt * 2.1;
      }
      if (state.keysDown['d']) {
        setAutoSpinInternal(false);
        state.appleYaw += dt * 2.1;
      }
      if (state.keysDown['w']) state.applePitch = clamp(state.applePitch - dt * 1.6, -1.25, 1.25);
      if (state.keysDown['s']) state.applePitch = clamp(state.applePitch + dt * 1.6, -1.25, 1.25);
      if (state.appleAutoSpin) state.appleYaw += dt * 0.48;

      if (state.appleBounceY > 0 || state.appleBounceVel !== 0) {
        state.appleBounceVel -= 19.5 * dt;
        state.appleBounceY += state.appleBounceVel * dt;
        if (state.appleBounceY <= 0) {
          state.appleBounceY = 0;
          state.appleBounceVel = Math.abs(state.appleBounceVel) > 0.8 ? -state.appleBounceVel * 0.42 : 0;
        }
      }

      activeRigKey = stage.instrument;
      if (stage.id === 'live') {
        activeRigKey = state.liveActiveInstrument || 'model';
        if (activeRigKey && FEATURE_META[activeRigKey]) accentHex = FEATURE_META[activeRigKey].accent;
        else accentHex = state.liveResult.quality === 'bad' ? '#ff7a7a' : '#c9f480';
      }

      const fb = instruments.updateAll(activeRigKey, t, dt, featureNorms);
      const sizeScale =
        stage.id === 'Size' || stage.id === 'live' ? 0.8 + featureNorms.Size * 0.34 : heroApple.labScale;

      const sq =
        (fb.appleSquash || 0) + (state.appleBounceY === 0 && Math.abs(state.appleBounceVel) > 0.2 ? 0.09 : 0);
      const sz = fb.appleSqueeze || 0;
      heroMesh.visible = true;
      heroMesh.scale.set(
        sizeScale * (1 + sq * 0.65 - sz * 0.8),
        sizeScale * (1 - sq + sz * 0.45),
        sizeScale * (1 + sq * 0.65 + sz * 0.45),
      );
      heroMesh.position.set(
        0,
        1.66 + (sizeScale - 0.96) * 0.62 + (fb.appleYOffset || 0) + state.appleBounceY,
        0,
      );
      heroMesh.rotation.set(state.applePitch, state.appleYaw, Math.sin(t * 0.8) * 0.025);

      const bodyMat = heroMesh.userData.bodyMat;
      if (fb.uvShimmer > 0.01) {
        bodyMat.emissive.setHex(0x8842ff);
        bodyMat.emissiveIntensity = fb.uvShimmer * 0.48;
      } else if (state.liveScanPulse > 0.01) {
        state.liveScanPulse = Math.max(0, state.liveScanPulse - dt * 2.1);
        bodyMat.emissive.setHex(state.liveResult.quality === 'good' ? 0x6cd448 : 0xe04848);
        bodyMat.emissiveIntensity = state.liveScanPulse * 0.4;
      } else {
        bodyMat.emissiveIntensity *= Math.max(0, 1 - dt * 5);
      }

      const labP = clamp(p, 2, MAX_STAGE);
      const i0 = Math.floor(labP);
      const i1 = Math.min(MAX_STAGE, i0 + 1);
      const frac = smoothstep(0, 1, labP - i0);
      const stA = STAGES[i0];
      const stB = STAGES[i1];
      const cpA = stA.camPos || [1, 3, 7.5];
      const cpB = stB.camPos || [1, 3, 7.5];
      const ctA = stA.camTarget || [1.2, 1.7, 0];
      const ctB = stB.camTarget || [1.2, 1.7, 0];

      tmpPosA.set(cpA[0], cpA[1], cpA[2]);
      tmpPosB.set(cpB[0], cpB[1], cpB[2]);
      tmpTgtA.set(ctA[0], ctA[1], ctA[2]);
      tmpTgtB.set(ctB[0], ctB[1], ctB[2]);

      const basePos = tmpPosA.lerp(tmpPosB, frac);
      const baseTgt = tmpTgtA.lerp(tmpTgtB, frac);
      tmpOffsetVec.subVectors(basePos, baseTgt);
      const offsetLen = tmpOffsetVec.length();
      const aspectComp = window.innerWidth < 1260 ? 1.06 : 1.0;
      const radius = clamp(offsetLen * aspectComp + state.zoomDelta, 3.4, 7.65);
      const baseYaw = Math.atan2(tmpOffsetVec.x, tmpOffsetVec.z);
      const basePitch = Math.asin(clamp(tmpOffsetVec.y / offsetLen, -0.8, 0.8));

      const yaw = baseYaw + state.camYaw + Math.sin(t * 0.28) * 0.035;
      const pitch = clamp(basePitch + state.camPitch, -0.18, 0.72);
      const tgtX = state.panelCollapsed ? 0 : baseTgt.x * (window.innerWidth < 1260 ? 1.14 : 1.0);

      desiredCamTarget.set(tgtX, baseTgt.y, baseTgt.z);
      desiredCamPos.set(
        desiredCamTarget.x + Math.sin(yaw) * Math.cos(pitch) * radius,
        Math.max(0.65, desiredCamTarget.y + Math.sin(pitch) * radius),
        desiredCamTarget.z + Math.cos(yaw) * Math.cos(pitch) * radius,
      );
    }

    if (p >= 1.88 && p < 1.92) {
      instruments.updateAll(null, t, dt, featureNorms);
    }

    if (showFactory) {
      factory.funnelBlades.forEach((pivot, i) => {
        pivot.rotation.y = -(i / 6) * Math.PI * 2 + funnelOpen * 1.16;
      });
    }
    if (showShaft) {
      shaft.airlockBlades.forEach((pivot, i) => {
        pivot.rotation.y = -(i / 8) * Math.PI * 2 + airlockOpen * 1.22;
      });
    }

    if (Math.abs(camera.fov - targetFov) > 0.02) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6.5);
      camera.updateProjectionMatrix();
    }

    const camLerp = p >= 0.82 && p < 1.92 ? 1 - Math.exp(-11.0 * dt) : 1 - Math.exp(-8.0 * dt);
    state.camPosCurr.lerp(desiredCamPos, camLerp);
    state.camTargetCurr.lerp(desiredCamTarget, camLerp);
    camera.position.copy(state.camPosCurr);
    camera.lookAt(state.camTargetCurr);

    // Dynamic lighting & theme update
    state.targetAccent.set(accentHex);
    state.currentAccent.lerp(state.targetAccent, Math.min(1, dt * 5.2));
    const depth = state.themeDepth;
    const factoryFactor = 1 - smoothstep(0.05, 0.58, depth);
    const tunnelFactor = Math.sin(clamp(depth, 0, 1) * Math.PI);
    const labFactor = smoothstep(0.5, 0.94, depth);

    factorySun.intensity = 2.55 * factoryFactor;
    factoryAmberFill.intensity = 0.42 * factoryFactor;
    scene.environmentIntensity = lerp(0.42, 0.95, depth);
    hemiLight.intensity = lerp(0.62, 0.44, depth);
    hemiLight.color.lerpColors(hemiSkyFactory, hemiSkyLab, depth);
    hemiLight.groundColor.lerpColors(hemiGndFactory, hemiGndLab, depth);

    labKeySpot.intensity = 2.7 * labFactor;
    labRimLight.intensity = 2.1 * labFactor;
    labRimLight.color.copy(state.currentAccent);
    labUnderLight.intensity = 1.4 * labFactor;
    labUnderLight.color.copy(state.currentAccent);
    tunnelFollowLight.intensity = 1.35 * tunnelFactor;

    lab.accentMat.color.copy(state.currentAccent);
    lab.accentMat.emissive.copy(state.currentAccent);

    const inTunnelOrLab = p >= 0.85 || depth >= 0.02;
    const theme: 'factory' | 'tunnel' | 'lab' =
      depth >= 0.78 ? 'lab' : inTunnelOrLab ? 'tunnel' : 'factory';
    const hexStr = '#' + state.currentAccent.getHexString();
    const dUStr = descentU.toFixed(3);

    if (lastThemeAttr !== theme) {
      lastThemeAttr = theme;
      document.documentElement.setAttribute('data-theme', theme);
    }
    if (lastAccentVar !== hexStr) {
      lastAccentVar = hexStr;
      document.documentElement.style.setProperty('--accent', hexStr);
    }
    if (lastDescentUVar !== dUStr) {
      lastDescentUVar = dUStr;
      document.documentElement.style.setProperty('--descent-u', dUStr);
    }

    // Throttle React HUD updates to <= 10 Hz
    if (t - lastHudEmit > 0.1) {
      lastHudEmit = t;
      const depthMeters = depth * 35.0;
      const depthText = depthMeters < 0.3 ? '0,0 m' : '-' + fmt(depthMeters, 1) + ' m';
      let zoneText = 'YERALTI KİMYASAL LABORATUVAR';
      if (!inTunnelOrLab) zoneText = '3D ELMA BAHÇESİ · AYIRMA BANDI';
      else if (depth < 0.38) zoneText = 'TOPRAK & KÖK KATMANI · YERALTI';
      else if (depth < 0.65) zoneText = 'BAZALT KAYA & HAVA KİLİDİ';
      else if (depth < 0.86) zoneText = 'YERALTI LABORATUVAR GİRİŞİ';

      callbacks.onHudUpdate({
        stageIndex: hudStageIdx,
        scrollRatio: p / MAX_STAGE,
        depthText,
        zoneText,
        theme,
        accentHex: hexStr,
        introStatus,
        descentPct,
        descentText,
        descentU,
      });
    }

    renderer.render(scene, camera);
    afterDraw(tick);
  }

  tick();

  return {
    scrollToStage,
    replayFactory: () => {
      setAutoPlayInternal(false);
      state.camYaw = 0;
      state.camPitch = 0;
      state.zoomDelta = 0;
      state.appleYaw = 0;
      state.applePitch = 0;
      state.appleBounceY = 0;
      state.appleBounceVel = 0;
      if (state.scrollProgress > 0.35) {
        // Defer reset until the camera arrives back at the orchard so the hero apple doesn't roll off mid-scroll
        state.pendingFactoryReset = true;
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        resetFactoryPhysics();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    setAutoPlay: (on) => {
      state.autoPlay = on;
    },
    setPanelCollapsed: (collapsed) => {
      state.panelCollapsed = collapsed;
    },
    setControlMode: (mode) => {
      state.controlMode = mode;
    },
    setAutoSpin: (spin) => {
      state.appleAutoSpin = spin;
    },
    triggerBounce: () => {
      state.appleBounceVel = 4.6;
      state.liveScanPulse = 0.85;
    },
    resetAppleView: () => {
      state.appleYaw = 0;
      state.applePitch = 0;
      state.camYaw = 0;
      state.camPitch = 0;
      state.zoomDelta = 0;
      setAutoSpinInternal(true);
    },
    setLiveInputs: (inputs, activeInstrument) => {
      state.liveInputs = { ...inputs };
      if (activeInstrument !== undefined) state.liveActiveInstrument = activeInstrument;
      state.liveResult = predictDetailed(TRAINED_MODEL, state.liveInputs);
      state.liveScanPulse = 1.0;
    },
    setActiveInstrument: (activeInstrument) => {
      state.liveActiveInstrument = activeInstrument;
    },
    getLiveInputs: () => ({ ...state.liveInputs }),
    getLiveResult: () => state.liveResult,
    getStateSummary: () => ({
      stageIndex: state.activeStageIndex,
      camYaw: state.camYaw,
      camPitch: state.camPitch,
      camPos: [camera.position.x, camera.position.y, camera.position.z],
      scrollProgress: state.scrollProgress,
      appleCountVisible: domeApples.filter((a) => a.visible).length,
      isSoftwareGl,
    }),
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('wheel', onUserScrollIntent);
      window.removeEventListener('touchstart', onUserScrollIntent);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('webglcontextlost', onCtxLost);
      canvas.removeEventListener('webglcontextrestored', onCtxRestored);
      canvas.removeEventListener('contextmenu', onContextMenu);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('dblclick', onDblClick);
      orchard.dispose();
      envTex.dispose();
      renderer.dispose();
      if (canvas.parentElement === mountEl) mountEl.removeChild(canvas);
    },
  };
}
