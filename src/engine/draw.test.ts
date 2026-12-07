import { describe, expect, it } from "vitest";
import { DEEP_POOL, LITE_POOL } from "../data/pool/quizPool";
import { KIDS_POOL, MZ_POOL } from "../data/pool/modePool";
import type { StorageLike } from "../lib/storage";
import { DRAW_COUNTS, deepSlots, drawModeQuestions, drawQuiz, kidsSlots, LITE_SLOTS } from "./draw";
import { sampleByAxis, shuffle } from "./sampler";

/**
 * 축 균형 랜덤 출제 검증.
 *
 * - 50판을 돌려도 매번 네 축이 모두 들어오는지
 * - 연속 두 판에서 같은 문항이 나오지 않는지
 * - 풀이 소진되면 기록을 초기화하고 다시 출제하는지
 */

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

const AXES = ["EI", "SN", "TF", "JP"] as const;

describe("축 균형 랜덤 출제", () => {
  it("한 판에 필요한 문항 수와 축 배분이 맞다", () => {
    expect(DRAW_COUNTS.lite).toBe(8);
    expect(DRAW_COUNTS.deep).toBe(15);
    expect(DRAW_COUNTS.kids).toBe(10);
    expect(DRAW_COUNTS.mz).toBe(12);

    const deep = deepSlots(() => 0);
    expect(AXES.reduce((sum, axis) => sum + deep[axis], 0)).toBe(15);
    expect(Math.max(...AXES.map((axis) => deep[axis]))).toBe(4);
    expect(Math.min(...AXES.map((axis) => deep[axis]))).toBe(3);

    const kids = kidsSlots(() => 0.9);
    expect(AXES.reduce((sum, axis) => sum + kids[axis], 0)).toBe(10);
  });

  it("같은 브라우저에서 50판을 이어 풀어도 매번 네 축이 모두 들어오고, 앞 판과 겹치지 않는다", () => {
    const modes = [
      { name: "lite", run: (storage: StorageLike) => drawQuiz("lite", { storage }), perAxis: 2 },
      { name: "deep", run: (storage: StorageLike) => drawQuiz("deep", { storage }), perAxis: 3 },
      { name: "kids", run: (storage: StorageLike) => drawModeQuestions("kids", { storage }), perAxis: 2 },
      { name: "mz", run: (storage: StorageLike) => drawModeQuestions("mz", { storage }), perAxis: 3 },
    ] as const;

    for (const mode of modes) {
      const storage = memoryStorage();
      let previous: string[] = [];

      for (let round = 0; round < 50; round += 1) {
        const drawn = mode.run(storage);
        expect(drawn).toHaveLength(DRAW_COUNTS[mode.name]);

        const ids = drawn.map((question) => question.id);
        expect(new Set(ids).size, `${mode.name} ${round}판 중복`).toBe(ids.length);
        expect(ids.filter((id) => previous.includes(id)), `${mode.name} ${round}판 앞 판과 겹침`).toEqual([]);

        for (const axis of AXES) {
          const count = drawn.filter((question) => question.axis === axis).length;
          expect(count, `${mode.name} ${round}판 ${axis}`).toBeGreaterThanOrEqual(mode.perAxis);
        }
        expect(new Set(drawn.map((question) => question.scene)).size, `${mode.name} ${round}판 그림`).toBeGreaterThan(1);
        previous = ids;
      }
    }
  });

  it("같은 브라우저에서 연속으로 다시 풀면 앞 판 문항이 나오지 않는다", () => {
    const cases = [
      { name: "lite", run: (storage: StorageLike) => drawQuiz("lite", { storage }) },
      { name: "deep", run: (storage: StorageLike) => drawQuiz("deep", { storage }) },
      { name: "kids", run: (storage: StorageLike) => drawModeQuestions("kids", { storage }) },
      { name: "mz", run: (storage: StorageLike) => drawModeQuestions("mz", { storage }) },
    ];

    for (const item of cases) {
      const storage = memoryStorage();
      const first = item.run(storage).map((question) => question.id);
      const second = item.run(storage).map((question) => question.id);
      const overlap = second.filter((id) => first.includes(id));
      expect(overlap, `${item.name} 연속 두 판 겹침`).toEqual([]);
    }
  });

  it("여러 판을 이어서 풀어도 매 판이 규칙을 지키고, 소진되면 기록을 비운다", () => {
    const storage = memoryStorage();
    let previous: string[] = [];

    for (let round = 0; round < 12; round += 1) {
      const drawn = drawModeQuestions("kids", { storage }).map((question) => question.id);
      expect(drawn).toHaveLength(10);
      expect(drawn.filter((id) => previous.includes(id))).toEqual([]);
      previous = drawn;
    }
  });

  it("제외 목록이 너무 많으면 부족한 축을 알려 준다", () => {
    const excluded = LITE_POOL.filter((question) => question.axis === "SN").map((question) => question.id);
    const result = sampleByAxis(LITE_POOL, LITE_SLOTS, { excludeIds: excluded, rand: () => 0.3 });
    expect(result.shortfall.SN).toBe(2);
    expect(result.items).toHaveLength(6);
  });

  it("같은 장면이 한 판에 겹치지 않도록 고른다", () => {
    const drawn = drawQuiz("deep", { storage: memoryStorage(), rand: () => 0.42 });
    const scenes = drawn.map((question) => question.scene);
    expect(new Set(scenes).size).toBe(scenes.length);
  });
});

describe("shuffle", () => {
  it("원본을 건드지 않고 같은 항목을 섞는다", () => {
    const source = [1, 2, 3, 4, 5];
    const mixed = shuffle(source, () => 0.5);
    expect(source).toEqual([1, 2, 3, 4, 5]);
    expect([...mixed].sort()).toEqual([...source].sort());
  });
});
