import type { DeepCode, StageLevel } from "../types/game";

export interface DeepCodeInfo {
  code: DeepCode;
  /** 화면에 함께 노출하는 영문명 */
  nameEn: string;
  /** 결과 데이터의 nameKo */
  nameKo: string;
  description: string;
  /** 단계별 한 줄 해설 */
  stageNotes: Record<StageLevel, string>;
}

export const DEEP_CODE_INFO: Record<DeepCode, DeepCodeInfo> = {
  LG: {
    code: "LG",
    nameEn: "Logic & Rule",
    nameKo: "원칙·논리 정합",
    description: "규칙과 기준, 인과관계, 시스템의 일관성을 우선하는 성향입니다.",
    stageNotes: {
      1: "가끔 스치는 정도로, 결정의 방향을 바꿀 만큼은 아닙니다.",
      2: "상황이 맞으면 자연스럽게 꺼내드는 편입니다.",
      3: "여러 선택지 사이에서도 뚜렷하게 드러나는 기본 성향입니다.",
      4: "핵심 판단 기준으로 작동하는 강세 성향입니다.",
      5: "위기와 압박 순간에도 가장 먼저 발동하는 최상위 강도입니다.",
    },
  },
  UT: {
    code: "UT",
    nameEn: "Utility & Pragmatism",
    nameKo: "실리·효율 실행",
    description: "투입 대비 산출, 지금 쓸 수 있는 이득과 손실 최소화를 우선하는 성향입니다.",
    stageNotes: {
      1: "가끔 스치는 정도로, 결정의 방향을 바꿀 만큼은 아닙니다.",
      2: "상황이 맞으면 자연스럽게 꺼내드는 편입니다.",
      3: "여러 선택지 사이에서도 뚜렷하게 드러나는 기본 성향입니다.",
      4: "핵심 판단 기준으로 작동하는 강세 성향입니다.",
      5: "위기와 압박 순간에도 가장 먼저 발동하는 최상위 강도입니다.",
    },
  },
  ST: {
    code: "ST",
    nameEn: "Strategy & Tactical",
    nameKo: "판읽기·전략 대응",
    description: "판세와 다음 수, 변수와 타이밍을 읽어 유리한 국면을 만드는 성향입니다.",
    stageNotes: {
      1: "가끔 스치는 정도로, 결정의 방향을 바꿀 만큼은 아닙니다.",
      2: "상황이 맞으면 자연스럽게 꺼내드는 편입니다.",
      3: "여러 선택지 사이에서도 뚜렷하게 드러나는 기본 성향입니다.",
      4: "핵심 판단 기준으로 작동하는 강세 성향입니다.",
      5: "위기와 압박 순간에도 가장 먼저 발동하는 최상위 강도입니다.",
    },
  },
  AN: {
    code: "AN",
    nameEn: "Analysis & Risk Control",
    nameKo: "검증·리스크 통제",
    description: "근거와 단서 확인, 최악의 시나리오 대비, 안전장치 확보를 우선하는 성향입니다.",
    stageNotes: {
      1: "가끔 스치는 정도로, 결정의 방향을 바꿀 만큼은 아닙니다.",
      2: "상황이 맞으면 자연스럽게 꺼내드는 편입니다.",
      3: "여러 선택지 사이에서도 뚜렷하게 드러나는 기본 성향입니다.",
      4: "핵심 판단 기준으로 작동하는 강세 성향입니다.",
      5: "위기와 압박 순간에도 가장 먼저 발동하는 최상위 강도입니다.",
    },
  },
};

export const STAGE_LABEL: Record<StageLevel, string> = {
  1: "희미함",
  2: "약함",
  3: "보통",
  4: "강함",
  5: "압도",
};

/** 각 단계의 정의 (결과 화면 범례/설명용) */
export const STAGE_DESCRIPTION: Record<StageLevel, string> = {
  1: "1단계 · 가끔 스치는 정도 (저강도/비주력)",
  2: "2단계 · 상황 따라 나타나는 편",
  3: "3단계 · 뚜렷하게 드러나는 기본 성향",
  4: "4단계 · 핵심 판단 기준으로 작동하는 강세 성향",
  5: "5단계 · 위기·압박 순간에도 최우선으로 발동하는 최상위 강도",
};

export const DEEP_CODES: DeepCode[] = ["LG", "UT", "ST", "AN"];

/** 결과 카드에 쓰는 코드 색상 토큰 */
export const DEEP_CODE_ACCENT: Record<DeepCode, string> = {
  LG: "var(--code-lg)",
  UT: "var(--code-ut)",
  ST: "var(--code-st)",
  AN: "var(--code-an)",
};
