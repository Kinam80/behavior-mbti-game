import type { DeepCode } from "./game";

/**
 * 성향 결단 챌린지(미니게임) 데이터 모델.
 *
 * - instinct: 정답이 없는 순간 결단. 고른 선택이 진단된 주력 코드와 맞으면 "성향 일치".
 * - judgment: 숫자·확률·카드처럼 정답이 있는 순간 판단. 정답이면 성공.
 */

export type MiniGameRoundKind = "instinct" | "judgment";

export interface MiniGameOption {
  id: string;
  label: string;
  /** instinct 라운드에서 이 선택이 드러내는 심층 코드 */
  code?: DeepCode;
}

export interface MiniGameRound {
  id: string;
  kind: MiniGameRoundKind;
  /** 라운드 상단 칩 문구 */
  tag: string;
  prompt: string;
  hint?: string;
  options: MiniGameOption[];
  /** judgment 라운드의 정답 선택지 id */
  answerId?: string;
  /** 정답 공개 문구 */
  reveal?: string;
}

/** 진단 결과에서 미니게임으로 넘기는 프로필 */
export interface MiniGameProfile {
  mbti: string;
  primaryCode: DeepCode;
  codes: DeepCode[];
}

export type MiniGameRankGrade = "S" | "A" | "B" | "C" | "D";

export interface MiniGameRank {
  grade: MiniGameRankGrade;
  label: string;
  blurb: string;
}

export interface RoundResult {
  roundId: string;
  kind: MiniGameRoundKind;
  optionId: string;
  /** instinct: 프로필 주력 코드와 일치했는지 */
  aligned: boolean;
  /** judgment: 정답 여부 · instinct: 성향 일치 여부 */
  success: boolean;
  /** 보호막(실드)으로 실수를 막았는지 */
  shielded: boolean;
  timedOut: boolean;
  points: number;
  speedBonus: number;
  multiplier: number;
  comboAfter: number;
  remainingMs: number;
}

export interface MiniGameRun {
  profile: MiniGameProfile;
  rounds: MiniGameRound[];
  index: number;
  score: number;
  combo: number;
  bestCombo: number;
  alignedCount: number;
  instinctCount: number;
  correctCount: number;
  shieldRemaining: number;
  results: RoundResult[];
  status: "playing" | "finished";
}

export interface MiniGameSummary {
  score: number;
  bestCombo: number;
  syncRate: number;
  rank: MiniGameRank;
  correctCount: number;
  totalRounds: number;
  shieldUsed: boolean;
}

/** localStorage에 남기는 챌린지 상태 */
export interface MiniGameProgress {
  playCount: number;
  bestScore: number;
  bestCombo: number;
  bestSyncRate: number;
  remainingAttempts: number;
  cooldownUntil: number | null;
  unlockedDeepInsight: boolean;
  lastUpdatedDate: string;
}
