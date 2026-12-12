// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import { DEFAULT_PALETTE, type RoomPlayer, type RoomState } from "../lib/taerinRooms";

/**
 * 🛋️ 휴게실 — 화면 흐름·서버 요청·폴링·색깔 기억.
 *
 * 서버는 가짜 fetch 로 대신합니다. 진짜 `api.hancum.com` 은 테스트에서 부르지 않습니다.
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
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function renderAt(hash: string) {
  window.history.replaceState({}, "", `/${hash}`);
  act(() => root.render(<App />));
}

function findButton(text: string): HTMLButtonElement {
  const button = Array.from(container.querySelectorAll("button")).find((item) =>
    item.textContent?.includes(text),
  );
  if (!button) throw new Error(`버튼을 찾지 못했습니다: ${text}`);
  return button;
}

function click(text: string) {
  act(() => findButton(text).click());
}

async function clickAsync(text: string) {
  await act(async () => {
    findButton(text).click();
  });
}

function typeInto(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  act(() => {
    setter?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

async function advanceAsync(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status < 400,
    status,
    json: async () => body,
  } as unknown as Response;
}

function makePlayer(overrides: Partial<RoomPlayer> = {}): RoomPlayer {
  return {
    id: "p1",
    nickname: "태린",
    nameplate: "태린",
    grade: 0,
    class_no: 0,
    score: 0,
    ready: false,
    is_host: false,
    picked: false,
    correct: 0,
    total_ms: 0,
    answered: false,
    ...overrides,
  };
}

function makeState(overrides: Partial<RoomState> = {}): RoomState {
  return {
    code: "AB2C",
    game: "color-speed",
    status: "lobby",
    phase: "lobby",
    round: 0,
    total_rounds: 5,
    deadline_ms: null,
    server_ms: 1_700_000_000_000,
    max_players: 4,
    host_id: "p1",
    players: [makePlayer({ is_host: true })],
    tiles: [],
    target: null,
    palette: DEFAULT_PALETTE,
    round_winner_id: null,
    round_result: null,
    result: null,
    school: null,
    you: {
      id: "p1",
      is_host: true,
      score: 0,
      ready: false,
      picked: false,
      can_start: false,
      correct: 0,
      total_ms: 0,
      answered: false,
      choice: null,
    },
    ...overrides,
  };
}

describe("휴게실 입구", () => {
  it("1인용·같이 놀기 두 칸과 지도로 돌아가는 길이 있다", () => {
    renderAt("#/taerin-lounge");

    const text = container.textContent ?? "";
    expect(text).toContain("휴게실");
    expect(text).toContain("1인용");
    expect(text).toContain("같이 놀기");
    expect(text).toContain("색깔 기억");
    expect(text).toContain("색깔 스피드");
    // 2026-12-13 v3.5.0 — 모든 화면의 '나가기'는 같은 단추(.taerin-exit → #/taerin)입니다.
    expect(container.querySelector<HTMLAnchorElement>(".taerin-exit")?.getAttribute("href")).toBe(
      "#/taerin",
    );
  });

  it("별칭(#/taerin/lounge)으로도 들어온다", () => {
    renderAt("#/taerin/lounge");
    expect(container.textContent).toContain("색깔 기억");
  });

  it("지도의 휴게실 카드가 이 화면으로 이어진다", () => {
    renderAt("#/taerin");
    const card = container.querySelector<HTMLAnchorElement>(".taerin-card--lounge");
    expect(card?.getAttribute("href")).toBe("#/taerin-lounge");
  });
});

describe("방 만들기", () => {
  it("이름·인원을 보내고 방 코드를 크게 보여 준다", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/api/taerin/rooms") && init?.method === "POST") {
        return jsonResponse({
          ok: true,
          code: "AB2C",
          player_id: "p1",
          token: "tok",
          state: makeState(),
        });
      }
      if (url.includes("/api/taerin/rooms/AB2C")) {
        return jsonResponse({ ok: true, state: makeState() });
      }
      throw new Error(`예상하지 못한 요청: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderAt("#/taerin-lounge");
    click("색깔 스피드");

    // 인원 4명은 기본값, 이름을 적고 방을 만든다
    const nameInput = container.querySelector<HTMLInputElement>(".setup-input");
    expect(nameInput).not.toBeNull();
    typeInto(nameInput as HTMLInputElement, "태린");

    await clickAsync("방 만들기");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.hancum.com/api/taerin/rooms");
    expect(JSON.parse(String(init?.body))).toEqual({
      game: "color-speed",
      nickname: "태린",
      max_players: 4,
    });

    // 로비: 방 코드·친구 기다리기
    expect(container.querySelector(".speed-code-value")?.textContent).toBe("AB2C");
    expect(container.textContent).toContain("태린");
    expect(findButton("친구를 기다리는 중").disabled).toBe(true);
  });

  it("이름이 비어 있으면 서버를 부르지 않고 알려 준다", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    renderAt("#/taerin-lounge");
    click("색깔 스피드");
    await clickAsync("방 만들기");

    expect(fetchMock).not.toHaveBeenCalled();
    expect(container.querySelector(".lounge-error")?.textContent).toContain("이름");
  });

  it("인원을 6명 이상으로 직접 입력할 수 있다", () => {
    renderAt("#/taerin-lounge");
    click("색깔 스피드");
    click("직접 입력");

    const countInput = container.querySelector<HTMLInputElement>(".setup-input--count");
    expect(countInput).not.toBeNull();
    typeInto(countInput as HTMLInputElement, "8");

    expect(container.textContent).toContain("지금은 8명");
  });

  it("코드로 들어가기는 네 글자를 요구한다", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    renderAt("#/taerin-lounge");
    click("색깔 스피드");

    const inputs = container.querySelectorAll<HTMLInputElement>(".setup-input");
    const nameInput = inputs[0];
    const codeInput = container.querySelector<HTMLInputElement>(".setup-input--code");
    typeInto(nameInput, "태린");
    typeInto(codeInput as HTMLInputElement, "AB");

    await clickAsync("들어가기");

    expect(fetchMock).not.toHaveBeenCalled();
    expect(container.querySelector(".lounge-error")?.textContent).toContain("네 글자");
  });

  it("1초마다 방 상태를 다시 받아 친구가 들어온 것을 보여 준다", async () => {
    const me = makePlayer({ id: "p1", nickname: "태린", is_host: true });
    const friend = makePlayer({ id: "p2", nickname: "기남", ready: true });

    let calls = 0;
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/api/taerin/rooms") && init?.method === "POST") {
        return jsonResponse({
          ok: true,
          code: "AB2C",
          player_id: "p1",
          token: "tok",
          state: makeState({ players: [me] }),
        });
      }
      calls += 1;
      return jsonResponse({
        ok: true,
        state: makeState({
          players: calls >= 2 ? [me, friend] : [me],
          you: { ...makeState().you!, can_start: calls >= 2 },
        }),
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    renderAt("#/taerin-lounge");
    click("색깔 스피드");
    typeInto(container.querySelector<HTMLInputElement>(".setup-input") as HTMLInputElement, "태린");
    await clickAsync("방 만들기");

    expect(container.textContent).not.toContain("기남");

    await advanceAsync(2100);

    expect(container.textContent).toContain("기남");
    expect(container.textContent).toContain("준비 완료");
    // 이제 방장이 시작할 수 있다
    expect(findButton("시작하기").disabled).toBe(false);
  });
});

describe("🎨 색깔 기억 (1인용)", () => {
  it("시작하면 색 타일 네 개가 나오고, 순서를 다 보여 준 뒤 입력을 받는다", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);

    renderAt("#/taerin-lounge");
    click("색깔 기억");

    expect(container.querySelectorAll(".memory-tile")).toHaveLength(4);
    click("시작하기");

    // 보여 주는 동안에는 누를 수 없다
    const tiles = container.querySelectorAll<HTMLButtonElement>(".memory-tile");
    expect(tiles[0].disabled).toBe(true);

    advance(2600);
    expect(container.querySelector(".memory-hint")?.textContent).toContain("따라 눌러");
    expect(tiles[0].disabled).toBe(false);
  });

  it("순서를 맞히면 다음 라운드로, 틀리면 끝난다", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);

    renderAt("#/taerin-lounge");
    click("색깔 기억");
    click("시작하기");
    advance(2600);

    const tiles = () => container.querySelectorAll<HTMLButtonElement>(".memory-tile");

    // 1라운드는 3개 — 모두 같은 타일(0)이 나오도록 random 을 고정했다
    act(() => tiles()[0].click());
    act(() => tiles()[0].click());
    act(() => tiles()[0].click());
    advance(600);

    expect(container.textContent).toContain("라운드");
    expect(
      container.querySelector(".memory-stat strong")?.textContent,
    ).toBe("2");

    // 2라운드(4개)를 보여 주고, 일부러 틀린 타일을 누른다
    advance(3200);
    act(() => tiles()[1].click());

    expect(container.textContent).toContain("2라운드까지 갔어");
    expect(container.textContent).toContain("최고 기록");
  });
});
