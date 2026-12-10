/**
 * 🗺️ 마을 지도 — 미니맵과 전체 지도 창이 **같은 좌표**로 그려집니다.
 *
 * - `compact` 면 화면 구석의 작은 미니맵(점만), 아니면 이름표가 붙은 전체 지도.
 * - 내 캐릭터 점은 `dotRef` 로 넘겨 화면 쪽(3D 루프)이 직접 위치를 옮깁니다 —
 *   매 프레임 React 를 다시 그리지 않아 3D 가 끊기지 않습니다.
 * - 건물을 누르면 `onPick` 으로 알려 주고, 화면 쪽에서 "걸어가기 / 들어가기"를 고릅니다.
 */

import { PATH_HALF, WORLD_PLACES, mapPercent, type WorldPlace } from "../lib/taerinWorldPlaces";

export interface TaerinMapBoardProps {
  /** 작은 미니맵인지 */
  compact?: boolean;
  /** 지금 고른 건물 id */
  pickedId?: string | null;
  onPick?: (place: WorldPlace) => void;
  /** 내 캐릭터 점 — 부모가 3D 루프에서 직접 움직입니다 */
  dotRef?: (element: HTMLDivElement | null) => void;
  className?: string;
  label?: string;
}

const ROAD_LEFT = mapPercent(-PATH_HALF, 0).left;
const ROAD_RIGHT = mapPercent(PATH_HALF, 0).left;
const CROSSING_TOP = mapPercent(0, 12.8).top;

export function TaerinMapBoard({
  compact = false,
  pickedId = null,
  onPick,
  dotRef,
  className,
  label = "마을 지도",
}: TaerinMapBoardProps) {
  const places = WORLD_PLACES.filter((place) => place.id !== "sign");

  return (
    <div className={`taerin-map${compact ? " is-mini" : " is-full"}${className ? ` ${className}` : ""}`} aria-label={label}>
      <div
        className="taerin-map-road"
        style={{ left: `${ROAD_LEFT}%`, width: `${ROAD_RIGHT - ROAD_LEFT}%` }}
        aria-hidden="true"
      />
      <div className="taerin-map-crossing" style={{ top: `${CROSSING_TOP}%` }} aria-hidden="true" />

      {places.map((place) => {
        const pos = mapPercent(place.x, place.z);
        const picked = pickedId === place.id;
        return (
          <button
            key={place.id}
            type="button"
            className={`taerin-map-place${picked ? " is-picked" : ""}${
              place.action.kind === "soon" ? " is-soon" : ""
            }${place.side === "right" ? " is-right" : ""}`}
            style={{ left: `${pos.left}%`, top: `${pos.top}%` }}
            title={`${place.name} — ${place.desc}`}
            aria-label={`${place.name} — ${place.desc}`}
            aria-pressed={picked}
            onClick={() => onPick?.(place)}
          >
            <span className="taerin-map-dot" aria-hidden="true">
              {place.emoji}
            </span>
            {compact ? null : <b>{place.name}</b>}
          </button>
        );
      })}

      <div className="taerin-map-me" ref={dotRef} aria-hidden="true">
        <span className="taerin-map-me-arrow" />
        <span className="taerin-map-me-dot" />
      </div>
    </div>
  );
}

export default TaerinMapBoard;
