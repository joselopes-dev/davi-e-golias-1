import React, { useEffect, useRef, useState } from 'react';
import {
  CircleDot,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trophy,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { TouchControls } from './components/TouchControls';
import { BLESSINGS, SLING_SWEET_END, SLING_SWEET_START } from './game/constants';
import { GameEngine } from './game/engine';
import { createDefaultSave } from './game/storage';
import type { BlessingId, BossId, GameState, HudSnapshot } from './game/types';

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

const INITIAL_HUD: HudSnapshot = {
  state: 'MENU',
  arena: 'BELEM',
  playerHp: 100,
  playerMaxHp: 100,
  playerHpTrail: 100,
  playerStamina: 100,
  playerMaxStamina: 100,
  stones: 5,
  maxStones: 5,
  stoneReloadProgress: 0,
  slingCharging: false,
  slingSweetSpot: false,
  slingChargeRatio: 0,

  bossActive: false,
  bossId: null,
  bossName: '',
  bossSubtitle: '',
  bossHp: 0,
  bossMaxHp: 1,
  bossHpTrail: 0,
  bossPhase: 1,
  bossTag: '',
  bossTagKind: 'NONE',
  chefe1SubWave: 1,

  dialogue: null,
  dialogueIndex: 0,
  dialogueTotal: 3,
  goliathArmorTested: false,

  bannerTitle: null,
  bannerSubtitle: null,
  bannerAlpha: 0,

  lastCheckpoint: 'CHEFE_1_LEAO_URSO',
  nextChapterAfterCamp: null,
  campTitle: 'Acampamento e Preparação',
  blessings: [],
  stats: {
    elapsedTime: 0,
    criticalHits: 0,
    perfectDodges: 0,
    damageTaken: 0,
    stonesThrown: 0,
    stonesHit: 0,
    bossesDefeated: 0,
  },
  paused: false,
  muted: false,

  saveData: createDefaultSave(),
  bossRushBoss: null,
  noDamageMode: false,
  isNewRecord: false,
};

const BOSS_RUSH_LIST: { id: BossId; label: string }[] = [
  { id: 'LEAO', label: 'Leão' },
  { id: 'URSO', label: 'Urso' },
  { id: 'JUIZ_CAMPEAO', label: 'Comandante' },
  { id: 'GOLIAS', label: 'Golias' },
];

export function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [showTouch, setShowTouch] = useState(false);
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);
  const [dismissRotate, setDismissRotate] = useState(false);
  const [menuNoDamage, setMenuNoDamage] = useState(false);

  useEffect(() => {
    const isTouch =
      typeof window !== 'undefined' &&
      (window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window);
    setShowTouch(isTouch);

    const checkOrientation = () => {
      if (!isTouch) {
        setIsPortraitMobile(false);
        return;
      }
      setIsPortraitMobile(window.innerHeight > window.innerWidth);
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new GameEngine(canvas, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    engine.start();

    const onResize = () => engine.resize();
    window.addEventListener('resize', onResize);

    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', ' '].includes(e.key)) {
        e.preventDefault();
      }
      const key = e.key.toLowerCase();

      if (key === 'escape' || key === 'p') {
        engine.togglePause();
        return;
      }

      if (engineRef.current) {
        const inp = engine.input;
        if (key === 'a' || key === 'arrowleft') inp.left = true;
        if (key === 'd' || key === 'arrowright') inp.right = true;
        if (key === 'w' || key === 'arrowup') {
          if (!e.repeat) inp.jumpJustPressed = true;
          inp.up = true;
          inp.jump = true;
        }
        if (key === 's' || key === 'arrowdown') inp.down = true;
        if (e.code === 'Space') {
          if (!e.repeat) {
            inp.jumpJustPressed = true;
            const st = engine.getState();
            if (st === 'PROLOGO_REBANHO' || st === 'PROLOGO_GOLIAS') {
              engine.advanceDialogue();
            }
          }
          inp.jump = true;
        }
        if (e.key === 'Enter' && !e.repeat) {
          const st = engine.getState();
          if (st === 'PROLOGO_REBANHO' || st === 'PROLOGO_GOLIAS') {
            engine.advanceDialogue();
          }
        }
        if ((key === 'shift' || key === 'k') && !e.repeat) {
          inp.rollJustPressed = true;
        }
        if (key === 'j' && !e.repeat) {
          inp.staffJustPressed = true;
        }
        if (key === 'l') {
          inp.slingHeldKey = true;
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const inp = engine.input;
      if (key === 'a' || key === 'arrowleft') inp.left = false;
      if (key === 'd' || key === 'arrowright') inp.right = false;
      if (key === 'w' || key === 'arrowup') {
        inp.up = false;
        inp.jump = false;
      }
      if (key === 's' || key === 'arrowdown') inp.down = false;
      if (e.code === 'Space') inp.jump = false;
      if (key === 'l') inp.slingHeldKey = false;
    };

    const onBlur = () => {
      const inp = engine.input;
      inp.left = false;
      inp.right = false;
      inp.up = false;
      inp.down = false;
      inp.jump = false;
      inp.slingHeldKey = false;
      inp.slingHeldMouse = false;
      inp.slingHeldTouch = false;
      inp.touchMoveX = 0;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const isCombat =
    hud.state === 'CHEFE_1_LEAO_URSO' ||
    hud.state === 'CHEFE_2_JUIZES' ||
    hud.state === 'CHEFE_3_GOLIAS';

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!engineRef.current) return;
    if (e.pointerType === 'touch') return; // Touch uses dedicated virtual sling pad
    if (e.button !== 0) return;
    if (!isCombat || hud.paused) return;
    engineRef.current.input.mouseScreenX = e.clientX;
    engineRef.current.input.mouseScreenY = e.clientY;
    engineRef.current.input.slingHeldMouse = true;
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!engineRef.current || e.pointerType === 'touch') return;
    engineRef.current.input.mouseScreenX = e.clientX;
    engineRef.current.input.mouseScreenY = e.clientY;
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!engineRef.current || e.pointerType === 'touch') return;
    engineRef.current.input.slingHeldMouse = false;
  };

  const tryLockLandscape = () => {
    try {
      const orientation = screen.orientation as unknown as {
        lock?: (o: string) => Promise<void>;
      };
      if (orientation && typeof orientation.lock === 'function') {
        orientation.lock('landscape').catch(() => {});
      }
    } catch {
      // ignore unsupported browsers
    }
  };

  const startChapter = (ch: GameState) => {
    if (showTouch) tryLockLandscape();
    engineRef.current?.setNoDamageMode(menuNoDamage);
    engineRef.current?.jumpToChapter(ch);
  };

  const startNewGame = (noDmg = menuNoDamage) => {
    if (showTouch) tryLockLandscape();
    engineRef.current?.startNewGame(noDmg);
  };

  const startSingleBoss = (id: BossId) => {
    if (showTouch) tryLockLandscape();
    engineRef.current?.startSingleBoss(id, menuNoDamage);
  };

  const sweetStartPct = Math.round((SLING_SWEET_START / 1.38) * 100);
  const sweetWidthPct = Math.round(((SLING_SWEET_END - SLING_SWEET_START) / 1.38) * 100);

  return (
    <div className="relative h-[100dvh] w-[100vw] overflow-hidden bg-[#161214] text-[#f5efe6]">
      {/* Fullscreen Procedural 2D Canvas */}
      <canvas
        ref={canvasRef}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        onPointerCancel={handleCanvasPointerUp}
        className={`block h-full w-full ${isCombat && !hud.paused ? 'cursor-crosshair' : 'cursor-default'}`}
      />

      {/* Top-Right Minimal Utility Controls (Functional Affordances Only) */}
      <div className="fixed top-4 right-4 z-30 flex items-center gap-2">
        {isCombat && (
          <button
            type="button"
            onClick={() => setShowTouch((v) => !v)}
            title="Controles virtuais"
            aria-label="Alternar controles virtuais"
            className={`flex h-10 w-10 items-center justify-center rounded-lg border transition-colors ${
              showTouch
                ? 'border-[#f0c878]/70 bg-[#402a17]/80 text-[#ffe299]'
                : 'border-white/20 bg-[#1a1310]/60 text-[#f5efe6]/85 hover:bg-[#2a1e18]/80'
            }`}
          >
            <Smartphone className="h-4 w-4" />
          </button>
        )}
        <button
          type="button"
          onClick={() => engineRef.current?.toggleMute()}
          title={hud.muted ? 'Ativar som' : 'Silenciar som'}
          aria-label={hud.muted ? 'Ativar som' : 'Silenciar som'}
          className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/20 bg-[#1a1310]/60 text-[#f5efe6]/85 transition-colors hover:bg-[#2a1e18]/80"
        >
          {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
        {isCombat && (
          <button
            type="button"
            onClick={() => engineRef.current?.togglePause()}
            title="Pausar"
            aria-label="Pausar jogo"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/20 bg-[#1a1310]/60 text-[#f5efe6]/85 transition-colors hover:bg-[#2a1e18]/80"
          >
            {hud.paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
          </button>
        )}
      </div>

      {/* Combat HUD: Player Vitals (Top-Left) */}
      {isCombat && (
        <div className="pointer-events-none fixed top-4 left-4 z-20 w-[230px] sm:w-[272px]">
          {/* HP Bar */}
          <div className="flex items-baseline justify-between text-xs font-medium text-[#f5efe6]/90 drop-shadow">
            <span className="font-display tracking-wide">
              Davi{hud.noDamageMode ? ' · Sem Dano' : ''}
            </span>
            <span className="font-mono-num text-[11px] text-[#f5e6c8]/90">
              {hud.playerHp}/{hud.playerMaxHp} HP
            </span>
          </div>
          <div className="relative mt-1 h-3.5 w-full overflow-hidden rounded-sm border border-[#e6cfa3]/35 bg-[#1a1210]/75 shadow-inner">
            <div
              className="absolute inset-y-0 left-0 bg-[#f5e6c8]/80 transition-all duration-200"
              style={{ width: `${(hud.playerHpTrail / hud.playerMaxHp) * 100}%` }}
            />
            <div
              className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#8f2924] via-[#c74232] to-[#e06d44]"
              style={{ width: `${(hud.playerHp / hud.playerMaxHp) * 100}%` }}
            />
          </div>

          {/* Stamina Bar */}
          <div className="mt-1.5 flex items-center gap-2">
            <div className="relative h-2 flex-1 overflow-hidden rounded-sm border border-white/20 bg-[#1a1210]/70">
              <div
                className="h-full bg-gradient-to-r from-[#2c7a7b] to-[#5ec4b6]"
                style={{ width: `${(hud.playerStamina / hud.playerMaxStamina) * 100}%` }}
              />
            </div>
            <span className="font-mono-num text-[10px] text-[#cceeed]/85">EST</span>
          </div>

          {/* 5 Smooth River Stones Counter */}
          <div className="mt-2.5 flex items-center gap-2">
            <div className="flex items-center gap-1.5">
              {Array.from({ length: hud.maxStones }).map((_, idx) => {
                const filled = idx < hud.stones;
                const recharging = idx === hud.stones;
                return (
                  <div
                    key={idx}
                    className={`relative flex h-5 w-5 items-center justify-center rounded-full border transition-all ${
                      filled
                        ? 'border-[#d6f0ff]/80 bg-gradient-to-br from-[#f2fbff] via-[#b8dce8] to-[#5d8fa3] shadow-[0_0_8px_rgba(162,226,255,0.45)]'
                        : 'border-white/25 bg-[#1a1412]/70'
                    }`}
                  >
                    {recharging && (
                      <svg className="h-5 w-5 -rotate-90" viewBox="0 0 24 24">
                        <circle
                          cx="12"
                          cy="12"
                          r="9"
                          fill="none"
                          stroke="#8ee8ff"
                          strokeWidth="2.5"
                          strokeDasharray={`${hud.stoneReloadProgress * 56.5} 56.5`}
                        />
                      </svg>
                    )}
                  </div>
                );
              })}
            </div>
            <span className="font-mono-num text-[11px] text-[#d8ecf2]/85 drop-shadow">
              {hud.stones}/{hud.maxStones} pedras
            </span>
          </div>

          {/* Active RPG Blessings Compact Readout */}
          {hud.blessings.length > 0 && (
            <div className="mt-2 flex items-center gap-3 text-[11px] font-medium text-[#f2d38f]/90 drop-shadow">
              {(['PEDRAS_LISAS', 'AGILIDADE_PASTOR', 'FE_INABALAVEL'] as BlessingId[]).map((bid) => {
                const count = hud.blessings.filter((b) => b === bid).length;
                if (count === 0) return null;
                const Icon =
                  bid === 'PEDRAS_LISAS' ? CircleDot : bid === 'AGILIDADE_PASTOR' ? Wind : ShieldCheck;
                const label =
                  bid === 'PEDRAS_LISAS' ? 'Pedras' : bid === 'AGILIDADE_PASTOR' ? 'Agil.' : 'Fé';
                return (
                  <span key={bid} className="inline-flex items-center gap-1">
                    <Icon className="h-3.5 w-3.5 text-[#ffe082]" />
                    <span>
                      {label}
                      {count > 1 ? ` ×${count}` : ''}
                    </span>
                  </span>
                );
              })}
            </div>
          )}

          {/* Sling Charge Meter (Visible Only While Spinning the Sling) */}
          {hud.slingCharging && (
            <div className="mt-2.5">
              <div className="mb-0.5 flex items-center justify-between text-[11px] font-semibold drop-shadow">
                <span className={hud.slingSweetSpot ? 'text-[#ffe066]' : 'text-[#f5e6c8]/85'}>
                  {hud.slingSweetSpot ? 'Solte agora — Crítico!' : 'Girando funda...'}
                </span>
              </div>
              <div className="relative h-2 w-full overflow-hidden rounded-sm border border-[#e6cfa3]/40 bg-[#1a1210]/85">
                {/* Golden Sweet Spot Zone */}
                <div
                  className="absolute inset-y-0 bg-[#ffe066]/45"
                  style={{ left: `${sweetStartPct}%`, width: `${sweetWidthPct}%` }}
                />
                <div
                  className={`h-full transition-colors ${
                    hud.slingSweetSpot ? 'bg-[#ffe066]' : 'bg-[#d9b882]'
                  }`}
                  style={{ width: `${Math.min(100, hud.slingChargeRatio * 100)}%` }}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Boss Health Bar (Bottom Center, unobtrusive RPG framing) */}
      {hud.bossActive && (
        <div
          className={`pointer-events-none fixed inset-x-0 z-20 mx-auto w-[90%] max-w-2xl px-2 transition-all ${
            showTouch ? 'bottom-36 sm:bottom-6' : 'bottom-6'
          }`}
        >
          <div className="mb-1.5 flex items-end justify-between gap-4 drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]">
            <div className="flex items-baseline gap-2.5 truncate">
              <h2 className="font-display text-lg font-bold tracking-wide text-[#faf2e4] sm:text-2xl">
                {hud.bossName}
              </h2>
              <span className="hidden text-xs text-[#e8d5b8]/80 sm:inline">{hud.bossSubtitle}</span>
            </div>
            <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
              {hud.bossTag && (
                <span
                  className={`text-xs font-bold tracking-wide ${
                    hud.bossTagKind === 'DANGER'
                      ? 'animate-hud-pulse text-[#ff936b]'
                      : hud.bossTagKind === 'WEAK'
                        ? 'animate-hud-pulse text-[#ffe066]'
                        : hud.bossTagKind === 'VULNERABLE'
                          ? 'text-[#f8dc81]'
                          : 'text-[#d4dce6]'
                  }`}
                >
                  {hud.bossTag}
                </span>
              )}
              <span className="font-mono-num text-xs font-semibold text-[#f5e6c8]/90">
                {hud.bossHp}/{hud.bossMaxHp}
              </span>
            </div>
          </div>

          <div className="relative h-4 w-full overflow-hidden rounded-sm border border-[#d9b36c]/60 bg-[#18100d]/85 shadow-[0_6px_24px_rgba(0,0,0,0.65)]">
            <div
              className="absolute inset-y-0 left-0 bg-[#f7e2b5]/85 transition-all duration-200"
              style={{ width: `${(hud.bossHpTrail / hud.bossMaxHp) * 100}%` }}
            />
            <div
              className={`absolute inset-y-0 left-0 ${
                hud.bossTagKind === 'WEAK'
                  ? 'bg-gradient-to-r from-[#b83226] via-[#e07134] to-[#f5b942]'
                  : 'bg-gradient-to-r from-[#6e1a18] via-[#a82b24] to-[#d95334]'
              }`}
              style={{ width: `${(hud.bossHp / hud.bossMaxHp) * 100}%` }}
            />
            {/* Phase dividers: Philistine Commander (50%), Goliath (60% and 15%) */}
            {hud.bossId === 'JUIZ_CAMPEAO' && (
              <div
                className="absolute inset-y-0 w-0.5 bg-[#ffe49e]/80"
                style={{ left: '50%' }}
                aria-hidden="true"
              />
            )}
            {hud.bossId === 'GOLIAS' && (
              <>
                <div
                  className="absolute inset-y-0 w-0.5 bg-[#ffe49e]/80"
                  style={{ left: '60%' }}
                  aria-hidden="true"
                />
                <div
                  className="absolute inset-y-0 w-0.5 bg-[#ffe066]"
                  style={{ left: '15%' }}
                  aria-hidden="true"
                />
              </>
            )}
          </div>

          {/* Quiet wave/chapter indicator below bar */}
          <div className="mt-1 flex items-center justify-between text-[11px] text-[#e8d5b8]/65">
            <span>
              {hud.state === 'CHEFE_1_LEAO_URSO'
                ? `Pastagens de Belém · Chefe ${hud.chefe1SubWave}/2`
                : hud.state === 'CHEFE_2_JUIZES'
                  ? 'Vale dos Juízes · Capítulo 2'
                  : 'Vale de Elá · Batalha Final'}
            </span>
            {!showTouch && (
              <span className="hidden sm:inline">
                A/D mover · Espaço pular · Shift rolar · J cajado · Mouse/L funda
              </span>
            )}
          </div>
        </div>
      )}

      {/* Dramatic Chapter / Wave Banner */}
      {hud.bannerTitle && hud.bannerAlpha > 0.01 && (
        <div
          className="pointer-events-none fixed inset-x-0 top-[18%] z-20 flex flex-col items-center px-6 text-center transition-opacity"
          style={{ opacity: hud.bannerAlpha }}
        >
          <div className="h-px w-48 bg-gradient-to-r from-transparent via-[#f0c878]/80 to-transparent" />
          <h2 className="font-display mt-3 text-3xl font-bold tracking-wider text-[#fff5dc] drop-shadow-[0_4px_16px_rgba(0,0,0,0.85)] sm:text-5xl">
            {hud.bannerTitle}
          </h2>
          {hud.bannerSubtitle && (
            <p className="mt-1.5 text-sm font-medium tracking-wide text-[#f2d08f] drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)] sm:text-base">
              {hud.bannerSubtitle}
            </p>
          )}
          <div className="mt-3 h-px w-48 bg-gradient-to-r from-transparent via-[#f0c878]/80 to-transparent" />
        </div>
      )}

      {/* Mobile Ergonomic Virtual Controls */}
      {isCombat && showTouch && !hud.paused && (
        <TouchControls
          engineRef={engineRef}
          slingCharging={hud.slingCharging}
          slingSweetSpot={hud.slingSweetSpot}
          stones={hud.stones}
        />
      )}

      {/* MENU Screen over Live Bethlehem Sunset Canvas */}
      {hud.state === 'MENU' && (
        <div className="fixed inset-0 z-20 flex flex-col items-center justify-center overflow-y-auto bg-gradient-to-b from-[#160f19]/52 via-[#160f19]/28 to-[#160f19]/78 px-6 py-10 text-center">
          <div className="max-w-2xl">
            <p className="text-xs font-medium tracking-[0.22em] text-[#f2cf88] uppercase">
              A Batalha Final Gigante
            </p>
            <h1 className="font-display mt-2.5 text-4xl font-bold tracking-wide text-[#fff7e6] drop-shadow-[0_6px_28px_rgba(0,0,0,0.75)] sm:text-6xl">
              Davi e os Juízes
            </h1>
            <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-[#f0e4cf]/90 drop-shadow sm:text-base">
              Defenda o rebanho nas pastagens de Belém, enfrente os campeões de bronze e derrube o gigante Golias com cinco pedras lisas do ribeiro.
            </p>

            <div className="mt-6 flex flex-col items-center gap-4">
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => startNewGame(menuNoDamage)}
                  className="font-display min-w-[200px] cursor-pointer whitespace-nowrap rounded-md border border-[#ffe09a]/70 bg-gradient-to-b from-[#d99536] to-[#9e5b1a] px-10 py-3.5 text-lg font-bold tracking-wider text-[#fff9eb] shadow-[0_10px_30px_rgba(0,0,0,0.55)] transition-transform duration-150 hover:scale-[1.03] active:scale-[0.98]"
                >
                  {menuNoDamage ? 'Jogar (Sem Dano)' : 'Jogar'}
                </button>
                <PWAInstallButton />
              </div>

              {/* Quick Chapter Select (Clean Typography Links) */}
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs font-medium text-[#f2e2c4]/85 sm:text-sm">
                <button
                  type="button"
                  onClick={() => startChapter('CHEFE_1_LEAO_URSO')}
                  className="cursor-pointer whitespace-nowrap underline-offset-4 transition-colors hover:text-[#ffe092] hover:underline"
                >
                  1. O Leão e o Urso
                </button>
                <span aria-hidden="true" className="text-[#f2e2c4]/40">·</span>
                <button
                  type="button"
                  onClick={() => startChapter('CHEFE_2_JUIZES')}
                  className="cursor-pointer whitespace-nowrap underline-offset-4 transition-colors hover:text-[#ffe092] hover:underline"
                >
                  2. Vale dos Juízes
                </button>
                <span aria-hidden="true" className="text-[#f2e2c4]/40">·</span>
                <button
                  type="button"
                  onClick={() => startChapter('PROLOGO_GOLIAS')}
                  className="cursor-pointer whitespace-nowrap underline-offset-4 transition-colors hover:text-[#ffe092] hover:underline"
                >
                  3. Golias de Gate
                </button>
              </div>

              {/* Saved Progress Summary (localStorage) */}
              {(hud.saveData.defeatedBosses.length > 0 || hud.saveData.bestTimes.FULL_RUN) && (
                <p className="font-mono-num text-[11px] text-[#e8d5b8]/75">
                  Chefes derrotados: {hud.saveData.defeatedBosses.length}/4
                  {hud.saveData.unlockedBlessings.length > 0
                    ? ` · Bênçãos: ${hud.saveData.unlockedBlessings.length}/3`
                    : ''}
                  {hud.saveData.bestTimes.FULL_RUN
                    ? ` · Recorde: ${formatTime(hud.saveData.bestTimes.FULL_RUN)}`
                    : ''}
                </p>
              )}

              {/* UNLOCKED AFTER BEATING ONCE: Boss Rush Livre & Desafio Sem Sofrer Dano */}
              {hud.saveData.gameBeaten && (
                <div className="mt-1 w-full max-w-xl rounded-lg border border-[#e3bf78]/35 bg-[#1b1410]/80 px-4 py-3 backdrop-blur-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                    <span className="inline-flex items-center gap-1.5 font-display text-xs font-bold tracking-wider text-[#f5cf7a] uppercase">
                      <Trophy className="h-3.5 w-3.5" />
                      Boss Rush Livre
                    </span>
                    <button
                      type="button"
                      onClick={() => setMenuNoDamage((v) => !v)}
                      className={`inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        menuNoDamage
                          ? 'border-[#ff9c7a]/80 bg-[#7a241a]/80 text-[#ffe6dc]'
                          : 'border-white/20 bg-white/5 text-[#e8d5b8]/85 hover:bg-white/10'
                      }`}
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Desafio Sem Sofrer Dano: {menuNoDamage ? 'Ativo' : 'Off'}
                    </button>
                  </div>
                  <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {BOSS_RUSH_LIST.map((b) => {
                      const rec = hud.saveData.bestTimes[b.id];
                      const noDmg = hud.saveData.noDamageBest[b.id];
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => startSingleBoss(b.id)}
                          className="cursor-pointer rounded-md border border-[#e3bf78]/30 bg-[#261b14]/85 px-2.5 py-2 text-center transition-colors hover:border-[#ffe082]/75 hover:bg-[#38271c]"
                        >
                          <div className="text-xs font-semibold text-[#fff5dc] whitespace-nowrap">
                            {b.label}
                          </div>
                          <div className="font-mono-num mt-0.5 text-[10px] text-[#e6c98e]/80">
                            {rec ? formatTime(rec) : '—'}
                            {noDmg ? ' ★' : ''}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="fixed inset-x-0 bottom-4 hidden px-4 text-center text-xs text-[#efe3cc]/70 sm:block">
            A/D ou Setas mover · W/Espaço pular · Shift/K esquiva · J cajado · Segurar Mouse ou L funda
          </div>
        </div>
      )}

      {/* PROLOGO_REBANHO Dialogue Box */}
      {hud.state === 'PROLOGO_REBANHO' && hud.dialogue && (
        <div
          className="fixed inset-0 z-20 flex flex-col justify-end bg-gradient-to-t from-[#140e0c]/85 via-transparent to-transparent p-5 sm:p-10"
          onClick={() => engineRef.current?.advanceDialogue()}
        >
          <div
            className="mx-auto w-full max-w-3xl rounded-lg border border-[#e3bf78]/40 bg-[#1a1310]/88 p-5 shadow-2xl backdrop-blur-sm sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4">
              <span className="font-display text-lg font-bold text-[#f2cf88]">
                {hud.dialogue.speaker}
              </span>
              <span className="font-mono-num text-xs text-[#e8d5b8]/65">
                {hud.dialogueIndex + 1} / {hud.dialogueTotal}
              </span>
            </div>

            <p className="mt-2.5 text-sm leading-relaxed text-[#f7f0e4] sm:text-base">
              {hud.dialogue.text}
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
              <span className="text-xs text-[#d9c39e]/85">{hud.dialogue.hint}</span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => engineRef.current?.jumpToChapter('CHEFE_1_LEAO_URSO')}
                  className="cursor-pointer whitespace-nowrap px-3 py-1.5 text-xs font-medium text-[#e8d5b8]/75 transition-colors hover:text-[#fff5dc]"
                >
                  Pular
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.advanceDialogue()}
                  className="cursor-pointer whitespace-nowrap rounded-md border border-[#f2cf88]/60 bg-[#9e5f1e] px-5 py-2 text-xs font-semibold text-[#fff9eb] transition-colors hover:bg-[#b87126]"
                >
                  {hud.dialogueIndex + 1 < hud.dialogueTotal ? 'Avançar' : 'Defender o Rebanho'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PROLOGO_GOLIAS Dialogue & Saul's Armor Choice */}
      {hud.state === 'PROLOGO_GOLIAS' && hud.dialogue && (
        <div
          className="fixed inset-0 z-20 flex flex-col justify-end bg-gradient-to-t from-[#140e0c]/88 via-transparent to-transparent p-5 sm:p-10"
          onClick={() => {
            if (hud.dialogueIndex === 0 || hud.goliathArmorTested) {
              engineRef.current?.advanceDialogue();
            }
          }}
        >
          <div
            className="mx-auto w-full max-w-3xl rounded-lg border border-[#e3bf78]/45 bg-[#1a1310]/90 p-5 shadow-2xl backdrop-blur-sm sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4">
              <span className="font-display text-lg font-bold text-[#f2cf88]">
                {hud.dialogue.speaker}
              </span>
              <span className="font-mono-num text-xs text-[#e8d5b8]/65">
                {hud.dialogueIndex + 1} / {hud.dialogueTotal}
              </span>
            </div>

            <p className="mt-2.5 text-sm leading-relaxed text-[#f7f0e4] sm:text-base">
              {hud.dialogue.text}
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
              <span className="text-xs text-[#d9c39e]/85">{hud.dialogue.hint}</span>
              <div className="flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => engineRef.current?.jumpToChapter('CHEFE_3_GOLIAS')}
                  className="cursor-pointer whitespace-nowrap px-3 py-1.5 text-xs font-medium text-[#e8d5b8]/75 transition-colors hover:text-[#fff5dc]"
                >
                  Pular
                </button>
                {hud.dialogueIndex === 0 && !hud.goliathArmorTested ? (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.advanceDialogue()}
                    className="cursor-pointer whitespace-nowrap rounded-md border border-[#f2cf88]/60 bg-[#9e5f1e] px-5 py-2 text-xs font-semibold text-[#fff9eb] transition-colors hover:bg-[#b87126]"
                  >
                    Avançar
                  </button>
                ) : hud.goliathArmorTested ? (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.refuseSaulArmor()}
                    className="cursor-pointer whitespace-nowrap rounded-md border border-[#f2cf88]/60 bg-[#9e5f1e] px-5 py-2 text-xs font-semibold text-[#fff9eb] transition-colors hover:bg-[#b87126]"
                  >
                    Entrar na Arena
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => engineRef.current?.testSaulArmor()}
                      className="cursor-pointer whitespace-nowrap rounded-md border border-white/25 bg-white/8 px-4 py-2 text-xs font-medium text-[#f5efe6] transition-colors hover:bg-white/15"
                    >
                      Testar Armadura de Saul
                    </button>
                    <button
                      type="button"
                      onClick={() => engineRef.current?.refuseSaulArmor()}
                      className="cursor-pointer whitespace-nowrap rounded-md border border-[#ffe09a]/70 bg-gradient-to-b from-[#d99536] to-[#9e5b1a] px-4 py-2 text-xs font-semibold text-[#fff9eb] transition-colors hover:brightness-110"
                    >
                      Recusar Armadura (Funda e 5 Pedras)
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ACAMPAMENTO E PREPARAÇÃO (RPG Blessing Selection) */}
      {hud.state === 'ACAMPAMENTO' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#140e0b]/78 p-4 backdrop-blur-xs sm:p-8">
          <div className="w-full max-w-4xl">
            <div className="text-center">
              <p className="text-xs font-medium tracking-[0.22em] text-[#f2cf88] uppercase">
                Acampamento e Preparação
              </p>
              <h2 className="font-display mt-2 text-2xl font-bold tracking-wide text-[#fff7e6] sm:text-4xl">
                {hud.campTitle}
              </h2>
              <p className="mx-auto mt-2 max-w-lg text-sm text-[#e8d9c0]/85">
                Escolha uma bênção permanente antes de avançar para a próxima batalha.
              </p>
            </div>

            <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-3">
              {BLESSINGS.map((b) => {
                const ownedCount = hud.blessings.filter((id) => id === b.id).length;
                const Icon =
                  b.id === 'PEDRAS_LISAS'
                    ? CircleDot
                    : b.id === 'AGILIDADE_PASTOR'
                      ? Wind
                      : ShieldCheck;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => engineRef.current?.chooseBlessing(b.id)}
                    className="group flex cursor-pointer flex-col justify-between rounded-lg border border-[#e3bf78]/35 bg-[#1e1612]/92 p-5 text-left shadow-xl transition-all duration-150 hover:-translate-y-0.5 hover:border-[#ffe082]/80 hover:bg-[#281d16]/95 focus-visible:outline-2 focus-visible:outline-[#ffe082]"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <Icon className="h-6 w-6 text-[#f5cf7a] transition-transform duration-150 group-hover:scale-110" />
                        {ownedCount > 0 && (
                          <span className="font-mono-num text-xs text-[#ffe082]">
                            Ativa ×{ownedCount}
                          </span>
                        )}
                      </div>
                      <h3 className="font-display mt-4 text-lg font-bold leading-snug text-[#fff6e3]">
                        {b.title}
                      </h3>
                      <p className="mt-0.5 text-xs font-medium text-[#e6c48a]/85">{b.subtitle}</p>
                      <p className="mt-3 text-xs leading-relaxed text-[#e8dcc8]/85 sm:text-sm">
                        {b.effect}
                      </p>
                    </div>

                    <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-3">
                      <span className="font-mono-num text-[11px] font-medium text-[#f7db92]">
                        {b.statLabel}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* PAUSE Overlay */}
      {hud.paused && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#120d0c]/65 p-6 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-lg border border-[#e3bf78]/40 bg-[#1c1512]/95 p-6 text-center shadow-2xl">
            <h2 className="font-display text-2xl font-bold text-[#fff5dc]">Pausado</h2>
            <div className="mt-6 flex flex-col gap-3">
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="cursor-pointer rounded-md border border-[#f2cf88]/60 bg-[#9e5f1e] px-5 py-2.5 text-sm font-semibold text-[#fff9eb] transition-colors hover:bg-[#b87126]"
              >
                Continuar
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.retryCurrentBoss()}
                className="cursor-pointer rounded-md border border-white/20 bg-white/5 px-5 py-2.5 text-sm font-medium text-[#f5efe6] transition-colors hover:bg-white/10"
              >
                Reiniciar Arena
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToMenu()}
                className="cursor-pointer rounded-md px-5 py-2 text-sm text-[#e8d5b8]/75 transition-colors hover:text-[#fff5dc]"
              >
                Menu Principal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DERROTA Screen */}
      {hud.state === 'DERROTA' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#160a09]/78 p-6 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-lg border border-[#e07a5f]/45 bg-[#1e1210]/95 p-7 text-center shadow-2xl">
            <h2 className="font-display text-3xl font-bold text-[#ffcdc2]">Davi Caiu</h2>
            <p className="mt-2 text-sm text-[#e8d5b8]/80">
              Levante-se, tome suas cinco pedras e observe o brilho antes de cada ataque.
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => engineRef.current?.retryCurrentBoss()}
                className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-[#f2cf88]/60 bg-[#a85f1c] px-6 py-2.5 text-sm font-semibold text-[#fff9eb] transition-colors hover:bg-[#c27124]"
              >
                <RotateCcw className="h-4 w-4" />
                Tentar Novamente
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToMenu()}
                className="cursor-pointer rounded-md border border-white/20 px-5 py-2.5 text-sm font-medium text-[#f5efe6] transition-colors hover:bg-white/10"
              >
                Menu Principal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VITORIA Screen & Credits */}
      {hud.state === 'VITORIA' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center overflow-y-auto bg-[#17120c]/74 p-5 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-lg border border-[#ffe08a]/55 bg-[#1f1811]/95 p-7 text-center shadow-2xl sm:p-8">
            <p className="text-xs font-medium tracking-[0.22em] text-[#f5cf7a] uppercase">
              {hud.bossRushBoss ? 'Vitória no Boss Rush Livre' : 'Vitória no Vale de Elá'}
              {hud.isNewRecord ? ' · Novo Recorde!' : ''}
            </p>
            <h2 className="font-display mt-2 text-3xl font-bold text-[#fff8e6] sm:text-4xl">
              {hud.stats.damageTaken === 0
                ? 'Vitória Perfeita!'
                : hud.bossRushBoss
                  ? `${hud.bossName} Derrotado`
                  : 'O Gigante Tombou'}
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm text-[#ebdcc2]/85">
              {hud.stats.damageTaken === 0
                ? 'Nenhum golpe atingiu Davi durante toda a batalha. Um feito memorável salvo no seu navegador.'
                : hud.bossRushBoss
                  ? 'Seu recorde foi salvo automaticamente. O Boss Rush Livre e o Desafio Sem Dano estão disponíveis no menu.'
                  : 'Os exércitos de Israel erguem suas bandeiras em celebração: com um cajado, uma funda e cinco pedras lisas, a fé venceu a força bruta.'}
            </p>

            <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-4 border-y border-white/12 py-5 text-center sm:grid-cols-5">
              <div>
                <div className="text-[11px] text-[#d9c39e]/70">Precisão</div>
                <div className="font-mono-num mt-0.5 text-lg font-bold text-[#ffe066]">
                  {hud.stats.stonesThrown > 0
                    ? `${Math.round((hud.stats.stonesHit / hud.stats.stonesThrown) * 100)}%`
                    : '—'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#d9c39e]/70">Tempo</div>
                <div className="font-mono-num mt-0.5 text-lg font-bold text-[#fff5dc]">
                  {formatTime(hud.stats.elapsedTime)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#d9c39e]/70">Esquivas Perf.</div>
                <div className="font-mono-num mt-0.5 text-lg font-bold text-[#8ee8ff]">
                  {hud.stats.perfectDodges}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#d9c39e]/70">Críticos</div>
                <div className="font-mono-num mt-0.5 text-lg font-bold text-[#f7c86a]">
                  {hud.stats.criticalHits}
                </div>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <div className="text-[11px] text-[#d9c39e]/70">Dano Sofrido</div>
                <div className="font-mono-num mt-0.5 text-lg font-bold text-[#f5efe6]">
                  {hud.stats.damageTaken}
                </div>
              </div>
            </div>

            {/* Credits Strip */}
            <div className="mt-5 text-[11px] leading-relaxed text-[#d9c39e]/75">
              <p className="font-display text-xs font-semibold tracking-wider text-[#f2cf88]/90 uppercase">
                Créditos
              </p>
              <p className="mt-1">
                História: Davi e os Juízes · Pastagens de Belém, Vale dos Juízes e Vale de Elá
              </p>
              <p className="mt-0.5 text-[#d9c39e]/60">
                Arte procedural 2D, física, câmera dinâmica e trilha sonora sintetizada em tempo real
              </p>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() =>
                  hud.bossRushBoss
                    ? engineRef.current?.startSingleBoss(hud.bossRushBoss, hud.noDamageMode)
                    : startNewGame(hud.noDamageMode)
                }
                className="cursor-pointer whitespace-nowrap rounded-md border border-[#ffe09a]/70 bg-gradient-to-b from-[#d99536] to-[#9e5b1a] px-6 py-2.5 text-sm font-semibold text-[#fff9eb] transition-transform hover:scale-[1.02]"
              >
                {hud.bossRushBoss ? 'Enfrentar Novamente' : 'Jogar Novamente'}
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToMenu()}
                className="cursor-pointer whitespace-nowrap rounded-md border border-white/20 px-5 py-2.5 text-sm font-medium text-[#f5efe6] transition-colors hover:bg-white/10"
              >
                Menu Principal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Portrait Orientation Suggestion Overlay */}
      {isPortraitMobile && !dismissRotate && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#140e0c]/94 p-6 text-center backdrop-blur-sm">
          <RotateCw className="h-12 w-12 text-[#f5cf7a]" />
          <h2 className="font-display mt-4 text-2xl font-bold text-[#fff5dc]">
            Gire o celular
          </h2>
          <p className="mt-2 max-w-xs text-sm leading-relaxed text-[#e8d5b8]/85">
            Para a melhor experiência em combate e mira da funda, jogue com o celular na horizontal (modo paisagem).
          </p>
          <button
            type="button"
            onClick={() => setDismissRotate(true)}
            className="mt-6 cursor-pointer rounded-md border border-white/25 bg-white/8 px-5 py-2 text-xs font-medium text-[#f5efe6] transition-colors hover:bg-white/15"
          >
            Continuar mesmo assim
          </button>
        </div>
      )}

      {/* Non-intrusive Offline Status Badge */}
      <OfflineIndicator />
    </div>
  );
}

export default App;
