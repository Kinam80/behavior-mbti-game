// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  EDITOR_NICKNAME,
  editOf,
  editorCss,
  exportPayload,
  getEditorState,
  isEditorSession,
  nudgeSelected,
  resetAll,
  setEditor,
  setEditorSession,
  setSelectedAt,
  verifyEditorSession,
} from "../lib/taerinEditor";
import { TaerinEditorBar } from "./TaerinEditorBar";

/**
 * 🎨 편집자 전용 편집기 (v3.8.0)
 *
 * - `편집자` + 전용 키 세션에만 `🎨 편집` 이 보입니다(일반·태린·관리자는 안 보임).
 * - 2D 요소를 골라 이동·크기·레이어·숨김을 바꾸면 CSS 와 localStorage 에 남습니다.
 * - `[📋 코드 복사]`용 JSON 에 ui·props·vrmScale 이 담깁니다.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  setEditor({ on: false, mode: "2d", selected: null, layout: {}, props: [], selectedProp: null, palette: null, vrmScale: 1.1 });
});

function signInEditor(): void {
  localStorage.setItem("taerin:avatar:name", EDITOR_NICKNAME);
  localStorage.setItem("taerin:avatar:key", "1234");
  setEditorSession(true);
}

describe("🎨 편집자 세션", () => {
  it("편집자 닉네임 + 세션 표시가 있으면 편집자다", () => {
    signInEditor();
    expect(isEditorSession()).toBe(true);
  });

  it("다른 닉네임은 세션 표시가 있어도 편집자가 아니다", () => {
    localStorage.setItem("taerin:avatar:name", "태린");
    localStorage.setItem("taerin:editor:session", "1");
    expect(isEditorSession()).toBe(false);
  });

  it("서버가 편집자가 아니라고 하면 세션을 지운다", async () => {
    signInEditor();
    globalThis.fetch = vi.fn(async () => ({ ok: true, json: async () => ({ is_editor: false }) })) as never;
    expect(await verifyEditorSession()).toBe(false);
    expect(isEditorSession()).toBe(false);
  });
});

describe("🎨 편집 바", () => {
  it("편집자가 아니면 아무것도 그리지 않는다", async () => {
    localStorage.setItem("taerin:avatar:name", "일반");
    await act(async () => {
      root.render(<TaerinEditorBar />);
    });
    expect(container.querySelector(".taerin-editor-toggle")).toBeNull();
  });

  it("2D — 이동·크기·레이어·숨김이 저장되고 CSS 로 나온다", () => {
    setEditor({ selected: "world-chat", layout: {} });
    nudgeSelected(5, -3);
    setSelectedAt({ scale: 1.2, z: 2, hidden: true });
    const edit = editOf(getEditorState().layout, "world-chat");
    expect(edit).toMatchObject({ dx: 5, dy: -3, scale: 1.2, z: 2, hidden: true });
    expect(JSON.parse(localStorage.getItem("taerin:editor:ui") ?? "{}")).toHaveProperty("world-chat");

    const css = editorCss(getEditorState().layout);
    expect(css).toContain('[data-edit-id="world-chat"]');
    expect(css).toContain("display: none");
    expect(css).toContain("scale: 1.2");
  });

  it("🐞 v3.8.1 — 숨김은 편집 중에만: 편집을 끄면 일반 화면에서 다시 보인다", () => {
    setEditor({ selected: "av-preview", layout: {} });
    setSelectedAt({ hidden: true });
    const layout = getEditorState().layout;
    expect(editOf(layout, "av-preview").hidden).toBe(true);
    // 편집 중에는 실제로 숨습니다(작업 확인용).
    expect(editorCss(layout, { applyHidden: true })).toContain("display: none");
    // 편집을 끄면 숨김 규칙이 사라져 아바타 미리보기가 영구히 사라지지 않습니다.
    const normal = editorCss(layout, { applyHidden: false });
    expect(normal).not.toContain("display: none");
    // 이동·크기는 그대로 남습니다(편집 결과를 둘러보는 용도).
    setSelectedAt({ dx: 12, dy: -4 });
    expect(editorCss(getEditorState().layout, { applyHidden: false })).toContain("translate: 12px -4px");
  });

  it("📋 코드 복사용 JSON — ui · props · vrmScale", () => {
    setEditor({ selected: "world-chat", layout: {}, vrmScale: 1.3 });
    nudgeSelected(-10, 4);
    setSelectedAt({ scale: 1.1 });
    setEditor({
      props: [{ id: "p1", kind: "bench", x: 1.5, z: -4, rot: 45, scale: 1.2 }],
    });
    const payload = JSON.parse(exportPayload());
    expect(payload.ui["world-chat"]).toMatchObject({ dx: -10, dy: 4, scale: 1.1 });
    expect(payload.props).toHaveLength(1);
    expect(payload.props[0]).toMatchObject({ kind: "bench", rot: 45 });
    expect(payload.vrmScale).toBe(1.3);
  });

  it("↺ 전체 초기화는 2D·3D 를 모두 비운다", () => {
    setEditor({
      selected: "world-chat",
      layout: { "world-chat": { dx: 8, dy: 0, scale: 1, z: 0, hidden: false } },
      props: [{ id: "p1", kind: "tree", x: 0, z: 0, rot: 0, scale: 1 }],
    });
    resetAll();
    expect(getEditorState().layout).toEqual({});
    expect(getEditorState().props).toEqual([]);
    expect(localStorage.getItem("taerin:editor:ui")).toBe("{}");
  });
});
