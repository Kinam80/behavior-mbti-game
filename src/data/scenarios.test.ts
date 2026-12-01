import { describe, expect, it } from "vitest";
import { DEEP_CODE_INFO, DEEP_CODES, STAGE_DESCRIPTION, STAGE_LABEL } from "../data/deepCodes";
import { LITE_SCENARIOS, DEEP_SCENARIOS, ALL_SCENARIOS } from "../data/scenarios";
import { MBTI_PAIRS } from "../engine/scoring";
import type { MbtiAxis } from "../types/game";

const LETTERS: MbtiAxis[] = ["E", "I", "S", "N", "T", "F", "J", "P"];

describe("시나리오 데이터", () => {
  it("라이트 8개 + 심층 7개 = 15상황", () => {
    expect(LITE_SCENARIOS).toHaveLength(8);
    expect(DEEP_SCENARIOS).toHaveLength(7);
    expect(ALL_SCENARIOS).toHaveLength(15);
    expect(ALL_SCENARIOS.every((scenario) => scenario.mode === "lite" || scenario.mode === "deep")).toBe(
      true,
    );
  });

  it("id가 중복되지 않고 선택지도 3~4개다", () => {
    const ids = ALL_SCENARIOS.map((scenario) => scenario.id);
    expect(new Set(ids).size).toBe(ids.length);

    const choiceIds = ALL_SCENARIOS.flatMap((scenario) => scenario.choices.map((choice) => choice.id));
    expect(new Set(choiceIds).size).toBe(choiceIds.length);

    for (const scenario of ALL_SCENARIOS) {
      expect(scenario.choices.length).toBeGreaterThanOrEqual(3);
      expect(scenario.choices.length).toBeLessThanOrEqual(4);
    }
  });

  it("모든 카테고리가 등장하고 5종을 모두 쓴다", () => {
    const categories = new Set(ALL_SCENARIOS.map((scenario) => scenario.category));
    expect([...categories].sort()).toEqual(["crisis", "resource", "rule", "social", "uncertainty"]);
    const liteCategories = new Set(LITE_SCENARIOS.map((scenario) => scenario.category));
    expect(liteCategories.size).toBe(5);
  });

  it("상황 문장은 2~3문장, 단서는 한 줄이다", () => {
    for (const scenario of ALL_SCENARIOS) {
      const sentences = scenario.prompt.split(/[.\n]/).filter((part) => part.trim().length > 0);
      expect(sentences.length).toBeGreaterThanOrEqual(2);
      expect(sentences.length).toBeLessThanOrEqual(3);
      expect(scenario.prompt.length).toBeGreaterThan(30);
      expect(scenario.clue).toBeTruthy();
      expect(scenario.clue!.length).toBeLessThan(60);
    }
  });

  it("선택지마다 피드백·근거·가중치가 채워져 있다", () => {
    for (const scenario of ALL_SCENARIOS) {
      for (const choice of scenario.choices) {
        expect(choice.label.length).toBeGreaterThan(8);
        expect(choice.microFeedback.length).toBeGreaterThan(4);
        expect(choice.evidenceTag.length).toBeGreaterThan(10);
        expect(Object.keys(choice.deepDelta).length).toBeGreaterThan(0);
        expect(Object.keys(choice.mbtiDelta).length).toBeGreaterThan(0);

        const deepValues = Object.values(choice.deepDelta);
        expect(Math.max(...deepValues)).toBeGreaterThanOrEqual(1);
        expect(Math.min(...deepValues)).toBeGreaterThanOrEqual(1);

        const mbtiValues = Object.values(choice.mbtiDelta);
        expect(Math.min(...mbtiValues)).toBeGreaterThanOrEqual(1);

        for (const code of Object.keys(choice.deepDelta)) {
          expect(DEEP_CODES).toContain(code);
        }
        for (const letter of Object.keys(choice.mbtiDelta)) {
          expect(LETTERS).toContain(letter);
        }
        expect(choice.resourceDelta?.energy ?? 0).not.toBe(0);
      }
    }
  });

  it("상황마다 4개 심층 코드가 모두 선택지로 나온다", () => {
    for (const scenario of ALL_SCENARIOS) {
      for (const code of DEEP_CODES) {
        const best = Math.max(...scenario.choices.map((choice) => choice.deepDelta[code] ?? 0));
        expect(best).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it("MBTI 8글자가 고르게 배치된다 (선택지당 2개, 총 15회씩)", () => {
    const counts: Record<string, number> = Object.fromEntries(LETTERS.map((letter) => [letter, 0]));
    const sums: Record<string, number> = Object.fromEntries(LETTERS.map((letter) => [letter, 0]));

    for (const scenario of ALL_SCENARIOS) {
      const perScenario = new Set<string>();
      for (const choice of scenario.choices) {
        for (const [letter, value] of Object.entries(choice.mbtiDelta)) {
          counts[letter] += 1;
          sums[letter] += value ?? 0;
          perScenario.add(letter);
        }
      }
      expect(perScenario.size).toBe(8);
    }

    for (const letter of LETTERS) {
      expect(counts[letter]).toBe(15);
    }

    for (const pair of MBTI_PAIRS) {
      const left = sums[pair.left];
      const right = sums[pair.right];
      expect(Math.abs(left - right)).toBeLessThanOrEqual(Math.max(left, right) * 0.25);
    }
  });

  it("심층 코드별 최대 획득 가능량이 균형을 이룬다", () => {
    const maxPotential = Object.fromEntries(
      DEEP_CODES.map((code) => [
        code,
        ALL_SCENARIOS.reduce(
          (sum, scenario) => sum + Math.max(...scenario.choices.map((choice) => choice.deepDelta[code] ?? 0)),
          0,
        ),
      ]),
    );
    const values = Object.values(maxPotential);
    expect(Math.max(...values) - Math.min(...values)).toBeLessThanOrEqual(2);
  });

  it("코드 정보와 단계 라벨이 모두 정의되어 있다", () => {
    for (const code of DEEP_CODES) {
      const info = DEEP_CODE_INFO[code];
      expect(info.nameKo.length).toBeGreaterThan(2);
      expect(info.description.length).toBeGreaterThan(10);
      for (const stage of [1, 2, 3, 4, 5] as const) {
        expect(info.stageNotes[stage].length).toBeGreaterThan(10);
        expect(STAGE_LABEL[stage].length).toBeGreaterThan(0);
        expect(STAGE_DESCRIPTION[stage]).toContain(`${stage}단계`);
      }
    }
  });
});
