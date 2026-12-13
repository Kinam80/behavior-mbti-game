// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { TaerinGearPreview } from "./TaerinGearPreview";
import { defaultAvatar } from "../lib/taerinAvatar";
import type { Equipment } from "../lib/taerinDefense";

/**
 * 🧑‍🎨 아바타 미리보기 — v3.8.1 "아바타가 사라지지 않게"
 *
 * 현상(2026-12-14): 옷·머리·소품을 고르면 아바타 미리보기가 비었습니다.
 * 원인: 파츠가 바뀔 때마다 `figure.root` 를 통째로 갈아 끼워, 그 안에 붙어 있던 VRM 이 씬에서
 *       함께 사라졌고(로폴리 몸은 이미 감춘 상태), 미리보기가 만드는 3D 캔버스를 매번 새로 만들었습니다.
 * 규칙: 캔버스는 `vrm` 이 바뀔 때만 새로 만들고(파츠는 `setParts` 로만), 3D 를 못 그리는 기기에서는
 *       빈 캔버스 대신 **2D 아바타 그림**이 서 있어야 합니다.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const EMPTY_EQUIPMENT: Equipment = {
  weapon: null,
  armor: null,
  bonus: { atk: 0, guard: 0, dark: 0, contribution: 0 },
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("미리보기는 비어 있지 않다", () => {
  it("3D 를 못 그리는 환경에서도 2D 아바타로 남는다(빈 캔버스 금지)", () => {
    const parts = defaultAvatar().parts;
    act(() => {
      root.render(<TaerinGearPreview parts={parts} equipment={EMPTY_EQUIPMENT} vrm />);
    });
    // jsdom 에는 WebGL 이 없으므로 3D 대신 2D 그림으로 내려갑니다.
    const box = container.querySelector(".taerin-gear-preview");
    expect(box).not.toBeNull();
    const flat = container.querySelector(".taerin-gear-preview--flat");
    const canvas = container.querySelector("canvas");
    // 둘 중 하나는 반드시 아바타를 보여 줍니다 — 둘 다 없으면 "사라진" 화면입니다.
    expect(Boolean(flat) || Boolean(canvas)).toBe(true);
    if (flat) expect(flat.querySelector("svg, img")).not.toBeNull();
  });

  it("파츠가 바뀌어도 미리보기 상자는 그대로 남는다", () => {
    const first = defaultAvatar().parts;
    act(() => {
      root.render(<TaerinGearPreview parts={first} equipment={EMPTY_EQUIPMENT} vrm />);
    });
    const box = container.querySelector(".taerin-gear-preview");
    expect(box).not.toBeNull();
    act(() => {
      root.render(
        <TaerinGearPreview parts={{ ...first, outfit: "princess", outfitColor: "pink" }} equipment={EMPTY_EQUIPMENT} vrm />,
      );
    });
    const again = container.querySelector(".taerin-gear-preview");
    expect(again).not.toBeNull();
    // 같은 DOM 노드가 유지됩니다 — 캔버스를 새로 만들지 않습니다.
    expect(again).toBe(box);
  });
});
