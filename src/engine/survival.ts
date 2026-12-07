import { SURVIVAL_ITEM_BY_ID, resolveItems } from "../data/survival/items";
import { SURVIVAL_MAP_BY_ID, isSurvivalMapId } from "../data/survival/maps";
import { survivalProfile } from "../data/survival/profiles";
import { situationsForMap } from "../data/survival/situations";
import type { MbtiAxis } from "../types/game";
import type {
  SurvivalAxes,
  SurvivalAxisKey,
  SurvivalBreakdown,
  SurvivalEvaluation,
  SurvivalItem,
  SurvivalMap,
  SurvivalMapId,
  SurvivalResult,
  SurvivalRound,
  SurvivalSituation,
} from "../types/survival";
import { computeMbti, type MbtiAnswerLike } from "./scoring";

export const SURVIVAL_ROUNDS = 3;
export const SURVIVAL_ITEM_COUNT = 3;
export const SURVIVAL_MAX_TEXT = 300;

export interface SurvivalSession {
  map: SurvivalMap;
  /** 아이가 고른 물건 3개 */
  items: SurvivalItem[];
  /** 이번 판에 나올 위기 3개 (겹치지 않음) */
  situations: SurvivalSituation[];
  rounds: SurvivalRound[];
}

/** 결정적인 테스트를 위해 난수 생성기를 주입할 수 있게 둡니다. */
export type Rng = () => number;

function shuffle<T>(list: readonly T[], rng: Rng): T[] {
  const array = [...list];
  for (let i = array.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

/**
 * 지역에서 위기 3개를 뽑습니다. 최근에 본 상황은 먼저 피하고, 후보가 모자라면
 * 전체에서 다시 뽑습니다(지역당 14개라 실제로는 거의 항상 피할 수 있어요).
 */
export function pickSituations(
  map: SurvivalMapId,
  options: { recentIds?: readonly string[]; count?: number; rng?: Rng } = {},
): SurvivalSituation[] {
  const count = options.count ?? SURVIVAL_ROUNDS;
  const rng = options.rng ?? Math.random;
  const pool = situationsForMap(map);
  const recent = new Set(options.recentIds ?? []);
  const fresh = pool.filter((situation) => !recent.has(situation.id));
  const source = fresh.length >= count ? fresh : pool;
  return shuffle(source, rng).slice(0, count);
}

export function createSurvivalSession(
  mapId: string,
  itemIds: readonly string[],
  options: { recentIds?: readonly string[]; rng?: Rng } = {},
): SurvivalSession {
  const id: SurvivalMapId = isSurvivalMapId(mapId) ? mapId : "amazon";
  const items = resolveItems(itemIds).slice(0, SURVIVAL_ITEM_COUNT);
  return {
    map: SURVIVAL_MAP_BY_ID[id],
    items,
    situations: pickSituations(id, options),
    rounds: [],
  };
}

export function emptyAxes(): SurvivalAxes {
  return { E_I: 0, S_N: 0, T_F: 0, J_P: 0 };
}

export function clampAxis(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(-3, Math.min(3, Math.round(value)));
}

/** 점수 4축을 정수 -3~+3으로 정리합니다(서버·폴백 공통). */
export function normalizeAxes(raw: Partial<Record<SurvivalAxisKey, unknown>> | null | undefined): SurvivalAxes {
  const axes = emptyAxes();
  if (!raw || typeof raw !== "object") return axes;
  for (const key of Object.keys(axes) as SurvivalAxisKey[]) {
    const value = raw[key];
    if (typeof value === "number") axes[key] = clampAxis(value);
    else if (typeof value === "string" && value.trim() !== "") axes[key] = clampAxis(Number(value));
  }
  return axes;
}

/* ------------------------------------------------------------------ *
 * 규칙 기반 한국어 폴백 (AI가 막혔을 때도 게임이 멈추지 않게)
 * ------------------------------------------------------------------ */

const KEYWORDS: Record<SurvivalAxisKey, { plus: string[]; minus: string[] }> = {
  E_I: {
    plus: ["친구", "함께", "같이", "모여", "모두", "소리", "외쳐", "불러", "도와", "신호", "나눠", "팀", "말해", "물어", "알려"],
    minus: ["혼자", "조용", "스스로", "숨", "기다", "살금", "몰래", "집중", "천천히", "가만히"],
  },
  S_N: {
    plus: ["상상", "마법", "변신", "새로운", "새롭게", "기발", "엉뚱", "요술", "다른 용도", "꾸며", "우주", "비유", "생각해"],
    minus: ["그대로", "원래", "사실", "실제", "붙이", "붙여", "묶", "감아", "던져", "두드", "튼튼", "단단", "잡아", "받쳐"],
  },
  T_F: {
    plus: ["먼저", "순서", "계산", "효율", "확실", "방법", "판단", "정리", "빠르", "빨리", "안전하게"],
    minus: ["걱정", "다칠", "다치", "무서", "친구가", "괜찮", "보호", "위로", "마음", "도와주", "울", "안아", "달래"],
  },
  J_P: {
    plus: ["일단", "바로", "그때", "아무거나", "즉석", "해보", "시도", "되는 대로", "그냥", "우선", "해볼"],
    minus: ["계획", "미리", "준비", "약속", "차례", "순서", "단계", "먼저 확인", "정리해", "살펴"],
  },
};

const AXIS_PRAISE: Record<SurvivalAxisKey, { plus: string; minus: string }> = {
  E_I: {
    plus: "친구들과 힘을 모아 해결하는 마음이 정말 멋져요",
    minus: "혼자서도 차분하게 방법을 찾아내는 힘이 있어요",
  },
  S_N: {
    plus: "머릿속 상상으로 놀라운 새 방법을 만들어 냈어요",
    minus: "눈앞의 물건을 실제로 써서 척척 해내는 센스가 좋아요",
  },
  T_F: {
    plus: "빠르고 확실한 방법을 척척 찾아내는 똑똑함이 보여요",
    minus: "친구가 다치지 않을까 먼저 걱정하는 따뜻한 마음이 보여요",
  },
  J_P: {
    plus: "일단 해 보면서 답을 찾아가는 용감함이 멋져요",
    minus: "미리 준비하고 차근차근 해내는 든든함이 있어요",
  },
};

export function keywordAxes(text: string): SurvivalAxes {
  const lowered = text.toLowerCase();
  const axes = emptyAxes();
  for (const key of Object.keys(axes) as SurvivalAxisKey[]) {
    let plus = 0;
    let minus = 0;
    for (const word of KEYWORDS[key].plus) plus += lowered.split(word.toLowerCase()).length - 1;
    for (const word of KEYWORDS[key].minus) minus += lowered.split(word.toLowerCase()).length - 1;
    axes[key] = clampAxis(plus - minus);
  }
  return axes;
}

export function praiseLine(axes: SurvivalAxes, items: readonly SurvivalItem[]): string {
  const keys = Object.keys(axes) as SurvivalAxisKey[];
  const strongest = keys.reduce((best, key) => (Math.abs(axes[key]) > Math.abs(axes[best]) ? key : best), keys[0]);
  const score = axes[strongest];
  const praise = score >= 0 ? AXIS_PRAISE[strongest].plus : AXIS_PRAISE[strongest].minus;
  const itemName = items[0]?.name;
  if (itemName) return `와, ${itemName}로 멋지게 해결했구나! ${praise}!`;
  return `와, 정말 기발하게 해결했구나! ${praise}!`;
}

/** AI가 막혔을 때 브라우저에서 쓰는 채점 (백엔드 폴백과 같은 규칙). */
export function localEvaluate(input: {
  freeText: string;
  selectedItems: readonly SurvivalItem[];
  usedItems?: readonly SurvivalItem[];
}): SurvivalEvaluation {
  const text = input.freeText.slice(0, SURVIVAL_MAX_TEXT);
  const axes = keywordAxes(text);
  const used = input.usedItems?.length
    ? [...input.usedItems]
    : input.selectedItems.filter((item) => text.includes(item.name));
  return {
    axes,
    reason: praiseLine(axes, used.length ? used : input.selectedItems),
    usedItems: used.map((item) => item.name),
    source: "local",
  };
}

/** 서버 응답·폴백을 화면에서 쓰는 모양으로 정리합니다. */
export function normalizeEvaluation(raw: unknown): SurvivalEvaluation | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const axesRaw = (record.axes ?? record.scores_delta ?? record.scores) as Record<string, unknown> | undefined;
  const axes = normalizeAxes(axesRaw);
  const reason = typeof record.reason === "string" ? record.reason.trim().slice(0, 220) : "";
  const usedRaw = Array.isArray(record.used_items) ? record.used_items : [];
  const usedItems = usedRaw
    .filter((name): name is string => typeof name === "string")
    .map((name) => name.trim())
    .filter(Boolean)
    .slice(0, 10);
  const source = typeof record.source === "string" && record.source ? record.source : "fallback";
  const model = typeof record.model === "string" ? record.model : undefined;
  return { axes, reason, usedItems, source, model };
}

/* ------------------------------------------------------------------ *
 * 결과 만들기
 * ------------------------------------------------------------------ */

function axesToAnswers(rounds: readonly SurvivalRound[]): MbtiAnswerLike[] {
  return rounds.map((round) => {
    const axes = round.evaluation.axes;
    const delta: Partial<Record<MbtiAxis, number>> = {
      E: Math.max(0, axes.E_I),
      I: Math.max(0, -axes.E_I),
      N: Math.max(0, axes.S_N),
      S: Math.max(0, -axes.S_N),
      T: Math.max(0, axes.T_F),
      F: Math.max(0, -axes.T_F),
      P: Math.max(0, axes.J_P),
      J: Math.max(0, -axes.J_P),
    };
    return { choice: { mbtiDelta: delta } };
  });
}

export function totalAxes(rounds: readonly SurvivalRound[]): SurvivalAxes {
  const totals = emptyAxes();
  for (const round of rounds) {
    for (const key of Object.keys(totals) as SurvivalAxisKey[]) totals[key] += round.evaluation.axes[key] ?? 0;
  }
  return totals;
}

const BREAKDOWN_COPY: Record<
  SurvivalAxisKey,
  { plusLetter: MbtiAxis; minusLetter: MbtiAxis; plusLabel: string; minusLabel: string; plusKid: string; minusKid: string }
> = {
  E_I: {
    plusLetter: "E",
    minusLetter: "I",
    plusLabel: "함께",
    minusLabel: "혼자",
    plusKid: "친구들과 함께 힘을 모으는 걸 좋아해요",
    minusKid: "혼자 차분하게 생각하며 해내는 걸 좋아해요",
  },
  S_N: {
    plusLetter: "N",
    minusLetter: "S",
    plusLabel: "상상",
    minusLabel: "실제",
    plusKid: "상상해서 새로운 방법을 만드는 걸 좋아해요",
    minusKid: "눈앞에 있는 것 그대로 써서 해내는 걸 좋아해요",
  },
  T_F: {
    plusLetter: "T",
    minusLetter: "F",
    plusLabel: "방법",
    minusLabel: "마음",
    plusKid: "빠르고 확실한 방법을 먼저 찾아요",
    minusKid: "친구 마음을 먼저 생각해요",
  },
  J_P: {
    plusLetter: "P",
    minusLetter: "J",
    plusLabel: "즉흥",
    minusLabel: "계획",
    plusKid: "일단 해 보면서 답을 찾아가요",
    minusKid: "미리 계획하고 차근차근 해내요",
  },
};

export function buildBreakdown(
  axes: SurvivalAxes,
  winners: Partial<Record<SurvivalAxisKey, MbtiAxis>> = {},
): SurvivalBreakdown[] {
  const keys = Object.keys(BREAKDOWN_COPY) as SurvivalAxisKey[];
  // 네 축 중 가장 크게 기운 축을 가득 찬 막대로 두고 나머지를 비율로 보여 줍니다.
  const maxAbs = Math.max(1, ...keys.map((key) => Math.abs(axes[key])));
  return keys.map((key) => {
    const copy = BREAKDOWN_COPY[key];
    const score = axes[key];
    const plus = Math.max(0, score);
    const minus = Math.max(0, -score);
    // 결과 코드(computeMbti)의 승자와 반드시 같은 글자를 보여 줍니다.
    const letter = winners[key] ?? (score > 0 ? copy.plusLetter : copy.minusLetter);
    const plusWins = letter === copy.plusLetter;
    const plusPercent = Math.round(50 + (score / maxAbs) * 50);
    return {
      key,
      plusLetter: copy.plusLetter,
      minusLetter: copy.minusLetter,
      plus,
      minus,
      letter,
      plusLabel: copy.plusLabel,
      minusLabel: copy.minusLabel,
      plusPercent: Math.max(0, Math.min(100, plusPercent)),
      // 0점이어도 결과 글자 쪽에 아주 작은 막대를 남겨, 빈 그래프로 보이지 않게 한다.
      strength: Math.max(6, Math.round((Math.abs(score) / maxAbs) * 50)),
      kidLine: plusWins ? copy.plusKid : copy.minusKid,
    };
  });
}

const PAIR_TO_AXIS: Record<string, SurvivalAxisKey> = {
  EI: "E_I",
  SN: "S_N",
  TF: "T_F",
  JP: "J_P",
};

export function buildSurvivalResult(rounds: readonly SurvivalRound[]): SurvivalResult {
  const axes = totalAxes(rounds);
  const score = computeMbti(axesToAnswers(rounds));
  const winners: Partial<Record<SurvivalAxisKey, MbtiAxis>> = {};
  for (const pair of score.breakdown) {
    const key = PAIR_TO_AXIS[pair.pair];
    if (key) winners[key] = pair.winner;
  }
  const usedMap = new Map<string, SurvivalItem>();
  for (const round of rounds) {
    for (const item of round.usedItems) usedMap.set(item.id, item);
  }
  return {
    mbti: score.mbti,
    axes,
    breakdown: buildBreakdown(axes, winners),
    profile: survivalProfile(score.mbti),
    usedItems: [...usedMap.values()],
    highlights: rounds.map((round) => ({
      situation: round.situation.text,
      items: round.usedItems,
      text: round.freeText,
      praise: round.evaluation.reason,
    })),
  };
}

/* ------------------------------------------------------------------ *
 * 기록 / 유틸
 * ------------------------------------------------------------------ */

/** 최근 본 위기를 브라우저에만 남겨 다음 판에서 피합니다(서버로 보내지 않음). */
export function mergeRecentIds(recent: readonly string[], drawn: readonly string[], keep = 24): string[] {
  const merged: string[] = [];
  for (const id of [...recent, ...drawn]) {
    if (id && !merged.includes(id)) merged.push(id);
  }
  return merged.slice(-keep);
}

export function itemById(id: string): SurvivalItem | undefined {
  return SURVIVAL_ITEM_BY_ID[id];
}

export function coordinateLabel(items: readonly SurvivalItem[]): string {
  return items.map((item) => `${item.name} ${item.note}`).join(" · ");
}
