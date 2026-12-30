export type GameState =
  | 'MENU'
  | 'PROLOGO_REBANHO'
  | 'CHEFE_1_LEAO_URSO'
  | 'ACAMPAMENTO'
  | 'CHEFE_2_JUIZES'
  | 'PROLOGO_GOLIAS'
  | 'CHEFE_3_GOLIAS'
  | 'VITORIA'
  | 'DERROTA';

export type BlessingId = 'PEDRAS_LISAS' | 'AGILIDADE_PASTOR' | 'FE_INABALAVEL';

export interface BlessingDef {
  id: BlessingId;
  title: string;
  subtitle: string;
  effect: string;
  statLabel: string;
}

export type BossId = 'LEAO' | 'URSO' | 'JUIZ_CAMPEAO' | 'GOLIAS';

export type BossBehavior =
  | 'INTRO'
  | 'IDLE'
  | 'STALK'
  | 'TELEGRAPH_POUNCE'
  | 'POUNCE'
  | 'TELEGRAPH_SLAM'
  | 'SLAM'
  | 'TELEGRAPH_CHARGE'
  | 'CHARGE'
  | 'TELEGRAPH_JAVELIN'
  | 'JAVELIN'
  | 'TELEGRAPH_SPEAR'
  | 'SPEAR'
  | 'TELEGRAPH_SWORD'
  | 'SWORD'
  | 'FINAL_TELEGRAPH'
  | 'FINAL_STRIKE'
  | 'VULNERABLE'
  | 'STAGGER'
  | 'DEFEATED';

export type ArenaTheme = 'BELEM' | 'JUIZES' | 'ELA';

export interface Vec2 {
  x: number;
  y: number;
}

export interface DialogueLine {
  speaker: string;
  text: string;
  hint?: string;
}

export interface Afterimage {
  x: number;
  y: number;
  facing: 1 | -1;
  alpha: number;
  scaleX: number;
  scaleY: number;
  rolling: boolean;
}

export interface Player {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  facing: 1 | -1;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  jumpHeld: boolean;

  hp: number;
  maxHp: number;
  hpTrail: number;
  stamina: number;
  maxStamina: number;
  staminaRegenDelay: number;

  stones: number;
  maxStones: number;
  stoneReloadTimer: number;
  stoneReloadDuration: number;

  // Dodge-roll
  rollTimer: number;
  rollDuration: number;
  rollCooldown: number;
  rollDir: 1 | -1;
  invulnTimer: number;
  hurtTimer: number;
  perfectDodgeAwarded: boolean;

  // Staff attack
  staffTimer: number;
  staffDuration: number;
  staffCooldown: number;
  staffCombo: 0 | 1;
  staffHitBoss: boolean;

  // Sling
  slingCharging: boolean;
  slingChargeTime: number; // seconds held
  slingAngle: number; // world angle in radians
  slingSpinPhase: number;
  slingPower: number; // 0..1 computed
  slingSweetSpot: boolean;
  slingOvercharged: boolean;
  slingReleaseAnim: number;
  slingReleaseAngle: number;

  // Animation
  runCycle: number;
  squashX: number;
  squashY: number;
  capePoints: Vec2[];
  afterimages: Afterimage[];
}

export interface Boss {
  id: BossId;
  name: string;
  subtitle: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  facing: 1 | -1;
  grounded: boolean;

  hp: number;
  maxHp: number;
  hpTrail: number;
  phase: 1 | 2;

  behavior: BossBehavior;
  stateTimer: number;
  stateDuration: number;
  attackPatternIndex: number;
  attackHitPlayer: boolean;
  flashTimer: number;
  roarRingTimer: number;
  animTime: number;
  targetX: number;

  // Shield / Weak spot
  shieldUp: boolean;
  shieldBroken: boolean;
  weakSpotOpen: boolean;
  weakSpotOffsetY: number;
  weakSpotRadius: number;
  spearStuckTimer: number;
  stepTimer: number;
  defeatFallAngle: number;
  defeatDir: 1 | -1;
  damageMultiplier: number;
  swordSweepProgress: number;
}

export interface Projectile {
  id: number;
  owner: 'PLAYER' | 'BOSS';
  kind: 'STONE' | 'JAVELIN' | 'SPEAR' | 'FALLING_ROCK';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  critical: boolean;
  life: number;
  maxLife: number;
  rotation: number;
  trail: Vec2[];
  stuck: boolean;
  ricocheted?: boolean;
}

export interface Shockwave {
  x: number;
  y: number;
  vx: number;
  width: number;
  height: number;
  damage: number;
  life: number;
  maxLife: number;
  hitPlayer: boolean;
  color: string;
}

export interface GroundStone {
  id: number;
  x: number;
  y: number;
  bobPhase: number;
  life: number;
}

export interface Sheep {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  scale: number;
  phase: number;
  panicTimer: number;
  grazeTimer: number;
  woolTint: string;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  kind: 'DUST' | 'SPARK' | 'GLOW' | 'RING' | 'EMBER' | 'WATER';
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

export interface Camera {
  x: number;
  y: number;
  zoom: number;
  targetX: number;
  targetY: number;
  targetZoom: number;
  shakePower: number;
  shakeX: number;
  shakeY: number;
  zoomPunch: number;
}

export interface RunStats {
  elapsedTime: number;
  criticalHits: number;
  perfectDodges: number;
  damageTaken: number;
  stonesThrown: number;
  stonesHit: number;
  bossesDefeated: number;
}

export interface SaveData {
  gameBeaten: boolean;
  defeatedBosses: BossId[];
  unlockedBlessings: BlessingId[];
  bestTimes: Partial<Record<BossId | 'FULL_RUN', number>>;
  noDamageBest: Partial<Record<BossId | 'FULL_RUN', boolean>>;
}

export interface HudSnapshot {
  state: GameState;
  arena: ArenaTheme;
  playerHp: number;
  playerMaxHp: number;
  playerHpTrail: number;
  playerStamina: number;
  playerMaxStamina: number;
  stones: number;
  maxStones: number;
  stoneReloadProgress: number; // 0..1
  slingCharging: boolean;
  slingSweetSpot: boolean;
  slingChargeRatio: number; // 0..1

  bossActive: boolean;
  bossId: BossId | null;
  bossName: string;
  bossSubtitle: string;
  bossHp: number;
  bossMaxHp: number;
  bossHpTrail: number;
  bossPhase: 1 | 2;
  bossTag: string; // e.g., "RUGINDO!", "VULNERÁVEL", "ESCUDO", "PONTO FRACO"
  bossTagKind: 'NONE' | 'DANGER' | 'VULNERABLE' | 'SHIELD' | 'WEAK';
  chefe1SubWave: 1 | 2; // 1 = Leão, 2 = Urso

  dialogue: DialogueLine | null;
  dialogueIndex: number;
  dialogueTotal: number;
  goliathArmorTested: boolean;

  bannerTitle: string | null;
  bannerSubtitle: string | null;
  bannerAlpha: number;

  lastCheckpoint: GameState;
  nextChapterAfterCamp: GameState | null;
  campTitle: string;
  blessings: BlessingId[];
  stats: RunStats;
  paused: boolean;
  muted: boolean;

  saveData: SaveData;
  bossRushBoss: BossId | null;
  noDamageMode: boolean;
  isNewRecord: boolean;
}

export interface InputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jump: boolean;
  jumpJustPressed: boolean;
  rollJustPressed: boolean;
  staffJustPressed: boolean;
  slingHeldKey: boolean;
  slingHeldMouse: boolean;
  slingHeldTouch: boolean;
  mouseScreenX: number;
  mouseScreenY: number;
  touchMoveX: number; // -1..1 analog joystick
  touchAimActive: boolean;
  touchAimVecX: number;
  touchAimVecY: number;
}
