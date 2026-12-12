// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { RewardedAdButton } from "./components/AdOverlay";
import { PROGRESS_STORAGE_KEY } from "./lib/storage";
import { encodeChallenge } from "./lib/share";

/**
 * 실제 클릭 흐름 검증: 진단 → 결과 → 챌린지 1판 → 요약,
 * 공유 링크 진입, 리워드 완료/취소.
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

function clickSeed(selector: string, index = 0) {
  const element = container.querySelectorAll<HTMLButtonElement>(selector)[index];
  if (!element) throw new Error(`요소를 찾지 못했습니다: ${selector} (${index})`);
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

describe("앱 흐름", () => {
  it("라이트 진단 → 결과 → 성향 챌린지 1판 → 요약까지 이어진다", () => {
    act(() => root.render(<App />));
    expect(container.textContent).toContain("행동으로 읽는");

    click("가볍게 시작하기");
    // 문제는 매번 축 균형으로 새로 뽑히므로, 어떤 문항이 나와도 화면 구조는 같아야 한다
    expect(container.querySelector('[data-scene]')).not.toBeNull();
    expect((container.querySelector(".scene-headline")?.textContent ?? "").length).toBeGreaterThan(6);
    expect(container.querySelector(".hud-count")?.textContent).toContain("1 / 8");

    for (let round = 0; round < 8; round += 1) {
      const before = container.querySelector(".scene-headline")?.textContent;
      clickSeed(".choice");
      // 누른 타일과 스플래시 피드백이 즉시 보인다
      expect(container.querySelector(".choice.is-picked")).not.toBeNull();
      expect(container.querySelector(".sparkle-layer")).not.toBeNull();
      advance(800);
      if (round < 7) {
        // 다음 문항으로 넘어가면 상황 문장이 바뀐다
        expect(container.querySelector(".scene-headline")?.textContent).not.toBe(before);
      }
    }

    expect(container.textContent).toContain("라이트 분석 결과");
    expect(container.textContent).toContain("지금 도전 시작");

    click("지금 도전 시작");
    expect(container.textContent).toContain("성향 결단 챌린지");
    expect(container.textContent).toContain("6.0초");
    expect(container.textContent).toContain("남은 도전 2회");

    for (let round = 0; round < 5; round += 1) {
      clickSeed(".mini-option");
      advance(900);
    }

    // 미니게임 종료 → (목업) 전환형 광고 → 결과 요약
    advance(6000);
    expect(container.textContent).toContain("성향 결단 챌린지 결과");
    expect(container.textContent).toContain("성향 싱크로율");
    expect(container.textContent).toContain("한 번 더 도전");

    const stored = JSON.parse(window.localStorage.getItem(PROGRESS_STORAGE_KEY) ?? "{}");
    expect(stored.playCount).toBe(1);
    expect(stored.remainingAttempts).toBe(2);
    expect(stored.bestScore).toBeGreaterThan(0);
  });

  it("공유 링크로 들어오면 랜딩에 친구의 도전장이 보인다", () => {
    const token = encodeChallenge({ v: 1, m: "ENFP", c: "ST", s: 845, y: 80 });
    window.history.replaceState({}, "", `/?c=${token}`);

    act(() => root.render(<App />));
    expect(container.textContent).toContain("친구의 도전장");
    expect(container.textContent).toContain("ENFP");
    expect(container.textContent).toContain("845");
    expect(container.textContent).toContain("80%");
  });
});

describe("정책 페이지 라우팅", () => {
  it("해시 경로로 이동하면 헤더 내비게이션과 문서가 함께 바뀐다", () => {
    window.history.replaceState({}, "", "/#/privacy");
    act(() => root.render(<App />));

    expect(container.textContent).toContain("Behavior Code 개인정보처리방침");
    expect(container.textContent).toContain("bc:minigame:progress:v1");
    const current = container.querySelector('.site-nav a[aria-current="page"]');
    expect(current?.textContent).toContain("개인정보처리방침");
    expect(document.title).toContain("개인정보처리방침");

    act(() => {
      window.history.replaceState({}, "", "/#/about");
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(container.textContent).toContain("이용 방법");
    expect(container.textContent).toContain("행동으로 읽는 성향 코드");

    act(() => {
      window.history.replaceState({}, "", "/#/contact");
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(container.textContent).toContain("문의는 이렇게 보내 주세요");

    act(() => {
      window.history.replaceState({}, "", "/#/");
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(container.textContent).toContain("가볍게 시작하기");
  });

  it("사이트 페이지에는 상단 내비게이션과 푸터가 보인다", () => {
    // 2026-12-13 v3.5.0 — 첫 화면은 3D 마을(전체 화면)이라 사이트 머리글을 감춥니다.
    // 소개·개인정보·문의 페이지에서는 그대로 보여야 합니다.
    act(() => {
      window.history.replaceState({}, "", "/#/about");
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    act(() => root.render(<App />));
    expect(container.querySelector(".site-header")).not.toBeNull();
    expect(container.querySelector(".site-footer")).not.toBeNull();
    expect(container.querySelectorAll(".site-nav a").length).toBe(4);
  });

  it("3D 마을에서는 사이트 머리글을 감춘다(뒤 버튼이 겹쳐 보이지 않게)", () => {
    act(() => {
      window.history.replaceState({}, "", "/#/taerin");
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    act(() => root.render(<App />));
    expect(container.querySelector(".site-header")).toBeNull();
    expect(container.querySelector(".site-footer")).toBeNull();
  });
});

describe("리워드 광고 (jsdom)", () => {
  it("끝까지 본 뒤 보상을 눌렀을 때만 지급된다", () => {
    let rewards = 0;
    act(() =>
      root.render(<RewardedAdButton label="광고 보고 도전 +2" onReward={() => (rewards += 1)} />),
    );

    click("광고 보고 도전 +2");
    expect(container.textContent).toContain("리워드 광고");

    advance(1200);
    click("보상 없이 닫기");
    expect(rewards).toBe(0);

    click("광고 보고 도전 +2");
    advance(7000);
    expect(container.textContent).toContain("보상 받기");
    expect(rewards).toBe(0);

    click("보상 받기");
    expect(rewards).toBe(1);
  });

  it("광고를 닫으면 보상이 없다", () => {
    let completed = 0;
    act(() =>
      root.render(
        <RewardedAdButton label="다시 열기" onReward={() => (completed += 1)} />,
      ),
    );
    click("다시 열기");
    advance(500);
    click("보상 없이 닫기");
    expect(completed).toBe(0);
  });
});
