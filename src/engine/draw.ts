import type { ModeQuestion, QuizScenario } from "../data/pool/authoring";
import { AXIS_PAIRS } from "../data/pool/authoring";
import type { MbtiPairKey } from "../types/game";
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
 *
 * 2026-12-15 (v3.9.8): 문항이 모드마다 200개로 늘어난 만큼, **한 바퀴를 다 돌 때까지
 * 이미 낸 문항을 다시 내지 않습니다.** 예전에는 기록을 `최근 세 판`(8×3=24개)만 남겨서
 * 네 판째부터 방금 본 문제가 또 나왔습니다. 이제는 풀 전체(200개)를 다 풀 때까지
 * 기록을 그대로 두고, 한 축이 실제로 소진됐을 때만 그 축의 **가장 오래된 문항**부터
 * 다시 씁니다. 네 축이 모두 한 바퀴를 마치면 기록을 비우고 새 바퀴를 시작합니다.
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

/**
 * 모자란 축을 **가장 오래 전에 낸 문항**으로 채웁니다.
 * (그 축의 50문항을 한 바퀴 다 돌았다는 뜻이므로, 새 바퀴의 앞쪽부터 다시 씁니다.)
 */
function fillShortfall<T extends AxisQuestion>(
  pool: readonly T[],
  items: readonly T[],
  shortfall: Partial<Record<MbtiPairKey, number>>,
  drawnIds: readonly string[],
): T[] {
  const used = new Set(items.map((item) => item.id));
  const recency = new Map<string, number>();
  drawnIds.forEach((id, index) => recency.set(id, index));

  const extra: T[] = [];
  for (const pair of AXIS_PAIRS) {
    let need = shortfall[pair] ?? 0;
    if (need <= 0) continue;
    const candidates = pool
      .filter((question) => question.axis === pair && !used.has(question.id))
      .sort((a, b) => (recency.get(a.id) ?? -1) - (recency.get(b.id) ?? -1));
    for (const question of candidates) {
      if (need <= 0) break;
      used.add(question.id);
      extra.push(question);
      need -= 1;
    }
  }
  return extra;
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
  // 한 바퀴(풀 전체)를 다 돌기 전까지는 이미 낸 문항을 그대로 피합니다.
  const base = history.ids;
  const result = sampleByAxis(pool, slots, { excludeIds: base, rand });

  let items = result.items;
  if (Object.keys(result.shortfall).length > 0) {
    const extra = fillShortfall(pool, items, result.shortfall, base);
    items = shuffle([...items, ...extra], rand);
  }

  const picked = items.map((question) => question.id);
  const drawn = new Set(base);
  for (const id of picked) drawn.add(id);
  const lapDone = pool.every((question) => drawn.has(question.id));

  if (lapDone) {
    // 이번 바퀴를 다 풀었습니다 — 다음 판부터 새 바퀴로 돌립니다.
    saveDrawn(mode, { ids: picked, last: picked }, storage);
  } else {
    // 기록은 풀 크기까지만 — 풀보다 길어질 수 없습니다(중복 id 제거).
    const merged: string[] = [];
    const seen = new Set<string>();
    for (const id of [...base, ...picked].reverse()) {
      if (seen.has(id)) continue;
      seen.add(id);
      merged.push(id);
    }
    merged.reverse();
    saveDrawn(mode, { ids: merged.slice(-pool.length), last: picked }, storage);
  }

  return items;
}

export function drawQuiz(mode: "lite" | "deep", options: DrawOptions = {}): QuizScenario[] {
  const pool = mode === "lite" ? LITE_POOL : DEEP_POOL;
  const slots = mode === "lite" ? LITE_SLOTS : deepSlots(options.rand);
  const rand = options.rand ?? Math.random;
  // 한 문항 안에서도 보기 순서를 매번 섞습니다(첫 번째 보기가 늘 같은 쪽이면 답이 보입니다).
  return draw(pool, slots, mode, options).map((question) => ({
    ...question,
    choices: shuffle(question.choices, rand),
  }));
}

export function drawModeQuestions(mode: "kids" | "mz", options: DrawOptions = {}): ModeQuestion[] {
  const pool = MODE_POOLS[mode];
  const slots = mode === "kids" ? kidsSlots(options.rand) : MZ_SLOTS;
  const rand = options.rand ?? Math.random;
  return draw(pool, slots, mode, options).map((question) => ({
    ...question,
    choices: shuffle(question.choices, rand),
  }));
}
