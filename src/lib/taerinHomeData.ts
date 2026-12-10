/**
 * 🏠 마이홈 — 화면에서 쓰는 생김새 정보(벽지·바닥·가구 크기·건물 이름).
 *
 * 서버는 아이템의 이름·이모지·가격만 내려 주고, **어떻게 보일지**는 여기서 정합니다.
 * (색·무늬는 `styles.css` 의 `data-wallpaper`·`data-floor` 규칙)
 */

export const BUILDING_LABELS: Record<string, { name: string; emoji: string }> = {
  school: { name: "학교", emoji: "🏫" },
  study: { name: "독서실", emoji: "📚" },
  lounge: { name: "휴게실", emoji: "🛋️" },
  color: { name: "색깔 마을", emoji: "🎨" },
  home: { name: "집 꾸미기", emoji: "🏠" },
};

export interface SurfaceSkin {
  id: string;
  /** CSS 변수 묶음 이름 — styles.css 의 `[data-wallpaper="..."]` 와 맞춥니다 */
  name: string;
  swatch: string;
}

export const WALLPAPERS: Record<string, SurfaceSkin> = {
  "wall-cream": { id: "wall-cream", name: "크림", swatch: "#f6e6cf" },
  "wall-starlight": { id: "wall-starlight", name: "별빛", swatch: "#2d3a6b" },
  "wall-cherry": { id: "wall-cherry", name: "벚꽃", swatch: "#ffe3ec" },
  "wall-night": { id: "wall-night", name: "밤하늘", swatch: "#1b2447" },
};

export const FLOORS: Record<string, SurfaceSkin> = {
  "floor-wood": { id: "floor-wood", name: "원목", swatch: "#c99a6b" },
  "floor-mint": { id: "floor-mint", name: "민트 타일", swatch: "#bfe9dc" },
  "floor-cloud": { id: "floor-cloud", name: "구름 카펫", swatch: "#eef2fb" },
};

/** 가구가 차지하는 느낌 — 침대는 넓게, 조명은 작게 */
export const FURNITURE_SCALE: Record<string, "wide" | "large" | "normal" | "small"> = {
  "bed-basic": "wide",
  "desk-basic": "large",
  "chair-basic": "small",
  "jukebox-basic": "large",
  "school-bookshelf": "large",
  "school-blackboard": "normal",
  "school-cap": "small",
  "study-lamp": "small",
  "study-cushion": "normal",
  "study-clock": "small",
  "lounge-arcade": "large",
  "lounge-balloons": "normal",
  "lounge-table": "normal",
  "color-paints": "small",
  "color-canvas": "normal",
  "color-rug": "wide",
};

export function furnitureScale(itemId: string): "wide" | "large" | "normal" | "small" {
  return FURNITURE_SCALE[itemId] ?? "normal";
}

export function wallpaperSkin(id: string): SurfaceSkin {
  return WALLPAPERS[id] ?? WALLPAPERS["wall-cream"];
}

export function floorSkin(id: string): SurfaceSkin {
  return FLOORS[id] ?? FLOORS["floor-wood"];
}
