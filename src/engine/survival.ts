import { SURVIVAL_ITEM_BY_ID, resolveItems } from "../data/survival/items";
import { SURVIVAL_MAP_BY_ID, isSurvivalMapId } from "../data/survival/maps";
import { survivalProfile } from "../data/survival/profiles";
import { situationsForMap } from "../data/survival/situations";
import type { MbtiAxis } from "../types/game";
import type {
  SurvivalAnalysis,
  SurvivalAxes,
  SurvivalAxisKey,
  SurvivalBreakdown,
  SurvivalItem,
  SurvivalMap,
  SurvivalMapId,
  SurvivalResult,
  SurvivalRound,
  SurvivalSituation,
} from "../types/survival";
import { computeMbti } from "./scoring";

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
 * 지역에서 위기 3개를 뽑습니다 (v3.9.9 — 지역당 50개 풀).
 *
 * 2026-12-15 요청: *"50개를 다 만나기 전까진 중복 출제되지 않게"*. 그래서 두 겹으로 막습니다.
 *  1. 최근에 본 id(`recentIds`)는 **먼저** 빼고 남은 것 중에서 뽑습니다.
 *  2. 남은 것이 3개보다 적으면(풀을 거의 다 본 상태) 가장 오래전에 본 것부터 채웁니다 —
 *     즉 50개를 모두 만나기 전에는 같은 위기가 다시 나오지 않습니다.
 */
export function pickSituations(
  map: SurvivalMapId,
  options: { recentIds?: readonly string[]; count?: number; rng?: Rng } = {},
): SurvivalSituation[] {
  const count = options.count ?? SURVIVAL_ROUNDS;
  const rng = options.rng ?? Math.random;
  const pool = situationsForMap(map);
  const recent = options.recentIds ?? [];
  const seen = new Set(recent);
  const fresh = pool.filter((situation) => !seen.has(situation.id));
  if (fresh.length >= count) return shuffle(fresh, rng).slice(0, count);
  // 풀을 거의 다 봤다 — 아직 안 본 것을 앞에 두고, 오래전에 본 것(배열 앞쪽)을 뒤에 채웁니다.
  const order = new Map(recent.map((id, index) => [id, index]));
  const old = pool
    .filter((situation) => seen.has(situation.id))
    .sort((left, right) => (order.get(left.id) ?? 0) - (order.get(right.id) ?? 0));
  return [...shuffle(fresh, rng), ...old].slice(0, count);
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
    minus: ["걱정", "다칠", "다치", "무서", "친구가", "괜찮", "보호", "위로", "마음", "도와주", "울었", "울고", "울어", "안아", "달래"],
  },
  J_P: {
    plus: ["일단", "바로", "그때", "아무거나", "즉석", "해보", "시도", "되는 대로", "그냥", "우선", "해볼"],
    minus: ["계획", "미리", "준비", "약속", "차례", "순서", "단계", "먼저 확인", "정리해", "살펴"],
  },
};

const AXIS_KEYS: readonly SurvivalAxisKey[] = ["E_I", "S_N", "T_F", "J_P"];

export function keywordAxes(text: string): SurvivalAxes {
  const lowered = text.toLowerCase();
  const axes = emptyAxes();
  for (const key of AXIS_KEYS) {
    let plus = 0;
    let minus = 0;
    for (const word of KEYWORDS[key].plus) plus += lowered.split(word.toLowerCase()).length - 1;
    for (const word of KEYWORDS[key].minus) minus += lowered.split(word.toLowerCase()).length - 1;
    axes[key] = clampAxis(plus - minus);
  }
  return axes;
}

/* ------------------------------------------------------------------ *
 * 세 라운드 종합 분석 (규칙 폴백 — 서버 규칙과 같은 문장)
 * ------------------------------------------------------------------ */

const DEFAULT_AXIS_LETTER: Record<SurvivalAxisKey, string> = { E_I: "I", S_N: "N", T_F: "T", J_P: "J" };

const SESSION_LABELS: Record<SurvivalAxisKey, { plus: string; minus: string }> = {
  E_I: { plus: "친구와 함께", minus: "혼자 조용히" },
  S_N: { plus: "새롭게 상상해서", minus: "있는 그대로 실제로" },
  T_F: { plus: "빠르고 확실한 방법", minus: "친구 마음을 먼저" },
  J_P: { plus: "일단 해 보기", minus: "미리 계획하기" },
};

const AXIS_NAMES: Record<SurvivalAxisKey, string> = {
  E_I: "함께/혼자",
  S_N: "상상/실제",
  T_F: "방법/마음",
  J_P: "즉흥/계획",
};

const EVIDENCE_TRAIT: Record<SurvivalAxisKey, { plus: string; minus: string }> = {
  E_I: {
    plus: "친구에게 알리거나 함께 해결하려는 쪽이 드러나요",
    minus: "혼자 조용히 처리하는 쪽이 드러나요",
  },
  S_N: {
    plus: "물건을 원래 쓰임과 다른 용도로 바꿔 생각했어요",
    minus: "물건을 원래 쓰는 방식 그대로 썼어요",
  },
  T_F: {
    plus: "방법과 순서를 먼저 따졌어요",
    minus: "다칠 사람이나 친구 마음을 먼저 살폈어요",
  },
  J_P: {
    plus: "계획보다 그때그때 해 보는 쪽이었어요",
    minus: "미리 준비하거나 순서를 정하는 쪽이었어요",
  },
};

const WEAKNESS_BY_AXIS: Record<SurvivalAxisKey, string> = {
  E_I: "친구에게 알리거나 같이 하자는 말은 이번 세 라운드에 없었어요.",
  S_N: "물건을 다른 용도로 바꿔 보는 시도는 이번 세 라운드에 없었어요.",
  T_F: "다칠 수 있는 사람이나 친구 마음을 살피는 부분은 이번 답에 빠졌어요.",
  J_P: "미리 준비하거나 순서를 정해 두는 부분은 이번 답에 빠졌어요.",
};

const IMPROVEMENT_BY_AXIS: Record<SurvivalAxisKey, string> = {
  E_I: "다음에는 해결하기 전에 친구에게 한 번 알리고, 같이 방법을 정해 보면 좋겠어요.",
  S_N: "다음에는 물건을 원래 쓰임이 아닌 다른 용도로 한 번 바꿔 써 보세요.",
  T_F: "다음에는 해결한 뒤에 다친 사람이 없는지, 친구 기분은 어떤지 한 번만 더 확인해 보세요.",
  J_P: "다음에는 물건을 쓰기 전에 할 일을 순서대로 한 줄 적어 두고 시작해 보세요.",
};

const EXPECTATION_BY_AXIS: Record<SurvivalAxisKey, { plus: string; minus: string }> = {
  E_I: {
    plus: "여러 사람을 움직여 판을 키우는 힘이 있어요. 친구들과 함께 풀어야 하는 문제에서 강해요.",
    minus: "혼자 집중해서 끝까지 파고드는 힘이 있어요. 차분히 오래 생각해야 하는 문제에서 강해요.",
  },
  S_N: {
    plus: "물건을 새롭게 바라보는 힘이 있어요. 정답이 없는 문제에서 강해요.",
    minus: "눈앞의 물건을 정확하게 쓰는 힘이 있어요. 실제로 손을 움직여야 하는 문제에서 강해요.",
  },
  T_F: {
    plus: "빠르게 핵심을 골라내는 힘이 있어요. 시간이 모자란 상황에서 강해요.",
    minus: "사람을 먼저 살피는 힘이 있어요. 여럿이 함께하는 일에서 신뢰를 얻어요.",
  },
  J_P: {
    plus: "일단 부딪혀 보는 힘이 있어요. 갑자기 생긴 일에 빠르게 적응해요.",
    minus: "미리 준비해 두는 힘이 있어요. 단계가 많은 일을 안정적으로 끝내요.",
  },
};

const SHORT_QUOTE_LIMIT = 44;

function hasBatchim(word: string): boolean {
  if (!word) return false;
  const last = word[word.length - 1];
  const code = last.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0;
  if (last >= "0" && last <= "9") return "013678".includes(last);
  return false;
}

/** 받침에 맞춰 조사를 붙입니다. 예: josa("손거울", "을", "를") → "손거울을" */
export function josa(word: string, withBatchim: string, without: string): string {
  return word + (hasBatchim(word) ? withBatchim : without);
}

/** '으로/로' — ㄹ 받침과 받침 없음은 '로'. */
export function roParticle(word: string): string {
  if (!word) return word;
  const last = word[word.length - 1];
  const code = last.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) {
    const jong = (code - 0xac00) % 28;
    return word + (jong === 0 || jong === 8 ? "로" : "으로");
  }
  return word + "로";
}

function letterOf(key: SurvivalAxisKey, score: number): string {
  if (score > 0) return plusLetterOf(key);
  if (score < 0) return minusLetterOf(key);
  return DEFAULT_AXIS_LETTER[key];
}

const PLUS_LETTER: Record<SurvivalAxisKey, string> = { E_I: "E", S_N: "N", T_F: "T", J_P: "P" };
const MINUS_LETTER: Record<SurvivalAxisKey, string> = { E_I: "I", S_N: "S", T_F: "F", J_P: "J" };

function plusLetterOf(key: SurvivalAxisKey): string {
  return PLUS_LETTER[key];
}

function minusLetterOf(key: SurvivalAxisKey): string {
  return MINUS_LETTER[key];
}

function shortQuote(text: string, limit = SHORT_QUOTE_LIMIT): string {
  const cleaned = text.replace(/\s+/g, " ").trim().slice(0, limit + 1);
  return cleaned.length <= limit ? cleaned : `${cleaned.slice(0, limit).trimEnd()}…`;
}

function mentionedItems(text: string, selected: readonly SurvivalItem[]): string[] {
  const found: string[] = [];
  for (const item of selected) {
    if (item.name && text.includes(item.name) && !found.includes(item.name)) found.push(item.name);
  }
  return found;
}

function roundUsed(round: SurvivalRound, selected: readonly SurvivalItem[]): string[] {
  if (round.usedItems.length) return round.usedItems.map((item) => item.name);
  return mentionedItems(round.freeText, selected);
}

function sessionAxes(rounds: readonly SurvivalRound[]): SurvivalAxes {
  const totals = emptyAxes();
  for (const round of rounds) {
    const scores = keywordAxes(round.freeText);
    for (const key of AXIS_KEYS) totals[key] += scores[key];
  }
  for (const key of AXIS_KEYS) totals[key] = clampAxis(totals[key]);
  return totals;
}

function strongestAxis(axes: SurvivalAxes): SurvivalAxisKey {
  return AXIS_KEYS.reduce((best, key) => (Math.abs(axes[key]) > Math.abs(axes[best]) ? key : best), AXIS_KEYS[0]);
}

function weakestAxis(axes: SurvivalAxes): SurvivalAxisKey {
  return AXIS_KEYS.reduce((worst, key) => (Math.abs(axes[key]) < Math.abs(axes[worst]) ? key : worst), AXIS_KEYS[0]);
}

function bestRoundFor(axis: SurvivalAxisKey, letter: string, rounds: readonly SurvivalRound[]): { index: number; value: number } {
  let bestIndex = -1;
  let bestValue = 0;
  rounds.forEach((round, index) => {
    const score = keywordAxes(round.freeText)[axis];
    const contribution = letter === plusLetterOf(axis) ? score : -score;
    if (contribution > bestValue) {
      bestIndex = index;
      bestValue = contribution;
    }
  });
  return { index: bestIndex, value: bestValue };
}

function axisEvidenceLine(
  axis: SurvivalAxisKey,
  score: number,
  rounds: readonly SurvivalRound[],
  selected: readonly SurvivalItem[],
): string {
  const letter = letterOf(axis, score);
  const { index } = bestRoundFor(axis, letter, rounds);
  if (index < 0) {
    return `${AXIS_NAMES[axis]} 축은 세 라운드 모두 뚜렷한 말이 없어서 ${letter} 쪽으로 아주 약하게 잡았어요.`;
  }
  const round = rounds[index];
  const quote = shortQuote(round.freeText);
  const used = roundUsed(round, selected);
  const trait = letter === plusLetterOf(axis) ? EVIDENCE_TRAIT[axis].plus : EVIDENCE_TRAIT[axis].minus;
  if (used.length) {
    return `${index + 1}라운드에서 '${quote}'라고 했어요. ${josa(used[0], "을", "를")} 쓴 이 답에서 ${trait}.`;
  }
  return `${index + 1}라운드에서 '${quote}'라고 했어요. 이 답에서 ${trait}.`;
}

function sessionSummary(axes: SurvivalAxes, rounds: readonly SurvivalRound[], selected: readonly SurvivalItem[]): string {
  const strongest = strongestAxis(axes);
  const letter = letterOf(strongest, axes[strongest]);
  const label = letter === plusLetterOf(strongest) ? SESSION_LABELS[strongest].plus : SESSION_LABELS[strongest].minus;
  const sentences = [`세 라운드를 모아 보면 '${label}' 쪽으로 기울었어요.`];

  let busiest = 0;
  let busiestScore = -1;
  rounds.forEach((round, index) => {
    const total = AXIS_KEYS.reduce((sum, key) => sum + Math.abs(keywordAxes(round.freeText)[key]), 0);
    if (total > busiestScore) {
      busiest = index;
      busiestScore = total;
    }
  });
  const entry = rounds[busiest];
  if (entry) {
    const used = roundUsed(entry, selected);
    const quote = shortQuote(entry.freeText);
    if (used.length) sentences.push(`${busiest + 1}라운드에서는 ${roParticle(used[0])} '${quote}'라고 했어요.`);
    else sentences.push(`${busiest + 1}라운드에서는 '${quote}'라고 했어요.`);
  }

  const weakest = weakestAxis(axes);
  if (Math.abs(axes[weakest]) <= 1 && weakest !== strongest) {
    const weakLetter = letterOf(weakest, axes[weakest]);
    const weakLabel = weakLetter === plusLetterOf(weakest) ? SESSION_LABELS[weakest].plus : SESSION_LABELS[weakest].minus;
    sentences.push(`다만 '${weakLabel}' 쪽 말은 거의 나오지 않았어요.`);
  } else {
    sentences.push("세 라운드 모두 비슷한 방식으로 위기를 풀었어요.");
  }
  return sentences.join(" ");
}

function itemReview(rounds: readonly SurvivalRound[], selected: readonly SurvivalItem[]): string {
  const picked = selected.map((item) => item.name);
  const parts = [`가방에는 ${picked.length ? picked.join(", ") : "(기록 없음)"} 세 가지를 넣었어요.`];
  const usedAny: string[] = [];
  const roundBits: string[] = [];
  rounds.forEach((round, index) => {
    const used = roundUsed(round, selected);
    for (const name of used) if (!usedAny.includes(name)) usedAny.push(name);
    if (used.length) roundBits.push(`${index + 1}라운드는 ${used.map(roParticle).join(", ")}`);
    else roundBits.push(`${index + 1}라운드는 쓴 물건 없이`);
  });
  if (roundBits.length) parts.push(`${roundBits.join(", ")} 해결했어요.`);
  const unused = picked.filter((name) => !usedAny.includes(name));
  if (unused.length) parts.push(`${unused.map((name) => josa(name, "은", "는")).join(", ")} 이번에는 쓰지 않았어요.`);
  else if (picked.length) parts.push("세 물건을 모두 한 번 이상 써 봤어요.");
  return parts.join(" ");
}

/** 세 라운드만 보고 만드는 규칙 기반 종합 분석 (AI 실패 시 화면 폴백). */
export function analyseSessionLocally(
  rounds: readonly SurvivalRound[],
  selectedItems: readonly SurvivalItem[],
): SurvivalAnalysis {
  const axes = sessionAxes(rounds);
  const strongest = strongestAxis(axes);
  const strongestLetter = letterOf(strongest, axes[strongest]);
  const weakest = weakestAxis(axes);
  return {
    axes,
    summary: sessionSummary(axes, rounds, selectedItems),
    axisEvidence: {
      E_I: axisEvidenceLine("E_I", axes.E_I, rounds, selectedItems),
      S_N: axisEvidenceLine("S_N", axes.S_N, rounds, selectedItems),
      T_F: axisEvidenceLine("T_F", axes.T_F, rounds, selectedItems),
      J_P: axisEvidenceLine("J_P", axes.J_P, rounds, selectedItems),
    },
    weaknesses: WEAKNESS_BY_AXIS[weakest],
    improvements: IMPROVEMENT_BY_AXIS[weakest],
    expectations:
      strongestLetter === plusLetterOf(strongest)
        ? EXPECTATION_BY_AXIS[strongest].plus
        : EXPECTATION_BY_AXIS[strongest].minus,
    itemReview: itemReview(rounds, selectedItems),
    source: "local",
  };
}

/* ------------------------------------------------------------------ *
 * 서버 응답 정리
 * ------------------------------------------------------------------ */

function textOr(value: unknown, fallback: string, limit = 300): string {
  if (typeof value !== "string") return fallback;
  const cleaned = value.replace(/\s+/g, " ").trim().slice(0, limit);
  return cleaned || fallback;
}

/**
 * `/evaluate-session` 응답을 화면 모양으로 정리합니다.
 * 서버가 빠뜨린 항목은 규칙 기반 폴백 문장으로 채워 여섯 항목을 항상 갖춥니다.
 */
export function normalizeAnalysis(raw: unknown, fallback: SurvivalAnalysis): SurvivalAnalysis {
  if (!raw || typeof raw !== "object") return fallback;
  const record = raw as Record<string, unknown>;
  const axesRaw = (record.axes ?? record.scores_delta ?? record.scores) as Record<string, unknown> | undefined;
  const axes = axesRaw && typeof axesRaw === "object" ? normalizeAxes(axesRaw) : fallback.axes;

  const evidenceRaw = record.axis_evidence;
  const evidence: Record<SurvivalAxisKey, string> = { ...fallback.axisEvidence };
  if (evidenceRaw && typeof evidenceRaw === "object") {
    for (const key of AXIS_KEYS) {
      const value = (evidenceRaw as Record<string, unknown>)[key];
      if (typeof value === "string" && value.trim()) evidence[key] = value.replace(/\s+/g, " ").trim().slice(0, 220);
    }
  }

  const source = typeof record.source === "string" && record.source ? record.source : fallback.source;
  const model = typeof record.model === "string" ? record.model : fallback.model;
  return {
    axes,
    summary: textOr(record.summary, fallback.summary),
    axisEvidence: evidence,
    weaknesses: textOr(record.weaknesses, fallback.weaknesses),
    improvements: textOr(record.improvements, fallback.improvements),
    expectations: textOr(record.expectations, fallback.expectations),
    itemReview: textOr(record.item_review ?? record.itemReview, fallback.itemReview),
    source,
    model,
  };
}

/* ------------------------------------------------------------------ *
 * 결과 만들기
 * ------------------------------------------------------------------ */

function axesToDelta(axes: SurvivalAxes): Partial<Record<MbtiAxis, number>> {
  return {
    E: Math.max(0, axes.E_I),
    I: Math.max(0, -axes.E_I),
    N: Math.max(0, axes.S_N),
    S: Math.max(0, -axes.S_N),
    T: Math.max(0, axes.T_F),
    F: Math.max(0, -axes.T_F),
    P: Math.max(0, axes.J_P),
    J: Math.max(0, -axes.J_P),
  };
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
      // 0점이면 결과 글자는 기본값으로 정해지지만, 아이에게 단정하지 않는다.
      kidLine: score === 0 ? "이번 세 라운드에서는 어느 쪽도 뚜렷하지 않았어요" : plusWins ? copy.plusKid : copy.minusKid,
    };
  });
}

const PAIR_TO_AXIS: Record<string, SurvivalAxisKey> = {
  EI: "E_I",
  SN: "S_N",
  TF: "T_F",
  JP: "J_P",
};

export function buildSurvivalResult(
  rounds: readonly SurvivalRound[],
  analysis: SurvivalAnalysis = analyseSessionLocally(rounds, []),
): SurvivalResult {
  const axes = analysis.axes;
  const score = computeMbti([{ choice: { mbtiDelta: axesToDelta(axes) } }]);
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
    })),
    analysis,
  };
}

/* ------------------------------------------------------------------ *
 * 기록 / 유틸
 * ------------------------------------------------------------------ */

/** 최근 본 위기를 브라우저에만 남겨 다음 판에서 피합니다(서버로 보내지 않음).
 *
 * v3.9.9 — 지역당 50개 풀이므로 **47개(50-3)까지** 남깁니다. 그러면 다음 판의 3개는
 * 반드시 아직 안 본 위기에서 나오고, 50개를 모두 만난 뒤에야 처음 것이 다시 나옵니다.
 */
export const RECENT_SITUATION_KEEP = 47;

export function mergeRecentIds(
  recent: readonly string[],
  drawn: readonly string[],
  keep = RECENT_SITUATION_KEEP,
): string[] {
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
