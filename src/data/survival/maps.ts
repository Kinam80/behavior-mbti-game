import type { SurvivalMap, SurvivalMapId } from "../../types/survival";

/**
 * 🎒 태린's 서바이벌 MBTI — 6개 지역(맵).
 *
 * 태린이가 고른 아마존·북극·화산을 중심으로, 무인도·지하 동굴·우주 정거장까지
 * 아이가 상상하기 쉬운 곳으로 채웠습니다.
 */
export const SURVIVAL_MAPS: SurvivalMap[] = [
  {
    id: "amazon",
    name: "아마존 정글",
    emoji: "🌿",
    tagline: "덩굴과 강, 배고픈 동물이 가득한 초록 숲",
    vibe: "잎사귀가 사각사각, 새소리가 가득해요",
    preview: "악어, 벌집, 진흙탕… 숲속 친구들이 기다려요",
  },
  {
    id: "arctic",
    name: "북극 얼음섬",
    emoji: "❄️",
    tagline: "눈과 얼음, 반짝이는 펭귄 마을",
    vibe: "바람이 휘이잉, 입김이 하얗게 나와요",
    preview: "갈라진 얼음, 눈보라, 아기 펭귄이 있어요",
  },
  {
    id: "volcano",
    name: "부글부글 화산 지대",
    emoji: "🌋",
    tagline: "연기와 용암, 뜨거운 돌이 굴러다니는 곳",
    vibe: "지글지글, 땅이 조금씩 흔들려요",
    preview: "용암, 화산재, 뜨거운 김을 조심해요",
  },
  {
    id: "island",
    name: "무인도 해변",
    emoji: "🏝️",
    tagline: "하얀 모래와 파도, 야자수 그늘",
    vibe: "철썩철썩, 갈매기가 끼룩끼룩",
    preview: "밀물, 게, 뜨거운 햇볕이 기다려요",
  },
  {
    id: "cave",
    name: "반짝이는 지하 동굴",
    emoji: "🪨",
    tagline: "수정처럼 빛나는 돌과 조용한 물소리",
    vibe: "똑똑, 물방울 소리가 메아리쳐요",
    preview: "박쥐, 깜깜한 길, 차오르는 물이 있어요",
  },
  {
    id: "space",
    name: "미래 우주 정거장",
    emoji: "🚀",
    tagline: "둥둥 떠다니는 물건과 반짝이는 별",
    vibe: "삐빅, 경보음이 울리고 별이 반짝여요",
    preview: "산소, 운석, 고장 난 로봇을 만나요",
  },
];

export const SURVIVAL_MAP_BY_ID: Record<SurvivalMapId, SurvivalMap> = SURVIVAL_MAPS.reduce(
  (acc, map) => {
    acc[map.id] = map;
    return acc;
  },
  {} as Record<SurvivalMapId, SurvivalMap>,
);

export function isSurvivalMapId(value: string): value is SurvivalMapId {
  return value in SURVIVAL_MAP_BY_ID;
}
