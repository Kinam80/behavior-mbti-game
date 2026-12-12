/**
 * 🏡 3D 내 집 — 방 칸·가구 크기·상호작용·벽지/바닥 색의 **순수 값**.
 *
 * three 를 쓰지 않는 값만 모아 두어, 화면(3D 엔진·2D 대체 화면)과 테스트가 같은 규칙을 씁니다.
 *
 * 좌표 약속
 * - 방은 가운데가 (0, 0) 입니다. x 는 오른쪽(+), z 는 카메라 쪽(+).
 * - 칸 하나는 `TILE`(1) 이고, 칸 (cx, cy) 의 가운데는
 *   `x = (cx + w/2 - cols/2)`, `z = (cy + h/2 - rows/2)` 입니다.
 * - `rot`(0/90/180/270)이면 차지 칸의 가로·세로가 바뀝니다.
 */

export interface RoomLevel {
  level: number;
  cols: number;
  rows: number;
  name: string;
  desc: string;
  /** 통창 + 야외 테라스 */
  terrace: boolean;
  maxFurniture: number;
}

/** 서버(`taerin_economy.ROOM_LEVELS`)와 같은 값 — 1단계 원룸, 2단계 대형 룸. */
export const ROOM_LEVELS: Record<number, RoomLevel> = {
  1: {
    level: 1,
    cols: 10,
    rows: 10,
    name: "아담한 원룸",
    desc: "포근한 10×10 원룸",
    terrace: false,
    maxFurniture: 16,
  },
  2: {
    level: 2,
    cols: 14,
    rows: 14,
    name: "통창 대형 룸 + 테라스",
    desc: "탁 트인 14×14 방과 야외 테라스",
    terrace: true,
    maxFurniture: 28,
  },
};

/** 방을 넓히는 값(별) — 서버 `ROOM_UPGRADE_COST` 와 같습니다. */
export const ROOM_UPGRADE_COST = 8;

export const TILE = 1;
/** 방 벽 높이(칸 기준) */
export const WALL_HEIGHT = 3;

/**
 * 🪑 가구 높이는 칸보다 **낮게**(0.55배) 세웁니다 — 2026-12-12 v3.0.3.
 *
 * 태린이 실제 화면을 보고 "가구가 너무 답답하다, 반으로 줄여 달라"고 해서
 * 가구가 차지하는 칸(`w`·`h`)을 **절반**으로 줄였고(서버 `taerin_economy.ITEMS` 와 같은 값),
 * 높이만큼은 도형 비율을 지키려고 이 배수를 곱합니다. 그래서 **배치 격자·미리보기 박스·
 * 부딪히는 범위가 모두 가구가 실제로 보이는 크기**와 같습니다.
 */
export const FURNITURE_HEIGHT_SCALE = 0.55;

export function roomLevel(level: number | null | undefined): RoomLevel {
  const value = Number(level ?? 1);
  return ROOM_LEVELS[value] ?? ROOM_LEVELS[1];
}

/** 그 방의 안쪽 바닥 범위 — 아바타가 걸을 수 있는 곳(방 + 테라스). */
export interface FloorArea {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface RoomExtent {
  room: FloorArea;
  /**
   * 2단계에서만 — **오른쪽 벽 통창 너머 야외 테라스**.
   * 오른쪽 벽에 난 미닫이 문(z `doorMinZ`~`doorMaxZ`)으로만 나갈 수 있습니다.
   */
  terrace: (FloorArea & { doorMinZ: number; doorMaxZ: number }) | null;
}

export function roomExtent(level: number | null | undefined): RoomExtent {
  const grid = roomLevel(level);
  const halfW = (grid.cols * TILE) / 2;
  const halfD = (grid.rows * TILE) / 2;
  // 벽 두께만큼 안쪽 — 아바타가 벽을 뚫고 서지 않게.
  const inset = 0.42;
  const room: FloorArea = {
    minX: -halfW + inset,
    maxX: halfW - inset,
    minZ: -halfD + inset,
    maxZ: halfD - inset,
  };
  if (!grid.terrace) return { room, terrace: null };
  const terraceDepth = 3.1;
  return {
    room,
    terrace: {
      minX: halfW + 0.04,
      maxX: halfW + terraceDepth,
      minZ: -halfD + 1.1,
      maxZ: halfD - 1.1,
      // 문은 오른쪽 벽의 앞쪽(카메라 쪽) — 방에서 나가면 바로 보입니다.
      doorMinZ: halfD - 4.4,
      doorMaxZ: halfD - 2.0,
    },
  };
}

/** 아바타 자리를 바닥 안으로 당깁니다(테라스는 오른쪽 미닫이 문으로만). */
export function clampAvatar(
  x: number,
  z: number,
  level: number | null | undefined,
): { x: number; z: number } {
  const extent = roomExtent(level);
  const room = extent.room;
  if (!extent.terrace) {
    return {
      x: Math.min(room.maxX, Math.max(room.minX, x)),
      z: Math.min(room.maxZ, Math.max(room.minZ, z)),
    };
  }
  const terrace = extent.terrace;
  // 오른쪽 벽 밖(테라스 쪽)으로 나가려면 문 앞이어야 합니다.
  if (x > room.maxX) {
    if (z < terrace.doorMinZ || z > terrace.doorMaxZ) {
      return {
        x: room.maxX,
        z: Math.min(room.maxZ, Math.max(room.minZ, z)),
      };
    }
    return {
      x: Math.min(terrace.maxX, Math.max(terrace.minX, x)),
      z: Math.min(terrace.maxZ, Math.max(terrace.minZ, z)),
    };
  }
  return {
    x: Math.min(room.maxX, Math.max(room.minX, x)),
    z: Math.min(room.maxZ, Math.max(room.minZ, z)),
  };
}

/** 칸 (cx, cy) 가운데의 월드 x·z — 가구를 놓을 때 씁니다. */
export function cellCenter(
  cx: number,
  cy: number,
  w: number,
  h: number,
  level: number | null | undefined,
): { x: number; z: number } {
  const grid = roomLevel(level);
  return {
    x: (cx + w / 2 - grid.cols / 2) * TILE,
    z: (cy + h / 2 - grid.rows / 2) * TILE,
  };
}

/** 월드 x·z → 칸 (아바타가 선 자리에서 가장 가까운 칸). */
export function cellAt(
  x: number,
  z: number,
  level: number | null | undefined,
): { cx: number; cy: number } {
  const grid = roomLevel(level);
  return {
    cx: Math.min(grid.cols - 1, Math.max(0, Math.floor(x / TILE + grid.cols / 2))),
    cy: Math.min(grid.rows - 1, Math.max(0, Math.floor(z / TILE + grid.rows / 2))),
  };
}

/* ------------------------------------------------------------------ *
 * 가구
 * ------------------------------------------------------------------ */

export type FurnitureKind =
  | "bed"
  | "desk"
  | "chair"
  | "table"
  | "tv"
  | "jukebox"
  | "cap"
  | "shelf"
  | "board"
  | "lamp"
  | "cushion"
  | "clock"
  | "arcade"
  | "balloons"
  | "paints"
  | "canvas"
  | "rug"
  | "sofa"
  | "fishtank"
  | "fridge"
  | "plant"
  | "partition"
  | "trophy";

export interface FurnitureInfo {
  /** 차지하는 칸(가로 × 세로) — 서버 `Item.w`·`Item.h` 와 같습니다. */
  w: number;
  h: number;
  /** 3D 로 세웠을 때 높이(칸 기준) */
  height: number;
  kind: FurnitureKind;
  /** 아바타가 지나갈 수 없는지(러그·쿠션은 밟고 지나갑니다) */
  solid: boolean;
  /** 벽에 붙여 놓는 느낌(액자·칠판·TV) */
  wallish?: boolean;
}

export const FURNITURE_3D: Record<string, FurnitureInfo> = {
  "bed-basic": { w: 3, h: 2, height: 0.66, kind: "bed", solid: true },
  "desk-basic": { w: 2, h: 1, height: 0.86, kind: "desk", solid: true },
  "chair-basic": { w: 1, h: 1, height: 0.9, kind: "chair", solid: true },
  "table-basic": { w: 2, h: 1, height: 0.78, kind: "table", solid: true },
  "tv-basic": { w: 2, h: 1, height: 1.2, kind: "tv", solid: true, wallish: true },
  "jukebox-basic": { w: 1, h: 1, height: 1.62, kind: "jukebox", solid: true },
  "school-cap": { w: 1, h: 1, height: 0.42, kind: "cap", solid: false },
  "school-bookshelf": { w: 2, h: 2, height: 2.15, kind: "shelf", solid: true },
  "school-blackboard": { w: 1, h: 1, height: 1.55, kind: "board", solid: true, wallish: true },
  "study-lamp": { w: 1, h: 1, height: 1.6, kind: "lamp", solid: true },
  "study-cushion": { w: 1, h: 1, height: 0.34, kind: "cushion", solid: false },
  "study-clock": { w: 1, h: 1, height: 1.8, kind: "clock", solid: true },
  "lounge-arcade": { w: 1, h: 1, height: 1.55, kind: "arcade", solid: true },
  "lounge-balloons": { w: 1, h: 1, height: 2.0, kind: "balloons", solid: false },
  "lounge-table": { w: 1, h: 1, height: 0.7, kind: "table", solid: true },
  "color-paints": { w: 1, h: 1, height: 0.5, kind: "paints", solid: false },
  "color-canvas": { w: 1, h: 1, height: 1.3, kind: "canvas", solid: true, wallish: true },
  "color-rug": { w: 2, h: 1, height: 0.04, kind: "rug", solid: false },
  "home-sofa": { w: 2, h: 1, height: 0.82, kind: "sofa", solid: true },
  "home-fishtank": { w: 2, h: 1, height: 1.45, kind: "fishtank", solid: true },
  "home-fridge": { w: 1, h: 2, height: 1.8, kind: "fridge", solid: true },
  "home-plant": { w: 1, h: 1, height: 1.2, kind: "plant", solid: true },
  "home-partition": { w: 1, h: 2, height: 1.85, kind: "partition", solid: true },
  "home-trophy": { w: 1, h: 1, height: 1.15, kind: "trophy", solid: true },
  /* 🔨 공동 작업실(2단계)에서 만드는 가구·전자제품 — 서버 `taerin_economy.ITEMS` 와 같은 칸 */
  "craft-tv-wall": { w: 2, h: 1, height: 1.2, kind: "tv", solid: true, wallish: true },
  "craft-console": { w: 1, h: 1, height: 1.35, kind: "arcade", solid: true },
  "craft-lamp-moon": { w: 1, h: 1, height: 1.6, kind: "lamp", solid: true },
  "craft-sofa-star": { w: 2, h: 1, height: 0.82, kind: "sofa", solid: true },
  "craft-aquarium": { w: 2, h: 1, height: 1.45, kind: "fishtank", solid: true },
  "craft-shelf-wall": { w: 2, h: 2, height: 2.15, kind: "shelf", solid: true },
  "craft-clock-gear": { w: 1, h: 1, height: 1.8, kind: "clock", solid: true },
  "craft-plant-glow": { w: 1, h: 1, height: 1.2, kind: "plant", solid: true },
  "craft-washer": { w: 1, h: 2, height: 1.8, kind: "fridge", solid: true },
};

export function furnitureInfo(itemId: string): FurnitureInfo {
  return (
    FURNITURE_3D[itemId] ?? {
      w: 1,
      h: 1,
      height: 0.6,
      kind: "cushion",
      solid: false,
    }
  );
}

/** 그 가구가 그 각도로 차지하는 칸. */
export function footprintOf(itemId: string, rot = 0): [number, number] {
  const info = furnitureInfo(itemId);
  return rot === 90 || rot === 270 ? [info.h, info.w] : [info.w, info.h];
}

export interface PlacedFurniture {
  item: string;
  x: number;
  y: number;
  rot?: number;
}

/** 이 자리에 놓을 수 있나 — 방 안이고, 다른 가구와 칸이 겹치지 않아야 합니다. */
export function canPlace(
  furniture: PlacedFurniture[],
  itemId: string,
  rot: number,
  x: number,
  y: number,
  level: number | null | undefined,
  ignoreItem?: string,
): boolean {
  const grid = roomLevel(level);
  const [w, h] = footprintOf(itemId, rot);
  if (x < 0 || y < 0 || x + w > grid.cols || y + h > grid.rows) return false;
  const mine = new Set<string>();
  for (let cx = x; cx < x + w; cx += 1) {
    for (let cy = y; cy < y + h; cy += 1) mine.add(`${cx}:${cy}`);
  }
  for (const entry of furniture) {
    if (entry.item === ignoreItem) continue;
    const [ew, eh] = footprintOf(entry.item, entry.rot ?? 0);
    for (let cx = entry.x; cx < entry.x + ew; cx += 1) {
      for (let cy = entry.y; cy < entry.y + eh; cy += 1) {
        if (mine.has(`${cx}:${cy}`)) return false;
      }
    }
  }
  return true;
}

/** 가구를 방 밖으로 밀려나지 않게 안쪽으로 당깁니다(자동 이관·화면 밖 좌표 보호). */
export function clampFurniture(
  furniture: PlacedFurniture[],
  level: number | null | undefined,
): PlacedFurniture[] {
  const grid = roomLevel(level);
  const out: PlacedFurniture[] = [];
  for (const entry of furniture) {
    const [w, h] = footprintOf(entry.item, entry.rot ?? 0);
    if (w > grid.cols || h > grid.rows) continue;
    const x = Math.min(Math.max(0, entry.x + (entry.x < 0 ? 1 : 0)), grid.cols - w);
    const y = Math.min(Math.max(0, entry.y + (entry.y < 0 ? 1 : 0)), grid.rows - h);
    out.push({ item: entry.item, x, y, rot: entry.rot ?? 0 });
  }
  return out;
}

/* ------------------------------------------------------------------ *
 * 상호작용 — 가구에 다가가면 뜨는 버튼
 * ------------------------------------------------------------------ */

export type InteractKind =
  | "rest"
  | "sit"
  | "music"
  | "tv"
  | "fish"
  | "look"
  | "snack"
  | "water"
  | "cheer"
  | "roll"
  | "game"
  | "balloon";

export interface Interaction {
  emoji: string;
  label: string;
  kind: InteractKind;
  /** 버튼을 눌렀을 때 방 주인에게 보여 줄 한 줄 */
  line: string;
}

export const INTERACTIONS: Record<string, Interaction> = {
  "bed-basic": { emoji: "🛏️", label: "눕기", kind: "rest", line: "폭신한 침대에 누웠어요. 오늘도 수고했어요 🌙" },
  "chair-basic": { emoji: "🪑", label: "앉기", kind: "sit", line: "의자에 앉아 잠깐 쉬어요 ☕" },
  "desk-basic": { emoji: "✏️", label: "숙제하기", kind: "look", line: "책상에 앉아 오늘의 한 줄을 적었어요 ✏️" },
  "table-basic": { emoji: "🍽️", label: "식사하기", kind: "sit", line: "식탁에 앉아 따뜻한 밥을 먹었어요 🍚" },
  "home-sofa": { emoji: "🛋️", label: "앉기", kind: "sit", line: "구름 소파에 푹 파묻혔어요 ☁️" },
  "study-cushion": { emoji: "🧸", label: "앉기", kind: "sit", line: "쿠션에 앉으니 마음이 차분해져요" },
  "jukebox-basic": { emoji: "🎵", label: "음악 바꾸기", kind: "music", line: "주크박스에서 내 음악이 흘러요 🎶" },
  "tv-basic": { emoji: "📺", label: "마을 소식", kind: "tv", line: "텔레비전에 오늘의 마을 소식이 나와요 📺" },
  "home-fishtank": { emoji: "🐠", label: "밥 주기", kind: "fish", line: "물고기가 반가워하며 헤엄쳐요 🐠" },
  "study-lamp": { emoji: "💡", label: "불 켜기", kind: "look", line: "스탠드 불빛이 책상을 환하게 비춰요" },
  "study-clock": { emoji: "🕰️", label: "시각 보기", kind: "look", line: "뚝딱뚝딱, 지금은 쉬는 시간이에요" },
  "school-bookshelf": { emoji: "📚", label: "책 꺼내기", kind: "look", line: "책장에서 오늘 읽을 책을 골랐어요" },
  "school-blackboard": { emoji: "📝", label: "낙서하기", kind: "look", line: "칠판에 내 이름을 예쁘게 썼어요 ✏️" },
  "school-cap": { emoji: "🎓", label: "써 보기", kind: "cheer", line: "학사모를 쓰니 어깨가 으쓱해져요" },
  "lounge-arcade": { emoji: "🕹️", label: "한 판?", kind: "game", line: "오락기 버튼을 눌렀어요 — 곧 친구랑 같이 열려요!" },
  "lounge-balloons": { emoji: "🎈", label: "톡톡", kind: "balloon", line: "풍선이 둥실 떠올랐어요 🎈" },
  "lounge-table": { emoji: "☕", label: "코코아", kind: "sit", line: "따뜻한 코코아 한 잔을 내렸어요" },
  "color-paints": { emoji: "🎨", label: "색 골라 보기", kind: "look", line: "일곱 색 물감을 하나씩 짚어 봤어요" },
  "color-canvas": { emoji: "🖼️", label: "감상하기", kind: "look", line: "내가 그린 그림을 한참 바라봤어요" },
  "color-rug": { emoji: "🌈", label: "뒹굴기", kind: "roll", line: "무지개 러그 위에 벌렁 누웠어요 🌈" },
  "home-fridge": { emoji: "🧊", label: "간식 꺼내기", kind: "snack", line: "냉장고에서 아이스크림을 꺼냈어요 🍦" },
  "home-plant": { emoji: "🪴", label: "물 주기", kind: "water", line: "화분에 물을 주니 잎이 반짝여요 💧" },
  "home-partition": { emoji: "🪵", label: "살펴보기", kind: "look", line: "나무 파티션 너머로 방이 살짝 나뉘어 보여요" },
  "home-trophy": { emoji: "🏆", label: "자랑하기", kind: "cheer", line: "트로피를 닦아 반짝이게 했어요 🏆" },
  /* 🔨 공동 작업실에서 만든 가구·전자제품 */
  "craft-tv-wall": { emoji: "📺", label: "켜 보기", kind: "tv", line: "벽걸이 TV 에 마을 소식이 흘러요 📺" },
  "craft-console": { emoji: "🎮", label: "한 판", kind: "game", line: "게임 콘솔을 켰어요 — 오늘은 내가 1등!" },
  "craft-lamp-moon": { emoji: "🌙", label: "불 켜기", kind: "look", line: "달빛 무드등이 방을 은은하게 비춰요" },
  "craft-sofa-star": { emoji: "🛋️", label: "앉기", kind: "sit", line: "별빛 소파에 앉으니 별가루가 반짝여요 ✨" },
  "craft-aquarium": { emoji: "🐠", label: "밥 주기", kind: "fish", line: "대형 수족관 물고기들이 인사해요 🐠" },
  "craft-shelf-wall": { emoji: "📚", label: "책 꺼내기", kind: "look", line: "진열장에서 오늘 읽을 책을 골랐어요" },
  "craft-clock-gear": { emoji: "🕰️", label: "시각 보기", kind: "look", line: "톱니가 돌아가며 똑딱똑딱, 쉬는 시간이에요" },
  "craft-plant-glow": { emoji: "🪴", label: "물 주기", kind: "water", line: "빛나는 화분에 물을 주니 더 환해졌어요 💧" },
  "craft-washer": { emoji: "🧺", label: "빨래하기", kind: "look", line: "미니 세탁기가 부르르 — 빨래가 깨끗해졌어요" },
};

export function interactionOf(itemId: string): Interaction | null {
  return INTERACTIONS[itemId] ?? null;
}

/** 아바타 근처(이만큼 안)에 있는 가구 중 가장 가까운 것. */
export function nearestFurniture(
  furniture: PlacedFurniture[],
  pose: { x: number; z: number },
  level: number | null | undefined,
  reach = 1.25,
): { item: string; distance: number } | null {
  let best: { item: string; distance: number } | null = null;
  for (const entry of furniture) {
    const info = furnitureInfo(entry.item);
    if (info.kind === "rug") continue;
    const [w, h] = footprintOf(entry.item, entry.rot ?? 0);
    const center = cellCenter(entry.x, entry.y, w, h, level);
    const halfW = (w * TILE) / 2;
    const halfD = (h * TILE) / 2;
    // 가구 사각형에서 가장 가까운 점까지의 거리
    const dx = Math.max(Math.abs(pose.x - center.x) - halfW, 0);
    const dz = Math.max(Math.abs(pose.z - center.z) - halfD, 0);
    const distance = Math.hypot(dx, dz);
    if (distance <= reach && (!best || distance < best.distance)) {
      best = { item: entry.item, distance };
    }
  }
  return best;
}

/* ------------------------------------------------------------------ *
 * 생김새(벽지·바닥)
 * ------------------------------------------------------------------ */

export interface SurfaceLook {
  id: string;
  /** 벽지 바탕색 */
  wall: string;
  /** 벽지 무늬 점·별 색 */
  accent: string;
  /** 바닥 바탕색 */
  floor: string;
  /** 바닥 줄·타일 색 */
  floorLine: string;
  /** 무늬 종류 — 3D 엔진이 캔버스 그림을 그릴 때 씁니다 */
  pattern: "dots" | "stars" | "petals" | "galaxy" | "planks" | "tiles" | "cloud";
  emoji: string;
  name: string;
}

export const SURFACES: Record<string, SurfaceLook> = {
  "wall-cream": {
    id: "wall-cream",
    wall: "#f7e8d2",
    accent: "#efd9b8",
    floor: "#cfa171",
    floorLine: "#b98a5c",
    pattern: "dots",
    emoji: "🕯️",
    name: "크림",
  },
  "wall-starlight": {
    id: "wall-starlight",
    wall: "#2f3c6e",
    accent: "#ffe6a3",
    floor: "#c99a6b",
    floorLine: "#b08455",
    pattern: "stars",
    emoji: "🌟",
    name: "별빛",
  },
  "wall-cherry": {
    id: "wall-cherry",
    wall: "#ffe6ee",
    accent: "#f7b8cd",
    floor: "#d9b08a",
    floorLine: "#c39a74",
    pattern: "petals",
    emoji: "🌸",
    name: "벚꽃",
  },
  "wall-night": {
    id: "wall-night",
    wall: "#1d274d",
    accent: "#9fb6ff",
    floor: "#8f7690",
    floorLine: "#7a6379",
    pattern: "galaxy",
    emoji: "🌌",
    name: "밤하늘",
  },
  "floor-wood": {
    id: "floor-wood",
    wall: "#f7e8d2",
    accent: "#efd9b8",
    floor: "#cfa171",
    floorLine: "#b98a5c",
    pattern: "planks",
    emoji: "🪵",
    name: "원목",
  },
  "floor-mint": {
    id: "floor-mint",
    wall: "#f7e8d2",
    accent: "#efd9b8",
    floor: "#bfe9dc",
    floorLine: "#a5d8c8",
    pattern: "tiles",
    emoji: "🟩",
    name: "민트 타일",
  },
  "floor-cloud": {
    id: "floor-cloud",
    wall: "#f7e8d2",
    accent: "#efd9b8",
    floor: "#eef2fb",
    floorLine: "#dfe6f6",
    pattern: "cloud",
    emoji: "☁️",
    name: "구름 카펫",
  },
};

export function surfaceOf(wallpaper: string, floor: string): { wall: SurfaceLook; floor: SurfaceLook } {
  const wall = SURFACES[wallpaper] ?? SURFACES["wall-cream"];
  const floorLook = SURFACES[floor] ?? SURFACES["floor-wood"];
  return {
    wall,
    floor: {
      ...floorLook,
      // 벽지가 어두우면 바닥은 그 바닥재 색을 그대로 씁니다(위 SURFACES 값).
      pattern: floorLook.pattern,
    },
  };
}
