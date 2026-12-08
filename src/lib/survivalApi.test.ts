import { describe, expect, it, vi } from "vitest";
import { resolveItems } from "../data/survival/items";
import { analyseSessionLocally } from "../engine/survival";
import type { SurvivalRound } from "../types/survival";
import { SURVIVAL_SESSION_URL, requestSurvivalAnalysis } from "./survivalApi";

const ITEMS = resolveItems(["mirror", "duct-tape", "jelly"]);

const ROUNDS: SurvivalRound[] = [
  {
    situation: { id: "am-01", map: "amazon", text: "배고픈 악어가 뗏목 옆으로 다가와요!", hints: ["힌트1", "힌트2"] },
    usedItems: [ITEMS[0]],
    freeText: "친구랑 같이 손거울로 햇빛을 반사했어요",
  },
  {
    situation: { id: "am-12", map: "amazon", text: "뗏목에 구멍이 생겼어요!", hints: ["힌트1", "힌트2"] },
    usedItems: [ITEMS[1]],
    freeText: "덕트테이프로 구멍을 막았어요",
  },
  {
    situation: { id: "am-07", map: "amazon", text: "안개가 짙게 꼈어요!", hints: ["힌트1", "힌트2"] },
    usedItems: [ITEMS[2]],
    freeText: "젤리를 먹고 힘을 냈어요",
  },
];

const INPUT = {
  mapName: "아마존 정글",
  selectedItems: ITEMS,
  rounds: ROUNDS.map((round, index) => ({
    round: index + 1,
    situation: round.situation.text,
    usedItems: round.usedItems,
    freeText: round.freeText,
  })),
};
const FALLBACK = analyseSessionLocally(ROUNDS, ITEMS);

function jsonResponse(body: unknown, ok = true, status = 200): Response {
  return {
    ok,
    status,
    json: async () => body,
  } as unknown as Response;
}

describe("서바이벌 종합 채점 API", () => {
  it("기본 주소는 api.hancum.com 의 evaluate-session 이다", () => {
    expect(SURVIVAL_SESSION_URL).toBe("https://api.hancum.com/api/mbti-survival/evaluate-session");
  });

  it("세 라운드와 물건을 서버 형식으로 한 번에 보낸다", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ axes: { E_I: 2 }, summary: "서버 종합" }));
    const result = await requestSurvivalAnalysis(INPUT, FALLBACK, { fetchImpl: fetchImpl as unknown as typeof fetch });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(SURVIVAL_SESSION_URL);
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      map_name: "아마존 정글",
      selected_items: ["손거울", "덕트테이프", "딸기 젤리"],
      rounds: [
        {
          round: 1,
          situation: "배고픈 악어가 뗏목 옆으로 다가와요!",
          used_items: ["손거울"],
          free_text: "친구랑 같이 손거울로 햇빛을 반사했어요",
        },
        {
          round: 2,
          situation: "뗏목에 구멍이 생겼어요!",
          used_items: ["덕트테이프"],
          free_text: "덕트테이프로 구멍을 막았어요",
        },
        {
          round: 3,
          situation: "안개가 짙게 꼈어요!",
          used_items: ["딸기 젤리"],
          free_text: "젤리를 먹고 힘을 냈어요",
        },
      ],
    });
    expect(result.axes.E_I).toBe(2);
    expect(result.summary).toBe("서버 종합");
    // 서버가 안 준 항목은 브라우저 폴백 문장으로 채운다.
    expect(result.improvements).toBe(FALLBACK.improvements);
  });

  it("오류 응답이면 폴백 분석을 그대로 (화면은 계속 진행)", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ detail: "boom" }, false, 500));
    const result = await requestSurvivalAnalysis(INPUT, FALLBACK, { fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(result).toBe(FALLBACK);
  });

  it("축도 요약도 없는 응답은 무효로 본다", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ detail: "nope" }));
    const result = await requestSurvivalAnalysis(INPUT, FALLBACK, { fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(result).toBe(FALLBACK);
  });

  it("네트워크 오류·JSON 오류에도 throw 하지 않는다", async () => {
    const boom = vi.fn(async () => {
      throw new Error("network");
    });
    expect(await requestSurvivalAnalysis(INPUT, FALLBACK, { fetchImpl: boom as unknown as typeof fetch })).toBe(FALLBACK);

    const badJson = vi.fn(
      async () =>
        ({
          ok: true,
          status: 200,
          json: async () => {
            throw new Error("bad");
          },
        }) as unknown as Response,
    );
    expect(await requestSurvivalAnalysis(INPUT, FALLBACK, { fetchImpl: badJson as unknown as typeof fetch })).toBe(FALLBACK);
  });

  it("시간이 넘으면 중단하고 폴백을 돌려준다", async () => {
    const hang = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
        }),
    );
    const started = Date.now();
    const result = await requestSurvivalAnalysis(INPUT, FALLBACK, {
      fetchImpl: hang as unknown as typeof fetch,
      timeoutMs: 30,
    });
    expect(result).toBe(FALLBACK);
    expect(Date.now() - started).toBeLessThan(2000);
  });
});
