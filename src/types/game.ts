/**
 * 게임 전체에서 쓰는 데이터 모델.
 *
 * 설계도에 전달된 인터페이스를 그대로 유지하고, 화면 표시에만 필요한 두 가지
 * 필드(clue, resourceDelta)를 optional로 덧붙였습니다. 기존 필드의 이름·타입은
 * 바뀌지 않았으므로 설계도 형태와 호환됩니다.
 */

export type MbtiAxis = "E" | "I" | "S" | "N" | "T" | "F" | "J" | "P";

export type DeepCode = "LG" | "UT" | "ST" | "AN";

export type StageLevel = 1 | 2 | 3 | 4 | 5;

export interface ChoiceOption {
  id: string;
  label: string;
  microFeedback: string;
  mbtiDelta: Partial<Record<MbtiAxis, number>>;
  deepDelta: Partial<Record<DeepCode, number>>;
  /** 결과 리포트에 쓸 행동 근거 문구 */
  evidenceTag: string;
  /** (표시용 확장) 선택 직후 HUD 게이지 변화 */
  resourceDelta?: { energy?: number; trust?: number };
}

export interface ScenarioNode {
  id: string;
  mode: "lite" | "deep";
  category: "crisis" | "resource" | "uncertainty" | "social" | "rule";
  prompt: string;
  choices: ChoiceOption[];
  /** (표시용 확장) 상황 카드 하단의 한 줄 단서 */
  clue?: string;
}

export interface DeepCodeResult {
  code: DeepCode;
  nameKo: string;
  rawScore: number;
  stage: StageLevel;
  summary: string;
}

export interface GameResult {
  mode: "lite" | "deep";
  mbti: string;
  mbtiTitle: string;
  mbtiSummary: string;
  /** 점수/단계 높은 순 정렬 */
  deepResults: DeepCodeResult[];
  /** 플레이 기반 근거 리스트 */
  evidences: string[];
}

/** 한 번의 선택 기록 (채점 입력) */
export interface AnswerLog {
  /** 몇 번째 상황이었는지 (1부터) */
  round: number;
  scenario: ScenarioNode;
  choice: ChoiceOption;
}
