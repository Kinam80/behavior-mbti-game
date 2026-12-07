import type { ModeQuestion, QuizScenario } from "../data/pool/authoring";
import { AXIS_PAIRS } from "../data/pool/authoring";
import { MODE_POOLS } from "../data/pool/modePool";
import { DEEP_POOL, LITE_POOL } from "../data/pool/quizPool";
import { loadDrawn, saveDrawn } from "../lib/drawHistory";
import type { StorageLike } from "../lib/storage";
import { sampleByAxis, shuffle, type AxisQuestion, type AxisSlots } from "./sampler";

/**
 * 한 판에 낼 문항을 고르는 곳.
 *
 *  - 라이트: 8문항 (축마다 2)
 *  - 심층: 15문항 (축마다 3~4)
 *  - 어린이: 10문항 (축마다 2~3)
 *  - MZ: 12문항 (축마다 3)
 * 매번 축을 먼저 나눠 뽑기 때문에, 어떤 판이든 네 축이 모두 들어갑니다.
 */
export const DRAW_COUNTS = { lite: 8, deep: 15, kids: 10, mz: 12 } as const;

export type QuizMode = keyof typeof DRAW_COUNTS;
export type AnyMode = QuizMode;

export const LITE_SLOTS: AxisSlots = { EI: 2, SN: 2, TF: 2, JP: 2 };
export const MZ_SLOTS: AxisSlots = { EI: 3, SN: 3, TF: 3, JP: 3 };

/** 15문항: 한 축만 3문항, 나머지는 4문항 (어느 축이 3이 될지는 매번 바뀝니다) */
export function deepSlots(rand: () => number = Math.random): AxisSlots {
  const index = Math.min(AXIS_PAIRS.length - 1, Math.floor(rand() * AXIS_PAIRS.length));
  const slots: AxisSlots = { EI: 4, SN: 4, TF: 4, JP: 4 };
  slots[AXIS_PAIRS[index]] = 3;
  return slots;
}

/** 10문항: 두 축이 3문항, 두 축이 2문항 */
export function kidsSlots(rand: () => number = Math.random): AxisSlots {
  const order = shuffle(AXIS_PAIRS, rand);
  const slots: AxisSlots = { EI: 2, SN: 2, TF: 2, JP: 2 };
  slots[order[0]] = 3;
  slots[order[1]] = 3;
  return slots;
}

export interface DrawOptions {
  rand?: () => number;
  storage?: StorageLike | null;
}

function draw<T extends AxisQuestion>(
  pool: readonly T[],
  slots: AxisSlots,
  mode: string,
  options: DrawOptions,
): T[] {
  const rand = options.rand ?? Math.random;
  const storage = options.storage;

  const history = loadDrawn(mode, storage);
  let base = history.ids;
  let result = sampleByAxis(pool, slots, { excludeIds: base, rand });

  // 그 축에서 낼 새 문항이 모자라면 = 풀이 소진. 최근 한 판만 남기고 초기화합니다.
  if (Object.keys(result.shortfall).length > 0) {
    base = history.last;
    result = sampleByAxis(pool, slots, { excludeIds: base, rand });
    if (Object.keys(result.shortfall).length > 0) {
      base = [];
      result = sampleByAxis(pool, slots, { rand });
    }
  }

  const picked = result.items.map((question) => question.id);
  // 기록은 "최근 세 판"만 남깁니다. 은행을 다 비울 때까지 기다리면 마지막 몇 판이
  // 남은 문항 몇 개로만 돌아가 그림과 내용이 반복되기 때문입니다.
  const cap = picked.length * 3;
  saveDrawn(mode, { ids: [...base, ...picked].slice(-cap), last: picked }, storage);

  return result.items;
}

export function drawQuiz(mode: "lite" | "deep", options: DrawOptions = {}): QuizScenario[] {
  const pool = mode === "lite" ? LITE_POOL : DEEP_POOL;
  const slots = mode === "lite" ? LITE_SLOTS : deepSlots(options.rand);
  return draw(pool, slots, mode, options);
}

export function drawModeQuestions(mode: "kids" | "mz", options: DrawOptions = {}): ModeQuestion[] {
  const pool = MODE_POOLS[mode];
  const slots = mode === "kids" ? kidsSlots(options.rand) : MZ_SLOTS;
  return draw(pool, slots, mode, options);
}
