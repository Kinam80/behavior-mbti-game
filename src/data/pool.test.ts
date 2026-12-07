import { describe, expect, it } from "vitest";
import { KIDS_POOL, MZ_POOL } from "./pool/modePool";
import { DEEP_POOL, LITE_POOL } from "./pool/quizPool";
import { MODE_SCENE_IDS } from "../components/ModeArt";
import { SCENE_IDS } from "../components/SceneArt";
import type { AxisQuestion } from "../engine/sampler";

/**
 * 문제 은행 품질 점검.
 *
 * 기획 조건(모드별 문항 수·축 분포·문구 길이·금지어·빈 그림)을 테스트로 고정해,
 * 문항을 더 넣거나 고칠 때 규칙이 무너지지 않게 합니다.
 */

const AXIS_PAIRS = ["EI", "SN", "TF", "JP"] as const;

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

const PLAIN_BANNED = ["vs", "VS", "→", "·", "에스컬레이션", "이해관계자", "프로세스", "오퍼"];

function normalize(text: string): string {
  return text.toLowerCase().replace(/[\s.,!?~…·"'“”‘’()\[\]{}<>:;/\-]/g, "");
}

/** 2026-12-06 이전에 쓰던 15+22문항(레거시)인지. 레거시는 별도 테스트가 지키고, 새 문항에만 엄격한 규칙을 겁니다. */
function isLegacy(id: string): boolean {
  return /^(lite|deep)-\d{2}$/.test(id) || /^[km]\d{2}$/.test(id);
}

function axisCount(pool: readonly AxisQuestion[], pair: string): number {
  return pool.filter((question) => question.axis === pair).length;
}

function poolText(question: (typeof LITE_POOL)[number] | (typeof KIDS_POOL)[number]): string {
  return [
    question.headline,
    "bubble" in question ? question.bubble : "",
    "clue" in question && question.clue ? question.clue : "",
    ...question.choices.flatMap((choice) => [choice.label, choice.shortLabel, choice.detail]),
  ].join(" ");
}

describe("문제 은행 규모와 축 분포", () => {
  it("라이트 80 · 심층 100 · 어린이 80 · MZ 80, 합계 340문항 이상", () => {
    expect(LITE_POOL.length).toBeGreaterThanOrEqual(80);
    expect(DEEP_POOL.length).toBeGreaterThanOrEqual(100);
    expect(KIDS_POOL.length).toBeGreaterThanOrEqual(80);
    expect(MZ_POOL.length).toBeGreaterThanOrEqual(80);
    expect(LITE_POOL.length + DEEP_POOL.length + KIDS_POOL.length + MZ_POOL.length).toBeGreaterThanOrEqual(
      340,
    );
  });

  it("모든 모드에서 네 축이 각각 최소 기준 이상 있다 (심층은 25)", () => {
    for (const pair of AXIS_PAIRS) {
      expect(axisCount(LITE_POOL, pair), `라이트 ${pair}`).toBeGreaterThanOrEqual(20);
      expect(axisCount(DEEP_POOL, pair), `심층 ${pair}`).toBeGreaterThanOrEqual(25);
      expect(axisCount(KIDS_POOL, pair), `어린이 ${pair}`).toBeGreaterThanOrEqual(20);
      expect(axisCount(MZ_POOL, pair), `MZ ${pair}`).toBeGreaterThanOrEqual(20);
    }
  });

  it("문항 id·보기 id가 모두 다르고, 같은 문장이 두 번 나오지 않는다", () => {
    const pools = { lite: LITE_POOL, deep: DEEP_POOL, kids: KIDS_POOL, mz: MZ_POOL };

    const allIds = new Set<string>();
    const allChoiceIds = new Set<string>();

    for (const [mode, pool] of Object.entries(pools)) {
      for (const question of pool) {
        expect(allIds.has(question.id), `${mode} id 중복: ${question.id}`).toBe(false);
        allIds.add(question.id);
        for (const choice of question.choices) {
          expect(allChoiceIds.has(choice.id), `${mode} 보기 id 중복: ${choice.id}`).toBe(false);
          allChoiceIds.add(choice.id);
        }
      }
    }

    for (const [mode, pool] of Object.entries(pools)) {
      const headlines = new Map<string, string>();
      const labels = new Map<string, string>();
      const shorts = new Map<string, string>();

      for (const question of pool) {
        const headlineKey = normalize(question.headline);
        expect(headlines.has(headlineKey), `${mode} 상황 문장 중복: ${question.headline}`).toBe(false);
        headlines.set(headlineKey, question.id);

        for (const choice of question.choices) {
          const labelKey = normalize(choice.label);
          expect(labels.has(labelKey), `${mode} 보기 문장 중복: ${choice.label}`).toBe(false);
          labels.set(labelKey, `${question.id}/${choice.id}`);

          const shortKey = normalize(choice.shortLabel);
          expect(shorts.has(shortKey), `${mode} 버튼 문구 중복: ${choice.shortLabel}`).toBe(false);
          shorts.set(shortKey, `${question.id}/${choice.id}`);
        }
      }
    }
  });

  it("한 문항의 보기들이 그 문항이 재는 축의 양쪽으로 갈라진다", () => {
    const pools = { lite: LITE_POOL, deep: DEEP_POOL, kids: KIDS_POOL, mz: MZ_POOL };
    const left = { EI: "E", SN: "S", TF: "T", JP: "J" } as const;
    const right = { EI: "I", SN: "N", TF: "F", JP: "P" } as const;

    for (const [mode, pool] of Object.entries(pools)) {
      for (const question of pool) {
        if (isLegacy(question.id)) continue;
        const key = question.axis as keyof typeof left;
        const hasLeft = question.choices.some((choice) => (choice.mbtiDelta[left[key]] ?? 0) > 0);
        const hasRight = question.choices.some((choice) => (choice.mbtiDelta[right[key]] ?? 0) > 0);
        expect(hasLeft, `${mode} ${question.id}에 ${left[key]} 쪽 보기가 없습니다`).toBe(true);
        expect(hasRight, `${mode} ${question.id}에 ${right[key]} 쪽 보기가 없습니다`).toBe(true);
      }
    }
  });
});

describe("문구 품질", () => {
  it("라이트·심층 문항이 화면에 들어가는 길이를 지킨다", () => {
    for (const pool of [LITE_POOL, DEEP_POOL]) {
      for (const question of pool) {
        expect(question.headline.length, `${question.id} 상황`).toBeGreaterThanOrEqual(7);
        expect(question.headline.length, `${question.id} 상황`).toBeLessThanOrEqual(24);
        expect(question.bubble!.length, `${question.id} 한마디`).toBeGreaterThanOrEqual(3);
        expect(question.bubble!.length, `${question.id} 한마디`).toBeLessThanOrEqual(26);
        expect(question.clue!.length, `${question.id} 단서`).toBeGreaterThanOrEqual(8);
        expect(question.clue!.length, `${question.id} 단서`).toBeLessThanOrEqual(46);
        if (!isLegacy(question.id)) {
          expect(question.choices.length, `${question.id} 보기 수`).toBe(3);
        }

        for (const choice of question.choices) {
          const tag = `${question.id}/${choice.id}`;
          expect(choice.shortLabel.length, tag).toBeGreaterThanOrEqual(4);
          expect(choice.shortLabel.length, tag).toBeLessThanOrEqual(16);
          expect(choice.detail!.length, tag).toBeGreaterThanOrEqual(6);
          expect(choice.detail!.length, tag).toBeLessThanOrEqual(30);
          expect(choice.label.length, tag).toBeGreaterThan(choice.shortLabel.length);
          expect(Object.keys(choice.mbtiDelta).length, tag).toBeGreaterThan(0);
          expect(choice.deepDelta && Object.keys(choice.deepDelta).length, tag).toBeGreaterThan(0);
        }
      }
    }
  });

  it("어린이 문항은 아이 눈높이 길이를 지킨다", () => {
    for (const question of KIDS_POOL) {
      expect(question.headline.length, `${question.id} 상황`).toBeGreaterThanOrEqual(7);
      expect(question.headline.length, `${question.id} 상황`).toBeLessThanOrEqual(26);
      expect(question.bubble.length, `${question.id} 한마디`).toBeGreaterThanOrEqual(3);
      expect(question.bubble.length, `${question.id} 한마디`).toBeLessThanOrEqual(26);
      expect(question.choices.length, `${question.id} 보기 수`).toBe(3);

      for (const choice of question.choices) {
        const tag = `${question.id}/${choice.id}`;
        expect(choice.shortLabel.length, tag).toBeGreaterThanOrEqual(4);
        expect(choice.shortLabel.length, tag).toBeLessThanOrEqual(16);
        expect(choice.detail.length, tag).toBeGreaterThanOrEqual(6);
        expect(choice.detail.length, tag).toBeLessThanOrEqual(28);
        expect(choice.label.length, tag).toBeGreaterThan(choice.shortLabel.length);
        expect(choice.emoji.length, tag).toBeGreaterThan(0);
      }
    }
  });

  it("MZ 문항은 짧은 리듬을 지킨다", () => {
    for (const question of MZ_POOL) {
      expect(question.headline.length, `${question.id} 상황`).toBeLessThanOrEqual(30);
      expect(question.bubble.length, `${question.id} 한마디`).toBeLessThanOrEqual(26);
      expect(question.choices.length, `${question.id} 보기 수`).toBe(3);

      for (const choice of question.choices) {
        const tag = `${question.id}/${choice.id}`;
        expect(choice.shortLabel.length, tag).toBeGreaterThanOrEqual(4);
        expect(choice.shortLabel.length, tag).toBeLessThanOrEqual(16);
        expect(choice.detail.length, tag).toBeGreaterThanOrEqual(6);
        expect(choice.detail.length, tag).toBeLessThanOrEqual(28);
        expect(choice.label.length, tag).toBeGreaterThanOrEqual(14);
        expect(choice.emoji.length, tag).toBeGreaterThan(0);
      }
    }
  });

  it("어린이 화면에 어른 단어가 한 개도 없다", () => {
    for (const question of KIDS_POOL) {
      const text = poolText(question);
      for (const word of KIDS_BANNED) {
        expect(text.includes(word), `${question.id}에 어른 단어 "${word}"`).toBe(false);
      }
    }
  });

  it("새로 쓴 문항에는 어려운 말·약어가 없다", () => {
    for (const pool of [LITE_POOL, DEEP_POOL, KIDS_POOL, MZ_POOL]) {
      for (const question of pool) {
        if (isLegacy(question.id)) continue;
        const text = poolText(question);
        for (const word of PLAIN_BANNED) {
          expect(text.includes(word), `${question.id}에 어려운 말 "${word}"`).toBe(false);
        }
      }
    }
  });
});

describe("일러스트 매핑", () => {
  it("모든 문항의 장면이 실제로 그려지는 SVG 키다", () => {
    const sceneIds = new Set<string>(SCENE_IDS);
    const modeSceneIds = new Set<string>(MODE_SCENE_IDS);

    for (const pool of [LITE_POOL, DEEP_POOL]) {
      for (const question of pool) {
        expect(sceneIds.has(question.scene), `${question.id} 장면 ${question.scene}`).toBe(true);
      }
    }
    for (const pool of [KIDS_POOL, MZ_POOL]) {
      for (const question of pool) {
        expect(modeSceneIds.has(question.scene), `${question.id} 장면 ${question.scene}`).toBe(true);
      }
    }
  });
});
