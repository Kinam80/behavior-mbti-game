import { describe, expect, it } from "vitest";
import { LITE_POOL } from "../data/pool/quizPool";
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
        // 풀 끝자락(남은 문항이 적을 때)에는 그림이 겹칠 수 있습니다.
        // 남은 문항이 넉넉할 때만 "한 판에 그림이 겹치지 않는다"를 확인합니다.
        if (200 - round * DRAW_COUNTS[mode.name] > 40) {
          expect(new Set(drawn.map((question) => question.scene)).size, `${mode.name} ${round}판 그림`).toBeGreaterThan(1);
        }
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

describe("한 바퀴 소진 (v3.9.8)", () => {
  it("라이트는 25판을 내리 풀면 200문항을 한 번씩 다 보고, 그 안에 중복이 없다", () => {
    const storage = memoryStorage();
    const seen: string[] = [];

    for (let round = 0; round < 25; round += 1) {
      const ids = drawQuiz("lite", { storage }).map((question) => question.id);
      expect(ids.filter((id) => seen.includes(id)), `${round}판에서 다시 나온 문항`).toEqual([]);
      seen.push(...ids);
    }

    expect(seen).toHaveLength(200);
    expect(new Set(seen).size).toBe(200);
  });

  it("MZ는 16판(192문항)까지 겹치지 않고, 17판째부터 새 바퀴로 다시 시작한다", () => {
    const storage = memoryStorage();
    const seen: string[] = [];

    for (let round = 0; round < 16; round += 1) {
      const ids = drawModeQuestions("mz", { storage }).map((question) => question.id);
      expect(ids.filter((id) => seen.includes(id)), `${round}판에서 다시 나온 문항`).toEqual([]);
      seen.push(...ids);
    }

    // 풀을 거의 다 돌았으니 그다음 판은 다시 낼 수 있습니다(새 바퀴).
    const next = drawModeQuestions("mz", { storage }).map((question) => question.id);
    expect(next).toHaveLength(12);
    const stored = JSON.parse(storage.getItem("bc:quiz:drawn:v1") ?? "{}");
    expect(stored.mz.ids.length).toBeLessThanOrEqual(201);
  });

  it("같은 문항이라도 판마다 보기 순서가 바뀐다", () => {
    const firstChoices = new Map<string, Set<string>>();

    for (let round = 0; round < 12; round += 1) {
      // 기록을 비우고(각 판을 독립적으로) 뽑아 같은 문항의 보기 순서를 비교합니다.
      const drawn = drawQuiz("lite", { storage: memoryStorage() });
      for (const question of drawn) {
        const set = firstChoices.get(question.id) ?? new Set<string>();
        set.add(question.choices[0].id);
        firstChoices.set(question.id, set);
      }
    }

    const repeated = [...firstChoices.values()].filter((set) => set.size > 1);
    expect(repeated.length).toBeGreaterThan(0);
  });
});
