// Procedural offscreen texture cache & adaptive performance tier (100% offline PWA-safe)

export type QualityTier = 'high' | 'medium' | 'low';

let cachedTier: QualityTier | null = null;

export function getQualityTier(): QualityTier {
  if (cachedTier) return cachedTier;
  if (typeof window === 'undefined') {
    cachedTier = 'high';
    return cachedTier;
  }
  const nav = window.navigator as Navigator & { deviceMemory?: number };
  const mem = nav.deviceMemory ?? 4;
  const cores = nav.hardwareConcurrency ?? 4;
  const isMobile = /android|iphone|ipad|ipod/i.test(nav.userAgent);

  if (mem <= 2 || cores <= 2) {
    cachedTier = 'low';
  } else if (isMobile && (mem <= 4 || cores <= 4)) {
    cachedTier = 'medium';
  } else {
    cachedTier = 'high';
  }
  return cachedTier;
}

export function getMaxParticles(): number {
  const tier = getQualityTier();
  return tier === 'high' ? 190 : tier === 'medium' ? 120 : 72;
}

export interface TextureBundle {
  soilPattern: CanvasPattern | null;
  stonePattern: CanvasPattern | null;
  grainCanvas: HTMLCanvasElement | null;
}

let cachedBundle: TextureBundle | null = null;

function pseudoRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeSoilCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const rand = pseudoRand(1042);

  ctx.clearRect(0, 0, c.width, c.height);

  // Subtle horizontal strata bands
  for (let y = 0; y < c.height; y += 8) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255, 224, 178, 0.045)' : 'rgba(18, 10, 6, 0.08)';
    ctx.fillRect(0, y, c.width, 3 + rand() * 5);
  }

  // Organic soil grain & pebbles
  for (let i = 0; i < 420; i++) {
    const x = rand() * c.width;
    const y = rand() * c.height;
    const r = 0.8 + rand() * 2.2;
    const bright = rand() > 0.58;
    ctx.fillStyle = bright
      ? `rgba(240, 204, 150, ${0.06 + rand() * 0.1})`
      : `rgba(18, 11, 8, ${0.12 + rand() * 0.16})`;
    ctx.beginPath();
    ctx.ellipse(x, y, r * (1 + rand() * 0.8), r * 0.65, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tiny fracture lines
  ctx.strokeStyle = 'rgba(22, 12, 8, 0.22)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 20; i++) {
    const sx = rand() * c.width;
    const sy = rand() * c.height;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + (rand() - 0.5) * 32, sy + (rand() - 0.5) * 14);
    ctx.stroke();
  }
  return c;
}

function makeStoneCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const rand = pseudoRand(3097);

  ctx.clearRect(0, 0, c.width, c.height);

  // Dressed limestone flagstone blocks
  for (let row = 0; row < 4; row++) {
    const y = row * 32;
    const offset = (row % 2) * 32;
    for (let x = -32; x < c.width; x += 64) {
      const bx = x + offset;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255, 224, 178, 0.04)' : 'rgba(18, 12, 10, 0.07)';
      ctx.fillRect(bx + 2, y + 2, 60, 28);
      ctx.strokeStyle = 'rgba(16, 10, 8, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bx + 1, y + 1, 62, 30);
    }
  }

  // Weathered rock speckle
  for (let i = 0; i < 260; i++) {
    const x = rand() * c.width;
    const y = rand() * c.height;
    ctx.fillStyle =
      rand() > 0.5
        ? `rgba(255, 232, 198, ${0.04 + rand() * 0.06})`
        : `rgba(12, 8, 6, ${0.08 + rand() * 0.14})`;
    ctx.fillRect(x, y, 1.5 + rand() * 2, 1 + rand() * 1.5);
  }
  return c;
}

function makeGrainCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 160;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const rand = pseudoRand(8821);
  const img = ctx.createImageData(c.width, c.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = rand() > 0.5 ? 255 : 0;
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = Math.floor(rand() * 10);
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

export function getTextures(ctx: CanvasRenderingContext2D): TextureBundle {
  if (cachedBundle) return cachedBundle;
  if (typeof document === 'undefined') {
    cachedBundle = { soilPattern: null, stonePattern: null, grainCanvas: null };
    return cachedBundle;
  }
  const soilCanvas = makeSoilCanvas();
  const stoneCanvas = makeStoneCanvas();
  const grainCanvas = getQualityTier() === 'low' ? null : makeGrainCanvas();

  cachedBundle = {
    soilPattern: ctx.createPattern(soilCanvas, 'repeat'),
    stonePattern: ctx.createPattern(stoneCanvas, 'repeat'),
    grainCanvas,
  };
  return cachedBundle;
}
