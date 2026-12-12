/**
 * 📺 오늘의 1일 행동 MBTI — 화면 쪽 규칙(정규화·배지·아나운서 자막·준비 안내).
 */

// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  DAILY_MBTI_API,
  FALLBACK_ACTIONS,
  MIN_ACTIONS,
  anchorLine,
  cachedReport,
  emptyReport,
  kstToday,
  normalizeReport,
  prepareLine,
  progressLabel,
  rememberReport,
  trackDailyAction,
} from "./taerinDailyMbti";

const SAMPLE = {
  ok: true,
  day: "2026-12-12",
  total_actions: 9,
  min_actions: 5,
  unlocked: true,
  needed: 0,
  type: "ISTJ",
  title: "한길 반장",
  emoji: "🧭",
  line: "한 우물을 깊게 판 하루 — 맡은 일을 끝까지 해냈어요.",
  summary: "채집·채굴·낚시 3회·마을 방어·히어로 2회로 현실 감각(S)과 실행력(J)이 돋보였어요!",
  message: "📺 오늘의 행동 MBTI 방송이 켜졌어요!",
  axes: [
    { axis: "EI", left: "E", right: "I", left_label: "밖으로", right_label: "안으로", left_pct: 43, right_pct: 57, winner: "I", gap: 14 },
    { axis: "SN", left: "S", right: "N", left_label: "현실", right_label: "상상", left_pct: 90, right_pct: 10, winner: "S", gap: 80 },
    { axis: "TF", left: "T", right: "F", left_label: "이치", right_label: "마음", left_pct: 88, right_pct: 12, winner: "T", gap: 76 },
    { axis: "JP", left: "J", right: "P", left_label: "계획", right_label: "즉흥", left_pct: 91, right_pct: 9, winner: "J", gap: 82 },
  ],
  evidence: [
    { action: "gather", emoji: "🪓", label: "채집·채굴·낚시", count: 3 },
    { action: "defense", emoji: "🛡️", label: "마을 방어·히어로", count: 2 },
  ],
  recent: [
    { day: "2026-12-06", total_actions: 0, unlocked: false, type: "", title: "", emoji: "" },
    { day: "2026-12-11", total_actions: 7, unlocked: true, type: "ESFP", title: "마을의 무대", emoji: "🎤" },
    { day: "2026-12-12", total_actions: 9, unlocked: true, type: "ISTJ", title: "한길 반장", emoji: "🧭" },
  ],
};

describe("행동 목록", () => {
  it("7가지 행동을 모두 담고 있다", () => {
    expect(FALLBACK_ACTIONS.map((row) => row.id)).toEqual([
      "gather",
      "hunt",
      "craft",
      "home_edit",
      "social",
      "defense",
      "study",
    ]);
    expect(new Set(FALLBACK_ACTIONS.map((row) => row.emoji)).size).toBe(7);
  });
});

describe("normalizeReport", () => {
  it("서버 응답을 그대로 읽는다", () => {
    const report = normalizeReport(SAMPLE);
    expect(report.type).toBe("ISTJ");
    expect(report.title).toBe("한길 반장");
    expect(report.unlocked).toBe(true);
    expect(report.axes).toHaveLength(4);
    expect(report.evidence[0].count).toBe(3);
    expect(report.recent).toHaveLength(3);
  });

  it("값이 비어도 네 축을 50:50 으로 채운다", () => {
    const report = normalizeReport({ ok: true });
    expect(report.unlocked).toBe(false);
    expect(report.needed).toBe(MIN_ACTIONS);
    expect(report.axes.map((axis) => axis.axis)).toEqual(["EI", "SN", "TF", "JP"]);
    expect(report.axes.every((axis) => axis.left_pct + axis.right_pct === 100)).toBe(true);
  });

  it("5회 미만이면 unlocked=false 로 읽는다", () => {
    const report = normalizeReport({ total_actions: 3, min_actions: 5 });
    expect(report.unlocked).toBe(false);
    expect(report.needed).toBe(2);
  });
});

describe("화면 문구", () => {
  it("배지는 📺 오늘 행동 N/5 로 보인다", () => {
    expect(progressLabel(normalizeReport(SAMPLE))).toBe("📺 오늘 행동 5/5");
    expect(progressLabel(normalizeReport({ total_actions: 2 }))).toBe("📺 오늘 행동 2/5");
    expect(progressLabel(null)).toBe("📺 오늘 행동 –/5");
  });

  it("아나운서 자막이 브리프 문장 그대로다", () => {
    expect(anchorLine("태린", normalizeReport(SAMPLE))).toBe(
      "오늘 태린 아바타님의 행동 MBTI는 [ISTJ · 한길 반장]입니다!",
    );
  });

  it("방송 준비 안내가 남은 횟수를 말한다", () => {
    const line = prepareLine(emptyReport());
    expect(line).toBe(
      "방송 준비 중! 오늘 마을 활동을 5번만 더 하면 나의 행동 MBTI 방송이 열려요 (현재 0/5회)",
    );
    const two = prepareLine(normalizeReport({ total_actions: 3 }));
    expect(two).toContain("2번만 더");
    expect(two).toContain("(현재 3/5회)");
  });
});

describe("마지막 방송 기억", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("같은 날·같은 이름이면 기억한 방송을 돌려준다", () => {
    const report = normalizeReport(SAMPLE);
    rememberReport(report, "태린");
    expect(cachedReport("태린", "2026-12-12")?.type).toBe("ISTJ");
    expect(cachedReport("태린", "2026-12-13")).toBeNull();
    expect(cachedReport("다른이", "2026-12-12")).toBeNull();
  });

  it("KST 오늘 날짜를 쓴다", () => {
    expect(kstToday(new Date("2026-12-12T15:30:00Z"))).toBe("2026-12-13");
    expect(kstToday(new Date("2026-12-12T02:00:00Z"))).toBe("2026-12-12");
  });
});

describe("trackDailyAction", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it("닉네임·키·행동을 /track 으로 보낸다", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ ...SAMPLE, total_actions: 4, unlocked: false }),
    }));
    vi.stubGlobal("fetch", fetchMock);
    const report = await trackDailyAction("social", 2, { nickname: "태린", key: "123" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${DAILY_MBTI_API}/track`);
    expect(JSON.parse(String(init.body))).toEqual({
      nickname: "태린",
      key: "123",
      action: "social",
      count: 2,
    });
    expect(report?.total_actions).toBe(4);
  });

  it("한 번에 3회를 넘기지 않는다", async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => SAMPLE }));
    vi.stubGlobal("fetch", fetchMock);
    await trackDailyAction("social", 99, { nickname: "태린", key: "123" });
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body)).count).toBe(3);
  });

  it("실패는 조용히 넘긴다(마을은 계속 놀 수 있게)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: false, status: 500, json: async () => null })),
    );
    await expect(trackDailyAction("social", 1, { nickname: "태린", key: "123" })).resolves.toBeNull();
  });

  it("로그인 정보가 없으면 서버를 부르지 않는다", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(trackDailyAction("social", 1, null)).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
