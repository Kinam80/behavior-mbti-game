/**
 * 🗺️ 태린이 지도 — 3D 마을의 배치표.
 *
 * 3D 장면(`taerinWorld.ts`)과 화면(`TaerinWorld3D.tsx`)이 **같은 좌표·같은 길**을 쓰도록
 * 여기에 한 번만 적어 둡니다. three 를 쓰지 않는 순수 값이라 테스트에서도 그대로 확인합니다.
 *
 * 2026-12-10: 첫 화면(`#/`)까지 이 마을로 통합하면서, 기존 MBTI 테스트들도 길 위의
 * 건물(행동 MBTI · 심층 MBTI · 어린이 MBTI · MZ MBTI)로 함께 세웠습니다.
 * 2026-12-10(2차): "길이 너무 좁고 답답하다"는 피드백에 맞춰 **마을 전체를 크게 넓혔습니다.**
 *   - 돌길 폭 3.24 → 8.6 (2.7배)
 *   - 건물 좌우 오프셋 ±5 → ±11.5 (2.3배), 앞뒤 간격 6 → 12~13 (2배)
 *   - 걷는 범위·건물 자리·장식은 모두 아래 상수에서 계산해 서로 어긋나지 않습니다.
 *
 * 좌표 약속
 * - 길은 z 축을 따라 놓입니다. **z 가 작아질수록 지도 위쪽**(새로 자라는 쪽)입니다.
 * - x 는 길의 왼쪽(-)·오른쪽(+).
 * - 카메라는 캐릭터 뒤(+z 쪽)에서 길을 내려다봅니다.
 *
 * 2026-12-10(3차): **오픈월드** — 예전에는 가운데 돌길(±5.55)에서만 걸었지만, 이제는
 * 울타리 안쪽 마을 전체(가로 ±17.5 · 세로 -48.9~25.5)를 잔디·건물 사이까지 자유롭게
 * 걸어 다닙니다. 건물 본체(`blocker`)와 큰 나무만 살짝 피해 갑니다.
 * 건물마다 문 앞 자리(`door`)와, 돌길에서 문 앞으로 이어지는 작은 오솔길을 함께 적어 둡니다.
 */

import type { RectBlocker } from "./taerinWorldCollision";

export type PlaceAction =
  | { kind: "route"; route: string }
  /** 기존 MBTI 테스트 — lite(행동) / deep(심층) / kids(어린이 동물) / mz */
  | { kind: "mode"; mode: "lite" | "deep" | "kids" | "mz" }
  /** 기존 서바이벌 흐름 열기 */
  | { kind: "survival" }
  /** 마을 안내판 — 전체 구역 목록 열기 */
  | { kind: "map" }
  /** 🔨 공동 작업실 — 가구·전자제품 제작 창을 엽니다 */
  | { kind: "craft" }
  /** ⚒️ 강화소 — 공동 작업실의 제련소(장비 강화) 탭을 엽니다 (v3.6.0) */
  | { kind: "forge" }
  /** 🛒 v3.7.0 — 모든 구매(별 상점·우정 상점·검은별 교환소)를 한곳에 */
  | { kind: "shop" }
  /** 🕹️ 오락실 — 외부 웹게임(play.hancum.com)을 화면 안에서 엽니다 (v3.6.0) */
  | { kind: "arcade"; url: string }
  /** 마을 외곽 3D 필드로 들어가기 (숲·돌산·유적) */
  | { kind: "field"; zone: "forest" | "mountain" | "ruins" }
  /** 아직 길이 나지 않은 자리 — `message` 를 주면 그 건물만의 안내를 띄웁니다 */
  | { kind: "soon"; message?: string };

export interface WorldPlace {
  id: string;
  name: string;
  emoji: string;
  /** 목록·라벨에 쓰는 한 줄 설명 */
  desc: string;
  side: "left" | "right";
  x: number;
  z: number;
  /** 이름표를 띄울 높이(y) */
  labelY: number;
  action: PlaceAction;
  /**
   * 건물 본체의 충돌 상자 — 건물 중심에서의 오프셋(ox·oz)과 반폭(hw)·반깊이(hd).
   * 안내판처럼 부딪히지 않아도 되는 것은 비워 둡니다.
   */
  blocker?: { ox: number; oz: number; hw: number; hd: number };
  /**
   * 문 앞 자리를 직접 정할 때 — 건물 중심에서의 오프셋(dx·dz).
   * 비우면 앞면(+z) 가운데에서 조금 떨어진 곳을 씁니다.
   * (내 집은 문이 길 쪽을 보므로 길에서 바로 마주 서도록 적어 둡니다)
   */
  door?: { dx: number; dz: number };
}

/** 아직 길이 나지 않은 자리를 누르면 하는 말 */
export const SOON_MESSAGE = "아직 길이 나고 있어요 ☁️";

/* ------------------------------------------------------------------ *
 * 길·마을 크기 — 그림(taerinWorldArt)과 걷기(taerinWorld)가 같이 씁니다
 * ------------------------------------------------------------------ */

/** 가운데 돌길 폭 */
export const PATH_WIDTH = 8.6;
/** 길 중심에서 가장자리까지 */
export const PATH_HALF = PATH_WIDTH / 2;
/** 길 가장자리 돌(턱)의 x */
export const CURB_X = PATH_HALF + 0.38;
/** 길가 잔디(걸을 수 있는 곳)의 가장자리 */
export const WALK_EDGE = PATH_HALF + 1.25;
/** 길이 시작하는(가까운) 끝 */
export const VILLAGE_NEAR_Z = 24;
/** 길이 끝나는(먼) 끝 — 여기서부터는 아직 길을 놓는 중 */
export const VILLAGE_FAR_Z = -90.5;

/** 건물이 놓이는 좌우 오프셋 */
export const BUILDING_X = 11.5;

/** 길을 가로지르는 동네 횡단보도 자리 */
export const CROSSWALK_Z = 12.8;

/**
 * 차도 — 폭 5.4 (z ±2.7). **건물은 이 길 위에 올라타지 않습니다.**
 * 입구 아치문 → 인도 → 가로 차도(횡단보도·신호등) → 인도 → 건물 줄 순서입니다.
 */
export const ROAD_HALF_DEPTH = 2.7;
/** 차도 양옆 인도 폭 */
export const SIDEWALK_DEPTH = 1.4;
/** 차도의 가까운(+z)·먼(-z) 가장자리 */
export const ROAD_NEAR_EDGE = CROSSWALK_Z + ROAD_HALF_DEPTH; // 15.5
export const ROAD_FAR_EDGE = CROSSWALK_Z - ROAD_HALF_DEPTH; // 10.1
/** 차도 + 인도 — 이 사이에는 건물을 세우지 않습니다(차도 위 건물 금지) */
export const ROAD_KEEP_OUT = {
  near: CROSSWALK_Z + ROAD_HALF_DEPTH + SIDEWALK_DEPTH, // 16.9
  far: CROSSWALK_Z - ROAD_HALF_DEPTH - SIDEWALK_DEPTH, // 8.7
} as const;

/**
 * 걸을 수 있는 범위 — 길과 길가 잔디, 건물 사이, 울타리 안쪽 마을 전체.
 * (2026-12-10: 길 위만 걷던 좁은 범위를 오픈월드로 크게 넓혔습니다.)
 */
export const WORLD_BOUNDS = {
  minX: -(BUILDING_X + 6), // -17.5 — 울타리 왼쪽 끝
  maxX: BUILDING_X + 6,
  minZ: VILLAGE_FAR_Z - 0.4,
  // 입구 쪽(카메라 뒤)은 울타리 없이 잔디가 이어집니다.
  maxZ: VILLAGE_NEAR_Z + 1.5,
} as const;

/** 마을을 두르는 낮은 나무 울타리 — 왼쪽·오른쪽·위쪽 끝에만 세웁니다. */
export const WORLD_FENCE = {
  x: WORLD_BOUNDS.maxX,
  farZ: WORLD_BOUNDS.minZ,
  nearZ: WORLD_BOUNDS.maxZ,
  height: 0.85,
} as const;

/** 입구 환영 아치문 — 첫 화면에서 캐릭터가 정면으로 마주하고 그 아래를 걸어 지나갑니다. */
export const ARCH_GATE = {
  z: 17.4,
  /** 기둥이 서는 x (길 폭보다 조금 넓게) */
  span: 4.9,
  postHeight: 3.5,
  /** 현판 높이 — 지붕 아래에 매달려 캐릭터 머리 위로 지나갑니다 */
  signY: 2.88,
  title: "태린이의 비밀 놀이터",
  subtitle: "태린이의 3D 마을 길 · 환영합니다",
} as const;

/** 내 캐릭터가 서서 시작하는 자리 */
export const START_POSITION = { x: 0, z: 20.4 } as const;

/** 건물 문 앞에 서는 자리 — 건물 앞면에서 이만큼 떨어져 섭니다. */
export const DOOR_GAP = 0.95;
/** 문 앞 이만큼 안으로 들어가면 "들어가기" 안내가 뜹니다. */
export const DOOR_NEAR_RADIUS = 2.5;

/**
 * 지도 위 좌표 → 0~1 (미니맵·전체 지도가 같은 비율을 씁니다)
 * z 는 가까운 쪽(아래)이 1, 먼 쪽(위)이 0 입니다.
 */
export const MAP_VIEW = {
  minX: -BUILDING_X - 6.5,
  maxX: BUILDING_X + 6.5,
  minZ: VILLAGE_FAR_Z - 4,
  maxZ: VILLAGE_NEAR_Z + 3,
} as const;

export function mapPercent(x: number, z: number): { left: number; top: number } {
  const width = MAP_VIEW.maxX - MAP_VIEW.minX;
  const depth = MAP_VIEW.maxZ - MAP_VIEW.minZ;
  return {
    left: ((x - MAP_VIEW.minX) / width) * 100,
    // 지도는 위가 먼 쪽(마을 끝), 아래가 가까운 쪽(입구)입니다.
    top: ((z - MAP_VIEW.minZ) / depth) * 100,
  };
}

/** 건물이 놓이는 자리 — 아래(가까운) 것부터 위(먼) 것까지 */
export const WORLD_PLACES: WorldPlace[] = [
  {
    id: "sign",
    name: "마을 안내",
    emoji: "🗺️",
    desc: "동네 구역을 한눈에 보고 바로 가요",
    side: "left",
    x: -6.9,
    z: 22.0,
    labelY: 3.1,
    action: { kind: "map" },
  },
  {
    id: "avatar",
    name: "아바타 공방",
    emoji: "🧑‍🎨",
    desc: "내 캐릭터를 꾸며요",
    side: "right",
    x: 10.4,
    // 차도 **앞쪽(입구 쪽) 인도** — 문을 나서면 바로 차도를 건너지 않아도 됩니다.
    z: 18.2,
    labelY: 3.9,
    action: { kind: "route", route: "#/taerin-avatar" },
    blocker: { ox: -0.18, oz: -0.13, hw: 1.26, hd: 1.95 },
  },
  {
    id: "color",
    name: "색깔 마을",
    emoji: "🎨",
    desc: "좋아하는 색으로 네 글자",
    side: "left",
    x: -11.7,
    z: -19.0,
    labelY: 4.6,
    action: { kind: "route", route: "#/taerin-color" },
    blocker: { ox: 0.3, oz: -0.2, hw: 2.1, hd: 2.6 },
  },
  {
    id: "lounge",
    name: "휴게실",
    emoji: "🛋️",
    desc: "친구랑 방 코드로 모여 놀기",
    side: "right",
    x: 11.6,
    z: 5.5,
    labelY: 3.8,
    action: { kind: "route", route: "#/taerin-lounge" },
    blocker: { ox: -0.1, oz: -0.21, hw: 2.2, hd: 2.25 },
  },
  {
    id: "study",
    name: "독서실",
    emoji: "📚",
    desc: "혼자 문제를 풀어 기록 세우기",
    side: "left",
    x: -11.4,
    z: -6.0,
    labelY: 4.1,
    action: { kind: "route", route: "#/taerin-study" },
    blocker: { ox: 0.28, oz: 0.33, hw: 1.5, hd: 2.5 },
  },
  {
    id: "school",
    name: "학교",
    emoji: "🏫",
    desc: "4교시 시험으로 겨루는 교실",
    side: "left",
    x: -12.0,
    z: 5.5,
    labelY: 5.4,
    action: { kind: "route", route: "#/taerin-school" },
    blocker: { ox: -0.24, oz: 0, hw: 1.65, hd: 2.35 },
  },
  {
    id: "home",
    name: "내 집",
    emoji: "🏠",
    desc: "내 방을 꾸미고 음악을 틀어요",
    side: "left",
    // 입구 쪽 인도 — 마을에 들어서면 바로 왼쪽에 내 집이 있습니다(아바타 공방 맞은편).
    x: -11.5,
    z: 18.2,
    labelY: 4.5,
    action: { kind: "route", route: "#/taerin-home" },
    blocker: { ox: -0.1, oz: 0, hw: 2.0, hd: 2.15 },
    // 문이 길(동쪽)을 보고 있어, 길에서 집 앞으로 바로 마주 서게 합니다.
    door: { dx: 2.95, dz: 0.2 },
  },
  /* ---------------- 🕹️ 오락실 · ⚒️ 강화소 (v3.6.0) ----------------
   * 기존 건물 사이(color·lounge 6 ↔ study·school -5)의 빈 한 줄(z≈0.4)에 좌우 짝으로 섭니다.
   * 오락실은 외부 웹게임(play.hancum.com), 강화소는 공동 작업실의 ⚒️ 제련소 탭으로 이어집니다. */
  {
    id: "arcade",
    name: "오락실",
    emoji: "🕹️",
    desc: "play.hancum.com 웹게임으로 놀러 가요",
    side: "right",
    x: 11.6,
    z: -6.0,
    labelY: 3.9,
    action: { kind: "arcade", url: "https://play.hancum.com/" },
    // 좁은 사이 줄이라 충돌 상자를 건물 몸통만큼만 — 문 앞 자리(2.5m)가 앞뒤 건물과 겹치지 않게.
    blocker: { ox: 0, oz: 0, hw: 1.4, hd: 1.2 },
  },
  {
    id: "shop",
    name: "마을 상점",
    emoji: "🛒",
    desc: "별 상점·우정 상점·검은별 교환소",
    side: "right",
    x: 11.6,
    z: -57.0,
    labelY: 3.9,
    action: { kind: "shop" },
    blocker: { ox: 0, oz: 0, hw: 1.4, hd: 1.2 },
  },
  {
    id: "hill",
    name: "서바이벌 행동 MBTI",
    emoji: "🏔️",
    desc: "물건 3개로 위기를 넘어가요",
    side: "left",
    x: -13.2,
    z: -44.0,
    labelY: 4.4,
    action: { kind: "survival" },
    blocker: { ox: 0, oz: 0, hw: 3.8, hd: 3.9 },
  },
  {
    id: "mz",
    name: "MZ MBTI",
    emoji: "🛼",
    desc: "MZ 일상·센스 테스트",
    side: "right",
    x: 11.4,
    z: -19.0,
    labelY: 3.8,
    action: { kind: "mode", mode: "mz" },
    blocker: { ox: -0.69, oz: -0.2, hw: 1.75, hd: 2.6 },
  },
  {
    id: "kids",
    name: "어린이 MBTI",
    emoji: "🐾",
    desc: "어린이·초등 동물 테스트",
    side: "left",
    x: -11.6,
    z: -31.0,
    labelY: 4.0,
    action: { kind: "mode", mode: "kids" },
    blocker: { ox: 0.96, oz: 0.38, hw: 2.1, hd: 2.7 },
  },
  {
    id: "deep",
    name: "심층 MBTI",
    emoji: "🔬",
    desc: "심층 성향 코드 (약 3분)",
    side: "right",
    x: 11.6,
    z: -31.0,
    labelY: 4.6,
    action: { kind: "mode", mode: "deep" },
    blocker: { ox: -0.1, oz: 0, hw: 1.25, hd: 1.6 },
  },
  {
    id: "light",
    name: "행동 MBTI",
    emoji: "🧠",
    desc: "행동 MBTI 라이트 (1~2분)",
    side: "right",
    x: 11.4,
    z: -44.0,
    labelY: 3.9,
    action: { kind: "mode", mode: "lite" },
    blocker: { ox: 0.04, oz: 0, hw: 1.25, hd: 1.7 },
  },
  {
    /*
     * 2026-12-12: 집 안을 '쉬는 곳'으로 두기로 해서, 가구·전자제품을 만드는 **제작대는
     * 마을 길가의 공동 작업실(공방)** 로 옮겼습니다.
     * 2026-12-12(2단계): 채집 재료가 열리면서 문을 열었습니다 — 문 앞에서 [들어가기] 를 누르면
     * 제작 창(1차 가공 · 가구·전자제품 · 간식 · 가방 · 도감)이 뜹니다.
     */
    id: "craft",
    name: "공동 작업실",
    emoji: "🔨",
    desc: "채집한 재료로 가구·전자제품을 만들어요",
    side: "left",
    x: -11.4,
    z: -57.0,
    labelY: 3.4,
    action: { kind: "craft" },
    blocker: { ox: 0, oz: -0.03, hw: 2.1, hd: 2.0 },
  },
  /* ---------------- 🎣 3D 호수 낚시터 (v3.7.0) ----------------
   * 길 끝의 호수 — 데크로 걸어가면 [들어가기] 로 낚시터 화면이 열립니다.
   * 물은 걸을 수 없지만 데크와 둑길은 걸을 수 있습니다(충돌 상자 없음). */
  {
    id: "lake",
    name: "호수 낚시터",
    emoji: "🎣",
    desc: "찌를 던지고 입질을 기다려 물고기를 낚아요",
    side: "left",
    x: 0,
    z: -74.0,
    labelY: 3.4,
    action: { kind: "route", route: "#/taerin-lake" },
    door: { dx: 0, dz: 4.2 },
  },
  /* ---------------- 🌲 마을 외곽 — 길 끝의 세 문 (2026-12-12 2단계) ---------------- */
  {
    id: "field-forest",
    name: "속삭임의 숲",
    emoji: "🌲",
    desc: "나무·들풀·호수 낚시 (입문)",
    side: "left",
    x: -11.4,
    z: -82.0,
    labelY: 3.6,
    action: { kind: "field", zone: "forest" },
    blocker: { ox: 0, oz: 0, hw: 1.7, hd: 1.5 },
  },
  {
    id: "field-mountain",
    name: "거친 돌산",
    emoji: "⛰️",
    desc: "돌·철·구리·수정 캐기 (중급)",
    side: "right",
    x: 11.4,
    z: -82.0,
    labelY: 3.6,
    action: { kind: "field", zone: "mountain" },
    blocker: { ox: 0, oz: 0, hw: 1.7, hd: 1.5 },
  },
  {
    id: "field-ruins",
    name: "고대 유적 외곽",
    emoji: "🏛️",
    desc: "금광석·마력 수정·수호자 (상급)",
    side: "left",
    x: 0,
    z: -89.0,
    labelY: 3.8,
    action: { kind: "field", zone: "ruins" },
    blocker: { ox: 0, oz: 0, hw: 1.8, hd: 1.5 },
  },
];

/**
 * 🌲 마을 외곽 출구 3개(2026-12-12 2단계) — 마을 **맨 끝**에서 숲·돌산·유적으로 나가는 문입니다.
 * 일반 건물과 달리 길 끝에 나란히 서므로, 좌우 짝·10m 간격 규칙에서는 빼고
 * "마을 끝(z ≤ -44)에만 선다"는 규칙으로 확인합니다.
 */
export const EXIT_PLACE_IDS: readonly string[] = ["field-forest", "field-mountain", "field-ruins", "lake"];

/** 건물 본체가 차지하는 자리(월드 좌표) — 차도 위에 올라타지 않는지 테스트가 확인합니다. */
export function placeFootprint(
  place: WorldPlace,
): { x1: number; x2: number; z1: number; z2: number } | null {
  const b = place.blocker;
  if (!b) return null;
  return {
    x1: place.x + b.ox - b.hw,
    x2: place.x + b.ox + b.hw,
    z1: place.z + b.oz - b.hd,
    z2: place.z + b.oz + b.hd,
  };
}

/** 안내판·전체 목록에 묶어 보여 줄 순서 */
export interface ZoneGroup {
  title: string;
  note: string;
  ids: string[];
}

export const ZONE_GROUPS: ZoneGroup[] = [
  {
    title: "🧠 행동 MBTI 연구소",
    note: "상황 속 선택으로 성격을 읽어요",
    ids: ["light", "deep"],
  },
  {
    title: "🎈 아이·친구 테스트",
    note: "가볍게 1~3분",
    ids: ["kids", "mz", "hill"],
  },
  {
    title: "🌈 태린이 놀이터",
    note: "색깔·시험·연습·꾸미기",
    ids: ["color", "lounge", "school", "study", "avatar", "home"],
  },
  {
    title: "🔨 만드는 곳",
    note: "가구·간식 제작 · 제련소 · 방어선 강화",
    ids: ["craft"],
  },
  {
    title: "🕹️ 놀고 사는 곳",
    note: "오락실 · 별 상점 · 우정 상점 · 교환소 · 호수 낚시터",
    ids: ["arcade", "shop", "lake"],
  },
  {
    title: "🌲 마을 외곽",
    note: "걸어서 나가 채집·낚시·사냥하는 3D 필드",
    ids: ["field-forest", "field-mountain", "field-ruins"],
  },
];

/** 위쪽 하늘에 떠 있는 예정 구름 3개 */
export const CLOUD_SPOTS: { id: string; name: string; x: number; y: number; z: number }[] = [
  { id: "cloud-1", name: "예정 구름", x: 0, y: 8.4, z: -55 },
  { id: "cloud-2", name: "예정 구름", x: -5.2, y: 9.8, z: -60.5 },
  { id: "cloud-3", name: "예정 구름", x: 5.4, y: 8.0, z: -65.5 },
];

/** 한 자리만 찾을 때 */
export function placeById(id: string): WorldPlace | undefined {
  return WORLD_PLACES.find((place) => place.id === id);
}

/** 길 밖으로 나가지 않게 — 탭·드래그·충돌 뒤에 걷는 자리를 다듬습니다. */
export function clampWalk(x: number, z: number): { x: number; z: number } {
  return {
    x: Math.min(WORLD_BOUNDS.maxX, Math.max(WORLD_BOUNDS.minX, x)),
    z: Math.min(WORLD_BOUNDS.maxZ, Math.max(WORLD_BOUNDS.minZ, z)),
  };
}

/** 건물마다의 문 앞 자리 — 지금은 건물 앞면 가운데에서 살짝 떨어진 곳입니다. */
export function doorPointFor(place: WorldPlace): { x: number; z: number } {
  if (place.door) return clampWalk(place.x + place.door.dx, place.z + place.door.dz);
  const b = place.blocker;
  if (!b) return clampWalk(place.x, place.z + 1.2);
  return clampWalk(place.x + b.ox, place.z + b.oz + b.hd + DOOR_GAP);
}

/** 그 건물 앞, 문 앞에 서는 자리 (지도·건물 탭으로 걸어갈 때도 여기로 갑니다) */
export function doorStepFor(place: WorldPlace): { x: number; z: number } {
  return doorPointFor(place);
}

/** 건물 본체 충돌 상자 + 입구 아치문 기둥 — 오픈월드에서 피해 갈 것들. */
export const PLACE_BLOCKERS: RectBlocker[] = [
  ...WORLD_PLACES.filter((place) => place.blocker).map((place) => {
    const b = place.blocker!;
    return {
      id: `place:${place.id}`,
      x: place.x + b.ox,
      z: place.z + b.oz,
      hw: b.hw,
      hd: b.hd,
    };
  }),
  { id: "arch:left", x: -ARCH_GATE.span, z: ARCH_GATE.z, hw: 0.42, hd: 0.42 },
  { id: "arch:right", x: ARCH_GATE.span, z: ARCH_GATE.z, hw: 0.42, hd: 0.42 },
];

/** 돌길에서 건물 문 앞으로 이어지는 작은 오솔길 (바닥에 그립니다) */
export interface DoorPath {
  id: string;
  start: { x: number; z: number };
  end: { x: number; z: number };
}

export function doorPaths(): DoorPath[] {
  // 출구 3개는 길 끝에 서 있어 오솔길을 따로 그리지 않습니다(길이 곧 문 앞까지 이어짐).
  return WORLD_PLACES.filter((place) => place.blocker && !EXIT_PLACE_IDS.includes(place.id)).map((place) => {
    const door = doorPointFor(place);
    return {
      id: place.id,
      start: { x: (place.x > 0 ? 1 : -1) * (CURB_X + 0.3), z: door.z },
      end: door,
    };
  });
}
