// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import { buildColorRounds } from "../data/colorMbti";
import { MBTI_PROFILES } from "../data/mbtiProfiles";

/**
 * 🗺️ 태린이 지도 · 🎨 색깔 MBTI 화면 흐름.
 *
 * - 홈 포탈 카드 → 지도 → (색깔 마을) 인트로 → 4라운드 → 결과
 * - 준비 중 마을은 "곧 열려요" 안내
 * - 서바이벌 언덕은 기존 서바이벌 흐름을 그대로 띄운다
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
  window.localStorage.clear();
  window.history.replaceState({}, "", "/");
  // 지도는 명찰·명판(api.hancum.com)을 읽으려 하지만, 테스트에서는 밖으로 나가지 않는다.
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
  vi.useRealTimers();
  vi.unstubAllGlobals();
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
  act(() => {
    findButton(text).click();
  });
}

function advance(ms: number, step = 100) {
  for (let elapsed = 0; elapsed < ms; elapsed += step) {
    act(() => {
      vi.advanceTimersByTime(step);
    });
  }
}

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status < 400,
    status,
    json: async () => body,
  } as unknown as Response;
}

function pickTile(index: number) {
  const tile = container.querySelectorAll<HTMLButtonElement>(".color-tile")[index];
  if (!tile) throw new Error(`색 타일을 찾지 못했습니다: ${index}`);
  act(() => {
    tile.click();
  });
}

describe("홈 포탈 카드", () => {
  it("태린이 지도 카드가 지도로 이어진다", () => {
    renderAt("");

    const card = container.querySelector<HTMLAnchorElement>(".picker-card--taerin");
    expect(card).not.toBeNull();
    expect(card?.getAttribute("href")).toBe("#/taerin");
    expect(card?.textContent).toContain("태린이 지도");
    expect(card?.textContent).toContain("태린이의 비밀 놀이터 · 3D 마을 길");
    expect(card?.textContent).not.toContain("마음 지도");
  });
});

describe("태린이 지도", () => {
  it("세로 길을 따라 마을이 좌우로 놓이고, 색깔 마을은 색깔 MBTI로 이어진다", () => {
    renderAt("#/taerin");

    expect(container.textContent).toContain("태린이 지도");
    expect(document.title).toContain("태린이 지도");

    const text = container.textContent ?? "";
    // 맨 아래(서술형 서바이벌) = 서바이벌 행동 MBTI, 그 위 = 색깔 마을
    expect(text).toContain("서바이벌 행동 MBTI");
    expect(text).toContain("1인용 · 서술형");
    expect(text).toContain("색깔 마을");
    expect(text).toContain("이번에 만든 놀이");

    // 왼쪽 = 1인용, 오른쪽 = 같이 놀기
    expect(text).toContain("1인용");
    expect(text).toContain("같이 놀기");

    // 좌우 두 칸을 꽉 채우고, 놀이가 없는 칸은 예정 구름으로 채운다
    expect(container.querySelectorAll(".taerin-card--cloud")).toHaveLength(3);
    expect(text).toContain("예정 구름");
    for (const row of Array.from(container.querySelectorAll(".taerin-row"))) {
      // 어느 층도 한쪽만 차 있지 않다
      expect(row.querySelectorAll(".taerin-card")).toHaveLength(2);
    }

    // 길 중간의 휴게실 — 이제 실제 화면으로 이어진다
    const lounge = container.querySelector<HTMLAnchorElement>(".taerin-card--lounge");
    expect(lounge).not.toBeNull();
    expect(lounge?.getAttribute("href")).toBe("#/taerin-lounge");
    expect(lounge?.textContent).toContain("휴게실");
    // 인원 고르기(2~5명 + 직접 입력)를 미리 보여 준다
    for (const count of ["2", "3", "4", "5"]) {
      expect(lounge?.querySelector(".taerin-lounge-chips")?.textContent).toContain(count);
    }
    expect(lounge?.textContent).toContain("직접 입력");

    // '마음'은 부끄럽다고 빼 달라고 해서 화면 어디에도 쓰지 않는다
    expect(text).not.toContain("마음");
    expect(text).not.toContain("일기 골목");
    expect(text).not.toContain("비밀 숲");

    // 위로 자랄 방향(나라 → 세계 → 지구 → 우주)이 보인다
    for (const zone of ["나라", "세계", "지구", "우주"]) {
      expect(text).toContain(zone);
    }

    // 휴게실 옆의 학교 — 이제 실제 교실로 이어지고, 간판에 1·2·3등 명찰 자리가 있다
    const school = container.querySelector<HTMLAnchorElement>(".taerin-card--school");
    expect(school).not.toBeNull();
    expect(school?.getAttribute("href")).toBe("#/taerin-school");
    expect(school?.textContent).toContain("학교");
    expect(school?.textContent).toContain("4교시 12문항");
    expect(school?.querySelectorAll(".taerin-school-plate")).toHaveLength(3);
    expect(school?.querySelector(".taerin-school-plates")?.textContent).toContain("1등");
    expect(school?.querySelector(".taerin-school-plates")?.textContent).toContain("—");

    // 독서실(왼쪽 · 1인용) — 칭호가 걸릴 명판 자리
    const study = container.querySelector<HTMLAnchorElement>(".taerin-card--study");
    expect(study).not.toBeNull();
    expect(study?.getAttribute("href")).toBe("#/taerin-study");
    expect(study?.textContent).toContain("독서실");
    expect(study?.querySelectorAll(".taerin-study-plate")).toHaveLength(2);
    expect(study?.textContent).toContain("독서실의 1인자");
    expect(study?.textContent).toContain("독서실의 우주 대스타");
    // '엉덩이 무거운 ○○' 표현은 빼기로 했다
    expect(container.textContent).not.toContain("엉덩이");

    // 가운데 길: 하늘 길 1 + 마을 층마다 1 (4층)
    expect(container.querySelectorAll(".taerin-lane")).toHaveLength(5);
    expect(container.querySelectorAll(".taerin-row")).toHaveLength(4);

    const colorVillage = container.querySelector<HTMLAnchorElement>(
      '.taerin-card--color[href="#/taerin-color"]',
    );
    expect(colorVillage).not.toBeNull();

    // 상단에 홈으로 돌아가는 버튼
    expect(container.querySelector<HTMLAnchorElement>(".taerin-home")?.getAttribute("href")).toBe(
      "#/",
    );
  });

  it("예정 구름을 누르면 아직 길이 나고 있다고 알려 준다", () => {    renderAt("#/taerin");

    click("예정 구름");
    expect(container.querySelector(".taerin-toast")?.textContent).toContain(
      "아직 길이 나고 있어요",
    );

    advance(2600);
    expect(container.querySelector(".taerin-toast")).toBeNull();
  });

  it("휴게실·학교·독서실 카드는 모두 실제 화면으로 이어진다", () => {
    renderAt("#/taerin");

    // 인원 칩은 보여 주기만 하는 자리(버튼이 아니다)
    expect(container.querySelectorAll(".taerin-lounge-chip")).toHaveLength(4);
    expect(container.querySelectorAll(".taerin-card--lounge button")).toHaveLength(0);
    expect(
      container.querySelector<HTMLAnchorElement>(".taerin-card--lounge")?.getAttribute("href"),
    ).toBe("#/taerin-lounge");

    expect(
      container.querySelector<HTMLAnchorElement>(".taerin-card--school")?.getAttribute("href"),
    ).toBe("#/taerin-school");
    expect(
      container.querySelector<HTMLAnchorElement>(".taerin-card--study")?.getAttribute("href"),
    ).toBe("#/taerin-study");
    // ‘공사 중’ 표시는 이제 없다
    expect(container.textContent).not.toContain("공사 중");
    expect(container.textContent).not.toContain("곧 열려요");
  });

  it("서버에 기록이 있으면 지도 카드에 1등 명찰과 명판 이름이 붙는다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({
          ok: true,
          school: {
            latest: { finished_at: "2026-12-10T00:00:00+09:00" },
            plates: [
              { rank: 1, nickname: "태린", nameplate: "5학년 3반 태린", grade: 5, class_no: 3, correct: 12, total_ms: 12000 },
              { rank: 2, nickname: "기남", nameplate: "4학년 2반 기남", grade: 4, class_no: 2, correct: 10, total_ms: 20000 },
            ],
          },
          study: {
            plates: {
              first: { plate: "독서실의 1인자", nickname: "태린", score: 230 },
              star: { plate: "독서실의 우주 대스타", nickname: "기남", solved_total: 40 },
            },
          },
        }),
      ),
    );

    renderAt("#/taerin");
    await act(async () => {
      await Promise.resolve();
    });

    const school = container.querySelector(".taerin-card--school");
    expect(school?.querySelectorAll(".taerin-school-plate.is-filled")).toHaveLength(2);
    expect(school?.textContent).toContain("태린");
    expect(school?.textContent).toContain("기남");
    // 작은 칸에는 이름만, 전체 명찰은 title 로 남긴다
    expect(school?.querySelector(".taerin-school-plate.is-filled")?.getAttribute("title")).toBe(
      "5학년 3반 태린",
    );

    const study = container.querySelector(".taerin-card--study");
    expect(study?.querySelectorAll(".taerin-study-plate.is-filled")).toHaveLength(2);
    expect(study?.textContent).toContain("태린");
    expect(study?.textContent).toContain("기남");
  });

  it("서바이벌 행동 MBTI 카드는 기존 서바이벌 흐름을 그대로 연다", () => {
    renderAt("#/taerin");

    click("서바이벌 행동 MBTI");
    expect(container.textContent).toContain("어디로");
    expect(container.textContent).toContain("아마존 정글");
  });
});

describe("색깔 MBTI", () => {
  it("인트로에서 시작해 네 번 고르면 네 글자 결과가 나온다", () => {
    const rounds = buildColorRounds();
    const expectedCode = rounds.map((round) => round.tiles[0].letter).join("");

    renderAt("#/taerin-color");
    expect(container.textContent).toContain("좋아하는 색을 하나씩 골라 봐");
    expect(document.title).toContain("색깔 MBTI");

    click("시작");
    expect(container.textContent).toContain("1라운드");

    for (let round = 0; round < 4; round += 1) {
      // 20색이 4×5로 놓이고, 색 이름을 노출하지 않는 번호형 이름을 쓴다
      const tiles = Array.from(container.querySelectorAll<HTMLButtonElement>(".color-tile"));
      expect(tiles).toHaveLength(20);
      expect(tiles[0].getAttribute("aria-label")).toBe("색 1");
      expect(tiles[19].getAttribute("aria-label")).toBe("색 20");
      expect(container.querySelectorAll(".color-dot.is-done")).toHaveLength(round);

      pickTile(0);
      // 고른 색만 살짝 커진다
      expect(container.querySelectorAll(".color-tile.is-picked")).toHaveLength(1);
      advance(320);
    }

    expect(container.textContent).toContain("색깔 MBTI 결과");
    expect(container.textContent).toContain(expectedCode);
    expect(container.textContent).toContain(MBTI_PROFILES[expectedCode].title);
    expect(container.textContent).toContain("재미로 보는 색깔 놀이예요");

    // 고른 네 색이 그대로 보인다
    expect(container.querySelectorAll(".color-result-swatches span")).toHaveLength(4);

    // 다시 하기 / 지도로
    expect(findButton("다시 하기")).not.toBeNull();
    expect(
      container.querySelector<HTMLAnchorElement>('a.btn[href="#/taerin"]')?.textContent,
    ).toContain("지도로");

    click("다시 하기");
    expect(container.textContent).toContain("1라운드");
  });

  it("1라운드에서는 처음으로 돌아갈 수 있다", () => {
    renderAt("#/taerin-color");

    click("시작");
    expect(container.querySelectorAll(".color-tile")).toHaveLength(20);

    click("처음으로");
    expect(container.textContent).toContain("좋아하는 색을 하나씩 골라 봐");
  });

  it("별칭 주소(#/taerin/color)로도 들어온다", () => {
    renderAt("#/taerin/color");

    expect(container.textContent).toContain("색깔 MBTI");
    expect(container.textContent).toContain("좋아하는 색을 하나씩 골라 봐");
  });
});

describe("살아 있는 동네 — 점수·소리·동물 반응", () => {
  it("점수와 소리 버튼이 있고, 누르면 음소거 표시가 바뀐다", () => {
    renderAt("#/taerin");

    expect(container.querySelector(".taerin-points")?.textContent).toContain("0");

    const sound = container.querySelector<HTMLButtonElement>(".taerin-sound");
    expect(sound?.textContent).toBe("🔊");
    act(() => sound?.click());
    expect(container.querySelector(".taerin-sound")?.textContent).toBe("🔇");
    expect(window.localStorage.getItem("taerin:town:muted")).toBe("1");
  });

  it("고양이는 두 번 쓰다듬어야 야옹 하고, 말풍선은 1.5초 뒤 사라진다", () => {
    renderAt("#/taerin");

    const cat = container.querySelector<HTMLButtonElement>(".taerin-critter--cat .taerin-tap");
    expect(cat).not.toBeNull();

    act(() => cat?.click());
    expect(container.querySelector(".taerin-critter--cat .taerin-bubble")).toBeNull();

    act(() => cat?.click());
    expect(container.querySelector(".taerin-critter--cat .taerin-bubble")?.textContent).toContain(
      "야옹",
    );

    advance(1700);
    expect(container.querySelector(".taerin-critter--cat .taerin-bubble")).toBeNull();
  });

  it("산타 할아버지를 만지면 +5점이 쌓이고 브라우저에 남는다", () => {
    renderAt("#/taerin");

    const santa = container.querySelector<HTMLButtonElement>(
      ".taerin-guest--santa .taerin-tap",
    );
    expect(santa).not.toBeNull();

    act(() => santa?.click());
    expect(container.querySelector(".taerin-points")?.textContent).toContain("5");
    expect(window.localStorage.getItem("taerin:town:score")).toBe("5");
    expect(container.querySelector(".taerin-guest--santa .taerin-bubble")?.textContent).toContain(
      "선물",
    );
  });

  it("물보라는 한 번 불러도 대사가 나온다", () => {
    renderAt("#/taerin");

    const mulbora = container.querySelector<HTMLButtonElement>(".taerin-tap--mulbora");
    expect(mulbora).not.toBeNull();

    act(() => mulbora?.click());
    const said = container.querySelector(".taerin-mulbora .taerin-bubble")?.textContent ?? "";
    expect(said.length).toBeGreaterThan(3);
  });

  it("부제는 '태린이의 비밀 놀이터'다", () => {
    renderAt("#/taerin");
    expect(container.textContent).toContain("태린이의 비밀 놀이터");
    expect(container.textContent).not.toContain("아이디어 놀이터");
  });
});
