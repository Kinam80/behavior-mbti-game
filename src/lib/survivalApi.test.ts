import { describe, expect, it, vi } from "vitest";
import { SURVIVAL_EVALUATE_URL, requestSurvivalEvaluation } from "./survivalApi";

const INPUT = {
  mapName: "아마존 정글",
  situation: "배고픈 악어가 뗏목 옆으로 다가와요!",
  selectedItems: ["손거울", "덕트테이프", "딸기 젤리"],
  freeText: "손거울로 햇빛을 반사했어요",
  round: 1,
};

function jsonResponse(body: unknown, ok = true, status = 200): Response {
  return {
    ok,
    status,
    json: async () => body,
  } as unknown as Response;
}

describe("서바이벌 채점 API", () => {
  it("기본 주소는 api.hancum.com 이다", () => {
    expect(SURVIVAL_EVALUATE_URL).toBe("https://api.hancum.com/api/mbti-survival/evaluate");
  });

  it("서버 형식(map_name·free_text)으로 보낸다", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ axes: { E_I: 2 }, reason: "멋져요", used_items: ["손거울"] }));
    const result = await requestSurvivalEvaluation(INPUT, { fetchImpl: fetchImpl as unknown as typeof fetch });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(SURVIVAL_EVALUATE_URL);
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      map_name: "아마존 정글",
      situation: "배고픈 악어가 뗏목 옆으로 다가와요!",
      selected_items: ["손거울", "덕트테이프", "딸기 젤리"],
      free_text: "손거울로 햇빛을 반사했어요",
      round: 1,
    });
    expect(result?.axes.E_I).toBe(2);
    expect(result?.reason).toBe("멋져요");
  });

  it("오류 응답이면 null (화면은 폴백으로 진행)", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ detail: "boom" }, false, 500));
    expect(await requestSurvivalEvaluation(INPUT, { fetchImpl: fetchImpl as unknown as typeof fetch })).toBeNull();
  });

  it("축이 없는 응답은 무효로 본다", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ detail: "nope" }));
    expect(await requestSurvivalEvaluation(INPUT, { fetchImpl: fetchImpl as unknown as typeof fetch })).toBeNull();
  });

  it("네트워크 오류·JSON 오류에도 throw 하지 않는다", async () => {
    const boom = vi.fn(async () => {
      throw new Error("network");
    });
    expect(await requestSurvivalEvaluation(INPUT, { fetchImpl: boom as unknown as typeof fetch })).toBeNull();

    const badJson = vi.fn(async () => ({ ok: true, status: 200, json: async () => { throw new Error("bad"); } }) as unknown as Response);
    expect(await requestSurvivalEvaluation(INPUT, { fetchImpl: badJson as unknown as typeof fetch })).toBeNull();
  });

  it("시간이 넘으면 중단하고 null 을 돌려준다", async () => {
    const hang = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
        }),
    );
    const started = Date.now();
    const result = await requestSurvivalEvaluation(INPUT, {
      fetchImpl: hang as unknown as typeof fetch,
      timeoutMs: 30,
    });
    expect(result).toBeNull();
    expect(Date.now() - started).toBeLessThan(2000);
  });
});
