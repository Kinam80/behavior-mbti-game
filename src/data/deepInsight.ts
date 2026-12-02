import { DEEP_CODE_INFO } from "./deepCodes";
import { getMbtiProfile } from "./mbtiProfiles";
import type { DeepCode, GameResult } from "../types/game";

/**
 * 리워드로 여는 "성향 딥 인사이트" 카드.
 * 진단 결과(주력 코드 + MBTI)만으로 결정적으로 만들어, 같은 결과에는 같은 문장이 나옵니다.
 */

export interface MbtiMatch {
  mbti: string;
  title: string;
  reason: string;
}

export interface DeepInsight {
  headline: string;
  lines: string[];
  caution: string;
  bestMatch: MbtiMatch;
  worstMatch: MbtiMatch;
}

const CODE_LINES: Record<DeepCode, [string, string, string]> = {
  LG: [
    "빠른 판단도 감이 아니라 순서에서 나옵니다. 기준이 서면 오히려 속도가 붙는 쪽입니다.",
    "압박이 커질수록 말은 줄고, 이미 확인된 것만 남기려는 습관이 있습니다.",
    "누군가 규칙을 가볍게 넘길 때 가장 먼저 불편을 느끼는 사람이 당신입니다.",
  ],
  UT: [
    "완벽한 답보다 지금 쓸 수 있는 답을 먼저 찾습니다. 그래서 회복이 빠릅니다.",
    "손해가 보이면 미련 없이 접고, 이득이 보이면 망설임이 짧습니다.",
    "설명이 길어지는 순간을 싫어합니다. 결과로 증명하는 쪽이 편합니다.",
  ],
  ST: [
    "상황을 한 장의 판으로 읽고, 상대가 둘 다음 수를 먼저 계산합니다.",
    "감정보다 흐름을 봅니다. 누가 무엇을 원하는지 파악되면 움직임이 정확해집니다.",
    "불리한 판에서도 판을 바꿀 카드를 찾아내는 쪽입니다.",
  ],
  AN: [
    "결정 전에 최악의 경우를 한 번 그려 봅니다. 그래서 사고가 적습니다.",
    "확신이 없을 때는 속도보다 확인을 택합니다. 이건 게으름이 아니라 안전장치입니다.",
    "다른 사람이 놓친 단서를 마지막에 붙잡는 역할을 자주 맡습니다.",
  ],
};

const CODE_CAUTION: Record<DeepCode, string> = {
  LG: "기준이 아직 없는 상황에서는 판단이 늦어질 수 있습니다. 70%의 근거로 먼저 움직이는 연습이 약점을 메웁니다.",
  UT: "효율이 좋은 선택이 관계에는 차갑게 읽힐 수 있습니다. 이유를 한 줄 덧붙이면 오해가 크게 줄어듭니다.",
  ST: "판을 너무 오래 읽으면 타이밍을 놓칩니다. 지금 결정해도 되는 일과 기다릴 일을 나눠 보세요.",
  AN: "확인을 반복하다 시작이 늦어질 수 있습니다. 되돌릴 수 있는 일은 일단 해보는 편이 낫습니다.",
};

const MBTI_HINTS: Record<string, string> = {
  E: "에너지를 바깥으로 쓰는 편이라, 사람들 앞에서 생각이 정리되는 경향이 있습니다.",
  I: "혼자 정리한 뒤 꺼내는 편이라, 말하기 전에 이미 결론이 서 있는 경우가 많습니다.",
  S: "구체적인 사실과 경험을 신뢰합니다. 추상적인 말보다 사례 하나에 더 빨리 반응합니다.",
  N: "보이는 것 너머의 가능성을 먼저 봅니다. 아직 없는 것도 머릿속에서 굴려 봅니다.",
  T: "판단의 기준이 논리와 일관성에 있습니다. 옳고 그름을 먼저 따집니다.",
  F: "판단의 기준이 사람과 관계에 있습니다. 맞는 말보다 덜 다치는 말을 고릅니다.",
  J: "정해진 계획과 마감이 있어야 편합니다. 열린 결말은 에너지를 소모합니다.",
  P: "선택지를 열어 두는 것이 편합니다. 마지막 순간에 더 나은 길을 찾아냅니다.",
};

export function flipLetter(letter: string): string {
  const pairs: Record<string, string> = { E: "I", I: "E", S: "N", N: "S", T: "F", F: "T", J: "P", P: "J" };
  return pairs[letter] ?? letter;
}

/** 에너지 방향(E/I)과 속도(J/P)가 반대인 유형을 보완 파트너로 봅니다. */
export function complementaryType(mbti: string): string {
  if (!/^[EI][SN][TF][JP]$/.test(mbti)) return mbti;
  const letters = mbti.split("");
  return `${flipLetter(letters[0])}${letters[1]}${letters[2]}${flipLetter(letters[3])}`;
}

export function buildDeepInsight(result: GameResult): DeepInsight {
  const primary = result.deepResults[0];
  const code: DeepCode = primary?.code ?? "LG";
  const info = DEEP_CODE_INFO[code];
  const stage = primary?.stage ?? 1;
  const profile = getMbtiProfile(result.mbti);

  const hints = result.mbti
    .split("")
    .map((letter) => MBTI_HINTS[letter])
    .filter((line): line is string => Boolean(line));

  const partnerType = complementaryType(result.mbti);
  const partnerProfile = getMbtiProfile(partnerType);

  return {
    headline: `${info.nameKo} ${stage}단계 · ${profile.title}`,
    lines: [...CODE_LINES[code].slice(0, 2), hints[0] ?? "", CODE_LINES[code][2]].filter(Boolean),
    caution: CODE_CAUTION[code],
    bestMatch: {
      mbti: partnerType,
      title: partnerProfile.title,
      reason: `에너지 방향과 속도가 반대라 서로의 빈 곳을 채워 줍니다. ${partnerProfile.title} 유형은 당신이 놓치는 순간을 대신 붙잡아 주는 쪽입니다.`,
    },
    worstMatch: {
      mbti: result.mbti,
      title: profile.title,
      reason: `같은 유형끼리는 강점도 약점도 겹칩니다. 좋을 때는 말이 통하지만, 막힐 때는 같은 사각지대에 함께 갇히기 쉽습니다.`,
    },
  };
}
