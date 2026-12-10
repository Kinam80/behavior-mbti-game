/**
 * 🗺️ 태린이 지도 — 3D 마을의 배치표.
 *
 * 3D 장면(`taerinWorld.ts`)과 화면(`TaerinWorld3D.tsx`)이 **같은 좌표·같은 길**을 쓰도록
 * 여기에 한 번만 적어 둡니다. three 를 쓰지 않는 순수 값이라 테스트에서도 그대로 확인합니다.
 *
 * 2026-12-10: 첫 화면(`#/`)까지 이 마을로 통합하면서, 기존 MBTI 테스트들도 길 위의
 * 건물(마음 연구소 · 심층 연구소 · 동물 파크 · MZ 클럽)로 함께 세웠습니다.
 * 2026-12-10(2차): "길이 너무 좁고 답답하다"는 피드백에 맞춰 **마을 전체를 크게 넓혔습니다.**
 *   - 돌길 폭 3.24 → 8.6 (2.7배)
 *   - 건물 좌우 오프셋 ±5 → ±11.5 (2.3배), 앞뒤 간격 6 → 12~13 (2배)
 *   - 걷는 범위·건물 자리·장식은 모두 아래 상수에서 계산해 서로 어긋나지 않습니다.
 *
 * 좌표 약속
 * - 길은 z 축을 따라 놓입니다. **z 가 작아질수록 지도 위쪽**(새로 자라는 쪽)입니다.
 * - x 는 길의 왼쪽(-)·오른쪽(+). 걷는 범위(WORLD_BOUNDS)는 길과 길가 잔디까지만입니다.
 * - 카메라는 캐릭터 뒤(+z 쪽)에서 길을 내려다봅니다.
 */

export type PlaceAction =
  | { kind: "route"; route: string }
  /** 기존 MBTI 테스트 — lite(행동) / deep(심층) / kids(어린이 동물) / mz */
  | { kind: "mode"; mode: "lite" | "deep" | "kids" | "mz" }
  /** 기존 서바이벌 흐름 열기 */
  | { kind: "survival" }
  /** 마을 안내판 — 전체 구역 목록 열기 */
  | { kind: "map" }
  /** 아직 길이 나지 않은 자리 */
  | { kind: "soon" };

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
export const VILLAGE_FAR_Z = -48.5;

/** 건물이 놓이는 좌우 오프셋 */
export const BUILDING_X = 11.5;

/** 길을 가로지르는 동네 횡단보도 자리 */
export const CROSSWALK_Z = 12.8;

/** 걸을 수 있는 범위 — 길과 길가 잔디까지 */
export const WORLD_BOUNDS = {
  minX: -WALK_EDGE,
  maxX: WALK_EDGE,
  minZ: VILLAGE_FAR_Z - 1.5,
  maxZ: VILLAGE_NEAR_Z - 0.6,
} as const;

/** 내 캐릭터가 서서 시작하는 자리 */
export const START_POSITION = { x: 0, z: 20.4 } as const;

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
    z: 16.6,
    labelY: 3.9,
    action: { kind: "route", route: "#/taerin-avatar" },
  },
  {
    id: "color",
    name: "색깔 마을",
    emoji: "🎨",
    desc: "좋아하는 색으로 네 글자",
    side: "left",
    x: -11.7,
    z: 9.6,
    labelY: 4.6,
    action: { kind: "route", route: "#/taerin-color" },
  },
  {
    id: "lounge",
    name: "휴게실",
    emoji: "🛋️",
    desc: "친구랑 방 코드로 모여 놀기",
    side: "right",
    x: 11.6,
    z: 4.2,
    labelY: 3.8,
    action: { kind: "route", route: "#/taerin-lounge" },
  },
  {
    id: "study",
    name: "독서실",
    emoji: "📚",
    desc: "혼자 문제를 풀어 기록 세우기",
    side: "left",
    x: -11.4,
    z: -3.2,
    labelY: 4.1,
    action: { kind: "route", route: "#/taerin-study" },
  },
  {
    id: "school",
    name: "학교",
    emoji: "🏫",
    desc: "4교시 시험으로 겨루는 교실",
    side: "right",
    x: 12.4,
    z: -8.6,
    labelY: 5.4,
    action: { kind: "route", route: "#/taerin-school" },
  },
  {
    id: "hill",
    name: "서술형 언덕",
    emoji: "🏔️",
    desc: "물건 3개로 위기를 넘어가요",
    side: "left",
    x: -13.2,
    z: -16.4,
    labelY: 4.4,
    action: { kind: "survival" },
  },
  {
    id: "mz",
    name: "센스 클럽",
    emoji: "🛼",
    desc: "MZ 일상·센스 테스트",
    side: "right",
    x: 11.4,
    z: -21.2,
    labelY: 3.8,
    action: { kind: "mode", mode: "mz" },
  },
  {
    id: "kids",
    name: "동물 파크",
    emoji: "🐾",
    desc: "어린이·초등 동물 테스트",
    side: "left",
    x: -11.6,
    z: -29.2,
    labelY: 4.0,
    action: { kind: "mode", mode: "kids" },
  },
  {
    id: "deep",
    name: "심층 연구소",
    emoji: "🔬",
    desc: "심층 성향 코드 (약 3분)",
    side: "right",
    x: 11.6,
    z: -33.8,
    labelY: 4.6,
    action: { kind: "mode", mode: "deep" },
  },
  {
    id: "light",
    name: "마음 연구소",
    emoji: "🧠",
    desc: "행동 MBTI 라이트 (1~2분)",
    side: "left",
    x: -11.4,
    z: -41.2,
    labelY: 3.9,
    action: { kind: "mode", mode: "lite" },
  },
  {
    id: "works",
    name: "공사 중",
    emoji: "🚧",
    desc: "새 놀이를 짓고 있어요",
    side: "right",
    x: 10.8,
    z: -45.4,
    labelY: 3.0,
    action: { kind: "soon" },
  },
];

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
    ids: ["color", "lounge", "school", "study", "avatar"],
  },
  {
    title: "🚧 짓는 중",
    note: "곧 새 놀이가 열려요",
    ids: ["works"],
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

/** 길 밖으로 나가지 않게 — 탭·드래그로 걷는 목표 지점을 다듬습니다. */
export function clampWalk(x: number, z: number): { x: number; z: number } {
  return {
    x: Math.min(WORLD_BOUNDS.maxX, Math.max(WORLD_BOUNDS.minX, x)),
    z: Math.min(WORLD_BOUNDS.maxZ, Math.max(WORLD_BOUNDS.minZ, z)),
  };
}

/** 그 건물 앞, 길 위에 서는 자리 (건물로 걸어갈 때 씁니다) */
export function doorStepFor(place: WorldPlace): { x: number; z: number } {
  const x = place.x > 0 ? Math.min(WORLD_BOUNDS.maxX, PATH_HALF - 0.6) : Math.max(WORLD_BOUNDS.minX, -PATH_HALF + 0.6);
  return { x, z: Math.min(WORLD_BOUNDS.maxZ, place.z + 1.2) };
}
