import type { MbtiPairKey } from "../../types/game";
import { DEEP_SCENARIOS, LITE_SCENARIOS } from "../scenarios";
import { buildLite, type QuizScenario } from "./authoring";
import { DEEP_EI } from "./deep/ei";
import { DEEP_JP } from "./deep/jp";
import { DEEP_SN } from "./deep/sn";
import { DEEP_TF } from "./deep/tf";
import { LITE_EI } from "./lite/ei";
import { LITE_JP } from "./lite/jp";
import { LITE_SN } from "./lite/sn";
import { LITE_TF } from "./lite/tf";

/**
 * 정밀 테스트 문제 은행 (라이트 80 · 심층 100).
 *
 * - 2026-12-06까지 쓰던 15상황은 그대로 살리고, 축 표시만 붙여 은행에 넣었습니다.
 *   (기존 문항은 네 축을 고르게 건드리도록 만들어져 있어, 어느 축에 놓아도 됩니다.)
 * - 새 문항은 축별 파일에서 한 축씩 재도록 쓴 문항입니다.
 */
const LEGACY_LITE_AXIS: Record<string, MbtiPairKey> = {
  "lite-01": "EI",
  "lite-02": "SN",
  "lite-03": "TF",
  "lite-04": "JP",
  "lite-05": "EI",
  "lite-06": "SN",
  "lite-07": "TF",
  "lite-08": "JP",
};

const LEGACY_DEEP_AXIS: Record<string, MbtiPairKey> = {
  "deep-01": "EI",
  "deep-02": "SN",
  "deep-03": "TF",
  "deep-04": "JP",
  "deep-05": "EI",
  "deep-06": "SN",
  "deep-07": "TF",
};

const LEGACY_LITE: QuizScenario[] = LITE_SCENARIOS.map((scenario) => ({
  ...scenario,
  axis: LEGACY_LITE_AXIS[scenario.id] ?? "EI",
}));

const LEGACY_DEEP: QuizScenario[] = DEEP_SCENARIOS.map((scenario) => ({
  ...scenario,
  axis: LEGACY_DEEP_AXIS[scenario.id] ?? "SN",
}));

export const LITE_POOL: QuizScenario[] = [
  ...LEGACY_LITE,
  ...buildLite("lite", "lite-ei-", LITE_EI),
  ...buildLite("lite", "lite-sn-", LITE_SN),
  ...buildLite("lite", "lite-tf-", LITE_TF),
  ...buildLite("lite", "lite-jp-", LITE_JP),
];

export const DEEP_POOL: QuizScenario[] = [
  ...LEGACY_DEEP,
  ...buildLite("deep", "deep-ei-", DEEP_EI),
  ...buildLite("deep", "deep-sn-", DEEP_SN),
  ...buildLite("deep", "deep-tf-", DEEP_TF),
  ...buildLite("deep", "deep-jp-", DEEP_JP),
];

export const QUIZ_POOLS = { lite: LITE_POOL, deep: DEEP_POOL } as const;

export type QuizMode = keyof typeof QUIZ_POOLS;
