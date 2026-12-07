import type { SurvivalItem } from "../../types/survival";

/**
 * 🎒 태린's 서바이벌 MBTI — 아이템 30개.
 *
 * 집이나 교실에서 한 번쯤 만나 본 물건만 골랐습니다. 점수는 붙이지 않습니다.
 * "같은 물건이라도 어떻게 쓰느냐"를 AI가 보기 때문입니다.
 */
export const SURVIVAL_ITEMS: SurvivalItem[] = [
  { id: "pencil", name: "연필", emoji: "✏️", note: "쓰고, 찌르고, 부러뜨릴 수도 있어요" },
  { id: "eraser", name: "지우개", emoji: "🧽", note: "글씨와 흔적을 지울 수 있어요" },
  { id: "duct-tape", name: "덕트테이프", emoji: "🩹", note: "무엇이든 붙이고 고칠 수 있어요" },
  { id: "mirror", name: "손거울", emoji: "🪞", note: "빛을 반사하거나 뒤를 살필 수 있어요" },
  { id: "flashlight", name: "손전등", emoji: "🔦", note: "어두운 곳을 환하게 비춰요" },
  { id: "jumprope", name: "줄넘기", emoji: "🪢", note: "길고 튼튼한 줄이에요" },
  { id: "jelly", name: "딸기 젤리", emoji: "🍓", note: "달콤한 간식, 배고플 때 최고" },
  { id: "compass", name: "나침반", emoji: "🧭", note: "어디가 북쪽인지 알려 줘요" },
  { id: "bottle", name: "빈 물병", emoji: "🫙", note: "물을 담거나 무언가를 모을 수 있어요" },
  { id: "magnifier", name: "돋보기", emoji: "🔍", note: "작은 것을 크게 볼 수 있어요" },
  { id: "whistle", name: "호루라기", emoji: "📢", note: "멀리까지 큰 소리를 보낼 수 있어요" },
  { id: "foil", name: "알루미늄 호일", emoji: "🧻", note: "반짝이고, 물과 열을 막을 수 있어요" },
  { id: "rubberband", name: "고무줄", emoji: "➰", note: "늘어나고 튕기는 힘이 있어요" },
  { id: "magnet", name: "자석", emoji: "🧲", note: "쇠붙이를 끌어당겨요" },
  { id: "umbrella", name: "우산", emoji: "☂️", note: "비와 햇볕을 막아 줘요" },
  { id: "toothbrush", name: "칫솔", emoji: "🪥", note: "작고 뾰족한 털이 있어요" },
  { id: "match", name: "성냥", emoji: "🔥", note: "불을 붙일 수 있어요 (조심조심)" },
  { id: "colorpaper", name: "색종이", emoji: "🌈", note: "접고, 찢고, 색을 낼 수 있어요" },
  { id: "thread", name: "실타래", emoji: "🧵", note: "가늘고 길게 이어져요" },
  { id: "sticky", name: "스티커 메모", emoji: "🗒️", note: "붙이고, 표시를 남길 수 있어요" },
  { id: "spoon", name: "숟가락", emoji: "🥄", note: "뜨고, 파고, 두드릴 수 있어요" },
  { id: "cushion", name: "방석", emoji: "🛋️", note: "폭신하고 따뜻해요" },
  { id: "sunglasses", name: "선글라스", emoji: "🕶️", note: "눈을 햇빛과 먼지로부터 지켜요" },
  { id: "mosquito", name: "모기향", emoji: "🦟", note: "벌레가 싫어하는 냄새가 나요" },
  { id: "fan", name: "휴대용 선풍기", emoji: "🌬️", note: "시원한 바람을 만들 수 있어요" },
  { id: "cup", name: "종이컵", emoji: "🥤", note: "담고, 씌우고, 소리를 낼 수 있어요" },
  { id: "scarf", name: "스카프", emoji: "🧣", note: "따뜻하고 길쭉해요" },
  { id: "block", name: "블록", emoji: "🧱", note: "쌓고, 받치고, 던질 수 있어요" },
  { id: "balloon", name: "풍선", emoji: "🎈", note: "가볍고 크게 부풀어요" },
  { id: "soap", name: "비누", emoji: "🧼", note: "미끌미끌하고 거품이 나요" },
];

export const SURVIVAL_ITEM_BY_ID: Record<string, SurvivalItem> = SURVIVAL_ITEMS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<string, SurvivalItem>,
);

/** 고른 물건 id 3개를 실제 아이템으로 바꿉니다(모르는 id는 무시). */
export function resolveItems(ids: readonly string[]): SurvivalItem[] {
  return ids.map((id) => SURVIVAL_ITEM_BY_ID[id]).filter((item): item is SurvivalItem => Boolean(item));
}
