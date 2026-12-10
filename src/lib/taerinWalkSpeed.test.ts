import { describe, expect, it } from "vitest";
import {
  BASE_WALK_SPEED,
  DEFAULT_WALK_STEP,
  WALK_SPEED_KEY,
  WALK_SPEED_STEPS,
  legSwingForSpeed,
  nextWalkStep,
  normalizeWalkStep,
  readWalkStep,
  saveWalkStep,
  stepsPerSecond,
  strideForSpeed,
  walkSpeedOf,
  type WalkStorage,
} from "./taerinWalkSpeed";

/** 테스트용 작은 저장소 */
function memoryStorage(seed: Record<string, string> = {}): WalkStorage & { data: Record<string, string> } {
  const data = { ...seed };
  return {
    data,
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

/**
 * 🚶 걷기 속도 1~5단계 — 버튼 한 번에 한 칸, 고른 단계는 기기에 남습니다.
 */
describe("태린이 마을 걷기 속도", () => {
  it("1~5단계의 속도는 1.6 · 2.4 · 3.4 · 4.8 · 6.5 이고 기본은 2단계", () => {
    expect(WALK_SPEED_STEPS.map((option) => option.speed)).toEqual([1.6, 2.4, 3.4, 4.8, 6.5]);
    expect(WALK_SPEED_STEPS[0].speed).toBe(BASE_WALK_SPEED);
    expect(WALK_SPEED_STEPS.map((option) => option.name)).toEqual([
      "느긋",
      "기본",
      "빠름",
      "경보",
      "달리기",
    ]);
    expect(DEFAULT_WALK_STEP).toBe(2);
    expect(walkSpeedOf(1)).toBe(1.6);
    expect(walkSpeedOf(2)).toBe(2.4);
    expect(walkSpeedOf(3)).toBe(3.4);
    expect(walkSpeedOf(4)).toBe(4.8);
    expect(walkSpeedOf(5)).toBe(6.5);
  });

  it("버튼을 누르면 1 → 2 → 3 → 4 → 5 → 1 로 돕니다", () => {
    expect(nextWalkStep(1)).toBe(2);
    expect(nextWalkStep(2)).toBe(3);
    expect(nextWalkStep(3)).toBe(4);
    expect(nextWalkStep(4)).toBe(5);
    expect(nextWalkStep(5)).toBe(1);
  });

  it("이상한 저장값은 기본(2단계)으로 읽습니다", () => {
    expect(normalizeWalkStep("1")).toBe(1);
    expect(normalizeWalkStep(3)).toBe(3);
    expect(normalizeWalkStep("4")).toBe(4);
    expect(normalizeWalkStep(5)).toBe(5);
    expect(normalizeWalkStep("9")).toBe(DEFAULT_WALK_STEP);
    expect(normalizeWalkStep(6)).toBe(DEFAULT_WALK_STEP);
    expect(normalizeWalkStep(null)).toBe(DEFAULT_WALK_STEP);
    expect(normalizeWalkStep("빠름")).toBe(DEFAULT_WALK_STEP);
    expect(readWalkStep(memoryStorage())).toBe(DEFAULT_WALK_STEP);
    expect(readWalkStep(memoryStorage({ [WALK_SPEED_KEY]: "3" }))).toBe(3);
  });

  it("고른 단계는 localStorage 에 남아 다시 와도 그대로입니다", () => {
    const storage = memoryStorage();
    saveWalkStep(3, storage);
    expect(storage.data[WALK_SPEED_KEY]).toBe("3");
    expect(readWalkStep(storage)).toBe(3);
    saveWalkStep(5, storage);
    expect(storage.data[WALK_SPEED_KEY]).toBe("5");
    expect(readWalkStep(storage)).toBe(5);
    saveWalkStep(1, storage);
    expect(readWalkStep(storage)).toBe(1);
  });

  it("저장이 막혀도(시크릿 모드 등) 기본값으로 걸을 수 있습니다", () => {
    const broken: WalkStorage = {
      getItem() {
        throw new Error("blocked");
      },
      setItem() {
        throw new Error("blocked");
      },
    };
    expect(readWalkStep(null)).toBe(DEFAULT_WALK_STEP);
    expect(readWalkStep(broken)).toBe(DEFAULT_WALK_STEP);
    expect(() => saveWalkStep(2, broken)).not.toThrow();
  });

  it("빠를수록 보폭이 조금 길어져 걸음 수가 우스꽝스럽게 잦아지지 않습니다", () => {
    const strides = [1.6, 2.4, 3.4, 4.8, 6.5].map(strideForSpeed);
    expect(strides[0]).toBeCloseTo(0.62, 2);
    for (let index = 1; index < strides.length; index += 1) {
      expect(strides[index]).toBeGreaterThan(strides[index - 1]);
    }
    // 1초에 2.4~7 걸음 사이 — 5단계(달리기)는 발이 잦지만 뛰는 느낌으로 자연스럽습니다.
    for (const step of [1, 2, 3, 4, 5] as const) {
      const cadence = stepsPerSecond(walkSpeedOf(step));
      expect(cadence).toBeGreaterThan(2.2);
      expect(cadence).toBeLessThan(7.2);
    }
    // 팔·다리 흔드는 각도도 조금씩 커집니다(너무 크지는 않게).
    const swings = [1.6, 2.4, 3.4, 4.8, 6.5].map(legSwingForSpeed);
    expect(swings[4]).toBeGreaterThan(swings[0]);
    expect(swings[4]).toBeLessThan(0.6);
  });
});
