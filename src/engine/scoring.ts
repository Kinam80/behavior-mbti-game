import { DEEP_CODE_INFO, DEEP_CODES } from "../data/deepCodes";
import { getMbtiProfile } from "../data/mbtiProfiles";
import type {
  AnswerLog,
  DeepCode,
  DeepCodeResult,
  GameResult,
  MbtiAxis,
  MbtiPairKey,
  StageLevel,
} from "../types/game";

export type { MbtiPairKey };

/* ------------------------------------------------------------------ *
 * MBTI
 * ------------------------------------------------------------------ */

export const MBTI_PAIRS: ReadonlyArray<{
  pair: MbtiPairKey;
  left: MbtiAxis;
  right: MbtiAxis;
  leftLabel: string;
  rightLabel: string;
}> = [
  { pair: "EI", left: "E", right: "I", leftLabel: "외향", rightLabel: "내향" },
  { pair: "SN", left: "S", right: "N", leftLabel: "현실", rightLabel: "직관" },
  { pair: "TF", left: "T", right: "F", leftLabel: "사고", rightLabel: "감정" },
  { pair: "JP", left: "J", right: "P", leftLabel: "계획", rightLabel: "유연" },
];

/** 어떤 선택도 해당 축을 건드리지 않았을 때만 쓰는 마지막 기본값 */
export const DEFAULT_AXIS_LETTER: Record<MbtiPairKey, MbtiAxis> = {
  EI: "I",
  SN: "N",
  TF: "T",
  JP: "J",
};

export type TieBreakKind = "score" | "last-choice" | "default";

export interface MbtiAxisBreakdown {
  pair: MbtiPairKey;
  left: MbtiAxis;
  right: MbtiAxis;
  leftLabel: string;
  rightLabel: string;
  leftScore: number;
  rightScore: number;
  winner: MbtiAxis;
  /** 승자 쪽 비율 (50~100) */
  winnerPercent: number;
  /** 동점 처리 방식: 점수 우위 / 직전 선택 가중치 / 기본값 */
  tieBreak: TieBreakKind;
}

export interface MbtiScore {
  mbti: string;
  breakdown: MbtiAxisBreakdown[];
}

/**
 * MBTI 축 계산에 필요한 최소 모양.
 * 정밀 테스트(AnswerLog)와 어린이·MZ 테스트(ModeAnswer)가 같은 계산기를 쓰도록
 * 선택지의 mbtiDelta 만 요구합니다.
 */
export interface MbtiAnswerLike {
  choice: { mbtiDelta: Partial<Record<MbtiAxis, number>> };
}

export function scoreAxes(answers: readonly MbtiAnswerLike[]): Record<MbtiAxis, number> {
  const totals: Record<MbtiAxis, number> = {
    E: 0,
    I: 0,
    S: 0,
    N: 0,
    T: 0,
    F: 0,
    J: 0,
    P: 0,
  };
  for (const answer of answers) {
    for (const [axis, value] of Object.entries(answer.choice.mbtiDelta)) {
      totals[axis as MbtiAxis] += value ?? 0;
    }
  }
  return totals;
}

function resolvePair(
  pair: (typeof MBTI_PAIRS)[number],
  totals: Record<MbtiAxis, number>,
  answers: readonly MbtiAnswerLike[],
): { winner: MbtiAxis; tieBreak: TieBreakKind } {
  const leftScore = totals[pair.left];
  const rightScore = totals[pair.right];
  if (leftScore !== rightScore) {
    return { winner: leftScore > rightScore ? pair.left : pair.right, tieBreak: "score" };
  }
  // 동점 1차: 가장 최근 선택 중 이 축을 실제로 움직인 선택의 방향
  for (let i = answers.length - 1; i >= 0; i -= 1) {
    const delta = answers[i].choice.mbtiDelta;
    const leftDelta = delta[pair.left] ?? 0;
    const rightDelta = delta[pair.right] ?? 0;
    if (leftDelta !== rightDelta) {
      return {
        winner: leftDelta > rightDelta ? pair.left : pair.right,
        tieBreak: "last-choice",
      };
    }
  }
  // 동점 2차: 결정적 기본값
  return { winner: DEFAULT_AXIS_LETTER[pair.pair], tieBreak: "default" };
}

export function computeMbti(answers: readonly MbtiAnswerLike[]): MbtiScore {
  const totals = scoreAxes(answers);
  const breakdown = MBTI_PAIRS.map((pair) => {
    const leftScore = totals[pair.left];
    const rightScore = totals[pair.right];
    const { winner, tieBreak } = resolvePair(pair, totals, answers);
    const sum = leftScore + rightScore;
    const rawPercent = sum === 0 ? 50 : Math.round((Math.max(leftScore, rightScore) / sum) * 100);
    return {
      pair: pair.pair,
      left: pair.left,
      right: pair.right,
      leftLabel: pair.leftLabel,
      rightLabel: pair.rightLabel,
      leftScore,
      rightScore,
      winner,
      winnerPercent: Math.min(100, Math.max(50, rawPercent)),
      tieBreak,
    } satisfies MbtiAxisBreakdown;
  });

  return {
    mbti: breakdown.map((axis) => axis.winner).join(""),
    breakdown,
  };
}

/* ------------------------------------------------------------------ *
 * 심층 코드 (LG / UT / ST / AN)
 * ------------------------------------------------------------------ */

/** 이 값 이상을 준 선택을 "그 결에 확실히 기울어진 선택"으로 보고 일관성 보너스를 줍니다. */
export const ALIGNED_DELTA_THRESHOLD = 2;

/** 일관된 선택 1회당 더해지는 보너스 점수 */
export const CONSISTENCY_BONUS_PER_ALIGNED = 1;

/**
 * 정규화 점수(0~100) → 1~5단계.
 * 경계값은 시나리오 15개를 기준으로 분포를 맞춰 조정했습니다. (scoring.test.ts 참고)
 */
export const STAGE_THRESHOLDS = [18, 36, 55, 74] as const;

export function stageFromNormalized(normalized: number): StageLevel {
  if (normalized >= STAGE_THRESHOLDS[3]) return 5;
  if (normalized >= STAGE_THRESHOLDS[2]) return 4;
  if (normalized >= STAGE_THRESHOLDS[1]) return 3;
  if (normalized >= STAGE_THRESHOLDS[0]) return 2;
  return 1;
}

export interface DeepScoreDetail {
  code: DeepCode;
  /** 선택에서 쌓인 원점수 */
  rawScore: number;
  /** 그 결에 확실히 기울어진 선택의 수 */
  alignedCount: number;
  /** 선택 일관성 보너스 */
  consistencyBonus: number;
  /** 이번 플레이에서 그 코드가 받을 수 있었던 최대치 */
  maxTotal: number;
  /** 0~100 정규화 점수 */
  normalized: number;
  stage: StageLevel;
}

/**
 * 심층 코드 점수 계산.
 * - 원점수: deepDelta 누적
 * - 일관성 보너스: ALIGNED_DELTA_THRESHOLD 이상을 준 선택마다 CONSISTENCY_BONUS_PER_ALIGNED
 * - 정규화: 실제 답한 상황들에서 그 코드가 얻을 수 있었던 최대치 대비 비율
 */
export function computeDeepScores(answers: AnswerLog[]): DeepScoreDetail[] {
  const details = DEEP_CODES.map((code) => {
    let rawScore = 0;
    let alignedCount = 0;
    let maxRaw = 0;

    for (const answer of answers) {
      const delta = answer.choice.deepDelta[code] ?? 0;
      rawScore += delta;
      if (delta >= ALIGNED_DELTA_THRESHOLD) alignedCount += 1;
      const best = Math.max(...answer.scenario.choices.map((choice) => choice.deepDelta[code] ?? 0));
      maxRaw += best;
    }

    const consistencyBonus = alignedCount * CONSISTENCY_BONUS_PER_ALIGNED;
    const maxTotal = maxRaw + answers.length * CONSISTENCY_BONUS_PER_ALIGNED;
    const total = rawScore + consistencyBonus;
    const normalized = maxTotal === 0 ? 0 : Math.min(100, Math.round((total / maxTotal) * 100));

    return {
      code,
      rawScore,
      alignedCount,
      consistencyBonus,
      maxTotal,
      normalized,
      stage: stageFromNormalized(normalized),
    } satisfies DeepScoreDetail;
  });

  return details.sort(
    (a, b) =>
      b.stage - a.stage ||
      b.normalized - a.normalized ||
      b.rawScore - a.rawScore ||
      DEEP_CODES.indexOf(a.code) - DEEP_CODES.indexOf(b.code),
  );
}

export function computeDeepResults(answers: AnswerLog[]): DeepCodeResult[] {
  return computeDeepScores(answers).map((detail) => {
    const info = DEEP_CODE_INFO[detail.code];
    return {
      code: detail.code,
      nameKo: info.nameKo,
      rawScore: detail.rawScore,
      stage: detail.stage,
      summary: `${info.description} ${info.stageNotes[detail.stage]}`,
    } satisfies DeepCodeResult;
  });
}

/* ------------------------------------------------------------------ *
 * 행동 근거 추출
 * ------------------------------------------------------------------ */

export function formatEvidence(answer: AnswerLog, code: DeepCode, delta: number): string {
  const note = answer.choice.evidenceTag ? ` — ${answer.choice.evidenceTag}` : "";
  return `${answer.round}번 상황 · 「${answer.choice.label}」를 선택${note} (${code} +${delta})`;
}

/**
 * 상위 1~2개 코드에 가장 크게 기여한 선택지의 evidenceTag를 뽑아 2~3줄의 근거를 만듭니다.
 * 같은 상황이 두 코드에 동시에 쓰이지 않도록 중복을 제거합니다.
 */
export function extractEvidence(
  answers: AnswerLog[],
  deepResults: DeepCodeResult[],
  limit = 3,
): string[] {
  const activeCodes = deepResults
    .filter((result) => result.rawScore > 0)
    .slice(0, 2)
    .map((result) => result.code);

  if (activeCodes.length === 0) return [];

  const candidatesByCode = activeCodes.map((code) =>
    answers
      .map((answer) => ({ answer, delta: answer.choice.deepDelta[code] ?? 0 }))
      .filter((entry) => entry.delta > 0)
      .sort((a, b) => b.delta - a.delta || a.answer.round - b.answer.round),
  );

  const used = new Set<string>();
  const lines: string[] = [];
  let depth = 0;

  while (lines.length < limit) {
    let added = false;
    for (let i = 0; i < candidatesByCode.length; i += 1) {
      const candidate = candidatesByCode[i][depth];
      if (!candidate || used.has(candidate.answer.choice.id)) continue;
      used.add(candidate.answer.choice.id);
      lines.push(formatEvidence(candidate.answer, activeCodes[i], candidate.delta));
      added = true;
      if (lines.length >= limit) break;
    }
    if (!added) break;
    depth += 1;
  }

  return lines;
}

/* ------------------------------------------------------------------ *
 * 결과 조립 / 공유 문구
 * ------------------------------------------------------------------ */

export function buildGameResult(answers: AnswerLog[], mode: "lite" | "deep"): GameResult {
  const mbtiScore = computeMbti(answers);
  const profile = getMbtiProfile(mbtiScore.mbti);
  const deepResults = computeDeepResults(answers);

  return {
    mode,
    mbti: mbtiScore.mbti,
    mbtiTitle: profile.title,
    mbtiSummary: profile.summary,
    deepResults,
    evidences: extractEvidence(answers, deepResults),
  };
}

export function buildShareText(result: GameResult): string {
  if (result.mode === "lite") {
    return `내 결과: MBTI ${result.mbti} (${result.mbtiTitle}) — 너는 뭐 나와?`;
  }
  const primary = result.deepResults[0];
  if (!primary) return `내 결과: MBTI ${result.mbti} — 너는 뭐 나와?`;
  return `내 결과: ${primary.code} ${primary.stage}단계 (MBTI ${result.mbti}) — 너는 몇 단계 나와?`;
}
