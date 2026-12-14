/**
 * 🪑 v3.9.7 — 공통 '앉기/일어서기' 칩 (마을·건물 안·내 집·사냥터·낚시터 **같은 버튼**).
 *
 * 화면마다 다른 모양이 아니라 이 컴포넌트 하나만 씁니다:
 *   - 의자 반경(1.35m) 안 → `🪑 앉기`
 *   - 앉은 상태 → `🧍 일어서기`
 *   - 그 외 → 아무것도 그리지 않습니다(기본 화면에 앉기/눕기 버튼 없음).
 *
 * 자리는 CSS `.taerin-seat-chip` 한 곳에서 정합니다 — 모든 맵에서 **같은 높이·같은 폭**.
 */

import type { SeatChipState } from "../lib/taerinSeat";
import { seatChipLabel } from "../lib/taerinSeat";

export interface TaerinSeatChipProps {
  state: SeatChipState;
  /** 지금 앉을 자리 이름(`의자`·`소파`) — 안내 문구(title)에만 씁니다 */
  place?: string;
  onSit: () => void;
  onStand: () => void;
  /** 앉을 수 없는 상태(이동 중 등) — 눌리지 않게 */
  disabled?: boolean;
  /** 같은 자리에 NPC 카드가 떠 있을 때 — 카드 위로 한 칸 올립니다(겹침 0) */
  raised?: boolean;
}

export function TaerinSeatChip({ state, place, onSit, onStand, disabled = false, raised = false }: TaerinSeatChipProps) {
  if (state === "none") return null;
  const label = seatChipLabel(state);
  return (
    <button
      type="button"
      className={`taerin-seat-chip${state === "stand" ? " is-standing" : ""}${raised ? " is-raised" : ""}`}
      data-edit-id="seat-chip"
      data-seat-state={state}
      title={place ? `${label.text} — ${place}` : label.text}
      aria-label={label.aria}
      disabled={disabled}
      onClick={() => {
        if (state === "stand") onStand();
        else onSit();
      }}
    >
      <span className="taerin-seat-chip-emoji" aria-hidden="true">
        {label.emoji}
      </span>
      <span className="taerin-seat-chip-text">{label.text}</span>
    </button>
  );
}

export default TaerinSeatChip;
