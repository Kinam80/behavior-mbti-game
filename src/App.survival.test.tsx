// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { SURVIVAL_ITEMS } from "./data/survival/items";

/**
 * 🎒 서바이벌 행동 MBTI 실제 클릭 흐름 (v2).
 *
 * 랜딩 카드 → 지역 → 물건 3개 → 3라운드 서술형(중간 평가 없이 연속) → 종합 분석 → 결과.
 * 1·2라운드에서는 서버를 부르지 않고, 3라운드에서 한 번만 부른 뒤 결과 카드에
 * 종합 풀이·축별 근거·아쉬운 점/보완할 점/바라는 점·물건 활용 분석이 나오는지 봅니다.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

function jsonResponse(body: unknown): Response {
  return { ok: true, status: 200, json: async () => body } as unknown as Response;
}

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

async function tapFirstBagItem() {
  const bag = Array.from(container.querySelectorAll<HTMLButtonElement>(".survival-bag-item"));
  expect(bag.length).toBe(3);
  act(() => bag[0].click());
}

/** 라운드 하나를 적고 제출한다. 3라운드면 종합 분석 응답까지 기다린다. */
async function finishRound(answer: string, last = false) {
  typeAnswer(answer);
  await tapFirstBagItem();
  await act(async () => {
    findButton(last ? "3가지 답으로 결과 보기" : "다음 위기로").click();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

async function startAmazonRun() {
  act(() => root.render(<App />));
  click("서바이벌 행동 MBTI");
  click("아마존 정글");
  click("연필");
  click("손거울");
  click("덕트테이프");
  click("출발!");
}

describe("서바이벌 행동 MBTI v2 흐름", () => {
  it("랜딩에서 시작해 3라운드를 끊김 없이 넘기고 종합 결과까지 나온다", async () => {
    act(() => root.render(<App />));

    // 입구 카드가 어린이 카드 바로 다음에 있다
    const cards = Array.from(container.querySelectorAll(".picker-card"));
    const kidsIndex = cards.findIndex((card) => card.textContent?.includes("어린이·초등 동물 테스트"));
    const survivalIndex = cards.findIndex((card) => card.textContent?.includes("서바이벌 행동 MBTI"));
    expect(survivalIndex).toBe(kidsIndex + 1);
    expect(container.textContent).toContain("물건 3개 · 서술형 탈출 게임");

    click("서바이벌 행동 MBTI");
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

    const fetchMock = vi.mocked(globalThis.fetch);

    // 1라운드 — 제출하면 중간 칭찬 화면 없이 바로 2라운드로
    await finishRound("혼자 조용히 숨었다가 살금살금 빠져나왔어요");
    expect(container.textContent).not.toContain("AI 선생님의 칭찬");
    expect(container.textContent).toContain("2 / 3");

    // 2라운드 — 여전히 서버를 부르지 않는다
    await finishRound("먼저 숨을 곳을 찾아서 조용히 기다렸어요");
    expect(container.textContent).not.toContain("AI 선생님의 칭찬");
    expect(container.textContent).toContain("3 / 3");
    expect(fetchMock).not.toHaveBeenCalled();

    // 3라운드 — 여기서 한 번만 종합 채점(오프라인이면 브라우저 규칙 분석)
    await finishRound("손전등으로 앞을 비추면서 천천히 걸었어요", true);

    // 4단계 — 결과
    expect(container.textContent).toContain("탐험 완료");
    expect(container.textContent).toContain("내 성향 네 가지");
    expect(container.textContent).toContain("아쉬운 점 · 보완할 점 · 바라는 점");
    expect(container.textContent).toContain("아쉬운 점");
    expect(container.textContent).toContain("보완할 점");
    expect(container.textContent).toContain("바라는 점");
    expect(container.textContent).toContain("물건 활용 분석");
    expect(container.textContent).toContain("3라운드 서술형");
    expect(container.textContent).toContain("먼저 생각하는 늑대");
    expect(container.textContent).not.toContain("AI 선생님의 칭찬");

    // 세 라운드가 모두 기록되고, 네 축마다 실제 행동 근거가 붙는다
    expect(container.querySelectorAll(".survival-round")).toHaveLength(3);
    const evidences = Array.from(container.querySelectorAll<HTMLElement>(".survival-axis-evidence"));
    expect(evidences).toHaveLength(4);
    for (const evidence of evidences) {
      expect((evidence.textContent ?? "").trim().length).toBeGreaterThan(10);
    }

    // 네 축 막대가 모두 채워진다
    const fills = Array.from(container.querySelectorAll<HTMLElement>(".survival-axis-fill"));
    expect(fills).toHaveLength(4);
    for (const fill of fills) {
      expect(parseInt(fill.style.width, 10)).toBeGreaterThanOrEqual(6);
      expect(parseInt(fill.style.width, 10)).toBeLessThanOrEqual(50);
    }

    // 종합 채점은 3라운드를 마친 뒤 정확히 한 번
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain("/api/mbti-survival/evaluate-session");
  });

  it("3라운드 제출 뒤에는 종합 분석 로딩이 보이고, 서버 분석을 그대로 쓴다", async () => {
    let resolveFetch: ((value: Response) => void) | null = null;
    vi.stubGlobal(
      "fetch",
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            resolveFetch = resolve;
          }),
      ),
    );

    await startAmazonRun();
    await finishRound("혼자 조용히 숨었어요");
    await finishRound("먼저 준비하고 조용히 움직였어요");

    typeAnswer("손전등으로 앞을 비추었어요");
    await tapFirstBagItem();
    const submitLast = findButton("3가지 답으로 결과 보기");
    await act(async () => {
      // 아이가 두 번 빠르게 눌러도 종합 채점은 한 번만
      submitLast.click();
      submitLast.click();
      await Promise.resolve();
    });
    expect(vi.mocked(globalThis.fetch)).toHaveBeenCalledTimes(1);

    // 로딩 화면
    expect(container.textContent).toContain("3가지 위기 대처를 모아 종합 분석하고 있어요");
    expect(container.textContent).toContain("1·2·3라운드 답변 읽기");

    await act(async () => {
      resolveFetch?.(
        jsonResponse({
          axes: { E_I: 2, S_N: 1, T_F: -1, J_P: 1 },
          summary: "세 라운드에서 혼자 조용히 움직이는 방식을 먼저 골랐어요.",
          axis_evidence: {
            E_I: "1라운드에서 혼자 숨었다고 썼어요.",
            S_N: "3라운드에서 손전등을 원래 용도로 썼어요.",
            T_F: "2라운드에서 먼저 준비했다고 했어요.",
            J_P: "2라운드에서 순서를 정했다고 했어요.",
          },
          weaknesses: "다친 사람이 없는지 확인하는 말은 없었어요.",
          improvements: "다음에는 친구에게 먼저 알려 보세요.",
          expectations: "혼자 오래 집중하는 문제에서 강해요.",
          item_review: "손거울은 쓰지 않고 손전등만 썼어요.",
          source: "gemini",
          model: "gemini:gemini-2.5-flash",
        }),
      );
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(container.textContent).toContain("세 라운드에서 혼자 조용히 움직이는 방식을 먼저 골랐어요.");
    expect(container.textContent).toContain("1라운드에서 혼자 숨었다고 썼어요.");
    expect(container.textContent).toContain("다친 사람이 없는지 확인하는 말은 없었어요.");
    expect(container.textContent).toContain("다음에는 친구에게 먼저 알려 보세요.");
    expect(container.textContent).toContain("혼자 오래 집중하는 문제에서 강해요.");
    expect(container.textContent).toContain("손거울은 쓰지 않고 손전등만 썼어요.");
  });

  it("물건을 3개 고르기 전에는 출발할 수 없다", () => {
    act(() => root.render(<App />));
    click("서바이벌 행동 MBTI");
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
    click("서바이벌 행동 MBTI");
    click("랜덤 지역으로 떠나기");
    expect(container.textContent).toContain("가방을 챙겨요");
    expect(container.querySelectorAll(".survival-item").length).toBe(SURVIVAL_ITEMS.length);
  });
});
