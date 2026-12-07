import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { buildDeepInsight } from "../data/deepInsight";
import { pickMiniGameRounds, rankFor } from "../engine/minigame";
import { answerChoice, buildResult, createSession, currentScenario } from "../engine/session";
import type { SessionState } from "../engine/session";
import type { MiniGameProgress, MiniGameSummary } from "../types/minigame";
import type { SharedChallenge } from "../lib/share";
import { AdBanner } from "./AdOverlay";
import { MiniGameScreen, MiniGameSummaryView } from "./MiniGameScreen";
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

function progressOf(overrides: Partial<MiniGameProgress> = {}): MiniGameProgress {
  return {
    playCount: 2,
    bestScore: 760,
    bestCombo: 4,
    bestSyncRate: 67,
    remainingAttempts: 2,
    cooldownUntil: null,
    unlockedDeepInsight: false,
    lastUpdatedDate: "2026-12-03",
    ...overrides,
  };
}

const FRIEND_CHALLENGE: SharedChallenge = { v: 1, m: "INTJ", c: "LG", s: 812, y: 67 };

const SUMMARY: MiniGameSummary = {
  score: 812,
  bestCombo: 5,
  syncRate: 67,
  rank: rankFor(812),
  correctCount: 5,
  totalRounds: 5,
  shieldUsed: false,
};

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
    // 공유 링크가 없으면 도전장 카드는 나오지 않는다
    expect(html).not.toContain("친구의 도전장");
  });

  it("랜딩에 목적·소요 시간·플레이 팁·FAQ·16유형 안내가 있다", () => {
    const html = renderToStaticMarkup(<Landing onStart={() => {}} />);
    expect(html).toContain("회원가입 없음");
    expect(html).toContain("라이트 1~2분 · 심층 약 3분");
    expect(html).toContain("약 1~2분 · 8상황");
    expect(html).toContain("약 3분 · 15상황");
    expect(html).toContain("플레이 팁");
    expect(html).toContain("자주 묻는 질문");
    expect(html).toContain("설문 테스트와 무엇이 다른가요?");
    expect(html).toContain("개인정보를 수집하나요?");
    expect(html).toContain("16가지 성향, 미리 보기");
    expect(html).toContain("ENFP");
    expect(html).toContain("흔들리지 않는 기준선");
    expect(html).toContain("1단계");
    expect(html).toContain("5단계");
    expect(html).toContain('href="#/about"');
    expect(html).toContain('href="#/privacy"');
  });

  it("공유 링크로 들어오면 친구의 도전장 카드가 보인다", () => {
    const html = renderToStaticMarkup(
      <Landing onStart={() => {}} challenge={FRIEND_CHALLENGE} />,
    );
    expect(html).toContain("친구의 도전장");
    expect(html).toContain("INTJ");
    expect(html).toContain("812");
    expect(html).toContain("67%");
    expect(html).toContain("원칙·논리 정합");
    expect(html).toContain("나도 테스트");
    expect(html).toContain("기록 깨기");
  });

  it("게임 화면이 긴 문단 대신 장면 그림과 한 줄 캡션을 보여준다", () => {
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
    expect(html).toContain("STEP 1");

    // 장면 SVG가 상황마다 그려진다
    expect(html).toContain(`data-scene="${scenario.scene}"`);
    expect(html).toContain('viewBox="0 0 320 180"');
    // 한 줄 캡션만 보이고, 예전의 긴 문단은 화면에 없다
    expect(html).toContain(scenario.headline);
    expect(html).toContain(scenario.clue!);
    // 자료용 상세 설명(prompt)은 화면에 그리지 않는다
    if (scenario.prompt !== scenario.clue) {
      expect(html).not.toContain(scenario.prompt.slice(0, 12));
    }

    // 선택지는 짧은 그림 버튼 + 전체 문장 aria-label
    for (const choice of scenario.choices) {
      expect(html).toContain(`data-icon="${choice.icon}"`);
      expect(html).toContain(choice.shortLabel);
      expect(html).toContain(`aria-label="${choice.label}"`);
    }
    expect(html).not.toContain("정답은 없습니다");
    expect(html).toContain("정답은 없어요");
  });

  it("선택 직후 고른 타일·스플래시·자원 변화가 표시된다", () => {
    const session = createSession("lite");
    const scenario = currentScenario(session)!;
    const choice = scenario.choices[1];
    const html = renderToStaticMarkup(
      <GameScreen
        session={session}
        scenario={scenario}
        feedback={choice.microFeedback}
        lastChoice={choice}
        pickedChoiceId={choice.id}
        locked
        onChoose={() => {}}
      />,
    );
    expect(html).toContain(choice.microFeedback);
    expect(html).toContain('role="status"');
    expect(html).toContain("sparkle-layer");
    expect(html).toContain("is-picked");
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain(choice.shortLabel);
    expect(html).toContain("⚡");
    expect(html).toContain("💬");
  });

  it("라이트 결과 화면에 챌린지 CTA·이어하기·공유·배너가 보인다", () => {
    const finished = playToEnd(createSession("lite"));
    const html = renderToStaticMarkup(
      <ResultScreen
        result={buildResult(finished)}
        session={finished}
        progress={progressOf()}
        onStartMiniGame={() => {}}
        onArmShield={() => {}}
        onGrantAttempts={() => {}}
        onUnlockInsight={() => {}}
        onContinue={() => {}}
        onRestart={() => {}}
      />,
    );
    expect(html).toContain("라이트 분석 결과");
    expect(html).toContain("🎮 내 성향 챌린지 도전하기");
    expect(html).toContain("남은 도전");
    expect(html).toContain("760점");
    expect(html).toContain("지금 도전 시작");
    expect(html).toContain("기록 보호막 준비");
    expect(html).toContain("심층 모드로 이어서 정밀 분석하기");
    expect(html).toContain("15문항 추가");
    expect(html).toContain("결과 문구 복사");
    expect(html).toContain("도전장 링크 복사");
    // 승인 전/목업 모드에서는 빈 광고 박스를 남기지 않는다
    expect(html).not.toContain("ad-slot");
    expect(html).not.toContain("광고 영역");
    expect(html).toContain("내 결과: MBTI");
    // 유형 상세 해석
    expect(html).toContain("유형 상세 해석");
    expect(html).toContain("이런 점이 강해요");
    expect(html).toContain("조심할 지점");
    expect(html).toContain("실전에 쓰려면");
    expect(html).toContain("한 글자만 다른 유형과 비교");
    expect(html).toContain("전체 16유형 · 지표 한눈에 보기");
    expect(html).toContain("자주 묻는");
    expect(html).toContain('href="#/about"');
  });

  it("심층 결과 화면에 주력 코드·매트릭스·근거·면책이 보인다", () => {
    const finished = playToEnd(createSession("deep"), 0);
    const result = buildResult(finished);
    const html = renderToStaticMarkup(
      <ResultScreen
        result={result}
        session={finished}
        progress={progressOf()}
        onStartMiniGame={() => {}}
        onArmShield={() => {}}
        onGrantAttempts={() => {}}
        onUnlockInsight={() => {}}
        onContinue={() => {}}
        onRestart={() => {}}
      />,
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
    // 주력 코드 깊이 읽기
    expect(html).toContain("깊이 읽기");
    expect(html).toContain("강점으로 나오는 순간");
    expect(html).toContain("과해질 때의 그림자");
    expect(html).toContain("다음 판에 써 볼 것");
    // 근거 문구가 화면에 그대로 노출된다
    expect(html).toContain(result.evidences[0].slice(0, 12));
  });

  it("도전 횟수가 없으면 광고 충전 안내가 나온다", () => {
    const finished = playToEnd(createSession("lite"));
    const html = renderToStaticMarkup(
      <ResultScreen
        result={buildResult(finished)}
        session={finished}
        progress={progressOf({ remainingAttempts: 0, cooldownUntil: Date.now() + 300_000 })}
        onStartMiniGame={() => {}}
        onArmShield={() => {}}
        onGrantAttempts={() => {}}
        onUnlockInsight={() => {}}
        onContinue={() => {}}
        onRestart={() => {}}
      />,
    );
    expect(html).toContain("오늘 도전 횟수를 다 썼어요");
    expect(html).toContain("광고 보고 도전 +2");
    expect(html).toContain("무료 1회 충전까지");
  });

  it("딥 인사이트는 잠겨 있으면 리워드 CTA, 열면 분석과 궁합 카드가 보인다", () => {
    const finished = playToEnd(createSession("deep"), 0);
    const result = buildResult(finished);
    const locked = renderToStaticMarkup(
      <ResultScreen
        result={result}
        session={finished}
        progress={progressOf({ unlockedDeepInsight: false })}
        onStartMiniGame={() => {}}
        onArmShield={() => {}}
        onGrantAttempts={() => {}}
        onUnlockInsight={() => {}}
        onContinue={() => {}}
        onRestart={() => {}}
      />,
    );
    expect(locked).toContain("광고 보고 딥 인사이트 열기");
    expect(locked).not.toContain("찰떡 궁합");

    const unlocked = renderToStaticMarkup(
      <ResultScreen
        result={result}
        session={finished}
        progress={progressOf({ unlockedDeepInsight: true })}
        onStartMiniGame={() => {}}
        onArmShield={() => {}}
        onGrantAttempts={() => {}}
        onUnlockInsight={() => {}}
        onContinue={() => {}}
        onRestart={() => {}}
      />,
    );
    const insight = buildDeepInsight(result);
    expect(unlocked).toContain("찰떡 궁합");
    expect(unlocked).toContain("부딪히는 조합");
    expect(unlocked).toContain(insight.headline);
    expect(unlocked).toContain(insight.bestMatch.mbti);
  });

  it("미니게임 첫 라운드에 타이머·점수·선택지가 보인다", () => {
    const rounds = pickMiniGameRounds(42);
    const html = renderToStaticMarkup(
      <MiniGameScreen
        profile={{ mbti: "INTJ", primaryCode: "LG", codes: ["LG", "UT", "ST", "AN"] }}
        seed={42}
        remainingAttempts={2}
        onFinish={() => {}}
        onPlayAgain={() => {}}
        onBack={() => {}}
      />,
    );
    expect(html).toContain("성향 결단 챌린지");
    expect(html).toContain("<strong>1</strong> / 5");
    expect(html).toContain("6.0초");
    expect(html).toContain("점수");
    expect(html).toContain("콤보");
    expect(html).toContain("싱크로율");
    expect(html).toContain("남은 도전 2회");
    expect(html).toContain("기준 · LG");
    expect(html).toContain(rounds[0].prompt.slice(0, 10));
    for (const option of rounds[0].options) {
      expect(html).toContain(option.label);
    }
  });

  it("미니게임 요약에 점수·등급·싱크로율·친구 기록 비교가 보인다", () => {
    const html = renderToStaticMarkup(
      <MiniGameSummaryView
        profile={{ mbti: "INTJ", primaryCode: "LG", codes: ["LG"] }}
        summary={SUMMARY}
        challenge={FRIEND_CHALLENGE}
        remainingAttempts={1}
        onPlayAgain={() => {}}
        onBack={() => {}}
      />,
    );
    expect(html).toContain("812");
    expect(html).toContain("판이 읽히는 사람");
    expect(html).toContain("67%");
    expect(html).toContain("성향 싱크로율");
    expect(html).toContain("한 번 더 도전 (1회 남음)");
    expect(html).toContain("결과로 돌아가기");
    expect(html).toContain("결과 문구 복사");
    expect(html).toContain("도전장 링크 복사");
    expect(html).toContain("친구 기록 812점과 동점입니다");
  });

  it("도전 횟수를 다 쓰면 요약의 재도전 버튼이 잠긴다", () => {
    const html = renderToStaticMarkup(
      <MiniGameSummaryView
        profile={{ mbti: "INTJ", primaryCode: "LG", codes: ["LG"] }}
        summary={{ ...SUMMARY, score: 480, rank: rankFor(480) }}
        remainingAttempts={0}
        onPlayAgain={() => {}}
        onBack={() => {}}
      />,
    );
    expect(html).toContain("도전 횟수 소진");
    expect(html).toContain("단단한 감각");
  });
});

describe("광고 슬롯", () => {
  it("목업 모드에서는 빈 광고 박스를 그리지 않는다", () => {
    const html = renderToStaticMarkup(
      <AdBanner config={{ mode: "mock", clientId: null, slotId: null, mockDurationMs: 3200 }} />,
    );
    expect(html).toBe("");
  });

  it("AdSense 설정이 완전할 때만 슬롯 ID가 있는 광고 자리를 그린다", () => {
    const html = renderToStaticMarkup(
      <AdBanner
        config={{ mode: "adsense", clientId: "ca-pub-1234", slotId: "9876543210", mockDurationMs: 3200 }}
      />,
    );
    expect(html).toContain('data-ad-client="ca-pub-1234"');
    expect(html).toContain('data-ad-slot="9876543210"');
    expect(html).toContain('aria-label="광고"');
  });
});
