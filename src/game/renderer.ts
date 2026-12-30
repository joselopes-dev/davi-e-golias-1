import { GROUND_Y, SLING_SWEET_END, SLING_SWEET_START, STONE_GRAVITY } from './constants';
import { getQualityTier, getTextures } from './textures';
import {
  ArenaTheme,
  Boss,
  Camera,
  FloatingText,
  GroundStone,
  Particle,
  Player,
  Projectile,
  Sheep,
  Shockwave,
} from './types';
import {
  drawArenaGround,
  drawArenaProps,
  drawForegroundDepth,
  drawParallaxBackground,
  drawSky,
  getSunDirX,
} from './worldArt';

export interface RenderContextData {
  width: number;
  height: number;
  time: number;
  arena: ArenaTheme;
  camera: Camera;
  player: Player;
  boss: Boss | null;
  projectiles: Projectile[];
  shockwaves: Shockwave[];
  groundStones: GroundStone[];
  sheep: Sheep[];
  particles: Particle[];
  floatingTexts: FloatingText[];
  flashAlpha: number;
  flashColor: string;
}

export function getSlingOrigin(player: Player): { x: number; y: number } {
  return {
    x: player.x + player.facing * 8,
    y: player.y - player.h * 0.92,
  };
}

export function getSlingLaunchSpeed(chargeTime: number): {
  speed: number;
  sweetSpot: boolean;
  overcharged: boolean;
  power: number;
} {
  const sweetSpot = chargeTime >= SLING_SWEET_START && chargeTime <= SLING_SWEET_END;
  const overcharged = chargeTime > SLING_SWEET_END;
  if (sweetSpot) {
    return { speed: 1180, sweetSpot: true, overcharged: false, power: 1 };
  }
  if (overcharged) {
    const extra = chargeTime - SLING_SWEET_END;
    const dip = Math.max(0.72, 0.92 - Math.sin(extra * 4) * 0.14);
    return { speed: 560 + (1180 - 560) * dip, sweetSpot: false, overcharged: true, power: dip };
  }
  const t = Math.min(1, chargeTime / SLING_SWEET_START);
  const eased = 1 - Math.pow(1 - t, 1.6);
  return { speed: 560 + (1080 - 560) * eased, sweetSpot: false, overcharged: false, power: eased };
}

export function renderGame(ctx: CanvasRenderingContext2D, data: RenderContextData): void {
  const { width, height, time, arena, camera } = data;
  const sunDir = getSunDirX(arena);
  ctx.save();

  // 1. Sky & Celestial Backdrop (Screen Space)
  drawSky(ctx, width, height, time, arena);

  // 2. Multi-Layer Parallax Hills, Ancient Architecture & Foliage (Screen Space)
  drawParallaxBackground(ctx, width, height, time, arena, camera);

  // 3. World Space Transform
  ctx.save();
  ctx.translate(width / 2 + camera.shakeX, height * 0.69 + camera.shakeY);
  const scale = camera.zoom + camera.zoomPunch;
  ctx.scale(scale, scale);
  ctx.translate(-camera.x, -camera.y);

  // 4. Textured Arena Ground Floor & Reflective Brook
  drawArenaGround(ctx, time, arena);

  // 5. Background Sheep Flock (in Bethlehem pasture)
  if (arena === 'BELEM') {
    for (const s of data.sheep) {
      drawSheep(ctx, s, time, sunDir);
    }
  }

  // 6. Arena Props (war banners, bronze braziers w/ ground firelight pools)
  drawArenaProps(ctx, time, arena);

  // 7. Collectible River Stones
  for (const st of data.groundStones) {
    drawGroundStone(ctx, st, time);
  }

  // 8. Directional Golden-Hour Cast Shadows + Ground Contact AO
  drawShadow(
    ctx,
    data.player.x,
    data.player.y,
    28,
    sunDir,
    data.player.rollTimer > 0 ? 1.18 : 1,
    1.05,
  );
  if (data.boss) {
    const bShadowR = data.boss.w * (data.boss.id === 'GOLIAS' ? 0.62 : 0.56);
    const heightScale = data.boss.id === 'GOLIAS' ? 2.4 : data.boss.id === 'JUIZ_CAMPEAO' ? 1.7 : 1.15;
    drawShadow(
      ctx,
      data.boss.x,
      data.boss.y,
      bShadowR,
      sunDir,
      data.boss.behavior === 'POUNCE' ? 0.88 : 1.06,
      heightScale,
    );
  }

  // 9. Afterimages (dodge-roll ghost trail)
  for (const img of data.player.afterimages) {
    ctx.save();
    ctx.globalAlpha = img.alpha * 0.42;
    drawPlayerSprite(
      ctx,
      {
        ...data.player,
        x: img.x,
        y: img.y,
        facing: img.facing,
        squashX: img.scaleX,
        squashY: img.scaleY,
        rollTimer: img.rolling ? 0.1 : 0,
        slingCharging: false,
        staffTimer: 0,
      },
      time,
      sunDir,
      true,
    );
    ctx.restore();
  }

  // 10. Boss
  if (data.boss) {
    drawBoss(ctx, data.boss, time, sunDir);
  }

  // 11. Player (David)
  drawPlayerSprite(ctx, data.player, time, sunDir, false);

  // 12. Dotted Parabolic Trajectory Preview (when aiming the sling)
  if (data.player.slingCharging && data.player.stones > 0) {
    drawSlingTrajectory(ctx, data.player, data.boss, time);
  }

  // 13. Shockwaves
  for (const sw of data.shockwaves) {
    drawShockwave(ctx, sw, time);
  }

  // 14. Projectiles
  for (const proj of data.projectiles) {
    drawProjectile(ctx, proj, time);
  }

  // 15. Particles
  for (const p of data.particles) {
    drawParticle(ctx, p);
  }

  // 16. Floating Damage & Combat Callouts
  for (const ft of data.floatingTexts) {
    drawFloatingText(ctx, ft);
  }

  ctx.restore(); // End World Space

  // 17. Fast-Scrolling Foreground Silhouette Depth Blades (Screen Space)
  drawForegroundDepth(ctx, width, height, time, arena, camera);

  // 18. Warm Cinematic Vignette + Subtle Film Grain
  drawVignette(ctx, width, height, arena);

  // 19. Screen Impact Flash (Crit / Perfect Dodge / Boss Defeat)
  if (data.flashAlpha > 0.005) {
    ctx.save();
    ctx.fillStyle = data.flashColor;
    ctx.globalAlpha = data.flashAlpha;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  ctx.restore();
}

function drawShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  sunDir: number,
  scaleMult = 1,
  heightFactor = 1,
): void {
  const heightAboveGround = Math.max(0, GROUND_Y - y);
  const airFade = Math.max(0.28, 1 - heightAboveGround / 380) * scaleMult;
  const castOffsetX = -sunDir * (14 * heightFactor + heightAboveGround * 0.08);
  const castLen = radius * (1.28 + Math.abs(sunDir) * 0.55 * heightFactor) * airFade;

  ctx.save();
  // Elongated directional golden-hour cast shadow
  const castGrad = ctx.createRadialGradient(
    x + castOffsetX,
    GROUND_Y + 4,
    radius * 0.15,
    x + castOffsetX,
    GROUND_Y + 4,
    castLen,
  );
  castGrad.addColorStop(0, `rgba(14, 8, 6, ${0.42 * airFade})`);
  castGrad.addColorStop(0.65, `rgba(14, 8, 6, ${0.22 * airFade})`);
  castGrad.addColorStop(1, 'rgba(14, 8, 6, 0)');
  ctx.fillStyle = castGrad;
  ctx.beginPath();
  ctx.ellipse(
    x + castOffsetX,
    GROUND_Y + 4,
    castLen,
    Math.max(5, radius * 0.24 * airFade),
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();

  // Tight ground contact ambient occlusion right beneath feet
  ctx.fillStyle = `rgba(10, 6, 4, ${0.56 * airFade})`;
  ctx.beginPath();
  ctx.ellipse(x, GROUND_Y + 2, radius * 0.86 * airFade, Math.max(3.5, radius * 0.14 * airFade), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSheep(ctx: CanvasRenderingContext2D, s: Sheep, time: number, sunDir: number): void {
  ctx.save();
  const bob =
    s.panicTimer > 0
      ? Math.abs(Math.sin(time * 18 + s.phase)) * 10
      : Math.sin(time * 2.5 + s.phase) * 1.4;
  ctx.translate(s.x, s.y - bob);
  ctx.scale(s.facing * s.scale, s.scale);

  // Directional soft shadow
  ctx.fillStyle = 'rgba(18, 10, 8, 0.38)';
  ctx.beginPath();
  ctx.ellipse(-sunDir * s.facing * 8, bob + 2, 22, 4.8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Articulated legs with hooves
  const legSwing =
    s.panicTimer > 0 ? Math.sin(time * 22 + s.phase) * 7.5 : Math.sin(s.vx * 0.08 + s.phase) * 3.2;
  const legs = [
    { x: -10, s: -legSwing, c: '#241a15' },
    { x: -3.5, s: legSwing, c: '#33251f' },
    { x: 6, s: -legSwing, c: '#241a15' },
    { x: 11.5, s: legSwing, c: '#33251f' },
  ];
  ctx.lineCap = 'round';
  for (const lg of legs) {
    ctx.strokeStyle = lg.c;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(lg.x, -7);
    ctx.lineTo(lg.x + lg.s * 0.45, -1);
    ctx.lineTo(lg.x + lg.s, 4);
    ctx.stroke();
    ctx.fillStyle = '#18110e';
    ctx.fillRect(lg.x + lg.s - 1.6, 2.5, 3.8, 2.4);
  }

  // Drooping woolly tail
  ctx.fillStyle = '#cbbca3';
  ctx.beginPath();
  ctx.ellipse(-20, -13, 5, 6.5, 0.45, 0, Math.PI * 2);
  ctx.fill();

  // Multi-layered shaded fleece body
  const woolGrad = ctx.createLinearGradient(0, -28, 0, -4);
  woolGrad.addColorStop(0, '#fff2d8');
  woolGrad.addColorStop(0.55, s.woolTint);
  woolGrad.addColorStop(1, '#9e8b70');
  ctx.fillStyle = woolGrad;
  ctx.beginPath();
  ctx.ellipse(0, -14, 19.5, 12.5, 0, 0, Math.PI * 2);
  ctx.ellipse(-10, -17, 10.5, 9.2, 0, 0, Math.PI * 2);
  ctx.ellipse(4.5, -19.5, 11.5, 9.5, 0, 0, Math.PI * 2);
  ctx.ellipse(-15, -11.5, 7.5, 7.2, 0, 0, Math.PI * 2);
  ctx.ellipse(11, -14.5, 8.2, 8.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Soft wool curl contours
  ctx.strokeStyle = 'rgba(130, 108, 82, 0.28)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(-6, -15, 5.5, 0.2, 2.6);
  ctx.moveTo(4, -15);
  ctx.arc(4, -16, 4.8, 0.3, 2.5);
  ctx.stroke();

  // Golden sunset rim light on back
  ctx.fillStyle = 'rgba(255, 224, 148, 0.5)';
  ctx.beginPath();
  ctx.ellipse(-1, -24.5, 15, 4.2, -0.05, 0, Math.PI * 2);
  ctx.fill();

  // Sculpted head
  const headDrop = s.grazeTimer > 0 && s.panicTimer <= 0 ? 7.5 : 0;
  const headGrad = ctx.createLinearGradient(14, -22 + headDrop, 24, -10 + headDrop);
  headGrad.addColorStop(0, '#44332a');
  headGrad.addColorStop(1, '#231914');
  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.ellipse(18.5, -16.5 + headDrop, 8.8, 6.2, 0.26, 0, Math.PI * 2);
  ctx.fill();
  // Wool tuft atop head
  ctx.fillStyle = '#f2e4ca';
  ctx.beginPath();
  ctx.ellipse(14.5, -21.5 + headDrop, 4.5, 3, -0.2, 0, Math.PI * 2);
  ctx.fill();
  // Ear
  ctx.fillStyle = '#2d211b';
  ctx.beginPath();
  ctx.ellipse(12.2, -18.5 + headDrop, 5, 2.4, -0.58, 0, Math.PI * 2);
  ctx.fill();
  // Warm eye glint
  ctx.fillStyle = '#f7f1e6';
  ctx.beginPath();
  ctx.arc(20.5, -17.5 + headDrop, 1.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1c1410';
  ctx.beginPath();
  ctx.arc(20.9, -17.4 + headDrop, 0.75, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawGroundStone(ctx: CanvasRenderingContext2D, st: GroundStone, time: number): void {
  const bob = Math.sin(time * 4.2 + st.bobPhase) * 3.5;
  ctx.save();
  ctx.translate(st.x, st.y - 12 + bob);

  // Pulsing water-blue beacon ring
  const pulse = (time * 1.4 + st.bobPhase) % 1;
  ctx.strokeStyle = `rgba(128, 226, 255, ${(1 - pulse) * 0.68})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 10 - bob, 10 + pulse * 19, 3.6 + pulse * 5, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Outer caustic glow halo
  const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 22);
  g.addColorStop(0, 'rgba(182, 238, 255, 0.68)');
  g.addColorStop(1, 'rgba(120, 205, 240, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.fill();

  // Smooth river-worn pebble with shaded volume
  const pGrad = ctx.createLinearGradient(-6, -6, 6, 6);
  pGrad.addColorStop(0, '#eef7fa');
  pGrad.addColorStop(0.45, '#b6cad4');
  pGrad.addColorStop(1, '#5e727c');
  ctx.fillStyle = pGrad;
  ctx.beginPath();
  ctx.ellipse(0, 0, 9, 6.4, -0.2, 0, Math.PI * 2);
  ctx.fill();

  // Wet specular sheen
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.beginPath();
  ctx.ellipse(-2.8, -2.2, 3.6, 1.8, -0.32, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPlayerSprite(
  ctx: CanvasRenderingContext2D,
  p: Player,
  time: number,
  sunDir: number,
  isGhost: boolean,
): void {
  ctx.save();
  ctx.translate(p.x, p.y);

  // Invulnerability blink on hurt (not on dodge-roll)
  if (!isGhost && p.hurtTimer > 0 && Math.floor(time * 24) % 2 === 0) {
    ctx.globalAlpha = 0.56;
  }

  // Golden halo when sling reaches sweet spot
  if (!isGhost && p.slingCharging && p.slingSweetSpot) {
    const pulse = 1 + Math.sin(time * 22) * 0.14;
    const aura = ctx.createRadialGradient(0, -p.h * 0.58, 8, 0, -p.h * 0.58, 62 * pulse);
    aura.addColorStop(0, 'rgba(255, 234, 132, 0.52)');
    aura.addColorStop(0.6, 'rgba(245, 168, 42, 0.22)');
    aura.addColorStop(1, 'rgba(245, 168, 42, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, -p.h * 0.58, 62 * pulse, 0, Math.PI * 2);
    ctx.fill();
  }

  // Flowing indigo-teal shepherd cloak (world-space physics ribbon)
  if (!isGhost && p.capePoints.length >= 2) {
    ctx.save();
    ctx.translate(-p.x, -p.y);
    const first = p.capePoints[0];
    const last = p.capePoints[p.capePoints.length - 1];
    const capeGrad = ctx.createLinearGradient(first.x, first.y - 6, last.x, last.y + 24);
    capeGrad.addColorStop(0, '#3a6e82');
    capeGrad.addColorStop(0.55, '#264b5c');
    capeGrad.addColorStop(1, '#19323d');
    ctx.fillStyle = capeGrad;
    ctx.beginPath();
    ctx.moveTo(first.x, first.y - 6);
    for (let i = 1; i < p.capePoints.length; i++) {
      ctx.lineTo(p.capePoints[i].x, p.capePoints[i].y - 5 + i * 2.5);
    }
    for (let i = p.capePoints.length - 1; i >= 0; i--) {
      ctx.lineTo(p.capePoints[i].x, p.capePoints[i].y + 15 + i * 4.4);
    }
    ctx.closePath();
    ctx.fill();

    // Inner fold shadow & woven gold trim band near hem
    ctx.strokeStyle = 'rgba(255, 212, 132, 0.28)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(first.x, first.y - 4);
    for (let i = 1; i < p.capePoints.length; i++) {
      ctx.lineTo(p.capePoints[i].x, p.capePoints[i].y - 3.5 + i * 2.5);
    }
    ctx.stroke();

    const prev = p.capePoints[p.capePoints.length - 2];
    ctx.strokeStyle = '#e6b85c';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y + 15);
    ctx.lineTo(last.x, last.y + 24);
    ctx.stroke();
    ctx.restore();
  }

  ctx.scale(p.facing * p.squashX, p.squashY);

  // Dynamic tucked dodge-roll somersault
  if (p.rollTimer > 0) {
    const progress = 1 - p.rollTimer / p.rollDuration;
    ctx.translate(0, -25);
    ctx.rotate(progress * Math.PI * 2.2);
    const rollGrad = ctx.createRadialGradient(-4, -5, 4, 0, 0, 24);
    rollGrad.addColorStop(0, isGhost ? '#b5eeff' : '#f4e8d2');
    rollGrad.addColorStop(1, isGhost ? '#4ba3c4' : '#ab9578');
    ctx.fillStyle = rollGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, 22, 17, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = isGhost ? '#5ab7d8' : '#2a5263';
    ctx.beginPath();
    ctx.arc(-3, -3, 15, -0.1, Math.PI * 1.15);
    ctx.fill();

    if (!isGhost) {
      // Gold sash & speed wind arcs
      ctx.strokeStyle = '#9c342a';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, 14, -0.6, 0.9);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 242, 200, 0.58)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, 25, 0.2, 2.35);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  const moving = Math.abs(p.vx) > 25 && p.grounded;
  const airborne = !p.grounded;
  const bob = moving ? Math.abs(Math.sin(p.runCycle)) * 4.5 : Math.sin(time * 3.2) * 1.4;
  const stride = moving ? Math.sin(p.runCycle) : 0;
  const backHipAngle = moving ? -stride * 0.68 : airborne ? 0.52 : -0.06;
  const frontHipAngle = moving ? stride * 0.68 : airborne ? -0.35 : 0.08;
  const backKneeBend = moving ? Math.max(0, stride) * 0.72 + 0.14 : airborne ? 0.68 : 0.05;
  const frontKneeBend = moving ? Math.max(0, -stride) * 0.72 + 0.14 : airborne ? 0.42 : 0.05;

  // Back articulated leg (thigh -> calf -> leather sandal)
  drawDavidLeg(ctx, -3.5, -26 - bob * 0.4, backHipAngle, backKneeBend, true, isGhost);

  // Back arm (balances running & grips pouch/air while aiming)
  const backArmAngle = p.slingCharging
    ? -0.45
    : moving
      ? stride * 0.52
      : airborne
        ? -0.75
        : -0.15;
  ctx.save();
  ctx.translate(-5, -50 - bob);
  ctx.rotate(backArmAngle);
  drawDavidArm(ctx, 0.22, true, isGhost);
  ctx.restore();

  // Front articulated leg
  drawDavidLeg(ctx, 3.5, -26 - bob * 0.4, frontHipAngle, frontKneeBend, false, isGhost);

  // Upper Body (Biblical linen kethoneth tunic, sash, pouch, head, foreground arm)
  ctx.save();
  ctx.translate(0, -bob);
  const lean = p.hurtTimer > 0.18
    ? -0.24
    : moving
      ? 0.16
      : p.slingCharging
        ? -0.12
        : 0;
  ctx.rotate(lean);

  // Tunic skirt & torso with directional shading & linen drape folds
  const tunicGrad = ctx.createLinearGradient(-15, -54, 15, -18);
  if (isGhost) {
    tunicGrad.addColorStop(0, '#9be4ff');
    tunicGrad.addColorStop(1, '#5fb5d6');
  } else {
    tunicGrad.addColorStop(0, '#c8b498');
    tunicGrad.addColorStop(0.55, '#ede0c8');
    tunicGrad.addColorStop(1, '#fff3dc');
  }
  ctx.fillStyle = tunicGrad;
  ctx.beginPath();
  ctx.moveTo(-11.5, -53);
  ctx.lineTo(12, -53);
  ctx.quadraticCurveTo(14.5, -36, 17, -19 + (moving ? Math.abs(stride) * -2 : 0));
  ctx.quadraticCurveTo(0, -16, -17.5, -19 + (moving ? Math.abs(stride) * 2 : 0));
  ctx.quadraticCurveTo(-14, -36, -11.5, -53);
  ctx.closePath();
  ctx.fill();

  // Subtle vertical cloth drapery folds + gold embroidered hem
  if (!isGhost) {
    ctx.strokeStyle = 'rgba(116, 86, 56, 0.25)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-4, -32);
    ctx.lineTo(-6, -19);
    ctx.moveTo(4, -32);
    ctx.lineTo(7, -19);
    ctx.stroke();

    // Embroidered indigo & gold tunic hem stripe
    ctx.strokeStyle = '#31596b';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-16.5, -21.5);
    ctx.quadraticCurveTo(0, -19, 16, -21.5);
    ctx.stroke();

    // Sunlit shoulder & diagonal shepherd sash
    ctx.fillStyle = '#2d5566';
    ctx.beginPath();
    ctx.moveTo(-12, -53);
    ctx.lineTo(-4, -53);
    ctx.lineTo(12, -31);
    ctx.lineTo(5, -31);
    ctx.closePath();
    ctx.fill();

    // Woven crimson & gold waist sash with trailing tie
    const sashGrad = ctx.createLinearGradient(-13, -36, 13, -30);
    sashGrad.addColorStop(0, '#6e1e18');
    sashGrad.addColorStop(0.55, '#a8342a');
    sashGrad.addColorStop(1, '#7a221b');
    ctx.fillStyle = sashGrad;
    ctx.fillRect(-13.2, -35.5, 26.5, 6.2);
    ctx.fillStyle = '#e6b85c';
    ctx.fillRect(-13.2, -35.5, 26.5, 1.4);
    ctx.fillRect(-13.2, -30.5, 26.5, 1.2);
    // Hanging sash tassel
    const tasselSway = moving ? -stride * 4 : Math.sin(time * 3.8) * 1.6;
    ctx.fillStyle = '#9e2c24';
    ctx.beginPath();
    ctx.moveTo(-6, -30);
    ctx.lineTo(-9 + tasselSway, -17);
    ctx.lineTo(-3 + tasselSway, -17);
    ctx.closePath();
    ctx.fill();

    // Leather shepherd's stone pouch on hip with visible smooth river stones!
    ctx.fillStyle = '#52301c';
    ctx.beginPath();
    ctx.ellipse(-9.5, -24.5, 6.5, 7.6, -0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9c6c42';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#6f4226';
    ctx.beginPath();
    ctx.ellipse(-9.5, -28.5, 6.2, 3.2, -0.2, 0, Math.PI * 2);
    ctx.fill();
    // Tiny stones peeking from pouch proportional to player.stones
    const peeking = Math.min(3, p.stones);
    for (let s = 0; s < peeking; s++) {
      ctx.fillStyle = '#d8e7ed';
      ctx.beginPath();
      ctx.arc(-12 + s * 2.5, -29.2, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Neck
  ctx.fillStyle = isGhost ? '#9be4ff' : '#c0875f';
  ctx.fillRect(-2, -57, 7, 7);

  // Sculpted Biblical Head & Face Profile
  ctx.save();
  ctx.translate(1.8, -64.5);
  if (p.slingCharging) ctx.rotate(Math.max(-0.22, Math.min(0.18, p.slingAngle * 0.08)));

  const skinGrad = ctx.createRadialGradient(4, -2, 2, 0, 0, 14);
  if (isGhost) {
    skinGrad.addColorStop(0, '#a8e9ff');
    skinGrad.addColorStop(1, '#5fb5d6');
  } else {
    skinGrad.addColorStop(0, '#e5b085');
    skinGrad.addColorStop(0.65, '#cf9468');
    skinGrad.addColorStop(1, '#9c6442');
  }
  ctx.fillStyle = skinGrad;
  ctx.beginPath();
  ctx.ellipse(0.5, 0, 11.4, 12.2, 0.06, 0, Math.PI * 2);
  ctx.fill();

  if (!isGhost) {
    // Nose bridge & chin contour
    ctx.fillStyle = '#d9a176';
    ctx.beginPath();
    ctx.moveTo(10.5, -2);
    ctx.lineTo(14.2, 2.2);
    ctx.lineTo(10.4, 3.6);
    ctx.closePath();
    ctx.fill();

    // Ear
    ctx.fillStyle = '#bc825b';
    ctx.beginPath();
    ctx.ellipse(-2.5, 1, 2.8, 3.8, -0.1, 0, Math.PI * 2);
    ctx.fill();

    // Curly chestnut hair clusters
    const hairGrad = ctx.createLinearGradient(-12, -13, 8, -2);
    hairGrad.addColorStop(0, '#2a1811');
    hairGrad.addColorStop(0.6, '#4a2b1c');
    hairGrad.addColorStop(1, '#633c26');
    ctx.fillStyle = hairGrad;
    ctx.beginPath();
    ctx.arc(-1.8, -4.5, 12.2, Math.PI * 0.85, Math.PI * 2.15);
    ctx.ellipse(-9.5, 1.5, 5.5, 7.6, 0.25, 0, Math.PI * 2);
    ctx.ellipse(-6.5, -8.5, 6.2, 4.4, -0.3, 0, Math.PI * 2);
    ctx.ellipse(3.5, -10.2, 6, 3.8, 0.2, 0, Math.PI * 2);
    ctx.fill();

    // Woven gold & crimson headband
    ctx.strokeStyle = '#d9a44a';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-11.5, -3.5);
    ctx.quadraticCurveTo(0, -6.5, 11.8, -4.2);
    ctx.stroke();
    ctx.strokeStyle = '#8f2920';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-11, -3.5);
    ctx.quadraticCurveTo(0, -6.5, 11.5, -4.2);
    ctx.stroke();

    // Determined brow & eye
    ctx.strokeStyle = '#2c1911';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(4.2, -2.5);
    ctx.lineTo(10.2, -1.6);
    ctx.stroke();
    ctx.fillStyle = '#fff8eb';
    ctx.beginPath();
    ctx.ellipse(7.6, 0.4, 2.2, 1.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#241711';
    ctx.beginPath();
    ctx.arc(8.3, 0.4, 1.25, 0, Math.PI * 2);
    ctx.fill();

    // Subtle sunlit cheek rim
    if (sunDir * p.facing > 0) {
      ctx.fillStyle = 'rgba(255, 224, 162, 0.28)';
      ctx.beginPath();
      ctx.ellipse(9.2, 4.5, 3, 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Foreground Shepherd's Staff (Cajado) & luminous melee slash arc
  if (!isGhost) {
    if (p.staffTimer > 0) {
      const t = 1 - p.staffTimer / p.staffDuration;
      const startA = p.staffCombo === 0 ? -1.45 : 1.15;
      const endA = p.staffCombo === 0 ? 1.18 : -1.28;
      const ang = startA + (endA - startA) * Math.min(1, t * 1.42);

      // Foreground arm swinging
      ctx.save();
      ctx.translate(4, -49);
      ctx.rotate(ang * 0.55 - 0.1);
      drawDavidArm(ctx, 0.1, false, false);
      ctx.restore();

      ctx.save();
      ctx.translate(9, -43);
      ctx.rotate(ang);
      drawStaffGeometry(ctx);
      ctx.restore();

      // Layered luminous wood/gold swing arc
      ctx.save();
      ctx.translate(10, -40);
      const arcGrad = ctx.createRadialGradient(0, 0, 26, 0, 0, 82);
      arcGrad.addColorStop(0, 'rgba(255, 228, 152, 0)');
      arcGrad.addColorStop(0.72, `rgba(255, 212, 114, ${(1 - t) * 0.78})`);
      arcGrad.addColorStop(1, 'rgba(255, 250, 224, 0)');
      ctx.fillStyle = arcGrad;
      ctx.beginPath();
      ctx.arc(0, 0, 82, -0.96, 0.96);
      ctx.arc(0, 0, 32, 0.96, -0.96, true);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (!p.slingCharging) {
      // Resting/running staff held with foreground arm
      ctx.save();
      ctx.translate(5, -49);
      ctx.rotate(moving ? -stride * 0.45 - 0.18 : -0.25);
      drawDavidArm(ctx, 0.35, false, false);
      ctx.restore();

      ctx.save();
      ctx.translate(9.5, -40);
      ctx.rotate(moving ? -0.68 : -0.34);
      drawStaffGeometry(ctx);
      ctx.restore();
    }
  }

  // Articulated Leather Sling spinning above David's head!
  if (!isGhost && p.slingCharging) {
    const handX = 8;
    const handY = -78;
    // Raised bicep + forearm gripping sling cords
    ctx.strokeStyle = '#cf9468';
    ctx.lineWidth = 6.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(4, -50);
    ctx.lineTo(11, -63);
    ctx.lineTo(handX, handY);
    ctx.stroke();
    ctx.strokeStyle = '#ede0c8';
    ctx.lineWidth = 7.4;
    ctx.beginPath();
    ctx.moveTo(4, -50);
    ctx.lineTo(8, -57);
    ctx.stroke();

    const orbitRx = 35;
    const orbitRy = 11.5;
    const ox = handX + Math.cos(p.slingSpinPhase) * orbitRx;
    const oy = handY - 12 + Math.sin(p.slingSpinPhase) * orbitRy;

    ctx.save();
    // Glowing whirring motion blur ribbon
    ctx.strokeStyle = p.slingSweetSpot
      ? 'rgba(255, 224, 96, 0.9)'
      : 'rgba(244, 232, 202, 0.46)';
    ctx.lineWidth = p.slingSweetSpot ? 4.4 : 2.6;
    ctx.beginPath();
    ctx.ellipse(handX, handY - 12, orbitRx, orbitRy, 0, p.slingSpinPhase - 2.25, p.slingSpinPhase);
    ctx.stroke();

    // Dual braided leather cords from hand to pouch
    ctx.strokeStyle = '#6c4326';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(handX, handY);
    ctx.quadraticCurveTo((handX + ox) * 0.5, (handY + oy) * 0.5 - 3, ox, oy);
    ctx.moveTo(handX + 1.5, handY + 1);
    ctx.quadraticCurveTo((handX + ox) * 0.5 + 2, (handY + oy) * 0.5 + 3, ox, oy);
    ctx.stroke();

    // Leather pouch cradle
    ctx.fillStyle = '#472816';
    ctx.beginPath();
    ctx.ellipse(ox, oy, 7.2, 4.4, p.slingSpinPhase, 0, Math.PI * 2);
    ctx.fill();

    // Glowing smooth river stone in pouch
    if (p.slingSweetSpot) {
      const sg = ctx.createRadialGradient(ox, oy, 2, ox, oy, 15);
      sg.addColorStop(0, 'rgba(255, 246, 156, 0.9)');
      sg.addColorStop(1, 'rgba(255, 192, 56, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(ox, oy, 15, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = p.slingSweetSpot ? '#fff7b2' : '#d6e5eb';
    ctx.beginPath();
    ctx.arc(ox, oy, p.slingSweetSpot ? 5.8 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore(); // torso
  ctx.restore(); // player
}

function drawDavidLeg(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  hipAngle: number,
  kneeBend: number,
  isBack: boolean,
  isGhost: boolean,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(hipAngle);
  const skin = isGhost ? '#86d4ee' : isBack ? '#a8724d' : '#cc9268';
  // Thigh
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.roundRect(-4.2, 0, 8.4, 13.5, 3.5);
  ctx.fill();
  // Shin / Calf
  ctx.translate(0, 12);
  ctx.rotate(-kneeBend);
  ctx.beginPath();
  ctx.roundRect(-3.6, 0, 7.2, 13, 3);
  ctx.fill();
  // Leather biblical strapped sandal
  ctx.fillStyle = isGhost ? '#6ec1df' : isBack ? '#3d2417' : '#573320';
  ctx.beginPath();
  ctx.roundRect(-4, 11.2, 12.2, 4.4, 1.8);
  ctx.fill();
  if (!isGhost) {
    ctx.strokeStyle = '#9e6d42';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-2, 9.5);
    ctx.lineTo(3, 12);
    ctx.moveTo(2.5, 7);
    ctx.lineTo(-2.5, 10);
    ctx.stroke();
  }
  ctx.restore();
}

function drawDavidArm(
  ctx: CanvasRenderingContext2D,
  elbowBend: number,
  isBack: boolean,
  isGhost: boolean,
): void {
  // Short linen sleeve
  ctx.fillStyle = isGhost ? '#90dcf7' : isBack ? '#b8a488' : '#e6d7be';
  ctx.beginPath();
  ctx.roundRect(-4, 0, 8, 9.5, 3.2);
  ctx.fill();
  // Upper arm skin
  ctx.fillStyle = isGhost ? '#86d4ee' : isBack ? '#a6704b' : '#cc9268';
  ctx.beginPath();
  ctx.roundRect(-3, 7, 6, 8, 2.6);
  ctx.fill();
  // Forearm + hand
  ctx.translate(0, 13.5);
  ctx.rotate(-elbowBend);
  ctx.beginPath();
  ctx.roundRect(-2.7, 0, 5.4, 9.5, 2.4);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0.4, 10.5, 3, 0, Math.PI * 2);
  ctx.fill();
}

function drawStaffGeometry(ctx: CanvasRenderingContext2D): void {
  // Carved olive-wood shepherd's crook with warm woodgrain highlight
  const woodGrad = ctx.createLinearGradient(-3, 0, 3, 0);
  woodGrad.addColorStop(0, '#4a2d18');
  woodGrad.addColorStop(0.55, '#7a4f2b');
  woodGrad.addColorStop(1, '#3d2413');
  ctx.strokeStyle = woodGrad;
  ctx.lineWidth = 5.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 23);
  ctx.lineTo(0, -49);
  ctx.arc(8.2, -49, 8.2, Math.PI, 0, false);
  ctx.stroke();

  // Warm rim reflection
  ctx.strokeStyle = 'rgba(255, 222, 152, 0.34)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(1.6, 20);
  ctx.lineTo(1.6, -49);
  ctx.stroke();

  // Leather grip wrapping
  ctx.strokeStyle = '#331e12';
  ctx.lineWidth = 6.2;
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(0, 4);
  ctx.stroke();
}

function drawSlingTrajectory(
  ctx: CanvasRenderingContext2D,
  player: Player,
  boss: Boss | null,
  time: number,
): void {
  const origin = getSlingOrigin(player);
  const { speed, sweetSpot, overcharged } = getSlingLaunchSpeed(player.slingChargeTime);
  const vx = Math.cos(player.slingAngle) * speed;
  const vy = Math.sin(player.slingAngle) * speed;

  ctx.save();
  const dotCount = 22;
  const dtStep = 0.042;
  for (let i = 1; i <= dotCount; i++) {
    const t = i * dtStep + ((time * 0.18) % dtStep);
    const px = origin.x + vx * t;
    const py = origin.y + vy * t + 0.5 * STONE_GRAVITY * t * t;
    if (py > GROUND_Y + 4) break;

    let hitPreview = false;
    if (
      boss &&
      px > boss.x - boss.w * 0.5 &&
      px < boss.x + boss.w * 0.5 &&
      py > boss.y - boss.h &&
      py < boss.y
    ) {
      hitPreview = true;
    }

    const fade = 1 - i / (dotCount + 2);
    const r = sweetSpot ? 5.2 * fade + 1.5 : 3.6 * fade + 1.2;
    ctx.fillStyle = sweetSpot
      ? `rgba(255, 224, 96, ${0.9 * fade})`
      : overcharged
        ? `rgba(255, 138, 92, ${0.7 * fade})`
        : `rgba(245, 238, 220, ${0.72 * fade})`;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();

    if (hitPreview) {
      ctx.strokeStyle = sweetSpot ? '#ffe066' : '#f5efe6';
      ctx.lineWidth = sweetSpot ? 3 : 2;
      ctx.beginPath();
      ctx.arc(px, py, sweetSpot ? 15 + Math.sin(time * 24) * 3 : 11, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
  }
  ctx.restore();
}

function drawBoss(ctx: CanvasRenderingContext2D, b: Boss, time: number, sunDir: number): void {
  ctx.save();
  ctx.translate(b.x, b.y);

  // Defeated fall rotation (Golias falls face-first toward David!)
  if (b.behavior === 'DEFEATED') {
    ctx.rotate(b.defeatDir * b.defeatFallAngle);
  }

  // Telegraph expanding roar ring
  if (b.roarRingTimer > 0) {
    const p = 1 - b.roarRingTimer / 0.65;
    ctx.save();
    ctx.strokeStyle = `rgba(255, 152, 62, ${(1 - p) * 0.85})`;
    ctx.lineWidth = 6 * (1 - p) + 1.5;
    ctx.beginPath();
    ctx.arc(b.facing * (b.w * 0.28), -b.h * 0.68, 28 + p * 185, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Vulnerable spinning golden ring indicator
  if (b.behavior === 'VULNERABLE' || b.behavior === 'STAGGER') {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 222, 92, 0.78)';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.ellipse(0, -b.h - 14, 36, 9.5, 0, time * 4, time * 4 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Telegraph amber/crimson glow aura
  const isFinalTelegraph = b.behavior === 'FINAL_TELEGRAPH';
  const isTelegraph =
    isFinalTelegraph ||
    b.behavior === 'TELEGRAPH_POUNCE' ||
    b.behavior === 'TELEGRAPH_SLAM' ||
    b.behavior === 'TELEGRAPH_CHARGE' ||
    b.behavior === 'TELEGRAPH_JAVELIN' ||
    b.behavior === 'TELEGRAPH_SPEAR' ||
    b.behavior === 'TELEGRAPH_SWORD';
  if (isTelegraph) {
    const pulse = 0.65 + Math.sin(time * (isFinalTelegraph ? 36 : 28)) * 0.28;
    const tg = ctx.createRadialGradient(0, -b.h * 0.55, b.w * 0.12, 0, -b.h * 0.55, b.h * 0.85);
    tg.addColorStop(0, `rgba(255, 118, 52, ${0.42 * pulse})`);
    tg.addColorStop(1, 'rgba(255, 62, 32, 0)');
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.arc(0, -b.h * 0.55, b.h * 0.85, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.scale(b.facing, 1);

  if (b.id === 'LEAO') {
    drawLion(ctx, b, time, isTelegraph);
  } else if (b.id === 'URSO') {
    drawBear(ctx, b, time, isTelegraph);
  } else if (b.id === 'JUIZ_CAMPEAO') {
    drawJudgeChampion(ctx, b, time, isTelegraph, sunDir);
  } else {
    drawGoliath(ctx, b, time, isTelegraph, sunDir);
  }

  // Additive hit flash burst (never source-atop, so backdrop stays clean)
  if (b.flashTimer > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const intensity = Math.min(0.65, b.flashTimer * 6.5);
    const fg = ctx.createRadialGradient(
      0,
      -b.h * 0.52,
      b.w * 0.08,
      0,
      -b.h * 0.52,
      Math.max(b.w, b.h) * 0.65,
    );
    fg.addColorStop(0, `rgba(255, 246, 210, ${intensity})`);
    fg.addColorStop(0.6, `rgba(255, 200, 110, ${intensity * 0.45})`);
    fg.addColorStop(1, 'rgba(255, 180, 90, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(0, -b.h * 0.52, Math.max(b.w, b.h) * 0.65, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();

  // Weak spot diamond glint in world space (exact hitbox alignment!)
  if (b.weakSpotOpen && b.behavior !== 'DEFEATED') {
    const wx = b.x + b.facing * (b.id === 'GOLIAS' ? 14 : 18);
    const wy = b.y + b.weakSpotOffsetY;
    const pulse = 1 + Math.sin(time * 16) * 0.22;
    ctx.save();
    ctx.translate(wx, wy);
    const wg = ctx.createRadialGradient(0, 0, 2, 0, 0, b.weakSpotRadius * 1.95 * pulse);
    wg.addColorStop(0, 'rgba(255, 248, 178, 0.96)');
    wg.addColorStop(0.45, 'rgba(255, 198, 56, 0.56)');
    wg.addColorStop(1, 'rgba(255, 168, 36, 0)');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.arc(0, 0, b.weakSpotRadius * 1.95 * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#fff5bd';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, b.weakSpotRadius * 0.92 * pulse, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    const s = 10.5 * pulse;
    ctx.moveTo(0, -s);
    ctx.lineTo(2.5, -2.5);
    ctx.lineTo(s, 0);
    ctx.lineTo(2.5, 2.5);
    ctx.lineTo(0, s);
    ctx.lineTo(-2.5, 2.5);
    ctx.lineTo(-s, 0);
    ctx.lineTo(-2.5, -2.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawLion(ctx: CanvasRenderingContext2D, b: Boss, time: number, telegraph: boolean): void {
  const breathing = Math.sin(time * 4.5) * 3;
  const crouch = telegraph ? 14 : b.behavior === 'VULNERABLE' ? 10 : 0;
  const pounceStretch = b.behavior === 'POUNCE' ? 1.16 : 1;
  ctx.scale(pounceStretch, 1 / (pounceStretch > 1 ? 1.08 : 1));

  // Whipping tufted tail
  const tailWag = Math.sin(time * (telegraph ? 14 : 6)) * 18;
  ctx.strokeStyle = '#a8722e';
  ctx.lineWidth = 7.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-66, -54 + crouch);
  ctx.quadraticCurveTo(-104, -76 + tailWag, -118, -42 + tailWag * 0.6);
  ctx.stroke();
  ctx.fillStyle = '#3f2210';
  ctx.beginPath();
  ctx.ellipse(-118, -42 + tailWag * 0.6, 12.5, 7.5, 0.35, 0, Math.PI * 2);
  ctx.fill();

  // Back muscular haunch & paw
  const run = Math.abs(b.vx) > 25 ? Math.sin(time * 13) * 18 : 0;
  const backLegGrad = ctx.createLinearGradient(-58, -52, -36, 0);
  backLegGrad.addColorStop(0, '#c28b3b');
  backLegGrad.addColorStop(1, '#7a5220');
  ctx.fillStyle = backLegGrad;
  ctx.beginPath();
  ctx.ellipse(-48 - run * 0.6, -26, 17, 29, 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#996a2a';
  ctx.beginPath();
  ctx.roundRect(-60 - run * 0.6, -8, 25, 11, 4);
  ctx.fill();

  // Muscular shaded torso
  const bodyGrad = ctx.createLinearGradient(0, -96 + crouch, 0, -22 + crouch);
  bodyGrad.addColorStop(0, '#e8b664');
  bodyGrad.addColorStop(0.55, '#c98e3b');
  bodyGrad.addColorStop(1, '#855720');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.ellipse(-10, -56 + crouch + breathing, 63, 34, -0.06, 0, Math.PI * 2);
  ctx.fill();

  // Ribcage & warm cream underbelly contour
  ctx.fillStyle = '#efd6a0';
  ctx.beginPath();
  ctx.ellipse(-10, -33 + crouch + breathing, 43, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(92, 54, 18, 0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(-18, -56 + crouch + breathing, 22, 0.5, 2.2);
  ctx.stroke();

  // Front muscular limb & flexing claws
  const frontGrad = ctx.createLinearGradient(24, -50, 48, 0);
  frontGrad.addColorStop(0, '#dfa752');
  frontGrad.addColorStop(1, '#8f5f24');
  ctx.fillStyle = frontGrad;
  ctx.beginPath();
  ctx.ellipse(34 + run * 0.7, -26 + crouch * 0.4, 15, 29, b.behavior === 'POUNCE' ? -0.62 : -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(24 + run * 0.7, -8, 27, 11, 4);
  ctx.fill();
  if (telegraph || b.behavior === 'POUNCE') {
    ctx.fillStyle = '#fff5e0';
    for (let c = 0; c < 3; c++) {
      ctx.beginPath();
      ctx.moveTo(46 + run * 0.7, -5 + c * 3);
      ctx.lineTo(56 + run * 0.7, -2 + c * 3);
      ctx.lineTo(46 + run * 0.7, -1 + c * 3);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Multi-layered ragged royal mane swaying in wind
  const maneSway = Math.sin(time * 6) * 3;
  const maneGrad = ctx.createRadialGradient(38, -76 + crouch, 10, 38, -72 + crouch, 46);
  maneGrad.addColorStop(0, '#8f5122');
  maneGrad.addColorStop(0.55, '#4d2710');
  maneGrad.addColorStop(1, '#261207');
  ctx.fillStyle = maneGrad;
  ctx.beginPath();
  ctx.ellipse(38 + maneSway * 0.4, -72 + crouch * 1.1 + breathing, 38, 42, 0.2, 0, Math.PI * 2);
  ctx.fill();
  // Ragged outer mane spikes
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 1.55 + Math.PI * 0.55;
    const mx = 34 + Math.cos(a) * 34 + maneSway;
    const my = -72 + crouch * 1.1 + breathing + Math.sin(a) * 38;
    ctx.beginPath();
    ctx.moveTo(mx, my);
    ctx.lineTo(mx + Math.cos(a) * 14, my + Math.sin(a) * 12);
    ctx.lineTo(34 + Math.cos(a + 0.35) * 30, -72 + crouch * 1.1 + breathing + Math.sin(a + 0.35) * 34);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#733e18';
  ctx.beginPath();
  ctx.ellipse(44, -76 + crouch * 1.1 + breathing, 27, 30, 0.15, 0, Math.PI * 2);
  ctx.fill();

  // Expressive Head & Roaring Jaw
  ctx.save();
  ctx.translate(64, -74 + crouch * 1.15 + breathing);
  if (telegraph) ctx.rotate(-0.14);
  if (b.behavior === 'VULNERABLE') ctx.rotate(0.26);

  // Ear
  ctx.fillStyle = '#9e6a2a';
  ctx.beginPath();
  ctx.arc(-8, -19, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3b2114';
  ctx.beginPath();
  ctx.arc(-8, -19, 3.5, 0, Math.PI * 2);
  ctx.fill();

  const headGrad = ctx.createRadialGradient(8, -6, 4, 0, 0, 28);
  headGrad.addColorStop(0, '#ecc072');
  headGrad.addColorStop(0.7, '#c9913d');
  headGrad.addColorStop(1, '#85571e');
  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.ellipse(0, 0, 26, 21, 0, 0, Math.PI * 2);
  ctx.fill();

  // Snout
  ctx.fillStyle = '#dfb062';
  ctx.beginPath();
  ctx.ellipse(18, 4, 13.5, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Whiskers
  ctx.strokeStyle = 'rgba(255, 240, 212, 0.55)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(22, 6);
  ctx.lineTo(36, 4);
  ctx.moveTo(21, 9);
  ctx.lineTo(35, 11);
  ctx.stroke();

  // Open roaring mouth during telegraph/pounce
  if (telegraph || b.behavior === 'POUNCE') {
    ctx.fillStyle = '#471010';
    ctx.beginPath();
    ctx.moveTo(9, 6);
    ctx.lineTo(32, 12);
    ctx.lineTo(13, 22);
    ctx.closePath();
    ctx.fill();
    // Upper & lower fangs
    ctx.fillStyle = '#fff9eb';
    ctx.beginPath();
    ctx.moveTo(22, 9);
    ctx.lineTo(25, 17);
    ctx.lineTo(19, 11);
    ctx.moveTo(20, 20);
    ctx.lineTo(23, 14);
    ctx.lineTo(17, 19);
    ctx.closePath();
    ctx.fill();
  }

  // Intense Eye + scar brow
  ctx.strokeStyle = '#331c0e';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(2, -10);
  ctx.lineTo(14, -7);
  ctx.stroke();
  ctx.fillStyle = telegraph ? '#ff4d2e' : '#ffe066';
  ctx.beginPath();
  ctx.arc(8, -5.5, telegraph ? 4.8 : 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#241008';
  ctx.beginPath();
  ctx.ellipse(9.2, -5.5, 1.3, 2.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Nose
  ctx.fillStyle = '#26140f';
  ctx.beginPath();
  ctx.ellipse(29, 0.2, 4.8, 3.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBear(ctx: CanvasRenderingContext2D, b: Boss, time: number, telegraph: boolean): void {
  const breathing = Math.sin(time * 3.2) * 3.5;
  const rearing = b.behavior === 'TELEGRAPH_SLAM';

  ctx.save();
  if (rearing) {
    ctx.translate(-14, -40);
    ctx.rotate(-0.62);
  }

  const walk = Math.abs(b.vx) > 15 ? Math.sin(time * 8) * 14 : 0;

  // Massive back leg
  const legGrad = ctx.createLinearGradient(-72, -64, -30, 0);
  legGrad.addColorStop(0, '#472c20');
  legGrad.addColorStop(1, '#1e120d');
  ctx.fillStyle = legGrad;
  ctx.beginPath();
  ctx.ellipse(-52 - walk * 0.5, -34, 27, 39, 0.1, 0, Math.PI * 2);
  ctx.fill();

  // Hulking Syrian brown bear torso & shoulder hump
  const torsoGrad = ctx.createLinearGradient(0, -138, 0, -24);
  torsoGrad.addColorStop(0, '#6e4733');
  torsoGrad.addColorStop(0.5, '#472c20');
  torsoGrad.addColorStop(1, '#261610');
  ctx.fillStyle = torsoGrad;
  ctx.beginPath();
  ctx.ellipse(-8, -76 + breathing, 79, 53, -0.08, 0, Math.PI * 2);
  ctx.fill();
  // Shaggy hump highlight
  ctx.fillStyle = '#754c36';
  ctx.beginPath();
  ctx.ellipse(22, -104 + breathing, 43, 35, 0.1, 0, Math.PI * 2);
  ctx.fill();

  // Shaggy fur texture strokes across back & shoulders
  ctx.strokeStyle = 'rgba(26, 14, 10, 0.42)';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  for (let i = -3; i <= 3; i++) {
    const fx = i * 18;
    ctx.beginPath();
    ctx.moveTo(fx, -110 + Math.abs(i) * 5 + breathing);
    ctx.lineTo(fx - 10, -88 + Math.abs(i) * 5 + breathing);
    ctx.stroke();
  }

  // Massive front paw / claw swipe
  ctx.save();
  ctx.translate(42, -52);
  if (rearing) ctx.rotate(-0.7);
  if (b.behavior === 'SLAM') ctx.rotate(0.45);
  const armGrad = ctx.createLinearGradient(-16, -8, 18, 48);
  armGrad.addColorStop(0, '#593728');
  armGrad.addColorStop(1, '#261610');
  ctx.fillStyle = armGrad;
  ctx.beginPath();
  ctx.ellipse(walk * 0.6, 22, 23, 37, -0.1, 0, Math.PI * 2);
  ctx.fill();
  // Curved glinting claws
  ctx.fillStyle = telegraph ? '#ffc252' : '#ded2bc';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(13 + i * 5.2 + walk * 0.6, 47);
    ctx.quadraticCurveTo(25 + i * 5.2 + walk * 0.6, 52, 29 + i * 5.2 + walk * 0.6, 59);
    ctx.lineTo(13 + i * 5.2 + walk * 0.6, 56);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Head
  ctx.save();
  ctx.translate(72, -98 + breathing);
  if (b.behavior === 'VULNERABLE') ctx.rotate(0.32);

  // Round ears
  ctx.fillStyle = '#3b2419';
  ctx.beginPath();
  ctx.arc(-14, -24, 9.5, 0, Math.PI * 2);
  ctx.arc(8, -26, 9.5, 0, Math.PI * 2);
  ctx.fill();

  const bHead = ctx.createRadialGradient(8, -8, 6, 0, 0, 34);
  bHead.addColorStop(0, '#784e38');
  bHead.addColorStop(0.65, '#472c20');
  bHead.addColorStop(1, '#24150f');
  ctx.fillStyle = bHead;
  ctx.beginPath();
  ctx.ellipse(0, 0, 32, 28, 0.1, 0, Math.PI * 2);
  ctx.fill();

  // Broad Syrian snout & wet dark nose
  ctx.fillStyle = '#875c43';
  ctx.beginPath();
  ctx.ellipse(22, 6, 16.5, 12, 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1c120d';
  ctx.beginPath();
  ctx.ellipse(34, 2, 5.5, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Roaring jaw + canines
  if (telegraph) {
    ctx.fillStyle = '#421010';
    ctx.beginPath();
    ctx.moveTo(14, 10);
    ctx.lineTo(37, 16);
    ctx.lineTo(16, 25);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff5de';
    ctx.beginPath();
    ctx.moveTo(27, 13);
    ctx.lineTo(30, 20);
    ctx.lineTo(24, 15);
    ctx.closePath();
    ctx.fill();
  }

  // Fierce eyes
  ctx.fillStyle = telegraph ? '#ff6a2b' : '#f2c14e';
  ctx.beginPath();
  ctx.arc(10, -6, telegraph ? 5 : 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

function drawBronzeMetalGradient(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  time: number,
): CanvasGradient {
  const glint = 0.45 + Math.sin(time * 2.2) * 0.16;
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, '#5c3f1d');
  g.addColorStop(Math.max(0.15, glint - 0.18), '#b88948');
  g.addColorStop(glint, '#f5d284');
  g.addColorStop(Math.min(0.85, glint + 0.18), '#8f6632');
  g.addColorStop(1, '#3b2814');
  return g;
}

function drawJudgeChampion(
  ctx: CanvasRenderingContext2D,
  b: Boss,
  time: number,
  telegraph: boolean,
  sunDir: number,
): void {
  const breath = Math.sin(time * 3.8) * 2.5;
  const walk = Math.abs(b.vx) > 20 ? Math.sin(time * 9) * 0.25 : 0;

  // Flowing crimson war cape with golden hem
  const capeWave = Math.sin(time * 5.2) * 15;
  const capeGrad = ctx.createLinearGradient(-16, -142, -78, -14);
  capeGrad.addColorStop(0, '#8f2424');
  capeGrad.addColorStop(0.65, '#5e1415');
  capeGrad.addColorStop(1, '#380b0c');
  ctx.fillStyle = capeGrad;
  ctx.beginPath();
  ctx.moveTo(-18, -142);
  ctx.quadraticCurveTo(-72 - capeWave, -86, -78 - capeWave * 0.4, -14);
  ctx.lineTo(-10, -24);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#e0b058';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-78 - capeWave * 0.4, -14);
  ctx.lineTo(-10, -24);
  ctx.stroke();

  // Legs with sculpted bronze greaves & sandals
  ctx.save();
  ctx.translate(-14, -56);
  ctx.rotate(-walk);
  ctx.fillStyle = drawBronzeMetalGradient(ctx, -10, 0, 10, 54, time);
  ctx.beginPath();
  ctx.roundRect(-10.5, 0, 21, 52, 4);
  ctx.fill();
  ctx.fillStyle = '#382418';
  ctx.fillRect(-10.5, 50, 24, 6);
  ctx.restore();

  ctx.save();
  ctx.translate(16, -56);
  ctx.rotate(walk);
  ctx.fillStyle = drawBronzeMetalGradient(ctx, -10, 0, 10, 54, time + 0.6);
  ctx.beginPath();
  ctx.roundRect(-10.5, 0, 21, 52, 4);
  ctx.fill();
  ctx.fillStyle = '#382418';
  ctx.fillRect(-10.5, 50, 24, 6);
  ctx.restore();

  // Hammered bronze muscle cuirass
  ctx.save();
  ctx.translate(0, breath);
  ctx.fillStyle = drawBronzeMetalGradient(ctx, -34, -144, 34, -56, time);
  ctx.beginPath();
  ctx.moveTo(-36, -144);
  ctx.lineTo(36, -144);
  ctx.lineTo(29, -56);
  ctx.lineTo(-29, -56);
  ctx.closePath();
  ctx.fill();

  // Sculpted pectoral & abdominal plating lines
  ctx.strokeStyle = 'rgba(46, 28, 14, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-26, -118);
  ctx.quadraticCurveTo(0, -108, 26, -118);
  ctx.moveTo(0, -140);
  ctx.lineTo(0, -78);
  ctx.stroke();

  // Layered leather pteruges war skirt
  ctx.fillStyle = '#471b16';
  ctx.fillRect(-29, -59, 58, 23);
  ctx.strokeStyle = '#c4964c';
  ctx.lineWidth = 1.6;
  for (let px = -22; px <= 22; px += 11) {
    ctx.strokeRect(px - 4.5, -56, 9, 19);
  }
  ctx.fillStyle = '#d4a348';
  ctx.fillRect(-30, -61, 60, 6);

  // Shoulders / Pauldrons
  ctx.fillStyle = drawBronzeMetalGradient(ctx, -46, -148, -16, -126, time + 0.3);
  ctx.beginPath();
  ctx.ellipse(-32, -137, 15, 11, -0.35, 0, Math.PI * 2);
  ctx.ellipse(32, -137, 15, 11, 0.35, 0, Math.PI * 2);
  ctx.fill();

  // Head & Crested Bronze Helmet
  ctx.fillStyle = '#c9936d';
  ctx.beginPath();
  ctx.arc(2, -162, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = drawBronzeMetalGradient(ctx, -18, -186, 24, -152, time + 0.8);
  ctx.beginPath();
  ctx.arc(2, -166, 20.5, Math.PI * 0.88, Math.PI * 2.16);
  ctx.fill();
  // Cheek-guard visor silhouette
  ctx.fillStyle = '#6e4e26';
  ctx.beginPath();
  ctx.moveTo(8, -164);
  ctx.lineTo(21, -158);
  ctx.lineTo(14, -146);
  ctx.lineTo(4, -154);
  ctx.closePath();
  ctx.fill();

  // Flowing horsehair crimson helmet plume
  const plumeSway = Math.sin(time * 5.8) * 3.5;
  const plumeGrad = ctx.createLinearGradient(-32, -198, 18, -176);
  plumeGrad.addColorStop(0, '#6e1616');
  plumeGrad.addColorStop(0.55, '#c73228');
  plumeGrad.addColorStop(1, '#8c1e1a');
  ctx.fillStyle = plumeGrad;
  ctx.beginPath();
  ctx.ellipse(-6 + plumeSway * 0.4, -190, 27, 11.5, -0.22, 0, Math.PI * 2);
  ctx.fill();

  // Intense eyes through visor (brighter crimson rage in Phase 2)
  ctx.fillStyle = telegraph ? '#ff4f2e' : b.shieldBroken ? '#ff7c3a' : '#f2c14e';
  ctx.fillRect(6, -166, 10, 4.5);

  // Subtle rage aura when shield shatters in Phase 2
  if (b.shieldBroken) {
    const rage = ctx.createRadialGradient(0, -110, 12, 0, -110, 108);
    rage.addColorStop(0, 'rgba(255, 110, 48, 0.25)');
    rage.addColorStop(1, 'rgba(255, 62, 28, 0)');
    ctx.fillStyle = rage;
    ctx.beginPath();
    ctx.arc(0, -110, 108, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sunlit rim highlight along helmet edge
  if (sunDir * b.facing > 0) {
    ctx.strokeStyle = 'rgba(255, 228, 152, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(2, -166, 20.5, -0.6, 0.3);
    ctx.stroke();
  }

  // Bronze War Spear (raises high during 1.2s TELEGRAPH_SPEAR exposing weak spot!)
  ctx.save();
  ctx.translate(4, -134);
  const spearRot =
    b.behavior === 'TELEGRAPH_SPEAR' || b.behavior === 'TELEGRAPH_JAVELIN'
      ? -1.25
      : b.behavior === 'TELEGRAPH_SLAM'
        ? -1.65
        : b.behavior === 'SPEAR'
          ? 0.06
          : b.behavior === 'SLAM'
            ? 0.72
            : -0.45;
  ctx.rotate(spearRot);
  // Woodgrain shaft
  ctx.strokeStyle = '#4f3521';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(-78, 0);
  ctx.lineTo(106, 0);
  ctx.stroke();
  // Bronze socket ring & faceted spearhead
  ctx.fillStyle = '#c4954c';
  ctx.fillRect(94, -5.5, 10, 11);
  const bladeGrad = ctx.createLinearGradient(100, -10, 148, 10);
  bladeGrad.addColorStop(0, telegraph ? '#ffe68c' : b.shieldBroken ? '#ff9d4a' : '#f0d8a8');
  bladeGrad.addColorStop(0.5, '#c49b56');
  bladeGrad.addColorStop(1, '#5e421e');
  ctx.fillStyle = bladeGrad;
  ctx.beginPath();
  ctx.moveTo(100, -10.5);
  ctx.lineTo(150, 0);
  ctx.lineTo(100, 10.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Heavy Bronze & Iron Tower Shield (blocks frontal stones while intact!)
  if (b.shieldUp && !b.shieldBroken) {
    ctx.save();
    ctx.translate(46, -98);
    // Dark iron rim backing
    ctx.fillStyle = '#312926';
    ctx.beginPath();
    ctx.ellipse(0, 0, 20, 59, 0, 0, Math.PI * 2);
    ctx.fill();
    // Hammered bronze face
    ctx.fillStyle = drawBronzeMetalGradient(ctx, -14, -52, 18, 52, time + 0.4);
    ctx.beginPath();
    ctx.ellipse(2, 0, 16, 53, 0, 0, Math.PI * 2);
    ctx.fill();
    // Embossed sun ring & battle scratches
    ctx.strokeStyle = '#f5d284';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.ellipse(4, 0, 10.5, 42, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 244, 214, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-4, -24);
    ctx.lineTo(9, -12);
    ctx.moveTo(1, 14);
    ctx.lineTo(10, 28);
    ctx.stroke();
    // Central boss dome
    ctx.fillStyle = '#f0c670';
    ctx.beginPath();
    ctx.arc(12, 0, 8.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

function drawGoliath(
  ctx: CanvasRenderingContext2D,
  b: Boss,
  time: number,
  telegraph: boolean,
  sunDir: number,
): void {
  const breath = Math.sin(time * 2.8) * 3.5;
  const walk = Math.abs(b.vx) > 15 ? Math.sin(time * 6.5) * 0.2 : 0;
  const isFinal = b.behavior === 'FINAL_TELEGRAPH';

  ctx.save();
  // Monumental scale (keeps forehead weak spot aligned to world y = -344!)
  ctx.scale(1.24, 1.24);

  // Massive billowing crimson war cape
  ctx.save();
  const capeWave = Math.sin(time * 3.6) * 20;
  const capeGrad = ctx.createLinearGradient(-22, -244, -128, -14);
  capeGrad.addColorStop(0, '#851f22');
  capeGrad.addColorStop(0.55, '#591214');
  capeGrad.addColorStop(1, '#2b080a');
  ctx.fillStyle = capeGrad;
  ctx.beginPath();
  ctx.moveTo(-26, -242);
  ctx.quadraticCurveTo(-116 - capeWave, -148, -126 - capeWave * 0.35, -14);
  ctx.lineTo(-22, -26);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#dfb056';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(-126 - capeWave * 0.35, -14);
  ctx.lineTo(-22, -26);
  ctx.stroke();
  ctx.restore();

  // Towering riveted bronze greaves & heavy war boots
  ctx.save();
  ctx.translate(-22, -92);
  ctx.rotate(-walk);
  ctx.fillStyle = drawBronzeMetalGradient(ctx, -16, 0, 16, 90, time);
  ctx.beginPath();
  ctx.roundRect(-16.5, 0, 33, 86, 5);
  ctx.fill();
  ctx.fillStyle = '#382317';
  ctx.fillRect(-17, 82, 38, 11);
  ctx.fillStyle = '#e0b76d';
  ctx.beginPath();
  ctx.ellipse(0, 22, 13, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(22, -92);
  ctx.rotate(walk);
  ctx.fillStyle = drawBronzeMetalGradient(ctx, -16, 0, 16, 90, time + 0.5);
  ctx.beginPath();
  ctx.roundRect(-16.5, 0, 33, 86, 5);
  ctx.fill();
  ctx.fillStyle = '#382317';
  ctx.fillRect(-17, 82, 38, 11);
  ctx.fillStyle = '#f0cb7e';
  ctx.beginPath();
  ctx.ellipse(0, 22, 13, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Colossal Bronze Coat-of-Mail Torso
  ctx.save();
  ctx.translate(0, breath);
  ctx.fillStyle = drawBronzeMetalGradient(ctx, -56, -242, 56, -92, time);
  ctx.beginPath();
  ctx.moveTo(-56, -242);
  ctx.lineTo(56, -242);
  ctx.lineTo(44, -92);
  ctx.lineTo(-44, -92);
  ctx.closePath();
  ctx.fill();

  // Overlapping bronze scale mail (coat of mail) with dark bevel & gold glint
  for (let row = 0; row < 6; row++) {
    const ry = -224 + row * 21;
    for (let col = -2; col <= 2; col++) {
      const cx = col * 18 + (row % 2) * 9;
      ctx.strokeStyle = 'rgba(32, 18, 8, 0.45)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(cx, ry + 1.5, 10.5, 0.08, Math.PI - 0.08);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 226, 152, 0.34)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, ry, 10, 0.15, Math.PI - 0.15);
      ctx.stroke();
    }
  }

  // Massive Layered Pauldrons
  ctx.fillStyle = drawBronzeMetalGradient(ctx, -74, -248, -24, -210, time + 0.3);
  ctx.beginPath();
  ctx.ellipse(-49, -228, 25, 19, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = drawBronzeMetalGradient(ctx, 24, -248, 74, -210, time + 0.8);
  ctx.beginPath();
  ctx.ellipse(49, -228, 25, 19, 0.35, 0, Math.PI * 2);
  ctx.fill();

  // Heavy Crimson War Belt & Pteruges Skirt
  ctx.fillStyle = '#4c1618';
  ctx.fillRect(-44, -98, 88, 34);
  ctx.strokeStyle = '#d4a348';
  ctx.lineWidth = 2;
  for (let sx = -36; sx <= 36; sx += 18) {
    ctx.strokeRect(sx - 7, -94, 14, 28);
  }
  ctx.fillStyle = '#d9a84a';
  ctx.fillRect(-45, -104, 90, 9.5);

  // Head & Iconic Bronze Helmet (lifts clearly on guard opening & Phase 3 climax)
  ctx.save();
  ctx.translate(4, -264);
  if (b.behavior === 'VULNERABLE' || b.behavior === 'STAGGER') {
    ctx.rotate(0.24);
  }
  const skinG = ctx.createRadialGradient(8, -6, 6, 0, 0, 28);
  skinG.addColorStop(0, '#d29c72');
  skinG.addColorStop(0.7, '#a8704a');
  skinG.addColorStop(1, '#6e452b');
  ctx.fillStyle = skinG;
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.fill();

  // Thick dark warrior beard
  ctx.fillStyle = '#241610';
  ctx.beginPath();
  ctx.ellipse(4, 15, 20.5, 14.5, 0, 0, Math.PI);
  ctx.fill();

  // Furrowed brow & battle scar
  ctx.strokeStyle = '#331d14';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(2, -9);
  ctx.lineTo(18, -5);
  ctx.stroke();

  // Bronze helmet (lifts dramatically when guard opens or on Phase 3 climax!)
  const helmLift = b.weakSpotOpen ? (isFinal ? -15 : -10) : 0;
  ctx.fillStyle = drawBronzeMetalGradient(ctx, -28, -32 + helmLift, 28, 6 + helmLift, time + 0.2);
  ctx.beginPath();
  ctx.arc(0, -6 + helmLift, 28.5, Math.PI * 0.92, Math.PI * 2.08);
  ctx.fill();
  ctx.strokeStyle = '#f2cc7e';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, -6 + helmLift, 28.5, Math.PI * 0.96, Math.PI * 2.04);
  ctx.stroke();

  // Sunlit rim highlight on helm
  if (sunDir * b.facing > 0) {
    ctx.strokeStyle = 'rgba(255, 238, 178, 0.55)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, -6 + helmLift, 29, -0.8, 0.2);
    ctx.stroke();
  }

  // Towering feathered crimson plume
  const plumeSway = Math.sin(time * 4.5) * 4;
  const pGrad = ctx.createLinearGradient(-46, -54 + helmLift, 22, -24 + helmLift);
  pGrad.addColorStop(0, '#6e1414');
  pGrad.addColorStop(0.55, '#c92a22');
  pGrad.addColorStop(1, '#7a1916');
  ctx.fillStyle = pGrad;
  ctx.beginPath();
  ctx.ellipse(-10 + plumeSway * 0.4, -40 + helmLift, 39, 16.5, -0.25, 0, Math.PI * 2);
  ctx.fill();

  // Fierce eyes
  ctx.fillStyle = isFinal ? '#fff5a6' : telegraph ? '#ff4f2e' : '#ffcf5c';
  ctx.beginPath();
  ctx.arc(10, -2, telegraph ? 4.8 : 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Giant Bronze Shield in front (when guarding in Phase 1/2!)
  if (b.shieldUp) {
    ctx.save();
    ctx.translate(64, -156);
    ctx.fillStyle = '#2d221b';
    ctx.beginPath();
    ctx.ellipse(0, 0, 23, 87, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = drawBronzeMetalGradient(ctx, -18, -78, 22, 78, time + 0.5);
    ctx.beginPath();
    ctx.ellipse(3, 0, 19, 79, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f5d284';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(5, 0, 12.5, 64, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#f0c870';
    ctx.beginPath();
    ctx.arc(14, 0, 10.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Horizontal Broadsword Sweep (Fase 1 & Climax!)
  if (
    b.behavior === 'TELEGRAPH_SWORD' ||
    b.behavior === 'SWORD' ||
    isFinal ||
    b.behavior === 'FINAL_STRIKE'
  ) {
    ctx.save();
    ctx.translate(20, -184);
    const swordRot = isFinal
      ? -1.78
      : b.behavior === 'FINAL_STRIKE'
        ? 0.65
        : b.behavior === 'TELEGRAPH_SWORD'
          ? -1.15
          : -0.9 + b.swordSweepProgress * 1.9;
    ctx.rotate(swordRot);
    // Grip & crossguard
    ctx.fillStyle = '#332218';
    ctx.fillRect(-10, -24, 16, 48);
    ctx.fillStyle = '#d4a348';
    ctx.fillRect(4, -36, 10, 72);
    // Beveled monumental broadsword blade
    const swGrad = ctx.createLinearGradient(14, -14, 205, 14);
    swGrad.addColorStop(0, isFinal ? '#fff1a6' : telegraph ? '#ffcf7a' : '#e6edf2');
    swGrad.addColorStop(0.5, isFinal ? '#ffaa38' : '#a8b4bf');
    swGrad.addColorStop(1, '#5d6670');
    ctx.fillStyle = swGrad;
    ctx.beginPath();
    ctx.moveTo(14, -14);
    ctx.lineTo(176, -10);
    ctx.lineTo(208, 0);
    ctx.lineTo(176, 10);
    ctx.lineTo(14, 14);
    ctx.closePath();
    ctx.fill();
    // Center fuller groove
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(188, 0);
    ctx.stroke();
    ctx.restore();

    if (b.behavior === 'SWORD' || b.behavior === 'FINAL_STRIKE') {
      ctx.save();
      ctx.translate(26, -135);
      const sg = ctx.createRadialGradient(0, 0, 70, 0, 0, 228);
      sg.addColorStop(0, 'rgba(255, 150, 72, 0)');
      sg.addColorStop(0.75, 'rgba(255, 128, 56, 0.56)');
      sg.addColorStop(1, 'rgba(255, 224, 152, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(0, 0, 228, -0.55, 0.55);
      ctx.arc(0, 0, 75, 0.55, -0.55, true);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  } else if (b.spearStuckTimer <= 0) {
    // Weaver's-Beam Colossal Spear
    ctx.save();
    ctx.translate(22, -206);
    const spearRot =
      b.behavior === 'TELEGRAPH_SPEAR' || b.behavior === 'TELEGRAPH_JAVELIN'
        ? -0.95
        : b.behavior === 'SPEAR'
          ? 0.08
          : b.behavior === 'TELEGRAPH_SLAM'
            ? -1.6
            : -0.32;
    ctx.rotate(spearRot);
    ctx.strokeStyle = '#4a311e';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(-120, 0);
    ctx.lineTo(155, 0);
    ctx.stroke();
    ctx.fillStyle = '#c4954c';
    ctx.fillRect(138, -8, 14, 16);
    const tipG = ctx.createLinearGradient(148, -14, 224, 14);
    tipG.addColorStop(0, telegraph ? '#ffe68c' : '#f2d9a8');
    tipG.addColorStop(0.55, '#c49b56');
    tipG.addColorStop(1, '#5e421e');
    ctx.fillStyle = tipG;
    ctx.beginPath();
    ctx.moveTo(148, -14);
    ctx.lineTo(224, 0);
    ctx.lineTo(148, 14);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.restore(); // torso
  ctx.restore(); // monumental scale
}

function drawShockwave(ctx: CanvasRenderingContext2D, sw: Shockwave, time: number): void {
  const alpha = Math.min(1, sw.life / sw.maxLife);
  ctx.save();
  ctx.translate(sw.x, sw.y);
  ctx.globalAlpha = alpha;

  const dir = sw.vx >= 0 ? 1 : -1;
  ctx.scale(dir, 1);

  // Inner glowing wave plume
  const grad = ctx.createLinearGradient(0, -sw.height, 0, 0);
  grad.addColorStop(0, '#fff4c8');
  grad.addColorStop(0.32, sw.color);
  grad.addColorStop(1, 'rgba(54, 34, 18, 0.22)');
  ctx.fillStyle = grad;

  ctx.beginPath();
  ctx.moveTo(-sw.width * 0.58, 4);
  ctx.quadraticCurveTo(
    -sw.width * 0.12,
    -sw.height * (0.94 + Math.sin(time * 24) * 0.09),
    sw.width * 0.48,
    -sw.height * 0.62,
  );
  ctx.lineTo(sw.width * 0.64, 4);
  ctx.closePath();
  ctx.fill();

  // Sharp sunlit crest edge
  ctx.strokeStyle = 'rgba(255, 246, 206, 0.72)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-sw.width * 0.42, -sw.height * 0.18);
  ctx.quadraticCurveTo(-sw.width * 0.05, -sw.height * 0.92, sw.width * 0.48, -sw.height * 0.62);
  ctx.stroke();

  ctx.restore();
}

function drawProjectile(ctx: CanvasRenderingContext2D, proj: Projectile, time: number): void {
  // Motion trail ribbon
  if (proj.trail.length >= 2) {
    ctx.save();
    for (let i = 1; i < proj.trail.length; i++) {
      const a = (i / proj.trail.length) * (proj.critical ? 0.85 : 0.48);
      ctx.strokeStyle = proj.critical
        ? `rgba(255, 224, 96, ${a})`
        : proj.owner === 'PLAYER'
          ? `rgba(220, 238, 248, ${a})`
          : `rgba(255, 132, 72, ${a})`;
      ctx.lineWidth = (i / proj.trail.length) * (proj.critical ? 11 : 5);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(proj.trail[i - 1].x, proj.trail[i - 1].y);
      ctx.lineTo(proj.trail[i].x, proj.trail[i].y);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.save();
  ctx.translate(proj.x, proj.y);
  ctx.rotate(proj.rotation);

  if (proj.kind === 'FALLING_ROCK') {
    ctx.restore();
    const heightAbove = Math.max(0, GROUND_Y - proj.y);
    const shadowScale = Math.max(0.3, 1 - heightAbove / 620);
    ctx.save();
    ctx.strokeStyle = `rgba(255, 162, 66, ${0.75 * shadowScale})`;
    ctx.fillStyle = `rgba(22, 12, 8, ${0.44 * shadowScale})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(
      proj.x,
      GROUND_Y + 2,
      proj.radius * 1.48 * shadowScale,
      6 * shadowScale,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(proj.x, proj.y);
    ctx.rotate(proj.rotation);
    const rockGrad = ctx.createLinearGradient(-proj.radius, -proj.radius, proj.radius, proj.radius);
    rockGrad.addColorStop(0, '#856e58');
    rockGrad.addColorStop(0.55, '#544234');
    rockGrad.addColorStop(1, '#2b2019');
    ctx.fillStyle = rockGrad;
    ctx.beginPath();
    ctx.moveTo(-proj.radius, -proj.radius * 0.4);
    ctx.lineTo(-proj.radius * 0.3, -proj.radius);
    ctx.lineTo(proj.radius * 0.85, -proj.radius * 0.65);
    ctx.lineTo(proj.radius, proj.radius * 0.5);
    ctx.lineTo(-proj.radius * 0.25, proj.radius);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 198, 118, 0.32)';
    ctx.beginPath();
    ctx.arc(-proj.radius * 0.25, -proj.radius * 0.35, proj.radius * 0.42, 0, Math.PI * 2);
    ctx.fill();
  } else if (proj.kind === 'STONE') {
    if (proj.critical) {
      const g = ctx.createRadialGradient(0, 0, 3, 0, 0, 22);
      g.addColorStop(0, 'rgba(255, 244, 152, 0.94)');
      g.addColorStop(0.6, 'rgba(255, 178, 42, 0.44)');
      g.addColorStop(1, 'rgba(255, 178, 42, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();
    }
    const sGrad = ctx.createRadialGradient(-2, -2, 1, 0, 0, proj.radius + 2);
    sGrad.addColorStop(0, proj.critical ? '#fff9d0' : '#f2f8fa');
    sGrad.addColorStop(1, proj.critical ? '#e6a830' : '#738894');
    ctx.fillStyle = sGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, proj.radius + 1.5, proj.radius - 1, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Javelin / Goliath Spear
    const len = proj.kind === 'SPEAR' ? 115 : 44;
    ctx.strokeStyle = '#5c3c22';
    ctx.lineWidth = proj.kind === 'SPEAR' ? 8 : 4;
    ctx.beginPath();
    ctx.moveTo(-len * 0.55, 0);
    ctx.lineTo(len * 0.45, 0);
    ctx.stroke();
    ctx.fillStyle = proj.stuck ? '#b89454' : '#ffe082';
    ctx.beginPath();
    ctx.moveTo(len * 0.42, proj.kind === 'SPEAR' ? -10 : -5);
    ctx.lineTo(len * 0.68, 0);
    ctx.lineTo(len * 0.42, proj.kind === 'SPEAR' ? 10 : 5);
    ctx.closePath();
    ctx.fill();
    if (proj.stuck && Math.sin(time * 8) > 0) {
      ctx.strokeStyle = 'rgba(255, 228, 128, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawParticle(ctx: CanvasRenderingContext2D, p: Particle): void {
  const ratio = Math.max(0, p.life / p.maxLife);
  ctx.save();
  ctx.globalAlpha = p.alpha * ratio;
  if (p.kind === 'RING') {
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 3.5 * ratio;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (1.8 - ratio), 0, Math.PI * 2);
    ctx.stroke();
  } else if (p.kind === 'SPARK') {
    const ang = Math.atan2(p.vy, p.vx);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.size * 2.4, p.size * 0.45, ang, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.kind === 'DUST') {
    // Soft expanding dust puff
    const r = p.size * (1.55 - ratio * 0.65);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * ratio, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawFloatingText(ctx: CanvasRenderingContext2D, ft: FloatingText): void {
  const ratio = Math.max(0, ft.life / ft.maxLife);
  ctx.save();
  ctx.globalAlpha = Math.min(1, ratio * 1.6);
  ctx.font = `700 ${ft.size}px "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(20, 12, 10, 0.85)';
  ctx.strokeText(ft.text, ft.x, ft.y);
  ctx.fillStyle = ft.color;
  ctx.fillText(ft.text, ft.x, ft.y);
  ctx.restore();
}

function drawVignette(ctx: CanvasRenderingContext2D, w: number, h: number, arena: ArenaTheme): void {
  const vig = ctx.createRadialGradient(
    w * 0.5,
    h * 0.5,
    Math.min(w, h) * 0.34,
    w * 0.5,
    h * 0.5,
    Math.max(w, h) * 0.78,
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, arena === 'ELA' ? 'rgba(18, 8, 10, 0.52)' : 'rgba(18, 12, 14, 0.38)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  // Subtle cached atmospheric film grain overlay (skipped on low tier)
  if (getQualityTier() !== 'low') {
    const grain = getTextures(ctx).grainCanvas;
    if (grain) {
      const pat = ctx.createPattern(grain, 'repeat');
      if (pat) {
        ctx.save();
        ctx.globalAlpha = 0.25;
        ctx.fillStyle = pat;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
    }
  }
}
