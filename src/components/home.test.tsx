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
    { item: "bed-basic", x: 0, y: 1 },
    { item: "desk-basic", x: 4, y: 0 },
    { item: "chair-basic", x: 4, y: 1 },
    { item: "jukebox-basic", x: 5, y: 2 },
  ],
  grid: { cols: 6, rows: 3 },
  inventory: [
    { id: "bed-basic", name: "포근한 침대", emoji: "🛏️", slot: "furniture", source: "home", price: 0, basic: true },
    { id: "desk-basic", name: "나무 책상", emoji: "🗄️", slot: "furniture", source: "home", price: 0, basic: true },
    { id: "chair-basic", name: "둥근 의자", emoji: "🪑", slot: "furniture", source: "home", price: 0, basic: true },
    { id: "jukebox-basic", name: "주크박스", emoji: "🎵", slot: "furniture", source: "home", price: 0, basic: true },
    { id: "school-cap", name: "학사모", emoji: "🎓", slot: "furniture", source: "school", price: 3 },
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

function reply(path: string): unknown {
  if (path.includes("/api/taerin/home/")) return HOME;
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
  window.localStorage.clear();
  window.localStorage.setItem("taerin:avatar:name", "태린");
  window.localStorage.setItem("taerin:avatar:key", "123");
  window.localStorage.setItem("taerin:avatar:config", JSON.stringify({ version: 1, parts: {} }));
  window.history.replaceState({}, "", "/");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const path = String(url);
      calls.push(path);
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

  it("가구를 골라 빈 자리에 놓을 수 있다", async () => {
    await renderAt("#/taerin-home");
    click("학사모");
    expect(container.textContent).toContain("놓을 자리를 눌러요");
    const empty = Array.from(container.querySelectorAll<HTMLButtonElement>(".taerin-home-slot")).find(
      (slot) => !slot.classList.contains("is-filled"),
    );
    expect(empty).toBeTruthy();
    act(() => empty!.click());
    expect(container.textContent).toContain("학사모");
  });

  it("친구 집은 구경만 하고 고칠 수 없다", async () => {
    await renderAt("#/taerin-home?who=관리자");
    expect(container.textContent).toContain("친구의 집에 놀러왔어요");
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
