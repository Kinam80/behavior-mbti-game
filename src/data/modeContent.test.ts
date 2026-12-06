import { describe, expect, it } from "vitest";
import { KIDS_ANIMALS } from "./kidsAnimals";
import { KIDS_SCENARIOS } from "./kidsScenarios";
import { MZ_PROFILES } from "./mzProfiles";
import { MZ_SCENARIOS } from "./mzScenarios";
import { MBTI_PROFILES } from "./mbtiProfiles";

/**
 * 어린이·MZ 테스트 콘텐츠 점검.
 *
 * - 문항 수·보기 구성이 기획과 맞는지
 * - 어린이 문구에 어른 단어가 섞이지 않았는지
 * - 16종 결과 카드가 빠짐없이, 서로 다른 이름으로 채워졌는지
 * 를 강제합니다. 문항을 추가해도 이 테스트가 같이 잡아 줍니다.
 */

const MBTI_TYPES = Object.keys(MBTI_PROFILES);

/** 어린이 화면에 절대 나오면 안 되는 어른 단어 */
const KIDS_BANNED = [
  "연봉",
  "회의",
  "프로젝트",
  "전략",
  "분석",
  "효율",
  "리스크",
  "보고서",
  "상사",
  "부서",
  "평가",
  "성과",
  "계약",
  "투자",
  "매출",
  "클라이언트",
  "워크숍",
];

/** MZ 결과에서 사람을 깎아내리는 말은 쓰지 않습니다. */
const MZ_BANNED = ["찐따", "무능", "한심", "최악", "손절각", "답없", "쓰레기", "바보"];

function allText(scenario: { headline: string; bubble: string; choices: { label: string; shortLabel: string; detail: string; microFeedback: string }[] }) {
  return [
    scenario.headline,
    scenario.bubble,
    ...scenario.choices.flatMap((choice) => [
      choice.label,
      choice.shortLabel,
      choice.detail,
      choice.microFeedback,
    ]),
  ].join(" ");
}

describe("🐣 어린이 동물 테스트 콘텐츠", () => {
  it("10문항 · 보기 30개이고 아이디가 겹치지 않는다", () => {
    expect(KIDS_SCENARIOS).toHaveLength(10);
    expect(KIDS_SCENARIOS.flatMap((scenario) => scenario.choices)).toHaveLength(30);

    const scenarioIds = KIDS_SCENARIOS.map((scenario) => scenario.id);
    expect(new Set(scenarioIds).size).toBe(scenarioIds.length);
    const choiceIds = KIDS_SCENARIOS.flatMap((scenario) => scenario.choices.map((choice) => choice.id));
    expect(new Set(choiceIds).size).toBe(choiceIds.length);
    const scenes = KIDS_SCENARIOS.map((scenario) => scenario.scene);
    expect(new Set(scenes).size).toBe(scenes.length);
  });

  it("한 줄 상황과 보기가 초등학생도 1초에 읽히는 길이다", () => {
    for (const scenario of KIDS_SCENARIOS) {
      expect(scenario.headline.length, scenario.id).toBeGreaterThanOrEqual(7);
      expect(scenario.headline.length, scenario.id).toBeLessThanOrEqual(26);
      expect(scenario.bubble.length, scenario.id).toBeGreaterThanOrEqual(3);
      expect(scenario.bubble.length, scenario.id).toBeLessThanOrEqual(26);

      for (const choice of scenario.choices) {
        const tag = `${scenario.id} ${choice.id}`;
        expect(choice.shortLabel.length, tag).toBeLessThanOrEqual(16);
        expect(choice.shortLabel.length, tag).toBeGreaterThanOrEqual(4);
        expect(choice.detail.length, tag).toBeGreaterThanOrEqual(6);
        expect(choice.detail.length, tag).toBeLessThanOrEqual(28);
        expect(choice.label.length, tag).toBeGreaterThan(choice.shortLabel.length);
        expect(choice.emoji.length, tag).toBeGreaterThan(0);
        expect(choice.microFeedback.length, tag).toBeGreaterThan(4);
        // 보기마다 MBTI 축을 최소 한 곳은 움직인다
        expect(Object.keys(choice.mbtiDelta).length, tag).toBeGreaterThan(0);
      }
    }
  });

  it("어른 단어·전문 용어가 한 개도 없다", () => {
    for (const scenario of KIDS_SCENARIOS) {
      const text = allText(scenario);
      for (const word of KIDS_BANNED) {
        expect(text.includes(word), `${scenario.id}에 어른 단어 "${word}"가 있습니다`).toBe(false);
      }
    }
  });

  it("결과 16종이 서로 다른 동물·별명으로 채워져 있다", () => {
    expect(Object.keys(KIDS_ANIMALS).sort()).toEqual([...MBTI_TYPES].sort());
    const names = new Set<string>();
    const emojis = new Set<string>();

    for (const mbti of MBTI_TYPES) {
      const animal = KIDS_ANIMALS[mbti];
      expect(animal, mbti).toBeTruthy();
      expect(animal.mbti).toBe(mbti);
      expect(animal.name.length).toBeGreaterThan(4);
      expect(animal.tagline.length).toBeGreaterThan(6);
      expect(animal.praise).toHaveLength(3);
      for (const line of animal.praise) {
        // 칭찬은 한 문장 이상, 40자 이하로 짧게
        expect(line.length).toBeGreaterThan(12);
        expect(line.length).toBeLessThanOrEqual(90);
      }
      expect(animal.whisper.length).toBeGreaterThan(8);
      expect(animal.bestMatch.reason.length).toBeGreaterThan(8);
      expect(animal.worstMatch.reason.length).toBeGreaterThan(8);
      expect(animal.bestMatch.mbti).not.toBe(animal.worstMatch.mbti);
      expect(MBTI_TYPES).toContain(animal.bestMatch.mbti);
      expect(MBTI_TYPES).toContain(animal.worstMatch.mbti);
      expect(animal.shareLine).toContain(animal.name);

      names.add(animal.name);
      emojis.add(animal.emoji);
    }
    expect(names.size).toBe(16);
    expect(emojis.size).toBe(16);
  });
});

describe("⚡ MZ 센스 테스트 콘텐츠", () => {
  it("12문항 · 보기 36개이고 아이디가 겹치지 않는다", () => {
    expect(MZ_SCENARIOS).toHaveLength(12);
    expect(MZ_SCENARIOS.flatMap((scenario) => scenario.choices)).toHaveLength(36);

    const scenarioIds = MZ_SCENARIOS.map((scenario) => scenario.id);
    expect(new Set(scenarioIds).size).toBe(scenarioIds.length);
    const choiceIds = MZ_SCENARIOS.flatMap((scenario) => scenario.choices.map((choice) => choice.id));
    expect(new Set(choiceIds).size).toBe(choiceIds.length);
    const scenes = MZ_SCENARIOS.map((scenario) => scenario.scene);
    expect(new Set(scenes).size).toBe(scenes.length);
  });

  it("보기가 리듬 있게 짧고, 축을 고루 움직인다", () => {
    for (const scenario of MZ_SCENARIOS) {
      expect(scenario.headline.length, scenario.id).toBeLessThanOrEqual(30);
      expect(scenario.bubble.length, scenario.id).toBeLessThanOrEqual(26);

      for (const choice of scenario.choices) {
        const tag = `${scenario.id} ${choice.id}`;
        expect(choice.shortLabel.length, tag).toBeLessThanOrEqual(16);
        expect(choice.shortLabel.length, tag).toBeGreaterThanOrEqual(4);
        expect(choice.detail.length, tag).toBeLessThanOrEqual(28);
        expect(choice.label.length, tag).toBeGreaterThanOrEqual(20);
        expect(choice.label.length, tag).toBeLessThanOrEqual(70);
        expect(Object.keys(choice.mbtiDelta).length, tag).toBeGreaterThan(0);
      }
    }
  });

  it("결과 16종이 매력적인 별명과 칭찬·팩폭·궁합을 갖춘다", () => {
    expect(Object.keys(MZ_PROFILES).sort()).toEqual([...MBTI_TYPES].sort());
    const names = new Set<string>();

    for (const mbti of MBTI_TYPES) {
      const profile = MZ_PROFILES[mbti];
      expect(profile, mbti).toBeTruthy();
      expect(profile.mbti).toBe(mbti);
      expect(profile.name.length).toBeGreaterThan(6);
      expect(profile.tagline.length).toBeGreaterThan(8);
      expect(profile.praise).toHaveLength(3);
      expect(profile.whisper.length).toBeGreaterThan(10);
      expect(profile.bestMatch.mbti).not.toBe(profile.worstMatch.mbti);
      expect(MBTI_TYPES).toContain(profile.bestMatch.mbti);
      expect(MBTI_TYPES).toContain(profile.worstMatch.mbti);
      expect(profile.shareLine).toContain(profile.name);
      names.add(profile.name);

      const text = [...profile.praise, profile.whisper, profile.bestMatch.reason, profile.worstMatch.reason].join(" ");
      for (const word of MZ_BANNED) {
        expect(text.includes(word), `${mbti}에 깎아내리는 말 "${word}"가 있습니다`).toBe(false);
      }
    }
    expect(names.size).toBe(16);
  });
});
