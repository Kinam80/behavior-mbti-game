// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import { TaerinLeagueBoard } from "./TaerinLeague";
import { LeagueBadges } from "./TaerinBadges";
import { EMPTY_LEAGUE, type League } from "../lib/taerinBoards";
import { defaultAvatar } from "../lib/taerinAvatar";

/**
 * 🧑‍🎨 내 아바타 · 👑 왕관 리그.
 *
 * - 아바타 파츠를 고르면 미리보기가 바뀌고 브라우저에 남는다
 * - 태린 전용 파츠는 접속 키 없이는 잠겨 있다
 * - 닉네임 + 접속 키로 서버에 저장·불러오기
 * - 지도 위에 내 아바타가 이름표와 함께 걷는다
 * - 주간 리그에 금·은·동 왕관과 별·빨간 별이 보인다
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage?.clear?.();
  window.history.replaceState({}, "", "/");
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

function renderAt(hash: string) {
  window.history.replaceState({}, "", `/${hash}`);
  act(() => root.render(<App />));
}

function click(text: string) {
  const button = Array.from(container.querySelectorAll("button")).find((item) =>
    item.textContent?.includes(text),
  );
  if (!button) throw new Error(`버튼을 찾지 못했습니다: ${text}`);
  act(() => button.click());
}

/** 🎨 v3.9.6 — 메인 화면의 [🎨 아바타 꾸미기] 카드를 눌러 스튜디오를 엽니다 */
function openStudio() {
  const card = container.querySelector<HTMLButtonElement>(".taerin-av-studio-card");
  if (!card) throw new Error("아바타 꾸미기 카드를 찾지 못했습니다");
  act(() => card.click());
}

/** 스튜디오의 카테고리 탭(옷·머리·얼굴·소품·배경·태린 전용) */
function openCategory(label: string) {
  const tab = Array.from(container.querySelectorAll<HTMLButtonElement>(".taerin-studio-tab")).find((item) =>
    item.textContent?.includes(label),
  );
  if (!tab) throw new Error(`스튜디오 탭을 찾지 못했습니다: ${label}`);
  act(() => tab.click());
}

/** 스튜디오의 아이템 카드(이름 = title) */
function studioCard(title: string) {
  return container.querySelector<HTMLButtonElement>(`.taerin-studio-card[title="${title}"]`);
}

function openTaerinBox() {
  openStudio();
  openCategory("태린 전용");
}

function typeInto(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  act(() => {
    setter?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function jsonResponse(body: unknown, status = 200) {
  return { ok: status < 400, status, json: async () => body } as unknown as Response;
}

describe("내 아바타 꾸미기", () => {
  it("아바타 화면에서 [🎨 아바타 꾸미기]를 열어 파츠를 고르면 미리보기가 바뀐다", () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({}, 404)));
    renderAt("#/taerin-avatar");

    expect(container.textContent).toContain("내 아바타");
    expect(document.title).toContain("아바타");
    // 🧍 v3.9.6 — VRM 토글은 없앴습니다(VRM 이 유일한 기본 아바타)
    expect(container.querySelector('[data-edit-id="av-vrm"]')).toBeNull();

    // 🎨 메인 화면의 진입 카드 → 풀스크린 스튜디오
    openStudio();
    expect(container.querySelector(".taerin-studio")).not.toBeNull();
    expect(container.querySelector('[data-edit-id="av-studio-close"]')?.textContent).toContain("✕");
    expect(container.querySelector('[data-edit-id="av-studio-apply"]')?.textContent).toContain("✓");

    // 카테고리 탭 — 머리
    openCategory("머리");
    expect(container.textContent).toContain("머리 모양");
    const longCard = studioCard("긴 생머리");
    expect(longCard?.getAttribute("aria-pressed")).toBe("true");

    const twinCard = studioCard("양갈래 트윈테일");
    act(() => twinCard?.click());
    expect(twinCard?.getAttribute("aria-pressed")).toBe("true");
    expect(longCard?.getAttribute("aria-pressed")).toBe("false");

    /* 🎨 v3.9.1 — 누르는 순간은 **미리보기(draft)** 만 바뀝니다(아직 저장 전). */
    expect(window.localStorage.getItem("taerin:avatar:config")).toBeNull();
    expect(container.querySelector(".taerin-studio-hint")?.textContent).toContain("입혀 보는 중");

    // ✕ 는 저장하지 않고 원래(마지막 적용) 옷으로
    act(() => container.querySelector<HTMLButtonElement>('[data-edit-id="av-studio-close"]')?.click());
    expect(container.querySelector(".taerin-studio")).toBeNull();
    openStudio();
    openCategory("머리");
    expect(studioCard("긴 생머리")?.getAttribute("aria-pressed")).toBe("true");
    expect(window.localStorage.getItem("taerin:avatar:config")).toBeNull();

    // 다시 고르고 ✓ 를 눌러야 브라우저에 남는다
    act(() => studioCard("양갈래 트윈테일")?.click());
    act(() => container.querySelector<HTMLButtonElement>('[data-edit-id="av-studio-apply"]')?.click());
    expect(container.querySelector(".taerin-studio")).toBeNull();
    expect(container.querySelector(".taerin-av-toast")?.textContent).toContain("적용했어요");
    const saved = JSON.parse(window.localStorage.getItem("taerin:avatar:config") ?? "{}");
    expect(saved.parts.hair).toBe("twin");
  });

  it("태린 전용 파츠는 잠겨 있고, 접속 키로 열린다", async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ ok: true, admin: true }));
    vi.stubGlobal("fetch", fetchMock);
    renderAt("#/taerin-avatar");
    openTaerinBox();

    // 잠긴 채로도 전용 카드는 보입니다(눌러도 착용되지 않고 안내만)
    const crown = container.querySelector<HTMLButtonElement>('.taerin-studio-card[title="보석 티아라"]');
    expect(crown).not.toBeNull();
    expect(crown?.className).toContain("is-locked");

    act(() => crown?.click());
    expect(container.querySelector(".taerin-av-status")?.textContent).toContain("태린 전용");

    const input = container.querySelector<HTMLInputElement>('input[aria-label="태린 접속 키"]');
    expect(input).not.toBeNull();
    typeInto(input!, "테스트키12");
    click("열기");
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(container.querySelector(".taerin-av-status")?.textContent).toContain("열었어요");
    const openedCrown = container.querySelector<HTMLButtonElement>('.taerin-studio-card[title="보석 티아라"]');
    expect(openedCrown?.className).not.toContain("is-locked");
    expect(window.localStorage.getItem("taerin:avatar:admin")).toBe("1");
  });

  it("닉네임과 접속 키로 저장하면 서버에 아바타를 보낸다", async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}"));
      return jsonResponse({
        ok: true,
        nickname: body.nickname,
        created: true,
        is_admin: false,
        updated_at: "2026-12-10T01:00:00+09:00",
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    renderAt("#/taerin-avatar");

    const inputs = container.querySelectorAll<HTMLInputElement>(".taerin-av-field input");
    expect(inputs).toHaveLength(2);
    typeInto(inputs[0], "태린");
    typeInto(inputs[1], "나만의키1");
    click("💾 저장");
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(fetchMock).toHaveBeenCalled();
    const saveCall = fetchMock.mock.calls.find(([url]) => String(url).includes("/api/taerin/avatar/save"));
    expect(saveCall).toBeTruthy();
    const [url, init] = saveCall!;
    expect(String(url)).toContain("/api/taerin/avatar/save");
    const payload = JSON.parse(String(init?.body ?? "{}"));
    expect(payload.nickname).toBe("태린");
    expect(payload.avatar.parts.hair).toBe("long");
    expect(container.querySelector(".taerin-av-status")?.textContent).toContain("저장했어요");
    expect(window.localStorage.getItem("taerin:avatar:name")).toBe("태린");
  });

  it("태린이 아바타를 다른 기기에서 불러오면 전용 파츠가 열린 채로 온다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({
          ok: true,
          nickname: "태린",
          is_admin: true,
          updated_at: "2026-12-10T02:00:00+09:00",
          avatar: { version: 1, parts: { ...defaultAvatar().parts, accessory: "tiara" } },
        }),
      ),
    );
    renderAt("#/taerin-avatar");

    const inputs = container.querySelectorAll<HTMLInputElement>(".taerin-av-field input");
    typeInto(inputs[0], "태린");
    typeInto(inputs[1], "나만의키1");
    click("📥 불러오기");
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    openTaerinBox();
    const crown = container.querySelector<HTMLButtonElement>('.taerin-studio-card[title="보석 티아라"]');
    expect(crown?.className).not.toContain("is-locked");
    expect(crown?.getAttribute("aria-pressed")).toBe("true");
    expect(container.textContent).toContain("태린 전용 옷장이 열렸어요");
  });

  it("지도 위에 내 아바타가 이름표와 함께 걷는다", () => {
    window.localStorage.setItem("taerin:avatar:config", JSON.stringify(defaultAvatar()));
    window.localStorage.setItem("taerin:avatar:name", "태린");
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({}, 500)));
    renderAt("#/taerin");

    expect(container.querySelector(".taerin-player")).not.toBeNull();
    expect(container.querySelector(".taerin-player-tag")?.textContent).toBe("태린");
    expect(container.querySelector<HTMLAnchorElement>(".taerin-player-inner")?.getAttribute("href")).toBe(
      "#/taerin-avatar",
    );
    expect(container.querySelector<HTMLAnchorElement>(".taerin-avatar-link")?.getAttribute("href")).toBe(
      "#/taerin-avatar",
    );
  });

  it("세 자리 접속 키(123)도 저장하고 불러온다", async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}"));
      return jsonResponse({
        ok: true,
        nickname: body.nickname,
        created: true,
        is_admin: true,
        updated_at: "2026-12-10T05:00:00+09:00",
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    renderAt("#/taerin-avatar");

    const inputs = container.querySelectorAll<HTMLInputElement>(".taerin-av-field input");
    typeInto(inputs[0], "태린");
    typeInto(inputs[1], "123");
    click("💾 저장");
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    const saveCall = fetchMock.mock.calls.find(([url]) => String(url).includes("/api/taerin/avatar/save"))!;
    const payload = JSON.parse(String(saveCall[1]?.body ?? "{}"));
    expect(payload.key).toBe("123");
    expect(container.querySelector(".taerin-av-status")?.textContent).toContain("저장했어요");
    // 서버가 태린 전용으로 확인해 주면 전용 옷장도 함께 열린다
    openTaerinBox();
    expect(container.textContent).toContain("태린 전용 옷장이 열렸어요");
  });

  it("맨 위에 지금 내 아바타가 보이고, 확인을 거쳐 삭제한다", async () => {
    window.localStorage.setItem("taerin:avatar:name", "태린");
    window.localStorage.setItem("taerin:avatar:key", "123");
    window.localStorage.setItem("taerin:avatar:config", JSON.stringify(defaultAvatar()));
    window.localStorage.setItem("taerin:avatar:admin", "1");
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      jsonResponse({ ok: true, deleted: true, nickname: "태린" }),
    );
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("confirm", vi.fn(() => true));
    renderAt("#/taerin-avatar");

    expect(container.querySelector(".taerin-av-who")?.textContent).toContain("태린");
    expect(container.querySelector(".taerin-av-who")?.textContent).toContain("지금 내 아바타");

    click("🗑️ 아바타 삭제");
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    const deleteCall = fetchMock.mock.calls.find(([url]) => String(url).includes("/api/taerin/avatar/delete"));
    expect(deleteCall).toBeTruthy();
    const [url, init] = deleteCall!;
    expect(String(url)).toContain("/api/taerin/avatar/delete");
    expect(JSON.parse(String(init?.body ?? "{}")).nickname).toBe("태린");
    expect(window.localStorage.getItem("taerin:avatar:name")).toBeNull();
    expect(window.localStorage.getItem("taerin:avatar:key")).toBeNull();
    expect(window.localStorage.getItem("taerin:avatar:config")).toBeNull();
    expect(container.querySelector(".taerin-av-status")?.textContent).toContain("아바타를 지웠어요");
    expect(container.textContent).toContain("아직 없어요");
  });

  it("확인 창에서 취소하면 아바타를 그대로 둔다", async () => {
    window.localStorage.setItem("taerin:avatar:name", "관리자");
    window.localStorage.setItem("taerin:avatar:key", "123");
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      jsonResponse({ ok: true, deleted: true }),
    );
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("confirm", vi.fn(() => false));
    renderAt("#/taerin-avatar");

    click("🗑️ 아바타 삭제");
    await act(async () => {
      await Promise.resolve();
    });

    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/api/taerin/avatar/delete"))).toBe(false);
    expect(window.localStorage.getItem("taerin:avatar:name")).toBe("관리자");
  });

  it("다른 아바타로 변경 → 관리자 아바타를 불러오면 전용 상자가 다시 잠긴다", async () => {
    window.localStorage.setItem("taerin:avatar:name", "태린");
    window.localStorage.setItem("taerin:avatar:key", "123");
    window.localStorage.setItem("taerin:avatar:config", JSON.stringify(defaultAvatar()));
    window.localStorage.setItem("taerin:avatar:admin", "1");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({
          ok: true,
          nickname: "관리자",
          is_admin: false,
          updated_at: "2026-12-10T05:10:00+09:00",
          avatar: { version: 1, parts: { ...defaultAvatar().parts, gender: "boy", hair: "short", outfit: "hoodie" } },
        }),
      ),
    );
    renderAt("#/taerin-avatar");
    openTaerinBox();
    expect(container.textContent).toContain("태린 전용 옷장이 열렸어요");
    act(() => container.querySelector<HTMLButtonElement>('[data-edit-id="av-studio-close"]')?.click());

    click("🔄 다른 아바타로 변경");
    const inputs = container.querySelectorAll<HTMLInputElement>(".taerin-av-field input");
    expect(inputs[0].value).toBe("");
    expect(inputs[1].value).toBe("");
    expect(container.querySelector(".taerin-av-row-title")?.textContent).toContain("바꿀 아바타");

    typeInto(inputs[0], "관리자");
    typeInto(inputs[1], "123");
    click("📥 불러오기");
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(container.querySelector(".taerin-av-who")?.textContent).toContain("관리자");
    expect(container.textContent).not.toContain("태린 전용 옷장이 열렸어요");
    openTaerinBox();
    expect(container.textContent).toContain("잠겨 있어요");
    const crown = container.querySelector<HTMLButtonElement>('.taerin-studio-card[title="보석 티아라"]');
    expect(crown?.className).toContain("is-locked");
    expect(window.localStorage.getItem("taerin:avatar:name")).toBe("관리자");
    expect(window.localStorage.getItem("taerin:avatar:admin")).toBe("0");
  });

  it("아바타 꾸미기 스튜디오 — 정리된 카테고리 탭과 카드 그리드, 전용 파츠는 전용 탭에만 있다", () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({}, 404)));
    renderAt("#/taerin-avatar");
    openStudio();

    // 카테고리 탭 6개 — 옷 · 머리 · 얼굴 · 소품 · 배경 · 태린 전용
    const tabs = Array.from(container.querySelectorAll<HTMLButtonElement>(".taerin-studio-tab")).map((tab) =>
      (tab.textContent ?? "").trim(),
    );
    /* 🎨 v3.10.0 — 탭 8개: 옷 · 머리 · 머리색 · 머리 위 · 얼굴 · 등/몸 · 배경 · 태린 전용 */
    expect(tabs).toHaveLength(8);
    expect(tabs[0]).toContain("옷");
    expect(tabs[1]).toContain("머리");
    expect(tabs[2]).toContain("머리색");
    expect(tabs[tabs.length - 1]).toContain("태린 전용");

    // 기본 활성 탭은 [옷] — 기본 옷 · 교복 · 체육복 카드가 4열 그리드에 있습니다
    expect(container.querySelector(".taerin-studio-tab")?.getAttribute("aria-selected")).toBe("true");
    const grid = container.querySelector(".taerin-studio-grid");
    expect(grid).not.toBeNull();
    expect(studioCard("기본 옷")).not.toBeNull();
    expect(studioCard("교복 블레이저")).not.toBeNull();
    expect(studioCard("삼선 체육복")).not.toBeNull();
    // 전용 파츠는 이 탭에 없습니다
    expect(studioCard("개량 한복")).toBeNull();
    expect(studioCard("보석 티아라")).toBeNull();

    // 옷 색 칸도 같은 방식(스와치 카드)
    expect(container.textContent).toContain("옷 색");

    openCategory("머리");
    expect(studioCard("긴 생머리")).not.toBeNull();

    // 태린 전용 탭 — 잠긴 채로 전용 파츠가 보이고 착용은 안 됩니다
    openCategory("태린 전용");
    expect(container.textContent).toContain("잠겨 있어요");
    expect(studioCard("개량 한복")).not.toBeNull();
    expect(studioCard("보석 티아라")?.className).toContain("is-locked");
    expect(studioCard("개량 한복")?.className).toContain("is-locked");
  });
});

describe("🏅 왕관 리그 · 명판 배지", () => {
  it("독서실의 우주 대스타면 내 캐릭터 머리 위에 별이 뜬다", async () => {
    window.localStorage.setItem("taerin:avatar:name", "태린");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({
          ok: true,
          school: { latest: null, plates: [] },
          study: {
            plates: {
              first: { plate: "독서실의 1인자", nickname: "기남", score: 300 },
              star: { plate: "독서실의 우주 대스타", nickname: "태린", solved_total: 40 },
            },
          },
          league: { ...EMPTY_LEAGUE },
        }),
      ),
    );

    renderAt("#/taerin");
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(container.querySelector(".taerin-player-star")).not.toBeNull();
    expect(container.querySelector(".taerin-player-star")?.getAttribute("title")).toBe(
      "독서실의 우주 대스타",
    );
    // 명판에도 별이 함께 붙는다
    expect(container.querySelector(".taerin-card--study .taerin-plate-star")).not.toBeNull();
  });

  it("우주 대스타가 아니면 머리 위에 별이 없다", async () => {
    window.localStorage.setItem("taerin:avatar:name", "기남");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({
          ok: true,
          school: { latest: null, plates: [] },
          study: {
            plates: {
              first: { plate: "독서실의 1인자", nickname: "기남", score: 300 },
              star: { plate: "독서실의 우주 대스타", nickname: "태린", solved_total: 40 },
            },
          },
          league: { ...EMPTY_LEAGUE },
        }),
      ),
    );

    renderAt("#/taerin");
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(container.querySelector(".taerin-player-star")).toBeNull();
  });
});

describe("왕관 리그", () => {
  const league: League = {
    week: { key: "2026-12-07", label: "이번 주", start: "2026-12-07", end: "2026-12-13", is_current: true },
    board: [
      { rank: 1, nickname: "태린", score: 300, correct: 9, solved: 10, sessions: 2, crown: "gold", streak: 5, stars: 0, red_stars: 1 },
      { rank: 2, nickname: "기남", score: 200, correct: 8, solved: 10, sessions: 1, crown: "silver", streak: 2, stars: 2, red_stars: 0 },
      { rank: 3, nickname: "물보라", score: 90, correct: 5, solved: 10, sessions: 1, crown: "bronze", streak: 0, stars: 0, red_stars: 0 },
    ],
    badges: {},
    total: 3,
    history: [
      { key: "2026-12-07", label: "이번 주", champion: "태린", players: 3, top: [] },
      { key: "2026-11-30", label: "12월 1주", champion: "기남", players: 2, top: [] },
    ],
  };

  it("1·2·3등에 금·은·동 왕관이 붙는다", () => {
    act(() =>
      root.render(
        <div>
          <TaerinLeagueBoard league={league} />
        </div>,
      ),
    );

    const rows = container.querySelectorAll(".taerin-league-row");
    expect(rows).toHaveLength(3);
    expect(rows[0].className).toContain("is-gold");
    expect(rows[0].querySelector(".taerin-crown.is-gold")).not.toBeNull();
    expect(rows[1].className).toContain("is-silver");
    expect(rows[1].querySelector(".taerin-crown.is-silver")).not.toBeNull();
    expect(rows[2].className).toContain("is-bronze");
    expect(rows[2].querySelector(".taerin-crown.is-bronze")).not.toBeNull();
    expect(container.textContent).toContain("이번 주 3명이 겨뤘어요");
    expect(container.textContent).toContain("12월 1주");
  });

  it("연속 1위 별 5개는 빨간 별 1개로 보인다", () => {
    act(() =>
      root.render(
        <div>
          <LeagueBadges badge={league.board[0]} />
          <LeagueBadges badge={league.board[1]} />
          <LeagueBadges badge={league.board[2]} />
        </div>,
      ),
    );

    const [gold, silver, bronze] = Array.from(container.querySelectorAll(".taerin-badges"));
    expect(gold.querySelectorAll(".taerin-badge-star.is-red")).toHaveLength(1);
    expect(gold.querySelectorAll(".taerin-badge-star:not(.is-red)")).toHaveLength(0);
    expect(gold.getAttribute("title")).toContain("5주 연속 1위");
    expect(silver.querySelectorAll(".taerin-badge-star:not(.is-red)")).toHaveLength(2);
    // 3등은 연속 1위가 없어 별이 없다
    expect(bronze.querySelectorAll(".taerin-badge-star")).toHaveLength(0);
  });

  it("기록이 없으면 독서실에서 풀어 보라고 알려 준다", () => {
    act(() =>
      root.render(
        <div>
          <TaerinLeagueBoard league={EMPTY_LEAGUE} />
        </div>,
      ),
    );
    expect(container.textContent).toContain("아직 이번 주 기록이 없어요");
  });

  it("지도 카드에 리그 왕관과 명판 배지가 함께 보인다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({
          ok: true,
          school: { latest: null, plates: [] },
          study: {
            plates: {
              first: { plate: "독서실의 1인자", nickname: "태린", score: 300 },
              star: { plate: "독서실의 우주 대스타", nickname: "기남", solved_total: 40 },
            },
          },
          league: {
            week: league.week,
            board: league.board,
            badges: { 태린: league.board[0], 기남: league.board[1] },
            total: 3,
            history: [],
          },
        }),
      ),
    );

    renderAt("#/taerin");
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    const rows = container.querySelectorAll(".taerin-league-row");
    expect(rows.length).toBe(3);
    expect(rows[0].textContent).toContain("태린");

    const study = container.querySelector(".taerin-card--study");
    expect(study?.querySelectorAll(".taerin-badges").length).toBe(2);
    expect(study?.querySelector(".taerin-crown.is-gold")).not.toBeNull();
  });
});
