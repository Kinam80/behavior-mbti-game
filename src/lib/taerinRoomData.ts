/**
 * 🏞️ v3.11.0 — **태린이 마을과 분리된 두 방**의 지도 데이터.
 *
 * 2026-12-15 사용자 지시(#19439 · #19461)
 *  - 마을과 분리되는 방은 **딱 2개** — ① 사냥터 방 ② 채집·낚시 방.
 *  - 사냥터는 문을 열고 존을 따로 들어가는 게 아니라, **하나의 큰 야외 필드**를 걸어
 *    안쪽으로 들어갈수록 초급(존 1) → 중급(존 2) → 상급(존 3) → **보스**가 나온다.
 *  - 채집·낚시 방은 **채집 필드 + 강가 다인원 낚시터**.
 *  - 별도 도메인·저장소를 파지 않고 이 프로젝트 안의 방(씬)으로만 만든다.
 *  - 방 안의 세세한 과정은 마을이 모르고, **획득 아이템 + 행동 기록** 두 가지만 마을로 넘긴다
 *    (`taerinRoomLog.ts` → 집 TV '1일 MBTI' · 마을 귀환 카드).
 *
 * 몬스터·노드 id 는 **지금 사무실 서버가 아는 id 그대로** 씁니다(`forest-*`·`mountain-*`·`ruins-*`).
 * 그래야 서버를 새로 배포하지 않아도 사냥·채집·보상이 그대로 동작합니다.
 * (서버는 `monster.zone == zone` 만 확인하고, 화면은 몬스터가 가진 zone 을 함께 보냅니다.)
 */

import type { CraftZone, FieldMonster, FieldNode } from "./taerinCraft";
import { DUNGEON_BOSSES } from "./taerinDungeon";
import { HUNT_ZONE_STATS, type HuntBandId } from "./taerinBalance";

/** 🏰 v3.12.0 — 마을 밖은 세 방: 사냥터 · 채집낚시 · 파티 던전 */
export type RoomId = "hunt" | "gather" | "dungeon";

export interface RoomBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** 사냥터 방의 존 — 걸어 들어가는 깊이(z)로 갈립니다. */
export interface RoomBand {
  /** 사냥터는 `zone1`~`zone3`·`boss`, 던전은 방마다 `room1`~`room10` */
  id: string;
  label: string;
  short: string;
  emoji: string;
  /** 이 존이 시작되는 z(남쪽, 문 쪽) */
  zFrom: number;
  /** 이 존이 끝나는 z(북쪽, 안쪽) */
  zTo: number;
  /** 땅 색 — 존마다 지면 색이 바뀌어 "더 깊이 왔다"가 눈에 보입니다 */
  ground: string;
  note: string;
}

/** 강가 낚시 자리 — 아바타가 나란히 서서 겹치지 않게 좌표를 떼어 둡니다. */
export interface FishingSlot {
  id: string;
  no: number;
  name: string;
  x: number;
  z: number;
  /** 이 자리에 NPC(다른 유저 분위기)가 서서 같이 낚시하는지 */
  angler?: boolean;
  anglerName?: string;
}

export interface RoomSpec {
  id: RoomId;
  route: string;
  name: string;
  short: string;
  emoji: string;
  subtitle: string;
  bounds: RoomBounds;
  spawn: { x: number; z: number };
  gate: { x: number; z: number };
  /** 3D 엔진에 그대로 넘기는 구역(노드·몬스터 포함) */
  zone: CraftZone;
  bands: RoomBand[];
  fishingSlots: FishingSlot[];
  /** 강가 물이 시작되는 z (채집·낚시 방) */
  river: { z: number; width: number; color: string } | null;
  /** 보스가 쓰러진 뒤 다시 나오기까지(초) — 사용자 지시 3~5분 */
  bossRespawn: number;
  /** 보스 몬스터 id (없으면 null) */
  bossId: string | null;
}

/* ------------------------------------------------------------------ *
 * 공통 — 서버가 아는 노드·몬스터 모양
 * ------------------------------------------------------------------ */

function node(
  base: Omit<FieldNode, "drops"> & { drops?: FieldNode["drops"] },
): FieldNode {
  return { drops: [], ...base };
}

function monster(
  base: Omit<FieldMonster, "drops"> & { drops?: FieldMonster["drops"] },
): FieldMonster {
  return { drops: [], ...base };
}

/* ------------------------------------------------------------------ *
 * ① 사냥터 방 — 심리스 단일 야외 필드 (존 1 → 존 2 → 존 3 → 보스)
 * ------------------------------------------------------------------ */

/**
 * 사냥터 방 땅 — 남쪽(문)에서 북쪽(보스)으로 갈수록 어두워집니다.
 * 실제 지면은 존마다 색이 바뀌고(`ROOM_GROUND_PATCHES`), 하늘은 한 장으로 이어집니다.
 */
export const HUNT_BANDS: RoomBand[] = [
  {
    id: "zone1",
    label: "존 1 (초급)",
    short: "존 1",
    emoji: "🌿",
    zFrom: 14,
    zTo: -10,
    ground: "#8ccf83",
    note: "풀냄새 나는 초입 — 슬라임·다람쥐 요정",
  },
  {
    id: "zone2",
    label: "존 2 (중급)",
    short: "존 2",
    emoji: "⛰️",
    zFrom: -10,
    zTo: -36,
    ground: "#b6a894",
    note: "돌이 흩어진 협곡 — 바위 골렘·광산 박쥐",
  },
  {
    id: "zone3",
    label: "존 3 (상급)",
    short: "존 3",
    emoji: "🔮",
    zFrom: -36,
    zTo: -60,
    ground: "#a596c4",
    note: "무너진 수정탑 — 유적 수호자·번개 정령",
  },
  /* 🌑 v3.14.0 — 최상위 존 4. 길 안쪽으로 계속 걸어 들어가면 나옵니다. */
  {
    id: "zone4",
    label: "존 4 (심연/전장)",
    short: "존 4",
    emoji: "🌑",
    zFrom: -60,
    zTo: -88,
    ground: "#3b2f5e",
    note: "심연이 갈라진 전장 — 9부위 장비와 강화가 필요합니다",
  },
  {
    id: "boss",
    label: "보스의 둥지",
    short: "보스",
    emoji: "👑",
    zFrom: -88,
    zTo: -112,
    ground: "#241d3a",
    note: "필드 가장 안쪽 — 심연의 대수호자가 지킵니다",
  },
];

/*
 * 🏞️ v3.12.0 — **존마다 10마리**로 넉넉히. (서버가 아는 몬스터 id 의 사본 `-b`~`-e` 까지 씁니다)
 *  · 존 1(초급) 보통 HP 2 · 존 2(중급) HP 4 · 존 3(상급) HP 6 — 걸어 들어갈수록 확실히 단단해집니다.
 *  · 때리는 아픔도 5 → 7 → 9 로 벌어지고, 몸집·색도 존마다 달라집니다.
 */
const HUNT_MONSTERS_RAW: FieldMonster[] = [
  /* 존 1 — 초급: 숲 슬라임 5 + 다람쥐 요정 5 */
  monster({ id: "forest-slime", zone: "forest", name: "숲 슬라임", emoji: "🟢", respawn: 12, x: -16, z: 9, look: "slime", hp: 2, scale: 0.95, damage: 5 }),
  monster({ id: "forest-slime-b", zone: "forest", name: "숲 슬라임", emoji: "🟢", respawn: 12, x: -9, z: 7, look: "slime", hp: 2, scale: 0.95, damage: 5 }),
  monster({ id: "forest-slime-c", zone: "forest", name: "숲 슬라임", emoji: "🟢", respawn: 12, x: 8, z: 11, look: "slime", hp: 2, scale: 0.95, damage: 5 }),
  monster({ id: "forest-slime-d", zone: "forest", name: "숲 슬라임", emoji: "🟢", respawn: 12, x: 14, z: 2, look: "slime", hp: 2, scale: 0.95, damage: 5 }),
  monster({ id: "forest-slime-e", zone: "forest", name: "숲 슬라임", emoji: "🟢", respawn: 12, x: 21, z: 10, look: "slime", hp: 2, scale: 0.95, damage: 5 }),
  monster({ id: "forest-squirrel", zone: "forest", name: "다람쥐 요정", emoji: "🐿️", respawn: 14, x: -20, z: -2, look: "squirrel", hp: 2, scale: 1, damage: 5 }),
  monster({ id: "forest-squirrel-b", zone: "forest", name: "다람쥐 요정", emoji: "🐿️", respawn: 14, x: -10, z: -7, look: "squirrel", hp: 2, scale: 1, damage: 5 }),
  monster({ id: "forest-squirrel-c", zone: "forest", name: "다람쥐 요정", emoji: "🐿️", respawn: 14, x: 0, z: 2, look: "squirrel", hp: 2, scale: 1, damage: 5 }),
  monster({ id: "forest-squirrel-d", zone: "forest", name: "다람쥐 요정", emoji: "🐿️", respawn: 14, x: 10, z: -7, look: "squirrel", hp: 2, scale: 1, damage: 5 }),
  monster({ id: "forest-squirrel-e", zone: "forest", name: "다람쥐 요정", emoji: "🐿️", respawn: 14, x: 19, z: -5, look: "squirrel", hp: 2, scale: 1, damage: 5 }),
  /* 존 2 — 중급: 바위 골렘 5 + 광산 박쥐 5 */
  monster({ id: "mountain-golem", zone: "mountain", name: "바위 골렘", emoji: "🗿", respawn: 18, x: -18, z: -13, look: "golem", hp: 4, scale: 1.12, tint: "#f0eade", damage: 7 }),
  monster({ id: "mountain-golem-b", zone: "mountain", name: "바위 골렘", emoji: "🗿", respawn: 18, x: -6, z: -17, look: "golem", hp: 4, scale: 1.12, tint: "#f0eade", damage: 7 }),
  monster({ id: "mountain-golem-c", zone: "mountain", name: "바위 골렘", emoji: "🗿", respawn: 18, x: 6, z: -22, look: "golem", hp: 4, scale: 1.12, tint: "#f0eade", damage: 7 }),
  monster({ id: "mountain-golem-d", zone: "mountain", name: "바위 골렘", emoji: "🗿", respawn: 18, x: 16, z: -16, look: "golem", hp: 4, scale: 1.12, tint: "#f0eade", damage: 7 }),
  monster({ id: "mountain-golem-e", zone: "mountain", name: "바위 골렘", emoji: "🗿", respawn: 18, x: -14, z: -30, look: "golem", hp: 4, scale: 1.12, tint: "#f0eade", damage: 7 }),
  monster({ id: "mountain-bat", zone: "mountain", name: "광산 박쥐", emoji: "🦇", respawn: 14, x: -22, z: -24, look: "bat", hp: 4, scale: 1.08, tint: "#ece4f6", damage: 7 }),
  monster({ id: "mountain-bat-b", zone: "mountain", name: "광산 박쥐", emoji: "🦇", respawn: 14, x: -2, z: -27, look: "bat", hp: 4, scale: 1.08, tint: "#ece4f6", damage: 7 }),
  monster({ id: "mountain-bat-c", zone: "mountain", name: "광산 박쥐", emoji: "🦇", respawn: 14, x: 12, z: -31, look: "bat", hp: 4, scale: 1.08, tint: "#ece4f6", damage: 7 }),
  monster({ id: "mountain-bat-d", zone: "mountain", name: "광산 박쥐", emoji: "🦇", respawn: 14, x: 21, z: -26, look: "bat", hp: 4, scale: 1.08, tint: "#ece4f6", damage: 7 }),
  monster({ id: "mountain-bat-e", zone: "mountain", name: "광산 박쥐", emoji: "🦇", respawn: 14, x: 4, z: -34, look: "bat", hp: 4, scale: 1.08, tint: "#ece4f6", damage: 7 }),
  /* 존 3 — 상급: 유적 수호자 5 + 번개 정령 5 */
  monster({ id: "ruins-guardian", zone: "ruins", name: "유적 수호자", emoji: "🛡️", respawn: 20, x: -16, z: -39, look: "guardian", hp: 6, scale: 1.3, tint: "#f4ecff", damage: 9 }),
  monster({ id: "ruins-guardian-b", zone: "ruins", name: "유적 수호자", emoji: "🛡️", respawn: 20, x: -4, z: -44, look: "guardian", hp: 6, scale: 1.3, tint: "#f4ecff", damage: 9 }),
  monster({ id: "ruins-guardian-c", zone: "ruins", name: "유적 수호자", emoji: "🛡️", respawn: 20, x: 8, z: -40, look: "guardian", hp: 6, scale: 1.3, tint: "#f4ecff", damage: 9 }),
  monster({ id: "ruins-guardian-d", zone: "ruins", name: "유적 수호자", emoji: "🛡️", respawn: 20, x: 18, z: -48, look: "guardian", hp: 6, scale: 1.3, tint: "#f4ecff", damage: 9 }),
  monster({ id: "ruins-spark", zone: "ruins", name: "번개 정령", emoji: "⚡", respawn: 16, x: -10, z: -54, look: "spark", hp: 6, scale: 1.22, tint: "#fffbe0", damage: 9 }),
  monster({ id: "ruins-spark-b", zone: "ruins", name: "번개 정령", emoji: "⚡", respawn: 16, x: 0, z: -51, look: "spark", hp: 6, scale: 1.22, tint: "#fffbe0", damage: 9 }),
  monster({ id: "ruins-spark-c", zone: "ruins", name: "번개 정령", emoji: "⚡", respawn: 16, x: 14, z: -55, look: "spark", hp: 6, scale: 1.22, tint: "#fffbe0", damage: 9 }),
  monster({ id: "ruins-spark-d", zone: "ruins", name: "번개 정령", emoji: "⚡", respawn: 16, x: 22, z: -58, look: "spark", hp: 6, scale: 1.22, tint: "#fffbe0", damage: 9 }),
  monster({ id: "ruins-spark-e", zone: "ruins", name: "번개 정령", emoji: "⚡", respawn: 16, x: 6, z: -59, look: "spark", hp: 6, scale: 1.22, tint: "#fffbe0", damage: 9 }),
  /* 🌑 v3.14.0 — 존 4(심연/전장): 심연 망령 5 + 심연 기사 5 (서버가 아는 `abyss-*` id) */
  monster({ id: "abyss-wraith", zone: "abyss", name: "심연 망령", emoji: "👻", respawn: 22, x: -17, z: -64, look: "spark", hp: 8, scale: 1.32, tint: "#cdb8ff", damage: 140 }),
  monster({ id: "abyss-wraith-b", zone: "abyss", name: "심연 망령", emoji: "👻", respawn: 22, x: -6, z: -69, look: "spark", hp: 8, scale: 1.32, tint: "#cdb8ff", damage: 140 }),
  monster({ id: "abyss-wraith-c", zone: "abyss", name: "심연 망령", emoji: "👻", respawn: 22, x: 7, z: -65, look: "spark", hp: 8, scale: 1.32, tint: "#cdb8ff", damage: 140 }),
  monster({ id: "abyss-wraith-d", zone: "abyss", name: "심연 망령", emoji: "👻", respawn: 22, x: 18, z: -73, look: "spark", hp: 8, scale: 1.32, tint: "#cdb8ff", damage: 140 }),
  monster({ id: "abyss-wraith-e", zone: "abyss", name: "심연 망령", emoji: "👻", respawn: 22, x: -13, z: -80, look: "spark", hp: 8, scale: 1.32, tint: "#cdb8ff", damage: 140 }),
  monster({ id: "abyss-knight", zone: "abyss", name: "심연 기사", emoji: "⚔️", respawn: 24, x: -20, z: -74, look: "guardian", hp: 8, scale: 1.42, tint: "#b8a6e8", damage: 140 }),
  monster({ id: "abyss-knight-b", zone: "abyss", name: "심연 기사", emoji: "⚔️", respawn: 24, x: -2, z: -78, look: "guardian", hp: 8, scale: 1.42, tint: "#b8a6e8", damage: 140 }),
  monster({ id: "abyss-knight-c", zone: "abyss", name: "심연 기사", emoji: "⚔️", respawn: 24, x: 12, z: -83, look: "guardian", hp: 8, scale: 1.42, tint: "#b8a6e8", damage: 140 }),
  monster({ id: "abyss-knight-d", zone: "abyss", name: "심연 기사", emoji: "⚔️", respawn: 24, x: 21, z: -66, look: "guardian", hp: 8, scale: 1.42, tint: "#b8a6e8", damage: 140 }),
  monster({ id: "abyss-knight-e", zone: "abyss", name: "심연 기사", emoji: "⚔️", respawn: 24, x: -24, z: -86, look: "guardian", hp: 8, scale: 1.42, tint: "#b8a6e8", damage: 140 }),
  /* 👑 보스 — 필드 가장 안쪽 한 마리 (다른 존보다 훨씬 크고 단단합니다) */
  monster({
    id: "abyss-warden",
    zone: "abyss",
    name: "심연의 대수호자",
    emoji: "👑",
    respawn: 210,
    x: 0,
    z: -100,
    look: "boss",
    hp: 12,
    scale: 1.45,
    damage: 240,
    /* ⚖️ 사냥터 보스임을 명시합니다(존 4 몬스터와 HP·피해를 확실히 벌리기 위해). */
    boss: true,
  }),
];

/**
 * ⚖️ v3.13.0 — **존별 HP·피해는 `taerinBalance.HUNT_ZONE_STATS` 한 곳**이 정합니다.
 * (2026-12-16 "기본 장비로 모든 존·보스가 다 잡히는 현상" — 존 1 은 무난, 존 2 는 아프고,
 *  존 3·보스는 던전 장비 없이는 버겁게. 위 표의 hp 는 서버 보상용 값이라 그대로 둡니다.)
 */
const HUNT_MONSTERS: FieldMonster[] = HUNT_MONSTERS_RAW.map((monster) => {
  const band: HuntBandId = monster.boss
    ? "boss"
    : monster.zone === "forest"
      ? "zone1"
      : monster.zone === "mountain"
        ? "zone2"
        : monster.zone === "abyss"
          ? "zone4"
          : "zone3";
  const stats = HUNT_ZONE_STATS[band];
  return { ...monster, maxHp: stats.maxHp, damage: stats.damage };
});

const HUNT_ZONE: CraftZone = {
  id: "hunt",
  name: "사냥터 방",
  short: "사냥터",
  emoji: "⚔️",
  level: 3,
  difficulty: "초급→상급",
  desc: "하나로 이어진 야외 필드 — 걸어 들어갈수록 강해지고 끝에 보스가 있습니다",
  /* 🏞️ v3.12.0 — 바닥은 **한 색**만. 입구(존 1)의 풀밭색으로 깔고, 구역은 표지판·소품으로 알립니다. */
  ground: "#8ccf83",
  sky: "#cbe6ff",
  nodes: [],
  monsters: HUNT_MONSTERS,
};

/* ------------------------------------------------------------------ *
 * ② 채집·낚시 방 — 채집 필드 + 강가 다인원 낚시터
 * ------------------------------------------------------------------ */

/** 강가 낚시 자리 8곳 — 6m 간격으로 떼어 두어 아바타가 겹치지 않습니다. */
export const FISHING_SLOTS: FishingSlot[] = [
  { id: "slot:1", no: 1, name: "낚시 자리 1", x: -21, z: -36 },
  { id: "slot:2", no: 2, name: "낚시 자리 2", x: -15, z: -36, angler: true, anglerName: "별낚시꾼" },
  { id: "slot:3", no: 3, name: "낚시 자리 3", x: -9, z: -36 },
  { id: "slot:4", no: 4, name: "낚시 자리 4", x: -3, z: -36, angler: true, anglerName: "조용한낚시꾼" },
  { id: "slot:5", no: 5, name: "낚시 자리 5", x: 3, z: -36 },
  { id: "slot:6", no: 6, name: "낚시 자리 6", x: 9, z: -36, angler: true, anglerName: "물결낚시꾼" },
  { id: "slot:7", no: 7, name: "낚시 자리 7", x: 15, z: -36 },
  { id: "slot:8", no: 8, name: "낚시 자리 8", x: 21, z: -36, angler: true, anglerName: "노을낚시꾼" },
];

/** 강가 낚시 자리 = 3D 낚싯대 자리(부두). 서버 채집이 아니라 `catchFish` 낚시로 이어집니다. */
const GATHER_FISHING_NODES: FieldNode[] = FISHING_SLOTS.map((slot) =>
  node({
    id: slot.id,
    zone: "gather",
    name: slot.name,
    emoji: "🎣",
    tool: "rod",
    respawn: 0,
    x: slot.x,
    z: slot.z,
  }),
);

/*
 * 🌾 v3.12.0 — 채집물을 **촘촘하게**: 나무·약초·돌·광맥마다 서버가 아는 사본(`-b`·`-c`)까지 세워
 * 마을만 한 들판에 25곳이 보입니다. 캐면 12~20초 뒤 다시 자라납니다(서버가 정한 시간).
 */
const GATHER_NODES: FieldNode[] = [
  /* 나무 — 도끼 (9그루) */
  node({ id: "forest-oak", zone: "forest", name: "큰 참나무", emoji: "🌳", tool: "axe", respawn: 14, x: -16, z: 6 }),
  node({ id: "forest-oak-b", zone: "forest", name: "큰 참나무", emoji: "🌳", tool: "axe", respawn: 15, x: 12, z: 10 }),
  node({ id: "forest-oak-c", zone: "forest", name: "큰 참나무", emoji: "🌳", tool: "axe", respawn: 16, x: -6, z: -12 }),
  node({ id: "forest-oak-d", zone: "forest", name: "큰 참나무", emoji: "🌳", tool: "axe", respawn: 14, x: 22, z: 2 }),
  node({ id: "forest-oak-e", zone: "forest", name: "큰 참나무", emoji: "🌳", tool: "axe", respawn: 15, x: -24, z: 12 }),
  node({ id: "forest-oak-f", zone: "forest", name: "큰 참나무", emoji: "🌳", tool: "axe", respawn: 16, x: 4, z: 16 }),
  node({ id: "forest-oak-g", zone: "forest", name: "큰 참나무", emoji: "🌳", tool: "axe", respawn: 14, x: 18, z: -22 }),
  node({ id: "forest-oak-h", zone: "forest", name: "큰 참나무", emoji: "🌳", tool: "axe", respawn: 15, x: -18, z: -28 }),
  node({ id: "forest-oak-i", zone: "forest", name: "큰 참나무", emoji: "🌳", tool: "axe", respawn: 16, x: 2, z: -30 }),
  /* 약초·열매 덤불 — 맨손 (6곳) */
  node({ id: "forest-bush", zone: "forest", name: "약초 덤불", emoji: "🌾", tool: "hand", respawn: 13, x: -20, z: -6 }),
  node({ id: "forest-bush-b", zone: "forest", name: "열매 덤불", emoji: "🫐", tool: "hand", respawn: 14, x: 6, z: -3 }),
  node({ id: "forest-bush-c", zone: "forest", name: "약초 덤불", emoji: "🌾", tool: "hand", respawn: 15, x: 20, z: -18 }),
  node({ id: "forest-bush-d", zone: "forest", name: "열매 덤불", emoji: "🫐", tool: "hand", respawn: 13, x: -8, z: 8 }),
  node({ id: "forest-bush-e", zone: "forest", name: "약초 덤불", emoji: "🌾", tool: "hand", respawn: 14, x: 14, z: -8 }),
  node({ id: "forest-bush-f", zone: "forest", name: "열매 덤불", emoji: "🫐", tool: "hand", respawn: 15, x: -2, z: -22 }),
  /* 돌 — 곡괭이 (6곳) */
  node({ id: "mountain-rock", zone: "mountain", name: "돌무더기", emoji: "🪨", tool: "pickaxe", respawn: 15, x: -4, z: 12 }),
  node({ id: "mountain-rock-b", zone: "mountain", name: "돌무더기", emoji: "🪨", tool: "pickaxe", respawn: 16, x: 18, z: 16 }),
  node({ id: "mountain-rock-c", zone: "mountain", name: "돌무더기", emoji: "🪨", tool: "pickaxe", respawn: 17, x: -24, z: 16 }),
  node({ id: "mountain-rock-d", zone: "mountain", name: "돌무더기", emoji: "🪨", tool: "pickaxe", respawn: 15, x: 8, z: -14 }),
  node({ id: "mountain-rock-e", zone: "mountain", name: "돌무더기", emoji: "🪨", tool: "pickaxe", respawn: 16, x: -14, z: -18 }),
  node({ id: "mountain-rock-f", zone: "mountain", name: "돌무더기", emoji: "🪨", tool: "pickaxe", respawn: 17, x: 24, z: -30 }),
  /* 광맥 — 곡괭이 (9곳) */
  node({ id: "mountain-iron", zone: "mountain", name: "철광맥", emoji: "⛏️", tool: "pickaxe", respawn: 15, x: 10, z: -24 }),
  node({ id: "mountain-iron-b", zone: "mountain", name: "철광맥", emoji: "⛏️", tool: "pickaxe", respawn: 16, x: -20, z: -32 }),
  node({ id: "mountain-iron-c", zone: "mountain", name: "철광맥", emoji: "⛏️", tool: "pickaxe", respawn: 15, x: 6, z: 4 }),
  node({ id: "mountain-copper", zone: "mountain", name: "구리 광맥", emoji: "🟠", tool: "pickaxe", respawn: 16, x: -13, z: -27 }),
  node({ id: "mountain-copper-b", zone: "mountain", name: "구리 광맥", emoji: "🟠", tool: "pickaxe", respawn: 15, x: 16, z: -34 }),
  node({ id: "mountain-copper-c", zone: "mountain", name: "구리 광맥", emoji: "🟠", tool: "pickaxe", respawn: 16, x: -26, z: 2 }),
  node({ id: "mountain-crystal", zone: "mountain", name: "수정 동굴", emoji: "💎", tool: "pickaxe", respawn: 17, x: 23, z: -27 }),
  node({ id: "mountain-crystal-b", zone: "mountain", name: "수정 동굴", emoji: "💎", tool: "pickaxe", respawn: 17, x: -10, z: 14 }),
  node({ id: "mountain-crystal-c", zone: "mountain", name: "수정 동굴", emoji: "💎", tool: "pickaxe", respawn: 17, x: 0, z: -34 }),
  /* 보너스 — 고대 상자·무너진 기계 (4곳) */
  node({ id: "ruins-chest", zone: "ruins", name: "고대 상자", emoji: "📦", tool: "hand", respawn: 18, x: 0, z: -20 }),
  node({ id: "ruins-chest-b", zone: "ruins", name: "고대 상자", emoji: "📦", tool: "hand", respawn: 18, x: -22, z: 8 }),
  node({ id: "ruins-scrap", zone: "ruins", name: "무너진 기계", emoji: "⚙️", tool: "pickaxe", respawn: 18, x: -27, z: -20 }),
  node({ id: "ruins-scrap-b", zone: "ruins", name: "무너진 기계", emoji: "⚙️", tool: "pickaxe", respawn: 18, x: 26, z: 8 }),
];

const GATHER_ZONE: CraftZone = {
  id: "gather",
  name: "채집·낚시 방",
  short: "채집터",
  emoji: "🌾",
  level: 1,
  difficulty: "힐링",
  desc: "나무·돌·약초를 모으고, 필드 끝 강가에서 여럿이 나란히 낚시합니다",
  ground: "#93d08a",
  sky: "#d4eefb",
  nodes: [...GATHER_NODES, ...GATHER_FISHING_NODES],
  monsters: [],
};

/* ------------------------------------------------------------------ *
 * 두 방
 * ------------------------------------------------------------------ */

export const HUNT_ROOM: RoomSpec = {
  id: "hunt",
  route: "#/taerin-hunt",
  name: "사냥터 방",
  short: "사냥터",
  emoji: "⚔️",
  subtitle: "걸어 들어가며 존 1 → 존 2 → 존 3 → 존 4 → 보스",
  bounds: { minX: -30, maxX: 30, minZ: -112, maxZ: 30 },
  /* 🚪 문은 **길 왼쪽**에 — 화면 뒤통수에 큰 문짝이 걸리지 않게(마을 외곽 필드와 같은 자리 규칙). */
  spawn: { x: 0, z: 16 },
  gate: { x: -7.5, z: 24 },
  zone: HUNT_ZONE,
  bands: HUNT_BANDS,
  fishingSlots: [],
  river: null,
  bossRespawn: 210,
  bossId: "abyss-warden",
};

export const GATHER_ROOM: RoomSpec = {
  id: "gather",
  route: "#/taerin-gather",
  name: "채집·낚시 방",
  short: "채집터",
  emoji: "🌾",
  subtitle: "채집 필드 + 강가 다인원 낚시터",
  bounds: { minX: -30, maxX: 30, minZ: -56, maxZ: 26 },
  spawn: { x: 0, z: 16 },
  gate: { x: -7.5, z: 22 },
  zone: GATHER_ZONE,
  bands: [],
  fishingSlots: FISHING_SLOTS,
  /* 🌊 강 — 물가 z=-40 에서 건너편(-52)까지 12m 폭. 그 너머에도 모래 둑·풀밭이 이어집니다. */
  river: { z: -40, width: 12, color: "#6fc7e8" },
  bossRespawn: 0,
  bossId: null,
};

/* ------------------------------------------------------------------ *
 * ③ 파티 던전 방 — 1번~10번 보스
 * ------------------------------------------------------------------ */

/** 던전 복도의 방 20개 — 1번(입구)에서 20번(가장 깊은 곳)까지 */
export const DUNGEON_BANDS: RoomBand[] = DUNGEON_BOSSES.map((boss) => ({
  id: `room${boss.no}`,
  label: `${boss.no}번 방 · ${boss.name}`,
  short: `${boss.no}번 방`,
  emoji: boss.emoji,
  zFrom: boss.z + 5,
  zTo: boss.z - 5,
  ground: "#3b3350",
  note: boss.desc,
}));

/** 던전 보스 20마리 — 전투·드롭은 방 안에서만 돌고 서버를 부르지 않습니다. */
const DUNGEON_MONSTERS: FieldMonster[] = DUNGEON_BOSSES.map((boss) =>
  monster({
    id: boss.id,
    zone: "dungeon",
    name: `${boss.no}번 · ${boss.name}`,
    emoji: boss.emoji,
    respawn: 45,
    x: boss.x,
    z: boss.z,
    look: boss.look,
    hp: Math.max(1, Math.round(boss.maxHp / 10)),
    boss: true,
    bossNo: boss.no,
    maxHp: boss.maxHp,
    damage: boss.damage,
    scale: boss.scale,
    tint: boss.tint,
  }),
);

const DUNGEON_ZONE: CraftZone = {
  id: "dungeon",
  name: "파티 던전",
  short: "던전",
  emoji: "🏰",
  level: 5,
  difficulty: "보스 20",
  desc: "1번부터 20번까지 — 깊이 들어갈수록 강한 보스가 기다립니다",
  /* 🌑 v3.14.0 — 11번부터는 심연의 색(보랏빛)으로 이어집니다. */
  ground: "#3b3350",
  sky: "#1b1630",
  nodes: [],
  monsters: DUNGEON_MONSTERS,
};

export const DUNGEON_ROOM: RoomSpec = {
  id: "dungeon",
  route: "#/taerin-dungeon",
  name: "파티 던전 방",
  short: "던전",
  emoji: "🏰",
  subtitle: "1번 방부터 20번 방까지 — 보스 20마리",
  bounds: { minX: -26, maxX: 26, minZ: -206, maxZ: 22 },
  spawn: { x: 0, z: 16 },
  gate: { x: -7.5, z: 22 },
  zone: DUNGEON_ZONE,
  bands: DUNGEON_BANDS,
  fishingSlots: [],
  river: null,
  /* 보스를 쓰러뜨리면 45초 뒤 같은 자리에 다시 나옵니다(혼자서도 1~10번 반복 도전). */
  bossRespawn: 45,
  bossId: "dungeon-boss-10",
};

export const ROOM_SPECS: Record<RoomId, RoomSpec> = {
  hunt: HUNT_ROOM,
  gather: GATHER_ROOM,
  dungeon: DUNGEON_ROOM,
};

export function roomSpecOf(room: RoomId | null | undefined): RoomSpec | null {
  return room ? ROOM_SPECS[room] ?? null : null;
}

/** 주소·구역 id 로 방 찾기 — 옛 주소(`#/taerin-field?zone=mountain`)도 받아 줍니다. */
export function roomOfZone(zoneId: string): RoomId {
  if (zoneId === "dungeon") return "dungeon";
  if (zoneId === "gather" || zoneId === "lake" || zoneId === "forest") return "gather";
  return "hunt";
}

/**
 * 지금 서 있는 자리(z)가 어느 존인지 — 남쪽(문)에서 북쪽(보스)으로 들어갈수록 깊어집니다.
 * 존 밖(문 쪽 들판)은 가장 얕은 존(존 1)으로 봅니다.
 */
export function bandAt(room: RoomSpec, z: number): RoomBand | null {
  if (!room.bands.length) return null;
  for (const band of room.bands) {
    if (z <= band.zFrom && z > band.zTo) return band;
  }
  return z > room.bands[0].zFrom ? room.bands[0] : room.bands[room.bands.length - 1];
}

/** 화면 배지에 쓸 짧은 이름 — `⚔️ 사냥터 방 · 존 2 (중급)` */
export function bandLabel(room: RoomSpec, z: number): string {
  const band = bandAt(room, z);
  if (!band) return `${room.emoji} ${room.name}`;
  return `${band.emoji} ${band.label}`;
}

/** 낚시 자리 하나 찾기 */
export function fishingSlotOf(id: string): FishingSlot | undefined {
  return FISHING_SLOTS.find((slot) => slot.id === id);
}

/** NPC 낚시꾼이 서는 자리 — 강가에 함께 낚시하는 분위기를 만듭니다. */
export function anglerSlots(): FishingSlot[] {
  return FISHING_SLOTS.filter((slot) => slot.angler);
}

/** 채집·낚시 방의 강가 자리 중 **사람이 쓸 수 있는** 자리(겹치지 않는 좌표) */
export function freeFishingSlots(): FishingSlot[] {
  return FISHING_SLOTS.filter((slot) => !slot.angler);
}

/** 낚시 자리인지 (노드 id `slot:3` → 낚시) */
export function isFishingSlotId(id: string): boolean {
  return id.startsWith("slot:");
}
