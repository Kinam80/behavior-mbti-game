import { describe, expect, it } from "vitest";
import { MBTI_PROFILES, getMbtiProfile } from "../data/mbtiProfiles";
import { ALL_SCENARIOS, DEEP_SCENARIOS, LITE_SCENARIOS } from "../data/scenarios";
import type { AnswerLog, ChoiceOption, DeepCode, ScenarioNode } from "../types/game";
import {
  ALIGNED_DELTA_THRESHOLD,
  CONSISTENCY_BONUS_PER_ALIGNED,
  DEFAULT_AXIS_LETTER,
  buildGameResult,
  buildShareText,
  computeDeepResults,
  computeDeepScores,
  computeMbti,
  extractEvidence,
  scoreAxes,
  stageFromNormalized,
} from "./scoring";

/* ------------------------------------------------------------------ *
 * helpers
 * ------------------------------------------------------------------ */

function play(
  sequence: ScenarioNode[],
  pick: (scenario: ScenarioNode) => ChoiceOption,
): AnswerLog[] {
  return sequence.map((scenario, index) => ({
    round: index + 1,
    scenario,
    choice: pick(scenario),
  }));
}

function bestFor(code: DeepCode) {
  return (scenario: ScenarioNode) =>
    scenario.choices.reduce((best, choice) =>
      (choice.deepDelta[code] ?? 0) > (best.deepDelta[code] ?? 0) ? choice : best,
    );
}

function syntheticScenario(
  id: string,
  choices: Array<Omit<Partial<ChoiceOption>, "shortLabel" | "icon"> & { id: string; label: string }>,
): ScenarioNode {
  return {
    id,
    mode: "lite",
    category: "rule",
    headline: "테스트 상황",
    scene: "quiz",
    prompt: "테스트용 상황입니다.",
    choices: choices.map((choice) => ({
      shortLabel: "테스트 선택",
      icon: "check",
      microFeedback: "확인했습니다.",
      mbtiDelta: {},
      deepDelta: {},
      evidenceTag: "테스트 근거입니다.",
      ...choice,
    })),
  };
}

/* ------------------------------------------------------------------ *
 * MBTI
 * ------------------------------------------------------------------ */

describe("MBTI 채점", () => {
  it("축별 누적 점수와 4글자를 계산한다", () => {
    const answers = play(ALL_SCENARIOS, bestFor("LG"));
    const totals = scoreAxes(answers);
    expect(totals.I).toBeGreaterThan(totals.E);
    expect(totals.J).toBeGreaterThan(totals.P);

    const score = computeMbti(answers);
    expect(score.mbti).toHaveLength(4);
    expect(score.mbti).toMatch(/^[EI][SN][TF][JP]$/);
    for (const axis of score.breakdown) {
      expect(axis.winnerPercent).toBeGreaterThanOrEqual(50);
      expect(axis.winnerPercent).toBeLessThanOrEqual(100);
      expect([axis.left, axis.right]).toContain(axis.winner);
    }
  });

  it("각 축의 승자가 실제 점수 우위와 일치한다", () => {
    const answers = play(ALL_SCENARIOS, bestFor("UT"));
    const totals = scoreAxes(answers);
    const { breakdown } = computeMbti(answers);
    for (const axis of breakdown) {
      if (axis.tieBreak !== "score") continue;
      expect(totals[axis.winner]).toBeGreaterThan(totals[axis.winner === axis.left ? axis.right : axis.left]);
    }
  });

  it("동점이면 직전 선택의 가중치로 결정한다", () => {
    const scenarioA = syntheticScenario("syn-a", [
      { id: "a-1", label: "사고형", mbtiDelta: { T: 2, J: 1 } },
      { id: "a-2", label: "감정형", mbtiDelta: { F: 2, P: 1 } },
    ]);
    const answers: AnswerLog[] = [
      { round: 1, scenario: scenarioA, choice: scenarioA.choices[0] },
      { round: 2, scenario: scenarioA, choice: scenarioA.choices[1] },
    ];

    const { mbti, breakdown } = computeMbti(answers);
    expect(mbti).toBe("INFP");
    expect(breakdown[2].tieBreak).toBe("last-choice");
    expect(breakdown[3].tieBreak).toBe("last-choice");
  });

  it("어떤 선택도 축을 건드리지 않으면 기본값으로 결정한다", () => {
    const { mbti, breakdown } = computeMbti([]);
    expect(mbti).toBe("INTJ");
    expect(mbti).toBe(
      [
        DEFAULT_AXIS_LETTER.EI,
        DEFAULT_AXIS_LETTER.SN,
        DEFAULT_AXIS_LETTER.TF,
        DEFAULT_AXIS_LETTER.JP,
      ].join(""),
    );
    expect(breakdown.every((axis) => axis.tieBreak === "default")).toBe(true);
  });

  it("승리 축의 비율을 50~100 사이로 계산한다", () => {
    const scenario = syntheticScenario("syn-ratio", [
      { id: "r-1", label: "외향", mbtiDelta: { E: 5, S: 1, T: 1, J: 1 } },
      { id: "r-2", label: "내향", mbtiDelta: { I: 3, N: 1, F: 1, P: 1 } },
    ]);
    const answers: AnswerLog[] = [{ round: 1, scenario, choice: scenario.choices[0] }];
    const { breakdown } = computeMbti(answers);
    expect(breakdown[0].winner).toBe("E");
    expect(breakdown[0].winnerPercent).toBe(100);
  });

  it("16유형 모두 별칭과 3줄 요약을 가진다", () => {
    const types = Object.keys(MBTI_PROFILES);
    expect(types).toHaveLength(16);
    for (const [type, profile] of Object.entries(MBTI_PROFILES)) {
      expect(type).toMatch(/^[EI][SN][TF][JP]$/);
      expect(profile.title.length).toBeGreaterThan(2);
      expect(profile.summary.split("\n")).toHaveLength(3);
    }
    expect(getMbtiProfile("XXXX").title).toBeTruthy();
  });
});

/* ------------------------------------------------------------------ *
 * 심층 코드 단계
 * ------------------------------------------------------------------ */

describe("심층 코드 1~5단계", () => {
  it("정규화 점수를 단계 구간에 매핑한다", () => {
    expect(stageFromNormalized(0)).toBe(1);
    expect(stageFromNormalized(17)).toBe(1);
    expect(stageFromNormalized(18)).toBe(2);
    expect(stageFromNormalized(35)).toBe(2);
    expect(stageFromNormalized(36)).toBe(3);
    expect(stageFromNormalized(54)).toBe(3);
    expect(stageFromNormalized(55)).toBe(4);
    expect(stageFromNormalized(73)).toBe(4);
    expect(stageFromNormalized(74)).toBe(5);
    expect(stageFromNormalized(100)).toBe(5);
  });

  it("한 코드에 몰아서 고르면 그 코드가 5단계, 나머지는 1단계", () => {
    const codes: DeepCode[] = ["LG", "UT", "ST", "AN"];
    for (const code of codes) {
      const results = computeDeepResults(play(DEEP_SCENARIOS, bestFor(code)));
      expect(results[0].code).toBe(code);
      expect(results[0].stage).toBe(5);
      expect(results[0].rawScore).toBeGreaterThan(0);
      expect(results.slice(1).every((item) => item.stage === 1)).toBe(true);
    }
  });

  it("4개 코드를 모두 반환하고 단계·점수 내림차순으로 정렬한다", () => {
    const results = computeDeepResults(play(ALL_SCENARIOS, (scenario) => scenario.choices[1]));
    expect(results.map((item) => item.code).sort()).toEqual(["AN", "LG", "ST", "UT"]);
    for (let i = 1; i < results.length; i += 1) {
      expect(results[i - 1].stage).toBeGreaterThanOrEqual(results[i].stage);
      expect(results[i - 1].rawScore).toBeGreaterThanOrEqual(results[i].rawScore);
    }
  });

  it("원점수가 같아도 일관된 선택이 많으면 더 높은 단계가 된다", () => {
    const scenario = syntheticScenario("syn-deep", [
      { id: "d-1", label: "강한 원칙", deepDelta: { LG: 3 } },
      { id: "d-2", label: "중간 원칙", deepDelta: { LG: 2 } },
      { id: "d-3", label: "약한 원칙", deepDelta: { LG: 1 } },
    ]);

    const mixed: AnswerLog[] = [
      { round: 1, scenario, choice: scenario.choices[0] },
      { round: 2, scenario, choice: scenario.choices[2] },
    ];
    const consistent: AnswerLog[] = [
      { round: 1, scenario, choice: scenario.choices[1] },
      { round: 2, scenario, choice: scenario.choices[1] },
    ];

    const mixedLg = computeDeepScores(mixed).find((detail) => detail.code === "LG")!;
    const consistentLg = computeDeepScores(consistent).find((detail) => detail.code === "LG")!;

    expect(mixedLg.rawScore).toBe(consistentLg.rawScore);
    expect(consistentLg.alignedCount).toBeGreaterThan(mixedLg.alignedCount);
    expect(consistentLg.normalized).toBeGreaterThan(mixedLg.normalized);
    expect(mixedLg.consistencyBonus).toBe(mixedLg.alignedCount * CONSISTENCY_BONUS_PER_ALIGNED);
    expect(mixedLg.stage).toBeLessThanOrEqual(consistentLg.stage);
  });

  it("일관성 보너스는 기준 이상 선택한 횟수만큼 붙는다", () => {
    const scenario = syntheticScenario("syn-bonus", [
      { id: "b-1", label: "강한 검증", deepDelta: { AN: 3 } },
      { id: "b-2", label: "약한 검증", deepDelta: { AN: 1 } },
    ]);
    const answers: AnswerLog[] = [
      { round: 1, scenario, choice: scenario.choices[0] },
      { round: 2, scenario, choice: scenario.choices[1] },
    ];
    const an = computeDeepScores(answers).find((detail) => detail.code === "AN")!;
    expect(an.rawScore).toBe(4);
    expect(an.alignedCount).toBe(1);
    expect(an.consistencyBonus).toBe(1);
    expect(an.stage).toBeGreaterThanOrEqual(2);
    expect(ALIGNED_DELTA_THRESHOLD).toBe(2);
  });

  it("아무 선택도 없으면 모든 코드가 1단계", () => {
    const results = computeDeepResults([]);
    expect(results).toHaveLength(4);
    expect(results.every((item) => item.stage === 1 && item.rawScore === 0)).toBe(true);
  });

  it("결과 요약은 코드 설명과 단계 해설을 함께 담는다", () => {
    const results = computeDeepResults(ALL_SCENARIOS.map((scenario, index) => ({
      round: index + 1,
      scenario,
      choice: bestFor("ST")(scenario),
    })));
    expect(results[0].summary).toContain("판세");
    expect(results[0].summary.length).toBeGreaterThan(20);
  });
});

/* ------------------------------------------------------------------ *
 * 근거 추출 / 결과 조립
 * ------------------------------------------------------------------ */

describe("행동 근거 리포트", () => {
  it("상위 코드에 기여한 선택에서 2~3줄을 만든다", () => {
    const answers = play(ALL_SCENARIOS, bestFor("AN"));
    const results = computeDeepResults(answers);
    const evidences = extractEvidence(answers, results);

    expect(evidences.length).toBeGreaterThanOrEqual(2);
    expect(evidences.length).toBeLessThanOrEqual(3);
    for (const line of evidences) {
      expect(line).toMatch(/^\d+번 상황 · 「.+」를 선택 — .+ \(AN \+\d\)$/);
    }
    const rounds = evidences.map((line) => Number(line.match(/^(\d+)번/)![1]));
    expect(new Set(rounds).size).toBe(rounds.length);
  });

  it("상위 1~2개 코드의 근거만 사용한다", () => {
    const answers = play(ALL_SCENARIOS, (scenario) => scenario.choices[0]);
    const results = computeDeepResults(answers);
    const topCodes = results.slice(0, 2).map((item) => item.code);
    const evidences = extractEvidence(answers, results, 3);
    for (const line of evidences) {
      const code = line.match(/\(([A-Z]{2}) \+/)?.[1];
      expect(topCodes).toContain(code as DeepCode);
    }
  });

  it("점수를 낸 코드가 없으면 근거가 비어 있다", () => {
    const scenario = syntheticScenario("syn-empty", [
      { id: "e-1", label: "아무 코드도 없음", deepDelta: {} },
    ]);
    const answers: AnswerLog[] = [{ round: 1, scenario, choice: scenario.choices[0] }];
    expect(extractEvidence(answers, computeDeepResults(answers))).toEqual([]);
  });
});

describe("GameResult 조립", () => {
  it("라이트 결과는 MBTI 중심으로 채운다", () => {
    const answers = play(LITE_SCENARIOS, bestFor("LG"));
    const result = buildGameResult(answers, "lite");
    expect(result.mode).toBe("lite");
    expect(result.mbti).toMatch(/^[EI][SN][TF][JP]$/);
    expect(result.mbtiSummary.split("\n")).toHaveLength(3);
    expect(result.deepResults).toHaveLength(4);
    expect(result.evidences.length).toBeGreaterThan(0);
  });

  it("심층 결과는 코드·단계·근거를 모두 담는다", () => {
    const answers = play(ALL_SCENARIOS, bestFor("ST"));
    const result = buildGameResult(answers, "deep");
    expect(result.mode).toBe("deep");
    expect(result.deepResults[0]).toMatchObject({ code: "ST", stage: 5 });
    expect(result.evidences.length).toBe(3);
  });

  it("공유 문구는 결과 형식을 따른다", () => {
    const deep = buildGameResult(play(ALL_SCENARIOS, bestFor("ST")), "deep");
    expect(buildShareText(deep)).toBe(`내 결과: ST 5단계 (MBTI ${deep.mbti}) — 너는 몇 단계 나와?`);

    const lite = buildGameResult(play(LITE_SCENARIOS, bestFor("UT")), "lite");
    expect(buildShareText(lite)).toBe(`내 결과: MBTI ${lite.mbti} (${lite.mbtiTitle}) — 너는 뭐 나와?`);
  });
});
