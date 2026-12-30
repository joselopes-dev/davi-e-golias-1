import { audio } from './audio';
import {
  ARENA_HALF_WIDTH,
  CHAPTER_INTRO_TEXT,
  GOLIATH_ARMOR_TEST_LINE,
  GOLIATH_DIALOGUE,
  GRAVITY,
  GROUND_Y,
  HITSTOP_CRIT,
  HITSTOP_DECISIVE_CLIMAX,
  HITSTOP_GOLIATH_HEAD,
  HITSTOP_PERFECT_DODGE,
  HITSTOP_SLAM,
  HITSTOP_STAFF,
  PLAYER_ACCEL_AIR,
  PLAYER_ACCEL_GROUND,
  PLAYER_DECEL_AIR,
  PLAYER_DECEL_GROUND,
  PLAYER_JUMP_CUT,
  PLAYER_JUMP_VELOCITY,
  PLAYER_ROLL_COOLDOWN,
  PLAYER_ROLL_COST,
  PLAYER_ROLL_DURATION,
  PLAYER_ROLL_IFRAMES,
  PLAYER_ROLL_SPEED,
  PLAYER_SPEED,
  PROLOGUE_DIALOGUE,
  STONE_GRAVITY,
} from './constants';
import { getSlingLaunchSpeed, getSlingOrigin, renderGame } from './renderer';
import { getMaxParticles } from './textures';
import {
  loadSaveData,
  markBlessingUnlocked,
  markBossDefeated,
  markFullRunVictory,
} from './storage';
import {
  ArenaTheme,
  BlessingId,
  Boss,
  BossId,
  Camera,
  FloatingText,
  GameState,
  GroundStone,
  HudSnapshot,
  InputState,
  Particle,
  Player,
  Projectile,
  RunStats,
  SaveData,
  Sheep,
  Shockwave,
} from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private hudThrottle = 0;
  private width = 1280;
  private height = 720;
  private dpr = 1;

  private state: GameState = 'MENU';
  private arena: ArenaTheme = 'BELEM';
  private lastCheckpoint: GameState = 'CHEFE_1_LEAO_URSO';
  private paused = false;
  private time = 0;
  private hitstopTimer = 0;
  private slowMoTimer = 0;

  private flashAlpha = 0;
  private flashColor = '#fff4d4';
  private nextEntityId = 1;

  private player: Player;
  private boss: Boss | null = null;
  private projectiles: Projectile[] = [];
  private shockwaves: Shockwave[] = [];
  private groundStones: GroundStone[] = [];
  private sheep: Sheep[] = [];
  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];
  private camera: Camera;

  private dialogueIndex = 0;
  private bannerTitle: string | null = null;
  private bannerSubtitle: string | null = null;
  private bannerTimer = 0;
  private bannerDuration = 2.6;

  private chefe1SubWave: 1 | 2 = 1;
  private transitionTimer = 0;
  private pendingNextState: GameState | null = null;
  private pendingWave2 = false;
  private nextChapterAfterCamp: GameState | null = null;
  private campTitle = 'Acampamento e Preparação';
  private blessings: BlessingId[] = [];
  private goliathArmorTested = false;
  private groundStoneSpawnTimer = 5.0;
  private ambientParticleTimer = 0;
  private footstepDustTimer = 0;
  private prevSweetSpot = false;

  private saveData: SaveData = loadSaveData();
  private bossRushBoss: BossId | null = null;
  private noDamageMode = false;
  private isNewRecord = false;

  private stats: RunStats = {
    elapsedTime: 0,
    criticalHits: 0,
    perfectDodges: 0,
    damageTaken: 0,
    stonesThrown: 0,
    stonesHit: 0,
    bossesDefeated: 0,
  };

  public input: InputState = {
    left: false,
    right: false,
    up: false,
    down: false,
    jump: false,
    jumpJustPressed: false,
    rollJustPressed: false,
    staffJustPressed: false,
    slingHeldKey: false,
    slingHeldMouse: false,
    slingHeldTouch: false,
    mouseScreenX: 640,
    mouseScreenY: 360,
    touchMoveX: 0,
    touchAimActive: false,
    touchAimVecX: 1,
    touchAimVecY: -0.25,
  };

  constructor(canvas: HTMLCanvasElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;
    this.onHudUpdate = onHudUpdate;

    this.player = this.createPlayer(-340);
    this.camera = {
      x: -60,
      y: -90,
      zoom: 0.92,
      targetX: -60,
      targetY: -90,
      targetZoom: 0.92,
      shakePower: 0,
      shakeX: 0,
      shakeY: 0,
      zoomPunch: 0,
    };
    this.sheep = this.createFlock();
    this.resize();
  }

  private createPlayer(startX: number): Player {
    const capePoints = Array.from({ length: 5 }, (_, i) => ({
      x: startX - i * 8,
      y: GROUND_Y - 48 + i * 2,
    }));
    return {
      x: startX,
      y: GROUND_Y,
      vx: 0,
      vy: 0,
      w: 36,
      h: 76,
      facing: 1,
      grounded: true,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      jumpHeld: false,

      hp: this.getMaxHp(),
      maxHp: this.getMaxHp(),
      hpTrail: this.getMaxHp(),
      stamina: 100,
      maxStamina: 100,
      staminaRegenDelay: 0,

      stones: 5,
      maxStones: 5,
      stoneReloadTimer: 0,
      stoneReloadDuration: this.getStoneReloadDuration(),

      rollTimer: 0,
      rollDuration: PLAYER_ROLL_DURATION,
      rollCooldown: 0,
      rollDir: 1,
      invulnTimer: 0,
      hurtTimer: 0,
      perfectDodgeAwarded: false,

      staffTimer: 0,
      staffDuration: 0.24,
      staffCooldown: 0,
      staffCombo: 0,
      staffHitBoss: false,

      slingCharging: false,
      slingChargeTime: 0,
      slingAngle: -0.25,
      slingSpinPhase: 0,
      slingPower: 0,
      slingSweetSpot: false,
      slingOvercharged: false,
      slingReleaseAnim: 0,
      slingReleaseAngle: 0,

      runCycle: 0,
      squashX: 1,
      squashY: 1,
      capePoints,
      afterimages: [],
    };
  }

  private createFlock(): Sheep[] {
    const positions = [-610, -520, -450, -300, -190, -85, 40, 175];
    const tints = ['#efe7d6', '#e6dbc6', '#f4ede0', '#ddd0ba'];
    return positions.map((x, i) => ({
      x,
      y: GROUND_Y - 12 - (i % 2) * 8,
      vx: 0,
      vy: 0,
      facing: i % 3 === 0 ? -1 : 1,
      scale: 0.85 + (i % 3) * 0.12,
      phase: i * 1.17,
      panicTimer: 0,
      grazeTimer: 2 + (i % 4),
      woolTint: tints[i % tints.length],
    }));
  }

  private createBoss(id: BossId): Boss {
    if (id === 'LEAO') {
      return {
        id,
        name: 'O Leão da Colina',
        subtitle: 'Predador das Pastagens',
        x: 360,
        y: GROUND_Y,
        vx: 0,
        vy: 0,
        w: 156,
        h: 112,
        facing: -1,
        grounded: true,
        hp: 260,
        maxHp: 260,
        hpTrail: 260,
        phase: 1,
        behavior: 'INTRO',
        stateTimer: 0.9,
        stateDuration: 0.9,
        attackPatternIndex: 0,
        attackHitPlayer: false,
        flashTimer: 0,
        roarRingTimer: 0.65,
        animTime: 0,
        targetX: 360,
        shieldUp: false,
        shieldBroken: false,
        weakSpotOpen: false,
        weakSpotOffsetY: -78,
        weakSpotRadius: 20,
        spearStuckTimer: 0,
        stepTimer: 0,
        defeatFallAngle: 0,
        defeatDir: -1,
        damageMultiplier: 1,
        swordSweepProgress: 0,
      };
    }
    if (id === 'URSO') {
      return {
        id,
        name: 'O Urso das Pedras',
        subtitle: 'Fúria do Ribeiro',
        x: 440,
        y: GROUND_Y,
        vx: 0,
        vy: 0,
        w: 178,
        h: 146,
        facing: -1,
        grounded: true,
        hp: 340,
        maxHp: 340,
        hpTrail: 340,
        phase: 1,
        behavior: 'INTRO',
        stateTimer: 1.1,
        stateDuration: 1.1,
        attackPatternIndex: 0,
        attackHitPlayer: false,
        flashTimer: 0,
        roarRingTimer: 0.65,
        animTime: 0,
        targetX: 440,
        shieldUp: false,
        shieldBroken: false,
        weakSpotOpen: false,
        weakSpotOffsetY: -108,
        weakSpotRadius: 22,
        spearStuckTimer: 0,
        stepTimer: 0,
        defeatFallAngle: 0,
        defeatDir: -1,
        damageMultiplier: 1,
        swordSweepProgress: 0,
      };
    }
    if (id === 'JUIZ_CAMPEAO') {
      return {
        id,
        name: 'Comandante Filisteu',
        subtitle: 'Campeão de Guerra',
        x: 380,
        y: GROUND_Y,
        vx: 0,
        vy: 0,
        w: 108,
        h: 190,
        facing: -1,
        grounded: true,
        hp: 500,
        maxHp: 500,
        hpTrail: 500,
        phase: 1,
        behavior: 'INTRO',
        stateTimer: 1.0,
        stateDuration: 1.0,
        attackPatternIndex: 0,
        attackHitPlayer: false,
        flashTimer: 0,
        roarRingTimer: 0.65,
        animTime: 0,
        targetX: 380,
        shieldUp: true,
        shieldBroken: false,
        weakSpotOpen: false,
        weakSpotOffsetY: -158,
        weakSpotRadius: 20,
        spearStuckTimer: 0,
        stepTimer: 0,
        defeatFallAngle: 0,
        defeatDir: -1,
        damageMultiplier: 1,
        swordSweepProgress: 0,
      };
    }
    // Golias de Gate (Escala Monumental!)
    return {
      id: 'GOLIAS',
      name: 'Golias de Gate',
      subtitle: 'O Gigante do Vale de Elá',
      x: 420,
      y: GROUND_Y,
      vx: 0,
      vy: 0,
      w: 170,
      h: 365,
      facing: -1,
      grounded: true,
      hp: 700,
      maxHp: 700,
      hpTrail: 700,
      phase: 1,
      behavior: 'INTRO',
      stateTimer: 1.3,
      stateDuration: 1.3,
      attackPatternIndex: 0,
      attackHitPlayer: false,
      flashTimer: 0,
      roarRingTimer: 0.65,
      animTime: 0,
      targetX: 420,
      shieldUp: true,
      shieldBroken: false,
      weakSpotOpen: false,
      weakSpotOffsetY: -344,
      weakSpotRadius: 28,
      spearStuckTimer: 0,
      stepTimer: 0.7,
      defeatFallAngle: 0,
      defeatDir: -1,
      damageMultiplier: 1,
      swordSweepProgress: 0,
    };
  }

  private countBlessing(id: BlessingId): number {
    return this.blessings.filter((b) => b === id).length;
  }

  private getMaxHp(): number {
    if (this.noDamageMode) return 1;
    return 100 + this.countBlessing('FE_INABALAVEL') * 20;
  }

  private getCritDamageMult(): number {
    return 1 + this.countBlessing('PEDRAS_LISAS') * 0.35;
  }

  private getStoneReloadDuration(): number {
    const stacks = this.countBlessing('PEDRAS_LISAS');
    return 2.7 * Math.pow(0.8, stacks);
  }

  private getRollStaminaCost(): number {
    const stacks = this.countBlessing('AGILIDADE_PASTOR');
    return Math.round(PLAYER_ROLL_COST * Math.pow(0.7, stacks));
  }

  private getStaminaRegen(): number {
    return 34 * (1 + this.countBlessing('AGILIDADE_PASTOR') * 0.25);
  }

  private getPlayerSpeed(): number {
    return PLAYER_SPEED * (1 + this.countBlessing('AGILIDADE_PASTOR') * 0.12);
  }

  private getRollIframes(): number {
    return PLAYER_ROLL_IFRAMES + this.countBlessing('FE_INABALAVEL') * 0.1;
  }

  public start(): void {
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      this.update(dt);
      this.render();

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
    this.emitHud();
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    audio.stopSlingWhir();
    audio.stopBattleMusic();
  }

  public resize(): void {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    const w = Math.max(320, rect?.width || window.innerWidth);
    const h = Math.max(240, rect?.height || window.innerHeight);
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.width = w;
    this.height = h;
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  public startNewGame(noDamage = false): void {
    audio.unlock();
    this.bossRushBoss = null;
    this.noDamageMode = noDamage;
    this.isNewRecord = false;
    this.resetStats();
    this.enterState('PROLOGO_REBANHO');
  }

  public startSingleBoss(bossId: BossId, noDamage = false): void {
    audio.unlock();
    this.bossRushBoss = bossId;
    this.noDamageMode = noDamage;
    this.isNewRecord = false;
    this.resetStats();
    if (bossId === 'LEAO' || bossId === 'URSO') {
      this.arena = 'BELEM';
      this.lastCheckpoint = 'CHEFE_1_LEAO_URSO';
      this.chefe1SubWave = bossId === 'LEAO' ? 1 : 2;
      this.state = 'CHEFE_1_LEAO_URSO';
      this.paused = false;
      this.projectiles = [];
      this.shockwaves = [];
      this.groundStones = [];
      this.floatingTexts = [];
      this.particles = [];
      this.player = this.createPlayer(-360);
      this.sheep = this.createFlock();
      this.panicFlock(2.4);
      this.boss = this.createBoss(bossId);
      this.spawnGroundStone(-480);
      this.showBanner(this.boss.name, noDamage ? 'Desafio Sem Sofrer Dano' : this.boss.subtitle, 2.5);
      audio.playRoar(bossId === 'LEAO' ? 1.05 : 0.78);
      audio.startBattleMusic('BELEM');
      this.addShake(11);
      this.emitHud();
    } else if (bossId === 'JUIZ_CAMPEAO') {
      this.enterState('CHEFE_2_JUIZES');
    } else {
      this.enterState('CHEFE_3_GOLIAS');
    }
  }

  public setNoDamageMode(enabled: boolean): void {
    this.noDamageMode = enabled;
    this.emitHud();
  }

  public jumpToChapter(target: GameState): void {
    audio.unlock();
    this.bossRushBoss = null;
    this.isNewRecord = false;
    this.resetStats();
    this.enterState(target);
  }

  public retryCurrentBoss(): void {
    audio.unlock();
    this.isNewRecord = false;
    if (this.bossRushBoss) {
      this.startSingleBoss(this.bossRushBoss, this.noDamageMode);
      return;
    }
    this.enterState(this.lastCheckpoint);
  }

  public returnToMenu(): void {
    audio.stopSlingWhir();
    audio.stopBattleMusic();
    this.bossRushBoss = null;
    this.paused = false;
    this.enterState('MENU');
  }

  public togglePause(): void {
    if (
      this.state === 'CHEFE_1_LEAO_URSO' ||
      this.state === 'CHEFE_2_JUIZES' ||
      this.state === 'CHEFE_3_GOLIAS'
    ) {
      this.paused = !this.paused;
      if (this.paused) {
        audio.stopSlingWhir();
        audio.stopBattleMusic();
      } else {
        audio.startBattleMusic(this.arena);
        if (this.boss) audio.setMusicIntensity(this.boss.phase);
      }
      this.emitHud();
    }
  }

  public toggleMute(): void {
    audio.unlock();
    audio.toggleMute();
    this.emitHud();
  }

  public getState(): GameState {
    return this.state;
  }

  public advanceDialogue(): void {
    audio.unlock();
    if (this.state === 'PROLOGO_REBANHO') {
      if (this.dialogueIndex + 1 < PROLOGUE_DIALOGUE.length) {
        this.dialogueIndex++;
        if (this.dialogueIndex === 1) {
          audio.playRoar(1.1);
          audio.playSheepBleat();
          this.panicFlock(2.6);
          this.addShake(8);
        }
        this.emitHud();
      } else {
        this.enterState('CHEFE_1_LEAO_URSO');
      }
      return;
    }
    if (this.state === 'PROLOGO_GOLIAS') {
      if (this.goliathArmorTested) {
        this.enterState('CHEFE_3_GOLIAS');
      } else if (this.dialogueIndex + 1 < GOLIATH_DIALOGUE.length) {
        this.dialogueIndex++;
        this.emitHud();
      }
    }
  }

  public testSaulArmor(): void {
    audio.unlock();
    if (this.state !== 'PROLOGO_GOLIAS') return;
    this.goliathArmorTested = true;
    audio.playShieldClang();
    this.addShake(5);
    this.emitHud();
  }

  public refuseSaulArmor(): void {
    audio.unlock();
    if (this.state !== 'PROLOGO_GOLIAS') return;
    audio.playSweetSpotChime();
    this.enterState('CHEFE_3_GOLIAS');
  }

  public chooseBlessing(id: BlessingId): void {
    audio.unlock();
    if (this.state !== 'ACAMPAMENTO') return;
    this.blessings.push(id);
    this.saveData = markBlessingUnlocked(this.saveData, id);
    audio.playSweetSpotChime();
    const target = this.nextChapterAfterCamp ?? 'CHEFE_2_JUIZES';
    this.nextChapterAfterCamp = null;
    this.enterState(target);
  }

  private resetStats(): void {
    this.blessings = [];
    this.stats = {
      elapsedTime: 0,
      criticalHits: 0,
      perfectDodges: 0,
      damageTaken: 0,
      stonesThrown: 0,
      stonesHit: 0,
      bossesDefeated: 0,
    };
  }

  private showBanner(title: string, subtitle: string, duration = 2.6): void {
    this.bannerTitle = title;
    this.bannerSubtitle = subtitle;
    this.bannerTimer = duration;
    this.bannerDuration = duration;
  }

  private enterState(next: GameState): void {
    this.state = next;
    this.paused = false;
    this.hitstopTimer = 0;
    this.slowMoTimer = 0;
    this.transitionTimer = 0;
    this.pendingNextState = null;
    this.pendingWave2 = false;
    this.projectiles = [];
    this.shockwaves = [];
    this.groundStones = [];
    this.floatingTexts = [];
    this.particles = [];
    this.prevSweetSpot = false;
    audio.stopSlingWhir();

    if (next === 'MENU') {
      this.arena = 'BELEM';
      this.player = this.createPlayer(-220);
      this.boss = null;
      this.sheep = this.createFlock();
      this.bannerTitle = null;
      this.bannerTimer = 0;
      audio.stopBattleMusic();
    } else if (next === 'PROLOGO_REBANHO') {
      this.arena = 'BELEM';
      this.dialogueIndex = 0;
      this.player = this.createPlayer(-260);
      this.boss = null;
      this.sheep = this.createFlock();
      this.bannerTitle = null;
      this.bannerTimer = 0;
      audio.stopBattleMusic();
    } else if (next === 'PROLOGO_GOLIAS') {
      this.arena = 'ELA';
      this.dialogueIndex = 0;
      this.goliathArmorTested = false;
      this.player = this.createPlayer(-440);
      this.boss = this.createBoss('GOLIAS');
      this.bannerTitle = null;
      this.bannerTimer = 0;
      audio.stopBattleMusic();
      audio.playRoar(0.6);
      this.addShake(10);
    } else if (next === 'ACAMPAMENTO') {
      this.player = this.createPlayer(-180);
      this.boss = null;
      this.bannerTitle = null;
      this.bannerTimer = 0;
      audio.stopBattleMusic();
      this.campTitle =
        this.nextChapterAfterCamp === 'PROLOGO_GOLIAS'
          ? 'Preparação para o Vale de Elá'
          : 'Acampamento antes do Vale dos Juízes';
      audio.playSheepBleat();
    } else if (next === 'CHEFE_1_LEAO_URSO') {
      this.arena = 'BELEM';
      this.lastCheckpoint = next;
      this.chefe1SubWave = 1;
      this.player = this.createPlayer(-360);
      this.sheep = this.createFlock();
      this.panicFlock(2.4);
      this.boss = this.createBoss('LEAO');
      this.spawnGroundStone(-480);
      const intro = CHAPTER_INTRO_TEXT.CHEFE_1_LEAO_URSO;
      this.showBanner(
        intro.title,
        this.noDamageMode ? 'Desafio Sem Sofrer Dano' : intro.subtitle,
        2.7,
      );
      audio.playRoar(1.05);
      audio.startBattleMusic('BELEM');
      this.addShake(11);
    } else if (next === 'CHEFE_2_JUIZES') {
      this.arena = 'JUIZES';
      this.lastCheckpoint = next;
      this.player = this.createPlayer(-380);
      this.boss = this.createBoss('JUIZ_CAMPEAO');
      this.spawnGroundStone(-180);
      const intro = CHAPTER_INTRO_TEXT.CHEFE_2_JUIZES;
      this.showBanner(
        intro.title,
        this.noDamageMode ? 'Desafio Sem Sofrer Dano' : intro.subtitle,
        2.7,
      );
      audio.playRoar(0.85);
      audio.startBattleMusic('JUIZES');
      this.addShake(10);
    } else if (next === 'CHEFE_3_GOLIAS') {
      this.arena = 'ELA';
      this.lastCheckpoint = next;
      this.player = this.createPlayer(-440);
      this.boss = this.createBoss('GOLIAS');
      this.spawnGroundStone(-220);
      const intro = CHAPTER_INTRO_TEXT.CHEFE_3_GOLIAS;
      this.showBanner(
        intro.title,
        this.noDamageMode ? 'Desafio Sem Sofrer Dano' : intro.subtitle,
        3.0,
      );
      audio.playRoar(0.65);
      audio.startBattleMusic('ELA');
      this.addShake(16);
    } else if (next === 'VITORIA') {
      audio.stopBattleMusic();
      audio.playVictoryFanfare();
      this.bannerTitle = null;
      this.bannerTimer = 0;
    } else if (next === 'DERROTA') {
      audio.stopBattleMusic();
      this.bannerTitle = null;
      this.bannerTimer = 0;
    }

    this.emitHud();
  }

  private panicFlock(duration: number): void {
    for (const s of this.sheep) {
      s.panicTimer = duration + Math.random() * 0.8;
      s.facing = Math.random() > 0.5 ? -1 : 1;
      s.vx = s.facing * (70 + Math.random() * 55);
    }
  }

  private addShake(power: number): void {
    this.camera.shakePower = Math.max(this.camera.shakePower, power);
  }

  private triggerFlash(color: string, alpha: number): void {
    this.flashColor = color;
    this.flashAlpha = Math.max(this.flashAlpha, alpha);
  }

  private spawnParticles(
    x: number,
    y: number,
    count: number,
    kind: Particle['kind'],
    color: string,
    speedMin: number,
    speedMax: number,
    sizeMin: number,
    sizeMax: number,
    lifeMin: number,
    lifeMax: number,
    gravity = 0,
  ): void {
    const maxP = getMaxParticles();
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= maxP) {
        this.particles.shift();
      }
      const ang = Math.random() * Math.PI * 2;
      const spd = speedMin + Math.random() * (speedMax - speedMin);
      const life = lifeMin + Math.random() * (lifeMax - lifeMin);
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (kind === 'DUST' ? 40 : 0),
        size: sizeMin + Math.random() * (sizeMax - sizeMin),
        color,
        alpha: 0.9,
        life,
        maxLife: life,
        gravity,
        kind,
      });
    }
  }

  private addFloatingText(x: number, y: number, text: string, color: string, size = 22): void {
    this.floatingTexts.push({
      x: x + (Math.random() - 0.5) * 26,
      y,
      vy: -95 - Math.random() * 35,
      text,
      color,
      size,
      life: 0.95,
      maxLife: 0.95,
    });
  }

  private spawnGroundStone(x?: number): void {
    if (this.groundStones.length >= 2) return;
    const sx = x ?? -ARENA_HALF_WIDTH + 160 + Math.random() * (ARENA_HALF_WIDTH * 2 - 320);
    this.groundStones.push({
      id: this.nextEntityId++,
      x: sx,
      y: GROUND_Y,
      bobPhase: Math.random() * Math.PI * 2,
      life: 24,
    });
  }

  private update(rawDt: number): void {
    if (this.paused) {
      this.consumeOneShotInputs();
      return;
    }

    const dt = this.slowMoTimer > 0 ? rawDt * 0.36 : rawDt;
    if (this.slowMoTimer > 0) this.slowMoTimer = Math.max(0, this.slowMoTimer - rawDt);

    this.time += dt;
    this.flashAlpha = Math.max(0, this.flashAlpha - rawDt * 2.4);

    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - rawDt);
    }

    // Update screen shake even during hitstop so impacts vibrate crisply
    if (this.camera.shakePower > 0.2) {
      this.camera.shakeX = (Math.random() - 0.5) * 2 * this.camera.shakePower;
      this.camera.shakeY = (Math.random() - 0.5) * 2 * this.camera.shakePower;
      this.camera.shakePower *= Math.pow(0.015, rawDt);
    } else {
      this.camera.shakeX = 0;
      this.camera.shakeY = 0;
      this.camera.shakePower = 0;
    }
    this.camera.zoomPunch *= Math.pow(0.01, rawDt);

    // Hitstop freeze frame (50ms on crits!)
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - rawDt);
      this.consumeOneShotInputs();
      return;
    }

    // Ambient floating dust motes or embers
    this.updateAmbientParticles(dt);

    // Sheep background AI
    this.updateSheep(dt);

    const isCombat =
      this.state === 'CHEFE_1_LEAO_URSO' ||
      this.state === 'CHEFE_2_JUIZES' ||
      this.state === 'CHEFE_3_GOLIAS';

    if (isCombat) {
      this.stats.elapsedTime += rawDt;
      this.updatePlayer(dt);
      this.updateBoss(dt);
      this.updateProjectiles(dt);
      this.updateShockwaves(dt);
      this.updateGroundStones(dt);
      this.updateTransitions(dt);
    } else {
      // Gentle cape/idle update on Menu / Prologue / Victory
      this.updatePlayerCape(dt);
      this.player.afterimages = [];
    }

    this.updateParticles(dt);
    this.updateFloatingTexts(dt);
    this.updateCamera(rawDt);

    this.consumeOneShotInputs();

    this.hudThrottle += rawDt;
    if (this.hudThrottle >= 0.04) {
      this.hudThrottle = 0;
      this.emitHud();
    }
  }

  private consumeOneShotInputs(): void {
    this.input.jumpJustPressed = false;
    this.input.rollJustPressed = false;
    this.input.staffJustPressed = false;
  }

  private updateAmbientParticles(dt: number): void {
    this.ambientParticleTimer -= dt;
    if (this.ambientParticleTimer <= 0) {
      this.ambientParticleTimer = this.arena === 'BELEM' ? 0.16 : 0.11;
      if (this.particles.length < getMaxParticles()) {
        const px = this.camera.x + (Math.random() - 0.5) * 1400;
        const py = this.arena === 'BELEM' ? -30 - Math.random() * 340 : -15 - Math.random() * 140;
        this.particles.push({
          x: px,
          y: py,
          vx: (Math.random() - 0.35) * 28,
          vy: this.arena === 'BELEM' ? -10 - Math.random() * 18 : -48 - Math.random() * 44,
          size: this.arena === 'BELEM' ? 2 + Math.random() * 2.5 : 2 + Math.random() * 3,
          color: this.arena === 'BELEM' ? '#ffe09c' : '#ff9842',
          alpha: this.arena === 'BELEM' ? 0.45 : 0.72,
          life: 3.2 + Math.random() * 2.2,
          maxLife: 5.4,
          gravity: 0,
          kind: 'GLOW',
        });
      }
    }
  }

  private updateSheep(dt: number): void {
    for (const s of this.sheep) {
      if (s.panicTimer > 0) {
        s.panicTimer -= dt;
        s.x += s.vx * dt;
        if (s.x < -ARENA_HALF_WIDTH + 40) {
          s.x = -ARENA_HALF_WIDTH + 40;
          s.vx = Math.abs(s.vx);
          s.facing = 1;
        } else if (s.x > -120) {
          s.x = -120;
          s.vx = -Math.abs(s.vx);
          s.facing = -1;
        }
      } else {
        s.grazeTimer -= dt;
        if (s.grazeTimer <= -1.6) {
          s.grazeTimer = 2 + Math.random() * 3;
          s.facing = Math.random() > 0.5 ? 1 : -1;
          s.vx = s.facing * 16;
        } else if (s.grazeTimer <= 0) {
          s.x += s.vx * dt;
          s.x = clamp(s.x, -ARENA_HALF_WIDTH + 60, 260);
        } else {
          s.vx = 0;
        }
      }
    }
  }

  private updatePlayer(dt: number): void {
    const p = this.player;

    // Delayed HP trail bar
    if (p.hpTrail > p.hp) {
      p.hpTrail = Math.max(p.hp, p.hpTrail - 48 * dt);
    } else {
      p.hpTrail = p.hp;
    }

    // Cooldowns
    p.rollCooldown = Math.max(0, p.rollCooldown - dt);
    p.staffCooldown = Math.max(0, p.staffCooldown - dt);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.hurtTimer = Math.max(0, p.hurtTimer - dt);
    p.slingReleaseAnim = Math.max(0, p.slingReleaseAnim - dt);

    // Stamina regen
    if (p.staminaRegenDelay > 0) {
      p.staminaRegenDelay -= dt;
    } else if (p.rollTimer <= 0) {
      p.stamina = Math.min(p.maxStamina, p.stamina + this.getStaminaRegen() * dt);
    }

    // River stone auto-reload
    if (p.stones < p.maxStones) {
      p.stoneReloadTimer += dt;
      if (p.stoneReloadTimer >= p.stoneReloadDuration) {
        p.stoneReloadTimer = 0;
        p.stones++;
        this.spawnParticles(p.x, p.y - 36, 6, 'WATER', '#9ee8ff', 40, 110, 2.5, 4.5, 0.25, 0.45, 220);
      }
    } else {
      p.stoneReloadTimer = 0;
    }

    // Horizontal input (-1..1)
    let moveDir = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);
    if (Math.abs(this.input.touchMoveX) > 0.12) {
      moveDir = this.input.touchMoveX;
    }

    // Coyote & Jump buffer
    if (p.grounded) {
      p.coyoteTimer = 0.12;
    } else {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    }
    if (this.input.jumpJustPressed) {
      p.jumpBufferTimer = 0.13;
    } else {
      p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
    }

    // Dodge-Roll trigger
    const rollCost = this.getRollStaminaCost();
    if (
      this.input.rollJustPressed &&
      p.rollTimer <= 0 &&
      p.rollCooldown <= 0 &&
      p.stamina >= rollCost
    ) {
      p.stamina -= rollCost;
      p.staminaRegenDelay = 0.42;
      p.rollTimer = p.rollDuration;
      p.rollCooldown = PLAYER_ROLL_COOLDOWN;
      p.invulnTimer = this.getRollIframes();
      p.perfectDodgeAwarded = false;
      p.rollDir = Math.abs(moveDir) > 0.1 ? (moveDir > 0 ? 1 : -1) : p.facing;
      p.facing = p.rollDir;
      p.slingCharging = false;
      p.slingChargeTime = 0;
      p.staffTimer = 0;
      audio.stopSlingWhir();
      audio.playRoll();
      this.spawnParticles(p.x, p.y - 4, 8, 'DUST', '#d8c29d', 40, 140, 4, 9, 0.25, 0.45, -20);
    }

    // Staff Melee trigger
    if (
      this.input.staffJustPressed &&
      p.rollTimer <= 0 &&
      p.staffCooldown <= 0
    ) {
      p.slingCharging = false;
      p.slingChargeTime = 0;
      audio.stopSlingWhir();
      p.staffTimer = p.staffDuration;
      p.staffCooldown = 0.28;
      p.staffCombo = p.staffCombo === 0 ? 1 : 0;
      p.staffHitBoss = false;
      if (Math.abs(moveDir) > 0.1) p.facing = moveDir > 0 ? 1 : -1;
      audio.playStaffSwing();
      // Small forward lunge
      if (p.grounded) p.vx = p.facing * 185;
    }

    // Sling Charge & Release
    const slingHeld = this.input.slingHeldKey || this.input.slingHeldMouse || this.input.slingHeldTouch;
    if (p.rollTimer <= 0 && p.staffTimer <= 0 && p.stones > 0) {
      if (slingHeld) {
        if (!p.slingCharging) {
          p.slingCharging = true;
          p.slingChargeTime = 0;
          this.prevSweetSpot = false;
        }
        p.slingChargeTime += dt;
        const speedInfo = getSlingLaunchSpeed(p.slingChargeTime);
        p.slingPower = speedInfo.power;
        p.slingSweetSpot = speedInfo.sweetSpot;
        p.slingOvercharged = speedInfo.overcharged;
        p.slingSpinPhase += dt * (11 + p.slingPower * 12);

        if (p.slingSweetSpot && !this.prevSweetSpot) {
          audio.playSweetSpotChime();
          this.spawnParticles(p.x, p.y - p.h * 0.9, 10, 'SPARK', '#ffe26a', 60, 170, 2.5, 5, 0.18, 0.32, 0);
        }
        this.prevSweetSpot = p.slingSweetSpot;

        this.updateSlingAim(dt);
        audio.updateSlingWhir(true, p.slingPower, p.slingSweetSpot);
      } else if (p.slingCharging) {
        this.releaseSlingShot();
      }
    } else if (p.slingCharging) {
      p.slingCharging = false;
      p.slingChargeTime = 0;
      audio.stopSlingWhir();
    }

    // Movement Physics
    if (p.rollTimer > 0) {
      p.rollTimer -= dt;
      p.vx = p.rollDir * PLAYER_ROLL_SPEED;
      if (Math.random() < 0.72) {
        p.afterimages.push({
          x: p.x,
          y: p.y,
          facing: p.facing,
          alpha: 0.75,
          scaleX: p.squashX,
          scaleY: p.squashY,
          rolling: true,
        });
      }
    } else {
      // Allow crisp aerial sling control while leaping over shockwaves!
      const slowWhileAiming = p.slingCharging ? (p.grounded ? 0.56 : 0.86) : 1;
      const targetVx = moveDir * this.getPlayerSpeed() * slowWhileAiming;
      const accel = p.grounded
        ? Math.abs(moveDir) > 0.05 ? PLAYER_ACCEL_GROUND : PLAYER_DECEL_GROUND
        : Math.abs(moveDir) > 0.05 ? PLAYER_ACCEL_AIR : PLAYER_DECEL_AIR;
      if (p.vx < targetVx) p.vx = Math.min(targetVx, p.vx + accel * dt);
      else if (p.vx > targetVx) p.vx = Math.max(targetVx, p.vx - accel * dt);

      if (!p.slingCharging && Math.abs(moveDir) > 0.05 && p.staffTimer <= 0) {
        p.facing = moveDir > 0 ? 1 : -1;
      }
    }

    // Jump execution
    if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0 && p.rollTimer <= 0) {
      p.vy = PLAYER_JUMP_VELOCITY;
      p.grounded = false;
      p.coyoteTimer = 0;
      p.jumpBufferTimer = 0;
      p.squashX = 0.8;
      p.squashY = 1.24;
      audio.playJump();
      this.spawnParticles(p.x, p.y - 2, 7, 'DUST', '#d8c29d', 30, 120, 4, 8, 0.2, 0.4, -20);
    }

    // Variable jump height cut when releasing jump early
    if (!this.input.jump && p.vy < -240) {
      p.vy *= Math.pow(PLAYER_JUMP_CUT, dt * 10);
    }

    // Gravity
    const gravityMult = p.vy > 0 ? 1.22 : 1.0; // Slightly snappier fall feel
    p.vy += GRAVITY * gravityMult * dt;

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Ground collision
    if (p.y >= GROUND_Y) {
      if (!p.grounded && p.vy > 280) {
        p.squashX = 1.24;
        p.squashY = 0.78;
        this.spawnParticles(p.x, GROUND_Y, 6, 'DUST', '#cdb48d', 35, 110, 4, 8, 0.2, 0.4, -15);
      }
      p.y = GROUND_Y;
      p.vy = 0;
      p.grounded = true;
    }

    // Arena walls
    p.x = clamp(p.x, -ARENA_HALF_WIDTH + 30, ARENA_HALF_WIDTH - 30);

    // Squash & stretch recovery
    p.squashX = lerp(p.squashX, 1, dt * 14);
    p.squashY = lerp(p.squashY, 1, dt * 14);

    if (p.grounded && Math.abs(p.vx) > 25) {
      p.runCycle += Math.abs(p.vx) * dt * 0.036;
      if (Math.abs(p.vx) > 135 && p.rollTimer <= 0) {
        this.footstepDustTimer -= dt;
        if (this.footstepDustTimer <= 0) {
          this.footstepDustTimer = 0.14;
          this.spawnParticles(
            p.x - p.facing * 6,
            GROUND_Y - 1,
            2,
            'DUST',
            this.arena === 'BELEM' ? '#cbb289' : '#9c8369',
            18,
            52,
            3,
            6.5,
            0.22,
            0.38,
            -12,
          );
        }
      }
    }

    // Staff active hit check
    if (p.staffTimer > 0) {
      p.staffTimer -= dt;
      if (!p.staffHitBoss && this.boss && this.boss.behavior !== 'DEFEATED') {
        const reachX = p.x + p.facing * 56;
        const reachY = p.y - 38;
        const b = this.boss;
        if (
          Math.abs(reachX - b.x) < b.w * 0.56 + 44 &&
          reachY > b.y - b.h - 20 &&
          reachY < b.y + 10
        ) {
          p.staffHitBoss = true;
          const hittingFront = (p.x - b.x) * b.facing > 0;
          if (b.id === 'GOLIAS') {
            // Staff strikes at Goliath's feet deal crisp bonus damage bypassing chest armor!
            const dmg = Math.round((p.staffCombo === 0 ? 22 : 26) * 1.2 * b.damageMultiplier);
            this.damageBoss(dmg, false, reachX, reachY, false);
            p.stamina = Math.min(p.maxStamina, p.stamina + 12);
            this.hitstopTimer = HITSTOP_STAFF;
          } else if (b.shieldUp && hittingFront) {
            this.handleShieldBlock(reachX, reachY);
          } else {
            const dmg = Math.round((p.staffCombo === 0 ? 18 : 22) * b.damageMultiplier);
            this.damageBoss(dmg, false, reachX, reachY, false);
            p.stamina = Math.min(p.maxStamina, p.stamina + 10);
            this.hitstopTimer = HITSTOP_STAFF;
          }
        }
      }
    }

    // Fade afterimages
    for (let i = p.afterimages.length - 1; i >= 0; i--) {
      p.afterimages[i].alpha -= dt * 3.8;
      if (p.afterimages[i].alpha <= 0) {
        p.afterimages.splice(i, 1);
      }
    }

    this.updatePlayerCape(dt);
  }

  private updatePlayerCape(dt: number): void {
    const p = this.player;
    const anchorX = p.x - p.facing * 6;
    const anchorY = p.y - 50;
    if (p.capePoints.length === 0) return;
    p.capePoints[0].x = anchorX;
    p.capePoints[0].y = anchorY;
    const windX = -p.facing * 35 - p.vx * 0.14;
    for (let i = 1; i < p.capePoints.length; i++) {
      const prev = p.capePoints[i - 1];
      const curr = p.capePoints[i];
      const targetX = prev.x + windX * 0.25 + Math.sin(this.time * 8 + i) * 3;
      const targetY = prev.y + 7;
      curr.x = lerp(curr.x, targetX, dt * 16);
      curr.y = lerp(curr.y, targetY, dt * 16);
    }
  }

  private updateSlingAim(dt: number): void {
    const p = this.player;
    const origin = getSlingOrigin(p);

    if (this.input.touchAimActive) {
      const ang = Math.atan2(this.input.touchAimVecY, this.input.touchAimVecX);
      p.slingAngle = ang;
      p.facing = Math.cos(ang) >= 0 ? 1 : -1;
      return;
    }

    if (this.input.slingHeldMouse) {
      const scale = this.camera.zoom + this.camera.zoomPunch;
      const worldMouseX = (this.input.mouseScreenX - this.width / 2 - this.camera.shakeX) / scale + this.camera.x;
      const worldMouseY = (this.input.mouseScreenY - this.height * 0.69 - this.camera.shakeY) / scale + this.camera.y;
      const dx = worldMouseX - origin.x;
      const dy = worldMouseY - origin.y;
      if (Math.hypot(dx, dy) > 10) {
        p.slingAngle = Math.atan2(dy, dx);
        p.facing = dx >= 0 ? 1 : -1;
      }
      return;
    }

    // Keyboard L or Touch hold (before dragging) auto-tracks boss center or forehead weak spot!
    if (this.boss) {
      const targetY = this.boss.weakSpotOpen
        ? this.boss.y + this.boss.weakSpotOffsetY
        : this.boss.y - this.boss.h * 0.62;
      const targetX = this.boss.x + this.boss.facing * (this.boss.id === 'GOLIAS' ? 14 : 0);
      const dx = targetX - origin.x;
      const dy = targetY - origin.y;
      p.facing = dx >= 0 ? 1 : -1;

      const { speed } = getSlingLaunchSpeed(p.slingChargeTime);
      const flightT = Math.min(0.9, Math.abs(dx) / Math.max(300, speed));
      const gravityComp = -0.5 * STONE_GRAVITY * flightT * flightT;
      let idealAngle = Math.atan2(dy + gravityComp, dx);

      if (this.input.up) idealAngle -= 0.45 * dt * 2;
      if (this.input.down) idealAngle += 0.45 * dt * 2;
      p.slingAngle = lerp(p.slingAngle, idealAngle, dt * 10);
    }
  }

  private releaseSlingShot(): void {
    const p = this.player;
    audio.stopSlingWhir();
    if (p.stones <= 0) {
      p.slingCharging = false;
      return;
    }

    const { speed, sweetSpot, power } = getSlingLaunchSpeed(p.slingChargeTime);
    const origin = getSlingOrigin(p);

    const vx = Math.cos(p.slingAngle) * speed;
    const vy = Math.sin(p.slingAngle) * speed;
    const baseDmg = sweetSpot ? 48 * this.getCritDamageMult() : 18 + power * 18;
    const dmg = Math.round(baseDmg);

    this.projectiles.push({
      id: this.nextEntityId++,
      owner: 'PLAYER',
      kind: 'STONE',
      x: origin.x,
      y: origin.y,
      vx,
      vy,
      radius: sweetSpot ? 8 : 6,
      damage: dmg,
      critical: sweetSpot,
      life: 3.0,
      maxLife: 3.0,
      rotation: 0,
      trail: [{ x: origin.x, y: origin.y }],
      stuck: false,
    });

    p.stones--;
    this.stats.stonesThrown++;
    p.slingCharging = false;
    p.slingChargeTime = 0;
    p.slingReleaseAnim = 0.2;
    p.slingReleaseAngle = p.slingAngle;
    this.prevSweetSpot = false;

    audio.playSlingRelease(sweetSpot);
    if (sweetSpot) {
      this.addShake(6.5);
      this.spawnParticles(origin.x, origin.y, 12, 'SPARK', '#ffe26a', 90, 260, 2.5, 5, 0.16, 0.34, 60);
    }
  }

  private updateBoss(dt: number): void {
    const b = this.boss;
    if (!b) return;
    b.animTime += dt;
    b.flashTimer = Math.max(0, b.flashTimer - dt);
    b.roarRingTimer = Math.max(0, b.roarRingTimer - dt);
    b.spearStuckTimer = Math.max(0, b.spearStuckTimer - dt);

    if (b.hpTrail > b.hp) {
      b.hpTrail = Math.max(b.hp, b.hpTrail - 95 * dt);
    } else {
      b.hpTrail = b.hp;
    }

    if (b.behavior === 'DEFEATED') {
      b.defeatFallAngle = Math.min(Math.PI * 0.48, b.defeatFallAngle + dt * 2.2);
      b.vx *= 0.85;
      return;
    }

    const p = this.player;
    const dxToPlayer = p.x - b.x;
    const dist = Math.abs(dxToPlayer);

    b.stateTimer -= dt;

    // Gravity for jumping bosses (Lion)
    if (!b.grounded || b.vy < 0) {
      b.vy += GRAVITY * 0.9 * dt;
      b.y += b.vy * dt;
      if (b.y >= GROUND_Y) {
        b.y = GROUND_Y;
        b.vy = 0;
        b.grounded = true;
        if (b.id === 'LEAO' && b.behavior === 'POUNCE') {
          this.spawnParticles(b.x, GROUND_Y, 14, 'DUST', '#cdb48d', 60, 200, 6, 12, 0.25, 0.55, -15);
          this.addShake(7);
        }
      }
    }

    b.x = clamp(b.x + b.vx * dt, -ARENA_HALF_WIDTH + b.w * 0.4, ARENA_HALF_WIDTH - b.w * 0.4);

    if (b.id === 'LEAO') {
      this.aiLion(b, dt, dxToPlayer, dist);
    } else if (b.id === 'URSO') {
      this.aiBear(b, dt, dxToPlayer, dist);
    } else if (b.id === 'JUIZ_CAMPEAO') {
      this.aiJudgeChampion(b, dt, dxToPlayer, dist);
    } else {
      this.aiGoliath(b, dt, dxToPlayer, dist);
    }

    // Contact hitbox check during active attack states
    const attacking =
      b.behavior === 'POUNCE' ||
      b.behavior === 'CHARGE' ||
      b.behavior === 'SPEAR' ||
      b.behavior === 'SWORD' ||
      b.behavior === 'FINAL_STRIKE';
    if (attacking && !b.attackHitPlayer) {
      const hitW =
        b.behavior === 'SWORD' || b.behavior === 'FINAL_STRIKE'
          ? b.w * 0.7 + 165
          : b.behavior === 'SPEAR'
            ? b.w * 0.7 + 95
            : b.w * 0.46;
      const centerX =
        b.behavior === 'SWORD' || b.behavior === 'FINAL_STRIKE'
          ? b.x + b.facing * 125
          : b.behavior === 'SPEAR'
            ? b.x + b.facing * 95
            : b.x;
      if (
        Math.abs(p.x - centerX) < hitW + p.w * 0.3 &&
        p.y > b.y - b.h * 0.72 &&
        p.y - p.h < b.y
      ) {
        if (p.invulnTimer > 0 && p.rollTimer > 0) {
          this.awardPerfectDodge();
        } else if (p.invulnTimer <= 0) {
          b.attackHitPlayer = true;
          this.damagePlayer(
            b.behavior === 'FINAL_STRIKE' ? 38 : b.id === 'GOLIAS' ? 24 : b.id === 'JUIZ_CAMPEAO' ? 20 : 16,
            b.x,
          );
        }
      }
    }
  }

  private aiLion(b: Boss, _dt: number, dx: number, dist: number): void {
    b.damageMultiplier = b.behavior === 'VULNERABLE' ? 1.45 : 1.0;
    if (b.behavior === 'INTRO') {
      b.facing = dx >= 0 ? 1 : -1;
      b.vx = 0;
      if (b.stateTimer <= 0) {
        b.behavior = 'STALK';
        b.stateTimer = 1.4;
      }
      return;
    }

    if (b.behavior === 'STALK') {
      b.facing = dx >= 0 ? 1 : -1;
      b.vx = b.facing * (dist > 340 ? 185 : 95);
      if (b.stateTimer <= 0 || dist < 240) {
        b.vx = 0;
        b.behavior = 'TELEGRAPH_POUNCE';
        b.stateTimer = 1.0; // Clear 1s visual telegraph!
        b.roarRingTimer = 0.65;
        audio.playRoar(1.12);
        this.panicFlock(1.4);
        this.addShake(5);
      }
      return;
    }

    if (b.behavior === 'TELEGRAPH_POUNCE') {
      b.facing = dx >= 0 ? 1 : -1;
      b.vx = 0;
      if (b.stateTimer <= 0) {
        b.behavior = 'POUNCE';
        b.stateTimer = 0.62;
        b.attackHitPlayer = false;
        b.vx = b.facing * 790;
        if (b.attackPatternIndex % 2 === 1) {
          b.vy = -510;
          b.grounded = false;
        }
        b.attackPatternIndex++;
        this.spawnParticles(b.x, GROUND_Y, 10, 'DUST', '#d8c29d', 60, 180, 5, 10, 0.25, 0.45, -20);
      }
      return;
    }

    if (b.behavior === 'POUNCE') {
      b.vx *= 0.96;
      if (b.stateTimer <= 0 && b.grounded) {
        b.vx = 0;
        b.behavior = 'VULNERABLE';
        b.stateTimer = 1.55; // Generous punish window!
      }
      return;
    }

    if (b.behavior === 'VULNERABLE' || b.behavior === 'STAGGER') {
      b.vx *= 0.85;
      if (b.stateTimer <= 0) {
        b.behavior = 'STALK';
        b.stateTimer = 1.25;
      }
    }
  }

  private aiBear(b: Boss, _dt: number, dx: number, dist: number): void {
    b.damageMultiplier = b.behavior === 'VULNERABLE' || b.behavior === 'STAGGER' ? 1.4 : 1.0;

    if (b.behavior === 'INTRO') {
      b.facing = dx >= 0 ? 1 : -1;
      b.vx = 0;
      if (b.stateTimer <= 0) {
        b.behavior = 'STALK';
        b.stateTimer = 1.6;
      }
      return;
    }

    if (b.behavior === 'STALK') {
      b.facing = dx >= 0 ? 1 : -1;
      b.vx = b.facing * 125;
      if (b.stateTimer <= 0 || dist < 210) {
        b.vx = 0;
        const doSlam = b.attackPatternIndex % 2 === 0;
        b.behavior = doSlam ? 'TELEGRAPH_SLAM' : 'TELEGRAPH_CHARGE';
        b.stateTimer = 1.1; // Clear 1.1s telegraph
        b.roarRingTimer = 0.65;
        b.attackPatternIndex++;
        audio.playRoar(0.76);
        this.panicFlock(1.5);
        this.addShake(7);
      }
      return;
    }

    if (b.behavior === 'TELEGRAPH_SLAM') {
      b.facing = dx >= 0 ? 1 : -1;
      b.vx = 0;
      if (b.stateTimer <= 0) {
        b.behavior = 'SLAM';
        b.stateTimer = 0.55;
        this.triggerSeismicSlam(b.x + b.facing * 65, 18, '#d49a52', 2);
      }
      return;
    }

    if (b.behavior === 'SLAM') {
      if (b.stateTimer <= 0) {
        b.behavior = 'VULNERABLE';
        b.stateTimer = 1.65;
      }
      return;
    }

    if (b.behavior === 'TELEGRAPH_CHARGE') {
      b.facing = dx >= 0 ? 1 : -1;
      b.vx = 0;
      if (b.stateTimer <= 0) {
        b.behavior = 'CHARGE';
        b.stateTimer = 0.95;
        b.attackHitPlayer = false;
        b.vx = b.facing * 610;
      }
      return;
    }

    if (b.behavior === 'CHARGE') {
      if (Math.random() < 0.4) {
        this.spawnParticles(b.x, GROUND_Y, 1, 'DUST', '#c9b089', 20, 60, 5, 9, 0.25, 0.4, -20);
      }
      if (b.stateTimer <= 0 || Math.abs(b.x) >= ARENA_HALF_WIDTH - b.w * 0.42) {
        b.vx = 0;
        b.behavior = 'VULNERABLE';
        b.stateTimer = 1.75;
        if (Math.abs(b.x) >= ARENA_HALF_WIDTH - b.w * 0.42) {
          this.addShake(9);
        }
      }
      return;
    }

    if (b.behavior === 'VULNERABLE' || b.behavior === 'STAGGER') {
      b.vx *= 0.86;
      if (b.stateTimer <= 0) {
        b.behavior = 'STALK';
        b.stateTimer = 1.4;
      }
    }
  }

  private aiJudgeChampion(b: Boss, _dt: number, dx: number, dist: number): void {
    // Phase 2 transition below 50% HP: SHATTERS own shield, becomes faster & sends shockwaves!
    if (b.phase === 1 && b.hp <= b.maxHp * 0.5) {
      b.phase = 2;
      b.shieldBroken = true;
      b.shieldUp = false;
      b.weakSpotOpen = false;
      b.roarRingTimer = 0.65;
      b.behavior = 'STAGGER';
      b.stateTimer = 1.15;
      b.vx = 0;
      audio.playShieldClang();
      audio.playRoar(0.76);
      audio.setMusicIntensity(2);
      this.hitstopTimer = HITSTOP_CRIT;
      this.addShake(16);
      this.triggerFlash('#ffb457', 0.34);
      this.spawnParticles(b.x + b.facing * 42, b.y - 96, 22, 'SPARK', '#e6b865', 110, 380, 3, 7, 0.25, 0.65, 280);
      this.addFloatingText(b.x, b.y - b.h - 24, 'FASE 2 — ESCUDO DESTRUÍDO!', '#ffe066', 24);
      return;
    }

    b.damageMultiplier = b.behavior === 'STAGGER' || b.behavior === 'VULNERABLE' ? 1.5 : 1.0;

    if (b.behavior === 'INTRO') {
      b.facing = dx >= 0 ? 1 : -1;
      if (b.stateTimer <= 0) {
        b.behavior = 'STALK';
        b.stateTimer = 1.3;
      }
      return;
    }

    if (b.behavior === 'STALK') {
      b.facing = dx >= 0 ? 1 : -1;
      b.shieldUp = !b.shieldBroken;
      b.weakSpotOpen = false;
      b.vx = b.facing * (b.shieldBroken ? 205 : 138);
      if (b.stateTimer <= 0 || dist < 210) {
        b.vx = 0;
        const mod = b.attackPatternIndex % 3;
        b.attackPatternIndex++;

        if (b.phase === 1) {
          // Phase 1: Heavy shield, arcing bronze javelins & 1.2s spear-raise telegraph exposing weak spot!
          if (mod === 0) {
            b.behavior = 'TELEGRAPH_JAVELIN';
            b.stateTimer = 1.0;
          } else if (mod === 1) {
            b.behavior = 'TELEGRAPH_SPEAR';
            b.stateTimer = 1.2; // Exact clear 1.2s telegraph!
            b.weakSpotOpen = true;
          } else {
            b.behavior = 'TELEGRAPH_CHARGE';
            b.stateTimer = 0.98;
          }
        } else {
          // Phase 2: Faster, no shield, seismic shockwaves requiring jump + aerial sling!
          if (mod === 0) {
            b.behavior = 'TELEGRAPH_SLAM';
            b.stateTimer = 0.88;
          } else if (mod === 1) {
            b.behavior = 'TELEGRAPH_SPEAR';
            b.stateTimer = 1.0;
            b.weakSpotOpen = true;
          } else {
            b.behavior = 'TELEGRAPH_SLAM';
            b.stateTimer = 0.82;
          }
        }
        b.roarRingTimer = 0.65;
        audio.playRoar(b.phase === 2 ? 0.78 : 0.9);
      }
      return;
    }

    if (b.behavior === 'TELEGRAPH_SPEAR') {
      b.facing = dx >= 0 ? 1 : -1;
      b.shieldUp = false; // Raises spear, opening weak spot!
      b.weakSpotOpen = true;
      if (b.stateTimer <= 0) {
        b.behavior = 'SPEAR';
        b.stateTimer = 0.48;
        b.attackHitPlayer = false;
        b.weakSpotOpen = false;
        b.vx = b.facing * (b.phase === 2 ? 640 : 520);
        audio.playStaffSwing();
      }
      return;
    }

    if (b.behavior === 'SPEAR') {
      b.vx *= 0.92;
      if (b.stateTimer <= 0) {
        b.vx = 0;
        b.behavior = 'VULNERABLE';
        b.stateTimer = b.phase === 2 ? 1.25 : 1.55;
      }
      return;
    }

    if (b.behavior === 'TELEGRAPH_CHARGE') {
      b.facing = dx >= 0 ? 1 : -1;
      if (b.stateTimer <= 0) {
        b.behavior = 'CHARGE';
        b.stateTimer = 0.72;
        b.attackHitPlayer = false;
        b.vx = b.facing * 650;
      }
      return;
    }

    if (b.behavior === 'CHARGE') {
      if (b.stateTimer <= 0) {
        b.vx = 0;
        b.shieldUp = false;
        b.behavior = 'VULNERABLE';
        b.stateTimer = 1.45;
      }
      return;
    }

    if (b.behavior === 'TELEGRAPH_SLAM') {
      b.facing = dx >= 0 ? 1 : -1;
      b.shieldUp = false;
      if (b.stateTimer <= 0) {
        b.behavior = 'SLAM';
        b.stateTimer = 0.45;
        this.triggerSeismicSlam(b.x + b.facing * 68, 22, '#f0a64d', b.phase === 2 ? 3 : 2);
      }
      return;
    }

    if (b.behavior === 'SLAM') {
      if (b.stateTimer <= 0) {
        b.behavior = 'VULNERABLE';
        b.stateTimer = b.phase === 2 ? 1.2 : 1.5;
      }
      return;
    }

    if (b.behavior === 'TELEGRAPH_JAVELIN') {
      b.facing = dx >= 0 ? 1 : -1;
      b.shieldUp = false;
      b.weakSpotOpen = true;
      if (b.stateTimer <= 0) {
        b.behavior = 'JAVELIN';
        b.stateTimer = 0.4;
        b.weakSpotOpen = false;
        // Throw 2 parabolic bronze javelins
        for (let i = 0; i < 2; i++) {
          const aimX = this.player.x + (i === 0 ? 0 : this.player.facing * 95);
          const d = aimX - b.x;
          const t = 0.74 + i * 0.14;
          this.projectiles.push({
            id: this.nextEntityId++,
            owner: 'BOSS',
            kind: 'JAVELIN',
            x: b.x + b.facing * 28,
            y: b.y - 135,
            vx: d / t,
            vy: (-0.5 * STONE_GRAVITY * t * t + (GROUND_Y - 30 - (b.y - 135))) / t,
            radius: 10,
            damage: 16,
            critical: false,
            life: 3.0,
            maxLife: 3.0,
            rotation: 0,
            trail: [],
            stuck: false,
          });
        }
        audio.playSlingRelease(false);
      }
      return;
    }

    if (b.behavior === 'JAVELIN') {
      if (b.stateTimer <= 0) {
        b.behavior = 'VULNERABLE';
        b.stateTimer = 1.3;
      }
      return;
    }

    if (b.behavior === 'VULNERABLE' || b.behavior === 'STAGGER') {
      b.shieldUp = false;
      b.weakSpotOpen = false;
      b.vx *= 0.86;
      if (b.stateTimer <= 0) {
        b.shieldUp = !b.shieldBroken;
        b.behavior = 'STALK';
        b.stateTimer = b.phase === 2 ? 0.95 : 1.35;
      }
    }
  }

  private aiGoliath(b: Boss, dt: number, dx: number, dist: number): void {
    // Phase 2 transition at 60% HP (lost 40%): Fury of the Giant!
    if (b.phase === 1 && b.hp <= b.maxHp * 0.6) {
      b.phase = 2;
      b.weakSpotOpen = true;
      b.roarRingTimer = 0.65;
      b.behavior = 'STAGGER';
      b.stateTimer = 1.2;
      b.vx = 0;
      audio.playRoar(0.52);
      audio.setMusicIntensity(2);
      this.addShake(20);
      this.triggerFlash('#ffb65c', 0.38);
      this.addFloatingText(b.x, b.y - b.h - 24, 'FASE 2 — FÚRIA DO GIGANTE!', '#ffe066', 25);
      return;
    }

    // Phase 3 climax trigger at 15% HP: Long devastating final swing with bright glowing forehead!
    if (
      b.hp <= b.maxHp * 0.15 &&
      b.behavior !== 'FINAL_TELEGRAPH' &&
      b.behavior !== 'FINAL_STRIKE' &&
      b.behavior !== 'STAGGER' &&
      b.behavior !== 'DEFEATED'
    ) {
      b.behavior = 'FINAL_TELEGRAPH';
      b.stateTimer = 2.8;
      b.stateDuration = 2.8;
      b.shieldUp = false;
      b.weakSpotOpen = true;
      b.vx = 0;
      b.roarRingTimer = 0.65;
      audio.playRoar(0.46);
      this.addShake(16);
      this.triggerFlash('#ffe082', 0.28);
      this.addFloatingText(b.x, b.y - b.h - 24, 'GOLPE FINAL — MIRE NA TESTA!', '#ffe066', 25);
      return;
    }

    b.damageMultiplier = b.behavior === 'STAGGER' || b.behavior === 'VULNERABLE' ? 1.4 : 1.0;

    if (b.behavior === 'INTRO') {
      b.facing = dx >= 0 ? 1 : -1;
      b.shieldUp = true;
      if (b.stateTimer <= 0) {
        b.behavior = 'STALK';
        b.stateTimer = 1.6;
      }
      return;
    }

    if (b.behavior === 'STALK') {
      b.facing = dx >= 0 ? 1 : -1;
      b.shieldUp = true;
      b.weakSpotOpen = false;
      b.vx = b.facing * (b.phase === 2 ? 124 : 88);

      // Trembling monumental footsteps shake the camera!
      b.stepTimer -= dt;
      if (b.stepTimer <= 0) {
        b.stepTimer = b.phase === 2 ? 0.56 : 0.78;
        this.addShake(b.phase === 2 ? 6.5 : 4.2);
        audio.playBossFootstep(true);
        this.spawnParticles(b.x, GROUND_Y, 6, 'DUST', '#c7ab82', 20, 95, 5, 10, 0.2, 0.45, -15);
      }

      if (b.stateTimer <= 0 || dist < 240) {
        b.vx = 0;
        const mod = b.attackPatternIndex % 3;
        b.attackPatternIndex++;

        if (b.phase === 1) {
          // Fase 1: Horizontal broadsword sweep & heavy spear throw (sticks in ground 2.0s!)
          if (mod === 0) {
            b.behavior = 'TELEGRAPH_SWORD';
            b.stateTimer = 1.1;
            b.shieldUp = false;
            b.weakSpotOpen = true;
          } else if (mod === 1) {
            b.behavior = 'TELEGRAPH_JAVELIN';
            b.stateTimer = 1.15;
            b.shieldUp = false;
            b.weakSpotOpen = true;
          } else {
            b.behavior = 'TELEGRAPH_SWORD';
            b.stateTimer = 1.05;
            b.shieldUp = false;
            b.weakSpotOpen = true;
          }
        } else {
          // Fase 2: Heavy stomp with falling sky boulders & charging lunge!
          if (mod === 0) {
            b.behavior = 'TELEGRAPH_SLAM';
            b.stateTimer = 1.0;
            b.shieldUp = false;
            b.weakSpotOpen = true;
          } else if (mod === 1) {
            b.behavior = 'TELEGRAPH_CHARGE';
            b.stateTimer = 0.98;
            b.shieldUp = true;
            b.weakSpotOpen = true;
          } else {
            b.behavior = 'TELEGRAPH_SLAM';
            b.stateTimer = 0.95;
            b.shieldUp = false;
            b.weakSpotOpen = true;
          }
        }
        b.roarRingTimer = 0.65;
        audio.playRoar(0.58);
        this.addShake(8);
      }
      return;
    }

    if (b.behavior === 'TELEGRAPH_SWORD') {
      b.facing = dx >= 0 ? 1 : -1;
      b.shieldUp = false;
      b.weakSpotOpen = true;
      if (b.stateTimer <= 0) {
        b.behavior = 'SWORD';
        b.stateTimer = 0.52;
        b.swordSweepProgress = 0;
        b.attackHitPlayer = false;
        b.vx = b.facing * 240;
        audio.playStaffSwing();
      }
      return;
    }

    if (b.behavior === 'SWORD') {
      b.swordSweepProgress = Math.min(1, 1 - b.stateTimer / 0.52);
      b.vx *= 0.9;
      if (b.stateTimer <= 0) {
        b.vx = 0;
        b.behavior = 'VULNERABLE';
        b.stateTimer = 1.55;
      }
      return;
    }

    if (b.behavior === 'TELEGRAPH_CHARGE') {
      b.facing = dx >= 0 ? 1 : -1;
      if (b.stateTimer <= 0) {
        b.behavior = 'CHARGE';
        b.stateTimer = 0.85;
        b.attackHitPlayer = false;
        b.vx = b.facing * 600;
        audio.playRoar(0.54);
      }
      return;
    }

    if (b.behavior === 'CHARGE') {
      if (Math.random() < 0.5) {
        this.spawnParticles(b.x, GROUND_Y, 2, 'DUST', '#d4b88e', 30, 90, 6, 12, 0.25, 0.45, -15);
      }
      if (b.stateTimer <= 0 || Math.abs(b.x) >= ARENA_HALF_WIDTH - b.w * 0.44) {
        b.vx = 0;
        b.shieldUp = false;
        b.weakSpotOpen = true;
        b.behavior = 'VULNERABLE';
        b.stateTimer = 1.75;
        this.addShake(14);
      }
      return;
    }

    if (b.behavior === 'TELEGRAPH_SLAM') {
      b.facing = dx >= 0 ? 1 : -1;
      b.shieldUp = false;
      b.weakSpotOpen = true;
      if (b.stateTimer <= 0) {
        b.behavior = 'SLAM';
        b.stateTimer = 0.55;
        this.triggerSeismicSlam(b.x + b.facing * 90, 22, '#e67e35', 3);
        this.spawnFallingRocks(4);
      }
      return;
    }

    if (b.behavior === 'SLAM') {
      if (b.stateTimer <= 0) {
        b.behavior = 'VULNERABLE';
        b.stateTimer = 1.7;
      }
      return;
    }

    if (b.behavior === 'TELEGRAPH_JAVELIN') {
      b.facing = dx >= 0 ? 1 : -1;
      b.shieldUp = false;
      b.weakSpotOpen = true;
      if (b.stateTimer <= 0) {
        b.behavior = 'JAVELIN';
        b.stateTimer = 0.45;
        b.spearStuckTimer = 2.0; // Spear sticks in earth for 2.0s before he pulls it out!
        const d = this.player.x - b.x;
        const t = 0.62;
        this.projectiles.push({
          id: this.nextEntityId++,
          owner: 'BOSS',
          kind: 'SPEAR',
          x: b.x + b.facing * 45,
          y: b.y - 245,
          vx: clamp(d / t, -780, 780),
          vy: (-0.5 * STONE_GRAVITY * t * t + (GROUND_Y - 24 - (b.y - 245))) / t,
          radius: 16,
          damage: 26,
          critical: false,
          life: 2.8,
          maxLife: 2.8,
          rotation: 0,
          trail: [],
          stuck: false,
        });
        audio.playSlingRelease(true);
      }
      return;
    }

    if (b.behavior === 'JAVELIN') {
      if (b.stateTimer <= 0) {
        b.behavior = 'VULNERABLE';
        b.stateTimer = 2.0; // Exposed while pulling heavy spear back!
      }
      return;
    }

    if (b.behavior === 'FINAL_TELEGRAPH') {
      b.facing = dx >= 0 ? 1 : -1;
      b.shieldUp = false;
      b.weakSpotOpen = true;
      b.vx = 0;
      if (b.stateTimer <= 0) {
        b.behavior = 'FINAL_STRIKE';
        b.stateTimer = 0.55;
        b.attackHitPlayer = false;
        this.triggerSeismicSlam(b.x + b.facing * 110, 32, '#ff8c42', 3);
      }
      return;
    }

    if (b.behavior === 'FINAL_STRIKE') {
      if (b.stateTimer <= 0) {
        b.behavior = 'VULNERABLE';
        b.stateTimer = 1.4;
      }
      return;
    }

    if (b.behavior === 'VULNERABLE' || b.behavior === 'STAGGER') {
      b.vx *= 0.85;
      b.shieldUp = false;
      b.weakSpotOpen = true;
      if (b.stateTimer <= 0) {
        if (b.hp <= b.maxHp * 0.15) {
          // Loop final climax telegraph cleanly until landed!
          b.behavior = 'FINAL_TELEGRAPH';
          b.stateTimer = 2.6;
          b.roarRingTimer = 0.65;
          audio.playRoar(0.48);
        } else {
          b.shieldUp = true;
          b.weakSpotOpen = false;
          b.behavior = 'STALK';
          b.stateTimer = b.phase === 2 ? 1.15 : 1.5;
        }
      }
    }
  }

  private spawnFallingRocks(count: number): void {
    for (let i = 0; i < count; i++) {
      const targetX = clamp(
        this.player.x + (i - 1.5) * 140 + (Math.random() - 0.5) * 60,
        -ARENA_HALF_WIDTH + 90,
        ARENA_HALF_WIDTH - 90,
      );
      this.projectiles.push({
        id: this.nextEntityId++,
        owner: 'BOSS',
        kind: 'FALLING_ROCK',
        x: targetX,
        y: -520 - i * 110,
        vx: (Math.random() - 0.5) * 28,
        vy: 140,
        radius: 22 + Math.random() * 8,
        damage: 18,
        critical: false,
        life: 4.0,
        maxLife: 4.0,
        rotation: Math.random() * Math.PI * 2,
        trail: [],
        stuck: false,
      });
    }
  }

  private triggerSeismicSlam(originX: number, damage: number, color: string, count: number): void {
    audio.playSlam();
    this.hitstopTimer = HITSTOP_SLAM;
    this.addShake(15);
    this.spawnParticles(originX, GROUND_Y, 18, 'DUST', '#d4b88e', 80, 290, 6, 14, 0.35, 0.7, 180);

    const speeds = count === 3 ? [-520, -340, 340, 520] : [-440, 440];
    for (const spd of speeds) {
      this.shockwaves.push({
        x: originX,
        y: GROUND_Y,
        vx: spd,
        width: 58,
        height: 46,
        damage,
        life: 1.5,
        maxLife: 1.5,
        hitPlayer: false,
        color,
      });
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      if (pr.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }

      if (!pr.stuck) {
        pr.vy += (pr.kind === 'FALLING_ROCK' ? 690 : STONE_GRAVITY) * dt;
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;
        pr.rotation = pr.kind === 'FALLING_ROCK' ? pr.rotation + dt * 4.5 : Math.atan2(pr.vy, pr.vx);
        if (pr.kind !== 'FALLING_ROCK') {
          pr.trail.push({ x: pr.x, y: pr.y });
          if (pr.trail.length > (pr.critical ? 16 : 9)) {
            pr.trail.shift();
          }
        }
      }

      // Ground collision
      if (pr.y >= GROUND_Y) {
        if (pr.kind === 'SPEAR' && !pr.stuck) {
          pr.stuck = true;
          pr.y = GROUND_Y - 12;
          pr.vx = 0;
          pr.vy = 0;
          pr.life = Math.min(pr.life, 2.0);
          this.addShake(11);
          audio.playSlam();
          this.spawnParticles(pr.x, GROUND_Y, 12, 'DUST', '#d4b88e', 50, 180, 5, 11, 0.25, 0.5, 140);
        } else if (pr.kind === 'FALLING_ROCK') {
          this.addShake(6);
          this.spawnParticles(pr.x, GROUND_Y, 10, 'DUST', '#b89f78', 40, 170, 5, 10, 0.22, 0.45, 140);
          this.projectiles.splice(i, 1);
          continue;
        } else if (!pr.stuck) {
          this.spawnParticles(pr.x, GROUND_Y, 5, 'DUST', '#d4c4aa', 25, 90, 3, 6, 0.18, 0.35, 120);
          this.projectiles.splice(i, 1);
          continue;
        }
      }

      // Hit checks (skip ricocheted stones!)
      if (pr.owner === 'PLAYER' && !pr.ricocheted && this.boss && this.boss.behavior !== 'DEFEATED') {
        const b = this.boss;
        // Forehead / weak-spot check first!
        let hitWeakSpot = false;
        if (b.weakSpotOpen) {
          const wx = b.x + b.facing * (b.id === 'GOLIAS' ? 14 : 18);
          const wy = b.y + b.weakSpotOffsetY;
          const bonusR = b.behavior === 'FINAL_TELEGRAPH' ? 28 : 14;
          if (Math.hypot(pr.x - wx, pr.y - wy) < b.weakSpotRadius + pr.radius + bonusR) {
            hitWeakSpot = true;
          }
        }

        const hitBody =
          pr.x > b.x - b.w * 0.52 &&
          pr.x < b.x + b.w * 0.52 &&
          pr.y > b.y - b.h - 10 &&
          pr.y < b.y + 8;

        if (hitWeakSpot || hitBody) {
          this.stats.stonesHit++;
          const hittingFront = (pr.x - b.x) * b.facing > 0;

          if (b.id === 'GOLIAS' && !hitWeakSpot) {
            // Bronze Armor Ricochet! Stones bounce off chest/shield for reduced damage!
            const reduced = Math.max(6, Math.round(pr.damage * 0.35));
            this.damageBoss(reduced, false, pr.x, pr.y, false);
            audio.playBronzeRicochet();
            this.spawnParticles(pr.x, pr.y, 10, 'SPARK', '#f0cf80', 90, 290, 2.5, 5, 0.18, 0.38, 180);
            this.addFloatingText(pr.x, pr.y - 26, 'RICOCHETE!', '#d4dce6', 17);
            pr.ricocheted = true;
            pr.vx = -pr.vx * 0.42;
            pr.vy = -260;
            pr.life = 0.42;
            continue;
          } else if (b.id === 'JUIZ_CAMPEAO' && b.shieldUp && hittingFront && !hitWeakSpot) {
            if (pr.critical) {
              b.shieldUp = false;
              b.behavior = 'STAGGER';
              b.stateTimer = 2.0;
              b.vx = -b.facing * 120;
              this.damageBoss(Math.round(pr.damage * 1.1), true, pr.x, pr.y, false);
              this.addFloatingText(b.x, b.y - b.h - 24, 'ESCUDO QUEBRADO!', '#ffe066', 22);
            } else {
              this.handleShieldBlock(pr.x, pr.y);
            }
          } else {
            const isGoliathHead = b.id === 'GOLIAS' && hitWeakSpot;
            const isDecisiveClimax =
              isGoliathHead && pr.critical && (b.behavior === 'FINAL_TELEGRAPH' || b.hp <= b.maxHp * 0.15);

            if (isDecisiveClimax) {
              // Dramatic 0.30s HITSTOP & guaranteed decisive kill!
              this.hitstopTimer = HITSTOP_DECISIVE_CLIMAX;
              this.addShake(30);
              this.triggerFlash('#fff6cc', 0.62);
              this.camera.zoomPunch = 0.12;
              this.stats.criticalHits++;
              audio.playStoneImpact(true, true);
              this.addFloatingText(pr.x, pr.y - 34, 'GOLPE DECISIVO!', '#ffe066', 32);
              b.hp = 0;
              b.flashTimer = 0.25;
              this.onBossDefeated(b);
            } else {
              const weakBonus = this.getCritDamageMult();
              const mult =
                (hitWeakSpot ? (pr.critical ? 2.5 * weakBonus : 1.75 * weakBonus) : 1.0) *
                b.damageMultiplier;
              const finalDmg = Math.round(pr.damage * mult);
              audio.playStoneImpact(pr.critical || hitWeakSpot, isGoliathHead);
              this.damageBoss(finalDmg, pr.critical || hitWeakSpot, pr.x, pr.y, isGoliathHead);
              if (hitWeakSpot && pr.critical && b.behavior !== 'DEFEATED') {
                b.behavior = 'STAGGER';
                b.stateTimer = b.id === 'GOLIAS' ? 1.9 : 1.5;
                b.weakSpotOpen = false;
              }
            }
          }
          this.projectiles.splice(i, 1);
          continue;
        }
      } else if (pr.owner === 'BOSS' && !pr.stuck) {
        const p = this.player;
        if (Math.abs(pr.x - p.x) < p.w * 0.45 + pr.radius && pr.y > p.y - p.h && pr.y < p.y) {
          if (p.invulnTimer > 0 && p.rollTimer > 0) {
            this.awardPerfectDodge();
          } else if (p.invulnTimer <= 0) {
            this.damagePlayer(pr.damage, pr.x);
            this.projectiles.splice(i, 1);
          }
        }
      }
    }
  }

  private updateShockwaves(dt: number): void {
    const p = this.player;
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.x += sw.vx * dt;
      sw.life -= dt;
      if (sw.life <= 0 || Math.abs(sw.x) > ARENA_HALF_WIDTH + 220) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      if (!sw.hitPlayer && Math.abs(p.x - sw.x) < sw.width * 0.45 + p.w * 0.25 && p.y > sw.y - sw.height) {
        if (p.invulnTimer > 0 && p.rollTimer > 0) {
          this.awardPerfectDodge();
        } else if (p.invulnTimer <= 0) {
          sw.hitPlayer = true;
          this.damagePlayer(sw.damage, sw.x);
        }
      }
    }
  }

  private updateGroundStones(dt: number): void {
    this.groundStoneSpawnTimer -= dt;
    if (this.groundStoneSpawnTimer <= 0) {
      this.groundStoneSpawnTimer = 6.5;
      if (this.player.stones < this.player.maxStones || this.groundStones.length === 0) {
        this.spawnGroundStone();
      }
    }

    for (let i = this.groundStones.length - 1; i >= 0; i--) {
      const st = this.groundStones[i];
      st.life -= dt;
      if (st.life <= 0) {
        this.groundStones.splice(i, 1);
        continue;
      }
      if (Math.abs(this.player.x - st.x) < 42 && this.player.y > GROUND_Y - 40) {
        if (this.player.stones < this.player.maxStones) {
          this.player.stones++;
          this.player.stoneReloadTimer = 0;
          audio.playStonePickup();
          this.spawnParticles(st.x, GROUND_Y - 12, 8, 'WATER', '#9ee8ff', 40, 140, 2.5, 5, 0.25, 0.45, 180);
          this.addFloatingText(st.x, GROUND_Y - 38, '+1 PEDRA', '#9ee8ff', 17);
          this.groundStones.splice(i, 1);
        }
      }
    }
  }

  private handleShieldBlock(x: number, y: number): void {
    audio.playShieldClang();
    this.addShake(6);
    this.spawnParticles(x, y, 10, 'SPARK', '#d8dee8', 90, 260, 2.5, 4.5, 0.16, 0.34, 180);
    this.addFloatingText(x, y - 24, 'BLOQUEADO', '#c5cdd9', 18);
  }

  private awardPerfectDodge(): void {
    if (this.player.perfectDodgeAwarded) return;
    this.player.perfectDodgeAwarded = true;
    this.stats.perfectDodges++;
    this.player.stamina = Math.min(this.player.maxStamina, this.player.stamina + 20);
    this.hitstopTimer = HITSTOP_PERFECT_DODGE;
    this.triggerFlash('#9cebff', 0.16);
    audio.playPerfectDodge();
    this.addFloatingText(this.player.x, this.player.y - 86, 'ESQUIVA PERFEITA!', '#8ee8ff', 20);
  }

  private damageBoss(
    amount: number,
    critical: boolean,
    hitX: number,
    hitY: number,
    isGoliathHead: boolean,
  ): void {
    const b = this.boss;
    if (!b || b.behavior === 'DEFEATED') return;
    b.hp = Math.max(0, b.hp - amount);
    b.flashTimer = 0.12;

    if (critical) {
      this.stats.criticalHits++;
      this.hitstopTimer = isGoliathHead ? HITSTOP_GOLIATH_HEAD : HITSTOP_CRIT;
      this.camera.zoomPunch = isGoliathHead ? 0.085 : 0.05;
      this.addShake(isGoliathHead ? 20 : 12);
      this.triggerFlash('#ffe58f', isGoliathHead ? 0.28 : 0.14);
      this.spawnParticles(hitX, hitY, isGoliathHead ? 26 : 16, 'SPARK', '#ffe066', 120, 420, 3, 6.5, 0.2, 0.5, 160);
      this.particles.push({
        x: hitX,
        y: hitY,
        vx: 0,
        vy: 0,
        size: isGoliathHead ? 68 : 44,
        color: '#fff2a6',
        alpha: 0.9,
        life: 0.28,
        maxLife: 0.28,
        gravity: 0,
        kind: 'RING',
      });
      audio.playHit(true, isGoliathHead);
      const label = isGoliathHead ? `NA TESTA! -${amount}` : `CRÍTICO! -${amount}`;
      this.addFloatingText(hitX, hitY - 26, label, '#ffe066', isGoliathHead ? 28 : 24);
    } else {
      this.addShake(5);
      this.spawnParticles(hitX, hitY, 8, 'SPARK', '#f7e5c6', 70, 220, 2.5, 4.5, 0.16, 0.32, 160);
      audio.playHit(false);
      this.addFloatingText(hitX, hitY - 18, `-${amount}`, '#f7f1e6', 20);
    }

    if (b.hp <= 0) {
      this.onBossDefeated(b);
    }
  }

  private damagePlayer(amount: number, sourceX: number): void {
    const p = this.player;
    const finalDmg = this.noDamageMode ? p.hp : amount;
    p.hp = Math.max(0, p.hp - finalDmg);
    this.stats.damageTaken += amount;
    p.invulnTimer = 0.85;
    p.hurtTimer = 0.85;
    p.vx = (p.x >= sourceX ? 1 : -1) * 340;
    p.vy = -260;
    p.grounded = false;
    p.slingCharging = false;
    audio.stopSlingWhir();
    audio.playPlayerHurt();
    this.addShake(11);
    this.triggerFlash('#e8533f', 0.26);
    this.spawnParticles(p.x, p.y - 38, 12, 'SPARK', '#ff7b61', 90, 260, 2.5, 5, 0.2, 0.4, 240);
    this.addFloatingText(
      p.x,
      p.y - 82,
      this.noDamageMode ? 'DANO SOFRIDO!' : `-${amount}`,
      '#ff8c75',
      22,
    );

    if (p.hp <= 0) {
      this.enterState('DERROTA');
    }
  }

  private onBossDefeated(b: Boss): void {
    b.behavior = 'DEFEATED';
    // Golias falls face-first toward David into the Valley of Elah dust!
    b.defeatDir = b.id === 'GOLIAS' ? b.facing : (-b.facing as 1 | -1);
    b.vx = b.id === 'GOLIAS' ? b.facing * 45 : -b.facing * 90;
    b.shieldUp = false;
    b.weakSpotOpen = false;
    this.stats.bossesDefeated++;
    this.slowMoTimer = b.id === 'GOLIAS' ? 1.2 : 0.85;
    this.addShake(b.id === 'GOLIAS' ? 26 : 18);
    this.triggerFlash('#fff1c9', 0.46);
    this.spawnParticles(b.x, b.y - b.h * 0.5, 32, 'SPARK', '#ffe066', 100, 440, 3, 7, 0.35, 0.9, 160);
    audio.playVictoryFanfare();

    // Autosave defeated boss & records
    const bossRes = markBossDefeated(
      this.saveData,
      b.id,
      this.bossRushBoss === b.id ? this.stats.elapsedTime : undefined,
      this.bossRushBoss === b.id ? this.stats.damageTaken === 0 : false,
    );
    this.saveData = bossRes.data;
    if (this.bossRushBoss === b.id && bossRes.isNewRecord) {
      this.isNewRecord = true;
    }

    // Free Boss Rush mode ends immediately after defeating the chosen boss
    if (this.bossRushBoss && this.bossRushBoss === b.id) {
      this.showBanner(
        `${b.name} Derrotado!`,
        this.isNewRecord ? 'Novo recorde de tempo!' : 'Vitória no Boss Rush Livre',
        2.5,
      );
      this.pendingNextState = 'VITORIA';
      this.transitionTimer = 2.7;
      return;
    }

    if (this.state === 'CHEFE_1_LEAO_URSO' && this.chefe1SubWave === 1) {
      this.showBanner('O Leão Caiu!', 'Aproxime-se... o Urso vem da colina', 2.4);
      this.pendingWave2 = true;
      this.transitionTimer = 2.6;
    } else if (this.state === 'CHEFE_1_LEAO_URSO' && this.chefe1SubWave === 2) {
      this.showBanner('Rebanho Salvo!', 'Hora de se preparar no acampamento', 2.4);
      this.nextChapterAfterCamp = 'CHEFE_2_JUIZES';
      this.pendingNextState = 'ACAMPAMENTO';
      this.transitionTimer = 2.6;
    } else if (this.state === 'CHEFE_2_JUIZES') {
      this.showBanner('Comandante Derrotado!', 'Prepare-se para o Vale de Elá', 2.4);
      this.nextChapterAfterCamp = 'PROLOGO_GOLIAS';
      this.pendingNextState = 'ACAMPAMENTO';
      this.transitionTimer = 2.6;
    } else if (this.state === 'CHEFE_3_GOLIAS') {
      const fullRes = markFullRunVictory(
        this.saveData,
        this.stats.elapsedTime,
        this.stats.damageTaken === 0,
      );
      this.saveData = fullRes.data;
      if (fullRes.isNewRecord) this.isNewRecord = true;
      this.showBanner('Golias Caiu!', 'O Exército de Israel celebra a vitória!', 3.2);
      this.pendingNextState = 'VITORIA';
      this.transitionTimer = 3.6;
    }
  }

  private updateTransitions(dt: number): void {
    if (this.transitionTimer <= 0) return;
    this.transitionTimer -= dt;
    if (this.transitionTimer <= 0) {
      if (this.pendingWave2) {
        this.pendingWave2 = false;
        this.chefe1SubWave = 2;
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 30);
        this.player.stones = this.player.maxStones;
        this.boss = this.createBoss('URSO');
        this.panicFlock(2.4);
        this.showBanner('O Urso das Pedras', 'Salte sobre as ondas sísmicas', 2.4);
        audio.playRoar(0.75);
        this.addShake(12);
      } else if (this.pendingNextState) {
        const next = this.pendingNextState;
        this.pendingNextState = null;
        this.enterState(next);
      }
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      if (ft.life <= 0) {
        this.floatingTexts.splice(i, 1);
        continue;
      }
      ft.y += ft.vy * dt;
      ft.vy *= 0.92;
    }
  }

  private updateCamera(dt: number): void {
    const p = this.player;
    const b = this.boss;
    const isPortrait = this.height > this.width;

    if (b && this.state !== 'MENU' && this.state !== 'PROLOGO_REBANHO') {
      const minX = Math.min(p.x - 130, b.x - b.w * 0.68);
      const maxX = Math.max(p.x + 130, b.x + b.w * 0.68);
      const spanX = Math.max(540, maxX - minX);
      const spanY = Math.max(300, Math.max(b.h, 190) + 170);

      this.camera.targetX = (minX + maxX) * 0.5;
      this.camera.targetY = -Math.min(b.h * 0.34, 105);

      const zoomByW = (this.width * 0.88) / spanX;
      const zoomByH = (this.height * 0.68) / spanY;
      this.camera.targetZoom = clamp(Math.min(zoomByW, zoomByH), isPortrait ? 0.42 : 0.54, 1.08);
    } else if (this.state === 'PROLOGO_REBANHO') {
      this.camera.targetX = -210;
      this.camera.targetY = -75;
      this.camera.targetZoom = isPortrait ? 0.72 : 1.02;
    } else {
      // Gentle living pasture camera drift on Menu
      this.camera.targetX = -150 + Math.sin(this.time * 0.25) * 45;
      this.camera.targetY = -85;
      this.camera.targetZoom = isPortrait ? 0.65 : 0.96;
    }

    const smooth = 1 - Math.exp(-5.8 * dt);
    this.camera.x = lerp(this.camera.x, this.camera.targetX, smooth);
    this.camera.y = lerp(this.camera.y, this.camera.targetY, smooth);
    this.camera.zoom = lerp(this.camera.zoom, this.camera.targetZoom, smooth);
  }

  private render(): void {
    renderGame(this.ctx, {
      width: this.width,
      height: this.height,
      time: this.time,
      arena: this.arena,
      camera: this.camera,
      player: this.player,
      boss: this.boss,
      projectiles: this.projectiles,
      shockwaves: this.shockwaves,
      groundStones: this.groundStones,
      sheep: this.sheep,
      particles: this.particles,
      floatingTexts: this.floatingTexts,
      flashAlpha: this.flashAlpha,
      flashColor: this.flashColor,
    });
  }

  private emitHud(): void {
    const b = this.boss;
    let bossTag = '';
    let bossTagKind: HudSnapshot['bossTagKind'] = 'NONE';
    if (b && b.behavior !== 'DEFEATED') {
      if (b.behavior === 'FINAL_TELEGRAPH') {
        bossTag = 'GOLPE FINAL — TESTA!';
        bossTagKind = 'WEAK';
      } else if (
        b.behavior === 'TELEGRAPH_POUNCE' ||
        b.behavior === 'TELEGRAPH_SLAM' ||
        b.behavior === 'TELEGRAPH_CHARGE' ||
        b.behavior === 'TELEGRAPH_JAVELIN' ||
        b.behavior === 'TELEGRAPH_SPEAR' ||
        b.behavior === 'TELEGRAPH_SWORD'
      ) {
        bossTag = 'ATAQUE IMINENTE!';
        bossTagKind = 'DANGER';
      } else if (b.weakSpotOpen && (b.id === 'GOLIAS' || b.id === 'JUIZ_CAMPEAO')) {
        bossTag = b.id === 'GOLIAS' ? 'PONTO FRACO: TESTA' : 'PONTO FRACO EXPOSTO';
        bossTagKind = 'WEAK';
      } else if (b.behavior === 'VULNERABLE' || b.behavior === 'STAGGER') {
        bossTag = 'VULNERÁVEL';
        bossTagKind = 'VULNERABLE';
      } else if (b.shieldUp && !b.shieldBroken) {
        bossTag = b.id === 'GOLIAS' ? 'ARMADURA DE BRONZE' : 'ESCUDO ERGUIDO';
        bossTagKind = 'SHIELD';
      } else if (b.shieldBroken) {
        bossTag = 'FÚRIA · FASE 2';
        bossTagKind = 'DANGER';
      }
    }

    const bannerAlpha =
      this.bannerTimer > 0
        ? Math.min(1, Math.min(this.bannerTimer * 1.6, (this.bannerDuration - this.bannerTimer) * 4))
        : 0;

    const currentDialogue =
      this.state === 'PROLOGO_REBANHO'
        ? PROLOGUE_DIALOGUE[this.dialogueIndex]
        : this.state === 'PROLOGO_GOLIAS'
          ? this.goliathArmorTested
            ? GOLIATH_ARMOR_TEST_LINE
            : GOLIATH_DIALOGUE[this.dialogueIndex]
          : null;

    this.onHudUpdate({
      state: this.state,
      arena: this.arena,
      playerHp: Math.ceil(this.player.hp),
      playerMaxHp: this.player.maxHp,
      playerHpTrail: this.player.hpTrail,
      playerStamina: Math.round(this.player.stamina),
      playerMaxStamina: this.player.maxStamina,
      stones: this.player.stones,
      maxStones: this.player.maxStones,
      stoneReloadProgress: this.player.stoneReloadTimer / this.player.stoneReloadDuration,
      slingCharging: this.player.slingCharging,
      slingSweetSpot: this.player.slingSweetSpot,
      slingChargeRatio: Math.min(1, this.player.slingChargeTime / 1.38),

      bossActive:
        !!b &&
        this.state !== 'MENU' &&
        this.state !== 'PROLOGO_REBANHO' &&
        this.state !== 'PROLOGO_GOLIAS' &&
        this.state !== 'ACAMPAMENTO' &&
        this.state !== 'VITORIA' &&
        this.state !== 'DERROTA',
      bossId: b?.id ?? null,
      bossName: b?.name ?? '',
      bossSubtitle: b?.subtitle ?? '',
      bossHp: Math.ceil(b?.hp ?? 0),
      bossMaxHp: b?.maxHp ?? 1,
      bossHpTrail: b?.hpTrail ?? 0,
      bossPhase: b?.phase ?? 1,
      bossTag,
      bossTagKind,
      chefe1SubWave: this.chefe1SubWave,

      dialogue: currentDialogue,
      dialogueIndex: this.dialogueIndex,
      dialogueTotal:
        this.state === 'PROLOGO_GOLIAS' ? GOLIATH_DIALOGUE.length : PROLOGUE_DIALOGUE.length,
      goliathArmorTested: this.goliathArmorTested,

      bannerTitle: this.bannerTimer > 0 ? this.bannerTitle : null,
      bannerSubtitle: this.bannerTimer > 0 ? this.bannerSubtitle : null,
      bannerAlpha,

      lastCheckpoint: this.lastCheckpoint,
      nextChapterAfterCamp: this.nextChapterAfterCamp,
      campTitle: this.campTitle,
      blessings: [...this.blessings],
      stats: { ...this.stats },
      paused: this.paused,
      muted: audio.isMuted(),

      saveData: this.saveData,
      bossRushBoss: this.bossRushBoss,
      noDamageMode: this.noDamageMode,
      isNewRecord: this.isNewRecord,
    });
  }
}
