/**
 * 🎨 편집 바 (v3.8.0) — `편집자` 계정에만 보이는 화면 배치 편집기.
 *
 * - 우측 위 작은 `🎨 편집` 토글로 켜고 끕니다(일반 유저·태린·관리자 화면에는 안 보입니다).
 * - `[2D UI]` — 화면 요소를 손가락/마우스로 골라 끌어 옮기고, 방향·크기·레이어·숨김을 다듬습니다.
 * - `[3D 배치]` — 마을에서 소품(나무·벤치·가로등·꽃밭·몬스터·광석·채집 나무)을 놓고 옮깁니다.
 * - `[📋 코드 복사]` — 2D·3D 변경 + VRM 크기를 JSON 으로 복사(실패하면 전체 선택 가능한 창).
 */

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  EDIT_LABELS,
  SCALE_MAX,
  SCALE_MIN,
  editOf,
  editorCss,
  exportPayload,
  getEditorState,
  getWorldHandle,
  isEditorSession,
  onEditorSessionChange,
  nudgeSelected,
  resetAll,
  resetSelected,
  setEditor,
  setSelectedAt,
  setVrmScale,
  subscribeEditor,
  syncProps,
  verifyEditorSession,
} from "../lib/taerinEditor";
import { WORLD_PROP_DEFS, type WorldPropKind } from "../lib/taerinProps3D";
import type { WorldEditorApi } from "../lib/taerinWorld";
import { broadcastVrmScale } from "../lib/taerinVrm";

export interface TaerinEditorBarProps {
  /** 마을 화면에서만 — 3D 배치 편집기 */
  world?: () => WorldEditorApi | null;
}

/** 이 기기에서 편집자로 들어왔는지(서버 확인 포함) */
export function useEditorAccess(): boolean {
  const [allowed, setAllowed] = useState<boolean>(() => isEditorSession());
  useEffect(() => {
    let alive = true;
    const refresh = () => {
      if (!isEditorSession()) {
        setAllowed(false);
        return;
      }
      // 이 기기가 편집자면 바로 보여 주고, 서버에 한 번 더 확인해 아니면 감춥니다.
      setAllowed(true);
      void verifyEditorSession().then((ok) => {
        if (alive) setAllowed(ok);
      });
    };
    refresh();
    /* 앱이 먼저 떠 있는 채로 아바타 화면에서 편집자로 로그인하는 경우까지 따라갑니다. */
    const off = onEditorSessionChange(refresh);
    const onHash = () => refresh();
    window.addEventListener("hashchange", onHash);
    window.addEventListener("focus", onHash);
    return () => {
      alive = false;
      off();
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("focus", onHash);
    };
  }, []);
  return allowed;
}

export function TaerinEditorBar({ world }: TaerinEditorBarProps) {
  const allowed = useEditorAccess();
  const state = useSyncExternalStore(subscribeEditor, getEditorState, getEditorState);
  const drag = useRef<{ id: string; x: number; y: number; moved: boolean } | null>(null);
  const [codeText, setCodeText] = useState("");
  const barRef = useRef<HTMLDivElement | null>(null);
  /** 편집 바를 손으로 옮긴 자리 — 화면 요소를 가리지 않게 어디로든 끌 수 있습니다. */
  const [pos, setPos] = useState<{ x: number; y: number } | null>(() => {
    // 마지막에 손으로 옮겨 둔 자리(기기에 남김) — 없으면 화면별 기본 자리
    try {
      const raw = window.localStorage.getItem("taerin:editor:togglePos");
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { x?: number; y?: number };
      if (!Number.isFinite(parsed.x) || !Number.isFinite(parsed.y)) return null;
      return { x: Number(parsed.x), y: Number(parsed.y) };
    } catch {
      return null;
    }
  });
  /** 🎨 토글도 끌어서 옮길 수 있게 — 화면마다 HUD 자리가 달라 가리는 곳을 피합니다. */
  const toggleDrag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const [onHome, setOnHome] = useState(() => (typeof window === "undefined" ? false : window.location.hash.startsWith("#/taerin-home")));

  useEffect(() => {
    const sync = () => setOnHome(window.location.hash.startsWith("#/taerin-home"));
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  const startToggleDrag = useCallback((event: React.PointerEvent<HTMLButtonElement>) => {
    const target = event.currentTarget;
    const rect = target.getBoundingClientRect();
    const start = { x: event.clientX, y: event.clientY, moved: false };
    toggleDrag.current = start;
    const move = (moveEvent: PointerEvent) => {
      if (!toggleDrag.current) return;
      if (!start.moved && Math.hypot(moveEvent.clientX - start.x, moveEvent.clientY - start.y) < 6) return;
      start.moved = true;
      const x = Math.max(4, Math.min(window.innerWidth - rect.width - 4, rect.left + (moveEvent.clientX - start.x)));
      const y = Math.max(4, Math.min(window.innerHeight - rect.height - 4, rect.top + (moveEvent.clientY - start.y)));
      setPos({ x, y });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      const moved = toggleDrag.current?.moved ?? false;
      toggleDrag.current = null;
      if (moved) {
        try {
          const next = target.getBoundingClientRect();
          window.localStorage.setItem("taerin:editor:togglePos", JSON.stringify({ x: Math.round(next.left), y: Math.round(next.top) }));
        } catch {
          /* 저장 못 해도 이번 화면은 그대로 */
        }
      } else {
        setEditor({ on: !getEditorState().on, selected: null, palette: null });
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }, []);
  const [collapsed, setCollapsed] = useState(false);

  const startPanelDrag = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const panel = barRef.current;
    if (!panel) return;
    event.preventDefault();
    const rect = panel.getBoundingClientRect();
    const offsetX = event.clientX - rect.left;
    const offsetY = event.clientY - rect.top;
    const move = (moveEvent: PointerEvent) => {
      const maxX = window.innerWidth - rect.width - 4;
      const maxY = window.innerHeight - 60;
      setPos({
        x: Math.max(4, Math.min(maxX, moveEvent.clientX - offsetX)),
        y: Math.max(4, Math.min(maxY, moveEvent.clientY - offsetY)),
      });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }, []);

  /* 검사(E2E)용 작은 손잡이 — 편집 중 상태를 읽기만 합니다. */
  useEffect(() => {
    (window as unknown as { __editorState?: () => unknown }).__editorState = () => getEditorState();
    return () => {
      delete (window as unknown as { __editorState?: () => unknown }).__editorState;
    };
  }, []);

  /* 편집값 → 화면 CSS — 🐞 v3.8.1: 숨김은 **편집 중에만** 적용합니다(끄면 다시 보입니다). */
  const css = useMemo(
    () => editorCss(state.layout, { applyHidden: state.on && state.mode === "2d" }),
    [state.layout, state.on, state.mode],
  );
  useEffect(() => {
    const styleId = "taerin-editor-style";
    let style = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!style) {
      style = document.createElement("style");
      style.id = styleId;
      document.head.appendChild(style);
    }
    style.textContent = css;
    return () => {
      /* 화면을 떠나도 남은 규칙이 다른 화면을 흔들지 않게 비웁니다 */
      if (style) style.textContent = "";
    };
  }, [css]);

  /* 편집 중 — 화면 요소를 끌어 옮기고, 누를 때 원래 버튼 동작은 막습니다 */
  useEffect(() => {
    if (!state.on || state.mode !== "2d") return;

    const closestEdit = (target: EventTarget | null): HTMLElement | null => {
      const element = target as HTMLElement | null;
      if (!element || typeof element.closest !== "function") return null;
      if (element.closest("[data-editor-ui]")) return null;
      return element.closest("[data-edit-id]") as HTMLElement | null;
    };

    const onDown = (event: PointerEvent) => {
      const element = closestEdit(event.target);
      if (!element) return;
      const id = element.getAttribute("data-edit-id") ?? "";
      if (!id) return;
      event.preventDefault();
      event.stopPropagation();
      setEditor({ selected: id });
      drag.current = { id, x: event.clientX, y: event.clientY, moved: false };
    };

    const onMove = (event: PointerEvent) => {
      const current = drag.current;
      if (!current) return;
      const dx = event.clientX - current.x;
      const dy = event.clientY - current.y;
      if (!current.moved && Math.abs(dx) + Math.abs(dy) < 2) return;
      current.moved = true;
      const base = editOf(getEditorState().layout, current.id);
      const layout = {
        ...getEditorState().layout,
        [current.id]: { ...base, dx: Math.round(base.dx + dx), dy: Math.round(base.dy + dy) },
      };
      setEditor({ layout });
      current.x = event.clientX;
      current.y = event.clientY;
    };

    const onUp = () => {
      drag.current = null;
    };

    /** 편집 중에는 버튼의 원래 동작(화면 이동 등)을 막습니다. */
    const onClick = (event: MouseEvent) => {
      if (closestEdit(event.target)) {
        event.preventDefault();
        event.stopPropagation();
      }
    };

    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("pointermove", onMove, true);
    document.addEventListener("pointerup", onUp, true);
    document.addEventListener("pointercancel", onUp, true);
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("pointermove", onMove, true);
      document.removeEventListener("pointerup", onUp, true);
      document.removeEventListener("pointercancel", onUp, true);
      document.removeEventListener("click", onClick, true);
    };
  }, [state.on, state.mode]);

  /* 편집 중 표시 — 모든 편집 가능한 곳에 점선 윤곽선 */
  useEffect(() => {
    const root = document.body;
    root.classList.toggle("is-editing", state.on && state.mode === "2d");
    return () => root.classList.remove("is-editing");
  }, [state.on, state.mode]);

  /* VRM 크기 — 화면(마을·집·건물·낚시터)에 바로 반영 */
  useEffect(() => {
    broadcastVrmScale(state.vrmScale);
    const api = world?.() ?? getWorldHandle();
    api?.select?.(state.selectedProp);
  }, [state.vrmScale, state.selectedProp, world]);

  const api = world?.() ?? getWorldHandle();
  const hasWorld = Boolean(api);

  const current = state.selected ? editOf(state.layout, state.selected) : null;
  const label = state.selected ? EDIT_LABELS[state.selected] ?? state.selected : "";

  const syncFromWorld = useCallback(() => {
    const handle = world?.() ?? getWorldHandle();
    if (!handle) return;
    syncProps(handle.list(), handle.selected());
  }, [world]);

  const copyCode = useCallback(async () => {
    const text = exportPayload();
    setCodeText(text);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setEditor({ toast: "📋 코드를 복사했어요 — 피클에게 붙여 주면 그대로 반영됩니다", codeOpen: false });
        return;
      }
    } catch {
      /* 클립보드가 막히면 아래 창에서 전체 선택 */
    }
    setEditor({ codeOpen: true, toast: "클립보드를 쓸 수 없어서 코드 창을 열었어요 — 전체 선택해 복사해 주세요" });
  }, []);

  if (!allowed) return null;

  return (
    <div className="taerin-editor" data-editor-ui>
      <button
        type="button"
        className={`taerin-editor-toggle${state.on ? " is-on" : ""}${onHome ? " is-home" : ""}`}
        aria-pressed={state.on}
        aria-label={state.on ? "편집기 끄기" : "편집기 켜기 — 화면 배치·3D 소품"}
        title="🎨 편집 — 끌어서 옮길 수 있어요"
        style={pos ? { left: pos.x, top: pos.y, right: "auto" } : undefined}
        onPointerDown={(event) => {
          event.preventDefault();
          startToggleDrag(event);
        }}
      >
        🎨 편집
      </button>

      {state.on ? (
        <div
          className={`taerin-editor-panel${collapsed ? " is-collapsed" : ""}`}
          ref={barRef}
          role="dialog"
          aria-label="편집기"
          style={pos ? { left: pos.x, top: pos.y, right: "auto", bottom: "auto" } : undefined}
        >
          <div
            className="taerin-editor-grip"
            onPointerDown={startPanelDrag}
            role="button"
            tabIndex={0}
            aria-label="편집 바 옮기기 — 끌어서 화면을 가리지 않는 곳으로"
            title="끌어서 옮기기"
          >
            <span aria-hidden="true">⠿</span>
            <em>옮기기</em>
            <button
              type="button"
              className="taerin-editor-fold"
              aria-expanded={!collapsed}
              onClick={() => setCollapsed((value) => !value)}
            >
              {collapsed ? "▴ 펼치기" : "▾ 접기"}
            </button>
          </div>
          <div className="taerin-editor-row is-tabs">
            <button
              type="button"
              className={state.mode === "2d" ? "is-on" : ""}
              aria-pressed={state.mode === "2d"}
              onClick={() => setEditor({ mode: "2d", palette: null })}
            >
              2D UI
            </button>
            <button
              type="button"
              className={state.mode === "3d" ? "is-on" : ""}
              aria-pressed={state.mode === "3d"}
              disabled={!hasWorld}
              title={hasWorld ? "마을에서 소품을 놓고 옮깁니다" : "마을 화면에서만 쓸 수 있어요"}
              onClick={() => setEditor({ mode: "3d", selected: null })}
            >
              3D 배치
            </button>
            <button
              type="button"
              className="taerin-editor-close"
              aria-label="편집기 닫기"
              onClick={() => setEditor({ on: false })}
            >
              ✕
            </button>
          </div>

          {collapsed ? null : state.mode === "2d" ? (
            <>
              <p className="taerin-editor-hint">
                {state.selected ? (
                  <>
                    고른 항목: <b>{label}</b>
                  </>
                ) : (
                  "화면 요소를 눌러 고르세요 · 끌면 바로 옮겨집니다"
                )}
              </p>
              <div className="taerin-editor-row">
                <button
                  type="button"
                  className={`taerin-editor-step${state.step === 1 ? " is-on" : ""}`}
                  onClick={() => setEditor({ step: 1 })}
                  aria-pressed={state.step === 1}
                >
                  1px
                </button>
                <button
                  type="button"
                  className={`taerin-editor-step${state.step === 5 ? " is-on" : ""}`}
                  onClick={() => setEditor({ step: 5 })}
                  aria-pressed={state.step === 5}
                >
                  5px
                </button>
                <div className="taerin-editor-arrows" role="group" aria-label="미세 이동">
                  <button type="button" disabled={!state.selected} onClick={() => nudgeSelected(-state.step, 0)} aria-label="왼쪽">
                    ◀
                  </button>
                  <button type="button" disabled={!state.selected} onClick={() => nudgeSelected(0, -state.step)} aria-label="위">
                    ▲
                  </button>
                  <button type="button" disabled={!state.selected} onClick={() => nudgeSelected(0, state.step)} aria-label="아래">
                    ▼
                  </button>
                  <button type="button" disabled={!state.selected} onClick={() => nudgeSelected(state.step, 0)} aria-label="오른쪽">
                    ▶
                  </button>
                </div>
              </div>

              <div className="taerin-editor-row">
                <span className="taerin-editor-key">크기</span>
                <button
                  type="button"
                  disabled={!current || current.scale <= SCALE_MIN}
                  onClick={() => setSelectedAt({ scale: (current?.scale ?? 1) - 0.1 })}
                  aria-label="작게"
                >
                  −
                </button>
                <b className="taerin-editor-value">{(current?.scale ?? 1).toFixed(1)}x</b>
                <button
                  type="button"
                  disabled={!current || current.scale >= SCALE_MAX}
                  onClick={() => setSelectedAt({ scale: (current?.scale ?? 1) + 0.1 })}
                  aria-label="크게"
                >
                  +
                </button>
                <span className="taerin-editor-gap" />
                <button type="button" disabled={!current} onClick={() => setSelectedAt({ z: (current?.z ?? 0) - 1 })}>
                  ▼ 뒤로
                </button>
                <button type="button" disabled={!current} onClick={() => setSelectedAt({ z: (current?.z ?? 0) + 1 })}>
                  ▲ 앞으로
                </button>
                <b className="taerin-editor-value">z {current?.z ?? 0}</b>
              </div>

              <div className="taerin-editor-row">
                <button
                  type="button"
                  disabled={!current}
                  aria-pressed={Boolean(current?.hidden)}
                  onClick={() => setSelectedAt({ hidden: !current?.hidden })}
                >
                  👁️ {current?.hidden ? "다시 표시" : "숨김"}
                </button>
                <button type="button" disabled={!state.selected} onClick={resetSelected}>
                  ↺ 이 항목 초기화
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="taerin-editor-hint">
                {state.palette
                  ? `${WORLD_PROP_DEFS.find((entry) => entry.kind === state.palette)?.emoji ?? ""} 땅을 누르면 그 자리에 놓여요`
                  : "소품을 누르면 골라지고, 땅을 누르면 그리로 옮겨집니다"}
              </p>
              <div className="taerin-editor-palette" role="group" aria-label="3D 소품 추가">
                {WORLD_PROP_DEFS.map((entry) => (
                  <button
                    key={entry.kind}
                    type="button"
                    className={state.palette === entry.kind ? "is-on" : ""}
                    aria-pressed={state.palette === entry.kind}
                    onClick={() => setEditor({ palette: state.palette === entry.kind ? null : entry.kind })}
                    title={`${entry.label} 놓기`}
                  >
                    <span aria-hidden="true">{entry.emoji}</span> {entry.label}
                  </button>
                ))}
              </div>
              {state.selectedProp ? (
                (() => {
                  const propId = state.selectedProp as string;
                  const propNow = state.props.find((entry) => entry.id === propId);
                  return (
                <div className="taerin-editor-prop">
                  <div className="taerin-editor-row">
                    <span className="taerin-editor-key">
                      {WORLD_PROP_DEFS.find((entry) => entry.kind === propNow?.kind)?.emoji ?? "🧩"} 고른 소품
                    </span>
                    <div className="taerin-editor-arrows" role="group" aria-label="소품 이동">
                      <button type="button" onClick={() => moveProp(api, propId, -0.5, 0, syncFromWorld)} aria-label="왼쪽 0.5m">
                        ◀
                      </button>
                      <button type="button" onClick={() => moveProp(api, propId, 0, -0.5, syncFromWorld)} aria-label="앞 0.5m">
                        ▲
                      </button>
                      <button type="button" onClick={() => moveProp(api, propId, 0, 0.5, syncFromWorld)} aria-label="뒤 0.5m">
                        ▼
                      </button>
                      <button type="button" onClick={() => moveProp(api, propId, 0.5, 0, syncFromWorld)} aria-label="오른쪽 0.5m">
                        ▶
                      </button>
                    </div>
                  </div>
                  <div className="taerin-editor-row">
                    <button type="button" onClick={() => rotateProp(api, propId, syncFromWorld)}>
                      ↻ 45°
                    </button>
                    <button type="button" onClick={() => scaleProp(api, propId, -0.1, syncFromWorld)} aria-label="작게">
                      −
                    </button>
                    <b className="taerin-editor-value">
                      {(propNow?.scale ?? 1).toFixed(1)}x
                    </b>
                    <button type="button" onClick={() => scaleProp(api, propId, 0.1, syncFromWorld)} aria-label="크게">
                      +
                    </button>
                    <button type="button" onClick={() => duplicateProp(api, propId, syncFromWorld)}>
                      📑 복제
                    </button>
                    <button type="button" onClick={() => removeProp(api, propId, syncFromWorld)}>
                      🗑️ 삭제
                    </button>
                  </div>
                </div>
                  );
                })()
              ) : null}
              <p className="taerin-editor-hint is-small">놓은 소품 {state.props.length}개</p>
            </>
          )}

          {collapsed ? null : (
          <div className="taerin-editor-row is-footer">
            <span className="taerin-editor-key">👤 아바타 크기</span>
            <button type="button" onClick={() => setVrmScale(state.vrmScale - 0.1)} aria-label="아바타 작게">
              −
            </button>
            <b className="taerin-editor-value">{state.vrmScale.toFixed(1)}x</b>
            <button type="button" onClick={() => setVrmScale(state.vrmScale + 0.1)} aria-label="아바타 크게">
              +
            </button>
          </div>
          )}

          {collapsed ? null : (
          <div className="taerin-editor-row is-footer">
            <button type="button" className="is-primary" onClick={() => void copyCode()}>
              📋 코드 복사
            </button>
            <button
              type="button"
              onClick={() => {
                setCodeText(exportPayload());
                setEditor({ codeOpen: true });
              }}
            >
              📄 JSON 보기
            </button>
            <button
              type="button"
              className="is-danger"
              onClick={() => {
                if (typeof window.confirm === "function" && !window.confirm("2D UI·3D 소품 편집을 모두 처음 상태로 되돌릴까요?")) {
                  return;
                }
                resetAll();
                api?.setAll?.([]);
              }}
            >
              ↺ 전체 초기화
            </button>
          </div>
          )}

          {state.toast ? (
            <p className="taerin-editor-toast" role="status">
              {state.toast}
            </p>
          ) : null}

          {state.codeOpen ? (
            <div className="taerin-editor-code" role="dialog" aria-label="편집 코드">
              <header>
                <b>📄 편집 코드</b>
                <button type="button" aria-label="닫기" onClick={() => setEditor({ codeOpen: false })}>
                  ✕
                </button>
              </header>
              <textarea
                readOnly
                value={codeText || exportPayload()}
                aria-label="편집 코드 — 전체 선택해 복사하세요"
                onFocus={(event) => event.currentTarget.select()}
              />
              <p>전체 선택(Ctrl/Cmd+A) → 복사 → 피클에게 붙여 주세요.</p>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/* ---------------- 3D 소품 조작 도우미 ---------------- */

function moveProp(api: WorldEditorApi | null, id: string, dx: number, dz: number, done: () => void): void {
  if (!api) return;
  const found = api.list().find((entry) => entry.id === id);
  if (!found) return;
  api.update(id, { x: found.x + dx, z: found.z + dz });
  done();
}

function rotateProp(api: WorldEditorApi | null, id: string, done: () => void): void {
  if (!api) return;
  const found = api.list().find((entry) => entry.id === id);
  if (!found) return;
  api.update(id, { rot: found.rot + 45 });
  done();
}

function scaleProp(api: WorldEditorApi | null, id: string, delta: number, done: () => void): void {
  if (!api) return;
  const found = api.list().find((entry) => entry.id === id);
  if (!found) return;
  api.update(id, { scale: Math.min(2, Math.max(0.4, Math.round((found.scale + delta) * 10) / 10)) });
  done();
}

function duplicateProp(api: WorldEditorApi | null, id: string, done: () => void): void {
  if (!api) return;
  api.duplicate(id);
  done();
}

function removeProp(api: WorldEditorApi | null, id: string, done: () => void): void {
  if (!api) return;
  api.remove(id);
  syncProps(api.list(), null);
  done();
}

export type { WorldPropKind };
