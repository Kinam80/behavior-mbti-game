import type { MbtiAxis } from "./game";

/**
 * 🎒 태린's 서바이벌 MBTI — 데이터 모델.
 *
 * 기존 정밀·어린이·MZ 테스트와 완전히 분리된 모드입니다. 아이가 고른 물건 3개로
 * 3개의 위기를 넘기고, 세 라운드의 서술형 풀이를 **한 번에** 모아 MBTI 4축과
 * 행동 근거를 정리합니다(중간 라운드에서는 채점하지 않습니다).
 */

export type SurvivalMapId = "amazon" | "arctic" | "volcano" | "island" | "cave" | "space";

export interface SurvivalMap {
  id: SurvivalMapId;
  /** 화면에 크게 보이는 지명 */
  name: string;
  emoji: string;
  /** 카드 한 줄 소개 */
  tagline: string;
  /** 지역 분위기 (결과·진행 화면) */
  vibe: string;
  /** 이 지역 위기 3개의 첫 문장 예고 */
  preview: string;
}

export interface SurvivalItem {
  id: string;
  name: string;
  emoji: string;
  /** 한 줄 설명 — 아이가 고를 때 읽는 힌트 */
  note: string;
}

export interface SurvivalSituation {
  id: string;
  map: SurvivalMapId;
  /** 위기 상황 한 문장 */
  text: string;
  /** 막힌 아이를 돕는 예시 문구 2개 (강제 아님) */
  hints: [string, string];
}

/** 서버와 같은 이름의 4축. +는 앞 글자(E·N·T·P) 쪽, -는 뒷 글자(I·S·F·J) 쪽. */
export interface SurvivalAxes {
  E_I: number;
  S_N: number;
  T_F: number;
  J_P: number;
}

export type SurvivalAxisKey = keyof SurvivalAxes;

/**
 * 세 라운드를 모아 만든 종합 분석.
 *
 * AI 응답이 비거나 일부만 와도 여섯 항목을 모두 채웁니다(규칙 기반 폴백).
 */
export interface SurvivalAnalysis {
  axes: SurvivalAxes;
  /** 전체 3라운드 종합 성향 풀이 (담백·구체적 2~3문장) */
  summary: string;
  /** 각 축이 왜 그쪽으로 나왔는지 — 라운드별 실제 행동·표현 근거 */
  axisEvidence: Record<SurvivalAxisKey, string>;
  /** 아쉬운 점 — 위기 대처에서 놓친 부분·빈틈 */
  weaknesses: string;
  /** 보완할 점 — 다음에 다르게 시도해 볼 관점·방법 */
  improvements: string;
  /** 바라는 점 — 이 성향에서 기대되는 강점·성장 포인트 */
  expectations: string;
  /** 고른 물건 3개를 3라운드 전체에서 어떻게 썼는지 */
  itemReview: string;
  /** gemini | groq | fallback | local */
  source: string;
  model?: string;
}

export interface SurvivalRound {
  situation: SurvivalSituation;
  /** 이번 라운드에 아이가 톡 누른 물건 */
  usedItems: SurvivalItem[];
  freeText: string;
}

export interface SurvivalBreakdown {
  key: SurvivalAxisKey;
  /** 앞 글자(E·N·T·P) */
  plusLetter: MbtiAxis;
  /** 뒷 글자(I·S·F·J) */
  minusLetter: MbtiAxis;
  /** 왼쪽(앞 글자) 쪽 점수 합 */
  plus: number;
  /** 오른쪽(뒷 글자) 쪽 점수 합 */
  minus: number;
  letter: MbtiAxis;
  plusLabel: string;
  minusLabel: string;
  /** 앞 글자 쪽 비율(0~100, 50이 반반) */
  plusPercent: number;
  /** 가운데에서 뻗는 길이(0~50). 네 축 중 가장 센 축이 50 */
  strength: number;
  /** 아이 말로 풀어 쓴 한 줄 */
  kidLine: string;
}

export interface SurvivalResult {
  mbti: string;
  axes: SurvivalAxes;
  breakdown: SurvivalBreakdown[];
  profile: SurvivalProfile;
  /** 라운드별로 실제 쓴 물건 (중복 없이) */
  usedItems: SurvivalItem[];
  /** 결과에서 아이에게 다시 들려주는 3가지 활용 이야기 */
  highlights: { situation: string; items: SurvivalItem[]; text: string }[];
  /** 종합 성향 풀이 · 축 근거 · 피드백 · 물건 활용 분석 */
  analysis: SurvivalAnalysis;
}

export interface SurvivalProfile {
  code: string;
  /** 아이가 좋아할 동물 별명 */
  nickname: string;
  emoji: string;
  /** 칭찬 가득한 성향 소개 2문장 (결과 상단에는 쓰지 않음) */
  praise: string;
  /** 이 아이가 위기를 넘기는 방식 */
  style: string;
  /** 잘하는 것 3가지 */
  strengths: [string, string, string];
  /** 한 가지 응원 팁 */
  cheer: string;
}
