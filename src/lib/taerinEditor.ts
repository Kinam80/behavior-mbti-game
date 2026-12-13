/**
 * 🎨 편집기 (v3.8.0) — `편집자` 계정만 쓰는 화면 배치·3D 소품 편집기.
 *
 * 2026-12-13 사용자 요청
 *  - 폰(주 작업 기기)과 PC에서 **2D UI 위치·크기·레이어(z-index)** 와
 *    **3D 소품(나무·벤치·가로등·꽃밭·몬스터·광석) 배치**를 직접 만져 보고,
 *    `[📋 코드 복사]` 로 내보낸 JSON 을 AI(피클)에게 주면 그대로 영구 반영됩니다.
 *  - 편집 상태는 이 기기의 localStorage 에 남아 새로고침·화면 이동 뒤에도 그대로입니다.
 *
 * 이 파일은 **화면 쪽 상태(스토어)** 와 **내보내기·저장 규칙**만 가집니다.
 * 실제 버튼·드래그는 `components/TaerinEditorBar.tsx` 가 그립니다.
 */

import { readVrmScale, saveVrmScale, VRM_SCALE_DEFAULT } from "./taerinVrm";
import { BOARDS_API_BASE } from "./taerinBoards";

/** 편집자 전용 계정 이름 — 이 닉네임 + 전용 키로 들어온 세션에만 `🎨 편집` 이 보입니다. */
export const EDITOR_NICKNAME = "편집자";

const UI_KEY = "taerin:editor:ui";
const PROPS_KEY = "taerin:editor:props";
const SESSION_KEY = "taerin:editor:session";
const NAME_KEY = "taerin:avatar:name";

/** 2D UI 요소 하나의 편집값 — 기준(처음 배치)에서 얼마나 옮겼는지 */
export interface UiEdit {
  /** 좌우 이동(px) */
  dx: number;
  /** 위아래 이동(px) */
  dy: number;
  /** 크기 배율 0.7 ~ 1.5 */
  scale: number;
  /** 레이어 순서 */
  z: number;
  /** 숨김 */
  hidden: boolean;
}

export type UiLayout = Record<string, UiEdit>;

/** 3D 소품 하나 */
export interface PropEdit {
  id: string;
  kind: string;
  x: number;
  z: number;
  /** 회전(도) */
  rot: number;
  /** 크기 배율 */
  scale: number;
}

export type EditMode = "2d" | "3d";

export interface EditorState {
  /** 편집 모드 켜짐 */
  on: boolean;
  mode: EditMode;
  /** 2D — 지금 고른 요소의 `data-edit-id` */
  selected: string | null;
  /** 3D — 지금 고른 소품 id */
  selectedProp: string | null;
  /** 3D — 팔레트에서 고른 소품 종류(고르면 땅을 눌러 놓습니다) */
  palette: string | null;
  /** 2D 미세 이동 단위(px) */
  step: 1 | 5;
  layout: UiLayout;
  props: PropEdit[];
  /** VRM 아바타 크기 배율 */
  vrmScale: number;
  /** 마지막 안내 문구(토스트) */
  toast: string;
  /** 코드 보기 창이 열려 있는지 */
  codeOpen: boolean;
  code: string;
}

export const UI_DEFAULT: UiEdit = { dx: 0, dy: 0, scale: 1, z: 0, hidden: false };
export const SCALE_MIN = 0.7;
export const SCALE_MAX = 1.5;

/** 화면에 보여 줄 이름 — 모르는 id 는 id 그대로 */
export const EDIT_LABELS: Record<string, string> = {
  "world-top": "마을 상단 바",
  "world-exit": "← 나가기",
  "world-menu": "☰ 메뉴",
  "world-speed": "걷기 속도",
  "world-sound": "소리",
  "world-minimap": "미니맵",
  "world-joystick": "조이스틱",
  "world-friends": "👥 친구",
  "world-places": "🏠 장소",
  "world-chat": "채팅창",
  "world-dock": "장소 독",
  "world-defense": "방어 배지",
  "world-hint": "안내 문구",
  "interior-top": "건물 상단 바",
  "interior-npc": "NPC 말 걸기 카드",
  "interior-pose": "서기·앉기·눕기·포옹",
  "interior-stick": "건물 조이스틱",
  "lake-top": "낚시터 상단 바",
  "lake-meters": "낚시 게이지",
  "lake-book": "물고기 도감",
  "av-money": "재화 바",
  "av-mode": "의상·갑옷 탭",
  "av-account": "계정 접기 바",
  "av-preview": "아바타 미리보기",
  "av-actions": "랜덤·처음으로·VRM·지도로",
  "av-random": "🎲 랜덤",
  "av-reset": "↩️ 처음으로",
  "av-vrm": "🧍 VRM",
  "av-map": "지도로 →",
  "av-boxes": "옷장 상자",
  "home-top": "집 상단 바",
  "home-quick": "집 빠른 버튼",
  "home-tools": "집 도구 버튼",
  "home-stage": "3D 방",
  "home-accordion": "방명록·가구·옷장·상점",
  "home-pose": "자세 바",
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* 저장을 못 해도 이번 화면에서는 그대로 */
  }
}

export function readUiLayout(): UiLayout {
  const raw = readJson<UiLayout>(UI_KEY, {});
  const clean: UiLayout = {};
  for (const [id, value] of Object.entries(raw ?? {})) {
    if (!value || typeof value !== "object") continue;
    clean[id] = {
      dx: Number(value.dx) || 0,
      dy: Number(value.dy) || 0,
      scale: Number(value.scale) || 1,
      z: Number(value.z) || 0,
      hidden: Boolean(value.hidden),
    };
  }
  return clean;
}

export function saveUiLayout(layout: UiLayout): void {
  writeJson(UI_KEY, layout);
}

export function readPropEdits(): PropEdit[] {
  const raw = readJson<PropEdit[]>(PROPS_KEY, []);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry) => entry && typeof entry.id === "string" && typeof entry.kind === "string")
    .map((entry) => ({
      id: entry.id,
      kind: entry.kind,
      x: Number(entry.x) || 0,
      z: Number(entry.z) || 0,
      rot: Number(entry.rot) || 0,
      scale: Number(entry.scale) || 1,
    }));
}

export function savePropEdits(props: PropEdit[]): void {
  writeJson(PROPS_KEY, props);
}

/* ---------------- 편집자 세션 ---------------- */

/** 이 기기에서 `편집자` 로 들어온 적이 있는가(서버 확인 전의 1차 문) */
export function isEditorSession(): boolean {
  try {
    if (window.localStorage.getItem(SESSION_KEY) !== "1") return false;
    return (window.localStorage.getItem(NAME_KEY) ?? "").trim() === EDITOR_NICKNAME;
  } catch {
    return false;
  }
}

const sessionListeners = new Set<(on: boolean) => void>();

/** 편집자 로그인/로그아웃을 화면이 바로 알도록(앱이 먼저 떠 있어도 🎨 토글이 따라 켜집니다) */
export function onEditorSessionChange(listener: (on: boolean) => void): () => void {
  sessionListeners.add(listener);
  return () => sessionListeners.delete(listener);
}

export function setEditorSession(on: boolean): void {
  try {
    if (on) window.localStorage.setItem(SESSION_KEY, "1");
    else window.localStorage.removeItem(SESSION_KEY);
  } catch {
    /* 저장 못 하면 이번 화면에서만 */
  }
  for (const listener of Array.from(sessionListeners)) listener(on);
}

/**
 * 서버에 물어 진짜 편집자인지 확인합니다(`/api/taerin/avatar/editor-check`).
 * 기기 저장소를 손으로 고쳐도 서버가 아니라고 하면 편집기를 감춥니다.
 */
export async function verifyEditorSession(given?: { nickname: string; key: string }): Promise<boolean> {
  const nickname = given?.nickname ?? (() => {
    try {
      return window.localStorage.getItem(NAME_KEY) ?? "";
    } catch {
      return "";
    }
  })();
  const key = given?.key ?? (() => {
    try {
      return window.localStorage.getItem("taerin:avatar:key") ?? "";
    } catch {
      return "";
    }
  })();
  if (nickname.trim() !== EDITOR_NICKNAME || !key) {
    setEditorSession(false);
    return false;
  }
  try {
    const response = await fetch(`${BOARDS_API_BASE}/api/taerin/avatar/editor-check`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nickname, key }),
    });
    const payload = (await response.json()) as { is_editor?: boolean };
    const ok = Boolean(response.ok && payload?.is_editor);
    setEditorSession(ok);
    return ok;
  } catch {
    // 서버에 닿지 못하면 지금 저장된 세션을 그대로 믿습니다(오프라인에서도 편집은 가능).
    return isEditorSession();
  }
}

/* ---------------- 스토어 ---------------- */

let state: EditorState = {
  on: false,
  mode: "2d",
  selected: null,
  selectedProp: null,
  palette: null,
  step: 1,
  layout: readUiLayout(),
  props: readPropEdits(),
  vrmScale: readVrmScale(),
  toast: "",
  codeOpen: false,
  code: "",
};

const listeners = new Set<() => void>();

export function getEditorState(): EditorState {
  return state;
}

export function subscribeEditor(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function emit(next: Partial<EditorState>): void {
  state = { ...state, ...next };
  for (const listener of Array.from(listeners)) listener();
}

export function setEditor(patch: Partial<EditorState>): void {
  emit(patch);
}

/** 2D 요소 편집값 가져오기(없으면 기본값) */
export function editOf(layout: UiLayout, id: string): UiEdit {
  return layout[id] ?? UI_DEFAULT;
}

function clampScale(value: number): number {
  return Math.min(SCALE_MAX, Math.max(SCALE_MIN, Math.round(value * 100) / 100));
}

export function nudgeSelected(dxPx: number, dyPx: number): void {
  if (!state.selected) return;
  const current = editOf(state.layout, state.selected);
  const next: UiLayout = {
    ...state.layout,
    [state.selected]: { ...current, dx: current.dx + dxPx, dy: current.dy + dyPx },
  };
  saveUiLayout(next);
  emit({ layout: next });
}

export function setSelectedAt(next: Partial<UiEdit>): void {
  if (!state.selected) return;
  const current = editOf(state.layout, state.selected);
  const merged: UiEdit = {
    ...current,
    ...("scale" in next && next.scale !== undefined ? { scale: clampScale(next.scale) } : {}),
    ...("z" in next && next.z !== undefined ? { z: Math.round(next.z) } : {}),
    ...("hidden" in next && next.hidden !== undefined ? { hidden: next.hidden } : {}),
    ...("dx" in next && next.dx !== undefined ? { dx: Math.round(next.dx) } : {}),
    ...("dy" in next && next.dy !== undefined ? { dy: Math.round(next.dy) } : {}),
  };
  const layout: UiLayout = { ...state.layout, [state.selected]: merged };
  saveUiLayout(layout);
  emit({ layout });
}

export function resetSelected(): void {
  if (!state.selected) return;
  const layout = { ...state.layout };
  delete layout[state.selected];
  saveUiLayout(layout);
  emit({ layout, toast: "↺ 이 항목을 처음 자리로 되돌렸어요" });
}

export function resetAll(): void {
  saveUiLayout({});
  savePropEdits([]);
  emit({
    layout: {},
    props: [],
    selectedProp: null,
    palette: null,
    toast: "↺ 2D UI·3D 소품을 모두 처음 상태로 되돌렸어요",
  });
}

export function setVrmScale(value: number): void {
  const next = Math.min(1.6, Math.max(0.8, Math.round(value * 100) / 100));
  saveVrmScale(next);
  emit({ vrmScale: next });
}

export function setVrmScaleDefault(): void {
  saveVrmScale(VRM_SCALE_DEFAULT);
  emit({ vrmScale: VRM_SCALE_DEFAULT });
}

/** 3D 소품 목록을 화면(월드)에서 읽어 스토어에 반영 */
export function syncProps(props: PropEdit[], selectedProp?: string | null): void {
  savePropEdits(props);
  emit({ props, ...(selectedProp !== undefined ? { selectedProp } : {}) });
}

/* ---------------- 마을(3D) 손잡이 ---------------- */

let worldHandle: import("./taerinWorld").WorldEditorApi | null = null;

/** 마을 화면이 만든 3D 손잡이를 편집 바가 쓸 수 있게 맡깁니다(화면을 떠나면 null). */
export function setWorldHandle(api: import("./taerinWorld").WorldEditorApi | null): void {
  worldHandle = api;
}

export function getWorldHandle(): import("./taerinWorld").WorldEditorApi | null {
  return worldHandle;
}

/* ---------------- 내보내기 ---------------- */

/** 편집한 것만 남긴 JSON — 기본값(0/1/숨김없음)은 빼서 짧게 */
export function exportPayload(): string {
  const ui: Record<string, UiEdit> = {};
  for (const [id, value] of Object.entries(state.layout)) {
    if (!value) continue;
    const keep =
      Math.round(value.dx) !== 0 ||
      Math.round(value.dy) !== 0 ||
      Math.abs(value.scale - 1) > 0.001 ||
      value.z !== 0 ||
      value.hidden;
    if (keep) {
      ui[id] = {
        dx: Math.round(value.dx),
        dy: Math.round(value.dy),
        scale: Math.round(value.scale * 100) / 100,
        z: Math.round(value.z),
        hidden: Boolean(value.hidden),
      };
    }
  }
  const payload = {
    editor: EDITOR_NICKNAME,
    version: "v3.8.1",
    exportedAt: new Date().toISOString(),
    vrmScale: Math.round(state.vrmScale * 100) / 100,
    ui,
    props: state.props.map((entry) => ({
      id: entry.id,
      kind: entry.kind,
      x: entry.x,
      z: entry.z,
      rot: entry.rot,
      scale: entry.scale,
    })),
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * 편집값 → 화면에 바로 적용되는 CSS (`translate`·`scale` 은 transform 과 따로 겹칩니다)
 *
 * 🐞 v3.8.1 — **숨김(`display:none`)은 편집 중에만** 적용합니다.
 *   v3.8.0 에서는 편집자가 `👁️ 숨김` 을 한 번 누르면 그 값이 이 기기에 영구히 남아,
 *   **편집을 끈 뒤에도 그 요소가 영영 사라져** 있었습니다(아바타 미리보기가 사라지던 원인).
 *   숨김 의도는 `[📋 코드 복사]` JSON 에 그대로 담기고, 화면에서는 편집 중에만 보입니다.
 */
export function editorCss(layout: UiLayout, options: { applyHidden?: boolean } = {}): string {
  const applyHidden = options.applyHidden !== false;
  const rules: string[] = [];
  for (const [id, value] of Object.entries(layout)) {
    if (!value) continue;
    const safe = id.replace(/"/g, '\\"');
    const parts: string[] = [];
    if (Math.round(value.dx) !== 0 || Math.round(value.dy) !== 0) {
      parts.push(`translate: ${Math.round(value.dx)}px ${Math.round(value.dy)}px;`);
    }
    if (Math.abs(value.scale - 1) > 0.001) parts.push(`scale: ${value.scale};`);
    if (value.z !== 0) parts.push(`z-index: ${value.z + 2000};`);
    if (value.hidden && applyHidden) parts.push("display: none !important;");
    if (Math.abs(value.scale - 1) > 0.001) parts.push("transform-origin: center;");
    if (!parts.length) continue;
    rules.push(`[data-edit-id="${safe}"] { ${parts.join(" ")} }`);
    // 편집 중에는 점선 윤곽선으로 만질 수 있는 곳을 보여 줍니다.
    rules.push(`.is-editing [data-edit-id="${safe}"] { outline: 1px dashed rgba(108, 75, 208, 0.75); outline-offset: 2px; }`);
  }
  return rules.join("\n");
}
