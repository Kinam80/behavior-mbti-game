/**
 * 게임 전체에서 쓰는 데이터 모델.
 *
 * 설계도에 전달된 인터페이스를 그대로 유지하고, 화면 표시에만 필요한 두 가지
 * 필드(clue, resourceDelta)를 optional로 덧붙였습니다. 기존 필드의 이름·타입은
 * 바뀌지 않았으므로 설계도 형태와 호환됩니다.
 */

export type MbtiAxis = "E" | "I" | "S" | "N" | "T" | "F" | "J" | "P";

/** MBTI 네 축(EI·SN·TF·JP). 문제 은행에서 축 균형 출제의 기준입니다. */
export type MbtiPairKey = "EI" | "SN" | "TF" | "JP";

export type DeepCode = "LG" | "UT" | "ST" | "AN";

/**
 * 2D 장면 아트 키.
 * SceneArt가 이 키를 받아 플래시 게임풍 SVG 일러스트를 그립니다.
 */
export type SceneId =
  | "server-night"
  | "waiting-mail"
  | "party-claim"
  | "money-crossroads"
  | "office-door"
  | "dead-laptop"
  | "job-offers"
  | "meeting-number"
  | "fire-alarm"
  | "team-gap"
  | "startup-offer"
  | "blame-meeting"
  | "audit-papers"
  | "midnight-deadline"
  | "two-offers"
  | "commute"
  | "permission"
  | "proposal-desk"
  | "quiz";

/** 선택지 그림 버튼에 들어가는 2D 아이콘 키 */
export type ChoiceIconId =
  | "magnifier"
  | "restart"
  | "megaphone"
  | "book"
  | "mail"
  | "table"
  | "calendar"
  | "mic"
  | "whisper"
  | "hand"
  | "docshare"
  | "wrench"
  | "heart"
  | "calculator"
  | "scale"
  | "clock"
  | "badge"
  | "phone"
  | "box"
  | "note"
  | "handshake"
  | "rule"
  | "handup"
  | "chat"
  | "screen"
  | "database"
  | "elevator"
  | "exit"
  | "people"
  | "scissors"
  | "shuffle"
  | "shield"
  | "check"
  | "half"
  | "signal"
  | "split"
  | "bolt"
  | "gift"
  | "stamp";

export type StageLevel = 1 | 2 | 3 | 4 | 5;

export interface ChoiceOption {
  id: string;
  /** 결과 리포트·스크린리더용 전체 문장 */
  label: string;
  /** 그림 버튼에 크게 새기는 2~5단어 라벨 */
  shortLabel: string;
  /** 그림 버튼 아래에 작게 붙는 한 줄 설명 (무슨 뜻인지) */
  detail?: string;
  /** 그림 버튼의 2D 아이콘 */
  icon: ChoiceIconId;
  microFeedback: string;
  mbtiDelta: Partial<Record<MbtiAxis, number>>;
  deepDelta: Partial<Record<DeepCode, number>>;
  /** 결과 리포트에 쓸 행동 근거 문구 (없으면 선택 문장으로 대신합니다) */
  evidenceTag?: string;
  /** (표시용 확장) 선택 직후 HUD 게이지 변화 */
  resourceDelta?: { energy?: number; trust?: number };
}

export interface ScenarioNode {
  id: string;
  mode: "lite" | "deep";
  category: "crisis" | "resource" | "uncertainty" | "social" | "rule";
  /** 한 줄 상황 캡션 (화면에 크게 보이는 유일한 설명) */
  headline: string;
  /** 2D 장면 아트 */
  scene: SceneId;
  /** 장면 속 인물의 짧은 한마디 */
  bubble?: string;
  /** (자료용) 결과 리포트·접근성에 쓰는 상세 설명. 게임 화면에는 노출하지 않습니다. */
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
