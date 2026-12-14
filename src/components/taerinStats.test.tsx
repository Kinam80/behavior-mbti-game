// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TaerinStatsPanel } from "./TaerinStatsPanel";
import {
  PING_INTERVAL_MS,
  PRESENCE_STORAGE_KEY,
  fetchPresenceStats,
  presenceSession,
  sendPresencePing,
} from "../lib/taerinPresence";

/**
 * 📊 방문자 통계 창 — 관리자만 열리고, 숫자를 읽어 막대·목록으로 그린다.
 * 서버는 가짜 fetch 로 대신합니다(진짜 api.hancum.com 은 부르지 않음).
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const STATS_BODY = {
  ok: true,
  scope: "admin",
  concurrent: 3,
  today_visitors: 12,
  today_pageviews: 41,
  today_pages: [
    { page: "world", hits: 20 },
    { page: "taerin-school", hits: 9 },
  ],
  daily: [
    { day: "2026-12-06", visitors: 4, pageviews: 8 },
    { day: "2026-12-07", visitors: 6, pageviews: 11 },
    { day: "2026-12-08", visitors: 2, pageviews: 3 },
    { day: "2026-12-09", visitors: 8, pageviews: 15 },
    { day: "2026-12-10", visitors: 5, pageviews: 9 },
    { day: "2026-12-11", visitors: 10, pageviews: 22 },
    { day: "2026-12-12", visitors: 12, pageviews: 41 },
  ],
  avatars: 27,
  active_rooms: 2,
  rooms: { lounge: 1, world: 1, total: 2 },
  window_sec: 90,
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function renderPanel() {
  await act(async () => {
    root.render(<TaerinStatsPanel onClose={() => undefined} />);
  });
  await act(async () => {
    await Promise.resolve();
  });
}

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

describe("📊 방문자 통계 창", () => {
  it("관리자 키가 없으면 서버를 부르지 않고 '관리자만' 안내를 보여 준다", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await renderPanel();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(container.textContent).toContain("관리자");
  });

  it("관리자 키로 숫자를 읽어 지금 접속·오늘 방문자·조회수를 보여 준다", async () => {
    window.localStorage.setItem("taerin:avatar:key", "123");
    const fetchMock = vi.fn(async (_url?: unknown, _init?: unknown) => jsonResponse(STATS_BODY));
    vi.stubGlobal("fetch", fetchMock);
    await renderPanel();

    const url = String(fetchMock.mock.calls[0]?.[0]);
    expect(url).toContain("/api/taerin/presence/stats");
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect((init.headers as Record<string, string>)["X-Admin-Pass"]).toBe("123");

    const text = container.textContent ?? "";
    expect(text).toContain("지금 접속 중");
    expect(text).toContain("3");
    expect(text).toContain("12");
    expect(text).toContain("41");
    expect(text).toContain("누적 아바타");
    expect(text).toContain("27명");
    expect(text).toContain("활성 초대 방");
    expect(text).toContain("3D 마을");
    expect(text).toContain("학교");
    expect(container.querySelectorAll(".taerin-stats-chart li")).toHaveLength(7);
    expect(container.querySelector(".taerin-stats-chart li.is-today")).not.toBeNull();
  });

  it("403 이면 '관리자만 볼 수 있어요' 를 보여 준다", async () => {
    window.localStorage.setItem("taerin:avatar:key", "내키");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ detail: "관리자만 볼 수 있는 통계예요." }, 403)),
    );
    await renderPanel();
    expect(container.textContent).toContain("관리자만 볼 수 있어요");
  });

  it("닫기 단추를 누르면 onClose 를 부른다", async () => {
    window.localStorage.setItem("taerin:avatar:key", "123");
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(STATS_BODY)));
    const onClose = vi.fn();
    await act(async () => {
      root.render(<TaerinStatsPanel onClose={onClose} />);
    });
    await act(async () => {
      await Promise.resolve();
    });
    const close = container.querySelector<HTMLButtonElement>('[aria-label="통계 창 닫기"]');
    expect(close).not.toBeNull();
    act(() => close?.click());
    expect(onClose).toHaveBeenCalled();
  });
});

describe("접속 현황 보내기", () => {
  it("ping 주기는 35초 — 서버의 90초 창 안에 두 번 들어간다", () => {
    expect(PING_INTERVAL_MS).toBe(35_000);
    expect(PING_INTERVAL_MS * 2).toBeLessThan(90_000);
  });

  it("세션 id 는 같은 날 그대로, 날이 바뀌면 새로 만든다", () => {
    const first = presenceSession(Date.now());
    const again = presenceSession(Date.now());
    expect(again.id).toBe(first.id);
    expect(window.localStorage.getItem(PRESENCE_STORAGE_KEY)).toContain(first.id);

    const nextDay = presenceSession(Date.now() + 2 * 86400 * 1000);
    expect(nextDay.id).not.toBe(first.id);
  });

  it("ping 은 session_id·page·view 를 POST 로 보낸다", async () => {
    const fetchMock = vi.fn(async (_url?: unknown, _init?: unknown) => jsonResponse({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    await sendPresencePing("sessionabc123", "world", "view1");
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/api/taerin/presence/ping");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      session_id: "sessionabc123",
      page: "world",
      view: "view1",
      // 🧪 v3.9.2 — 라이브 점검 여부를 함께 알립니다(서버가 방문자에서 뺍니다)
      qa: false,
    });
  });

  it("서버가 꺼져 있어도 ping 은 조용히 실패한다(화면 방해 없음)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("offline");
      }),
    );
    await expect(sendPresencePing("sessionabc123", "world", "view1")).resolves.toBe(false);
  });

  it("통계 응답을 화면이 쓰는 모양으로 바꾼다", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(STATS_BODY)));
    const stats = await fetchPresenceStats("123");
    expect(stats.concurrent).toBe(3);
    expect(stats.todayVisitors).toBe(12);
    expect(stats.todayPages[0]).toEqual({ page: "world", hits: 20 });
    expect(stats.daily).toHaveLength(7);
    expect(stats.avatars).toBe(27);
    expect(stats.activeRooms).toBe(2);
    expect(stats.rooms).toEqual({ lounge: 1, world: 1 });
  });
});
