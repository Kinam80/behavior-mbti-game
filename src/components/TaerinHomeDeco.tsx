/**
 * 🛋️ 내 집 3D 방 **아래**에 펼쳐지는 가구·꾸미기 패널 (v3.9.3).
 *
 * 2026-12-14 사용자 제보(사진 2장): "지금은 🛋️ 가구·꾸미기가 방 화면 아래에 있어서
 * 스크롤을 내리면 3D 방이 안 보인다. 방을 보면서 가구를 놓고 싶다."
 *
 * 2026-12-14 두 번째 제보(사진 `6771`): 방 위에 3줄 버튼·가구 카드까지 겹쳐 **방 바닥이 안 보입니다**.
 * → v3.9.3 에서는 이 패널을 **3D 캔버스 바깥(바로 아래)**으로 내렸습니다. 방은 통째로 보입니다.
 *
 * - 위 한 줄: `가구 · 벽지 · 바닥 · 음악` 탭(가로 1줄) + 접기(⌄)
 * - 펼치면: 고른 탭의 아이템이 가로로 한 줄(옆으로 밀어 보기)
 * - 고른 가구가 있으면: 한 줄 동작(회전 등) — 방 안 플로팅 바와 같은 역할
 * - 맨 아래: `[✅ 적용하기]` `[↩️ 되돌리기]` — 미리보기 → 확정 저장
 *
 * 이 컴포넌트는 **보여 주기만** 합니다. 실제 미리보기·저장은 `TaerinHome` 이 맡습니다.
 */

import { FurnitureArt } from "./TaerinFurnitureArt";

export type DecoKind = "furniture" | "wallpaper" | "floor" | "music";
export interface DecoEntry {
  id: string;
  name: string;
  emoji?: string;
  price?: number;
  /** 가구 — 지금 방에 놓여 있는가 */
  placed?: boolean;
  /** 벽지·바닥·음악 — 지금 적용된 값인가 */
  active?: boolean;
  /** 음악 — 지금 재생 중인가 */
  playing?: boolean;
  /** 음악만 — 실제 파일 이름 */
  file?: string;
}

export interface TaerinHomeDecoProps {
  /** 펼친 상태인가 */
  open: boolean;
  tab: DecoKind;
  canEdit: boolean;
  /** 아직 저장하지 않은 미리보기 변경이 있는가 */
  pending: boolean;
  saving: boolean;
  /** 방에서 고른(반짝이는) 가구 이름 — 없으면 null */
  selectedName: string | null;
  /** 고른 가구가 방에 놓여 있어 옮기기·회전·치우기가 되는가 */
  selectedPlaced: boolean;
  furniture: DecoEntry[];
  wallpapers: DecoEntry[];
  floors: DecoEntry[];
  tracks: DecoEntry[];
  onTab: (tab: DecoKind) => void;
  onToggle: () => void;
  onPickFurniture: (id: string) => void;
  onWallpaper: (id: string) => void;
  onFloor: (id: string) => void;
  onTrack: (id: string, file?: string) => void;
  onMove: () => void;
  onRotate: () => void;
  onRemove: () => void;
  onCancelSelect: () => void;
  onApply: () => void;
  onRevert: () => void;
  /** 방을 보면서 누르는 안내 한 줄 */
  hint: string;
}

const TABS: { id: DecoKind; label: string; emoji: string }[] = [
  { id: "furniture", label: "가구", emoji: "🛋️" },
  { id: "wallpaper", label: "벽지", emoji: "🎨" },
  { id: "floor", label: "바닥", emoji: "🪵" },
  { id: "music", label: "음악", emoji: "🎵" },
];

/** 어느 탭에서든 같은 모양의 동그란 아이템 단추 */
function StripButton({
  entry,
  kind,
  disabled,
  onClick,
}: {
  entry: DecoEntry;
  kind: DecoKind;
  disabled: boolean;
  onClick: () => void;
}) {
  const on = kind === "furniture" ? entry.placed : kind === "music" ? entry.active || entry.playing : entry.active;
  const art = entry.emoji ?? (kind === "furniture" ? "🛋️" : kind === "music" ? "🎵" : "🎨");
  const note =
    kind === "furniture"
      ? entry.placed
        ? "방에 있음"
        : entry.price
          ? `⭐${entry.price}`
          : "가방"
      : kind === "music"
        ? entry.playing
          ? "재생 중"
          : entry.active
            ? "지금 곡"
            : ""
        : entry.active
          ? "지금"
          : entry.price
            ? `⭐${entry.price}`
            : "";
  return (
    <button
      type="button"
      className={`taerin-home-deco-item${on ? " is-on" : ""}`}
      onClick={onClick}
      disabled={disabled}
      aria-pressed={on}
      data-item={entry.id}
      title={`${entry.name}${note ? ` · ${note}` : ""}`}
    >
      <span className="taerin-home-deco-item-art" aria-hidden="true">
        {/* 🐞 v3.9.3 — 가구는 이모지 대신 **그 가구의 그림**( TaerinFurnitureArt )으로 보여 줍니다.
            (형님 제보 `6772`: 목록에서 별반 소파·게임 콘솔이 둘 다 쿠션 그림으로 보였습니다.) */}
        {kind === "furniture" ? <FurnitureArt item={entry.id} /> : art}
      </span>
      <b>{entry.name}</b>
      <em>{note}</em>
    </button>
  );
}

export function TaerinHomeDeco({
  open,
  tab,
  canEdit,
  pending,
  saving,
  selectedName,
  selectedPlaced,
  furniture,
  wallpapers,
  floors,
  tracks,
  onTab,
  onToggle,
  onPickFurniture,
  onWallpaper,
  onFloor,
  onTrack,
  onMove,
  onRotate,
  onRemove,
  onCancelSelect,
  onApply,
  onRevert,
  hint,
}: TaerinHomeDecoProps) {
  const items =
    tab === "furniture" ? furniture : tab === "wallpaper" ? wallpapers : tab === "floor" ? floors : tracks;
  const emptyText =
    tab === "furniture"
      ? "가구가 없어요 — 상점에서 사거나 공동 작업실에서 만들어 보세요"
      : `${TABS.find((entry) => entry.id === tab)?.label ?? ""}가 없어요`;

  return (
    <div className={`taerin-home-deco${open ? " is-open" : ""}`} data-edit-id="home-deco" data-tab={tab}>
      {/* 위 한 줄 — 탭 4개가 **가로 1줄**로 나란히 */}
      <div className="taerin-home-deco-bar" role="group" aria-label="가구·꾸미기 바">
        {TABS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            className={tab === entry.id && open ? "is-on" : ""}
            aria-pressed={tab === entry.id && open}
            data-edit-id={`home-deco-tab-${entry.id}`}
            onClick={() => {
              onTab(entry.id);
              if (!open) onToggle();
            }}
          >
            <span aria-hidden="true">{entry.emoji}</span> {entry.label}
          </button>
        ))}
        <button
          type="button"
          className="taerin-home-deco-fold"
          aria-expanded={open}
          aria-label={open ? "가구 바 접기" : "가구 바 펼치기"}
          data-edit-id="home-deco-fold"
          onClick={onToggle}
        >
          {open ? "⌄" : "▴"}
        </button>
      </div>

      {/* 저장 전 미리보기 — 접어 두어도 적용/되돌리기가 보입니다 */}
      {pending || saving ? (
        <div className="taerin-home-deco-pending" role="status">
          <span>{saving ? "저장 중…" : "👀 미리보기 중 — 아직 저장 안 됨"}</span>
          <button type="button" className="is-apply" onClick={onApply} disabled={saving} data-edit-id="home-deco-apply-mini">
            ✅ 적용
          </button>
          <button type="button" className="is-revert" onClick={onRevert} disabled={saving} data-edit-id="home-deco-revert-mini">
            ↩️ 되돌리기
          </button>
        </div>
      ) : null}

      {open ? (
        <div className="taerin-home-deco-sheet">
          {selectedName ? (
            <div className="taerin-home-deco-selected" role="group" aria-label={`고른 가구: ${selectedName}`}>
              <b>🫳 {selectedName}</b>
              {canEdit && selectedPlaced ? (
                <>
                  <button type="button" onClick={onMove} data-edit-id="home-deco-move">↔️ 옮기기</button>
                  <button type="button" onClick={onRotate} data-edit-id="home-deco-rotate">🔄 회전</button>
                  <button type="button" onClick={onRemove} data-edit-id="home-deco-remove">🧺 치우기</button>
                </>
              ) : null}
              <button type="button" className="is-plain" onClick={onCancelSelect} data-edit-id="home-deco-unselect">
                ✖ 선택 해제
              </button>
            </div>
          ) : null}

          {items.length === 0 ? (
            <p className="taerin-home-deco-empty">{emptyText}</p>
          ) : (
            <div className="taerin-home-deco-strip" role="list">
              {items.map((entry) => (
                <div role="listitem" key={entry.id}>
                  <StripButton
                    entry={entry}
                    kind={tab}
                    disabled={!canEdit}
                    onClick={() => {
                      if (tab === "furniture") onPickFurniture(entry.id);
                      else if (tab === "wallpaper") onWallpaper(entry.id);
                      else if (tab === "floor") onFloor(entry.id);
                      else onTrack(entry.id, entry.file);
                    }}
                  />
                </div>
              ))}
            </div>
          )}

          <p className="taerin-home-deco-hint">{hint}</p>

          <div className="taerin-home-deco-actions">
            <button
              type="button"
              className="is-apply"
              onClick={onApply}
              disabled={saving || !canEdit}
              data-edit-id="home-deco-apply"
            >
              {saving ? "저장 중…" : "✅ 적용하기"}
            </button>
            <button
              type="button"
              className="is-revert"
              onClick={onRevert}
              disabled={saving || !canEdit}
              data-edit-id="home-deco-revert"
            >
              ↩️ 되돌리기
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default TaerinHomeDeco;
