// @vitest-environment jsdom
/**
 * 📺 HANCUM TV — 오늘의 1일 행동 MBTI 방송 화면.
 *
 * 5회 미만(준비 중) · 5회 이상(리포트) · 로딩/오류를 실제로 그려 확인합니다.
 */

import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { TaerinTvReport } from "./TaerinTvReport";
import { emptyReport, normalizeReport } from "../lib/taerinDailyMbti";

const noop = () => undefined;

const READY = normalizeReport({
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
    { day: "2026-12-11", total_actions: 7, unlocked: true, type: "ESFP", title: "마을의 무대", emoji: "🎤" },
    { day: "2026-12-12", total_actions: 9, unlocked: true, type: "ISTJ", title: "한길 반장", emoji: "🧭" },
  ],
});

function render(report = READY, extra: Partial<Parameters<typeof TaerinTvReport>[0]> = {}): string {
  return renderToStaticMarkup(
    <TaerinTvReport
      open
      nickname="태린"
      report={report}
      loading={false}
      error={null}
      onClose={noop}
      onGoVillage={noop}
      onRefresh={noop}
      {...extra}
    />,
  );
}

describe("HANCUM TV 방송", () => {
  it("닫혀 있으면 아무것도 그리지 않는다", () => {
    expect(render(READY, { open: false })).toBe("");
  });

  it("방송 프레임 헤더가 HANCUM TV · 오늘의 행동 MBTI 리포트다", () => {
    const html = render();
    expect(html).toContain("📡 HANCUM TV");
    expect(html).toContain("오늘의 행동 MBTI 리포트");
    expect(html).toContain("LIVE");
    expect(html).toContain("taerin-tv-scan");
  });

  it("아나운서 자막과 유형·별명·4축·근거 배지를 보여 준다", () => {
    const html = render();
    expect(html).toContain("오늘 태린 아바타님의 행동 MBTI는 [ISTJ · 한길 반장]입니다!");
    expect(html).toContain("ISTJ");
    expect(html).toContain("한길 반장");
    for (const axis of ["EI", "SN", "TF", "JP"]) {
      expect(html).toContain(`data-axis="${axis}"`);
    }
    expect(html).toContain("E 43%");
    expect(html).toContain("I 57%");
    expect(html).toContain("🪓 채집·채굴·낚시 3회");
    expect(html).toContain("🛡️ 마을 방어·히어로 2회");
    expect(html).toContain("현실 감각(S)과 실행력(J)이 돋보였어요!");
    expect(html).toContain("지난 7일");
    expect(html).toContain("오늘 5/5회");
  });

  it("5회 미만이면 방송 준비 중 + 남은 횟수 + 마을로 나가기를 보여 준다", () => {
    const html = render(normalizeReport({ total_actions: 2, min_actions: 5 }));
    expect(html).toContain("방송 준비 중!");
    expect(html).toContain("3번만 더");
    expect(html).toContain("(현재 2/5회)");
    expect(html).toContain("바로 마을로 나가기");
    // 준비 중에는 유형·축 막대를 보여 주지 않는다(아직 방송이 아님).
    expect(html).not.toContain('data-axis="EI"');
    expect(html).toContain("오늘 2/5회");
    expect((html.match(/class="taerin-tv-dots"/g) ?? []).length).toBe(1);
    expect((html.match(/is-full/g) ?? []).length).toBe(2);
  });

  it("0회여도 준비 안내와 5칸 점이 보인다", () => {
    const html = render(emptyReport("2026-12-12"));
    expect(html).toContain("5번만 더");
    expect((html.match(/<li class=""><\/li>/g) ?? []).length).toBe(5);
    expect(html).not.toContain("is-full");
    expect(html).toContain("오늘 0/5회");
  });

  it("불러오는 중에는 신호를 맞추는 문구를 보여 준다", () => {
    const html = render(null as never, { report: null, loading: true });
    expect(html).toContain("방송 신호를 맞추는 중");
    expect(html).not.toContain("방송 준비 중!");
  });

  it("오류면 다시 시도 버튼을 보여 준다", () => {
    const html = render(null as never, { report: null, error: "행동 방송을 불러오지 못했어요" });
    expect(html).toContain("행동 방송을 불러오지 못했어요");
    expect(html).toContain("다시 시도");
  });
});
