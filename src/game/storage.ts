import type { BlessingId, BossId, SaveData } from './types';

const STORAGE_KEY = 'davi_juizes_save_v1';

export function createDefaultSave(): SaveData {
  return {
    gameBeaten: false,
    defeatedBosses: [],
    unlockedBlessings: [],
    bestTimes: {},
    noDamageBest: {},
  };
}

export function loadSaveData(): SaveData {
  if (typeof window === 'undefined') return createDefaultSave();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      gameBeaten: Boolean(parsed.gameBeaten),
      defeatedBosses: Array.isArray(parsed.defeatedBosses) ? parsed.defeatedBosses : [],
      unlockedBlessings: Array.isArray(parsed.unlockedBlessings) ? parsed.unlockedBlessings : [],
      bestTimes: parsed.bestTimes && typeof parsed.bestTimes === 'object' ? parsed.bestTimes : {},
      noDamageBest:
        parsed.noDamageBest && typeof parsed.noDamageBest === 'object' ? parsed.noDamageBest : {},
    };
  } catch {
    return createDefaultSave();
  }
}

export function saveSaveData(data: SaveData): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore quota / restricted storage errors
  }
}

export function markBossDefeated(
  current: SaveData,
  bossId: BossId,
  elapsedSec?: number,
  noDamage?: boolean,
): { data: SaveData; isNewRecord: boolean } {
  let isNewRecord = false;
  const defeatedBosses = current.defeatedBosses.includes(bossId)
    ? current.defeatedBosses
    : [...current.defeatedBosses, bossId];
  const bestTimes = { ...current.bestTimes };
  const noDamageBest = { ...current.noDamageBest };

  if (typeof elapsedSec === 'number' && elapsedSec > 0) {
    const prev = bestTimes[bossId];
    if (prev === undefined || elapsedSec < prev) {
      bestTimes[bossId] = Math.round(elapsedSec * 10) / 10;
      isNewRecord = true;
    }
  }
  if (noDamage) {
    noDamageBest[bossId] = true;
  }

  const next: SaveData = {
    ...current,
    gameBeaten: current.gameBeaten || bossId === 'GOLIAS',
    defeatedBosses,
    bestTimes,
    noDamageBest,
  };
  saveSaveData(next);
  return { data: next, isNewRecord };
}

export function markBlessingUnlocked(current: SaveData, id: BlessingId): SaveData {
  if (current.unlockedBlessings.includes(id)) return current;
  const next: SaveData = {
    ...current,
    unlockedBlessings: [...current.unlockedBlessings, id],
  };
  saveSaveData(next);
  return next;
}

export function markFullRunVictory(
  current: SaveData,
  elapsedSec: number,
  noDamage: boolean,
): { data: SaveData; isNewRecord: boolean } {
  let isNewRecord = false;
  const bestTimes = { ...current.bestTimes };
  const noDamageBest = { ...current.noDamageBest };
  const prev = bestTimes.FULL_RUN;
  if (elapsedSec > 0 && (prev === undefined || elapsedSec < prev)) {
    bestTimes.FULL_RUN = Math.round(elapsedSec * 10) / 10;
    isNewRecord = true;
  }
  if (noDamage) {
    noDamageBest.FULL_RUN = true;
  }
  const next: SaveData = {
    ...current,
    gameBeaten: true,
    bestTimes,
    noDamageBest,
  };
  saveSaveData(next);
  return { data: next, isNewRecord };
}
