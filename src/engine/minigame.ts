import { JUDGMENT_ROUNDS, INSTINCT_ROUNDS } from "../data/minigameRounds";
import type { GameResult } from "../types/game";
import type {
  MiniGameProfile,
  MiniGameRank,
  MiniGameRound,
  MiniGameRun,
  MiniGameSummary,
  RoundResult,
} from "../types/minigame";

/* ------------------------------------------------------------------ *
 * 규칙 상수
 * ------------------------------------------------------------------ */

export interface MiniGameRules {
  /** 라운드 제한 시간 (ms) */
  roundTimeMs: number;
  /** 정답/성향 일치 기본 점수 */
  basePoints: number;
  /** 남은 시간에 비례하는 최대 스피드 보너스 */
  speedBonusMax: number;
  /** 콤보 1칸당 배율 증가 */
  comboStep: number;
  /** 콤보 배율 상한 */
  comboMax: number;
  /** 실드(보호막)로 실수를 막았을 때 받는 점수 비율 */
  shieldPointRatio: number;
}

export const MINI_GAME_RULES: MiniGameRules = {
  roundTimeMs: 6000,
  basePoints: 100,
  speedBonusMax: 60,
  comboStep: 0.1,
  comboMax: 3,
  shieldPointRatio: 0.5,
};

export const MINI_GAME_INSTINCT_COUNT = 3;
export const MINI_GAME_JUDGMENT_COUNT = 2;

/** 하루 기본 도전 횟수 */
export const MINI_GAME_ATTEMPTS_PER_DAY = 3;
/** 리워드로 더할 수 있는 상한 (기본 3 + 2 + 여유 1) */
export const MINI_GAME_ATTEMPTS_CAP = 6;
/** 횟수를 모두 쓴 뒤 무료 충전까지 기다리는 시간 */
export const MINI_GAME_COOLDOWN_MS = 10 * 60 * 1000;

/* ------------------------------------------------------------------ *
 * 등급
 * ------------------------------------------------------------------ */

interface RankBand {
  min: number;
  rank: MiniGameRank;
}

/** 만점(모든 라운드 최고 속도)은 900점입니다. */
export const MINI_GAME_RANK_BANDS: RankBand[] = [
  {
    min: 820,
    rank: {
      grade: "S",
      label: "직감의 지배자",
      blurb: "생각보다 손이 먼저 나갔고, 그 선택이 성향과 정확히 겹쳤습니다.",
    },
  },
  {
    min: 650,
    rank: {
      grade: "A",
      label: "판이 읽히는 사람",
      blurb: "속도와 정확도가 함께 올라갑니다. 콤보 구간에서 특히 강했습니다.",
    },
  },
  {
    min: 470,
    rank: {
      grade: "B",
      label: "단단한 감각",
      blurb: "흔들리는 라운드에서도 기준을 잃지 않았습니다.",
    },
  },
  {
    min: 280,
    rank: {
      grade: "C",
      label: "워밍업 완료",
      blurb: "성향의 결은 보이지만 아직 속도가 붙지 않았습니다.",
    },
  },
  {
    min: 0,
    rank: {
      grade: "D",
      label: "다시 한 번",
      blurb: "첫 라운드의 긴장이 컸습니다. 한 번 더 하면 결이 달라집니다.",
    },
  },
];

export function rankFor(score: number): MiniGameRank {
  const band = MINI_GAME_RANK_BANDS.find((item) => score >= item.min);
  return (band ?? MINI_GAME_RANK_BANDS[MINI_GAME_RANK_BANDS.length - 1]).rank;
}

/* ------------------------------------------------------------------ *
 * 콤보 · 스피드 보너스
 * ------------------------------------------------------------------ */

export function comboMultiplierFor(combo: number, rules: MiniGameRules = MINI_GAME_RULES): number {
  if (combo <= 0) return 1;
  const raw = 1 + rules.comboStep * (combo - 1);
  return Math.round(Math.min(rules.comboMax, raw) * 10) / 10;
}

export function speedBonusFor(
  remainingMs: number,
  rules: MiniGameRules = MINI_GAME_RULES,
): number {
  const ratio = Math.min(1, Math.max(0, remainingMs / rules.roundTimeMs));
  return Math.round(rules.speedBonusMax * ratio);
}

/* ------------------------------------------------------------------ *
 * 라운드 구성
 * ------------------------------------------------------------------ */

/** 결정적 난수 (같은 seed → 같은 라운드/순서) */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleWithSeed<T>(items: readonly T[], rand: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

/** 8개 instinct 중 3개, 8개 judgment 중 2개를 뽑아 5라운드를 구성합니다. */
export function pickMiniGameRounds(
  seed: number,
  pools: { instinct: MiniGameRound[]; judgment: MiniGameRound[] } = {
    instinct: INSTINCT_ROUNDS,
    judgment: JUDGMENT_ROUNDS,
  },
): MiniGameRound[] {
  const rand = mulberry32(seed);
  const instinct = shuffleWithSeed(pools.instinct, rand).slice(0, MINI_GAME_INSTINCT_COUNT);
  const judgment = shuffleWithSeed(pools.judgment, rand).slice(0, MINI_GAME_JUDGMENT_COUNT);
  return shuffleWithSeed([...instinct, ...judgment], rand).map((round) => ({
    ...round,
    options: shuffleWithSeed(round.options, rand),
  }));
}

export function createMiniGameState(
  profile: MiniGameProfile,
  seed: number = Date.now(),
  options: { rounds?: MiniGameRound[]; shield?: boolean } = {},
): MiniGameRun {
  return {
    profile,
    rounds: options.rounds ?? pickMiniGameRounds(seed),
    index: 0,
    score: 0,
    combo: 0,
    bestCombo: 0,
    alignedCount: 0,
    instinctCount: 0,
    correctCount: 0,
    shieldRemaining: options.shield ? 1 : 0,
    results: [],
    status: "playing",
  };
}

export function currentRound(run: MiniGameRun): MiniGameRound | null {
  if (run.status !== "playing") return null;
  return run.rounds[run.index] ?? null;
}

export function lastResult(run: MiniGameRun): RoundResult | null {
  return run.results[run.results.length - 1] ?? null;
}

/* ------------------------------------------------------------------ *
 * 채점
 * ------------------------------------------------------------------ */

function gradeRound(
  run: MiniGameRun,
  optionId: string | null,
  remainingMs: number,
  timedOut: boolean,
  rules: MiniGameRules,
): MiniGameRun {
  const round = run.rounds[run.index];
  if (!round) return run;

  const option = optionId ? round.options.find((item) => item.id === optionId) : undefined;
  const aligned = round.kind === "instinct" && option?.code === run.profile.primaryCode;
  const success = round.kind === "judgment" ? optionId !== null && optionId === round.answerId : aligned;

  let combo = run.combo;
  let points = 0;
  let speedBonus = 0;
  let multiplier = 1;
  let shielded = false;

  if (success) {
    combo = run.combo + 1;
    multiplier = comboMultiplierFor(combo, rules);
    speedBonus = speedBonusFor(Math.max(0, remainingMs), rules);
    points = Math.round(rules.basePoints * multiplier) + speedBonus;
  } else if (run.shieldRemaining > 0) {
    shielded = true;
    multiplier = comboMultiplierFor(Math.max(combo, 1), rules);
    points = Math.round(rules.basePoints * multiplier * rules.shieldPointRatio);
  } else {
    combo = 0;
  }

  const result: RoundResult = {
    roundId: round.id,
    kind: round.kind,
    optionId: optionId ?? "",
    aligned,
    success,
    shielded,
    timedOut,
    points,
    speedBonus,
    multiplier,
    comboAfter: combo,
    remainingMs: Math.max(0, Math.round(remainingMs)),
  };

  const answered = run.index + 1;
  const nextIndex = Math.min(answered, run.rounds.length);

  return {
    ...run,
    index: nextIndex,
    score: run.score + points,
    combo,
    bestCombo: Math.max(run.bestCombo, combo),
    alignedCount: run.alignedCount + (aligned ? 1 : 0),
    instinctCount: run.instinctCount + (round.kind === "instinct" ? 1 : 0),
    correctCount: run.correctCount + (success ? 1 : 0),
    shieldRemaining: run.shieldRemaining - (shielded ? 1 : 0),
    results: [...run.results, result],
    status: answered >= run.rounds.length ? "finished" : "playing",
  };
}

export function answerRound(
  run: MiniGameRun,
  optionId: string,
  remainingMs: number,
  rules: MiniGameRules = MINI_GAME_RULES,
): MiniGameRun {
  if (run.status !== "playing") return run;
  const round = run.rounds[run.index];
  if (!round?.options.some((option) => option.id === optionId)) return run;
  return gradeRound(run, optionId, remainingMs, false, rules);
}

export function timeoutRound(
  run: MiniGameRun,
  rules: MiniGameRules = MINI_GAME_RULES,
): MiniGameRun {
  if (run.status !== "playing") return run;
  return gradeRound(run, null, 0, true, rules);
}

/* ------------------------------------------------------------------ *
 * 결과 집계
 * ------------------------------------------------------------------ */

export function syncRateOf(run: MiniGameRun): number {
  if (run.instinctCount === 0) return 0;
  return Math.round((run.alignedCount / run.instinctCount) * 100);
}

export function summarize(run: MiniGameRun): MiniGameSummary {
  return {
    score: run.score,
    bestCombo: run.bestCombo,
    syncRate: syncRateOf(run),
    rank: rankFor(run.score),
    correctCount: run.correctCount,
    totalRounds: run.rounds.length,
    shieldUsed: run.results.some((result) => result.shielded),
  };
}

/** 진단 결과에서 미니게임 프로필을 만듭니다. */
export function buildMiniGameProfile(result: GameResult): MiniGameProfile {
  const codes = result.deepResults.map((item) => item.code);
  return {
    mbti: result.mbti,
    primaryCode: codes[0] ?? "LG",
    codes: codes.length > 0 ? codes : ["LG"],
  };
}
