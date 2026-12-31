// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { Landing } from "./components/Landing";
import { ModeResultScreen } from "./components/ModeResultScreen";
import { PrivacyPage } from "./components/PrivacyPage";
import { KIDS_ANIMALS } from "./data/kidsAnimals";
import { MBTI_PROFILES } from "./data/mbtiProfiles";
import { MZ_PROFILES } from "./data/mzProfiles";
import { SURVIVAL_PROFILES } from "./data/survival/profiles";
import {
  INVITE_DISMISS_KEY,
  INVITE_MODES,
  INVITE_MODE_LABELS,
  buildInviteUrl,
  dismissInvite,
  encodeInvite,
  hasInviteProfile,
  inviteDisplay,
  inviteKey,
  inviteName,
  isInviteDismissed,
  parseInvite,
  readInviteFromLocation,
} from "./lib/invite";
import { isWorldEntry, parseRoute, ROUTE_TITLES } from "./lib/router";
import { encodeChallenge } from "./lib/share";
import {
  buildFunnelPayload,
  funnelRef,
  resetFunnelCacheForTest,
  setFunnelSinkForTest,
  type FunnelPayload,
} from "./lib/taerinFunnel";
import { TAERIN_VERSION, TAERIN_VERSION_NOTE } from "./lib/taerinVersion";
import {
  VISITOR_ID_KEY,
  VISITOR_ID_PATTERN,
  getVisitorId,
  readStoredVisitorId,
  resetVisitorIdForTest,
} from "./lib/visitorId";
import type { ModeResult } from "./types/modeTest";

/**
 * 🔗 v3.18.4 — 결과 초대 링크 `?r=<mode>:<type>` · 공유 링크 버그 수정(`#/light`·`#/deep`) ·
 * 익명 영구 방문자 id(`vid`).
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.history.replaceState({}, "", "/");
  resetFunnelCacheForTest();
  resetVisitorIdForTest();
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
  resetFunnelCacheForTest();
  resetVisitorIdForTest();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState({}, "", "/");
  resetFunnelCacheForTest();
});

function renderApp(url: string): FunnelPayload[] {
  window.history.replaceState({}, "", url);
  const events: FunnelPayload[] = [];
  setFunnelSinkForTest((payload) => events.push(payload));
  act(() => root.render(<App />));
  return events;
}

/* ================================================================== 버전 */
describe("🏷️ v3.18.4 버전", () => {
  it("화면 버전이 v3.18.4 이고 초대 링크·`#/light` 수정·vid 가 적혀 있다", () => {
    expect(TAERIN_VERSION).toBe("v3.18.4");
    expect(TAERIN_VERSION_NOTE).toContain("v3.18.4");
    expect(TAERIN_VERSION_NOTE).toContain("?r=");
    expect(TAERIN_VERSION_NOTE).toContain("#/light");
    expect(TAERIN_VERSION_NOTE).toContain("#/deep");
    expect(TAERIN_VERSION_NOTE).toContain("vid");
    expect(TAERIN_VERSION_NOTE).toContain("D1");
    expect(TAERIN_VERSION_NOTE).toContain("친구가 ENFP 나왔대요! 나는 뭐 나올까?");
    // 이전 버전 기록도 그대로 남아 있다
    expect(TAERIN_VERSION_NOTE).toContain("v3.18.3");
    expect(TAERIN_VERSION_NOTE).toContain("v3.18.2");
    expect(TAERIN_VERSION_NOTE).toContain("v3.18.1");
  });

  it("package.json 버전도 v3.18.4 이다", () => {
    const pkg = JSON.parse(readFileSync("package.json").toString("utf8")) as { version: string };
    expect(pkg.version).toBe("3.18.4");
    expect(pkg.version).toBe(TAERIN_VERSION.replace(/^v/, ""));
  });
});

/* ================================================================== 라우터 별칭 */
describe("🧭 공유 링크 버그 수정 — `#/light` · `#/deep` 별칭", () => {
  it("`#/light`·`#/deep` 이 home 이 아니라 각자의 경로로 읽힌다", () => {
    expect(parseRoute("#/light")).toBe("light");
    expect(parseRoute("#/light/")).toBe("light");
    expect(parseRoute("#/lite")).toBe("light");
    expect(parseRoute("#/deep")).toBe("deep");
    expect(parseRoute("#/deep?x=1")).toBe("deep");
    // 알 수 없는 경로는 여전히 home
    expect(parseRoute("#/unknown")).toBe("home");
    // 3D 입구로 잘못 열리지 않는다
    expect(isWorldEntry("light", "#/light", "")).toBe(false);
    expect(isWorldEntry("deep", "#/deep", "")).toBe(false);
    expect(ROUTE_TITLES.light).toContain("행동 MBTI");
    expect(ROUTE_TITLES.deep).toContain("심층 MBTI");
    // 기존 별칭은 그대로
    expect(parseRoute("#/kids")).toBe("kids");
    expect(parseRoute("#/mz")).toBe("mz");
    expect(parseRoute("#/survival")).toBe("survival");
    expect(parseRoute("#/taerin-color")).toBe("taerin-color");
    expect(parseRoute("#/world")).toBe("taerin");
    expect(parseRoute("#/about")).toBe("about");
    expect(parseRoute("#/privacy")).toBe("privacy");
    expect(parseRoute("#/contact")).toBe("contact");
  });

  it("`#/light` 로 들어오면 라이트 8문항을 바로 열고 test_start(light) 를 한 번 보낸다", () => {
    const events = renderApp("/#/light");
    expect(container.querySelector(".hud-count")?.textContent?.replace(/\s+/g, " ")).toContain("1 / 8");
    expect(container.querySelector(".scene-headline")).not.toBeNull();
    const starts = events.filter((item) => item.event === "test_start");
    expect(starts).toHaveLength(1);
    expect(starts[0]).toMatchObject({ event: "test_start", mode: "light" });
    // 자동 시작 경로는 허브(hub_view)가 아니다
    expect(events.filter((item) => item.event === "hub_view")).toHaveLength(0);
    // 첫 화면 랜딩이 아니라 문제 화면이다
    expect(container.querySelector(".hero-q1-choice")).toBeNull();
  });

  it("`#/deep` 으로 들어오면 심층 15문항을 바로 열고 test_start(deep) 를 한 번 보낸다", () => {
    const events = renderApp("/#/deep");
    expect(container.querySelector(".hud-count")?.textContent?.replace(/\s+/g, " ")).toContain("1 / 15");
    expect(container.querySelector(".scene-headline")).not.toBeNull();
    const starts = events.filter((item) => item.event === "test_start");
    expect(starts).toHaveLength(1);
    expect(starts[0]).toMatchObject({ event: "test_start", mode: "deep" });
    expect(events.filter((item) => item.event === "hub_view")).toHaveLength(0);
  });

  it("`#/light` · `#/deep` 판에서도 '← 처음으로' 를 누르면 2D 첫 화면으로 돌아온다", () => {
    renderApp("/#/deep");
    const exit = container.querySelector<HTMLButtonElement>(".taerin-exit.is-floating");
    expect(exit).not.toBeNull();
    act(() => {
      exit!.click();
      // 주소 해시가 `#/` 로 바뀌면 브라우저가 hashchange 를 보냅니다(jsdom 은 직접 보내 줍니다)
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(window.location.hash).toBe("#/");
    expect(container.querySelectorAll(".hero-q1-choice").length).toBeGreaterThanOrEqual(3);
    expect(container.querySelector(".hub-world-banner")).not.toBeNull();
  });
});

/* ================================================================== 초대 링크 규격 */
describe("🔗 `?r=<mode>:<type>` 초대 링크 — 만들기·읽기·화이트리스트", () => {
  it("6종 모두 `?r=모드:유형&utm_source=share` 주소를 만든다(맨 주소·#/ 없음)", () => {
    const samples: [string, string][] = [
      ["light", "INTJ"],
      ["deep", "ENFP"],
      ["kids", "ISFJ"],
      ["mz", "ESTP"],
      ["color", "INFP"],
      ["survival", "ENTJ"],
    ];
    for (const [mode, code] of samples) {
      const url = buildInviteUrl(mode as never, code, "https://mbti.hancum.com", "/");
      expect(url).toBe(`https://mbti.hancum.com/?r=${mode}:${code}&utm_source=share`);
      expect(url).not.toContain("#/");
      expect(url).not.toContain("#/light");
    }
    expect(INVITE_MODES).toEqual(["light", "deep", "kids", "mz", "color", "survival"]);
  });

  it("결과 표에 없는 유형·모르는 모드는 링크를 만들지 않는다(null)", () => {
    expect(buildInviteUrl("light", "XXXX", "https://mbti.hancum.com", "/")).toBeNull();
    expect(buildInviteUrl("light", "intj", "https://mbti.hancum.com", "/")).toBeNull();
    expect(buildInviteUrl("light", "INTJ<script>", "https://mbti.hancum.com", "/")).toBeNull();
    expect(buildInviteUrl("nope" as never, "INTJ", "https://mbti.hancum.com", "/")).toBeNull();
    expect(encodeInvite("kids", "ENFP")).toBe("kids:ENFP");
    expect(encodeInvite("kids", "NOPE")).toBeNull();
    expect(hasInviteProfile("light", "INTJ")).toBe(true);
    expect(hasInviteProfile("survival", "INTJ")).toBe(true);
    expect(hasInviteProfile("light", "AAAA")).toBe(false);
  });

  it("지금 주소의 `?r=` 를 검증해 읽는다 — 검색창·해시 쿼리 모두", () => {
    expect(readInviteFromLocation("", "?r=light:INTJ&utm_source=share&qa=1")).toEqual({
      mode: "light",
      code: "INTJ",
    });
    expect(readInviteFromLocation("#/?r=kids:ENFP", "")).toEqual({ mode: "kids", code: "ENFP" });
    // 해시 쪽이 먼저
    expect(readInviteFromLocation("#/?r=mz:ISTJ", "?r=light:INTJ")).toEqual({ mode: "mz", code: "ISTJ" });
    // 없거나 틀리면 조용히 null
    expect(readInviteFromLocation("", "")).toBeNull();
    expect(readInviteFromLocation("", "?qa=1")).toBeNull();
    expect(readInviteFromLocation("", "?r=light:XXXX")).toBeNull();
    expect(readInviteFromLocation("", "?r=unknown:INTJ")).toBeNull();
  });

  it("위조·이상한 값은 모두 버린다", () => {
    expect(parseInvite("light:INTJ")).toEqual({ mode: "light", code: "INTJ" });
    expect(parseInvite(" color:INFP ")).toEqual({ mode: "color", code: "INFP" });
    const bad: unknown[] = [
      "",
      null,
      undefined,
      123,
      ["light:INTJ"],
      { r: "light:INTJ" },
      "light:INTJ:extra",
      "light:",
      ":INTJ",
      "LIGHT:INTJ",
      "light:intj",
      "light:INTJ ",
      "light:INTJJ",
      "li:INTJ",
      "light:XXXX",
      "light:<b>X</b>",
      "light:INTJ<script>alert(1)</script>",
      "a".repeat(200) + ":INTJ",
      "light:INTJ%00",
      "light INTJ",
    ];
    for (const value of bad) {
      // `light:INTJ ` 는 trim 후 유효하므로 따로 확인
      if (value === "light:INTJ ") {
        expect(parseInvite(value)).toEqual({ mode: "light", code: "INTJ" });
        continue;
      }
      expect(parseInvite(value)).toBeNull();
    }
  });

  it("초대 문구 — '친구가 ○○ 나왔대요! 나는 뭐 나올까?' 와 모드별 별칭", () => {
    const light = inviteDisplay({ mode: "light", code: "INTJ" });
    expect(light.bannerText).toBe("친구가 INTJ 나왔대요! 나는 뭐 나올까?");
    expect(light.name).toBe(MBTI_PROFILES.INTJ.title);
    expect(light.modeLabel).toBe(INVITE_MODE_LABELS.light);
    expect(light.ariaLabel).toContain(MBTI_PROFILES.INTJ.title);
    expect(light.ariaLabel).toContain("재미로 보는 값");

    const kids = inviteDisplay({ mode: "kids", code: "ENFP" });
    expect(kids.bannerText).toBe("친구가 ENFP 나왔대요! 나는 뭐 나올까?");
    expect(kids.name).toBe(KIDS_ANIMALS.ENFP.name);
    expect(kids.modeLabel).toBe("어린이 MBTI");

    expect(inviteName({ mode: "mz", code: "ISTJ" })).toBe(MZ_PROFILES.ISTJ.name);
    expect(inviteName({ mode: "survival", code: "INTJ" })).toBe(SURVIVAL_PROFILES.INTJ.nickname);
    expect(inviteName({ mode: "color", code: "INFP" })).toBe(MBTI_PROFILES.INFP.title);
    expect(inviteKey({ mode: "kids", code: "ENFP" })).toBe("kids:ENFP");
  });
});

/* ================================================================== 첫 화면 배너 */
describe("🎀 첫 화면 슬림 배너", () => {
  it("초대가 있으면 히어로(질문 1번)보다 먼저 1줄 배너가 서고, 없으면 아무것도 없다", () => {
    const withInvite = renderToStaticMarkup(
      <Landing
        onStart={() => {}}
        onStartMode={() => {}}
        onStartSurvival={() => {}}
        invite={inviteDisplay({ mode: "light", code: "INTJ" })}
        onInviteStart={() => {}}
        onInviteDismiss={() => {}}
      />,
    );
    expect(withInvite).toContain("invite-strip");
    expect(withInvite).toContain("친구가 INTJ 나왔대요! 나는 뭐 나올까?");
    expect(withInvite).toContain("나도 해보기 →");
    expect(withInvite).toContain("landing--invite");
    expect(withInvite.indexOf("invite-strip")).toBeLessThan(withInvite.indexOf("hero-start"));

    const withoutInvite = renderToStaticMarkup(
      <Landing onStart={() => {}} onStartMode={() => {}} onStartSurvival={() => {}} />,
    );
    expect(withoutInvite).not.toContain("invite-strip");
    expect(withoutInvite).not.toContain("landing--invite");
  });

  it("[나도 해보기]·[✕] 버튼이 각각 onInviteStart · onInviteDismiss 를 부른다", () => {
    const started: number[] = [];
    const dismissed: number[] = [];
    act(() =>
      root.render(
        <Landing
          onStart={() => {}}
          onStartMode={() => {}}
          onStartSurvival={() => {}}
          invite={inviteDisplay({ mode: "kids", code: "ENFP" })}
          onInviteStart={() => started.push(1)}
          onInviteDismiss={() => dismissed.push(1)}
        />,
      ),
    );
    const main = container.querySelector<HTMLButtonElement>(".invite-strip-main");
    const close = container.querySelector<HTMLButtonElement>(".invite-strip-close");
    expect(main).not.toBeNull();
    expect(close).not.toBeNull();
    expect(main!.className).toBe("invite-strip-main");
    expect(main!.getAttribute("aria-label")).toContain("어린이 MBTI");
    expect(container.querySelector(".invite-strip-text")?.textContent).toBe(
      "친구가 ENFP 나왔대요! 나는 뭐 나올까?",
    );
    act(() => main!.click());
    expect(started).toHaveLength(1);
    act(() => close!.click());
    expect(dismissed).toHaveLength(1);
    // 배너 버튼은 모드 시작을 직접 하지 않는다(콜백만) — 여기서는 히어로 질문이 없으므로 랜딩 그대로
    expect(container.querySelector(".hero-start-btn")).not.toBeNull();
  });

  it("배너 스타일 — 높이 42px 한 줄 고정 · 좁은 폰에서는 모드 칩·'나도 해보기' 대신 화살표만", () => {
    const css = readFileSync("src/styles.css").toString("utf8");
    const block = css.slice(css.indexOf(".invite-strip {"), css.indexOf(".invite-strip {") + 400);
    expect(block).toContain("height: 42px");
    expect(block).toContain("display: flex");
    expect(css).toContain(".invite-strip-text {");
    expect(css).toContain("text-overflow: ellipsis");
    expect(css).toContain("white-space: nowrap");
    expect(css).toContain(".invite-strip-main::after");
    expect(css).toContain("landing--invite");
  });
});

/* ================================================================== App 초대 흐름 */
describe("🧭 App — `?r=light:INTJ&qa=1` 로 들어온 친구", () => {
  it("허브가 뜨고 ref=share · qa:true · vid 가 실리며, 배너·질문 1번이 함께 보인다", () => {
    const events = renderApp("/?r=light:INTJ&utm_source=share&qa=1");
    expect(events.map((item) => item.event)).toEqual(["hub_view"]);
    expect(events[0].ref).toBe("share");
    expect(events[0].qa).toBe(true);
    expect(events[0].vid).toMatch(VISITOR_ID_PATTERN);

    const banner = container.querySelector(".invite-strip");
    expect(banner).not.toBeNull();
    expect(container.querySelector(".invite-strip-text")?.textContent).toBe(
      "친구가 INTJ 나왔대요! 나는 뭐 나올까?",
    );
    // v3.18.3 질문 1번·보기는 그대로 첫 화면에
    expect(container.querySelector(".hero-q1-title")?.textContent?.length ?? 0).toBeGreaterThan(0);
    const choices = container.querySelectorAll(".hero-q1-choice");
    expect(choices.length).toBeGreaterThanOrEqual(3);
    expect(container.querySelector(".hero-start-btn")).toBeNull();
  });

  it("[나도 해보기] 를 누르면 그때 처음으로 라이트 테스트가 시작된다(자동 시작 없음)", () => {
    const events = renderApp("/?r=light:INTJ&utm_source=share&qa=1");
    expect(events.filter((item) => item.event === "test_start")).toHaveLength(0);

    const main = container.querySelector<HTMLButtonElement>(".invite-strip-main");
    expect(main).not.toBeNull();
    act(() => main!.click());

    expect(container.querySelector(".hud-count")?.textContent?.replace(/\s+/g, " ")).toContain("1 / 8");
    const starts = events.filter((item) => item.event === "test_start");
    expect(starts).toHaveLength(1);
    expect(starts[0]).toMatchObject({ event: "test_start", mode: "light", ref: "share", qa: true });
    expect(starts[0].vid).toBe(events[0].vid);
    // 배너는 화면에서 사라진다
    expect(container.querySelector(".invite-strip")).toBeNull();
  });

  it("어린이 초대(`?r=kids:ENFP`)는 [나도 해보기] 로 그 모드를 시작한다", () => {
    const events = renderApp("/?r=kids:ENFP&qa=1");
    // `qa=1` 만 있고 utm 이 없어도 `?r=` 이면 공유 유입
    expect(events[0]).toMatchObject({ event: "hub_view", ref: "share", qa: true });
    act(() => container.querySelector<HTMLButtonElement>(".invite-strip-main")!.click());
    const start = events.find((item) => item.event === "test_start");
    expect(start).toMatchObject({ event: "test_start", mode: "kids", qa: true });
    expect(container.querySelector(".hud-count")?.textContent?.replace(/\s+/g, " ")).toContain("1 / 10");
  });

  it("✕ 를 누르면 오늘 하루 이 배너를 숨기고, 다시 열어도 보이지 않는다", () => {
    renderApp("/?r=mz:ISTJ&qa=1");
    expect(container.querySelector(".invite-strip")).not.toBeNull();
    act(() => container.querySelector<HTMLButtonElement>(".invite-strip-close")!.click());
    expect(container.querySelector(".invite-strip")).toBeNull();
    const saved = JSON.parse(window.localStorage.getItem(INVITE_DISMISS_KEY) || "{}");
    expect(saved.r).toBe("mz:ISTJ");
    expect(typeof saved.day).toBe("string");
    expect(isInviteDismissed("mz:ISTJ")).toBe(true);
    // 다른 초대는 그날에도 다시 보인다
    expect(isInviteDismissed("kids:ENFP")).toBe(false);

    // 새로 연 것처럼 다시 그려도 오늘은 숨김
    act(() => root.unmount());
    root = createRoot(container);
    renderApp("/?r=mz:ISTJ&qa=1");
    expect(container.querySelector(".invite-strip")).toBeNull();
    // 질문 1번은 그대로
    expect(container.querySelectorAll(".hero-q1-choice").length).toBeGreaterThanOrEqual(3);
  });

  it("위조된 `?r=` 는 아무것도 띄우지 않고 공유 유입으로도 세지 않는다", () => {
    const events = renderApp("/?r=light:XXXX&qa=1");
    expect(container.querySelector(".invite-strip")).toBeNull();
    expect(events[0].ref).toBe("direct");
    // 주소에 위조 값이 남아도 화면·질문 1번은 정상
    expect(container.querySelectorAll(".hero-q1-choice").length).toBeGreaterThanOrEqual(3);
  });

  it("도전장(`?c=`)과 초대(`?r=`)가 함께 있으면 도전장이 먼저다(초대 배너는 숨김)", () => {
    const token = encodeChallenge({ v: 1, m: "ENFP", c: "LG", s: 1200, y: 80 });
    const events = renderApp(`/?c=${token}&r=light:INTJ&qa=1`);
    expect(container.querySelector(".friend-challenge")).not.toBeNull();
    expect(container.querySelector(".invite-strip")).toBeNull();
    expect(events[0].ref).toBe("share");
  });

  it("`#/world`·`?view=world`·`?room=` 3D 입구는 그대로 3D 로 간다(초대 배너 없음)", () => {
    renderApp("/?view=world&qa=1");
    expect(container.querySelector(".invite-strip")).toBeNull();
    expect(container.querySelector(".hero-q1-choice")).toBeNull();
  });
});

/* ================================================================== vid */
describe("🆔 익명 영구 방문자 id(vid)", () => {
  it("처음 한 번 무작위 20자를 만들어 localStorage 에 두고, 다시 부르면 같은 값이다", () => {
    const first = getVisitorId();
    expect(first).toMatch(VISITOR_ID_PATTERN);
    expect(first).toHaveLength(20);
    expect(window.localStorage.getItem(VISITOR_ID_KEY)).toBe(first);
    expect(readStoredVisitorId()).toBe(first);
    expect(getVisitorId()).toBe(first);
    expect(getVisitorId()).toBe(first);
    // 세션 id(하루 회전)와 별개 자리
    expect(window.localStorage.getItem("taerin:presence:v1") ?? "").not.toContain(first);
  });

  it("저장된 값이 모양에 맞지 않으면 버리고 새로 만든다", () => {
    window.localStorage.setItem(VISITOR_ID_KEY, "<script>alert(1)</script>");
    expect(readStoredVisitorId()).toBe("");
    const next = getVisitorId();
    expect(next).toMatch(VISITOR_ID_PATTERN);
    expect(window.localStorage.getItem(VISITOR_ID_KEY)).toBe(next);
    expect(window.localStorage.getItem(VISITOR_ID_KEY)).not.toContain("<");
  });

  it("퍼널 페이로드에 vid 가 실리고, 같은 브라우저의 여러 사건이 같은 vid 를 쓴다", () => {
    const payload = buildFunnelPayload("hub_view")!;
    expect(payload.vid).toBe(getVisitorId());
    expect(payload.vid).toMatch(/^[a-z0-9]{16,32}$/);
    const next = buildFunnelPayload("test_start", "kids")!;
    expect(next.vid).toBe(payload.vid);
    // 이름·이메일·IP 같은 값이 섞이지 않는다
    expect(payload.vid).not.toContain("@");
    expect(payload.vid).not.toContain(".");
  });

  it("`?qa=1` 점검 접속도 vid 를 싣되 qa:true 로 집계 제외 규칙을 그대로 지킨다", () => {
    window.history.replaceState({}, "", "/?qa=1");
    const payload = buildFunnelPayload("hub_view")!;
    expect(payload.qa).toBe(true);
    expect(payload.vid).toMatch(VISITOR_ID_PATTERN);
    window.history.replaceState({}, "", "/");
  });

  it("funnelRef — `?r=` 는 화이트리스트를 통과할 때만 share, 위조 값은 무시한다", () => {
    window.history.replaceState({}, "", "/?r=light:INTJ&utm_source=share");
    resetFunnelCacheForTest();
    expect(funnelRef()).toBe("share");

    window.history.replaceState({}, "", "/?r=survival:ENTJ");
    resetFunnelCacheForTest();
    expect(funnelRef()).toBe("share");

    window.history.replaceState({}, "", "/?r=light:XXXX&utm_source=share");
    resetFunnelCacheForTest();
    expect(funnelRef()).toBe("utm_share");

    window.history.replaceState({}, "", "/?r=light:XXXX");
    resetFunnelCacheForTest();
    expect(funnelRef()).toBe("direct");

    window.history.replaceState({}, "", "/");
    resetFunnelCacheForTest();
  });
});

/* ================================================================== 결과 화면 공유 링크 */
describe("📤 6종 결과 화면 — 공유 링크가 결과 초대 링크(`?r=`)를 쓴다", () => {
  it("어린이·MZ 결과 화면 — 복사한 문구에 `?r=kids:ENFP&utm_source=share` 가 들어간다", async () => {
    const copied: string[] = [];
    Object.defineProperty(window.navigator, "clipboard", {
      value: { writeText: vi.fn(async (value: string) => void copied.push(value)) },
      configurable: true,
    });
    const result: ModeResult = {
      mode: "kids",
      mbti: "ENFP",
      profile: KIDS_ANIMALS.ENFP,
      answerCount: 10,
    };
    const events: FunnelPayload[] = [];
    setFunnelSinkForTest((payload) => events.push(payload));
    act(() => root.render(<ModeResultScreen result={result} onRestart={() => {}} />));
    const button = Array.from(container.querySelectorAll("button")).find((item) =>
      item.textContent?.includes("내 동물 자랑하기"),
    );
    expect(button).not.toBeUndefined();
    await act(async () => {
      button!.click();
      await Promise.resolve();
    });
    expect(copied).toHaveLength(1);
    expect(copied[0]).toContain("?r=kids:ENFP&utm_source=share");
    expect(copied[0]).not.toContain("#/kids");
    expect(events[events.length - 1]).toMatchObject({ event: "result_share", mode: "kids" });
  });

  it("행동·심층·색깔·서바이벌 결과 화면도 buildInviteUrl 을 쓴다(맨 해시 주소 제거)", () => {
    const result = readFileSync("src/components/ResultScreen.tsx").toString("utf8");
    expect(result).toContain('buildInviteUrl(isDeep ? "deep" : "light", result.mbti)');
    expect(result).toContain("?r=");

    const color = readFileSync("src/components/ColorMbtiScreen.tsx").toString("utf8");
    expect(color).toContain('buildInviteUrl(\n        "color",\n        code,');
    expect(color).toContain("utm");

    const survival = readFileSync("src/components/SurvivalFlow.tsx").toString("utf8");
    expect(survival).toContain('buildInviteUrl(\n      "survival",\n      profile.code,');

    const modeResult = readFileSync("src/components/ModeResultScreen.tsx").toString("utf8");
    expect(modeResult).toContain("buildInviteUrl(result.mode, result.mbti");

    // 기존 ?c= 도전장 링크는 그대로 남아 있다
    expect(result).toContain("buildShareUrl(challengePayload)");
    expect(result).toContain("도전장 링크 복사");
  });

  it("초대를 닫은 날의 기억은 익명이다 — vid·이름·이메일 같은 값을 담지 않는다", () => {
    dismissInvite("light:INTJ");
    const raw = window.localStorage.getItem(INVITE_DISMISS_KEY) ?? "";
    expect(raw).toContain("light:INTJ");
    expect(raw).not.toContain("@");
    expect(raw.length).toBeLessThan(80);
  });

  it("개인정보처리방침에 익명 vid·초대 닫기 저장 키와 전송 범위가 적혀 있다", () => {
    const html = renderToStaticMarkup(<PrivacyPage />);
    expect(html).toContain("mbti:vid:v1");
    expect(html).toContain("mbti:invite_dismiss:v1");
    expect(html).toContain("개인정보 없음");
    expect(html).toContain("IP 주소는");
    expect(html).toContain("이름·이메일·전화번호·위치·IP 주소는");
  });
});
