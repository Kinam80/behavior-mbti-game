import type { MbtiAxis } from "./game";

/**
 * 어린이·MZ 테스트(모드 테스트)에서 쓰는 데이터 모델.
 *
 * 기존 정밀 테스트(ScenarioNode)와 분리해 두어, 기존 시나리오·채점·화면이
 * 전혀 영향을 받지 않습니다. MBTI 축 계산은 기존 scoring.computeMbti 를 그대로
 * 재사용합니다(선택지의 mbtiDelta 만 봅니다).
 */

export type ModeKey = "kids" | "mz";

/** 모드별 장면 일러스트 키 (ModeArt 가 그림을 그립니다) */
export type ModeSceneId =
  /* kids */
  | "kids-recess"
  | "kids-lunch"
  | "kids-group"
  | "kids-friend-sad"
  | "kids-newfriend"
  | "kids-block"
  | "kids-jumprope"
  | "kids-homework"
  | "kids-stage"
  | "kids-dream"
  /* mz */
  | "mz-chat"
  | "mz-cancel"
  | "mz-cafe"
  | "mz-team"
  | "mz-crush"
  | "mz-alba"
  | "mz-party"
  | "mz-lost"
  | "mz-travel"
  | "mz-story"
  | "mz-delivery"
  | "mz-early";

export interface ModeChoice {
  id: string;
  /** 결과·스크린리더용 전체 문장 */
  label: string;
  /** 버튼에 크게 보이는 짧은 문구 (어린이도 한눈에) */
  shortLabel: string;
  /** 버튼 아래 한 줄 설명 */
  detail: string;
  /** 그림 버튼의 작은 이모지 */
  emoji: string;
  /** 선택 직후 지나가는 한마디 */
  microFeedback: string;
  mbtiDelta: Partial<Record<MbtiAxis, number>>;
}

export interface ModeScenario {
  id: string;
  scene: ModeSceneId;
  /** 장면 위에 크게 보이는 한 줄 상황 */
  headline: string;
  /** 장면 속 인물의 한마디 */
  bubble: string;
  /** 상황 카드 아래 한 줄 단서 (없으면 그리지 않습니다) */
  clue?: string;
  choices: ModeChoice[];
}

export interface ModeMatch {
  mbti: string;
  name: string;
  reason: string;
}

/** 결과 화면에 그대로 그려지는 캐릭터 카드 */
export interface ModeProfile {
  mbti: string;
  emoji: string;
  /** "호기심 대장 아기 여우" 처럼 결과의 주인공 이름 */
  name: string;
  /** 이름 아래 한 줄 (어린이: 다정하게 / MZ: 재치 있게) */
  tagline: string;
  /** 칭찬 3줄 */
  praise: string[];
  /** 한 끗 다른 매력 (MZ는 유쾌한 팩폭 한 꼬집) */
  whisper: string;
  bestMatch: ModeMatch;
  worstMatch: ModeMatch;
  /** 공유 문구 */
  shareLine: string;
  /** 카드 색 계열 */
  tone: "sun" | "mint" | "sky" | "rose" | "grape" | "amber";
}

/** 한 번의 선택 기록 */
export interface ModeAnswer {
  round: number;
  scenario: ModeScenario;
  choice: ModeChoice;
}

export interface ModeResult {
  mode: ModeKey;
  mbti: string;
  profile: ModeProfile;
  answerCount: number;
}
