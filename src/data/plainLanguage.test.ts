import { describe, expect, it } from "vitest";
import { ALL_SCENARIOS } from "./scenarios";
import { INSTINCT_ROUNDS, JUDGMENT_ROUNDS } from "./minigameRounds";
import { shortLabelFor } from "./miniGameVisuals";

/**
 * 문구 점검 테스트.
 *
 * 화면에 보이는 질문·보기·피드백·근거 문구를 전부 훑어,
 * 1) 보고서식 축약어나 어려운 말이 섞이지 않았는지
 * 2) 선택지마다 "무슨 뜻인지" 설명이 빠지지 않았는지
 * 를 강제합니다. 새 상황·라운드를 추가해도 이 테스트가 같이 잡아 줍니다.
 */

const BANNED = [
  "vs",
  "VS",
  "→",
  "·",
  "리스크",
  "에스컬레이션",
  "역제안",
  "가용",
  "명시",
  "신뢰 구간",
  "이해관계자",
  "기대치",
  "정합",
  "지분",
  "외주",
  "소명",
  "잣대",
  "프로세스",
  "오퍼",
  "핵심 인력",
];

function expectPlain(where: string, text: string | undefined) {
  if (!text) return;
  for (const word of BANNED) {
    expect(text.includes(word), `${where}에 어려운 말 "${word}"이 들어 있습니다: ${text}`).toBe(false);
  }
}

describe("쉬운 말 문구 점검", () => {
  it("메인 테스트 15상황 · 선택지 60개를 모두 점검한다", () => {
    expect(ALL_SCENARIOS).toHaveLength(15);
    const choices = ALL_SCENARIOS.flatMap((scenario) => scenario.choices);
    expect(choices).toHaveLength(60);

    for (const scenario of ALL_SCENARIOS) {
      const where = `${scenario.id} 질문`;
      expectPlain(where, scenario.headline);
      expectPlain(where, scenario.bubble);
      expectPlain(where, scenario.clue);
      expectPlain(where, scenario.prompt);

      // 질문은 한 줄로 읽히고, 무엇을 고르는지가 드러나야 한다
      expect(scenario.headline.length).toBeGreaterThanOrEqual(7);
      expect(scenario.headline.length).toBeLessThanOrEqual(24);

      for (const choice of scenario.choices) {
        const tag = `${scenario.id} 보기 ${choice.id}`;
        expectPlain(tag, choice.shortLabel);
        expectPlain(tag, choice.detail);
        expectPlain(tag, choice.label);
        expectPlain(tag, choice.microFeedback);
        expectPlain(tag, choice.evidenceTag);

        // 모든 보기에는 "무슨 뜻인지" 한 줄 설명이 붙는다
        expect(choice.detail, `${tag}에 설명이 없습니다`).toBeTruthy();
        expect(choice.detail!.length).toBeGreaterThanOrEqual(6);
        expect(choice.detail!.length).toBeLessThanOrEqual(30);

        // 버튼에 보이는 문구는 짧게, 대신 전체 문장은 aria-label에 남는다
        expect(choice.shortLabel.length).toBeLessThanOrEqual(16);
        expect(choice.label.length).toBeGreaterThan(8);
      }
    }
  });

  it("6초 챌린지 18라운드 · 선택지 56개를 모두 점검한다", () => {
    const rounds = [...INSTINCT_ROUNDS, ...JUDGMENT_ROUNDS];
    expect(rounds).toHaveLength(18);
    const options = rounds.flatMap((round) => round.options);
    expect(options).toHaveLength(56);

    for (const round of rounds) {
      const where = `${round.id} 라운드`;
      expectPlain(where, round.prompt);
      expectPlain(where, round.hint);
      expectPlain(where, round.reveal);

      // 6초 안에 읽히도록 짧게 (2~3줄 분량)
      expect(round.prompt.length).toBeLessThanOrEqual(40);

      for (const option of round.options) {
        const tag = `${round.id} 보기 ${option.id}`;
        expectPlain(tag, option.label);
        expectPlain(tag, shortLabelFor(option));
        expect(option.label.length).toBeLessThanOrEqual(34);
      }
    }
  });

  it("성향 결단 라운드의 네 보기는 서로 다른 행동으로 읽힌다", () => {
    for (const round of INSTINCT_ROUNDS) {
      const labels = round.options.map((option) => option.label);
      expect(new Set(labels).size).toBe(4);
      for (const option of round.options) {
        // 같은 라운드 안에서 버튼 문구가 겹치지 않는다
        const shorts = round.options.map((item) => shortLabelFor(item));
        expect(new Set(shorts).size).toBe(4);
        expect(shortLabelFor(option).length).toBeLessThanOrEqual(16);
      }
    }
  });
});
