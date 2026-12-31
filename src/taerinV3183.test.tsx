// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { Landing } from "./components/Landing";
import { drawQuiz } from "./engine/draw";
import { currentScenario, progress, startLiteFromHero } from "./engine/session";
import { LITE_POOL } from "./data/pool/quizPool";
import { resetFunnelCacheForTest, setFunnelSinkForTest, type FunnelPayload } from "./lib/taerinFunnel";
import { TAERIN_VERSION, TAERIN_VERSION_NOTE } from "./lib/taerinVersion";
import type { ScenarioNode } from "./types/game";

/**
 * ⚡ v3.18.3 — 첫 화면 질문 1번 바로 노출.
 *
 * 2D 테스트 허브 맨 위 히어로에 '가벼운 행동 MBTI'(라이트 8문항)의 실제 질문 1번과 보기 3개를
 * 스크롤 없이 바로 보여 주고, 보기를 하나 고르면 별도 시작 화면 없이 곧바로 질문 2번(2 / 8)으로
 * 이어집니다. 첫 화면에 보인 1번 문항을 그대로 세션에 넘겨 2~8번에 같은 문제가 다시 나오지 않고,
 * `test_start(light)` 는 보기를 고를 때 정확히 한 번 보냅니다.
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

const SAMPLE: ScenarioNode = LITE_POOL[0];
const SAMPLE_SEQUENCE: ScenarioNode[] = drawQuiz("lite");

describe("🏷️ v3.18.3 버전", () => {
  it("화면 버전이 v3.18.3 이고 첫 화면 질문 1번 바로 노출이 적혀 있다", () => {
    expect(TAERIN_VERSION).toBe("v3.18.3");
    expect(TAERIN_VERSION_NOTE.startsWith("v3.18.3")).toBe(true);
    expect(TAERIN_VERSION_NOTE).toContain("질문 1번");
    expect(TAERIN_VERSION_NOTE).toContain("2 / 8");
    expect(TAERIN_VERSION_NOTE).toContain("test_start");
    expect(TAERIN_VERSION_NOTE).toContain("가벼운 행동 MBTI");
    // 이전 버전 기록도 그대로 남아 있다
    expect(TAERIN_VERSION_NOTE).toContain("v3.18.2");
    expect(TAERIN_VERSION_NOTE).toContain("v3.18.1");
    expect(TAERIN_VERSION_NOTE).toContain("hub_view");
  });

  it("package.json 버전도 v3.18.3 이다", () => {
    const pkg = JSON.parse(readFileSync("package.json").toString("utf8")) as { version: string };
    expect(pkg.version).toBe("3.18.3");
  });
});

describe("⚡ 첫 화면 히어로 — 가벼운 행동 MBTI 질문 1번 인라인", () => {
  it("히어로에 질문 1번 제목·상황과 보기(3~4개)가 바로 나오고, 옛 시작 버튼은 없다", () => {
    const html = renderToStaticMarkup(
      <Landing
        onStart={() => {}}
        onStartMode={() => {}}
        onStartSurvival={() => {}}
        heroQuestion={SAMPLE}
        onHeroChoose={() => {}}
      />,
    );
    expect(html).toContain("hero-q1-choices");
    expect(html).toContain("가벼운 행동 MBTI · 질문 1 / 8");
    expect(html).toContain(SAMPLE.headline);
    for (const choice of SAMPLE.choices) {
      expect(html).toContain(choice.shortLabel);
    }
    expect(html.split("hero-q1-choice").length - 1).toBeGreaterThanOrEqual(SAMPLE.choices.length);
    // 질문이 준비되면 예전 큰 시작 버튼은 자리를 비운다
    expect(html).not.toContain("hero-start-btn");

    // 순서: 히어로(Q1) → 6종 테스트 카드 → 3D 태린이 지도 배너
    const heroIndex = html.indexOf("hero-start");
    const pickerIndex = html.indexOf("mode-picker");
    const bannerIndex = html.indexOf("hub-world-banner");
    expect(heroIndex).toBeGreaterThan(-1);
    expect(heroIndex).toBeLessThan(pickerIndex);
    expect(pickerIndex).toBeLessThan(bannerIndex);
    expect(html).toContain("🏘️ 3D 태린이 지도 놀러가기 — 아바타·사냥·파티 던전");
  });

  it("질문 1번 보기를 누르면 그 보기의 id 로 onHeroChoose 가 불린다", () => {
    const picked: string[] = [];
    act(() =>
      root.render(
        <Landing
          onStart={() => {}}
          onStartMode={() => {}}
          onStartSurvival={() => {}}
          heroQuestion={SAMPLE}
          onHeroChoose={(choiceId) => picked.push(choiceId)}
        />,
      ),
    );
    const buttons = container.querySelectorAll<HTMLButtonElement>(".hero-q1-choice");
    expect(buttons.length).toBe(SAMPLE.choices.length);
    expect(buttons[0].getAttribute("aria-label")).toBe(SAMPLE.choices[0].label);
    act(() => buttons[1].click());
    expect(picked).toEqual([SAMPLE.choices[1].id]);
  });

  it("질문이 아직 없을 때(정적 렌더)는 예전 큰 시작 버튼이 그대로 남는다", () => {
    const html = renderToStaticMarkup(
      <Landing onStart={() => {}} onStartMode={() => {}} onStartSurvival={() => {}} />,
    );
    expect(html).toContain("hero-start-btn");
    expect(html).toContain("1분 만에 가볍게 시작하기");
    expect(html).not.toContain("hero-q1-choices");
  });
});

describe("🚀 첫 화면 Q1 클릭 → 곧바로 Q2 (2 / 8) · test_start 정확히 1회", () => {
  it("첫 화면에 히어로 Q1 보기가 보이고, 하나를 누르면 Q2(2 / 8)로 들어가며 test_start(light) 가 한 번만 남는다", () => {
    const events: FunnelPayload[] = [];
    setFunnelSinkForTest((payload) => events.push(payload));
    act(() => root.render(<App />));
    expect(events.map((item) => item.event)).toEqual(["hub_view"]);

    const heroButtons = container.querySelectorAll<HTMLButtonElement>(".hero-q1-choice");
    // 라이트 문항은 보기 3개(새 문항) 또는 4개(기존 lite-01~08) — 어느 쪽이 나와도 그대로 보여 줍니다
    expect(heroButtons.length).toBeGreaterThanOrEqual(3);
    expect(heroButtons.length).toBeLessThanOrEqual(4);
    expect(container.querySelector(".hero-start-btn")).toBeNull();
    expect(container.querySelector(".hero-q1-title")?.textContent?.length ?? 0).toBeGreaterThan(0);
    expect(container.textContent).toContain("가벼운 행동 MBTI · 질문 1 / 8");

    act(() => heroButtons[0].click());

    // 별도 시작 화면 없이 바로 질문 2번
    expect(container.querySelector(".hud-count")?.textContent).toContain("2 / 8");
    expect(container.querySelector(".scene-step")?.textContent).toContain("STEP 2");
    expect(container.querySelector(".scene-headline")?.textContent?.length ?? 0).toBeGreaterThan(0);
    expect(container.querySelectorAll(".step-dot.is-done").length).toBe(1);

    const starts = events.filter((item) => item.event === "test_start");
    expect(starts).toHaveLength(1);
    expect(starts[0]).toMatchObject({ event: "test_start", mode: "light" });
    expect(events.filter((item) => item.event === "hub_view")).toHaveLength(1);

    // 2번 문제를 골라도 test_start 는 늘어나지 않는다
    const nextChoice = container.querySelector<HTMLButtonElement>(".choice");
    expect(nextChoice).not.toBeNull();
    act(() => nextChoice!.click());
    expect(events.filter((item) => item.event === "test_start")).toHaveLength(1);
  });

  it("`?qa=1` 점검 접속은 기존 규칙대로 test_start·hub_view 모두 qa:true 로 실린다", () => {
    window.history.replaceState({}, "", "/?qa=1");
    const events: FunnelPayload[] = [];
    setFunnelSinkForTest((payload) => events.push(payload));
    act(() => root.render(<App />));

    const heroButton = container.querySelector<HTMLButtonElement>(".hero-q1-choice");
    expect(heroButton).not.toBeNull();
    act(() => heroButton!.click());

    expect(container.querySelector(".hud-count")?.textContent).toContain("2 / 8");
    expect(events.find((item) => item.event === "hub_view")).toMatchObject({ qa: true });
    const start = events.find((item) => item.event === "test_start");
    expect(start).toMatchObject({ event: "test_start", mode: "light", qa: true });
    expect(events.filter((item) => item.event === "test_start")).toHaveLength(1);
  });

  it("Q1 을 고른 뒤 ← 처음으로 돌아오면 새 질문 1번이 다시 보인다", () => {
    const events: FunnelPayload[] = [];
    setFunnelSinkForTest((payload) => events.push(payload));
    act(() => root.render(<App />));
    act(() => container.querySelector<HTMLButtonElement>(".hero-q1-choice")!.click());
    expect(container.querySelector(".hud-count")?.textContent).toContain("2 / 8");

    const exit = container.querySelector<HTMLButtonElement>(".taerin-exit.is-floating");
    expect(exit).not.toBeNull();
    act(() => exit!.click());

    expect(container.querySelectorAll(".hero-q1-choice").length).toBeGreaterThanOrEqual(3);
    expect(container.textContent).toContain("가벼운 행동 MBTI · 질문 1 / 8");
    expect(events.filter((item) => item.event === "hub_view")).toHaveLength(1);
  });
});

describe("🧩 엔진 — 첫 화면 Q1 문항을 그대로 이어받는다 (중복 출제 없음)", () => {
  it("라이트 8문항은 모두 다른 문제이고, Q1 을 답한 세션은 진행률 2 / 8 로 시작한다", () => {
    const sequence = drawQuiz("lite");
    expect(sequence).toHaveLength(8);
    expect(new Set(sequence.map((item) => item.id)).size).toBe(8);

    const first = sequence[0];
    const choice = first.choices[1];
    const session = startLiteFromHero(sequence, choice.id);
    expect(session).not.toBeNull();
    expect(session!.mode).toBe("lite");
    expect(session!.phase).toBe("playing");
    // 1번 답변이 그대로 반영
    expect(session!.answers).toHaveLength(1);
    expect(session!.answers[0].round).toBe(1);
    expect(session!.answers[0].scenario.id).toBe(first.id);
    expect(session!.answers[0].choice.id).toBe(choice.id);
    // 다음 문항은 2번 문항이고, 1번 문항은 2~8번에 다시 나오지 않는다
    expect(currentScenario(session!)?.id).toBe(sequence[1].id);
    expect(session!.sequence.slice(1).map((item) => item.id)).not.toContain(first.id);
    const p = progress(session!);
    expect(p.current).toBe(2);
    expect(p.total).toBe(8);
  });

  it("없는 보기 id 이거나 문항이 비어 있으면 세션을 만들지 않는다", () => {
    expect(startLiteFromHero(SAMPLE_SEQUENCE, "no-such-choice")).toBeNull();
    expect(startLiteFromHero([], "x")).toBeNull();
  });
});

describe("🎨 스타일 — 손가락으로 누르기 쉬운 보기(≥44px) · 다크/컬러 톤", () => {
  const css = readFileSync("src/styles.css").toString("utf8");

  it("hero-q1 보기 스타일이 있고 높이 44px 이상이다", () => {
    expect(css).toContain(".hero-q1-choices {");
    expect(css).toContain(".hero-q1-choice {");
    expect(css).toContain(".hero-q1-choice:focus-visible");
    const block = css.slice(css.indexOf(".hero-q1-choice {"), css.indexOf(".hero-q1-choice {") + 600);
    const minHeight = /min-height:\s*(\d+)px/.exec(block);
    expect(minHeight).not.toBeNull();
    expect(Number(minHeight![1])).toBeGreaterThanOrEqual(44);
    expect(block).toContain("width: 100%");
  });
});
