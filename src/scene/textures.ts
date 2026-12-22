import * as THREE from 'three';

function applyTextureDefaults(
  tex: THREE.CanvasTexture,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.max(1, Math.min(8, anisotropy));
  tex.needsUpdate = true;
  return tex;
}

export function createSoftParticleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 48;
  c.height = 48;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(24, 24, 0, 24, 24, 24);
  g.addColorStop(0.0, 'rgba(255,255,255,1)');
  g.addColorStop(0.32, 'rgba(255,255,255,0.82)');
  g.addColorStop(0.68, 'rgba(255,255,255,0.18)');
  g.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 48, 48);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export function createRadialAlphaFadeTexture(
  innerStop = 0.36,
  outerStop = 0.94,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 128, 128 * innerStop, 128, 128, 128 * outerStop);
  g.addColorStop(0.0, '#ffffff');
  g.addColorStop(0.55, '#dcdcdc');
  g.addColorStop(0.82, '#555555');
  g.addColorStop(1.0, '#000000');
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export function createAppleTextures(variant: number, anisotropy: number): THREE.CanvasTexture {
  const size = 384;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const palettes = [
    {
      top: '#5a1611',
      mid1: '#c62822',
      mid2: '#e14228',
      blush: '#f2be4c',
      bot: '#7a2515',
      speck: 'rgba(255,244,210,0.44)',
    },
    {
      top: '#430d0d',
      mid1: '#9f1a1c',
      mid2: '#c52824',
      blush: '#d95432',
      bot: '#561513',
      speck: 'rgba(255,236,205,0.36)',
    },
    {
      top: '#58681c',
      mid1: '#afc23a',
      mid2: '#dc5b32',
      blush: '#f4ce54',
      bot: '#6c7a24',
      speck: 'rgba(255,250,220,0.45)',
    },
  ];
  const pal = palettes[variant % palettes.length];

  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0.0, pal.top);
  g.addColorStop(0.14, pal.mid1);
  g.addColorStop(0.46, pal.mid2);
  g.addColorStop(0.76, pal.mid1);
  g.addColorStop(0.92, pal.bot);
  g.addColorStop(1.0, '#3a2212');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const blush = ctx.createRadialGradient(130, 195, 12, 130, 195, 145);
  blush.addColorStop(0, pal.blush);
  blush.addColorStop(0.55, 'rgba(235, 165, 65, 0.25)');
  blush.addColorStop(1, 'rgba(235, 165, 65, 0)');
  ctx.fillStyle = blush;
  ctx.fillRect(0, 0, size, size);

  let seed = (variant + 1) * 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 110; i++) {
    const x = rand() * size;
    const w = 1.2 + rand() * 4.2;
    const alpha = 0.04 + rand() * 0.09;
    ctx.fillStyle =
      rand() > 0.35
        ? `rgba(120, 12, 10, ${alpha})`
        : `rgba(255, 224, 130, ${alpha * 0.9})`;
    ctx.fillRect(x, 26, w, size - 52);
  }

  ctx.fillStyle = pal.speck;
  for (let i = 0; i < 420; i++) {
    ctx.beginPath();
    ctx.arc(rand() * size, 32 + rand() * (size - 64), 0.5 + rand() * 1.1, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.max(1, Math.min(8, anisotropy));
  return tex;
}

export function createBrushedMetalTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#9aa6a2';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y++) {
    const v = 136 + Math.floor(Math.sin(y * 1.7) * 12 + ((y * 37) % 19) - 9);
    ctx.fillStyle = `rgb(${v},${v + 4},${v + 5})`;
    ctx.fillRect(0, y, 128, 1);
  }
  return applyTextureDefaults(new THREE.CanvasTexture(c), true, anisotropy, 3, 3);
}

export function createRollerCylinderTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#7e898e';
  ctx.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 12) {
    ctx.fillStyle = '#aebac0';
    ctx.fillRect(x, 0, 5, 128);
    ctx.fillStyle = '#434d52';
    ctx.fillRect(x + 5, 0, 3, 128);
  }
  ctx.fillStyle = '#23282c';
  for (let y = 16; y < 128; y += 32) ctx.fillRect(0, y, 128, 5);
  return applyTextureDefaults(new THREE.CanvasTexture(c), true, anisotropy, 1, 1);
}

export function createConveyorBeltTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#181b1e';
  ctx.fillRect(0, 0, 256, 128);
  for (let x = 0; x < 256; x += 24) {
    ctx.fillStyle = '#262c31';
    ctx.fillRect(x, 7, 10, 114);
    ctx.fillStyle = '#0e1012';
    ctx.fillRect(x + 10, 7, 3, 114);
  }
  ctx.fillStyle = '#dfa02a';
  ctx.fillRect(0, 3, 256, 4);
  ctx.fillRect(0, 121, 256, 4);
  ctx.strokeStyle = 'rgba(223, 160, 42, 0.30)';
  ctx.lineWidth = 3;
  for (let x = 0; x < 256; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x + 10, 36);
    ctx.lineTo(x + 28, 64);
    ctx.lineTo(x + 10, 92);
    ctx.stroke();
  }
  return applyTextureDefaults(new THREE.CanvasTexture(c), true, anisotropy, 4, 1);
}

export function createHazardStripeTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#dfa02a';
  ctx.fillRect(0, 0, 128, 32);
  ctx.fillStyle = '#141618';
  for (let x = -32; x < 160; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 12, 0);
    ctx.lineTo(x + 28, 32);
    ctx.lineTo(x + 16, 32);
    ctx.closePath();
    ctx.fill();
  }
  return applyTextureDefaults(new THREE.CanvasTexture(c), true, anisotropy, 4, 1);
}

export function createTerrainDetailTexture(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const col = document.createElement('canvas');
  col.width = size;
  col.height = size;
  const cCtx = col.getContext('2d')!;
  cCtx.fillStyle = '#e5e8df';
  cCtx.fillRect(0, 0, size, size);

  const bmp = document.createElement('canvas');
  bmp.width = size;
  bmp.height = size;
  const bCtx = bmp.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  let seed = 8821;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 4800; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 1 + rand() * 3.8;
    const h = 1 + rand() * 3.8;
    const shade = 212 + Math.floor(rand() * 44) - 22;
    cCtx.fillStyle = `rgb(${shade - 2}, ${shade + 4}, ${shade - 10})`;
    cCtx.fillRect(x, y, w, h);

    const bShade = 72 + Math.floor(rand() * 112);
    bCtx.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
    bCtx.fillRect(x, y, w, h);
  }

  // Crisp organic clover & grass blade strokes
  for (let i = 0; i < 1100; i++) {
    const x = rand() * size;
    const y = rand() * size;
    cCtx.strokeStyle = rand() > 0.45 ? 'rgba(255,252,225,0.22)' : 'rgba(90,115,72,0.28)';
    cCtx.lineWidth = 1.1;
    cCtx.beginPath();
    cCtx.moveTo(x, y);
    cCtx.lineTo(x + (rand() - 0.5) * 4.5, y - 3 - rand() * 6);
    cCtx.stroke();
  }

  return {
    map: applyTextureDefaults(new THREE.CanvasTexture(col), true, anisotropy, 26, 26),
    bumpMap: applyTextureDefaults(new THREE.CanvasTexture(bmp), false, anisotropy, 26, 26),
  };
}

export function createBarnWoodTexture(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const col = document.createElement('canvas');
  col.width = size;
  col.height = size;
  const cCtx = col.getContext('2d')!;
  cCtx.fillStyle = '#841e18';
  cCtx.fillRect(0, 0, size, size);

  const bmp = document.createElement('canvas');
  bmp.width = size;
  bmp.height = size;
  const bCtx = bmp.getContext('2d')!;
  bCtx.fillStyle = '#909090';
  bCtx.fillRect(0, 0, size, size);

  let seed = 3107;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const plankW = 16;
  for (let x = 0; x < size; x += plankW) {
    const tint = Math.floor((rand() - 0.5) * 24);
    cCtx.fillStyle = `rgb(${136 + tint}, ${31 + Math.floor(tint * 0.35)}, ${24 + Math.floor(tint * 0.3)})`;
    cCtx.fillRect(x, 0, plankW - 1.5, size);
    // Crisp dark recessed board-and-batten seam
    cCtx.fillStyle = 'rgba(28, 7, 6, 0.72)';
    cCtx.fillRect(x + plankW - 1.5, 0, 1.8, size);

    const bVal = 126 + Math.floor((rand() - 0.5) * 32);
    bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    bCtx.fillRect(x, 0, plankW - 2, size);
    bCtx.fillStyle = '#202020';
    bCtx.fillRect(x + plankW - 2, 0, 2, size);

    // Subtle vertical wood grain & weathering
    for (let s = 0; s < 8; s++) {
      const gx = x + 2 + rand() * (plankW - 4);
      cCtx.fillStyle = rand() > 0.5 ? 'rgba(255,205,175,0.08)' : 'rgba(42,8,6,0.18)';
      cCtx.fillRect(gx, 0, 1, size);
    }
  }

  return {
    map: applyTextureDefaults(new THREE.CanvasTexture(col), true, anisotropy, 2.5, 2.5),
    bumpMap: applyTextureDefaults(new THREE.CanvasTexture(bmp), false, anisotropy, 2.5, 2.5),
  };
}

export function createTimberWoodTexture(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 128;
  const col = document.createElement('canvas');
  col.width = size;
  col.height = size;
  const cCtx = col.getContext('2d')!;
  cCtx.fillStyle = '#7d5431';
  cCtx.fillRect(0, 0, size, size);

  const bmp = document.createElement('canvas');
  bmp.width = size;
  bmp.height = size;
  const bCtx = bmp.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  let seed = 9182;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let y = 0; y < size; y += 2) {
    const d = Math.floor((rand() - 0.5) * 26);
    cCtx.fillStyle = `rgb(${124 + d}, ${83 + Math.floor(d * 0.7)}, ${48 + Math.floor(d * 0.5)})`;
    cCtx.fillRect(0, y, size, 2);
    const bv = 120 + Math.floor((rand() - 0.5) * 56);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(0, y, size, 2);
  }
  return {
    map: applyTextureDefaults(new THREE.CanvasTexture(col), true, anisotropy, 1, 1),
    bumpMap: applyTextureDefaults(new THREE.CanvasTexture(bmp), false, anisotropy, 1, 1),
  };
}

export function createHayBaleTexture(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 128;
  const col = document.createElement('canvas');
  col.width = size;
  col.height = size;
  const cCtx = col.getContext('2d')!;
  cCtx.fillStyle = '#c49635';
  cCtx.fillRect(0, 0, size, size);

  const bmp = document.createElement('canvas');
  bmp.width = size;
  bmp.height = size;
  const bCtx = bmp.getContext('2d')!;
  bCtx.fillStyle = '#707070';
  bCtx.fillRect(0, 0, size, size);

  let seed = 6611;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 650; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 8 + rand() * 18;
    const a = (rand() - 0.5) * 0.5;
    cCtx.strokeStyle =
      rand() > 0.45 ? 'rgba(242, 208, 108, 0.72)' : 'rgba(130, 88, 22, 0.65)';
    cCtx.lineWidth = 1.4;
    cCtx.beginPath();
    cCtx.moveTo(x, y);
    cCtx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    cCtx.stroke();

    bCtx.strokeStyle = rand() > 0.5 ? '#c6c6c6' : '#3d3d3d';
    bCtx.lineWidth = 1.4;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    bCtx.stroke();
  }
  return {
    map: applyTextureDefaults(new THREE.CanvasTexture(col), true, anisotropy, 2, 1),
    bumpMap: applyTextureDefaults(new THREE.CanvasTexture(bmp), false, anisotropy, 2, 1),
  };
}

export function createConcretePadTexture(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const col = document.createElement('canvas');
  col.width = size;
  col.height = size;
  const cCtx = col.getContext('2d')!;
  cCtx.fillStyle = '#8b9088';
  cCtx.fillRect(0, 0, size, size);

  const bmp = document.createElement('canvas');
  bmp.width = size;
  bmp.height = size;
  const bCtx = bmp.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 4200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const s = 1 + rand() * 3.5;
    const v = 120 + Math.floor((rand() - 0.5) * 40);
    cCtx.fillStyle = `rgb(${v}, ${v + 2}, ${v - 2})`;
    cCtx.fillRect(x, y, s, s);
    const bv = 90 + Math.floor(rand() * 80);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, y, s, s);
  }
  // Expansion joint seams
  cCtx.strokeStyle = 'rgba(42, 46, 40, 0.45)';
  cCtx.lineWidth = 2.5;
  bCtx.strokeStyle = '#252525';
  bCtx.lineWidth = 3;
  for (const pos of [64, 128, 192]) {
    cCtx.beginPath();
    cCtx.moveTo(pos, 0);
    cCtx.lineTo(pos, size);
    cCtx.stroke();
    bCtx.beginPath();
    bCtx.moveTo(pos, 0);
    bCtx.lineTo(pos, size);
    bCtx.stroke();
  }
  cCtx.beginPath();
  cCtx.moveTo(0, 128);
  cCtx.lineTo(size, 128);
  cCtx.stroke();

  return {
    map: applyTextureDefaults(new THREE.CanvasTexture(col), true, anisotropy, 2.5, 1),
    bumpMap: applyTextureDefaults(new THREE.CanvasTexture(bmp), false, anisotropy, 2.5, 1),
  };
}

export function createFoliageLeafTexture(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 128;
  const col = document.createElement('canvas');
  col.width = size;
  col.height = size;
  const cCtx = col.getContext('2d')!;
  cCtx.fillStyle = '#a6b898';
  cCtx.fillRect(0, 0, size, size);

  const bmp = document.createElement('canvas');
  bmp.width = size;
  bmp.height = size;
  const bCtx = bmp.getContext('2d')!;
  bCtx.fillStyle = '#505050';
  bCtx.fillRect(0, 0, size, size);

  let seed = 7733;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 4 + rand() * 7;
    const bright = rand();
    cCtx.fillStyle =
      bright > 0.65
        ? 'rgba(245, 255, 224, 0.85)'
        : bright > 0.3
          ? 'rgba(182, 206, 158, 0.85)'
          : 'rgba(92, 118, 76, 0.85)';
    cCtx.beginPath();
    cCtx.ellipse(x, y, r, r * 0.65, rand() * Math.PI, 0, Math.PI * 2);
    cCtx.fill();

    const bv = Math.floor(80 + bright * 165);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.beginPath();
    bCtx.ellipse(x, y, r, r * 0.65, rand() * Math.PI, 0, Math.PI * 2);
    bCtx.fill();
  }
  return {
    map: applyTextureDefaults(new THREE.CanvasTexture(col), true, anisotropy, 2, 2),
    bumpMap: applyTextureDefaults(new THREE.CanvasTexture(bmp), false, anisotropy, 2, 2),
  };
}

export function createCorrugatedRoofTexture(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 128;
  const col = document.createElement('canvas');
  col.width = size;
  col.height = size;
  const cCtx = col.getContext('2d')!;

  const bmp = document.createElement('canvas');
  bmp.width = size;
  bmp.height = size;
  const bCtx = bmp.getContext('2d')!;

  for (let x = 0; x < size; x++) {
    const wave = Math.sin((x / 8) * Math.PI * 2) * 0.5 + 0.5;
    const cVal = Math.floor(82 + wave * 42);
    cCtx.fillStyle = `rgb(${cVal}, ${cVal + 10}, ${cVal + 16})`;
    cCtx.fillRect(x, 0, 1, size);
    const bVal = Math.floor(60 + wave * 175);
    bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    bCtx.fillRect(x, 0, 1, size);
  }
  // Subtle panel overlap line
  cCtx.fillStyle = 'rgba(22,30,36,0.35)';
  cCtx.fillRect(0, 64, size, 2);

  return {
    map: applyTextureDefaults(new THREE.CanvasTexture(col), true, anisotropy, 4, 2),
    bumpMap: applyTextureDefaults(new THREE.CanvasTexture(bmp), false, anisotropy, 4, 2),
  };
}

export function createLabFloorTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  const g = ctx.createRadialGradient(256, 256, 24, 256, 256, 256);
  g.addColorStop(0.0, '#0d1b2c');
  g.addColorStop(0.45, '#08111e');
  g.addColorStop(1.0, '#040811');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = 'rgba(82, 229, 255, 0.14)';
  ctx.lineWidth = 1.4;
  for (const r of [64, 118, 174, 226]) {
    ctx.beginPath();
    ctx.arc(256, 256, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(82, 229, 255, 0.08)';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(256 + Math.cos(a) * 48, 256 + Math.sin(a) * 48);
    ctx.lineTo(256 + Math.cos(a) * 246, 256 + Math.sin(a) * 246);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, Math.min(8, anisotropy));
  return tex;
}

export function createLiveMonitorTexture(mode: 'factory' | 'lab'): {
  tex: THREE.CanvasTexture;
  draw: (t: number, accentHex?: string) => void;
} {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 144;
  const ctx = c.getContext('2d')!;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;

  function draw(t: number, accentHex?: string) {
    ctx.fillStyle = mode === 'factory' ? '#17201a' : '#070d16';
    ctx.fillRect(0, 0, 256, 144);
    const col = accentHex || (mode === 'factory' ? '#c9f480' : '#52e5ff');

    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    for (let x = 24; x < 256; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 144);
      ctx.stroke();
    }
    for (let y = 24; y < 144; y += 24) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }

    ctx.fillStyle = col;
    ctx.globalAlpha = 0.22;
    ctx.fillRect(0, 0, 256, 22);
    ctx.globalAlpha = 1;
    ctx.font = 'bold 11px monospace';
    ctx.fillStyle = col;
    ctx.fillText(
      mode === 'factory' ? 'ÇİFTLİK · HASAT BANDI #04' : 'CHEM-LAB · SPEKTROMETRE',
      10,
      15,
    );

    if (mode === 'factory') {
      for (let i = 0; i < 12; i++) {
        const h = 22 + Math.abs(Math.sin(t * 2.1 + i * 0.65)) * 56;
        ctx.fillStyle = i % 3 === 0 ? '#c9f480' : '#f5b841';
        ctx.fillRect(14 + i * 19, 126 - h, 12, h);
      }
      ctx.fillStyle = '#e6efe8';
      ctx.font = '10px monospace';
      ctx.fillText('BANT: ' + (42 + Math.sin(t) * 2).toFixed(1) + ' RPM | HUNİ: AKTİF', 10, 38);
    } else {
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let x = 8; x < 248; x += 4) {
        const y =
          72 + Math.sin(x * 0.06 - t * 3.8) * 16 + Math.cos(x * 0.13 + t * 2.1) * 10;
        if (x === 8) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      ctx.strokeStyle = '#c9f480';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let x = 8; x < 248; x += 4) {
        const y = 112 + Math.sin(x * 0.08 + t * 2.8) * 12;
        if (x === 8) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      ctx.fillStyle = '#a8c6dc';
      ctx.font = '10px monospace';
      ctx.fillText('pH: 3.65 · BRIX: 13.4° · C₂H₄: OK', 10, 38);
    }
    tex.needsUpdate = true;
  }

  draw(0);
  return { tex, draw };
}
