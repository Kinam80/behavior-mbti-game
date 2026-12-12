// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";

/**
 * 🏠 마이홈 · ⭐ 출석부 · 📮 우체통 화면.
 *
 * 서버 응답은 전부 흉내 내고(fetch mock), 화면이
 * - 내 집(벽지·가구·음악)을 그리는지
 * - 출석 버튼으로 별을 받고 축하 팝업이 뜨는지
 * - 편지에 동봉된 선물을 받을 수 있는지
 * 를 확인합니다.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const HOME = {
  ok: true,
  nickname: "태린",
  wallpaper: "wall-cream",
  floor: "floor-wood",
  bgm: "bgm-cozy",
  furniture: [
    { item: "bed-basic", x: 0, y: 1, rot: 0 },
    { item: "desk-basic", x: 8, y: 0, rot: 0 },
    { item: "chair-basic", x: 8, y: 2, rot: 0 },
    { item: "jukebox-basic", x: 6, y: 4, rot: 0 },
  ],
  grid: { cols: 12, rows: 6 },
  inventory: [
    { id: "bed-basic", name: "포근한 침대", emoji: "🛏️", slot: "furniture", source: "home", price: 0, basic: true, w: 5, h: 3 },
    { id: "desk-basic", name: "나무 책상", emoji: "🗄️", slot: "furniture", source: "home", price: 0, basic: true, w: 3, h: 2 },
    { id: "chair-basic", name: "둥근 의자", emoji: "🪑", slot: "furniture", source: "home", price: 0, basic: true, w: 1, h: 1 },
    { id: "jukebox-basic", name: "주크박스", emoji: "🎵", slot: "furniture", source: "home", price: 0, basic: true, w: 2, h: 2 },
    { id: "school-cap", name: "학사모", emoji: "🎓", slot: "furniture", source: "school", price: 3, w: 1, h: 1 },
    { id: "wall-cream", name: "크림 벽지", emoji: "🕯️", slot: "wallpaper", source: "home", price: 0, basic: true },
    { id: "wall-starlight", name: "별빛 벽지", emoji: "🌟", slot: "wallpaper", source: "home", price: 3 },
    { id: "floor-wood", name: "원목 바닥", emoji: "🪵", slot: "floor", source: "home", price: 0, basic: true },
    { id: "bgm-cozy", name: "포근한 내 방", emoji: "🎧", slot: "music", source: "home", price: 0, file: "cozy-room.mp3" },
    { id: "bgm-village", name: "별빛 마을 산책", emoji: "🌠", slot: "music", source: "home", price: 2, file: "village-walk.mp3" },
  ],
};

const WALLET = {
  nickname: "태린",
  stars: 2,
  earned_total: 5,
  spent_total: 3,
  streak: 3,
  best_streak: 4,
  attended_today: false,
  today_stars: 0,
  attendance: {
    today: "2026-12-10",
    month: "2026-12",
    days: ["2026-12-08", "2026-12-09"],
    attended_today: false,
    streak: 3,
    best_streak: 4,
    reward: 1,
    streak_days: 7,
    streak_bonus: 3,
    next_bonus_in: 4,
  },
  buildings: { school: true, study: false, lounge: false, color: false },
  achievements_today: { stars: 0, cap: 3, by_kind: {} },
  inventory: HOME.inventory,
};

const LETTERS = {
  ok: true,
  nickname: "태린",
  unread: 1,
  letters: [
    {
      id: 7,
      sender: "관리자",
      recipient: "태린",
      title: "우리 집에 놀러 와",
      body: "학사모 선물이야!",
      item: { id: "school-cap", name: "학사모", emoji: "🎓", slot: "furniture", source: "school", price: 3 },
      read: false,
      claimed: false,
      created_at: "2026-12-10T09:00:00+09:00",
    },
  ],
};

let container: HTMLDivElement;
let root: Root;
let calls: string[];
/** 이번 테스트에서 서버가 어떻게 답할지 바꾸는 스위치들 */
let homeReply: unknown = HOME;
let guestbook: { id: number; home: string; author: string; message: string; created_at: string }[] = [];

function reply(path: string): unknown {
  if (path.includes("/api/taerin/home/random/visit")) return { ...HOME, nickname: "관리자", allow_visit: true };
  if (path.includes("/guestbook")) return { ok: true, nickname: "태린", allow_visit: true, is_owner: false, entries: guestbook };
  if (path.includes("/api/taerin/home/")) return homeReply;
  if (path.includes("/api/taerin/economy/wallet")) return WALLET;
  if (path.includes("/api/taerin/economy/attendance")) {
    return {
      ok: true,
      awarded: true,
      already: false,
      stars_awarded: 1,
      streak: 4,
      wallet: { ...WALLET, stars: 3, attended_today: true },
    };
  }
  if (path.includes("/api/taerin/mail/inbox")) return LETTERS;
  if (path.includes("/api/taerin/mail/count")) return { total: 1, unread: 1 };
  if (path.includes("/api/taerin/mail/claim")) {
    return { ok: true, claimed: true, item: LETTERS.letters[0].item };
  }
  if (path.includes("/api/taerin/shop")) {
    return {
      counters: [
        {
          id: "school",
          name: "학교 매점",
          emoji: "🏫",
          hint: "시험을 잘 보고 모은 별로 사요",
          items: [
            { id: "school-cap", name: "학사모", emoji: "🎓", slot: "furniture", source: "school", price: 3, desc: "만점 기념" },
          ],
        },
      ],
      basic: [],
      grid: { cols: 6, rows: 3, max_furniture: 12 },
    };
  }
  return { ok: true };
}

beforeEach(() => {
  vi.useFakeTimers();
  calls = [];
  homeReply = HOME;
  guestbook = [];
  window.localStorage.clear();
  window.localStorage.setItem("taerin:avatar:name", "태린");
  window.localStorage.setItem("taerin:avatar:key", "123");
  window.localStorage.setItem("taerin:avatar:config", JSON.stringify({ version: 1, parts: {} }));
  window.history.replaceState({}, "", "/");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const path = String(url);
      const method = init?.method ?? "GET";
      calls.push(`${method} ${path}`);
      const body = init?.body ? JSON.parse(String(init.body)) : null;

      // 잠긴 집 — 주인이 아니면 403
      if (
        path.includes("/api/taerin/home/") &&
        !path.includes("/random/visit") &&
        !path.includes("/guestbook") &&
        homeReply === "locked"
      ) {
        return {
          ok: false,
          status: 403,
          json: async () => ({ detail: "집 주인이 방문을 잠가 두었어요" }),
        } as unknown as Response;
      }
      // 🏠 방 넓히기 — 별 8개를 내고 12×12 + 테라스
      if (path.endsWith("/upgrade") && method === "POST") {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            ok: true,
            upgraded: true,
            cost: 8,
            room_level: 2,
            grid: { cols: 12, rows: 12, max_furniture: 24, level: 2, terrace: true },
            wallet: { ...WALLET, stars: 0 },
          }),
        } as unknown as Response;
      }
      // 🚨 신고 접수
      if (path.includes("/api/taerin/report") && method === "POST") {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            ok: true,
            id: 1,
            duplicate: false,
            message: "신고를 접수했어요. 관리실에서 확인할게요.",
          }),
        } as unknown as Response;
      }
      // 방문 열림/잠금 토글
      if (path.endsWith("/visit") && method === "POST") {
        return {
          ok: true,
          status: 200,
          json: async () => ({ ok: true, nickname: "태린", allow_visit: body?.allow_visit }),
        } as unknown as Response;
      }
      // 방명록 남기기 / 지우기
      if (path.includes("/guestbook") && method === "POST") {
        const entry = {
          id: 101,
          home: "관리자",
          author: String(body?.nickname ?? "태린"),
          message: String(body?.message ?? ""),
          created_at: "2026-12-10T18:04:00+09:00",
        };
        guestbook = [entry, ...guestbook];
        return { ok: true, status: 200, json: async () => ({ ok: true, entry }) } as unknown as Response;
      }
      if (path.includes("/guestbook/") && method === "DELETE") {
        const id = Number(path.split("/guestbook/")[1]);
        guestbook = guestbook.filter((entry) => entry.id !== id);
        return { ok: true, status: 200, json: async () => ({ ok: true, deleted: id }) } as unknown as Response;
      }
      return {
        ok: true,
        status: 200,
        json: async () => reply(path),
      } as unknown as Response;
    }),
  );
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function renderAt(hash: string) {
  window.history.replaceState({}, "", `/${hash}`);
  await act(async () => {
    root.render(<App />);
  });
  // 서버 응답(집·지갑)을 반영할 시간
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

function findButton(text: string): HTMLButtonElement {
  const button = Array.from(container.querySelectorAll("button")).find((item) =>
    item.textContent?.includes(text),
  );
  if (!button) throw new Error(`버튼을 찾지 못했습니다: ${text}\n${container.textContent}`);
  return button;
}

function click(text: string) {
  act(() => {
    findButton(text).click();
  });
}

function typeInto(input: HTMLInputElement, text: string) {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value",
  )?.set;
  setter?.call(input, text);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

async function settle() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("🏠 마이홈", () => {
  it("내 집의 벽지·바닥·가구·음악이 그려진다", async () => {
    await renderAt("#/taerin-home");
    const stage = container.querySelector(".taerin-home-stage");
    expect(stage).toBeTruthy();
    expect(stage?.getAttribute("data-wallpaper")).toBe("wall-cream");
    expect(stage?.getAttribute("data-floor")).toBe("floor-wood");
    // 기본 가구 네 가지가 방에 놓여 있습니다
    expect(container.textContent).toContain("포근한 침대");
    expect(container.textContent).toContain("주크박스");
    // 지금 음악
    expect(container.textContent).toContain("포근한 내 방");
    // 별 지갑도 읽어 왔습니다
    expect(container.textContent).toContain("2");
  });

  it("벽지를 사 온 것은 탭에서 골라 바꿀 수 있다", async () => {
    await renderAt("#/taerin-home");
    click("벽지");
    const before = container.querySelector(".taerin-home-stage")?.getAttribute("data-wallpaper");
    expect(before).toBe("wall-cream");
    click("별빛 벽지");
    const after = container.querySelector(".taerin-home-stage")?.getAttribute("data-wallpaper");
    expect(after).toBe("wall-starlight");
  });

  it("가구를 골라 초록 칸에 놓을 수 있다", async () => {
    await renderAt("#/taerin-home");
    click("학사모");
    expect(container.textContent).toContain("초록 칸을 눌러 놓아요");
    const ok = container.querySelector<HTMLButtonElement>(".taerin-home-cell.is-ok");
    expect(ok).toBeTruthy();
    act(() => ok!.click());
    // 방 안에 학사모가 놓이고, 고른 가구를 다루는 막대가 뜹니다
    expect(container.querySelectorAll(".taerin-home-piece")).toHaveLength(5);
    expect(container.textContent).toContain("🔄 회전");
    expect(container.textContent).toContain("🧺 치우기");
  });

  it("친구 집은 구경만 하고 고칠 수 없다", async () => {
    await renderAt("#/taerin-home?who=관리자");
    expect(container.textContent).toContain("관리자의 집 구경 중");
    // 가방 물건은 눌러도 골라지지 않고, 벽지를 눌러도 바뀌지 않습니다.
    const item = findButton("학사모");
    expect(item.disabled).toBe(true);
    click("벽지");
    click("별빛 벽지");
    const stage = container.querySelector(".taerin-home-stage");
    expect(stage?.getAttribute("data-wallpaper")).toBe("wall-cream");
  });
});

describe("⭐ 출석부", () => {
  it("별을 누르면 이번 달 달력이 열리고, 출석하면 축하 팝업이 뜬다", async () => {
    await renderAt("#/taerin-home");
    click("⭐");
    expect(container.textContent).toContain("출석부");
    // 지난 이틀은 도장이 찍혀 있습니다
    expect(container.querySelectorAll(".taerin-wallet-day.is-on")).toHaveLength(2);

    await act(async () => {
      findButton("오늘 출석하고").click();
    });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(calls.some((url) => url.includes("/economy/attendance"))).toBe(true);
    expect(container.textContent).toContain("별 1개를 얻었어요");
  });
});

describe("📮 우체통", () => {
  it("받은 편지의 선물을 받을 수 있다", async () => {
    await renderAt("#/taerin-home");
    click("📮");
    await act(async () => {
      await Promise.resolve();
    });
    expect(container.textContent).toContain("우리 집에 놀러 와");
    click("우리 집에 놀러 와");
    await act(async () => {
      findButton("선물 받기").click();
    });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(calls.some((url) => url.includes("/mail/claim"))).toBe(true);
    expect(container.textContent).toContain("선물을 받았어요");
  });
});

describe("🏡 3D 내 집 · 🏷️ 버전 · 🏠 방 넓히기 · 🚨 신고", () => {
  it("화면에 버전 배지가 보인다", async () => {
    await renderAt("#/taerin-home");
    const badge = container.querySelector(".taerin-version-badge");
    expect(badge).toBeTruthy();
    expect(badge?.textContent).toMatch(/^v\d+\.\d+\.\d+$/);
  });

  it("WebGL 이 없는 테스트 환경에서는 2D 방으로 보여 준다", async () => {
    await renderAt("#/taerin-home");
    expect(container.querySelector(".taerin-home-stage")).toBeTruthy();
    // 3D 도구 막대는 뜨지 않습니다.
    expect(container.querySelector(".taerin-home-3d-bar")).toBeFalsy();
  });

  it("방 넓히기는 한 번 더 눌러 확인하고 별을 쓴다", async () => {
    await renderAt("#/taerin-home");
    expect(container.textContent).toContain("아담한 원룸");
    click("방 넓히기");
    // 바로 사지 않고, 얼마를 쓰는지 다시 물어봅니다.
    expect(container.textContent).toContain("⭐ 8개를 써서 넓힐까요?");
    await act(async () => {
      findButton("써서 넓힐까요").click();
    });
    await settle();
    expect(
      calls.some((url) => url.startsWith("POST") && decodeURIComponent(url).includes("/home/태린/upgrade")),
    ).toBe(true);
    expect(container.textContent).toContain("통창 대형 룸");
  });

  it("친구 집에서는 방 넓히기 버튼이 없다", async () => {
    await renderAt("#/taerin-home?who=관리자");
    expect(container.querySelector(".taerin-home-upgrade")).toBeFalsy();
  });

  it("남의 글은 🚨로 신고할 수 있다", async () => {
    guestbook = [
      {
        id: 77,
        home: "태린",
        author: "관리자",
        message: "광고 광고 광고",
        created_at: "2026-12-10T18:04:00+09:00",
      },
    ];
    await renderAt("#/taerin-home");
    const report = container.querySelector<HTMLButtonElement>(".taerin-home-guest-report");
    expect(report).toBeTruthy();
    act(() => report!.click());
    expect(container.textContent).toContain("신고하기");
    expect(container.textContent).toContain("광고 광고 광고");
    await act(async () => {
      findButton("신고 접수").click();
    });
    await settle();
    expect(calls.some((url) => url.startsWith("POST") && url.includes("/api/taerin/report"))).toBe(true);
    expect(container.textContent).toContain("신고를 접수했어요");
  });
});

describe("🌊 파도타기 · 🔒 방문 잠금", () => {
  it("내 집에서 방문을 잠갔다가 다시 열 수 있다", async () => {
    await renderAt("#/taerin-home");
    expect(container.textContent).toContain("🔓 방문 열림");
    await act(async () => {
      findButton("방문 열림").click();
    });
    await settle();
    expect(
      calls.some(
        (url) => url.startsWith("POST") && decodeURIComponent(url).includes("/home/태린/visit"),
      ),
    ).toBe(true);
    expect(container.textContent).toContain("🔒 방문 잠금");
    expect(container.textContent).toContain("친구들이 들어올 수 없어요");
  });

  it("잠긴 친구 집은 들어가지 않고 안내 카드가 뜬다", async () => {
    homeReply = "locked";
    await renderAt("#/taerin-home?who=관리자");
    expect(container.textContent).toContain("주인이 방문을 잠가 두었어요");
    expect(container.textContent).toContain("관리자의 집은 지금 손님을 받지 않아요");
    expect(findButton("다른 집 파도타기")).toBeTruthy();
    // 방은 그리지 않습니다
    expect(container.querySelector(".taerin-home-stage")).toBeFalsy();
  });

  it("파도타기를 누르면 열린 집으로 이동한다", async () => {
    await renderAt("#/taerin-home");
    await act(async () => {
      findButton("🌊 파도타기").click();
    });
    await settle();
    expect(calls.some((url) => url.includes("/home/random/visit"))).toBe(true);
    expect(window.location.hash).toContain("who=");
    expect(container.textContent).toContain("관리자의 집 구경 중");
  });

  it("닉네임을 적어 친구 집에 놀러 간다", async () => {
    await renderAt("#/taerin-home");
    click("🔍 친구 집 놀러 가기");
    const input = container.querySelector<HTMLInputElement>(".taerin-home-find input");
    expect(input).toBeTruthy();
    await act(async () => {
      typeInto(input!, "관리자");
    });
    await act(async () => {
      findButton("🚪 놀러 가기").click();
    });
    await settle();
    expect(decodeURIComponent(window.location.hash)).toContain("who=관리자");
    expect(container.textContent).toContain("관리자의 집 구경 중");
  });
});

describe("📝 방명록", () => {
  it("친구 집에 한 줄 남기면 목록에 바로 보인다", async () => {
    await renderAt("#/taerin-home?who=관리자");
    const input = container.querySelector<HTMLInputElement>(".taerin-home-guest-write input");
    expect(input).toBeTruthy();
    await act(async () => {
      typeInto(input!, "안녕! 잘 놀다 갈게 🐶");
    });
    await act(async () => {
      findButton("남기기").click();
    });
    await settle();
    expect(
      calls.some(
        (url) => url.startsWith("POST") && decodeURIComponent(url).includes("/home/관리자/guestbook"),
      ),
    ).toBe(true);
    expect(container.textContent).toContain("안녕! 잘 놀다 갈게 🐶");
    expect(container.textContent).toContain("방명록을 남겼어요");
  });

  it("집 주인은 받은 방명록을 지울 수 있다", async () => {
    guestbook = [
      {
        id: 55,
        home: "태린",
        author: "관리자",
        message: "지워질 방명록",
        created_at: "2026-12-10T18:00:00+09:00",
      },
    ];
    await renderAt("#/taerin-home");
    expect(container.textContent).toContain("지워질 방명록");
    const del = container.querySelector<HTMLButtonElement>(".taerin-home-guest-del");
    expect(del).toBeTruthy();
    await act(async () => {
      del!.click();
    });
    await settle();
    expect(
      calls.some((url) => url.startsWith("DELETE") && decodeURIComponent(url).includes("/guestbook/55")),
    ).toBe(true);
    expect(container.textContent).not.toContain("지워질 방명록");
  });

  it("아바타가 없으면 방명록은 로그인 안내를 보여 준다", async () => {
    window.localStorage.clear();
    await renderAt("#/taerin-home?who=관리자");
    expect(container.textContent).toContain("방명록은 아바타를 만든 친구끼리 남길 수 있어요");
    expect(container.querySelector(".taerin-home-guest-write")).toBeFalsy();
  });
});

describe("📮 우체통에서 친구 집으로", () => {
  it("편지를 보낸 사람 집에 놀러 갈 수 있다", async () => {
    await renderAt("#/taerin-home");
    click("📮");
    await act(async () => {
      await Promise.resolve();
    });
    click("우리 집에 놀러 와");
    await act(async () => {
      container.querySelector<HTMLButtonElement>(".taerin-mail-visit")!.click();
    });
    await settle();
    expect(decodeURIComponent(window.location.hash)).toContain("who=관리자");
  });
});

describe("🛋️ 방 꾸미기 — 회전 · 초록/빨강 칸", () => {
  function bagCard(name: string): HTMLButtonElement {
    const card = Array.from(
      container.querySelectorAll<HTMLButtonElement>(".taerin-home-items.is-furniture button"),
    ).find((button) => button.textContent?.includes(name));
    if (!card) throw new Error(`가방에서 ${name} 카드를 찾지 못했습니다`);
    return card;
  }

  it("방에 놓인 가구를 가방에서 누르면 방에서 반짝 고르고 다루기 버튼이 뜬다", async () => {
    await renderAt("#/taerin-home");
    act(() => bagCard("포근한 침대").click());
    const picked = container.querySelector(".taerin-home-piece.is-picked");
    expect(picked).toBeTruthy();
    expect(container.textContent).toContain("↔️ 옮기기");
    expect(container.textContent).toContain("🔄 회전");
    expect(container.textContent).toContain("🧺 치우기");
  });

  it("🔄 회전을 누르면 각도가 바뀌어 저장된다", async () => {
    await renderAt("#/taerin-home");
    act(() => bagCard("둥근 의자").click());
    expect(
      container.querySelector<HTMLElement>(".taerin-home-piece.is-picked .taerin-home-piece-art")?.style
        .transform,
    ).not.toContain("rotate(90deg)");

    await act(async () => {
      findButton("🔄 회전").click();
    });
    await act(async () => {
      vi.advanceTimersByTime(1200);
    });
    await settle();
    expect(
      container.querySelector<HTMLElement>(".taerin-home-piece.is-picked .taerin-home-piece-art")?.style
        .transform,
    ).toContain("rotate(90deg)");
    expect(calls.some((url) => url.startsWith("PUT") && decodeURIComponent(url).includes("/home/태린"))).toBe(
      true,
    );
  });

  it("옮기는 중에는 놓을 수 있는 칸(초록)과 없는 칸(빨강)이 함께 보이고, 빨강은 막힌다", async () => {
    await renderAt("#/taerin-home");
    act(() => bagCard("포근한 침대").click());
    act(() => findButton("↔️ 옮기기").click());
    expect(container.querySelectorAll(".taerin-home-cell.is-ok").length).toBeGreaterThan(0);
    const bad = container.querySelectorAll<HTMLButtonElement>(".taerin-home-cell.is-bad");
    expect(bad.length).toBeGreaterThan(0);

    act(() => bad[0].click());
    expect(container.textContent).toContain("여긴 놓을 수 없어요");
    // 침대는 아직 원래 자리에 있습니다(옮겨지지 않음)
    expect(container.querySelectorAll(".taerin-home-piece")).toHaveLength(4);
  });

  it("가방에서 새 가구를 고르면 방에 초록 칸이 뜨고 그 자리에 놓인다", async () => {
    await renderAt("#/taerin-home");
    act(() => bagCard("학사모").click());
    expect(container.textContent).toContain("초록 칸에 놓아요");
    const ok = container.querySelector<HTMLButtonElement>(".taerin-home-cell.is-ok");
    act(() => ok!.click());
    expect(container.querySelectorAll(".taerin-home-piece")).toHaveLength(5);
  });
});
