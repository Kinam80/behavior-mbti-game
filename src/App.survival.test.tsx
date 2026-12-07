// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { SURVIVAL_ITEMS } from "./data/survival/items";

/**
 * 🎒 태린's 서바이벌 MBTI 실제 클릭 흐름.
 *
 * 랜딩 카드 → 지역 → 물건 3개 → 3라운드 서술형 → 결과까지 이어지는지,
 * AI 서버가 죽어 있어도(네트워크 오류) 브라우저 폴백으로 끝까지 가는지 확인합니다.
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

function typeAnswer(value: string) {
  const textarea = container.querySelector<HTMLTextAreaElement>("#survival-answer");
  if (!textarea) throw new Error("서술형 입력창을 찾지 못했습니다");
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
  act(() => {
    setter?.call(textarea, value);
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function submitAndWait(text: string) {
  typeAnswer(text);
  await act(async () => {
    findButton("내 생각 보여주기").click();
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("태린's 서바이벌 MBTI 흐름", () => {
  it("랜딩에서 시작해 3라운드를 넘기고 결과 카드까지 나온다", async () => {
    act(() => root.render(<App />));

    // 입구 카드가 어린이 카드 바로 다음에 있다
    const cards = Array.from(container.querySelectorAll(".picker-card"));
    const kidsIndex = cards.findIndex((card) => card.textContent?.includes("어린이·초등 동물 테스트"));
    const survivalIndex = cards.findIndex((card) => card.textContent?.includes("서바이벌 MBTI"));
    expect(survivalIndex).toBe(kidsIndex + 1);
    expect(container.textContent).toContain("Made by 태린 · 서술형 탈출 게임");

    click("서바이벌 MBTI");

    // 1단계 — 지역
    expect(container.textContent).toContain("어디로");
    click("아마존 정글");

    // 2단계 — 물건 3개 (4번째는 눌리지 않는다)
    expect(container.textContent).toContain("가방을 챙겨요");
    click("연필");
    click("손거울");
    click("덕트테이프");
    const fourth = findButton("고무줄");
    expect(fourth.disabled).toBe(true);
    click("출발!");

    // 3단계 — 3라운드
    for (let roundIndex = 0; roundIndex < 3; roundIndex += 1) {
      expect(container.textContent).toContain("이 물건으로 어떻게 해결할까요?");

      // 물건을 하나 톡 누르고 서술형으로 적는다
      const bag = Array.from(container.querySelectorAll<HTMLButtonElement>(".survival-bag-item"));
      expect(bag.length).toBe(3);
      act(() => bag[0].click());
      await submitAndWait("혼자 조용히 숨었다가 살금살금 빠져나왔어요");

      // AI(없으면 폴백)의 칭찬이 바로 보인다
      expect(container.textContent).toContain("AI 선생님의 칭찬");
      expect(container.textContent).toContain("혼자서도 차분하게");

      if (roundIndex < 2) {
        click("다음 위기로");
      } else {
        click("결과 보러 가기");
      }
    }

    // 4단계 — 결과
    expect(container.textContent).toContain("탐험 완료");
    expect(container.textContent).toContain("내 성향 네 가지");
    expect(container.textContent).toContain("내가 쓴 물건 활용 분석");
    expect(container.textContent).toContain("Made by 태린");
    expect(container.textContent).toContain("먼저 생각하는 늑대");
    // 라운드 3개가 모두 기록된다
    expect(container.querySelectorAll(".survival-round")).toHaveLength(3);

    // 네 축 막대가 모두 채워진다(왼쪽·오른쪽 어느 쪽 승자든 폭 0 이 아니어야 함)
    const fills = Array.from(container.querySelectorAll<HTMLElement>(".survival-axis-fill"));
    expect(fills).toHaveLength(4);
    for (const fill of fills) {
      expect(parseInt(fill.style.width, 10)).toBeGreaterThanOrEqual(6);
      expect(parseInt(fill.style.width, 10)).toBeLessThanOrEqual(50);
    }
  });

  it("물건을 3개 고르기 전에는 출발할 수 없다", () => {
    act(() => root.render(<App />));
    click("서바이벌 MBTI");
    click("북극 얼음섬");

    const start = () => findButton("물건 3개를 골라 주세요");
    expect(start().disabled).toBe(true);
    click("손전등");
    click("스카프");
    expect(start().disabled).toBe(true);
    click("나침반");
    expect(findButton("출발!").disabled).toBe(false);

    // 다시 누르면 선택이 풀린다
    click("손전등");
    expect(findButton("물건 3개를 골라 주세요").disabled).toBe(true);
  });

  it("랜덤 지역으로도 시작할 수 있다", () => {
    act(() => root.render(<App />));
    click("서바이벌 MBTI");
    click("랜덤 지역으로 떠나기");
    expect(container.textContent).toContain("가방을 챙겨요");
    expect(container.querySelectorAll(".survival-item").length).toBe(SURVIVAL_ITEMS.length);
  });
});
