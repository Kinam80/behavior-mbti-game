// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { Landing } from "./components/Landing";
import { resetFunnelCacheForTest, setFunnelSinkForTest, type FunnelPayload } from "./lib/taerinFunnel";
import { TAERIN_VERSION, TAERIN_VERSION_NOTE } from "./lib/taerinVersion";

/**
 * ⚡ v3.18.2 — 첫 화면 전환 개선: 대표 테스트(1분 가벼운 행동 MBTI) 즉시 시작 CTA 를
 * 맨 위에 크게 올리고, `🏘️ 3D 태린이 지도 놀러가기` 배너는 테스트 허브 아래로 한 단계 내렸습니다.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.history.replaceState({}, "", "/");
  resetFunnelCacheForTest();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      throw new Error("offline");
    }),
  );
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  resetFunnelCacheForTest();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function text(): string {
  return container.textContent ?? "";
}

describe("🏷️ v3.18.2 버전", () => {
  it("화면 버전이 v3.18.2 이고 대표 테스트 즉시 시작·3D 배너 이동이 적혀 있다", () => {
    expect(TAERIN_VERSION).toBe("v3.18.3");
    expect(TAERIN_VERSION_NOTE).toContain("v3.18.2");
    expect(TAERIN_VERSION_NOTE).toContain("가벼운 행동 MBTI");
    expect(TAERIN_VERSION_NOTE).toContain("1분");
    expect(TAERIN_VERSION_NOTE).toContain("3D 태린이 지도");
    // 이전 버전 기록도 그대로 남아 있다
    expect(TAERIN_VERSION_NOTE).toContain("v3.18.1");
    expect(TAERIN_VERSION_NOTE).toContain("hub_view");
  });

  it("패키지 버전도 화면 버전과 같다", () => {
    const pkg = JSON.parse(readFileSync("package.json").toString("utf8")) as { version: string };
    expect(pkg.version).toBe(TAERIN_VERSION.replace(/^v/, ""));
  });
});

describe("⚡ 첫 화면 — 대표 테스트 즉시 시작 CTA", () => {
  it("히어로 아래에 1분 가벼운 행동 MBTI 즉시 시작 버튼이 있고, 테스트 허브(6종)보다 먼저 나온다", () => {
    const html = renderToStaticMarkup(
      <Landing onStart={() => {}} onStartMode={() => {}} onStartSurvival={() => {}} />,
    );
    expect(html).toContain("hero-start");
    expect(html).toContain("1분 대표 테스트");
    expect(html).toContain("가벼운 행동 MBTI");
    expect(html).toContain("1분 만에 가볍게 시작하기");
    expect(html).toContain("라이트 모드 · 8문항 · 약 1~2분");

    const heroIndex = html.indexOf("hero-start");
    const pickerIndex = html.indexOf("mode-picker");
    const bannerIndex = html.indexOf("hub-world-banner");
    expect(heroIndex).toBeGreaterThan(-1);
    expect(heroIndex).toBeLessThan(pickerIndex);
    // 3D 태린이 지도 배너는 6개 테스트 카드(핵심 진입 동선) 아래로 한 단계 내려 있다
    expect(bannerIndex).toBeGreaterThan(pickerIndex);
    expect(html).toContain("🏘️ 3D 태린이 지도 놀러가기 — 아바타·사냥·파티 던전");
  });

  it("대표 테스트 카드를 누르면 바로 라이트 1번 문제(1 / 8)가 열리고 test_start(light) 가 남는다", () => {
    const events: FunnelPayload[] = [];
    setFunnelSinkForTest((payload) => events.push(payload));
    act(() => root.render(<App />));
    expect(events.map((item) => item.event)).toEqual(["hub_view"]);

    // v3.18.3부터 히어로에는 질문 1번이 바로 있고(인라인 Q1), 6종 카드의 행동 MBTI 버튼은 그대로다
    const liteCardButton = container.querySelector<HTMLButtonElement>(".picker-card--lite .mode-btn");
    expect(liteCardButton).not.toBeNull();
    expect(liteCardButton!.textContent).toContain("가볍게 시작하기");
    act(() => liteCardButton!.click());

    expect(container.querySelector(".scene-headline")).not.toBeNull();
    expect(container.querySelector(".hud-count")?.textContent).toContain("1 / 8");
    expect(events[events.length - 1]).toMatchObject({ event: "test_start", mode: "light" });
  });

  it("대표 시작 버튼이 6종 테스트 카드·3D 배너보다 DOM 순서에서 먼저다", () => {
    act(() => root.render(<App />));
    const hero = container.querySelector(".hero-start");
    const picker = container.querySelector(".mode-picker");
    const banner = container.querySelector(".hub-world-banner");
    expect(hero).not.toBeNull();
    expect(picker).not.toBeNull();
    expect(banner).not.toBeNull();
    const heroFirst = Boolean(hero!.compareDocumentPosition(picker!) & Node.DOCUMENT_POSITION_FOLLOWING);
    const pickerFirst = Boolean(picker!.compareDocumentPosition(banner!) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(heroFirst).toBe(true);
    expect(pickerFirst).toBe(true);
  });

  it("기존 6종 테스트 카드·링크·3D 입구는 그대로다", () => {
    act(() => root.render(<App />));
    for (const label of [
      "행동 MBTI",
      "심층 MBTI",
      "어린이·초등 동물 테스트",
      "MZ 일상·센스 테스트",
      "색깔 MBTI",
      "서바이벌 행동 MBTI",
    ]) {
      expect(text()).toContain(label);
    }
    expect(container.querySelectorAll(".mode-picker .picker-card").length).toBeGreaterThanOrEqual(6);
    expect(container.querySelector(".picker-card--color")?.getAttribute("href")).toBe(
      "#/taerin-color?start=1",
    );
    const banner = container.querySelector<HTMLAnchorElement>(".picker-card--taerin");
    expect(banner?.getAttribute("href")).toBe("#/taerin");
    expect(banner?.textContent).toContain("3D 태린이 지도 놀러가기");
  });
});

describe("🎨 스타일 — 모바일·데스크톱에서 겹침 없이 큰 시작 버튼", () => {
  const css = readFileSync("src/styles.css").toString("utf8");

  it("hero-start 블록과 큰 시작 버튼 스타일이 있다", () => {
    expect(css).toContain(".hero-start {");
    expect(css).toContain(".hero-start-btn {");
    expect(css).toContain("min-height: 64px");
    expect(css).toContain("width: 100%");
    expect(css).toContain(".hero-start-btn:focus-visible");
  });
});
