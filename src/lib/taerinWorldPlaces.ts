/**
 * 🗺️ 태린이 지도 — 3D 마을의 배치표.
 *
 * 3D 장면(`taerinWorld.ts`)과 화면(`TaerinWorld3D.tsx`)이 **같은 좌표·같은 길**을 쓰도록
 * 여기에 한 번만 적어 둡니다. three 를 쓰지 않는 순수 값이라 테스트에서도 그대로 확인합니다.
 *
 * 2026-12-10: 첫 화면(`#/`)까지 이 마을로 통합하면서, 기존 MBTI 테스트들도 길 위의
 * 건물(마음 연구소 · 심층 연구소 · 동물 파크 · MZ 클럽)로 함께 세웠습니다.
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

/** 걸을 수 있는 범위 — 길(±1.6)과 길가 잔디까지 */
export const WORLD_BOUNDS = { minX: -3.3, maxX: 3.3, minZ: -23.5, maxZ: 16.4 } as const;

/** 내 캐릭터가 서서 시작하는 자리 */
export const START_POSITION = { x: 0, z: 15.2 } as const;

/** 건물이 놓이는 자리 — 아래(가까운) 것부터 위(먼) 것까지 */
export const WORLD_PLACES: WorldPlace[] = [
  {
    id: "sign",
    name: "마을 안내",
    emoji: "🗺️",
    desc: "동네 구역을 한눈에 보고 바로 가요",
    side: "left",
    x: -2.6,
    z: 16.8,
    labelY: 3.1,
    action: { kind: "map" },
  },
  {
    id: "avatar",
    name: "아바타 공방",
    emoji: "🧑‍🎨",
    desc: "내 캐릭터를 꾸며요",
    side: "right",
    x: 4.9,
    z: 12.6,
    labelY: 3.9,
    action: { kind: "route", route: "#/taerin-avatar" },
  },
  {
    id: "color",
    name: "색깔 마을",
    emoji: "🎨",
    desc: "좋아하는 색으로 네 글자",
    side: "left",
    x: -5.0,
    z: 11.9,
    labelY: 4.6,
    action: { kind: "route", route: "#/taerin-color" },
  },
  {
    id: "lounge",
    name: "휴게실",
    emoji: "🛋️",
    desc: "친구랑 방 코드로 모여 놀기",
    side: "right",
    x: 4.9,
    z: 3.2,
    labelY: 3.8,
    action: { kind: "route", route: "#/taerin-lounge" },
  },
  {
    id: "study",
    name: "독서실",
    emoji: "📚",
    desc: "혼자 문제를 풀어 기록 세우기",
    side: "left",
    x: -5.0,
    z: 2.6,
    labelY: 4.1,
    action: { kind: "route", route: "#/taerin-study" },
  },
  {
    id: "school",
    name: "학교",
    emoji: "🏫",
    desc: "4교시 시험으로 겨루는 교실",
    side: "right",
    x: 5.1,
    z: -3.4,
    labelY: 5.4,
    action: { kind: "route", route: "#/taerin-school" },
  },
  {
    id: "hill",
    name: "서술형 언덕",
    emoji: "🏔️",
    desc: "물건 3개로 위기를 넘어가요",
    side: "left",
    x: -8.0,
    z: -4.2,
    labelY: 4.4,
    action: { kind: "survival" },
  },
  {
    id: "kids",
    name: "동물 파크",
    emoji: "🐾",
    desc: "어린이·초등 동물 테스트",
    side: "left",
    x: -5.0,
    z: -10.6,
    labelY: 4.0,
    action: { kind: "mode", mode: "kids" },
  },
  {
    id: "mz",
    name: "센스 클럽",
    emoji: "🛼",
    desc: "MZ 일상·센스 테스트",
    side: "right",
    x: 4.9,
    z: -10.0,
    labelY: 3.8,
    action: { kind: "mode", mode: "mz" },
  },
  {
    id: "light",
    name: "마음 연구소",
    emoji: "🧠",
    desc: "행동 MBTI 라이트 (1~2분)",
    side: "left",
    x: -5.0,
    z: -17.4,
    labelY: 3.9,
    action: { kind: "mode", mode: "lite" },
  },
  {
    id: "deep",
    name: "심층 연구소",
    emoji: "🔬",
    desc: "심층 성향 코드 (약 3분)",
    side: "right",
    x: 5.0,
    z: -17.0,
    labelY: 4.6,
    action: { kind: "mode", mode: "deep" },
  },
  {
    id: "works",
    name: "공사 중",
    emoji: "🚧",
    desc: "새 놀이를 짓고 있어요",
    side: "right",
    x: 4.8,
    z: -23.0,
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
  { id: "cloud-1", name: "예정 구름", x: 0, y: 7.6, z: -27 },
  { id: "cloud-2", name: "예정 구름", x: -1.9, y: 8.9, z: -31.5 },
  { id: "cloud-3", name: "예정 구름", x: 2.1, y: 7.2, z: -35.5 },
];

/** 길을 가로지르는 동네 횡단보도 자리 */
export const CROSSWALK_Z = 8;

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
