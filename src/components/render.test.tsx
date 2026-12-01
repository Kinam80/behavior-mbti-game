import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LITE_SCENARIOS } from "../data/scenarios";
import { answerChoice, buildResult, createSession, currentScenario } from "../engine/session";
import type { SessionState } from "../engine/session";
import { GameScreen } from "./GameScreen";
import { Landing } from "./Landing";
import { ResultScreen } from "./ResultScreen";

function playToEnd(session: SessionState, pickIndex = 0): SessionState {
  let next = session;
  let guard = 0;
  while (next.phase === "playing" && guard < 40) {
    const scenario = currentScenario(next)!;
    next = answerChoice(next, scenario.choices[pickIndex % scenario.choices.length].id);
    guard += 1;
  }
  return next;
}

describe("화면 렌더링", () => {
  it("랜딩 화면에 두 모드와 4개 코드가 보인다", () => {
    const html = renderToStaticMarkup(<Landing onStart={() => {}} />);
    expect(html).toContain("라이트 모드");
    expect(html).toContain("심층 모드");
    expect(html).toContain("8상황");
    expect(html).toContain("15상황");
    expect(html).toContain("원칙·논리 정합");
    expect(html).toContain("검증·리스크 통제");
    expect(html).toContain("의학적");
  });

  it("게임 화면에 진행률·게이지·상황·선택지가 보인다", () => {
    const session = createSession("lite");
    const scenario = currentScenario(session)!;
    const html = renderToStaticMarkup(
      <GameScreen
        session={session}
        scenario={scenario}
        feedback={null}
        locked={false}
        onChoose={() => {}}
      />,
    );
    expect(html).toContain("라이트 모드");
    expect(html).toContain(`<strong>1</strong> / 8`);
    expect(html).toContain("에너지");
    expect(html).toContain("신뢰도");
    expect(html).toContain(LITE_SCENARIOS[0].prompt.split("\n")[0].slice(0, 10));
    for (const choice of scenario.choices) {
      expect(html).toContain(choice.label);
    }
    expect(html).toContain("정답은 없습니다");
  });

  it("마이크로 피드백이 배너로 표시된다", () => {
    const session = createSession("lite");
    const html = renderToStaticMarkup(
      <GameScreen
        session={session}
        scenario={currentScenario(session)!}
        feedback="확인 없이 손대지 않았습니다."
        locked
        onChoose={() => {}}
      />,
    );
    expect(html).toContain("확인 없이 손대지 않았습니다.");
    expect(html).toContain('role="status"');
  });

  it("라이트 결과 화면에 MBTI·이어하기 CTA·공유 문구가 보인다", () => {
    const finished = playToEnd(createSession("lite"));
    const html = renderToStaticMarkup(
      <ResultScreen
        result={buildResult(finished)}
        session={finished}
        onContinue={() => {}}
        onRestart={() => {}}
      />,
    );
    expect(html).toContain("라이트 분석 결과");
    expect(html).toContain("심층 모드로 이어서 정밀 분석하기");
    expect(html).toContain("7상황 추가");
    expect(html).toContain("결과 문구 복사");
    expect(html).toContain("추후 광고 · 연계 링크가 들어갈 자리");
    expect(html).toContain("내 결과: MBTI");
  });

  it("심층 결과 화면에 주력 코드·매트릭스·근거·면책이 보인다", () => {
    const finished = playToEnd(createSession("deep"), 0);
    const result = buildResult(finished);
    const html = renderToStaticMarkup(
      <ResultScreen result={result} session={finished} onContinue={() => {}} onRestart={() => {}} />,
    );
    expect(html).toContain("심층 분석 결과");
    expect(html).toContain("주력 코드");
    expect(html).toContain("복합 성향 매트릭스");
    expect(html).toContain("행동 근거 리포트");
    expect(html).toContain("1~5단계 기준 보기");
    for (const code of ["LG", "UT", "ST", "AN"]) {
      expect(html).toContain(code);
    }
    expect(html).toContain("의학적·심리학적 진단이 아닙니다");
    expect(html).toContain("내 결과: ");
    // 근거 문구가 화면에 그대로 노출된다
    expect(html).toContain(result.evidences[0].slice(0, 12));
  });
});
