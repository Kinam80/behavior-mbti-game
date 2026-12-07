import type {
  ChoiceIconId,
  ChoiceOption,
  DeepCode,
  MbtiAxis,
  MbtiPairKey,
  ScenarioNode,
  SceneId,
} from "../../types/game";
import type { ModeChoice, ModeSceneId, ModeScenario } from "../../types/modeTest";

/**
 * 문제 은행 저작 도구.
 *
 * 340문항을 손으로 쓰다 보면 화면용 문구(짧은 라벨·설명·아이콘)를 매번 같은 방식으로
 * 반복하게 됩니다. 그래서 상황·보기의 "내용"만 적고, 화면에 필요한 잔가지
 * (아이콘·이모지 기본값·선택 직후 한마디·id)는 여기서 규칙대로 채웁니다.
 *
 * 규칙
 *  - 한 문항은 네 축 중 하나(axis)를 재는 문항입니다. 보기의 선택지는 그 축의
 *    양 끝(E↔I)으로 갈라지고, 세 번째 보기는 한쪽으로 살짝 기운 중간 선택입니다.
 *  - lite·deep 보기에는 심층 코드(LG/UT/ST/AN)를 하나씩 붙여, 이어하기(라이트 → 심층)
 *    에서도 심층 점수가 비지 않게 합니다.
 */

export type Delta = Partial<Record<MbtiAxis, number>>;

/** "E" 처럼 글자 하나를 주면 그 축으로 3점, 객체를 주면 그대로 씁니다. */
export type Deal = MbtiAxis | Delta;

export const PAIR_OF_AXIS: Record<MbtiAxis, MbtiPairKey> = {
  E: "EI",
  I: "EI",
  S: "SN",
  N: "SN",
  T: "TF",
  F: "TF",
  J: "JP",
  P: "JP",
};

export const AXIS_PAIRS: MbtiPairKey[] = ["EI", "SN", "TF", "JP"];

export function toDelta(deal: Deal): Delta {
  if (typeof deal === "string") return { [deal]: 3 };
  return { ...deal };
}

/** 보기 그림은 그 선택이 기울어진 축으로 정합니다. */
const ICON_BY_AXIS: Record<MbtiAxis, ChoiceIconId> = {
  E: "megaphone",
  I: "whisper",
  S: "magnifier",
  N: "bolt",
  T: "calculator",
  F: "heart",
  J: "calendar",
  P: "shuffle",
};

function iconFor(delta: Delta): ChoiceIconId {
  const first = (Object.keys(delta) as MbtiAxis[])[0];
  return first ? ICON_BY_AXIS[first] : "check";
}

const KIDS_FEEDBACK: Record<MbtiAxis, string[]> = {
  E: ["먼저 다가가는 용기!", "우리 반 에너지 담당!", "먼저 말 거는 쪽!", "손 들 때 제일 빠름!"],
  I: ["조용히 생각하는 힘!", "혼자만의 시간도 좋아!", "말보다 마음이 먼저!", "차분히 살피는 쪽!"],
  S: ["눈앞의 것부터 하나씩!", "본 것부터 차근차근!", "직접 해 보는 힘!", "자세히 보는 눈!"],
  N: ["상상력이 최고야!", "머릿속에 그림이 그려져!", "새로운 생각 발견!", "아이디어가 반짝!"],
  T: ["맞는지부터 따져 봐!", "이치대로 하면 편해!", "왜 그런지 궁금해!", "깔끔한 판단!"],
  F: ["친구 마음을 먼저 생각!", "다정한 쪽!", "같이 마음 쓰는 사람!", "마음이 먼저 움직여!"],
  J: ["미리 정하면 든든!", "순서대로 하면 쉬워!", "계획 세운 사람!", "미리 준비 완료!"],
  P: ["즐겁게 하는 게 최고!", "그때그때 재밌게!", "자유롭게 해 봐!", "신나게 가 보자!"],
};

const MZ_FEEDBACK: Record<MbtiAxis, string[]> = {
  E: ["먼저 말 트는 쪽이 임자.", "인싸력 발동.", "분위기 메이커네요.", "먼저 다가가는 게 답."],
  I: ["혼자가 편한 사람.", "조용히 오는 게 좋아.", "내 세계 수호 완료.", "말 아끼는 스타일."],
  S: ["현실 체크 완료.", "팩트부터 보는 편.", "눈앞의 것부터.", "디테일 살아 있네."],
  N: ["상상력 낭비 없네.", "머릿속은 늘 미래.", "아이디어 부자.", "설렘 우선주의."],
  T: ["칼같은 판단.", "이성 모드 켜짐.", "효율 우선.", "군더더기 없음."],
  F: ["마음이 먼저 가는 사람.", "정 많은 스타일.", "눈치 백단.", "사람이 먼저."],
  J: ["계획형 인간.", "미리 끝낸 사람.", "체크리스트 소환.", "든든한 준비성."],
  P: ["즉흥이 최고.", "그때그때 살아.", "자유로운 영혼.", "플렉스 마인드."],
};

const QUIZ_FEEDBACK: Record<MbtiAxis, string[]> = {
  E: ["먼저 말을 꺼냈어요", "사람 쪽으로 움직였어요", "자리에서 먼저 나섰어요", "바로 대화를 열었어요"],
  I: ["혼자 정리하는 쪽을 택했어요", "조용히 살폈어요", "안으로 생각을 모았어요", "말을 아꼈어요"],
  S: ["본 것부터 확인했어요", "지금 있는 것부터 셌어요", "사실 쪽을 잡았어요", "눈앞의 일부터 했어요"],
  N: ["앞을 내다봤어요", "다른 가능성을 봤어요", "그림을 먼저 그렸어요", "새로운 쪽으로 갔어요"],
  T: ["기준으로 따졌어요", "맞는지부터 봤어요", "숫자로 확인했어요", "한 걸음 물러나 봤어요"],
  F: ["사람을 먼저 봤어요", "마음을 먼저 챙겼어요", "관계를 지켰어요", "온도를 맞췄어요"],
  J: ["순서를 정했어요", "미리 잡아 뒀어요", "계획대로 갔어요", "기준을 세웠어요"],
  P: ["그때그때 맞췄어요", "흐름을 따라갔어요", "열어 두고 봤어요", "한 번에 정하지 않았어요"],
};

function feedbackFor(kind: "kids" | "mz" | "quiz", deal: Deal, seed: number): string {
  const axis = (typeof deal === "string" ? deal : (Object.keys(deal)[0] as MbtiAxis)) ?? "E";
  const table = kind === "kids" ? KIDS_FEEDBACK : kind === "mz" ? MZ_FEEDBACK : QUIZ_FEEDBACK;
  const options = table[axis];
  return options[seed % options.length];
}

/* ------------------------------------------------------------------ *
 * 정밀 테스트(라이트·심층)
 * ------------------------------------------------------------------ */

export type LiteChoiceSeed = [
  /** 결과·스크린리더용 전체 문장 */
  label: string,
  /** 버튼에 굵게 보이는 2~5단어 */
  short: string,
  /** 버튼 아래 한 줄 설명 (무슨 뜻인지) */
  detail: string,
  /** 이 선택이 기울어진 축 */
  deal: Deal,
  /** 심층 코드 (LG·UT·ST·AN) */
  code: DeepCode,
];

export interface LiteSeed {
  axis: MbtiPairKey;
  scene: SceneId;
  /** 12~24자 한 줄 상황 */
  headline: string;
  /** 장면 속 인물의 한마디 */
  bubble: string;
  /** 상황 카드 아래 한 줄 단서 */
  clue: string;
  choices: LiteChoiceSeed[];
}

export interface QuizScenario extends ScenarioNode {
  /** 이 문항이 재는 축 */
  axis: MbtiPairKey;
}

/** 장면 그림에 맞는 상황 분류 (화면의 작은 색 라벨) */
const CATEGORY_BY_SCENE: Record<SceneId, ScenarioNode["category"]> = {
  "server-night": "crisis",
  "waiting-mail": "uncertainty",
  "party-claim": "social",
  "money-crossroads": "resource",
  "office-door": "rule",
  "dead-laptop": "crisis",
  "job-offers": "uncertainty",
  "meeting-number": "social",
  "fire-alarm": "crisis",
  "team-gap": "resource",
  "startup-offer": "uncertainty",
  "blame-meeting": "social",
  "audit-papers": "rule",
  "midnight-deadline": "crisis",
  "two-offers": "resource",
  commute: "uncertainty",
  permission: "rule",
  "proposal-desk": "social",
  quiz: "resource",
};

/** 문항 한 줄 정의 (파일마다 반복되는 키 이름을 줄이려고 둔 도우미) */
export const lite = (
  axis: MbtiPairKey,
  scene: SceneId,
  headline: string,
  bubble: string,
  clue: string,
  choices: LiteChoiceSeed[],
): LiteSeed => ({ axis, scene, headline, bubble, clue, choices });

/** 어린이·MZ 문항 한 줄 정의 */
export const mode = (
  axis: MbtiPairKey,
  scene: ModeSceneId,
  headline: string,
  bubble: string,
  clue: string,
  choices: ModeChoiceSeed[],
): ModeSeed => ({ axis, scene, headline, bubble, clue, choices });

export function buildLite(mode: "lite" | "deep", prefix: string, seeds: readonly LiteSeed[]): QuizScenario[] {
  return seeds.map((seed, index) => {
    const id = `${prefix}${String(index + 1).padStart(3, "0")}`;
    const choices: ChoiceOption[] = seed.choices.map(([label, short, detail, deal, code], choiceIndex) => {
      const delta = toDelta(deal);
      return {
        id: `${id}-${String.fromCharCode(97 + choiceIndex)}`,
        label,
        shortLabel: short,
        detail,
        icon: iconFor(delta),
        microFeedback: feedbackFor("quiz", deal, index * 3 + choiceIndex),
        mbtiDelta: delta,
        deepDelta: { [code]: 3 } as Partial<Record<DeepCode, number>>,
      };
    });

    return {
      id,
      mode,
      axis: seed.axis,
      category: CATEGORY_BY_SCENE[seed.scene] ?? "uncertainty",
      headline: seed.headline,
      scene: seed.scene,
      bubble: seed.bubble,
      clue: seed.clue,
      prompt: seed.clue,
      choices,
    };
  });
}

/* ------------------------------------------------------------------ *
 * 어린이·MZ 테스트
 * ------------------------------------------------------------------ */

export type ModeChoiceSeed = [
  label: string,
  short: string,
  detail: string,
  emoji: string,
  deal: Deal,
];

export interface ModeSeed {
  axis: MbtiPairKey;
  scene: ModeSceneId;
  headline: string;
  bubble: string;
  clue: string;
  choices: ModeChoiceSeed[];
}

export interface ModeQuestion extends ModeScenario {
  axis: MbtiPairKey;
}

export function buildMode(
  kind: "kids" | "mz",
  prefix: string,
  seeds: readonly ModeSeed[],
): ModeQuestion[] {
  return seeds.map((seed, index) => {
    const id = `${prefix}${String(index + 1).padStart(3, "0")}`;
    const choices: ModeChoice[] = seed.choices.map(([label, short, detail, emoji, deal], choiceIndex) => ({
      id: `${id}-${String.fromCharCode(97 + choiceIndex)}`,
      label,
      shortLabel: short,
      detail,
      emoji,
      microFeedback: feedbackFor(kind, deal, index * 3 + choiceIndex),
      mbtiDelta: toDelta(deal),
    }));

    return {
      id,
      axis: seed.axis,
      scene: seed.scene,
      headline: seed.headline,
      bubble: seed.bubble,
      clue: seed.clue,
      choices,
    };
  });
}
