// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import App from "./App";
import { FUNNEL_STAGE_ROWS, TaerinStatsPanel } from "./components/TaerinStatsPanel";
import { presenceSession } from "./lib/taerinPresence";
import {
  FUNNEL_API,
  FUNNEL_SUMMARY_API,
  FunnelAuthError,
  buildFunnelPayload,
  fetchFunnelSummary,
  funnelDevice,
  funnelPath,
  funnelRef,
  isFunnelQa,
  resetFunnelCacheForTest,
  sendFunnelPayload,
  setFunnelSinkForTest,
  trackFunnel,
  type FunnelPayload,
} from "./lib/taerinFunnel";
import { TAERIN_VERSION, TAERIN_VERSION_NOTE } from "./lib/taerinVersion";

vi.mock("./lib/resultCard", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./lib/resultCard")>();
  return {
    ...actual,
    saveResultCard: vi.fn(async (spec: { fileName?: string }) => ({
      ok: true,
      fileName: `mbti-${spec?.fileName ?? "result"}.png`,
    })),
  };
});

/**
 * 📈 v3.18.1 — 방문자 행동 퍼널 로그(hub_view → test_start → test_complete →
 * result_share / result_card_save → world_enter) + 관리자 📊 창의 퍼널 요약 섹션.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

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
  vi.useRealTimers();
  act(() => root.unmount());
  container.remove();
  container = document.createElement("div");
  resetFunnelCacheForTest();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  try {
    delete (window.navigator as unknown as { clipboard?: unknown }).clipboard;
  } catch {
    /* 지우지 못해도 다음 테스트가 다시 정의합니다 */
  }
  Object.defineProperty(document, "referrer", { value: "", configurable: true });
  window.history.replaceState({}, "", "/");
});

function text(): string {
  return container.textContent ?? "";
}

function findButton(label: string): HTMLButtonElement {
  const button = Array.from(container.querySelectorAll("button")).find((item) =>
    item.textContent?.includes(label),
  );
  if (!button) throw new Error(`버튼을 찾지 못했습니다: ${label}`);
  return button;
}

function click(label: string) {
  act(() => findButton(label).click());
}

function go(hash: string, search = "") {
  window.history.replaceState({}, "", `/${search}${hash}`);
  act(() => {
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  });
}

function withUserAgent(ua: string, run: () => void) {
  const original = Object.getOwnPropertyDescriptor(Navigator.prototype, "userAgent");
  Object.defineProperty(window.navigator, "userAgent", { value: ua, configurable: true });
  try {
    run();
  } finally {
    if (original) Object.defineProperty(window.navigator, "userAgent", original);
    else delete (window.navigator as unknown as { userAgent?: string }).userAgent;
  }
}

function installClipboard() {
  Object.defineProperty(window.navigator, "clipboard", {
    value: { writeText: vi.fn(async () => undefined) },
    configurable: true,
  });
}

/* ================================================================== 버전 */
describe("🏷️ v3.18.1 버전", () => {
  it("화면 버전이 v3.18.1 이고 퍼널 6단계·관리자 요약이 적혀 있다", () => {
    expect(TAERIN_VERSION).toBe("v3.18.4");
    expect(TAERIN_VERSION_NOTE).toContain("v3.18.1");
    for (const word of ["hub_view", "test_start", "test_complete", "result_share", "result_card_save", "world_enter"]) {
      expect(TAERIN_VERSION_NOTE).toContain(word);
    }
    expect(TAERIN_VERSION_NOTE).toContain("방문자 행동 퍼널");
    expect(TAERIN_VERSION_NOTE).toContain("집계 자동 제외");
    // 이전 버전 기록도 남아 있다
    expect(TAERIN_VERSION_NOTE).toContain("v3.18.0");
  });
});

/* ================================================================== 보내기 도구 */
describe("📈 퍼널 사건 보내기", () => {
  it("기기는 User-Agent 로 mobile · tablet · desktop 을 가른다", () => {
    withUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Mobile", () => {
      expect(funnelDevice()).toBe("mobile");
    });
    withUserAgent("Mozilla/5.0 (iPad; CPU OS 18_0)", () => {
      expect(funnelDevice()).toBe("tablet");
    });
    withUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64)", () => {
      expect(funnelDevice()).toBe("desktop");
    });
  });

  it("유입 경로 — ?c= 공유 · ?room= 초대 · ?utm_source · 다른 사이트 referrer · 직접", () => {
    resetFunnelCacheForTest();
    window.history.replaceState({}, "", "/?c=abc123");
    expect(funnelRef()).toBe("share");

    resetFunnelCacheForTest();
    window.history.replaceState({}, "", "/#/?room=AB23");
    expect(funnelRef()).toBe("room");

    resetFunnelCacheForTest();
    window.history.replaceState({}, "", "/?utm_source=naver_blog");
    expect(funnelRef()).toBe("utm_naver_blog");

    resetFunnelCacheForTest();
    window.history.replaceState({}, "", "/");
    Object.defineProperty(document, "referrer", {
      value: "https://m.search.naver.com/search.naver?query=mbti",
      configurable: true,
    });
    expect(funnelRef()).toBe("ref_m.search.naver.com");

    resetFunnelCacheForTest();
    Object.defineProperty(document, "referrer", { value: "", configurable: true });
    expect(funnelRef()).toBe("direct");
    window.history.replaceState({}, "", "/");
  });

  it("화면 경로는 물음표 뒤를 버린다", () => {
    window.history.replaceState({}, "", "/#/taerin-color?start=1");
    expect(funnelPath()).toBe("/#/taerin-color");
    window.history.replaceState({}, "", "/");
    expect(funnelPath()).toBe("/");
  });

  it("점검(?qa=1)·관리자 접속은 qa=true 로 표시한다", () => {
    expect(isFunnelQa()).toBe(false);
    window.history.replaceState({}, "", "/?qa=1");
    expect(isFunnelQa()).toBe(true);
    window.history.replaceState({}, "", "/");
    window.localStorage.setItem("taerin:admin:console", "1");
    expect(isFunnelQa()).toBe(true);
    window.localStorage.setItem("taerin:admin:console", "0");
    window.localStorage.setItem("taerin:avatar:admin", "1");
    expect(isFunnelQa()).toBe(true);
  });

  it("보내는 모양 — event · mode · device · ref · session_id · path · vid · qa", () => {
    window.history.replaceState({}, "", "/#/kids?c=sharetoken");
    const payload = buildFunnelPayload("test_start", "kids");
    expect(payload).toEqual({
      event: "test_start",
      mode: "kids",
      device: "desktop",
      ref: "share",
      session_id: presenceSession().id,
      path: "/#/kids",
      vid: expect.stringMatching(/^[a-z0-9]{16,32}$/),
      qa: false,
    });
    window.history.replaceState({}, "", "/");
  });

  it("fetch keepalive · text/plain 으로 POST 하고, 실패해도 던지지 않는다", async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ ok: true, qa: false, counted: true }));
    vi.stubGlobal("fetch", fetchMock);
    const payload = buildFunnelPayload("world_enter")!;
    await expect(sendFunnelPayload(payload)).resolves.toBe(true);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(FUNNEL_API);
    expect(url).toContain("/api/taerin/funnel");
    expect(init.method).toBe("POST");
    expect(init.keepalive).toBe(true);
    expect((init.headers as Record<string, string>)["Content-Type"]).toContain("text/plain");
    expect(JSON.parse(String(init.body))).toEqual(payload);

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("offline");
      }),
    );
    await expect(sendFunnelPayload(payload)).resolves.toBe(false);
  });

  it("받침을 꽂으면 받은 사건을 모으고, hub_view 는 once 로 한 번만 보낸다", () => {
    const received: FunnelPayload[] = [];
    setFunnelSinkForTest((payload) => received.push(payload));
    trackFunnel("hub_view", { once: true });
    trackFunnel("hub_view", { once: true });
    trackFunnel("test_start", { mode: "light" });
    expect(received.map((item) => `${item.event}:${item.mode}`)).toEqual(["hub_view:", "test_start:light"]);
    expect(received[0].session_id).toBe(presenceSession().id);
  });

  it("테스트(vitest)에서는 받침이 없으면 실제 서버를 부르지 않는다", async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    trackFunnel("hub_view");
    await Promise.resolve();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("관리자 요약은 X-Admin-Pass 로 읽고, 401/403 이면 FunnelAuthError", async () => {
    const body = {
      ok: true,
      today: "2026-12-20",
      days: 7,
      excluded_qa: 3,
      windows: {
        today: {
          sessions: 12,
          events: 30,
          stages: { hub_view: 12, test_start: 8 },
          stage_events: { hub_view: 12, test_start: 8 },
          rates: { hub_to_start: 66.7 },
          modes: { light: { start: 4, complete: 3, share: 1, card_save: 1, complete_rate: 75 } },
          devices: { mobile: 8, desktop: 4, other: 0, mobile_pct: 66.7 },
          refs: { direct: 7, share: 5 },
          channels: { direct: 7, share: 5 },
          share_pct: 41.7,
        },
        week: { sessions: 80, events: 200 },
        all: { sessions: 300, events: 900 },
      },
    };
    const fetchMock = vi.fn(async () => jsonResponse(body));
    vi.stubGlobal("fetch", fetchMock);
    const summary = await fetchFunnelSummary("123");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain(FUNNEL_SUMMARY_API);
    expect(url).toContain("/api/taerin/funnel-summary");
    expect((init.headers as Record<string, string>)["X-Admin-Pass"]).toBe("123");
    expect(summary.today).toBe("2026-12-20");
    expect(summary.excludedQa).toBe(3);
    expect(summary.windows.today.stages.hub_view).toBe(12);
    expect(summary.windows.today.rates.hub_to_start).toBe(66.7);
    expect(summary.windows.today.modes.light.complete_rate).toBe(75);
    expect(summary.windows.today.devices.mobile_pct).toBe(66.7);
    expect(summary.windows.today.channels.direct).toBe(7);
    expect(summary.windows.week.sessions).toBe(80);
    expect(summary.windows.all.events).toBe(900);

    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ detail: "관리자만" }, 403)));
    await expect(fetchFunnelSummary("nope")).rejects.toBeInstanceOf(FunnelAuthError);
  });
});

/* ================================================================== App 흐름 */
describe("📈 App 흐름 — 2D 허브 → 라이트 → 결과 → 3D 마을", () => {
  it("hub_view → test_start → test_complete → result_share → result_card_save → world_enter 가 차례로 쌓인다", async () => {
    vi.useFakeTimers();
    const events: FunnelPayload[] = [];
    setFunnelSinkForTest((payload) => events.push(payload));
    installClipboard();

    act(() => root.render(<App />));
    expect(events.map((item) => item.event)).toEqual(["hub_view"]);
    expect(events[0]).toMatchObject({ mode: "", ref: "direct", path: "/", qa: false });

    click("가볍게 시작하기");
    expect(events[events.length - 1]).toMatchObject({ event: "test_start", mode: "light" });

    // 8문항을 차례로 고른다 (선택 후 700ms 피드백)
    for (let round = 0; round < 8; round += 1) {
      const choice = container.querySelector<HTMLButtonElement>(".choice");
      expect(choice).not.toBeNull();
      act(() => choice!.click());
      act(() => {
        vi.advanceTimersByTime(800);
      });
    }
    expect(events.filter((item) => item.event === "test_complete")).toHaveLength(1);
    expect(events[events.length - 1]).toMatchObject({ event: "test_complete", mode: "light" });

    // 결과 화면 — 결과 문구 복사 → result_share
    click("결과 문구 복사");
    await act(async () => {
      await Promise.resolve();
    });
    expect(events[events.length - 1]).toMatchObject({ event: "result_share", mode: "light" });

    // 결과 카드 저장(성공) → result_card_save
    click("📥 결과 카드 저장");
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(events[events.length - 1]).toMatchObject({ event: "result_card_save", mode: "light" });

    // 처음으로 → 2D 허브 (hub_view 는 세션당 한 번이라 또 세지 않는다)
    click("처음부터");
    expect(events.filter((item) => item.event === "hub_view")).toHaveLength(1);

    // 3D 마을로 들어가면 world_enter
    go("#/taerin");
    expect(events[events.length - 1]).toMatchObject({ event: "world_enter", path: "/#/taerin" });
    expect(events.filter((item) => item.event === "world_enter")).toHaveLength(1);
  });

  it("어린이 테스트도 시작·완료를 mode=kids 로 남긴다", () => {
    vi.useFakeTimers();
    const events: FunnelPayload[] = [];
    setFunnelSinkForTest((payload) => events.push(payload));

    act(() => root.render(<App />));
    click("동물 친구 만나러 가기");
    expect(events[events.length - 1]).toMatchObject({ event: "test_start", mode: "kids" });

    for (let round = 0; round < 10; round += 1) {
      const choice = container.querySelector<HTMLButtonElement>(".choice");
      expect(choice).not.toBeNull();
      act(() => choice!.click());
      act(() => {
        vi.advanceTimersByTime(800);
      });
    }
    expect(events.filter((item) => item.event === "test_complete")).toHaveLength(1);
    expect(events[events.length - 1]).toMatchObject({ event: "test_complete", mode: "kids" });
  });

  it("색깔 MBTI 는 1라운드에서 test_start(color), 결과에서 test_complete(color)", () => {
    vi.useFakeTimers();
    const events: FunnelPayload[] = [];
    setFunnelSinkForTest((payload) => events.push(payload));

    go("#/taerin-color?start=1");
    act(() => root.render(<App />));
    const start = events.find((item) => item.event === "test_start");
    expect(start).toMatchObject({ event: "test_start", mode: "color" });

    for (let round = 0; round < 4; round += 1) {
      const tile = container.querySelector<HTMLButtonElement>(".color-tile");
      expect(tile).not.toBeNull();
      act(() => tile!.click());
      act(() => {
        vi.advanceTimersByTime(400);
      });
    }
    expect(events.filter((item) => item.event === "test_complete")).toHaveLength(1);
    expect(events[events.length - 1]).toMatchObject({ event: "test_complete", mode: "color" });
    expect(events.filter((item) => item.event === "test_start" && item.mode === "color")).toHaveLength(1);
  });

  it("서바이벌은 지역·물건을 고르고 출발할 때 시작, 결과가 나오면 완료로 남긴다", () => {
    const survival = readFileSync("src/components/SurvivalFlow.tsx").toString("utf8");
    expect(survival).toContain('trackFunnel("test_start", { mode: "survival" })');
    expect(survival).toContain('trackFunnel("test_complete", { mode: "survival" })');
    expect(survival).toContain('trackFunnel("result_share", { mode: "survival" })');
    expect(survival).toContain('trackFunnel("result_card_save", { mode: "survival" })');
    // 심층 이어하기 · 색깔 · 어린이/MZ · 결과 화면도 같은 이름으로 부른다
    const app = readFileSync("src/App.tsx").toString("utf8");
    expect(app).toContain('trackFunnel("hub_view", { once: true })');
    expect(app).toContain('trackFunnel("world_enter")');
    expect(app).toContain('trackFunnel("test_start", { mode: mode === "lite" ? "light" : "deep" })');
    expect(app).toContain('trackFunnel("test_start", { mode: "deep" })');
    expect(app).toContain('trackFunnel("test_complete", { mode: session.mode === "lite" ? "light" : "deep" })');
    const result = readFileSync("src/components/ResultScreen.tsx").toString("utf8");
    expect(result).toContain('trackFunnel("result_share"');
    expect(result).toContain('trackFunnel("result_card_save"');
    const modeResult = readFileSync("src/components/ModeResultScreen.tsx").toString("utf8");
    expect(modeResult).toContain('trackFunnel("result_share", { mode: result.mode })');
    expect(modeResult).toContain('trackFunnel("result_card_save", { mode: result.mode })');
  });
});

/* ================================================================== 관리자 📊 창 */
describe("📊 관리자 방문자 통계 창 — 방문자 행동 퍼널 (오늘 / 7일)", () => {
  const PRESENCE_BODY = {
    ok: true,
    scope: "admin",
    concurrent: 2,
    today_visitors: 5,
    today_pageviews: 9,
    today_pages: [{ page: "world", hits: 4 }],
    daily: [{ day: "2026-12-20", visitors: 5, pageviews: 9 }],
    avatars: 3,
    active_rooms: 0,
    rooms: { lounge: 0, world: 0, total: 0 },
    window_sec: 90,
  };

  const windowBlock = (scale: number) => ({
    sessions: 12 * scale,
    events: 30 * scale,
    stages: {
      hub_view: 12 * scale,
      test_start: 8 * scale,
      test_complete: 5 * scale,
      result_share: 1 * scale,
      result_card_save: 1 * scale,
      world_enter: 2 * scale,
    },
    stage_events: {
      hub_view: 12 * scale,
      test_start: 8 * scale,
      test_complete: 5 * scale,
      result_share: 1 * scale,
      result_card_save: 1 * scale,
      world_enter: 2 * scale,
    },
    rates: {
      hub_to_start: 66.7,
      start_to_complete: 62.5,
      complete_to_share: 20,
      complete_to_card: 20,
      hub_to_world: 16.7,
    },
    modes: {
      light: { start: 4 * scale, complete: 3 * scale, share: 1, card_save: 1, complete_rate: 75 },
      deep: { start: 2 * scale, complete: 1 * scale, share: 0, card_save: 0, complete_rate: 50 },
      kids: { start: 0, complete: 0, share: 0, card_save: 0, complete_rate: 0 },
      mz: { start: 0, complete: 0, share: 0, card_save: 0, complete_rate: 0 },
      color: { start: 1 * scale, complete: 1 * scale, share: 0, card_save: 0, complete_rate: 100 },
      survival: { start: 0, complete: 0, share: 0, card_save: 0, complete_rate: 0 },
    },
    devices: { mobile: 8 * scale, desktop: 4 * scale, other: 0, mobile_pct: 66.7 },
    refs: { direct: 7 * scale, share: 5 * scale },
    channels: { direct: 7 * scale, share: 3 * scale, naver: 2 * scale },
    share_pct: 41.7,
  });

  const FUNNEL_BODY = {
    ok: true,
    scope: "admin",
    today: "2026-12-20",
    days: 7,
    excluded_qa: 4,
    windows: { today: windowBlock(1), week: windowBlock(5), all: windowBlock(20) },
  };

  it("단계별 오늘·7일 전환 수, 모드별 시작→완료, 모바일·공유 유입 비율을 그린다", async () => {
    window.localStorage.setItem("taerin:avatar:key", "123");
    const fetchMock = vi.fn(async (url: unknown, _init?: unknown) => {
      const target = String(url);
      if (target.includes("/api/taerin/presence/stats")) return jsonResponse(PRESENCE_BODY);
      if (target.includes("/api/taerin/funnel-summary")) return jsonResponse(FUNNEL_BODY);
      return jsonResponse({ ok: true });
    });
    vi.stubGlobal("fetch", fetchMock);

    await act(async () => {
      root.render(<TaerinStatsPanel onClose={() => undefined} />);
    });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    const funnelCall = fetchMock.mock.calls.find((call) => String(call[0]).includes("/api/taerin/funnel-summary"));
    expect(funnelCall).toBeTruthy();
    const funnelInit = funnelCall![1] as unknown as RequestInit;
    expect(funnelInit.headers as Record<string, string>).toMatchObject({
      "X-Admin-Pass": "123",
    });

    const body = text();
    expect(body).toContain("방문자 행동 퍼널");
    expect(body).toContain("오늘 / 최근 7일");
    for (const row of FUNNEL_STAGE_ROWS) expect(body).toContain(row.label);
    expect(body).toContain("60명"); // 7일 hub_view = 12 × 5
    expect(body).toContain("25명"); // 7일 test_complete = 5 × 5
    expect(body).toContain("66.7%");
    expect(body).toContain("62.5%");
    expect(body).toContain("방문자 행동 퍼널");
    expect(body).toContain("행동 MBTI");
    expect(body).toContain("20 → 15");
    expect(body).toContain("75%");
    expect(body).toContain("모바일 66.7%");
    expect(body).toContain("공유·초대 링크 유입 41.7%");
    expect(body).toContain("네이버");
    expect(body).toContain("제외 4건");
    expect(container.querySelectorAll(".taerin-funnel-table tbody tr")).toHaveLength(6);
    expect(container.querySelectorAll(".taerin-funnel-modes li")).toHaveLength(6);
  });

  it("퍼널 통계를 못 읽어도 접속 현황 창은 그대로 보여 준다", async () => {
    window.localStorage.setItem("taerin:avatar:key", "123");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: unknown) => {
        if (String(url).includes("/api/taerin/presence/stats")) return jsonResponse(PRESENCE_BODY);
        return jsonResponse({ detail: "서버 오류" }, 500);
      }),
    );
    await act(async () => {
      root.render(<TaerinStatsPanel onClose={() => undefined} />);
    });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    const body = text();
    expect(body).toContain("오늘 방문자");
    expect(body).toContain("퍼널 통계를 읽지 못했어요");
  });
});
