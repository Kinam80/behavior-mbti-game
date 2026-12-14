/**
 * 🌲 태린이 마을 2단계 — 채집·사냥·공방 제작 **기본 마스터**(서버가 닿지 않을 때의 대체 값).
 *
 * 서버(`office-server-v2/taerin_craft.py`)와 **같은 id·이름·자리·레시피**를 적어 둡니다.
 * 서버가 살아 있으면 `fetchCraftMaster()` 가 서버 값을 쓰고, 이 값은
 *  - 첫 화면을 서버 응답 전에 먼저 그릴 때(깜빡임 방지)
 *  - 서버가 잠시 꺼졌을 때(사무실 PC 재시작 등)
 * 에 쓰입니다. 그래서 필드 좌표(`x`,`z`)도 여기가 기준입니다.
 */

export type CraftKind =
  | "material"
  | "part"
  | "processed"
  | "furniture"
  | "snack"
  | "tool"
  | "decor"
  | "weapon"
  | "armor"
  | "outfit";

export interface FallbackDrop {
  item: string;
  lo: number;
  hi: number;
  chance: number;
  rare?: boolean;
}

export interface FallbackNode {
  id: string;
  zone: string;
  name: string;
  emoji: string;
  tool: "axe" | "pickaxe" | "rod" | "hand";
  respawn: number;
  x: number;
  z: number;
  drops: FallbackDrop[];
}

export interface FallbackMonster {
  id: string;
  zone: string;
  name: string;
  emoji: string;
  respawn: number;
  x: number;
  z: number;
  look: string;
  hp: number;
  drops: FallbackDrop[];
}

export interface FallbackZone {
  id: string;
  name: string;
  short: string;
  emoji: string;
  level: number;
  difficulty: string;
  desc: string;
  ground: string;
  sky: string;
  nodes: FallbackNode[];
  monsters: FallbackMonster[];
}

export interface FallbackItem {
  id: string;
  name: string;
  emoji: string;
  kind: CraftKind;
  desc: string;
  w?: number;
  h?: number;
  /** 무기·갑옷 — 장비칸에 들어갈 장비 id */
  gear?: string;
  /** 옷·소품 — 아바타 칸과 그 칸의 값 */
  part?: string;
  value?: string;
}

export interface FallbackRecipe {
  id: string;
  station: "process" | "build";
  out: string;
  out_qty: number;
  cost: [string, number][];
}

const BASE_ZONES: FallbackZone[] = [
  {
    id: "forest",
    name: "속삭임의 숲 & 호수",
    short: "숲",
    emoji: "🌲",
    level: 1,
    difficulty: "입문",
    desc: "나무를 베고 풀을 뜯고 호수에서 낚시하는 초록 구역",
    ground: "#7fc27a",
    sky: "#cfeeff",
    nodes: [
      {
        id: "forest-oak",
        zone: "forest",
        name: "큰 참나무",
        emoji: "🌳",
        tool: "axe",
        respawn: 75,
        x: -7,
        z: -4,
        drops: [
          { item: "log", lo: 1, hi: 2, chance: 1 },
          { item: "branch", lo: 0, hi: 1, chance: 0.6 },
        ],
      },
      {
        id: "forest-bush",
        zone: "forest",
        name: "들풀 덤불",
        emoji: "🌾",
        tool: "hand",
        respawn: 60,
        x: 5.5,
        z: -1,
        drops: [
          { item: "fiber", lo: 1, hi: 2, chance: 1 },
          { item: "cotton", lo: 0, hi: 1, chance: 0.5 },
          { item: "berry", lo: 0, hi: 1, chance: 0.55 },
        ],
      },
      {
        id: "forest-lake",
        zone: "forest",
        name: "속삭임 호수",
        emoji: "🎣",
        tool: "rod",
        respawn: 90,
        x: 3.0,
        z: 5.6,
        drops: [
          { item: "fish", lo: 1, hi: 2, chance: 1 },
          { item: "fiber", lo: 0, hi: 1, chance: 0.25 },
        ],
      },
    ],
    monsters: [
      {
        id: "forest-slime",
        zone: "forest",
        name: "숲 슬라임",
        emoji: "🟢",
        respawn: 12,
        x: -3,
        z: 2.5,
        look: "slime",
        hp: 2,
        drops: [
          { item: "fiber", lo: 1, hi: 2, chance: 0.7 },
          { item: "cotton", lo: 1, hi: 1, chance: 0.5 },
          { item: "cog", lo: 0, hi: 1, chance: 0.05 },
          { item: "craft-plant-glow", lo: 1, hi: 1, chance: 0.015, rare: true },
        ],
      },
      {
        id: "forest-squirrel",
        zone: "forest",
        name: "다람쥐 요정",
        emoji: "🐿️",
        respawn: 15,
        x: 4,
        z: 3.5,
        look: "squirrel",
        hp: 2,
        drops: [
          { item: "branch", lo: 1, hi: 2, chance: 0.8 },
          { item: "berry", lo: 1, hi: 1, chance: 0.6 },
          { item: "glow-core", lo: 0, hi: 1, chance: 0.05 },
          { item: "craft-sofa-star", lo: 1, hi: 1, chance: 0.012, rare: true },
        ],
      },
    ],
  },
  {
    id: "mountain",
    name: "거친 돌산 & 광산",
    short: "돌산",
    emoji: "⛰️",
    level: 2,
    difficulty: "중급",
    desc: "바위를 캐고 광맥에서 철·구리·수정을 캐는 회색 구역",
    ground: "#b9ab97",
    sky: "#dfeaf2",
    nodes: [
      {
        id: "mountain-rock",
        zone: "mountain",
        name: "돌무더기",
        emoji: "🪨",
        tool: "pickaxe",
        respawn: 60,
        x: -4,
        z: 3,
        drops: [{ item: "stone", lo: 1, hi: 3, chance: 1 }],
      },
      {
        id: "mountain-iron",
        zone: "mountain",
        name: "철광맥",
        emoji: "⛏️",
        tool: "pickaxe",
        respawn: 90,
        x: 6.5,
        z: -3,
        drops: [
          { item: "iron-ore", lo: 1, hi: 2, chance: 1 },
          { item: "stone", lo: 0, hi: 1, chance: 0.5 },
        ],
      },
      {
        id: "mountain-copper",
        zone: "mountain",
        name: "구리 광맥",
        emoji: "🟠",
        tool: "pickaxe",
        respawn: 90,
        x: -7.5,
        z: -6,
        drops: [{ item: "copper-ore", lo: 1, hi: 2, chance: 1 }],
      },
      {
        id: "mountain-crystal",
        zone: "mountain",
        name: "수정 동굴",
        emoji: "💎",
        tool: "pickaxe",
        respawn: 110,
        x: 2.5,
        z: -8.5,
        drops: [
          { item: "quartz", lo: 1, hi: 1, chance: 1 },
          { item: "magic-crystal", lo: 0, hi: 1, chance: 0.2 },
        ],
      },
    ],
    monsters: [
      {
        id: "mountain-golem",
        zone: "mountain",
        name: "바위 골렘",
        emoji: "🗿",
        respawn: 20,
        x: 0,
        z: -1,
        look: "golem",
        hp: 3,
        drops: [
          { item: "stone", lo: 1, hi: 2, chance: 0.9 },
          { item: "cool-core", lo: 1, hi: 1, chance: 0.35 },
          { item: "iron-ore", lo: 1, hi: 1, chance: 0.3 },
          { item: "craft-lamp-moon", lo: 1, hi: 1, chance: 0.012, rare: true },
        ],
      },
      {
        id: "mountain-bat",
        zone: "mountain",
        name: "광산 박쥐",
        emoji: "🦇",
        respawn: 14,
        x: -2,
        z: 5,
        look: "bat",
        hp: 2,
        drops: [
          { item: "cog", lo: 1, hi: 1, chance: 0.5 },
          { item: "scrap", lo: 1, hi: 1, chance: 0.4 },
          { item: "cool-core", lo: 0, hi: 1, chance: 0.1 },
        ],
      },
    ],
  },
  {
    id: "ruins",
    name: "고대 유적 외곽",
    short: "유적",
    emoji: "🏛️",
    level: 3,
    difficulty: "상급",
    desc: "무너진 기계와 수정탑, 수호자가 지키는 보랏빛 구역",
    ground: "#a99ac2",
    sky: "#e6dcf5",
    nodes: [
      {
        id: "ruins-gold",
        zone: "ruins",
        name: "금빛 광맥",
        emoji: "✨",
        tool: "pickaxe",
        respawn: 120,
        x: -6.5,
        z: -5.5,
        drops: [{ item: "gold-ore", lo: 1, hi: 2, chance: 1 }],
      },
      {
        id: "ruins-scrap",
        zone: "ruins",
        name: "무너진 기계",
        emoji: "⚙️",
        tool: "pickaxe",
        respawn: 70,
        x: 5,
        z: 4,
        drops: [
          { item: "scrap", lo: 1, hi: 2, chance: 1 },
          { item: "cog", lo: 0, hi: 1, chance: 0.35 },
        ],
      },
      {
        id: "ruins-crystal",
        zone: "ruins",
        name: "유적 수정탑",
        emoji: "🔮",
        tool: "pickaxe",
        respawn: 110,
        x: 1,
        z: -6,
        drops: [
          { item: "magic-crystal", lo: 1, hi: 1, chance: 1 },
          { item: "quartz", lo: 0, hi: 1, chance: 0.4 },
        ],
      },
      {
        id: "ruins-chest",
        zone: "ruins",
        name: "고대 상자",
        emoji: "📦",
        tool: "hand",
        respawn: 120,
        x: -3,
        z: 2,
        drops: [
          { item: "circuit", lo: 0, hi: 1, chance: 0.6 },
          { item: "gold-ore", lo: 0, hi: 1, chance: 0.25 },
          { item: "scrap", lo: 1, hi: 2, chance: 1 },
        ],
      },
    ],
    monsters: [
      {
        id: "ruins-guardian",
        zone: "ruins",
        name: "유적 수호자",
        emoji: "🛡️",
        respawn: 22,
        x: 0,
        z: 0.5,
        look: "guardian",
        hp: 4,
        drops: [
          { item: "circuit", lo: 1, hi: 1, chance: 0.5 },
          { item: "glow-core", lo: 1, hi: 1, chance: 0.25 },
          { item: "gold-ore", lo: 1, hi: 1, chance: 0.2 },
          { item: "craft-clock-gear", lo: 1, hi: 1, chance: 0.012, rare: true },
        ],
      },
      {
        id: "ruins-spark",
        zone: "ruins",
        name: "번개 정령",
        emoji: "⚡",
        respawn: 18,
        x: 4.5,
        z: -2.5,
        look: "spark",
        hp: 2,
        drops: [
          { item: "glow-core", lo: 1, hi: 1, chance: 0.4 },
          { item: "magic-crystal", lo: 0, hi: 1, chance: 0.25 },
          { item: "quartz", lo: 1, hi: 1, chance: 0.3 },
        ],
      },
    ],
  },
];

/**
 * 노드·몬스터를 넓어진 필드에 맞게 늘립니다(v3.5.0).
 *
 * - 노드는 구역마다 8~12곳, 몬스터는 6~10마리 — 서버도 같은 함수를 씁니다.
 * - 리스폰은 **10~20초**로 짧게 돌아갑니다(예전 60~120초).
 * - `respawn` 은 자리(순서)로 정해지므로 프론트·서버가 언제나 같은 값입니다.
 */
export function expandNodes(base: FallbackNode[]): FallbackNode[] {
  const out: FallbackNode[] = [];
  for (const node of base) {
    for (const copy of NODE_COPIES) {
      const spot = placeOnField(node.x + copy.dx, node.z + copy.dz);
      out.push({
        ...node,
        id: `${node.id}${copy.suffix}`,
        x: spot.x,
        z: spot.z,
        respawn: 12 + ((out.length * 3) % 9),
      });
    }
  }
  return out;
}

export function expandMonsters(base: FallbackMonster[]): FallbackMonster[] {
  const out: FallbackMonster[] = [];
  for (const monster of base) {
    for (const copy of MONSTER_COPIES) {
      const spot = placeOnField(monster.x + copy.dx, monster.z + copy.dz);
      out.push({
        ...monster,
        id: `${monster.id}${copy.suffix}`,
        x: spot.x,
        z: spot.z,
        respawn: 10 + ((out.length * 2) % 7),
      });
    }
  }
  return out;
}

export const FALLBACK_ITEMS: FallbackItem[] = [
  { id: "log", name: "원목", emoji: "🪵", kind: "material", desc: "숲의 큰 나무에서 베어 낸 통나무" },
  { id: "branch", name: "나뭇가지", emoji: "🌿", kind: "material", desc: "작은 도구와 연료로 쓰는 가지" },
  { id: "fiber", name: "식물 섬유", emoji: "🧵", kind: "material", desc: "풀과 덤불에서 뽑은 질긴 섬유" },
  { id: "cotton", name: "솜", emoji: "☁️", kind: "material", desc: "푹신한 쿠션과 소파 속을 채우는 솜" },
  { id: "berry", name: "야생 딸기", emoji: "🍓", kind: "material", desc: "숲 덤불에서 따는 새콤한 열매" },
  { id: "fish", name: "생선", emoji: "🐟", kind: "material", desc: "속삭임 호수에서 낚은 은빛 물고기" },
  { id: "stone", name: "석재", emoji: "🪨", kind: "material", desc: "돌산에서 캔 단단한 돌" },
  { id: "iron-ore", name: "철광석", emoji: "⛏️", kind: "material", desc: "철광맥에서 캔 검붉은 광석" },
  { id: "copper-ore", name: "구리광석", emoji: "🟠", kind: "material", desc: "구리 광맥에서 캔 주황빛 광석" },
  { id: "quartz", name: "석영", emoji: "💠", kind: "material", desc: "수정 동굴에서 캔 맑은 결정" },
  { id: "gold-ore", name: "금광석", emoji: "✨", kind: "material", desc: "유적의 금빛 광맥에서만 캔 광석" },
  { id: "scrap", name: "고철", emoji: "🔧", kind: "material", desc: "무너진 기계에서 주운 고철 조각" },
  { id: "magic-crystal", name: "마력 수정", emoji: "🔮", kind: "material", desc: "유적 수정탑에 맺힌 보랏빛 수정" },
  { id: "tool-axe", name: "도끼", emoji: "🪓", kind: "tool", desc: "나무를 베는 도구 — 큰 참나무 앞에서 자동으로 들어요" },
  { id: "tool-pickaxe", name: "곡괭이", emoji: "⛏️", kind: "tool", desc: "광맥을 캐는 도구 — 돌·광맥 앞에서 자동으로 들어요" },
  { id: "tool-rod", name: "낚싯대", emoji: "🎣", kind: "tool", desc: "물고기를 낚는 도구 — 호수 앞에서 자동으로 들어요" },
  { id: "tool-hands", name: "맨손", emoji: "✋", kind: "tool", desc: "덤불·상자를 뒤지는 손" },
  { id: "cog", name: "정밀 톱니", emoji: "⚙️", kind: "part", desc: "광산 박쥐와 기계에서 나온 작은 톱니" },
  { id: "circuit", name: "회로 기판", emoji: "🧩", kind: "part", desc: "유적 수호자의 몸에서 나온 회로" },
  { id: "glow-core", name: "발광 코어", emoji: "💡", kind: "part", desc: "번개 정령의 반짝이는 핵" },
  { id: "cool-core", name: "냉각 코어", emoji: "❄️", kind: "part", desc: "바위 골렘의 차가운 심장" },
  { id: "trophy", name: "사냥 전리품", emoji: "🏅", kind: "part", desc: "어떤 몬스터에게서도 아주 가끔 나오는 기념품" },
  { id: "plank", name: "판자", emoji: "🟫", kind: "processed", desc: "원목을 말려 곱게 다듬은 판자" },
  { id: "brick", name: "벽돌", emoji: "🧱", kind: "processed", desc: "석재와 섬유를 섞어 구운 벽돌" },
  { id: "iron-ingot", name: "철괴", emoji: "🔩", kind: "processed", desc: "철광석을 녹여 굳힌 단단한 덩어리" },
  { id: "copper-wire", name: "구리선", emoji: "🧵", kind: "processed", desc: "구리광석을 뽑아 만든 가는 전선" },
  { id: "glass", name: "강화 유리", emoji: "🪟", kind: "processed", desc: "석영을 녹여 만든 투명한 유리" },
  { id: "gold-ingot", name: "금괴", emoji: "🥇", kind: "processed", desc: "금광석을 정성껏 녹인 반짝이는 금" },
  { id: "craft-tv-wall", name: "벽걸이 TV", emoji: "📺", kind: "furniture", desc: "집 벽에 거는 커다란 화면", w: 2, h: 1 },
  { id: "craft-console", name: "게임 콘솔", emoji: "🎮", kind: "furniture", desc: "친구와 같이 하는 미니 게임기", w: 1, h: 1 },
  { id: "craft-lamp-moon", name: "달빛 무드등", emoji: "🌙", kind: "furniture", desc: "밤에 은은하게 빛나는 스탠드", w: 1, h: 1 },
  { id: "craft-sofa-star", name: "별빛 소파", emoji: "🛋️", kind: "furniture", desc: "별가루를 넣은 폭신한 소파", w: 2, h: 1 },
  { id: "craft-aquarium", name: "대형 수족관", emoji: "🐠", kind: "furniture", desc: "물고기가 헤엄치는 큰 어항", w: 2, h: 1 },
  { id: "craft-shelf-wall", name: "벽면 진열장", emoji: "📚", kind: "furniture", desc: "책과 소품을 가지런히 놓는 진열장", w: 2, h: 2 },
  { id: "craft-clock-gear", name: "톱니 시계", emoji: "🕰️", kind: "furniture", desc: "톱니가 돌아가는 뻐꾸기 시계", w: 1, h: 1 },
  { id: "craft-plant-glow", name: "빛나는 화분", emoji: "🪴", kind: "furniture", desc: "마력으로 은은히 빛나는 화분", w: 1, h: 1 },
  { id: "craft-washer", name: "미니 세탁기", emoji: "🧺", kind: "furniture", desc: "작지만 힘센 세탁기", w: 1, h: 2 },
  /* v3.9.2 — 만들면 **옷장**으로 바로 걸리는 옷·소품 */
  { id: "craft-outfit-apron", name: "공방 앞치마", emoji: "🧵", kind: "outfit", desc: "판자와 솜으로 지은 작업복", part: "outfit", value: "overalls|butter" },
  { id: "craft-outfit-cardigan", name: "라벤더 가디건", emoji: "🧶", kind: "outfit", desc: "구리선으로 잔 무늬를 넣은 가디건", part: "outfit", value: "cardigan|lavender" },
  { id: "craft-acc-headphones", name: "공방 헤드셋", emoji: "🎧", kind: "outfit", desc: "톱니로 만든 귀마개 헤드셋", part: "accessory", value: "headphones" },
  { id: "craft-back-butterfly", name: "수정 나비 날개", emoji: "🦋", kind: "outfit", desc: "수정 가루를 뿌린 반짝 날개", part: "back", value: "butterfly" },
  /* v3.9.2 — 만들면 **무기·갑옷 장비칸**으로 바로 들어가는 장비 */
  { id: "craft-sword-moon", name: "달빛 장검", emoji: "🗡️", kind: "weapon", desc: "은빛 판자를 벼려 만든 긴 검", gear: "weapon-moon-blade" },
  { id: "craft-hammer-star", name: "별빛 망치", emoji: "🔨", kind: "weapon", desc: "금괴를 두드려 만든 묵직한 망치", gear: "weapon-star-hammer" },
  { id: "craft-armor-bark", name: "나무껍질 갑옷", emoji: "🥋", kind: "armor", desc: "벽돌과 섬유로 짠 단단한 조끼", gear: "armor-bark-vest" },
  { id: "craft-armor-crystal", name: "수정 갑주", emoji: "💎", kind: "armor", desc: "석영을 녹여 입힌 반짝 갑옷", gear: "armor-crystal-mail" },
  { id: "snack-berry-jam", name: "숲 딸기 잼", emoji: "🍓", kind: "snack", desc: "따끈한 빵에 발라 먹는 잼" },
  { id: "snack-grilled-fish", name: "노릇 생선구이", emoji: "🍽️", kind: "snack", desc: "숯불에 노릇하게 구운 생선" },
  { id: "snack-star-candy", name: "별사탕", emoji: "🍬", kind: "snack", desc: "입에 넣으면 반짝이는 사탕" },
];

export const FALLBACK_RECIPES: FallbackRecipe[] = [
  { id: "plank", station: "process", out: "plank", out_qty: 1, cost: [["log", 2]] },
  { id: "brick", station: "process", out: "brick", out_qty: 1, cost: [["stone", 2], ["fiber", 1]] },
  { id: "iron-ingot", station: "process", out: "iron-ingot", out_qty: 1, cost: [["iron-ore", 2], ["stone", 1]] },
  { id: "copper-wire", station: "process", out: "copper-wire", out_qty: 1, cost: [["copper-ore", 2]] },
  { id: "glass", station: "process", out: "glass", out_qty: 1, cost: [["quartz", 2], ["stone", 1]] },
  { id: "gold-ingot", station: "process", out: "gold-ingot", out_qty: 1, cost: [["gold-ore", 2]] },
  { id: "build-tv-wall", station: "build", out: "craft-tv-wall", out_qty: 1, cost: [["plank", 2], ["glass", 2], ["circuit", 1], ["copper-wire", 1]] },
  { id: "build-console", station: "build", out: "craft-console", out_qty: 1, cost: [["plank", 1], ["circuit", 2], ["copper-wire", 1], ["glow-core", 1]] },
  { id: "build-lamp-moon", station: "build", out: "craft-lamp-moon", out_qty: 1, cost: [["copper-wire", 1], ["glass", 1], ["glow-core", 1], ["quartz", 1]] },
  { id: "build-sofa-star", station: "build", out: "craft-sofa-star", out_qty: 1, cost: [["plank", 2], ["cotton", 3], ["gold-ingot", 1]] },
  { id: "build-aquarium", station: "build", out: "craft-aquarium", out_qty: 1, cost: [["glass", 3], ["iron-ingot", 1], ["fish", 3]] },
  { id: "build-shelf-wall", station: "build", out: "craft-shelf-wall", out_qty: 1, cost: [["plank", 3], ["brick", 2], ["iron-ingot", 1]] },
  { id: "build-clock-gear", station: "build", out: "craft-clock-gear", out_qty: 1, cost: [["cog", 2], ["copper-wire", 2], ["gold-ingot", 1]] },
  { id: "build-plant-glow", station: "build", out: "craft-plant-glow", out_qty: 1, cost: [["brick", 1], ["fiber", 2], ["magic-crystal", 1]] },
  { id: "build-washer", station: "build", out: "craft-washer", out_qty: 1, cost: [["iron-ingot", 2], ["copper-wire", 1], ["glass", 1]] },
  { id: "build-outfit-apron", station: "build", out: "craft-outfit-apron", out_qty: 1, cost: [["fiber", 3], ["cotton", 2]] },
  { id: "build-outfit-cardigan", station: "build", out: "craft-outfit-cardigan", out_qty: 1, cost: [["cotton", 3], ["copper-wire", 1]] },
  { id: "build-acc-headphones", station: "build", out: "craft-acc-headphones", out_qty: 1, cost: [["cog", 1], ["copper-wire", 1], ["plank", 1]] },
  { id: "build-back-butterfly", station: "build", out: "craft-back-butterfly", out_qty: 1, cost: [["glass", 1], ["magic-crystal", 1], ["fiber", 2]] },
  { id: "build-sword-moon", station: "build", out: "craft-sword-moon", out_qty: 1, cost: [["iron-ingot", 2], ["plank", 1], ["quartz", 1]] },
  { id: "build-hammer-star", station: "build", out: "craft-hammer-star", out_qty: 1, cost: [["gold-ingot", 1], ["iron-ingot", 2], ["cog", 1]] },
  { id: "build-armor-bark", station: "build", out: "craft-armor-bark", out_qty: 1, cost: [["brick", 2], ["fiber", 3]] },
  { id: "build-armor-crystal", station: "build", out: "craft-armor-crystal", out_qty: 1, cost: [["quartz", 3], ["iron-ingot", 1], ["gold-ingot", 1]] },
  { id: "snack-berry-jam", station: "build", out: "snack-berry-jam", out_qty: 1, cost: [["berry", 3], ["glass", 1]] },
  { id: "snack-grilled-fish", station: "build", out: "snack-grilled-fish", out_qty: 1, cost: [["fish", 2], ["fiber", 1]] },
  { id: "snack-star-candy", station: "build", out: "snack-star-candy", out_qty: 1, cost: [["berry", 2], ["cotton", 1]] },
];

/**
 * 필드 걷기 범위 — 3D 필드(taerinField3D)와 화면이 같은 값을 씁니다.
 *
 * v3.5.0 (2026-12-13 사용자 피드백): "집보다도 좁게 느껴진다 — 마을 정도로 넓혀라".
 * 기존 24×20.5 → **52×44**(가로·세로 모두 2배 이상)로 넓혔습니다.
 * 서버(`taerin_craft.py` expand_nodes/expand_monsters)도 같은 자리 규칙을 씁니다.
 */
export const FIELD_BOUNDS = { minX: -26, maxX: 26, minZ: -22, maxZ: 22 } as const;
/** 마을로 돌아가는 문 자리 */
export const FIELD_GATE = { x: -7.5, z: 20.4 } as const;
/** 필드에 처음 서는 자리 */
export const FIELD_SPAWN = { x: 0, z: 18.6 } as const;

/**
 * 넓어진 필드에 노드를 **같은 규칙으로 복제**합니다(v3.5.0).
 * - 기본 노드는 그대로 두고, 정해진 자리만큼 옮긴 사본을 더 만듭니다(`-b`, `-c`).
 * - 사본은 가운데 흙길·마을 문·시작 자리를 비켜 섭니다(걸어가다 막히지 않게).
 * - 서버도 **같은 id·같은 좌표**를 만들어야 3D 노드와 실제 채집 위치가 어긋나지 않습니다.
 */
export const NODE_COPIES: { suffix: string; dx: number; dz: number }[] = [
  { suffix: "", dx: 0, dz: 0 },
  { suffix: "-b", dx: -11.5, dz: 7.5 },
  { suffix: "-c", dx: 12.5, dz: -9.5 },
];

/** 몬스터 사본 자리 — 구역마다 2종 × 5 = 10마리 */
export const MONSTER_COPIES: { suffix: string; dx: number; dz: number }[] = [
  { suffix: "", dx: 0, dz: 0 },
  { suffix: "-b", dx: 9.5, dz: 7.5 },
  { suffix: "-c", dx: -10.5, dz: -7.5 },
  { suffix: "-d", dx: -13.5, dz: 11 },
  { suffix: "-e", dx: 14.5, dz: -12 },
];

/** 넓어진 필드의 노드·몬스터 리스폰 — 3분~6분 기다리지 않게 10~20초 */
export const FIELD_NODE_RESPAWN = 14;
export const FIELD_MONSTER_RESPAWN = 12;

const FIELD_MARGIN = 3.2;

/** 사본 자리를 다듬습니다 — 길 가운데·문 앞·시작 자리를 비켜 섭니다. */
export function placeOnField(x: number, z: number): { x: number; z: number } {
  let px = Math.max(FIELD_BOUNDS.minX + FIELD_MARGIN, Math.min(FIELD_BOUNDS.maxX - FIELD_MARGIN, x));
  let pz = Math.max(FIELD_BOUNDS.minZ + FIELD_MARGIN, Math.min(FIELD_BOUNDS.maxZ - FIELD_MARGIN, z));
  // 가운데 흙길(|x|<3.4)은 비워 둡니다 — 걷는 길에 나무·몬스터가 서면 막힙니다.
  if (Math.abs(px) < 3.4) px = px < 0 ? -3.4 : 3.4;
  // 마을 문·시작 자리 곁은 비웁니다.
  for (const spot of [FIELD_GATE, FIELD_SPAWN]) {
    const distance = Math.hypot(px - spot.x, pz - spot.z);
    if (distance > 0.001 && distance < 2.4) {
      px = spot.x + ((px - spot.x) / distance) * 2.4;
      pz = spot.z + ((pz - spot.z) / distance) * 2.4;
    }
  }
  return { x: Math.round(px * 10) / 10, z: Math.round(pz * 10) / 10 };
}

export const TOOL_LABEL: Record<string, { name: string; emoji: string }> = {
  axe: { name: "도끼", emoji: "🪓" },
  pickaxe: { name: "곡괭이", emoji: "⛏️" },
  rod: { name: "낚싯대", emoji: "🎣" },
  hand: { name: "맨손", emoji: "✋" },
};

export const KIND_LABEL: Record<string, string> = {
  material: "원재료",
  tool: "도구",
  part: "사냥 부품",
  processed: "가공품",
  furniture: "가구·전자제품",
  snack: "간식",
  decor: "꾸미기",
  weapon: "무기",
  armor: "갑옷",
  outfit: "옷·소품",
};

/**
 * 🏠 v3.9.2 — 만든 것이 **어느 보관함으로 바로 들어가는지**.
 * 서버(`taerin_craft.storage_for`)와 같은 값을 기기에도 적어 둡니다(서버가 꺼졌을 때 대비).
 */
export interface CraftStorage {
  id: "home" | "gear" | "closet" | "bag";
  label: string;
  emoji: string;
  where: string;
  message: string;
  /** 무기·갑옷만 — 빈 자리에 바로 착용했는지 */
  equipped?: boolean;
  slot?: string;
  slot_label?: string;
  gear?: string;
}

export const CRAFT_STORAGES: Record<CraftStorage["id"], CraftStorage> = {
  home: {
    id: "home",
    label: "내 집 가구 보관함",
    emoji: "🏠",
    where: "내 집 › 🛋️ 가구 배치",
    message: "내 집 가구 보관함에 넣었어요 — 내 집에서 바로 놓을 수 있어요",
  },
  gear: {
    id: "gear",
    label: "무기·갑옷 장비칸",
    emoji: "⚔️",
    where: "내 아바타 › ⚔️ 무기·갑옷",
    message: "무기·갑옷 장비칸에 넣었어요 — 아바타에서 바로 낄 수 있어요",
  },
  closet: {
    id: "closet",
    label: "옷장",
    emoji: "👗",
    where: "내 집 › 👗 옷장",
    message: "옷장에 넣었어요 — 내 집 옷장에서 바로 입을 수 있어요",
  },
  bag: {
    id: "bag",
    label: "가방",
    emoji: "🎒",
    where: "공동 작업실 › 🎒 가방",
    message: "가방에 넣었어요",
  },
};

/** 아이템 종류 → 보관함(서버가 보내 주지 않을 때의 기본값) */
export function storageForKind(kind: string): CraftStorage {
  if (kind === "furniture") return CRAFT_STORAGES.home;
  if (kind === "weapon" || kind === "armor") return CRAFT_STORAGES.gear;
  if (kind === "outfit") return CRAFT_STORAGES.closet;
  return CRAFT_STORAGES.bag;
}

/** 화면이 먼저 그리는 기본 마스터 — 노드·몬스터는 넓어진 필드 기준으로 늘려 둡니다. */
export const FALLBACK_ZONES: FallbackZone[] = BASE_ZONES.map((zone) => ({
  ...zone,
  nodes: expandNodes(zone.nodes),
  monsters: expandMonsters(zone.monsters),
}));
