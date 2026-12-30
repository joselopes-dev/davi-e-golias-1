import { ARENA_HALF_WIDTH, GROUND_Y } from './constants';
import { getQualityTier, getTextures } from './textures';
import type { ArenaTheme, Camera } from './types';

// Returns the horizontal sun direction bias (-1 left, +1 right) for cast ground shadows
export function getSunDirX(arena: ArenaTheme): number {
  return arena === 'BELEM' ? 0.55 : arena === 'JUIZES' ? -0.45 : 0.15;
}

export function drawSky(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
  arena: ArenaTheme,
): void {
  const tier = getQualityTier();
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.88);
  if (arena === 'BELEM') {
    sky.addColorStop(0, '#161326');
    sky.addColorStop(0.22, '#3d2236');
    sky.addColorStop(0.46, '#8f3f2c');
    sky.addColorStop(0.7, '#d97a38');
    sky.addColorStop(0.88, '#f2ba66');
    sky.addColorStop(1, '#fce4a6');
  } else if (arena === 'JUIZES') {
    sky.addColorStop(0, '#0c1221');
    sky.addColorStop(0.26, '#21253a');
    sky.addColorStop(0.54, '#503435');
    sky.addColorStop(0.8, '#9e5938');
    sky.addColorStop(1, '#de9b5a');
  } else {
    sky.addColorStop(0, '#140c16');
    sky.addColorStop(0.22, '#381620');
    sky.addColorStop(0.5, '#782620');
    sky.addColorStop(0.76, '#c45b2c');
    sky.addColorStop(0.92, '#eba24b');
    sky.addColorStop(1, '#fae09e');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Subtle stars at zenith (upper dusk sky)
  if (tier !== 'low') {
    ctx.save();
    for (let i = 0; i < (tier === 'high' ? 32 : 16); i++) {
      const sx = ((i * 197.3) % 1) * w;
      const sy = ((i * 83.7) % 0.24) * h;
      const twinkle = 0.22 + 0.48 * Math.sin(time * (1.5 + (i % 4) * 0.4) + i * 2.1);
      ctx.fillStyle = `rgba(255, 242, 212, ${twinkle * 0.65})`;
      ctx.beginPath();
      ctx.arc(sx, sy, i % 5 === 0 ? 1.5 : 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Sun disk + atmospheric corona + volumetric god rays
  const sunX = arena === 'BELEM' ? w * 0.64 : arena === 'JUIZES' ? w * 0.34 : w * 0.51;
  const sunY = arena === 'BELEM' ? h * 0.46 : arena === 'JUIZES' ? h * 0.5 : h * 0.44;
  const sunPulse = 1 + Math.sin(time * 0.55) * 0.035;
  const sunR = Math.min(w, h) * (arena === 'ELA' ? 0.125 : 0.105) * sunPulse;

  // Atmospheric volumetric god rays
  ctx.save();
  ctx.translate(sunX, sunY);
  const rayCount = tier === 'low' ? 4 : arena === 'ELA' ? 11 : 8;
  const rayLen = Math.max(w, h) * 0.95;
  for (let i = 0; i < rayCount; i++) {
    const baseAngle = -Math.PI * 0.88 + (i / (rayCount - 1)) * Math.PI * 0.76;
    const sway = Math.sin(time * 0.24 + i * 1.15) * 0.035;
    ctx.rotate(baseAngle + sway);
    const rayAlpha =
      (arena === 'ELA' ? 0.14 : arena === 'BELEM' ? 0.11 : 0.085) *
      (0.75 + 0.25 * Math.sin(time * 0.45 + i));
    const rayGrad = ctx.createLinearGradient(0, 0, rayLen, 0);
    rayGrad.addColorStop(0, `rgba(255, 228, 162, ${rayAlpha})`);
    rayGrad.addColorStop(0.55, `rgba(248, 178, 86, ${rayAlpha * 0.32})`);
    rayGrad.addColorStop(1, 'rgba(255, 214, 138, 0)');
    ctx.fillStyle = rayGrad;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(rayLen, -74);
    ctx.lineTo(rayLen, 74);
    ctx.lineTo(0, 10);
    ctx.closePath();
    ctx.fill();
    ctx.rotate(-(baseAngle + sway));
  }
  ctx.restore();

  // Wide atmospheric scattering halo
  const glow = ctx.createRadialGradient(sunX, sunY, sunR * 0.18, sunX, sunY, sunR * 4.4);
  glow.addColorStop(0, 'rgba(255, 246, 214, 0.95)');
  glow.addColorStop(0.22, 'rgba(255, 206, 118, 0.56)');
  glow.addColorStop(0.55, 'rgba(232, 116, 48, 0.22)');
  glow.addColorStop(1, 'rgba(232, 116, 48, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR * 4.4, 0, Math.PI * 2);
  ctx.fill();

  // Sun core disk
  const diskGrad = ctx.createRadialGradient(sunX, sunY - sunR * 0.14, sunR * 0.08, sunX, sunY, sunR);
  diskGrad.addColorStop(0, '#fffdf0');
  diskGrad.addColorStop(0.65, '#ffe59c');
  diskGrad.addColorStop(1, '#f0a642');
  ctx.fillStyle = diskGrad;
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
  ctx.fill();

  // Volumetric layered drifting clouds with shadowed tops & sunlit amber bellies
  const cloudCount = tier === 'low' ? 4 : 7;
  ctx.save();
  for (let i = 0; i < cloudCount; i++) {
    const speed = 5 + i * 1.45;
    const cx = (((i * 270 + time * speed) % (w + 460)) - 230);
    const cy = h * (0.11 + (i % 4) * 0.075);
    const cw = 135 + (i % 3) * 78;
    const ch = 19 + (i % 2) * 12;

    const topCol =
      arena === 'ELA'
        ? 'rgba(54, 20, 24, 0.44)'
        : arena === 'JUIZES'
          ? 'rgba(26, 26, 44, 0.46)'
          : 'rgba(104, 42, 36, 0.34)';
    const rimCol =
      arena === 'ELA'
        ? 'rgba(255, 190, 96, 0.28)'
        : arena === 'JUIZES'
          ? 'rgba(240, 174, 102, 0.2)'
          : 'rgba(255, 224, 140, 0.3)';

    // Dark cloud mass
    ctx.fillStyle = topCol;
    ctx.beginPath();
    ctx.ellipse(cx, cy, cw, ch, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - cw * 0.38, cy - ch * 0.28, cw * 0.56, ch * 0.85, -0.06, 0, Math.PI * 2);
    ctx.ellipse(cx + cw * 0.14, cy - ch * 0.36, cw * 0.46, ch * 0.9, 0.04, 0, Math.PI * 2);
    ctx.ellipse(cx + cw * 0.48, cy + 2, cw * 0.44, ch * 0.68, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sunlit golden underside highlight
    const rimGrad = ctx.createLinearGradient(cx, cy - ch * 0.2, cx, cy + ch * 0.9);
    rimGrad.addColorStop(0, 'rgba(255, 210, 128, 0)');
    rimGrad.addColorStop(1, rimCol);
    ctx.fillStyle = rimGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy + ch * 0.46, cw * 0.88, ch * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Distant soaring birds silhouetted against the sunset sky
  if (tier !== 'low') {
    ctx.save();
    ctx.strokeStyle = 'rgba(38, 18, 18, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const bx = (((i * 340 + time * (20 + i * 3)) % (w + 160)) - 80);
      const by = h * (0.2 + (i % 3) * 0.06) + Math.sin(time * 2 + i) * 6;
      const wing = 5 + Math.sin(time * 7 + i * 1.9) * 4;
      ctx.beginPath();
      ctx.moveTo(bx - 8, by + wing * 0.4);
      ctx.quadraticCurveTo(bx - 3, by - wing, bx, by);
      ctx.quadraticCurveTo(bx + 3, by - wing, bx + 8, by + wing * 0.4);
      ctx.stroke();
    }
    ctx.restore();
  }
}

export function drawParallaxBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
  arena: ArenaTheme,
  camera: Camera,
): void {
  const horizonY = h * 0.67;
  const sunDir = getSunDirX(arena);

  // Layer 1 (0.06x): Distant jagged Judean mountains with sunlit ridge facets
  drawFacetedMountainRange(
    ctx,
    w,
    h,
    horizonY - 38,
    camera.x * 0.06,
    arena === 'BELEM' ? '#693432' : arena === 'JUIZES' ? '#2c293d' : '#4f2226',
    arena === 'BELEM' ? 'rgba(255, 194, 114, 0.24)' : arena === 'JUIZES' ? 'rgba(220, 152, 92, 0.16)' : 'rgba(255, 174, 96, 0.22)',
    sunDir,
    [
      { p: -0.05, y: 24 },
      { p: 0.1, y: -54 },
      { p: 0.2, y: -28 },
      { p: 0.34, y: -96 },
      { p: 0.46, y: -42 },
      { p: 0.58, y: -112 },
      { p: 0.72, y: -48 },
      { p: 0.86, y: -82 },
      { p: 1.05, y: 20 },
    ],
  );

  // Aerial perspective haze band between Layer 1 & Layer 2
  drawHazeBand(
    ctx,
    w,
    horizonY - 82,
    horizonY + 26,
    arena === 'BELEM' ? 'rgba(248, 176, 98, 0.16)' : arena === 'JUIZES' ? 'rgba(180, 118, 86, 0.13)' : 'rgba(232, 128, 72, 0.16)',
  );

  // Layer 2 (0.15x): Terraced hills + ancient biblical hilltop town / stone watchtower
  const midColor = arena === 'BELEM' ? '#4a2520' : arena === 'JUIZES' ? '#231f2e' : '#36171a';
  drawFacetedMountainRange(
    ctx,
    w,
    h,
    horizonY + 12,
    camera.x * 0.15,
    midColor,
    arena === 'BELEM' ? 'rgba(245, 184, 102, 0.16)' : 'rgba(224, 148, 88, 0.12)',
    sunDir,
    [
      { p: -0.05, y: 14 },
      { p: 0.14, y: -46 },
      { p: 0.28, y: -18 },
      { p: 0.44, y: -58 },
      { p: 0.62, y: -24 },
      { p: 0.78, y: -54 },
      { p: 0.92, y: -16 },
      { p: 1.05, y: 14 },
    ],
  );

  // Ancient stone buildings on distant ridge for authentic biblical worldbuilding
  if (arena === 'BELEM') {
    const townX = w * 0.28 - camera.x * 0.15;
    const townY = horizonY - 26;
    drawDistantBiblicalTown(ctx, townX, townY, time);
  } else if (arena === 'JUIZES') {
    const ruinX = w * 0.72 - camera.x * 0.16;
    drawAncientAqueductRuins(ctx, ruinX, horizonY - 12);
  }

  // Layer 3 (0.22x): Opposing Israelite & Philistine armies in Valley of Elah
  if (arena === 'ELA') {
    drawElahArmies(ctx, w, horizonY, camera.x * 0.22, time);
  }

  // Second subtle mist band
  drawHazeBand(
    ctx,
    w,
    horizonY - 18,
    horizonY + 52,
    arena === 'ELA' ? 'rgba(186, 86, 52, 0.16)' : arena === 'BELEM' ? 'rgba(242, 182, 104, 0.14)' : 'rgba(140, 92, 68, 0.12)',
  );

  // Layer 4 (0.31x): Near ridge + gnarled olive trees / rocky limestone cliffs
  const nearColor = arena === 'BELEM' ? '#2c1b15' : arena === 'JUIZES' ? '#18151d' : '#241214';
  drawHillLayer(ctx, w, h, horizonY + 38, camera.x * 0.31, nearColor, [
    { p: -0.05, y: 12 },
    { p: 0.2, y: -18 },
    { p: 0.48, y: 6 },
    { p: 0.74, y: -26 },
    { p: 1.05, y: 10 },
  ]);

  if (arena === 'BELEM') {
    const offsets = [-390, -140, 120, 380, 640, 920, 1220];
    for (let i = 0; i < offsets.length; i++) {
      const baseX = offsets[i];
      const tx = baseX - camera.x * 0.32 + w * 0.5;
      const ty = horizonY + 34;
      if (tx < -140 || tx > w + 140) continue;
      if (i % 3 === 1) {
        drawCypressTree(ctx, tx, ty, 0.85 + (i % 2) * 0.18, time + i);
      } else {
        drawOliveTree(ctx, tx, ty, 0.9 + Math.sin(baseX) * 0.14, time + i * 0.7);
      }
    }
  } else if (arena === 'JUIZES') {
    drawCanyonMonoliths(ctx, w, horizonY, camera.x * 0.29);
  }
}

function drawHazeBand(
  ctx: CanvasRenderingContext2D,
  w: number,
  topY: number,
  bottomY: number,
  color: string,
): void {
  const g = ctx.createLinearGradient(0, topY, 0, bottomY);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.55, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, topY, w, bottomY - topY);
}

function drawFacetedMountainRange(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  baseY: number,
  offsetX: number,
  baseColor: string,
  rimColor: string,
  sunDir: number,
  points: { p: number; y: number }[],
): void {
  ctx.save();
  const worldPts = points.map((pt) => {
    const x = pt.p * w;
    const wave = Math.sin((pt.p * 4.2 + offsetX * 0.0022) * Math.PI) * 14;
    return { x, y: baseY + pt.y + wave };
  });

  // Main silhouette
  ctx.fillStyle = baseColor;
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (const pt of worldPts) ctx.lineTo(pt.x, pt.y);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // Sunlit geological ridge facets on peaks facing the sun
  ctx.fillStyle = rimColor;
  for (let i = 1; i < worldPts.length - 1; i++) {
    const prev = worldPts[i - 1];
    const peak = worldPts[i];
    const next = worldPts[i + 1];
    if (peak.y < prev.y && peak.y < next.y) {
      const litSide = sunDir >= 0 ? next : prev;
      ctx.beginPath();
      ctx.moveTo(peak.x, peak.y);
      ctx.lineTo(litSide.x, litSide.y + 18);
      ctx.lineTo(peak.x + (sunDir >= 0 ? 18 : -18), baseY + 60);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawHillLayer(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  baseY: number,
  offsetX: number,
  color: string,
  points: { p: number; y: number }[],
): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (const pt of points) {
    const x = pt.p * w;
    const wave = Math.sin((pt.p * 4.5 + offsetX * 0.002) * Math.PI) * 13;
    ctx.lineTo(x, baseY + pt.y + wave);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawDistantBiblicalTown(ctx: CanvasRenderingContext2D, x: number, y: number, time: number): void {
  ctx.save();
  ctx.translate(x, y);
  // Cluster of Judean limestone houses & flat roofs + watchtower
  const houses = [
    { dx: -68, dy: 8, w: 28, h: 18 },
    { dx: -38, dy: 0, w: 32, h: 26 },
    { dx: -4, dy: -8, w: 22, h: 38, dome: true },
    { dx: 22, dy: 4, w: 30, h: 22 },
    { dx: 54, dy: 10, w: 26, h: 16 },
  ];
  for (const hs of houses) {
    ctx.fillStyle = '#361c1a';
    ctx.fillRect(hs.dx, hs.dy, hs.w, hs.h);
    // Warm sunlit wall side
    ctx.fillStyle = 'rgba(242, 178, 96, 0.28)';
    ctx.fillRect(hs.dx + hs.w - 6, hs.dy, 6, hs.h);
    if (hs.dome) {
      ctx.fillStyle = '#3f221f';
      ctx.beginPath();
      ctx.arc(hs.dx + hs.w / 2, hs.dy, hs.w * 0.45, Math.PI, 0);
      ctx.fill();
    }
    // Tiny flickering oil-lamp window
    const glow = 0.55 + Math.sin(time * 3 + hs.dx) * 0.2;
    ctx.fillStyle = `rgba(255, 204, 112, ${glow})`;
    ctx.fillRect(hs.dx + hs.w * 0.4, hs.dy + hs.h * 0.36, 4, 5);
  }
  ctx.restore();
}

function drawAncientAqueductRuins(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#1e1923';
  ctx.strokeStyle = 'rgba(232, 160, 92, 0.2)';
  ctx.lineWidth = 2;
  for (let i = -2; i <= 2; i++) {
    const ax = i * 42;
    ctx.fillRect(ax - 8, -58, 16, 86);
    if (i < 2) {
      ctx.fillRect(ax + 8, -58, 26, 12);
      ctx.beginPath();
      ctx.arc(ax + 21, -38, 13, Math.PI, 0);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawElahArmies(
  ctx: CanvasRenderingContext2D,
  w: number,
  horizonY: number,
  offset: number,
  time: number,
): void {
  ctx.save();
  for (let i = -3; i <= 14; i++) {
    const x = w * 0.02 + i * 88 - (offset % 176);
    const isIsrael = x < w * 0.48;
    const y = horizonY - (isIsrael ? 12 : 20) + Math.sin(i * 1.9) * 8;

    // Two staggered ranks of distant soldiers
    for (let rank = 0; rank < 2; rank++) {
      const ry = y + rank * 7;
      for (let s = -1; s <= 1; s++) {
        const sx = x + s * 13 + rank * 5;
        ctx.fillStyle = isIsrael
          ? rank === 0
            ? '#1d2738'
            : '#28364a'
          : rank === 0
            ? '#2a1214'
            : '#3d191b';
        ctx.fillRect(sx - 3.2, ry - 4, 6.4, 22);
        // Helmet / head
        ctx.beginPath();
        ctx.arc(sx, ry - 7.5, 3.8, 0, Math.PI * 2);
        ctx.fill();
        if (!isIsrael) {
          // Tiny bronze plume silhouette
          ctx.fillStyle = 'rgba(180, 48, 38, 0.72)';
          ctx.fillRect(sx - 2, ry - 12.5, 4, 3);
        }
        // Spears & glint tips
        ctx.strokeStyle = isIsrael ? 'rgba(54, 72, 98, 0.85)' : 'rgba(64, 26, 28, 0.85)';
        ctx.lineWidth = 1.4;
        const tipY = ry - 30 - ((Math.abs(i + s + rank) % 2) * 8);
        ctx.beginPath();
        ctx.moveTo(sx + 4, ry + 18);
        ctx.lineTo(sx + 4, tipY);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 222, 148, 0.45)';
        ctx.fillRect(sx + 3.2, tipY - 2, 1.8, 3);
      }
    }

    // Tents & Fluttering Army Standards
    if (i % 2 === 0) {
      ctx.fillStyle = isIsrael ? '#1e2733' : '#2b1416';
      ctx.beginPath();
      ctx.moveTo(x - 18, y + 20);
      ctx.lineTo(x, y - 6);
      ctx.lineTo(x + 18, y + 20);
      ctx.closePath();
      ctx.fill();
      // Lit tent flap
      ctx.fillStyle = 'rgba(255, 198, 112, 0.14)';
      ctx.beginPath();
      ctx.moveTo(x, y - 6);
      ctx.lineTo(x + 18, y + 20);
      ctx.lineTo(x + 4, y + 20);
      ctx.closePath();
      ctx.fill();

      const wave = Math.sin(time * 4.2 + i) * 6;
      ctx.strokeStyle = '#33251c';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(x - 24, y + 20);
      ctx.lineTo(x - 24, y - 48);
      ctx.stroke();
      ctx.fillStyle = isIsrael ? 'rgba(68, 134, 194, 0.92)' : 'rgba(168, 34, 34, 0.92)';
      ctx.beginPath();
      ctx.moveTo(x - 24, y - 46);
      ctx.quadraticCurveTo(x - 24 + (isIsrael ? 12 : -12), y - 40 + wave * 0.4, x - 24 + (isIsrael ? 22 : -22) + wave, y - 36);
      ctx.lineTo(x - 24, y - 26);
      ctx.closePath();
      ctx.fill();

      // Campfire & glow
      const flick = 0.72 + Math.sin(time * 10 + i * 2) * 0.25;
      const fg = ctx.createRadialGradient(x + 20, y + 16, 1, x + 20, y + 16, 16);
      fg.addColorStop(0, `rgba(255, 186, 82, ${flick * 0.75})`);
      fg.addColorStop(1, 'rgba(255, 118, 38, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(x + 20, y + 16, 16, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawCanyonMonoliths(
  ctx: CanvasRenderingContext2D,
  w: number,
  horizonY: number,
  offset: number,
): void {
  const cols = [-540, -240, 80, 360, 660, 960];
  for (let idx = 0; idx < cols.length; idx++) {
    const px = cols[idx] - offset + w * 0.5;
    if (px < -140 || px > w + 140) continue;
    ctx.save();
    if (idx % 2 === 0) {
      // Multi-faceted weathered limestone cliff monolith
      ctx.fillStyle = '#201a24';
      ctx.beginPath();
      ctx.moveTo(px - 50, horizonY + 46);
      ctx.lineTo(px - 32, horizonY - 72);
      ctx.lineTo(px + 4, horizonY - 116);
      ctx.lineTo(px + 38, horizonY - 56);
      ctx.lineTo(px + 58, horizonY + 46);
      ctx.closePath();
      ctx.fill();

      // Lit rock face
      ctx.fillStyle = 'rgba(218, 148, 86, 0.16)';
      ctx.beginPath();
      ctx.moveTo(px + 4, horizonY - 116);
      ctx.lineTo(px - 32, horizonY - 72);
      ctx.lineTo(px - 10, horizonY + 46);
      ctx.lineTo(px + 10, horizonY + 46);
      ctx.closePath();
      ctx.fill();
    } else {
      // Fluted ancient stone column ruin
      ctx.fillStyle = '#1d1820';
      ctx.fillRect(px - 15, horizonY - 86, 30, 130);
      ctx.fillStyle = '#2f2730';
      ctx.fillRect(px - 22, horizonY - 96, 44, 11);
      ctx.fillStyle = 'rgba(235, 162, 94, 0.25)';
      ctx.fillRect(px - 15, horizonY - 86, 5, 130);
      ctx.fillStyle = 'rgba(10, 6, 8, 0.32)';
      ctx.fillRect(px - 3, horizonY - 86, 3, 130);
      ctx.fillRect(px + 7, horizonY - 86, 3, 130);
    }
    ctx.restore();
  }
}

function drawOliveTree(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  time: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Elongated sunset cast ground shadow
  ctx.fillStyle = 'rgba(16, 8, 6, 0.36)';
  ctx.beginPath();
  ctx.ellipse(-28, 6, 48, 9, -0.05, 0, Math.PI * 2);
  ctx.fill();

  // Gnarled twisted bark trunk
  ctx.fillStyle = '#211410';
  ctx.beginPath();
  ctx.moveTo(-13, 8);
  ctx.quadraticCurveTo(-18, -22, -6, -48);
  ctx.lineTo(6, -48);
  ctx.quadraticCurveTo(13, -24, 14, 8);
  ctx.closePath();
  ctx.fill();

  // Warm rim highlight on bark
  ctx.strokeStyle = 'rgba(230, 162, 82, 0.24)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(9, 4);
  ctx.quadraticCurveTo(9, -22, 4, -46);
  ctx.stroke();

  // Reached forked branches
  ctx.strokeStyle = '#211410';
  ctx.lineWidth = 5.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-2, -40);
  ctx.quadraticCurveTo(-22, -52, -32, -68);
  ctx.moveTo(2, -42);
  ctx.quadraticCurveTo(18, -54, 30, -64);
  ctx.moveTo(0, -44);
  ctx.lineTo(4, -76);
  ctx.stroke();

  // Swaying multi-tone olive foliage clusters
  const sway = Math.sin(time * 1.1 + x * 0.02) * 3.5;
  const clusters = [
    { cx: -28 + sway, cy: -70, rx: 32, ry: 18, c: '#262d20' },
    { cx: 26 + sway * 1.1, cy: -66, rx: 30, ry: 17, c: '#2a3223' },
    { cx: 0 + sway * 1.2, cy: -86, rx: 38, ry: 22, c: '#303927' },
    { cx: -14 + sway * 1.1, cy: -82, rx: 24, ry: 14, c: '#3b4730' },
  ];
  for (const cl of clusters) {
    ctx.fillStyle = cl.c;
    ctx.beginPath();
    ctx.ellipse(cl.cx, cl.cy, cl.rx, cl.ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Golden sunset rim crown
  ctx.fillStyle = 'rgba(242, 182, 92, 0.28)';
  ctx.beginPath();
  ctx.ellipse(6 + sway * 1.2, -96, 26, 9, 0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCypressTree(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  time: number,
): void {
  const sway = Math.sin(time * 1.25 + x * 0.015) * 4;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  ctx.fillStyle = 'rgba(16, 8, 6, 0.34)';
  ctx.beginPath();
  ctx.ellipse(-18, 5, 22, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#1e130e';
  ctx.fillRect(-4, -18, 8, 22);

  ctx.fillStyle = '#1e281d';
  ctx.beginPath();
  ctx.moveTo(-14, -14);
  ctx.quadraticCurveTo(-18 + sway * 0.3, -64, sway, -124);
  ctx.quadraticCurveTo(18 + sway * 0.3, -64, 14, -14);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(235, 174, 88, 0.22)';
  ctx.beginPath();
  ctx.moveTo(2, -16);
  ctx.quadraticCurveTo(14 + sway * 0.3, -64, sway, -122);
  ctx.quadraticCurveTo(8 + sway * 0.2, -62, 10, -16);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawArenaGround(
  ctx: CanvasRenderingContext2D,
  time: number,
  arena: ArenaTheme,
): void {
  const left = -ARENA_HALF_WIDTH - 680;
  const right = ARENA_HALF_WIDTH + 680;
  const totalW = right - left;
  const textures = getTextures(ctx);

  // Base earth/stone gradient
  const groundGrad = ctx.createLinearGradient(0, GROUND_Y - 12, 0, GROUND_Y + 460);
  if (arena === 'BELEM') {
    groundGrad.addColorStop(0, '#786036');
    groundGrad.addColorStop(0.08, '#4e3c24');
    groundGrad.addColorStop(0.32, '#2c1f15');
    groundGrad.addColorStop(1, '#120d0a');
  } else if (arena === 'JUIZES') {
    groundGrad.addColorStop(0, '#5e4b39');
    groundGrad.addColorStop(0.1, '#3d2f26');
    groundGrad.addColorStop(0.38, '#201815');
    groundGrad.addColorStop(1, '#0f0b0a');
  } else {
    groundGrad.addColorStop(0, '#704f32');
    groundGrad.addColorStop(0.1, '#473020');
    groundGrad.addColorStop(0.34, '#241711');
    groundGrad.addColorStop(1, '#100a08');
  }
  ctx.fillStyle = groundGrad;
  ctx.fillRect(left, GROUND_Y - 4, totalW, 540);

  // Overlay procedural cached soil/stone strata texture!
  const pat = arena === 'BELEM' ? textures.soilPattern : textures.stonePattern;
  if (pat) {
    ctx.save();
    ctx.globalAlpha = arena === 'BELEM' ? 0.85 : 0.72;
    ctx.fillStyle = pat;
    ctx.fillRect(left, GROUND_Y - 2, totalW, 380);
    ctx.restore();
  }

  // Sunlit topsoil rim crust
  const rimGrad = ctx.createLinearGradient(0, GROUND_Y - 6, 0, GROUND_Y + 18);
  rimGrad.addColorStop(
    0,
    arena === 'BELEM' ? 'rgba(252, 208, 122, 0.68)' : 'rgba(245, 174, 96, 0.52)',
  );
  rimGrad.addColorStop(1, 'rgba(247, 198, 108, 0)');
  ctx.fillStyle = rimGrad;
  ctx.fillRect(left, GROUND_Y - 6, totalW, 24);

  // Bethlehem pasture grass tufts, flowers & animated reflective brook
  if (arena === 'BELEM') {
    ctx.save();
    for (let x = -ARENA_HALF_WIDTH - 240; x <= ARENA_HALF_WIDTH + 240; x += 38) {
      const sway = Math.sin(time * 2.4 + x * 0.04) * 3;
      const gh = 8 + (Math.abs(x * 17) % 11);
      ctx.strokeStyle = x % 76 === 0 ? '#a88c48' : '#736535';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, GROUND_Y + 2);
      ctx.quadraticCurveTo(x + sway * 0.5, GROUND_Y - gh * 0.6, x + sway - 3, GROUND_Y - gh);
      ctx.moveTo(x + 5, GROUND_Y + 2);
      ctx.quadraticCurveTo(x + 5 + sway * 0.6, GROUND_Y - gh * 0.45, x + sway + 7, GROUND_Y - gh * 0.8);
      ctx.stroke();
    }

    // Animated biblical brook with sky reflections & glistening ripples
    const brookGrad = ctx.createLinearGradient(0, GROUND_Y + 24, 0, GROUND_Y + 72);
    brookGrad.addColorStop(0, '#1e3e4a');
    brookGrad.addColorStop(0.32, '#3d7b8f');
    brookGrad.addColorStop(0.68, '#285666');
    brookGrad.addColorStop(1, '#122830');
    ctx.fillStyle = brookGrad;
    ctx.beginPath();
    ctx.moveTo(left, GROUND_Y + 34);
    for (let x = left; x <= right; x += 96) {
      ctx.lineTo(x, GROUND_Y + 31 + Math.sin(x * 0.009 + time * 0.8) * 3.8);
    }
    ctx.lineTo(right, GROUND_Y + 72);
    ctx.lineTo(left, GROUND_Y + 72);
    ctx.closePath();
    ctx.fill();

    // Warm golden reflection shimmer from the sunset sky
    const refl = ctx.createLinearGradient(120, GROUND_Y + 30, 520, GROUND_Y + 68);
    refl.addColorStop(0, 'rgba(255, 200, 108, 0)');
    refl.addColorStop(0.5, 'rgba(255, 214, 128, 0.28)');
    refl.addColorStop(1, 'rgba(255, 200, 108, 0)');
    ctx.fillStyle = refl;
    ctx.fillRect(100, GROUND_Y + 30, 440, 42);

    // Caustic animated ripple highlights
    ctx.strokeStyle = 'rgba(255, 238, 192, 0.45)';
    ctx.lineWidth = 1.8;
    for (let x = -ARENA_HALF_WIDTH - 160; x <= ARENA_HALF_WIDTH + 160; x += 72) {
      const rx = x + ((time * 32) % 72);
      const ry = GROUND_Y + 44 + Math.sin(x * 0.1 + time * 2.4) * 3.5;
      ctx.beginPath();
      ctx.moveTo(rx - 15, ry);
      ctx.lineTo(rx + 15, ry);
      ctx.stroke();
    }

    // Wet smooth river stones lining the brook edge
    for (let x = -ARENA_HALF_WIDTH - 80; x <= ARENA_HALF_WIDTH + 80; x += 118) {
      ctx.fillStyle = '#53626b';
      ctx.beginPath();
      ctx.ellipse(x, GROUND_Y + 32, 12, 5.5, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(220, 240, 250, 0.45)';
      ctx.beginPath();
      ctx.ellipse(x - 3, GROUND_Y + 30, 5, 2, -0.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Arena limit carved boulder cairns with cast shadows
  for (const side of [-1, 1] as const) {
    const bx = side * (ARENA_HALF_WIDTH + 24);
    ctx.save();
    // Cast shadow
    ctx.fillStyle = 'rgba(12, 6, 4, 0.42)';
    ctx.beginPath();
    ctx.ellipse(bx - 16, GROUND_Y + 6, 48, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Multi-layered limestone boulder
    ctx.fillStyle = arena === 'BELEM' ? '#584738' : '#3d302a';
    ctx.beginPath();
    ctx.moveTo(bx - 38, GROUND_Y + 12);
    ctx.lineTo(bx - 32, GROUND_Y - 18);
    ctx.lineTo(bx - 8, GROUND_Y - 36);
    ctx.lineTo(bx + 24, GROUND_Y - 26);
    ctx.lineTo(bx + 40, GROUND_Y + 12);
    ctx.closePath();
    ctx.fill();

    // Sunlit bevel highlight
    ctx.fillStyle = 'rgba(255, 208, 132, 0.25)';
    ctx.beginPath();
    ctx.moveTo(bx - 8, GROUND_Y - 36);
    ctx.lineTo(bx + 24, GROUND_Y - 26);
    ctx.lineTo(bx + 8, GROUND_Y - 6);
    ctx.lineTo(bx - 14, GROUND_Y - 14);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

export function drawArenaProps(
  ctx: CanvasRenderingContext2D,
  time: number,
  arena: ArenaTheme,
): void {
  if (arena === 'JUIZES') {
    const bannerXs = [-660, -340, 340, 660];
    for (let i = 0; i < bannerXs.length; i++) {
      const bx = bannerXs[i];
      const tilt = i < 2 ? 0.08 : -0.08;
      const wave = Math.sin(time * 4.2 + i * 1.6) * 16;
      ctx.save();
      ctx.translate(bx, GROUND_Y - 2);

      // Banner pole ground shadow
      ctx.fillStyle = 'rgba(14, 8, 6, 0.36)';
      ctx.beginPath();
      ctx.ellipse(-20, 4, 34, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(tilt);
      // Stone cairn base
      ctx.fillStyle = '#2e2420';
      ctx.beginPath();
      ctx.ellipse(0, 0, 26, 12, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = 'rgba(235, 174, 102, 0.2)';
      ctx.beginPath();
      ctx.ellipse(4, -6, 12, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      // Wood grain spear pole
      ctx.strokeStyle = '#402a1d';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(0, 4);
      ctx.lineTo(0, -198);
      ctx.stroke();

      // Bronze gleaming finial
      const tipGrad = ctx.createLinearGradient(-5, -214, 5, -190);
      tipGrad.addColorStop(0, '#ffe49c');
      tipGrad.addColorStop(1, '#8c6028');
      ctx.fillStyle = tipGrad;
      ctx.beginPath();
      ctx.moveTo(-6, -190);
      ctx.lineTo(0, -216);
      ctx.lineTo(6, -190);
      ctx.closePath();
      ctx.fill();

      // Detailed tattered crimson banner with gold fringe
      const dir = i % 2 === 0 ? 1 : -1;
      const bGrad = ctx.createLinearGradient(0, -180, dir * 58, -110);
      bGrad.addColorStop(0, '#6e1618');
      bGrad.addColorStop(0.55, '#962223');
      bGrad.addColorStop(1, '#4f1012');
      ctx.fillStyle = bGrad;
      ctx.beginPath();
      ctx.moveTo(0, -182);
      ctx.quadraticCurveTo(dir * (26 + wave * 0.6), -172, dir * (58 + wave), -154);
      ctx.lineTo(dir * (42 + wave * 0.7), -138);
      ctx.lineTo(dir * (60 + wave * 0.9), -116);
      ctx.quadraticCurveTo(dir * (26 + wave * 0.4), -122, 0, -110);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#e6b85c';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, -148);
      ctx.quadraticCurveTo(dir * (20 + wave * 0.4), -145, dir * (38 + wave * 0.6), -140);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Warm bronze fire braziers with cast dynamic ground light pools
  if (arena === 'JUIZES' || arena === 'ELA') {
    const braziers = arena === 'JUIZES' ? [-560, 0, 560] : [-650, 650];
    for (const bx of braziers) {
      const flicker = 1 + Math.sin(time * 13 + bx) * 0.14;
      ctx.save();
      ctx.translate(bx, GROUND_Y - 4);

      // Cast firelight pool onto the arena floor!
      const pool = ctx.createRadialGradient(0, 8, 6, 0, 8, 128 * flicker);
      pool.addColorStop(0, 'rgba(255, 168, 64, 0.28)');
      pool.addColorStop(1, 'rgba(255, 108, 32, 0)');
      ctx.fillStyle = pool;
      ctx.beginPath();
      ctx.ellipse(0, 8, 128 * flicker, 22, 0, 0, Math.PI * 2);
      ctx.fill();

      // Ornate bronze tripod stand
      ctx.fillStyle = '#291e18';
      ctx.beginPath();
      ctx.moveTo(-22, 4);
      ctx.lineTo(-6, -98);
      ctx.lineTo(6, -98);
      ctx.lineTo(22, 4);
      ctx.lineTo(14, 4);
      ctx.lineTo(0, -72);
      ctx.lineTo(-14, 4);
      ctx.closePath();
      ctx.fill();

      // Riveted bronze bowl
      const bowl = ctx.createLinearGradient(-28, -106, 28, -86);
      bowl.addColorStop(0, '#4d3320');
      bowl.addColorStop(0.5, '#966b38');
      bowl.addColorStop(1, '#362316');
      ctx.fillStyle = bowl;
      ctx.beginPath();
      ctx.moveTo(-30, -106);
      ctx.lineTo(30, -106);
      ctx.lineTo(20, -84);
      ctx.lineTo(-20, -84);
      ctx.closePath();
      ctx.fill();

      // Ambient fire glow halo
      const g = ctx.createRadialGradient(0, -124, 6, 0, -124, 92 * flicker);
      g.addColorStop(0, 'rgba(255, 224, 128, 0.72)');
      g.addColorStop(0.45, 'rgba(235, 112, 36, 0.26)');
      g.addColorStop(1, 'rgba(235, 108, 38, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, -124, 92 * flicker, 0, Math.PI * 2);
      ctx.fill();

      // Layered flame tongues
      ctx.fillStyle = '#ff7d26';
      ctx.beginPath();
      ctx.moveTo(-17, -104);
      ctx.quadraticCurveTo(-10, -144 * flicker, 0, -158 * flicker);
      ctx.quadraticCurveTo(12, -138 * flicker, 17, -104);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd966';
      ctx.beginPath();
      ctx.moveTo(-10, -104);
      ctx.quadraticCurveTo(-2, -136 * flicker, 10, -104);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff9d6';
      ctx.beginPath();
      ctx.ellipse(0, -110, 6, 10 * flicker, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

export function drawForegroundDepth(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
  arena: ArenaTheme,
  camera: Camera,
): void {
  if (getQualityTier() === 'low') return;
  // Subtle fast-scrolling foreground silhouette blades at 1.24x parallax for cinematic depth!
  ctx.save();
  ctx.fillStyle = arena === 'BELEM' ? 'rgba(18, 11, 8, 0.62)' : 'rgba(14, 8, 8, 0.56)';
  const step = 128;
  const shift = -(camera.x * 0.24) % step;
  for (let x = shift - step; x < w + step; x += step) {
    const sway = Math.sin(time * 2.1 + x * 0.02) * 5;
    const bh = 18 + (Math.abs(Math.floor(x)) % 18);
    ctx.beginPath();
    ctx.moveTo(x - 10, h + 2);
    ctx.quadraticCurveTo(x + sway * 0.5, h - bh, x + sway + 4, h - bh - 12);
    ctx.lineTo(x + 12, h + 2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
