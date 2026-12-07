import type { MbtiPairKey } from "../types/game";
import { AXIS_PAIRS } from "../data/pool/authoring";

/**
 * 축 균형 랜덤 출제기 (Stratified Random Sampler).
 *
 * 문제 은행이 커지면 그냥 무작위로 뽑을 때 한 축(예: EI)만 잔뜩 나와 결과가
 * 기울 수 있습니다. 그래서 축마다 필요한 문항 수를 먼저 정하고(층화), 그 안에서
 * 무작위로 고른 뒤, 마지막에 순서를 섞습니다.
 *
 *  - `excludeIds`: 최근에 이미 낸 문항. 새 문항이 남아 있으면 먼저 피합니다.
 *  - `uniqueScenes`: 같은 그림이 한 판에 두 번 나오지 않도록, 다른 축의 후보와
 *    장면이 겹치는 문항은 뒤로 미룹니다(남는 문항이 없으면 그대로 씁니다).
 */

export type AxisSlots = Record<MbtiPairKey, number>;

export interface AxisQuestion {
  id: string;
  axis: MbtiPairKey;
  scene: string;
}

export interface SampleOptions {
  excludeIds?: Iterable<string>;
  rand?: () => number;
  uniqueScenes?: boolean;
}

export interface SampleResult<T> {
  items: T[];
  /** 채우지 못한 축과 부족한 수 (풀이 소진 신호) */
  shortfall: Partial<Record<MbtiPairKey, number>>;
}

export function shuffle<T>(items: readonly T[], rand: () => number = Math.random): T[] {
  const out = [...items];
  for (let index = out.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(rand() * (index + 1));
    const value = out[index];
    out[index] = out[swap];
    out[swap] = value;
  }
  return out;
}

export function totalSlots(slots: AxisSlots): number {
  return AXIS_PAIRS.reduce((sum, pair) => sum + slots[pair], 0);
}

export function countByScene<T extends AxisQuestion>(items: readonly T[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const item of items) counts.set(item.scene, (counts.get(item.scene) ?? 0) + 1);
  return counts;
}

export function sampleByAxis<T extends AxisQuestion>(
  pool: readonly T[],
  slots: AxisSlots,
  options: SampleOptions = {},
): SampleResult<T> {
  const rand = options.rand ?? Math.random;
  const excluded = new Set(options.excludeIds ?? []);
  const uniqueScenes = options.uniqueScenes ?? true;

  const pool2 = pool.filter((question) => !excluded.has(question.id));
  const sceneCounts = countByScene(pool2);

  // 장면이 흔한 문항부터 고르면 뒤에서 그림이 겹칩니다. 그래서 장면이 드문 문항을
  // 먼저 놓고, 같은 장면은 한 번만 쓰는 방식으로 전체를 한 번에 채웁니다.
  const rareFirst = shuffle(pool2, rand).sort(
    (a, b) => (sceneCounts.get(a.scene) ?? 0) - (sceneCounts.get(b.scene) ?? 0),
  );

  const left: Record<MbtiPairKey, number> = { ...slots };
  const usedScenes = new Set<string>();
  const picked: T[] = [];
  const chosen = new Set<string>();
  const shortfall: Partial<Record<MbtiPairKey, number>> = {};

  const take = (question: T) => {
    left[question.axis] -= 1;
    usedScenes.add(question.scene);
    chosen.add(question.id);
    picked.push(question);
  };

  if (uniqueScenes) {
    for (const question of rareFirst) {
      if (left[question.axis] <= 0) continue;
      if (usedScenes.has(question.scene)) continue;
      take(question);
    }
  }

  // 그림이 겹치더라도 축 배분을 먼저 채웁니다.
  for (const question of rareFirst) {
    if (AXIS_PAIRS.every((pair) => left[pair] <= 0)) break;
    if (left[question.axis] <= 0) continue;
    if (chosen.has(question.id)) continue;
    take(question);
  }

  for (const pair of AXIS_PAIRS) {
    if (left[pair] > 0) shortfall[pair] = left[pair];
  }

  // 축별로 뭉쳐 나오지 않도록 최종 순서를 다시 섞습니다.
  return { items: shuffle(picked, rand), shortfall };
}
