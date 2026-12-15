/**
 * 🏰 v3.12.0 — **파티 던전 방**의 보스 10마리 · 무기/방어구 드롭 · 중복 합성(+1~+50).
 *
 * 2026-12-16 권기남 님 요청(#19511)
 *  - 던전 안에 **1번~10번 보스 10마리**. 1번이 가장 약하고 10번이 가장 강하다.
 *  - 보스를 잡으면 **무기 또는 방어구 1개**, 때로는 **아무것도 안 나오는 '꽝'**.
 *  - **1~5번** 보스는 단계별 **새 기본 무기 5종**과 그 단계 방어구.
 *  - **6~10번** 보스는 5번 무기를 바탕으로 **1강 · 2강 · 1광 · 2광 · 3광 · 4광** 처럼 강화된 무기와 상위 방어구.
 *  - 같은 무기를 아끼지 않고 **합치면 `+1` … `+50`** 까지 강화. 강화 단계가 높을수록
 *    **성공은 낮아지고 실패(유지·하락)·파괴(소실)는 높아지며**, 합성 전에 세 확률을 화면에 보여 준다.
 *
 * 이 파일은 **숫자와 규칙만** 정합니다(3D·화면은 이 값을 그대로 씁니다).
 * 보스 전투는 방 안에서만 도는 값이라 서버(`/api/taerin/**`)를 부르지 않습니다 —
 * 던전 보상·강화는 기기(localStorage)의 **던전 보관함**에 쌓이고, 마을에는
 * `taerinRoomLog` 로 **획득 아이템 + 행동 기록** 두 가지만 넘어갑니다.
 */

import { bossStats } from "./taerinBalance";

export type DungeonKind = "weapon" | "armor";

/** 강화 최고 단계 — 사용자 지시 `+50` */
export const DUNGEON_MAX_LEVEL = 50;
/** 같은 무기를 재료로 쓸 때 한 번에 오르는 단계 */
export const DUNGEON_MERGE_STEP = 1;

export interface DungeonGear {
  id: string;
  kind: DungeonKind;
  /** 강화 단계 앞에 붙는 이름 */
  name: string;
  emoji: string;
  /** 5번 보스까지 1~5단계, 6번부터 상위 장비 */
  tier: number;
  /** `기본` · `1강` · `1광` … */
  grade: string;
  /** 무기 = 한 방 공격력, 방어구 = 방어력 */
  power: number;
  /** 목록·모달의 테두리 색 */
  color: string;
  glow: string;
  desc: string;
}

/* ------------------------------------------------------------------ *\
 * 1~5번 보스 — 새 기본 무기 5종 + 단계 방어구
\* ------------------------------------------------------------------ */

export const DUNGEON_WEAPONS: DungeonGear[] = [
  {
    id: "dun-weapon-1",
    kind: "weapon",
    name: "강철 장검",
    emoji: "🗡️",
    tier: 1,
    grade: "기본",
    power: 8,
    color: "#9fb4c9",
    glow: "#dbe9f7",
    desc: "동굴 슬라임 왕의 이빨을 벼려 만든 첫 장검",
  },
  {
    id: "dun-weapon-2",
    kind: "weapon",
    name: "서리 도끼",
    emoji: "🪓",
    tier: 2,
    grade: "기본",
    power: 12,
    color: "#7fd0ea",
    glow: "#c8f1ff",
    desc: "미로 다람쥐 대장의 둥지에서 얼어붙은 도끼날",
  },
  {
    id: "dun-weapon-3",
    kind: "weapon",
    name: "번개 창",
    emoji: "🔱",
    tier: 3,
    grade: "기본",
    power: 16,
    color: "#ffd166",
    glow: "#fff3b0",
    desc: "돌 골렘의 심장에 박혀 있던 번쩍이는 창",
  },
  {
    id: "dun-weapon-4",
    kind: "weapon",
    name: "화염 대검",
    emoji: "🔥",
    tier: 4,
    grade: "기본",
    power: 22,
    color: "#ff8a5c",
    glow: "#ffd0b0",
    desc: "박쥐 군주의 날개를 태워 만든 붉은 대검",
  },
  {
    id: "dun-weapon-5",
    kind: "weapon",
    name: "수호자의 성검",
    emoji: "⚔️",
    tier: 5,
    grade: "기본",
    power: 28,
    color: "#c9a7ff",
    glow: "#e9d9ff",
    desc: "유적 수호자의 빛나는 성검 — 6번 보스부터 이 검을 강화한 형태가 나온다",
  },
];

export const DUNGEON_ARMORS: DungeonGear[] = [
  {
    id: "dun-armor-1",
    kind: "armor",
    name: "동굴 가죽 갑옷",
    emoji: "🥋",
    tier: 1,
    grade: "기본",
    power: 1,
    color: "#a8b58f",
    glow: "#e2ebd2",
    desc: "슬라임 점액을 벗겨 만든 말랑한 가죽",
  },
  {
    id: "dun-armor-2",
    kind: "armor",
    name: "서리 조끼",
    emoji: "🧥",
    tier: 2,
    grade: "기본",
    power: 2,
    color: "#8fd6e8",
    glow: "#d6f4ff",
    desc: "차가운 안감이 들어간 가벼운 조끼",
  },
  {
    id: "dun-armor-3",
    kind: "armor",
    name: "돌비늘 갑주",
    emoji: "🛡️",
    tier: 3,
    grade: "기본",
    power: 3,
    color: "#a8a49a",
    glow: "#e3e0d8",
    desc: "골렘의 돌비늘을 이어 붙인 단단한 갑주",
  },
  {
    id: "dun-armor-4",
    kind: "armor",
    name: "박쥐 망토",
    emoji: "🦇",
    tier: 4,
    grade: "기본",
    power: 4,
    color: "#8d7fb0",
    glow: "#ded4ff",
    desc: "어둠 속에서도 잘 보이는 보랏빛 망토",
  },
  {
    id: "dun-armor-5",
    kind: "armor",
    name: "수호자 판금",
    emoji: "🛡️",
    tier: 5,
    grade: "기본",
    power: 5,
    color: "#b9a6d8",
    glow: "#efe6ff",
    desc: "유적 수호자의 판금을 다시 두드린 갑옷",
  },
];

/* 6~10번 — 5번 무기를 강화한 형태 + 상위 방어구 */

const ENHANCED: { id: string; name: string; grade: string; tier: number; power: number; color: string; glow: string; emoji: string }[] = [
  { id: "dun-weapon-6", name: "1강 수호자의 성검", grade: "1강", tier: 6, power: 36, color: "#ffd166", glow: "#fff3c0", emoji: "⚔️" },
  { id: "dun-weapon-7", name: "2강 수호자의 성검", grade: "2강", tier: 7, power: 44, color: "#ffb066", glow: "#ffe0b8", emoji: "⚔️" },
  { id: "dun-weapon-8", name: "1광 수호자의 성검", grade: "1광", tier: 8, power: 54, color: "#8bf0d0", glow: "#d9fff2", emoji: "✨" },
  { id: "dun-weapon-9", name: "2광 수호자의 성검", grade: "2광", tier: 9, power: 64, color: "#7fd0ea", glow: "#d2f5ff", emoji: "✨" },
  { id: "dun-weapon-10", name: "3광 수호자의 성검", grade: "3광", tier: 10, power: 76, color: "#c9a7ff", glow: "#eee0ff", emoji: "🌟" },
  { id: "dun-weapon-11", name: "4광 수호자의 성검", grade: "4광", tier: 11, power: 90, color: "#ff9ec4", glow: "#ffdcea", emoji: "🌟" },
];

for (const row of ENHANCED) {
  DUNGEON_WEAPONS.push({
    ...row,
    kind: "weapon",
    desc: `5번 보스의 성검을 ${row.grade}까지 벼린 형태 — 10번 보스에 가까울수록 강하다`,
  });
}

const HIGH_ARMORS: { id: string; name: string; tier: number; power: number; color: string; glow: string }[] = [
  { id: "dun-armor-6", name: "빛나는 판금", tier: 6, power: 7, color: "#ffe08a", glow: "#fff8d2" },
  { id: "dun-armor-7", name: "불꽃 판금", tier: 7, power: 9, color: "#ffb07c", glow: "#ffe2cc" },
  { id: "dun-armor-8", name: "서리 판금", tier: 8, power: 11, color: "#9fe6f5", glow: "#dcfaff" },
  { id: "dun-armor-9", name: "별빛 판금", tier: 9, power: 13, color: "#b8c6ff", glow: "#e4e9ff" },
  { id: "dun-armor-10", name: "용의 비늘 갑주", tier: 10, power: 16, color: "#ff9ec4", glow: "#ffdcea" },
];

for (const row of HIGH_ARMORS) {
  DUNGEON_ARMORS.push({
    ...row,
    kind: "armor",
    grade: "상위",
    emoji: "🛡️",
    desc: `던전 상위 방어구 ${row.tier}단계 — 6번 보스부터 드롭`,
  });
}

export const DUNGEON_GEAR: DungeonGear[] = [...DUNGEON_WEAPONS, ...DUNGEON_ARMORS];
export const DUNGEON_GEAR_BY_ID: Record<string, DungeonGear> = Object.fromEntries(
  DUNGEON_GEAR.map((gear) => [gear.id, gear]),
);

export function gearById(id: string): DungeonGear | undefined {
  return DUNGEON_GEAR_BY_ID[id];
}

/** 강화 단계를 붙인 이름 — `+12 강철 장검` */
export function gearTitle(baseId: string, level = 0): string {
  const gear = gearById(baseId);
  if (!gear) return baseId;
  return level > 0 ? `+${level} ${gear.name}` : gear.name;
}

/* ------------------------------------------------------------------ *\
 * 보스 10마리 — 1번이 가장 약하고 10번이 가장 강하다
\* ------------------------------------------------------------------ */

export interface DungeonBoss {
  no: number;
  id: string;
  name: string;
  emoji: string;
  /** 3D 생김새(`buildMonster` 의 look) */
  look: string;
  /** 머리 위 팻말·목록에 쓰는 한 줄 */
  desc: string;
  x: number;
  z: number;
  /** 몸집 배율 — 번호가 높을수록 크다 */
  scale: number;
  /** 색 기운 — 번호가 높을수록 진하고 어둡다 */
  tint: string;
  /** 방 바닥 마법진·오라 색 */
  aura: string;
  /** 화면 HP — `taerinBalance.DUNGEON_BOSS_STATS` 가 정합니다 */
  maxHp: number;
  /** 한 대 맞을 때 내 HP에서 깎이는 양(갑옷 반영 전) — `DUNGEON_BOSS_STATS` */
  damage: number;
  /** 이 보스가 떨어뜨리는 무기 */
  weapon: string;
  /** 이 보스가 떨어뜨리는 방어구 */
  armor: string;
  /** 드롭 확률(합 1) — `none` 이 '꽝' */
  drop: { weapon: number; armor: number; none: number };
}

const BOSS_ROWS: Omit<DungeonBoss, "x" | "z" | "maxHp" | "damage">[] = [
  {
    no: 1,
    id: "dungeon-boss-1",
    name: "동굴 슬라임 왕",
    emoji: "🟢",
    look: "slime",
    desc: "던전 입구를 굴러다니는 말랑한 왕 — 첫 상대",
    scale: 1.1,
    tint: "#bff0b0",
    aura: "#7fd86a",
    weapon: "dun-weapon-1",
    armor: "dun-armor-1",
    drop: { weapon: 0.42, armor: 0.28, none: 0.3 },
  },
  {
    no: 2,
    id: "dungeon-boss-2",
    name: "미로 다람쥐 대장",
    emoji: "🐿️",
    look: "squirrel",
    desc: "돌미로를 요리조리 빠져나가는 재빠른 대장",
    scale: 1.2,
    tint: "#f0d2b0",
    aura: "#c98f5c",
    weapon: "dun-weapon-2",
    armor: "dun-armor-2",
    drop: { weapon: 0.44, armor: 0.29, none: 0.27 },
  },
  {
    no: 3,
    id: "dungeon-boss-3",
    name: "돌 골렘 수문장",
    emoji: "🗿",
    look: "golem",
    desc: "던전 복도를 지키는 느리지만 묵직한 수문장",
    scale: 1.35,
    tint: "#d8d4c8",
    aura: "#a8a49a",
    weapon: "dun-weapon-3",
    armor: "dun-armor-3",
    drop: { weapon: 0.46, armor: 0.3, none: 0.24 },
  },
  {
    no: 4,
    id: "dungeon-boss-4",
    name: "광산 박쥐 군주",
    emoji: "🦇",
    look: "bat",
    desc: "천장에 매달려 있다가 어둠 속에서 덮치는 군주",
    scale: 1.45,
    tint: "#c8b8e0",
    aura: "#8d7fb0",
    weapon: "dun-weapon-4",
    armor: "dun-armor-4",
    drop: { weapon: 0.48, armor: 0.31, none: 0.21 },
  },
  {
    no: 5,
    id: "dungeon-boss-5",
    name: "유적 수호자 우두머리",
    emoji: "🛡️",
    look: "guardian",
    desc: "성검을 지키는 마지막 기본 단계 보스",
    scale: 1.55,
    tint: "#e0d0f5",
    aura: "#c9a7ff",
    weapon: "dun-weapon-5",
    armor: "dun-armor-5",
    drop: { weapon: 0.5, armor: 0.32, none: 0.18 },
  },
  {
    no: 6,
    id: "dungeon-boss-6",
    name: "번개 정령왕",
    emoji: "⚡",
    look: "spark",
    desc: "1강 성검을 내주는 번쩍이는 정령왕",
    scale: 1.62,
    tint: "#fff0a8",
    aura: "#ffe066",
    weapon: "dun-weapon-6",
    armor: "dun-armor-6",
    drop: { weapon: 0.48, armor: 0.32, none: 0.2 },
  },
  {
    no: 7,
    id: "dungeon-boss-7",
    name: "불꽃 수호자",
    emoji: "🔥",
    look: "guardian",
    desc: "2강 성검을 지키는 뜨거운 수호자",
    scale: 1.65,
    tint: "#ffb08a",
    aura: "#ff8a5c",
    weapon: "dun-weapon-7",
    armor: "dun-armor-7",
    drop: { weapon: 0.49, armor: 0.33, none: 0.18 },
  },
  {
    no: 8,
    id: "dungeon-boss-8",
    name: "얼음 골렘왕",
    emoji: "❄️",
    look: "golem",
    desc: "1광 성검을 품은 거대한 얼음 골렘",
    scale: 1.8,
    tint: "#a8e0f0",
    aura: "#7fd0ea",
    weapon: "dun-weapon-8",
    armor: "dun-armor-8",
    drop: { weapon: 0.5, armor: 0.34, none: 0.16 },
  },
  {
    no: 9,
    id: "dungeon-boss-9",
    name: "그림자 박쥐왕",
    emoji: "🌑",
    look: "bat",
    desc: "2광 성검을 감춘 그림자 속 박쥐왕",
    scale: 1.9,
    tint: "#a08fc0",
    aura: "#8b5cf6",
    weapon: "dun-weapon-9",
    armor: "dun-armor-9",
    drop: { weapon: 0.51, armor: 0.34, none: 0.15 },
  },
  {
    no: 10,
    id: "dungeon-boss-10",
    name: "던전의 대마왕",
    emoji: "👑",
    look: "boss",
    desc: "던전 가장 깊은 곳 — 3광·4광 성검을 지키는 대마왕",
    scale: 2.05,
    tint: "#c8a8ff",
    aura: "#b388ff",
    weapon: "dun-weapon-10",
    armor: "dun-armor-10",
    drop: { weapon: 0.5, armor: 0.35, none: 0.15 },
  },
];

/**
 * 던전 복도 — 1번 방(입구)에서 10번 방(가장 깊은 곳)까지 10m 간격.
 * 좌우로 살짝 비켜 세워 복도를 걸으며 한 마리씩 마주치게 합니다.
 *
 * ⚖️ v3.13.0 — **HP·공격은 `taerinBalance.DUNGEON_BOSS_STATS` 한 곳**이 정합니다.
 * (2026-12-16 "기본 장비로 모든 보스가 다 잡히는 현상" — 1번은 쉽게, 2번은 아슬아슬,
 *  3~10번은 상위 장비 강화 또는 파티 없이는 못 잡게 벌렸습니다.)
 */
export const DUNGEON_BOSSES: DungeonBoss[] = BOSS_ROWS.map((row, index) => ({
  ...row,
  ...bossStats(row.no),
  /* 복도 가운데 길(폭 6.4m) 바로 옆 — 세로 화면에서도 보스가 잘 보입니다. */
  x: index % 2 === 0 ? -5.5 : 5.5,
  z: -4 - index * 10,
}));

export const DUNGEON_BOSS_BY_ID: Record<string, DungeonBoss> = Object.fromEntries(
  DUNGEON_BOSSES.map((boss) => [boss.id, boss]),
);

export function bossById(id: string): DungeonBoss | undefined {
  return DUNGEON_BOSS_BY_ID[id];
}

export function bossByNo(no: number): DungeonBoss | undefined {
  return DUNGEON_BOSSES.find((boss) => boss.no === no);
}

/** 10번 보스가 떨어뜨리는 무기는 3광(70%)·4광(30%) 두 가지 */
export const BOSS_TEN_RARE_WEAPON = "dun-weapon-11";

/* ------------------------------------------------------------------ *\
 * 드롭 — 무기 / 방어구 / 꽝
\* ------------------------------------------------------------------ */

export type DropOutcome = "weapon" | "armor" | "none";

export interface DropRoll {
  outcome: DropOutcome;
  /** 무기·방어구일 때만 */
  gear: DungeonGear | null;
  /** 결과 모달에 그대로 쓰는 한 줄 */
  message: string;
}

/** 확률표에서 한 칸을 뽑습니다 — 테스트는 `random` 을 고정해 확인합니다. */
export function rollDrop(boss: DungeonBoss, random: () => number = Math.random, force?: DropOutcome): DropRoll {
  const roll = random();
  let outcome: DropOutcome;
  if (force) outcome = force;
  else if (roll < boss.drop.weapon) outcome = "weapon";
  else if (roll < boss.drop.weapon + boss.drop.armor) outcome = "armor";
  else outcome = "none";
  if (outcome === "none") {
    return { outcome, gear: null, message: `💨 ${boss.name} — 이번엔 아무것도 나오지 않았어요 (꽝)` };
  }
  if (outcome === "armor") {
    const gear = gearById(boss.armor) ?? null;
    return { outcome, gear, message: gear ? `${gear.emoji} ${gear.name} 을(를) 얻었어요!` : "방어구를 얻었어요!" };
  }
  /* 무기 — 10번 보스는 3광/4광 중 하나 */
  if (boss.no === 10 && random() < 0.3) {
    const rare = gearById(BOSS_TEN_RARE_WEAPON) ?? null;
    return { outcome, gear: rare, message: rare ? `${rare.emoji} ${rare.name} — 4광이 나왔어요!` : "무기를 얻었어요!" };
  }
  const gear = gearById(boss.weapon) ?? null;
  return { outcome, gear, message: gear ? `${gear.emoji} ${gear.name} 을(를) 얻었어요!` : "무기를 얻었어요!" };
}

/* ------------------------------------------------------------------ *\
 * 던전 보관함(기기 저장)
\* ------------------------------------------------------------------ */

export interface DungeonItem {
  /** 기기 안에서만 쓰는 고유 번호 */
  uid: string;
  kind: DungeonKind;
  baseId: string;
  /** 강화 단계 0~50 */
  level: number;
  at: number;
}

export interface DungeonInventory {
  items: DungeonItem[];
  /** 장착한 무기·방어구 uid */
  equippedWeapon: string | null;
  equippedArmor: string | null;
  /** 보스 번호별 처치 횟수 */
  kills: Record<string, number>;
  /** 보스 번호별 최고 기록(처치 시각) */
  cleared: Record<string, number>;
}

const STORE_KEY = "taerin:dungeon:v1";

export function emptyInventory(): DungeonInventory {
  return { items: [], equippedWeapon: null, equippedArmor: null, kills: {}, cleared: {} };
}

function store(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function readInventory(): DungeonInventory {
  const box = store();
  if (!box) return emptyInventory();
  try {
    const raw = box.getItem(STORE_KEY);
    if (!raw) return emptyInventory();
    const parsed = JSON.parse(raw) as Partial<DungeonInventory>;
    const items = Array.isArray(parsed.items)
      ? parsed.items.filter(
          (item): item is DungeonItem =>
            Boolean(item && typeof item.uid === "string" && typeof item.baseId === "string" && typeof item.level === "number"),
        )
      : [];
    return {
      items,
      equippedWeapon: typeof parsed.equippedWeapon === "string" ? parsed.equippedWeapon : null,
      equippedArmor: typeof parsed.equippedArmor === "string" ? parsed.equippedArmor : null,
      kills: parsed.kills && typeof parsed.kills === "object" ? { ...parsed.kills } : {},
      cleared: parsed.cleared && typeof parsed.cleared === "object" ? { ...parsed.cleared } : {},
    };
  } catch {
    return emptyInventory();
  }
}

export function saveInventory(inventory: DungeonInventory): void {
  const box = store();
  if (!box) return;
  try {
    box.setItem(STORE_KEY, JSON.stringify(inventory));
  } catch {
    /* 저장하지 못해도 이번 판은 그대로 — 다음에 다시 시도합니다 */
  }
}

let uidSeed = 0;
export function newUid(now = Date.now()): string {
  uidSeed += 1;
  return `d${now.toString(36)}${uidSeed.toString(36)}`;
}

/** 드롭 하나를 보관함에 넣습니다. */
export function addItem(
  inventory: DungeonInventory,
  gear: DungeonGear,
  now = Date.now(),
): { inventory: DungeonInventory; item: DungeonItem } {
  const item: DungeonItem = { uid: newUid(now), kind: gear.kind, baseId: gear.id, level: 0, at: now };
  return {
    item,
    inventory: {
      ...inventory,
      items: [...inventory.items, item],
      /* 처음 얻은 무기·방어구는 바로 착용해 준다 — 던전에서 바로 힘이 됩니다. */
      equippedWeapon: gear.kind === "weapon" && !inventory.equippedWeapon ? item.uid : inventory.equippedWeapon,
      equippedArmor: gear.kind === "armor" && !inventory.equippedArmor ? item.uid : inventory.equippedArmor,
    },
  };
}

/** 보스를 처치한 기록을 남깁니다. */
export function recordKill(
  inventory: DungeonInventory,
  bossNo: number,
  now = Date.now(),
): DungeonInventory {
  return {
    ...inventory,
    kills: { ...inventory.kills, [String(bossNo)]: (inventory.kills[String(bossNo)] ?? 0) + 1 },
    cleared: { ...inventory.cleared, [String(bossNo)]: now },
  };
}

export function itemById(inventory: DungeonInventory, uid: string | null): DungeonItem | null {
  if (!uid) return null;
  return inventory.items.find((item) => item.uid === uid) ?? null;
}

export function equipItem(inventory: DungeonInventory, uid: string): DungeonInventory {
  const item = itemById(inventory, uid);
  if (!item) return inventory;
  return item.kind === "weapon"
    ? { ...inventory, equippedWeapon: uid }
    : { ...inventory, equippedArmor: uid };
}

export function unequip(inventory: DungeonInventory, kind: DungeonKind): DungeonInventory {
  return kind === "weapon"
    ? { ...inventory, equippedWeapon: null }
    : { ...inventory, equippedArmor: null };
}

/**
 * ⚒️ **강화 단계가 실제 스탯으로 오르는 한 곳** (v3.13.0).
 *
 *   무기  `+n` → 공격 **+n**        (tier power + n)
 *   방어구 `+n` → 방어 **+n**, 최대 HP **+12n** (tier power + n)
 *
 * 예전에는 방어구가 `floor(level / 2)` 로만 올라 `+50` 도 `+25` 였고, 목록·배지·전투가
 * 서로 다른 식을 써서 "강화했는데 그대로"로 보였습니다. 이제 이 함수 하나를
 * 장비 목록(`TaerinDungeonBag`)·장착 배지·전투(`TaerinField`)가 **모두** 씁니다.
 */
export function gearStats(gear: DungeonGear | null | undefined, level = 0): { attack: number; guard: number; hpBonus: number } {
  if (!gear) return { attack: 0, guard: 0, hpBonus: 0 };
  const step = Math.max(0, Math.min(DUNGEON_MAX_LEVEL, Math.round(level)));
  if (gear.kind === "weapon") return { attack: gear.power + step, guard: 0, hpBonus: 0 };
  const guard = gear.power + step;
  return { attack: 0, guard, hpBonus: guard * 12 };
}

/** 한 아이템의 스탯 — `gearStats` 를 아이템(uid·단계)으로 부르는 짧은 길 */
export function itemStats(item: DungeonItem | null | undefined): { attack: number; guard: number; hpBonus: number } {
  if (!item) return { attack: 0, guard: 0, hpBonus: 0 };
  return gearStats(gearById(item.baseId), item.level);
}

/** 목록·배지에 쓰는 한 줄 — `공격 +12` / `방어 +4 · HP +48` */
export function statText(item: DungeonItem | null | undefined): string {
  const stats = itemStats(item);
  if (!item) return "";
  return item.kind === "weapon" ? `공격 +${stats.attack}` : `방어 +${stats.guard} · HP +${stats.hpBonus}`;
}

/** 장착한 무기·방어구가 전투에서 더해 주는 힘 */
export function dungeonPower(inventory: DungeonInventory): {
  attack: number;
  guard: number;
  hpBonus: number;
  weaponName: string;
  armorName: string;
} {
  const weapon = itemById(inventory, inventory.equippedWeapon);
  const armor = itemById(inventory, inventory.equippedArmor);
  const weaponStats = itemStats(weapon);
  const armorStats = itemStats(armor);
  return {
    attack: weaponStats.attack,
    guard: armorStats.guard,
    hpBonus: armorStats.hpBonus,
    weaponName: weapon ? gearTitle(weapon.baseId, weapon.level) : "맨손",
    armorName: armor ? gearTitle(armor.baseId, armor.level) : "맨몸",
  };
}

/** 장착한 무기·방어구의 **3D 외형**에 필요한 값 — 필드가 이걸로 손의 칼·몸의 갑옷을 만듭니다. */
export interface GearLook {
  baseId: string;
  kind: DungeonKind;
  level: number;
  /** tier — 무기 모양(검·도끼·창·대검·성검)과 갑옷 두께 */
  tier: number;
  color: string;
  glow: string;
  grade: string;
}

export function gearLookOf(inventory: DungeonInventory, kind: DungeonKind): GearLook | null {
  const item = itemById(inventory, kind === "weapon" ? inventory.equippedWeapon : inventory.equippedArmor);
  if (!item) return null;
  const gear = gearById(item.baseId);
  if (!gear) return null;
  return {
    baseId: gear.id,
    kind: gear.kind,
    level: item.level,
    tier: gear.tier,
    color: gear.color,
    glow: gear.glow,
    grade: gear.grade,
  };
}

/* ------------------------------------------------------------------ *\
 * 합성 — 같은 무기 1개를 재료로 +1 (성공·실패·파괴)
\* ------------------------------------------------------------------ */

export interface MergeOdds {
  success: number;
  fail: number;
  destroy: number;
}

/**
 * 강화 확률 — 단계가 오를수록 **성공은 낮아지고 실패·파괴는 높아집니다.**
 *  - `success` = 1 - 0.0196 × 단계 (최소 4%)
 *  - `destroy` = 5단계부터 단계마다 +1%p (최대 45%)
 *  - `fail` = 나머지 (유지 60% · 하락 40%)
 */
export function mergeOdds(level: number): MergeOdds {
  const step = Math.max(0, Math.min(DUNGEON_MAX_LEVEL - 1, Math.round(level)));
  const success = Math.max(0.04, 1 - step * 0.0196);
  const destroy = step < 5 ? 0 : Math.min(0.45, (step - 4) * 0.01);
  const fail = Math.max(0, 1 - success - destroy);
  return {
    success: Math.round(success * 1000) / 1000,
    fail: Math.round(fail * 1000) / 1000,
    destroy: Math.round(destroy * 1000) / 1000,
  };
}

/** 확률을 `42%` 로 — 화면·검사가 같은 글자를 씁니다. */
export function oddsText(value: number): string {
  return `${Math.round(value * 100)}%`;
}

export interface MergeMaterial {
  item: DungeonItem;
  count: number;
}

/** 합성 재료 — **같은 무기(같은 이름)·같은 강화 단계**의 다른 하나 */
export function mergeMaterial(inventory: DungeonInventory, targetUid: string): MergeMaterial | null {
  const target = itemById(inventory, targetUid);
  if (!target) return null;
  const rows = inventory.items.filter(
    (item) => item.uid !== target.uid && item.baseId === target.baseId && item.level === target.level,
  );
  if (!rows.length) return { item: rows[0] ?? target, count: 0 };
  return { item: rows[0], count: rows.length };
}

export type MergeOutcome = "success" | "fail-keep" | "fail-drop" | "destroy" | "maxed" | "no-material";

export interface MergeResult {
  outcome: MergeOutcome;
  level: number;
  odds: MergeOdds;
  inventory: DungeonInventory;
  message: string;
}

/**
 * 합성 한 번 — `random` 을 테스트에서 고정할 수 있습니다.
 *  - 성공: 대상 +1, 재료 소모
 *  - 실패: 재료 소모, 대상 유지(60%) 또는 한 단계 하락(40%)
 *  - 파괴: 대상과 재료 모두 소실
 */
export function mergeItem(
  inventory: DungeonInventory,
  targetUid: string,
  random: () => number = Math.random,
  force?: "success" | "fail" | "destroy",
): MergeResult {
  const target = itemById(inventory, targetUid);
  if (!target) {
    return { outcome: "no-material", level: 0, odds: mergeOdds(0), inventory, message: "합성할 장비를 찾지 못했어요." };
  }
  const odds = mergeOdds(target.level);
  if (target.level >= DUNGEON_MAX_LEVEL) {
    return { outcome: "maxed", level: target.level, odds, inventory, message: `이미 +${DUNGEON_MAX_LEVEL} — 더 올릴 수 없어요!` };
  }
  const material = mergeMaterial(inventory, targetUid);
  if (!material || material.count < 1) {
    const gear = gearById(target.baseId);
    return {
      outcome: "no-material",
      level: target.level,
      odds,
      inventory,
      message: `같은 ${gear?.name ?? "장비"} ${target.level > 0 ? `+${target.level} ` : ""}1개가 더 있어야 합성할 수 있어요.`,
    };
  }
  const roll = random();
  const outcome: "success" | "fail" | "destroy" = force
    ? force
    : roll < odds.success
      ? "success"
      : roll < odds.success + odds.fail
        ? "fail"
        : "destroy";

  const withoutMaterial = inventory.items.filter((item) => item.uid !== material.item.uid);
  if (outcome === "success") {
    const nextLevel = Math.min(DUNGEON_MAX_LEVEL, target.level + DUNGEON_MERGE_STEP);
    return {
      outcome: "success",
      level: nextLevel,
      odds,
      inventory: {
        ...inventory,
        items: withoutMaterial.map((item) => (item.uid === target.uid ? { ...item, level: nextLevel } : item)),
      },
      message: `✨ 강화 성공! ${gearTitle(target.baseId, nextLevel)}`,
    };
  }
  if (outcome === "destroy") {
    return {
      outcome: "destroy",
      level: target.level,
      odds,
      inventory: {
        ...inventory,
        items: withoutMaterial.filter((item) => item.uid !== target.uid),
        equippedWeapon: inventory.equippedWeapon === target.uid ? null : inventory.equippedWeapon,
        equippedArmor: inventory.equippedArmor === target.uid ? null : inventory.equippedArmor,
      },
      message: `💥 파괴! ${gearTitle(target.baseId, target.level)} 이(가) 부서졌어요…`,
    };
  }
  /* 실패 — 60% 유지, 40% 한 단계 하락 */
  const drop = random() < 0.4 && target.level > 0;
  const nextLevel = drop ? target.level - 1 : target.level;
  return {
    outcome: drop ? "fail-drop" : "fail-keep",
    level: nextLevel,
    odds,
    inventory: {
      ...inventory,
      items: withoutMaterial.map((item) => (item.uid === target.uid ? { ...item, level: nextLevel } : item)),
    },
    message: drop
      ? `😣 실패 — 한 단계 내려갔어요 (+${nextLevel})`
      : "😣 실패 — 강화 단계는 그대로예요",
  };
}

/** 보관함 정리 — 같은 장비·같은 단계끼리 묶어 보여 줍니다. */
export interface StackRow {
  baseId: string;
  kind: DungeonKind;
  level: number;
  count: number;
  items: DungeonItem[];
  gear: DungeonGear | null;
}

export function stacksOf(inventory: DungeonInventory, kind?: DungeonKind): StackRow[] {
  const map = new Map<string, StackRow>();
  for (const item of inventory.items) {
    if (kind && item.kind !== kind) continue;
    const key = `${item.baseId}:${item.level}`;
    const found = map.get(key);
    if (found) {
      found.count += 1;
      found.items.push(item);
    } else {
      map.set(key, { baseId: item.baseId, kind: item.kind, level: item.level, count: 1, items: [item], gear: gearById(item.baseId) ?? null });
    }
  }
  return [...map.values()].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "weapon" ? -1 : 1;
    const tierA = a.gear?.tier ?? 0;
    const tierB = b.gear?.tier ?? 0;
    if (tierA !== tierB) return tierB - tierA;
    return b.level - a.level;
  });
}

/** 화면 배지 — `🏰 던전 · 3번 방` */
export const DUNGEON_ROOM_LABEL = "🏰 파티 던전";
