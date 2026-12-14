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

function openTaerinBox() {
  const tab = Array.from(container.querySelectorAll<HTMLButtonElement>(".taerin-av-tab")).find((item) =>
    item.textContent?.includes("태린 전용 옷장"),
  );
  if (!tab) throw new Error("태린 전용 옷장 탭을 찾지 못했습니다");
  act(() => tab.click());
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
  it("아바타 화면이 열리고 파츠를 고르면 미리보기가 바뀐다", () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({}, 404)));
    renderAt("#/taerin-avatar");

    expect(container.textContent).toContain("내 아바타");
    expect(document.title).toContain("아바타");

    // v3.7.0 — 카테고리 탭: 머리 탭에서 긴 생머리
    click("머리");
    expect(container.textContent).toContain("머리 모양");
    const longChip = container.querySelector<HTMLButtonElement>('.taerin-av-chip[title="긴 생머리"]');
    expect(longChip?.getAttribute("aria-pressed")).toBe("true");
    container.querySelector<HTMLButtonElement>('.taerin-av-cats button:nth-child(3)')?.click();
    expect(container.textContent).toContain("교복");

    const twinChip = container.querySelector<HTMLButtonElement>('.taerin-av-chip[title="트윈테일"]');
    act(() => twinChip?.click());
    expect(twinChip?.getAttribute("aria-pressed")).toBe("true");
    expect(longChip?.getAttribute("aria-pressed")).toBe("false");

    /* 🎨 v3.9.1 — 누르는 순간은 **미리보기(draft)** 만 바뀝니다(아직 저장 전). */
    expect(window.localStorage.getItem("taerin:avatar:config")).toBeNull();
    expect(container.querySelector(".taerin-av-savebar")?.textContent).toContain("미리보기 중");

    // [↩️ 되돌리기] 는 마지막으로 적용한 모습으로
    click("↩️ 되돌리기");
    const reverted = container.querySelector<HTMLButtonElement>('.taerin-av-chip[title="긴 생머리"]');
    expect(reverted?.getAttribute("aria-pressed")).toBe("true");
    expect(window.localStorage.getItem("taerin:avatar:config")).toBeNull();

    // 다시 고르고 [✅ 적용하기] 를 눌러야 브라우저에 남고, 지도에서도 같은 모습이 쓰인다
    act(() => twinChip?.click());
    click("✅ 적용하기");
    expect(container.querySelector(".taerin-av-toast")?.textContent).toContain("적용했어요");
    const saved = JSON.parse(window.localStorage.getItem("taerin:avatar:config") ?? "{}");
    expect(saved.parts.hair).toBe("twin");
    expect(container.querySelector(".taerin-av-savebar")?.textContent).not.toContain("미리보기 중");
  });

  it("태린 전용 파츠는 잠겨 있고, 접속 키로 열린다", async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ ok: true, admin: true }));
    vi.stubGlobal("fetch", fetchMock);
    renderAt("#/taerin-avatar");
    openTaerinBox();

    const crown = container.querySelector<HTMLButtonElement>('.taerin-av-chip[title="왕관"]');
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
    const openedCrown = container.querySelector<HTMLButtonElement>('.taerin-av-chip[title="왕관"]');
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
          avatar: { version: 1, parts: { ...defaultAvatar().parts, accessory: "crown" } },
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
    const crown = container.querySelector<HTMLButtonElement>('.taerin-av-chip[title="왕관"]');
    expect(crown?.className).not.toContain("is-locked");
    expect(crown?.getAttribute("aria-pressed")).toBe("true");
    expect(container.textContent).toContain("태린 전용 열림");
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
    expect(container.textContent).toContain("태린 전용 열림");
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
    expect(container.textContent).toContain("태린 전용 열림");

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
    expect(container.textContent).not.toContain("태린 전용 열림");
    expect(container.querySelector(".taerin-av-box--taerin")?.textContent).toContain("잠겨 있어요");
    const crown = container.querySelector<HTMLButtonElement>('.taerin-av-chip[title="왕관"]');
    expect(crown?.className).toContain("is-locked");
    expect(window.localStorage.getItem("taerin:avatar:name")).toBe("관리자");
    expect(window.localStorage.getItem("taerin:avatar:admin")).toBe("0");
  });

  it("옷장 두 상자가 바로 보이고, 한복·왕관은 태린 전용 상자에만 있다", () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({}, 404)));
    renderAt("#/taerin-avatar");

    const tabs = container.querySelectorAll<HTMLButtonElement>(".taerin-av-tab");
    expect(tabs).toHaveLength(2);
    expect(tabs[0].textContent).toContain("모두의 옷장");
    expect(tabs[1].textContent).toContain("태린 전용 옷장");
    expect(tabs[1].textContent).toContain("잠김");

    // 처음에는 모두의 옷장 상자가 열려 있다
    const common = container.querySelector(".taerin-av-box--common");
    expect(common?.textContent).toContain("모두의 옷장 · 꾸미기 상자");
    expect(common?.querySelector('.taerin-av-chip[title="개량 한복"]')).toBeNull();
    expect(common?.querySelector('.taerin-av-chip[title="왕관"]')).toBeNull();
    click("머리");
    expect(common?.querySelector('.taerin-av-chip[title="긴 생머리"]')).not.toBeNull();

    // 태린 전용 상자를 누르면 잠긴 채로 아이템이 보인다(착용 불가)
    openTaerinBox();
    const taerin = container.querySelector(".taerin-av-box--taerin");
    expect(taerin?.textContent).toContain("태린 전용 옷장");
    expect(taerin?.querySelector('.taerin-av-chip[title="개량 한복"]')).not.toBeNull();
    expect(taerin?.querySelector('.taerin-av-chip[title="왕관"]')).not.toBeNull();
    expect(taerin?.textContent).toContain("잠겨 있어요");
    expect(taerin?.querySelector('.taerin-av-chip[title="왕관"]')?.className).toContain("is-locked");
  });
});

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
