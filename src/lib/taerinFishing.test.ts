import { describe, expect, it } from "vitest";
import type { FishingState } from "./taerinFishing";
import {
  BITE_WINDOW_MS,
  CAST_MS,
  FISH,
  FISH_BY_ID,
  catchReward,
  cast,
  fishSize,
  newFishing,
  rollFish,
  strike,
  tick,
} from "./taerinFishing";

/** 항상 같은 값을 돌려주는 가짜 난수 */
function fixed(...values: number[]): () => number {
  let index = 0;
  return () => values[Math.min(index++, values.length - 1)] ?? 0.5;
}

describe("🎣 찌 던지기 · 입질 · 릴", () => {
  it("던지면 0.7초 뒤 찌가 물에 앉고 입질을 기다린다", () => {
    const start = cast(newFishing(), 1000, fixed(0.1, 0.5, 0.5));
    expect(start.phase).toBe("casting");
    const still = tick(start, 1200, 0.016, false, fixed(0.1, 0.5, 0.5));
    expect(still.phase).toBe("casting");
    const waiting = tick(still, 1000 + CAST_MS + 1, 0.016, false, fixed(0.1, 0.5, 0.5));
    expect(waiting.phase).toBe("waiting");
    expect(waiting.fish).not.toBeNull();
    expect(waiting.until).toBeGreaterThan(1000 + CAST_MS);
  });

  it("입질이 오면 1.15초 안에 낚아채야 한다 — 늦으면 놓친다", () => {
    let state = cast(newFishing(), 0, fixed(0.1, 0.2, 0.5));
    state = tick(state, CAST_MS + 1, 0.016, false, fixed(0.1, 0.2, 0.5));
    const biteAt = state.until;
    state = tick(state, biteAt + 1, 0.016, false, fixed(0.1, 0.2, 0.5));
    expect(state.phase).toBe("bite");
    const late = tick(state, biteAt + BITE_WINDOW_MS + 2, 0.016, false);
    expect(late.phase).toBe("missed");
  });

  it("입질 순간 낚아채면 릴 감기로 넘어간다", () => {
    let state = cast(newFishing(), 0, fixed(0.1, 0.2, 0.5));
    state = tick(state, CAST_MS + 1, 0.016, false, fixed(0.1, 0.2, 0.5));
    state = tick(state, state.until + 1, 0.016, false);
    const reel = strike(state, 999, fixed(0.5));
    expect(reel.phase).toBe("reeling");
    expect(reel.fish).not.toBeNull();
    expect(reel.message).toContain("릴");
  });

  it("계속 당기면 줄이 팽팽해져 끊어진다", () => {
    let state: FishingState = { ...newFishing(), phase: "reeling" as const, fish: FISH[0], tension: 0.5, progress: 0.3 };
    for (let i = 0; i < 200 && state.phase === "reeling"; i += 1) {
      state = tick(state, i * 16, 0.016, true, fixed(0.9));
    }
    expect(state.phase).toBe("missed");
    expect(state.message).toContain("끊");
  });

  it("놓았다 당기기를 반복하면 낚아 올린다", () => {
    let state: FishingState = { ...newFishing(), phase: "reeling" as const, fish: FISH[0], tension: 0.4, progress: 0.05 };
    for (let i = 0; i < 1200 && state.phase === "reeling"; i += 1) {
      const pulling = state.tension < 0.72;
      state = tick(state, i * 16, 0.016, pulling, fixed(0.5));
    }
    expect(state.phase).toBe("landed");
    expect(state.caught?.id).toBe("crucian");
    expect(state.sizeKg).toBeGreaterThan(0);
    expect(state.progress).toBe(1);
  });

  it("낚은 물고기 보상은 희귀도에 따라 1~3별", () => {
    expect(catchReward(FISH_BY_ID.crucian).stars).toBe(1);
    expect(catchReward(FISH_BY_ID.trout).stars).toBe(2);
    expect(catchReward(FISH_BY_ID.golden).stars).toBe(3);
    expect(catchReward(FISH_BY_ID.golden).label).toContain("전설");
  });

  it("희귀도 확률 — 흔함/희귀/전설 풀이 다르다", () => {
    expect(rollFish(fixed(0.1, 0.5)).rarity).toBe("common");
    expect(rollFish(fixed(0.75, 0.5)).rarity).toBe("rare");
    expect(rollFish(fixed(0.95, 0.5)).rarity).toBe("legend");
  });

  it("물고기 크기는 정해진 범위 안", () => {
    const size = fishSize(FISH[0], fixed(0.5));
    expect(size).toBeGreaterThanOrEqual(FISH[0].minKg);
    expect(size).toBeLessThanOrEqual(FISH[0].maxKg);
  });

  it("던지기는 준비·성공·실패 상태에서만 된다", () => {
    const waiting = { ...newFishing(), phase: "waiting" as const };
    expect(cast(waiting, 0).phase).toBe("waiting");
  });
});
