import { describe, expect, it } from "vitest";
import {
  MINI_GAME_ATTEMPTS_CAP,
  MINI_GAME_ATTEMPTS_PER_DAY,
  MINI_GAME_COOLDOWN_MS,
} from "../engine/minigame";
import type { MiniGameSummary } from "../types/minigame";
import {
  PROGRESS_STORAGE_KEY,
  consumeAttempt,
  defaultProgress,
  grantAttempts,
  loadProgress,
  normalizeProgress,
  parseProgress,
  recordRun,
  resetProgress,
  saveProgress,
  todayKey,
  unlockDeepInsight,
  type StorageLike,
} from "./storage";

const NOW = new Date(2026, 11, 3, 10, 30, 0).getTime();

function memoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

const SUMMARY: MiniGameSummary = {
  score: 760,
  bestCombo: 4,
  syncRate: 67,
  rank: { grade: "A", label: "판이 읽히는 사람", blurb: "" },
  correctCount: 4,
  totalRounds: 5,
  shieldUsed: false,
};

describe("진행 상태 저장", () => {
  it("처음에는 하루 3회 도전과 빈 기록으로 시작한다", () => {
    const progress = loadProgress(NOW, memoryStorage());
    expect(progress).toEqual({
      playCount: 0,
      bestScore: 0,
      bestCombo: 0,
      bestSyncRate: 0,
      remainingAttempts: MINI_GAME_ATTEMPTS_PER_DAY,
      cooldownUntil: null,
      unlockedDeepInsight: false,
      lastUpdatedDate: todayKey(NOW),
    });
  });

  it("storage가 없어도(SSR·테스트) 기본값으로 동작한다", () => {
    const progress = loadProgress(NOW, null);
    expect(progress.remainingAttempts).toBe(MINI_GAME_ATTEMPTS_PER_DAY);
    expect(consumeAttempt(NOW, null).allowed).toBe(true);
    // 저장은 못 하지만 계산 결과는 그대로 돌려줍니다.
    expect(recordRun(SUMMARY, NOW, null).bestScore).toBe(760);
  });

  it("깨진 JSON은 기본값으로 되돌린다", () => {
    const storage = memoryStorage();
    storage.setItem(PROGRESS_STORAGE_KEY, "{not-json");
    expect(loadProgress(NOW, storage).remainingAttempts).toBe(MINI_GAME_ATTEMPTS_PER_DAY);
  });

  it("저장된 값의 범위를 보정한다", () => {
    const parsed = parseProgress(
      {
        playCount: -3,
        bestScore: Number.NaN,
        bestCombo: 2.7,
        bestSyncRate: 250,
        remainingAttempts: 99,
        cooldownUntil: "soon",
        unlockedDeepInsight: "yes",
        lastUpdatedDate: 42,
      },
      NOW,
    );
    expect(parsed.playCount).toBe(0);
    expect(parsed.bestScore).toBe(0);
    expect(parsed.bestCombo).toBe(2);
    expect(parsed.bestSyncRate).toBe(100);
    expect(parsed.remainingAttempts).toBe(MINI_GAME_ATTEMPTS_CAP);
    expect(parsed.cooldownUntil).toBeNull();
    expect(parsed.unlockedDeepInsight).toBe(false);
    expect(parsed.lastUpdatedDate).toBe(todayKey(NOW));
  });
});

describe("도전 횟수 소모 · 충전", () => {
  it("3회를 쓰면 쿨다운이 걸리고 그 뒤에는 막힌다", () => {
    const storage = memoryStorage();

    const first = consumeAttempt(NOW, storage);
    const second = consumeAttempt(NOW, storage);
    const third = consumeAttempt(NOW, storage);
    expect([first.allowed, second.allowed, third.allowed]).toEqual([true, true, true]);
    expect(third.progress.remainingAttempts).toBe(0);
    expect(third.progress.cooldownUntil).toBe(NOW + MINI_GAME_COOLDOWN_MS);

    const blocked = consumeAttempt(NOW + 1000, storage);
    expect(blocked.allowed).toBe(false);
    expect(blocked.progress.remainingAttempts).toBe(0);
  });

  it("쿨다운이 끝나면 무료 1회가 충전된다", () => {
    const storage = memoryStorage();
    consumeAttempt(NOW, storage);
    consumeAttempt(NOW, storage);
    consumeAttempt(NOW, storage);

    const before = loadProgress(NOW + MINI_GAME_COOLDOWN_MS - 1000, storage);
    expect(before.remainingAttempts).toBe(0);

    const after = loadProgress(NOW + MINI_GAME_COOLDOWN_MS, storage);
    expect(after.remainingAttempts).toBe(1);
    expect(after.cooldownUntil).toBeNull();

    expect(consumeAttempt(NOW + MINI_GAME_COOLDOWN_MS + 1, storage).allowed).toBe(true);
  });

  it("날짜가 바뀌면 3회로 다시 채워지고 최고 기록은 남는다", () => {
    const storage = memoryStorage();
    consumeAttempt(NOW, storage);
    recordRun(SUMMARY, NOW, storage);
    const nextDay = loadProgress(NOW + 24 * 60 * 60 * 1000, storage);

    expect(nextDay.remainingAttempts).toBe(MINI_GAME_ATTEMPTS_PER_DAY);
    expect(nextDay.cooldownUntil).toBeNull();
    expect(nextDay.bestScore).toBe(760);
    expect(nextDay.playCount).toBe(1);
  });

  it("리워드로 더한 횟수는 상한을 넘지 않고 쿨다운을 푼다", () => {
    const storage = memoryStorage();
    consumeAttempt(NOW, storage);
    consumeAttempt(NOW, storage);
    consumeAttempt(NOW, storage);

    const granted = grantAttempts(2, NOW, storage);
    expect(granted.remainingAttempts).toBe(2);
    expect(granted.cooldownUntil).toBeNull();

    const capped = grantAttempts(50, NOW, storage);
    expect(capped.remainingAttempts).toBe(MINI_GAME_ATTEMPTS_CAP);
  });

  it("normalizeProgress는 쿨다운 전에는 횟수를 주지 않는다", () => {
    const progress = {
      ...defaultProgress(NOW),
      remainingAttempts: 0,
      cooldownUntil: NOW + 60_000,
    };
    expect(normalizeProgress(progress, NOW + 30_000).remainingAttempts).toBe(0);
    expect(normalizeProgress(progress, NOW + 60_001).remainingAttempts).toBe(1);
  });
});

describe("기록 · 잠금 해제", () => {
  it("한 판을 마치면 최고 기록만 갱신한다", () => {
    const storage = memoryStorage();
    recordRun({ ...SUMMARY, score: 700, bestCombo: 3, syncRate: 60 }, NOW, storage);
    const next = recordRun(SUMMARY, NOW, storage);

    expect(next.playCount).toBe(2);
    expect(next.bestScore).toBe(760);
    expect(next.bestCombo).toBe(4);
    expect(next.bestSyncRate).toBe(67);

    const lower = recordRun({ ...SUMMARY, score: 100, bestCombo: 1, syncRate: 10 }, NOW, storage);
    expect(lower.bestScore).toBe(760);
    expect(lower.playCount).toBe(3);
  });

  it("딥 인사이트 잠금 해제는 유지된다", () => {
    const storage = memoryStorage();
    expect(loadProgress(NOW, storage).unlockedDeepInsight).toBe(false);
    expect(unlockDeepInsight(NOW, storage).unlockedDeepInsight).toBe(true);
    expect(loadProgress(NOW, storage).unlockedDeepInsight).toBe(true);

    // 날짜가 바뀌어도 잠금 해제와 기록은 유지된다
    expect(loadProgress(NOW + 24 * 60 * 60 * 1000, storage).unlockedDeepInsight).toBe(true);
  });

  it("초기화하면 기본값으로 돌아간다", () => {
    const storage = memoryStorage();
    consumeAttempt(NOW, storage);
    recordRun(SUMMARY, NOW, storage);
    const reset = resetProgress(NOW, storage);

    expect(reset).toEqual(defaultProgress(NOW));
    expect(loadProgress(NOW, storage)).toEqual(defaultProgress(NOW));
  });

  it("저장 실패(용량 초과 등)에도 앱이 죽지 않는다", () => {
    const broken: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new Error("quota");
      },
      removeItem: () => {},
    };
    const progress = defaultProgress(NOW);
    expect(() => saveProgress(progress, broken)).not.toThrow();
    expect(() => consumeAttempt(NOW, broken)).not.toThrow();
  });
});
