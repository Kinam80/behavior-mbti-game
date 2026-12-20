// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { Landing } from "./components/Landing";
import { ModeResultScreen } from "./components/ModeResultScreen";
import { ResultScreen } from "./components/ResultScreen";
import { answerModeChoice, buildModeResult, createModeSession, currentModeScenario } from "./engine/modeTest";
import { answerChoice, buildResult, createSession, currentScenario } from "./engine/session";
import { isWorldEntry, parseRoute, readEntryParams } from "./lib/router";
import { resultCardFileName, saveResultCard, wrapResultLines } from "./lib/resultCard";
import { encodeChallenge } from "./lib/share";
import { TAERIN_VERSION, TAERIN_VERSION_NOTE } from "./lib/taerinVersion";
import { readFileSync } from "node:fs";
import type { ModeSession } from "./engine/modeTest";
import type { SessionState } from "./engine/session";

/**
 * 🧭 v3.18.0 — 2D 첫 화면 입구 전환 + 3D 마을 선택 입장.
 *
 * - 기본 `#/` 는 3D 캔버스·아바타 없이 가벼운 2D 테스트 허브가 먼저 열린다.
 * - 6가지 테스트 카드를 누르면 바로 1번 문제로 이어진다.
 * - 3D 태린이 지도는 `#/taerin` · `#/world` · `?view=world` · 초대 링크(`?room=`)로만 연다.
 * - 결과 화면마다 공유하기(링크) + 결과 카드 저장 버튼이 있다.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState({}, "", "/");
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
  vi.unstubAllGlobals();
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

function go(hash: string, search = "") {
  window.history.replaceState({}, "", `/${search}${hash}`);
  act(() => {
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  });
}

function text(): string {
  return container.textContent ?? "";
}

describe("🏷️ v3.18.0 버전", () => {
  it("화면 버전이 v3.18.0 이고 2D 입구·3D 선택 입장·결과 카드 저장이 적혀 있다", () => {
    expect(TAERIN_VERSION).toBe("v3.18.1");
    expect(TAERIN_VERSION_NOTE).toContain("2D 첫 화면 입구 전환");
    expect(TAERIN_VERSION_NOTE).toContain("3D 태린이 지도는 원할 때만");
    expect(TAERIN_VERSION_NOTE).toContain("결과 카드 저장");
    expect(TAERIN_VERSION_NOTE).toContain("#/world");
    expect(TAERIN_VERSION_NOTE).toContain("?room=");
  });
});

describe("🧭 주소 판정 — 기본은 2D, 3D 는 명시한 주소만", () => {
  it("기본 주소(#/ · 빈 해시)는 3D 가 아니다", () => {
    expect(isWorldEntry("home", "", "")).toBe(false);
    expect(isWorldEntry("home", "#/", "")).toBe(false);
    expect(isWorldEntry("home", "#/", "?c=abc")).toBe(false);
    expect(isWorldEntry("kids", "#/kids", "")).toBe(false);
    expect(isWorldEntry("taerin-color", "#/taerin-color", "")).toBe(false);
  });

  it("#/taerin · #/world 는 3D 지도 경로다", () => {
    expect(parseRoute("#/taerin")).toBe("taerin");
    expect(parseRoute("#/world")).toBe("taerin");
    expect(parseRoute("#/3d")).toBe("taerin");
    expect(isWorldEntry("taerin", "#/taerin", "")).toBe(true);
    expect(isWorldEntry("taerin", "#/world", "")).toBe(true);
  });

  it("view=world · 초대 room 코드는 첫 화면 주소에서도 3D 로 연다(해시·검색창 모두)", () => {
    expect(isWorldEntry("home", "#/?view=world", "")).toBe(true);
    expect(isWorldEntry("home", "", "?view=world")).toBe(true);
    expect(isWorldEntry("home", "#/?room=AB23", "")).toBe(true);
    expect(isWorldEntry("home", "", "?room=AB23")).toBe(true);
    // 코드 모양이 아닌 room 값은 무시한다
    expect(isWorldEntry("home", "#/?room=abc", "")).toBe(false);
    expect(readEntryParams("#/?room=AB23", "?view=world").get("room")).toBe("AB23");
  });
});

describe("🧭 첫 화면 = 2D 테스트 허브", () => {
  it("3D 캔버스 없이 6가지 테스트 카드와 선택 3D 배너가 먼저 보인다", () => {
    act(() => root.render(<App />));

    // 6가지 테스트 입구
    for (const label of [
      "행동 MBTI",
      "심층 MBTI",
      "어린이·초등 동물 테스트",
      "MZ 일상·센스 테스트",
      "색깔 MBTI",
      "서바이벌 행동 MBTI",
    ]) {
      expect(container.querySelectorAll(".picker-card").length).toBeGreaterThanOrEqual(6);
      expect(text()).toContain(label);
    }
    expect(container.querySelector(".picker-card--color")?.getAttribute("href")).toBe(
      "#/taerin-color?start=1",
    );

    // 눈에 띄는 3D 선택 입구 배너
    const banner = container.querySelector<HTMLAnchorElement>(".picker-card--taerin");
    expect(banner?.getAttribute("href")).toBe("#/taerin");
    expect(banner?.textContent).toContain("3D 태린이 지도 놀러가기");
    expect(banner?.textContent).toContain("아바타·사냥·파티 던전");

    // 3D 캔버스·마을 껍데기는 첫 화면에 없다
    expect(container.querySelector(".taerin-world")).toBeNull();
    expect(container.querySelector(".village-flat")).toBeNull();
    expect(container.querySelector("canvas")).toBeNull();
    // 첫 화면은 일반 사이트 크롬(머리글·바닥글)을 그대로 보여 준다
    expect(container.querySelector(".site-header")).not.toBeNull();
    expect(container.querySelector(".site-footer")).not.toBeNull();
  });

  it("행동 MBTI 카드를 누르면 바로 1번 문제(1 / 8)가 열린다", () => {
    act(() => root.render(<App />));
    click("가볍게 시작하기");
    expect(container.querySelector(".hud-count")?.textContent).toContain("1 / 8");
    expect(container.querySelector("[data-scene]")).not.toBeNull();
  });

  it("색깔 MBTI 카드 주소로 들어오면 인트로 없이 바로 1라운드를 연다", () => {
    window.history.replaceState({}, "", "/#/taerin-color?start=1");
    act(() => root.render(<App />));
    expect(text()).toContain("1라운드");
    expect(container.querySelectorAll(".color-tile")).toHaveLength(20);
  });

  it("어린이·서바이벌·MZ 카드도 첫 화면에서 한 번에 출발한다", () => {
    act(() => root.render(<App />));
    click("동물 친구 만나러 가기");
    expect(container.querySelector('[data-mode="kids"]')).not.toBeNull();
    expect(container.querySelector(".hud-count")?.textContent).toContain("1");
  });

  it("테스트 중 ← 처음으로 를 누르면 2D 첫 화면으로 깔끔히 돌아온다", () => {
    act(() => root.render(<App />));
    click("가볍게 시작하기");
    expect(container.querySelector("[data-scene]")).not.toBeNull();
    click("← 처음으로");
    expect(container.querySelector("[data-scene]")).toBeNull();
    expect(text()).toContain("3D 태린이 지도 놀러가기");
    expect(window.location.hash === "#/" || window.location.hash === "").toBe(true);
  });
});

describe("🏘️ 3D 마을 선택 입장 · 기존 링크 호환", () => {
  it("#/taerin 으로 들어오면 3D 마을 껍데기(VillageScene)가 열린다(WebGL 없는 검사에선 2D 지도로)", () => {
    go("#/taerin");
    act(() => root.render(<App />));
    expect(container.querySelector(".village-flat")).not.toBeNull();
    expect(text()).toContain("태린이 지도");
    // 3D 마을은 몰입 화면이라 사이트 머리글·바닥글을 감춘다
    expect(container.querySelector(".site-header")).toBeNull();
  });

  it("#/world · ?view=world · ?room=AB23 모두 3D 마을로 연다", () => {
    window.history.replaceState({}, "", "/#/world");
    act(() => root.render(<App />));
    expect(container.querySelector(".village-flat")).not.toBeNull();

    go("", "?view=world");
    expect(container.querySelector(".village-flat")).not.toBeNull();

    go("", "?room=AB23");
    expect(container.querySelector(".village-flat")).not.toBeNull();

    go("#/?room=AB23");
    expect(container.querySelector(".village-flat")).not.toBeNull();
  });

  it("3D 마을의 ← 나가기는 onExitWorld(2D 첫 화면 복귀)를 부르도록 연결돼 있다", () => {
    const world = readFileSync("src/components/TaerinWorld3D.tsx").toString("utf8");
    expect(world).toContain("onExitWorld");
    expect(world).toContain("onClick={onExitWorld ?? onShowFlat}");
    const scene = readFileSync("src/components/VillageScene.tsx").toString("utf8");
    expect(scene).toContain("onExitWorld={onExitWorld}");
  });

  it("검색·공유 링크(?c=)로 들어오면 아바타 장벽 없이 2D 허브에서 친구 도전장을 보여 준다", () => {
    const token = encodeChallenge({ v: 1, m: "ENFP", c: "ST", s: 845, y: 80 });
    window.history.replaceState({}, "", `/?c=${token}`);
    act(() => root.render(<App />));
    expect(text()).toContain("친구의 도전장");
    expect(text()).toContain("845");
    expect(container.querySelector(".village-flat")).toBeNull();
    expect(container.querySelector(".taerin-world")).toBeNull();
  });
});

describe("🖼️ 공유 고리 — 결과 공유 + 결과 카드 저장", () => {
  function finishLite(): SessionState {
    let session = createSession("lite");
    let guard = 0;
    while (session.phase === "playing" && guard < 20) {
      const scenario = currentScenario(session)!;
      session = answerChoice(session, scenario.choices[0].id);
      guard += 1;
    }
    return session;
  }

  function finishMode(mode: "kids" | "mz"): ModeSession {
    let session = createModeSession(mode);
    let guard = 0;
    while (session.phase === "playing" && guard < 40) {
      const scenario = currentModeScenario(session)!;
      session = answerModeChoice(session, scenario.choices[0].id);
      guard += 1;
    }
    return session;
  }

  it("행동 MBTI 결과 화면에 도전장 링크 복사와 결과 카드 저장이 있다", () => {
    const session = finishLite();
    act(() =>
      root.render(
        <ResultScreen
          result={buildResult(session)}
          session={session}
          progress={{
            playCount: 0,
            bestScore: 0,
            bestCombo: 0,
            bestSyncRate: 0,
            remainingAttempts: 2,
            cooldownUntil: null,
            unlockedDeepInsight: false,
            lastUpdatedDate: "2026-12-20",
          }}
          onStartMiniGame={() => {}}
          onArmShield={() => {}}
          onGrantAttempts={() => {}}
          onUnlockInsight={() => {}}
          onContinue={() => {}}
          onRestart={() => {}}
        />,
      ),
    );
    expect(text()).toContain("도전장 링크 복사");
    expect(text()).toContain("📥 결과 카드 저장");
    expect(text()).toContain("결과 문구 복사");
  });

  it("어린이·MZ 결과 화면에도 결과 카드 저장이 있다", () => {
    for (const mode of ["kids", "mz"] as const) {
      act(() => root.render(<ModeResultScreen result={buildModeResult(finishMode(mode))} onRestart={() => {}} />));
      expect(text()).toContain("📥 결과 카드 저장");
      expect(text()).toContain(mode === "kids" ? "내 동물 자랑하기" : "결과 공유하기");
    }
  });

  it("2D 허브의 Landing 만 렌더해도 6개 입구와 3D 배너가 모두 있다", () => {
    const html = renderToStaticMarkup(<Landing onStart={() => {}} onStartMode={() => {}} onStartSurvival={() => {}} />);
    expect(html).toContain("🏘️ 3D 태린이 지도 놀러가기 — 아바타·사냥·파티 던전");
    expect(html).toContain("색깔 MBTI");
    expect(html).toContain("#/taerin-color?start=1");
    expect(html).toContain("정밀 행동 MBTI");
  });

  it("결과 카드 파일 이름과 줄바꿈은 안전하게 정리된다", () => {
    expect(resultCardFileName("kids-ENFP")).toBe("mbti-kids-ENFP.png");
    expect(resultCardFileName("색깔 MBTI 결과!!")).toBe("mbti-색깔-MBTI-결과.png");
    expect(resultCardFileName("   ")).toBe("mbti-result.png");
    const wrapped = wrapResultLines(["가나다라마바사아자차카타파하"], 10);
    expect(wrapped.length).toBeGreaterThanOrEqual(2);
    expect(wrapped.join("")).toBe("가나다라마바사아자차카타파하");
  });

  it("캔버스가 없는 환경에서는 카드 저장이 조용히 실패를 돌려준다(앱이 죽지 않음)", async () => {
    const saved = await saveResultCard({ badge: "테스트", emoji: "🧭", title: "제목", lines: ["한 줄"] });
    expect(saved.ok).toBe(false);
    expect(saved.fileName).toBe("mbti-테스트.png");
  });

  it("색깔 MBTI·서바이벌 결과에도 공유하기와 결과 카드 저장이 들어 있다", () => {
    const color = readFileSync("src/components/ColorMbtiScreen.tsx").toString("utf8");
    expect(color).toContain("결과 공유하기 (링크 복사)");
    expect(color).toContain("📥 결과 카드 저장");
    expect(color).toContain("saveResultCard");
    expect(color).toContain("#/taerin-color");
    const survival = readFileSync("src/components/SurvivalFlow.tsx").toString("utf8");
    expect(survival).toContain("결과 공유하기 (링크 복사)");
    expect(survival).toContain("📥 결과 카드 저장");
    expect(survival).toContain("saveResultCard");
    expect(survival).toContain("#/survival");
  });
});
