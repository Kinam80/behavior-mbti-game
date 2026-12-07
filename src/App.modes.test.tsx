// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";

/**
 * 실제 클릭 흐름 검증: 랜딩에서 어린이·MZ 테스트를 고르고,
 * 끝까지 답해 결과 화면까지 이어지는지 확인합니다.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
  window.localStorage.clear();
  window.history.replaceState({}, "", "/");
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

function findButton(text: string): HTMLButtonElement {
  const button = Array.from(container.querySelectorAll("button")).find((item) =>
    item.textContent?.includes(text),
  );
  if (!button) throw new Error(`버튼을 찾지 못했습니다: ${text}`);
  return button;
}

function click(text: string) {
  act(() => {
    findButton(text).click();
  });
}

function clickFirstChoice() {
  const element = container.querySelector<HTMLButtonElement>(".choice");
  if (!element) throw new Error("선택지를 찾지 못했습니다");
  act(() => {
    element.click();
  });
}

function advance(ms: number, step = 200) {
  for (let elapsed = 0; elapsed < ms; elapsed += step) {
    act(() => {
      vi.advanceTimersByTime(step);
    });
  }
}

describe("어린이·MZ 테스트 앱 흐름", () => {
  it("랜딩에서 어린이 동물 테스트를 골라 10문항을 끝내면 동물 결과가 나온다", () => {
    act(() => root.render(<App />));
    expect(container.textContent).toContain("어린이·초등 동물 테스트");

    click("동물 친구 만나러 가기");
    expect(container.textContent).toContain("🐣 어린이 동물 테스트");
    expect(container.querySelector('[data-mode="kids"]')).not.toBeNull();
    expect(container.querySelector(".scene-art")).not.toBeNull();

    for (let round = 0; round < 10; round += 1) {
      clickFirstChoice();
      advance(800);
    }

    expect(container.textContent).toContain("어린이 동물 테스트 결과");
    expect(container.textContent).toContain("네 안의 반짝이는 힘 3가지");
    expect(container.textContent).toContain("찰떡 짝꿍");
    expect(container.textContent).toContain("내 동물 자랑하기");

    // 다시 하면 같은 모드의 첫 문제로 돌아간다
    click("다시 해 보기");
    expect(container.textContent).toContain("🐣 어린이 동물 테스트");
    expect(container.querySelector(".hud-count")?.textContent).toContain("1");
  });

  it("MZ 센스 테스트도 12문항을 끝내면 결과와 공유 버튼이 나온다", () => {
    act(() => root.render(<App />));

    click("내 센스 확인하기");
    expect(container.textContent).toContain("⚡ MZ 센스 테스트");
    expect(container.querySelector('[data-mode="mz"]')).not.toBeNull();

    for (let round = 0; round < 12; round += 1) {
      clickFirstChoice();
      advance(800);
    }

    expect(container.textContent).toContain("MZ 센스 테스트 결과");
    expect(container.textContent).toContain("한 꼬집만");
    expect(container.textContent).toContain("결과 공유하기");
  });

  it("#/kids 로 들어오면 랜딩에서 어린이 테스트가 강조된다", () => {
    window.history.replaceState({}, "", "/#/kids");
    act(() => root.render(<App />));
    expect(container.querySelector(".picker-card--kids.is-highlight")).not.toBeNull();

    act(() => {
      window.history.replaceState({}, "", "/#/mz");
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(container.querySelector(".picker-card--mz.is-highlight")).not.toBeNull();
    expect(document.title).toContain("MZ 일상·센스");
  });

  it("정밀 테스트 입구도 그대로 동작한다", () => {
    act(() => root.render(<App />));
    click("가볍게 시작하기");
    expect(container.textContent).toContain("라이트 모드");
    expect(container.querySelector("[data-scene]")).not.toBeNull();
    expect(container.querySelector(".hud-count")?.textContent).toContain("1 / 8");
  });
});
