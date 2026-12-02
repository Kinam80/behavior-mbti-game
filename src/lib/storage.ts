import {
  MINI_GAME_ATTEMPTS_CAP,
  MINI_GAME_ATTEMPTS_PER_DAY,
  MINI_GAME_COOLDOWN_MS,
} from "../engine/minigame";
import type { MiniGameProgress, MiniGameSummary } from "../types/minigame";

/**
 * localStorage 안전 래퍼 + 챌린지 진행 상태 저장.
 *
 * - window / localStorage 가 없는 환경(SSR, 테스트 node)에서는 저장을 건너뛰고
 *   기본값으로 동작합니다.
 * - 저장된 JSON이 깨져 있어도 앱이 죽지 않도록 항상 검증 후 기본값으로 되돌립니다.
 */

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const PROGRESS_STORAGE_KEY = "bc:minigame:progress:v1";
export const AD_STORAGE_KEY = "bc:ads:state:v1";

export function getStorage(): StorageLike | null {
  try {
    if (typeof window === "undefined") return null;
    const storage = window.localStorage;
    if (!storage) return null;
    return storage;
  } catch {
    // 사생활 보호 모드 등에서 접근이 막힌 경우
    return null;
  }
}

export function readJSON<T>(key: string, fallback: T, storage: StorageLike | null = getStorage()): T {
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeJSON(
  key: string,
  value: unknown,
  storage: StorageLike | null = getStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** 로컬 시간대 기준 YYYY-MM-DD */
export function todayKey(now: number = Date.now()): string {
  const date = new Date(now);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/* ------------------------------------------------------------------ *
 * 진행 상태
 * ------------------------------------------------------------------ */

export function defaultProgress(now: number = Date.now()): MiniGameProgress {
  return {
    playCount: 0,
    bestScore: 0,
    bestCombo: 0,
    bestSyncRate: 0,
    remainingAttempts: MINI_GAME_ATTEMPTS_PER_DAY,
    cooldownUntil: null,
    unlockedDeepInsight: false,
    lastUpdatedDate: todayKey(now),
  };
}

function toNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** 저장된 값이 손상됐거나 오래된 형태여도 안전한 객체로 바꿉니다. */
export function parseProgress(raw: unknown, now: number = Date.now()): MiniGameProgress {
  const base = defaultProgress(now);
  if (!raw || typeof raw !== "object") return base;
  const value = raw as Record<string, unknown>;

  return {
    playCount: Math.max(0, Math.floor(toNumber(value.playCount, base.playCount))),
    bestScore: Math.max(0, Math.floor(toNumber(value.bestScore, base.bestScore))),
    bestCombo: Math.max(0, Math.floor(toNumber(value.bestCombo, base.bestCombo))),
    bestSyncRate: clamp(Math.floor(toNumber(value.bestSyncRate, base.bestSyncRate)), 0, 100),
    remainingAttempts: clamp(
      Math.floor(toNumber(value.remainingAttempts, base.remainingAttempts)),
      0,
      MINI_GAME_ATTEMPTS_CAP,
    ),
    cooldownUntil:
      typeof value.cooldownUntil === "number" && Number.isFinite(value.cooldownUntil)
        ? value.cooldownUntil
        : null,
    unlockedDeepInsight: value.unlockedDeepInsight === true,
    lastUpdatedDate:
      typeof value.lastUpdatedDate === "string" && value.lastUpdatedDate.length > 0
        ? value.lastUpdatedDate
        : base.lastUpdatedDate,
  };
}

/**
 * 날짜가 바뀌면 도전 횟수를 충전하고,
 * 쿨다운이 끝났는데 횟수가 0이면 무료 1회를 돌려줍니다.
 */
export function normalizeProgress(progress: MiniGameProgress, now: number = Date.now()): MiniGameProgress {
  const today = todayKey(now);
  let next = progress;

  if (next.lastUpdatedDate !== today) {
    next = {
      ...next,
      remainingAttempts: MINI_GAME_ATTEMPTS_PER_DAY,
      cooldownUntil: null,
      lastUpdatedDate: today,
    };
  }

  if (next.remainingAttempts <= 0 && next.cooldownUntil !== null && now >= next.cooldownUntil) {
    next = { ...next, remainingAttempts: 1, cooldownUntil: null };
  }

  return next;
}

export function saveProgress(
  progress: MiniGameProgress,
  storage: StorageLike | null = getStorage(),
): void {
  writeJSON(PROGRESS_STORAGE_KEY, progress, storage);
}

export function loadProgress(
  now: number = Date.now(),
  storage: StorageLike | null = getStorage(),
): MiniGameProgress {
  const raw = readJSON<unknown>(PROGRESS_STORAGE_KEY, null, storage);
  const normalized = normalizeProgress(parseProgress(raw, now), now);
  if (raw !== null) saveProgress(normalized, storage);
  return normalized;
}

/** 도전 1회를 소모합니다. 횟수가 없으면 아무것도 바꾸지 않습니다. */
export function consumeAttempt(
  now: number = Date.now(),
  storage: StorageLike | null = getStorage(),
): { progress: MiniGameProgress; allowed: boolean } {
  const current = loadProgress(now, storage);
  if (current.remainingAttempts <= 0) {
    return { progress: current, allowed: false };
  }

  const remainingAttempts = current.remainingAttempts - 1;
  const next: MiniGameProgress = {
    ...current,
    remainingAttempts,
    cooldownUntil: remainingAttempts === 0 ? now + MINI_GAME_COOLDOWN_MS : null,
    lastUpdatedDate: todayKey(now),
  };
  saveProgress(next, storage);
  return { progress: next, allowed: true };
}

/** 리워드 광고 등으로 도전 횟수를 더합니다. */
export function grantAttempts(
  count: number,
  now: number = Date.now(),
  storage: StorageLike | null = getStorage(),
): MiniGameProgress {
  const current = loadProgress(now, storage);
  const next: MiniGameProgress = {
    ...current,
    remainingAttempts: clamp(current.remainingAttempts + Math.max(0, count), 0, MINI_GAME_ATTEMPTS_CAP),
    cooldownUntil: null,
    lastUpdatedDate: todayKey(now),
  };
  saveProgress(next, storage);
  return next;
}

/** 한 판이 끝났을 때 최고 기록을 갱신합니다. */
export function recordRun(
  summary: MiniGameSummary,
  now: number = Date.now(),
  storage: StorageLike | null = getStorage(),
): MiniGameProgress {
  const current = loadProgress(now, storage);
  const next: MiniGameProgress = {
    ...current,
    playCount: current.playCount + 1,
    bestScore: Math.max(current.bestScore, summary.score),
    bestCombo: Math.max(current.bestCombo, summary.bestCombo),
    bestSyncRate: Math.max(current.bestSyncRate, summary.syncRate),
    lastUpdatedDate: todayKey(now),
  };
  saveProgress(next, storage);
  return next;
}

/** 딥 인사이트(성향 심층 카드) 잠금 해제를 저장합니다. */
export function unlockDeepInsight(
  now: number = Date.now(),
  storage: StorageLike | null = getStorage(),
): MiniGameProgress {
  const current = loadProgress(now, storage);
  const next: MiniGameProgress = { ...current, unlockedDeepInsight: true };
  saveProgress(next, storage);
  return next;
}

export function resetProgress(
  now: number = Date.now(),
  storage: StorageLike | null = getStorage(),
): MiniGameProgress {
  const next = defaultProgress(now);
  saveProgress(next, storage);
  return next;
}
