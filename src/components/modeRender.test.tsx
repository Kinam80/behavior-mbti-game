import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  answerModeChoice,
  buildModeResult,
  createModeSession,
  currentModeScenario,
  type ModeSession,
} from "../engine/modeTest";
import type { ModeKey } from "../types/modeTest";
import { Landing } from "./Landing";
import { ModeGameScreen } from "./ModeGameScreen";
import { ModeResultScreen } from "./ModeResultScreen";

/** renderToStaticMarkup 은 따옴표를 &#x27; 로 바꿔 두므로, 비교 전에 되돌립니다. */
function plain(html: string): string {
  return html
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function playAll(mode: ModeKey, pick = 0): ModeSession {
  let session = createModeSession(mode);
  let guard = 0;
  while (session.phase === "playing" && guard < 40) {
    const scenario = currentModeScenario(session)!;
    session = answerModeChoice(session, scenario.choices[pick % scenario.choices.length].id);
    guard += 1;
  }
  return session;
}

describe("어린이·MZ 테스트 화면", () => {
  it("랜딩에서 세 가지 테스트를 한눈에 고를 수 있다", () => {
    const html = renderToStaticMarkup(<Landing onStart={() => {}} onStartMode={() => {}} />);
    expect(html).toContain("정밀 행동 MBTI");
    expect(html).toContain("어린이·초등 동물 테스트");
    expect(html).toContain("MZ 일상·센스 테스트");
    expect(html).toContain("동물 친구 만나러 가기");
    expect(html).toContain("내 센스 확인하기");
    // 기존 정밀 테스트 입구는 그대로 남아 있다
    expect(html).toContain("라이트 모드");
    expect(html).toContain("심층 모드");
    expect(html).toContain("약 1~2분 · 8상황");
    expect(html).toContain("약 3분 · 15상황");
    // 새 테스트 안내 FAQ
    expect(html).toContain("어린이·초등 동물 테스트는 몇 살부터");
    expect(html).toContain("MZ 일상·센스 테스트는 정밀 테스트와");
  });

  it("어린이 게임 화면에 장면 그림·한 줄 상황·그림 보기가 보인다", () => {
    const session = createModeSession("kids");
    const scenario = currentModeScenario(session)!;
    const html = renderToStaticMarkup(
      <ModeGameScreen
        session={session}
        scenario={scenario}
        feedback={null}
        pickedId={null}
        locked={false}
        onChoose={() => {}}
      />,
    );
    expect(html).toContain("🐣 어린이 동물 테스트");
    expect(html).toContain(`data-mode="kids"`);
    expect(html).toContain(`data-scene="${scenario.scene}"`);
    expect(html).toContain('viewBox="0 0 320 180"');
    expect(html).toContain(scenario.headline);
    expect(html).toContain(scenario.bubble);
    expect(html).toContain(`<strong>1</strong> / 10`);
    for (const choice of scenario.choices) {
      expect(html).toContain(choice.shortLabel);
      expect(html).toContain(choice.detail);
      expect(html).toContain(`aria-label="${choice.label}"`);
      expect(html).toContain(choice.emoji);
    }
  });

  it("MZ 게임 화면도 같은 구조로 12문항을 보여 준다", () => {
    const session = createModeSession("mz");
    const scenario = currentModeScenario(session)!;
    const html = renderToStaticMarkup(
      <ModeGameScreen
        session={session}
        scenario={scenario}
        feedback={scenario.choices[0].microFeedback}
        pickedId={scenario.choices[0].id}
        locked
        onChoose={() => {}}
      />,
    );
    expect(html).toContain("⚡ MZ 센스 테스트");
    expect(html).toContain(`<strong>1</strong> / 12`);
    expect(html).toContain(scenario.choices[0].microFeedback);
    expect(html).toContain("is-picked");
    expect(html).toContain("sparkle-layer");
    expect(html).toContain('role="status"');
  });

  it("어린이 결과는 동물 이름·칭찬 3줄·찰떡 짝꿍·자랑 버튼이 보인다", () => {
    const finished = playAll("kids");
    const result = buildModeResult(finished);
    const html = plain(renderToStaticMarkup(<ModeResultScreen result={result} onRestart={() => {}} />));

    expect(html).toContain("🐣 어린이 동물 테스트 결과");
    expect(html).toContain(result.profile.name);
    expect(html).toContain(result.profile.emoji);
    expect(html).toContain(result.profile.tagline);
    expect(html).toContain("네 안의 반짝이는 힘 3가지");
    for (const line of result.profile.praise) {
      expect(html).toContain(line);
    }
    expect(html).toContain("찰떡 짝꿍");
    expect(html).toContain("조금 다른 친구");
    expect(html).toContain("친구·부모님께 자랑하기");
    expect(html).toContain("내 동물 자랑하기");
    // 알파벳은 참고용으로만 작게
    expect(html).toContain(`참고 MBTI ${result.mbti}`);
    // 승인 전/목업 모드에서는 빈 광고 박스를 남기지 않는다
    expect(html).not.toContain("ad-slot");
    expect(html).toContain('href="#/about"');
  });

  it("MZ 결과는 칭찬·팩폭 한 꼬집·찰떡/환장 궁합·공유 버튼이 보인다", () => {
    const finished = playAll("mz", 1);
    const result = buildModeResult(finished);
    const html = plain(renderToStaticMarkup(<ModeResultScreen result={result} onRestart={() => {}} />));

    expect(html).toContain("⚡ MZ 센스 테스트 결과");
    expect(html).toContain(result.profile.name);
    expect(html).toContain("굳이 말 안 해도, 이건 네가 낫다");
    expect(html).toContain("한 꼬집만");
    expect(html).toContain(result.profile.whisper);
    expect(html).toContain("찰떡 궁합");
    expect(html).toContain("환장 궁합");
    expect(html).toContain("결과 공유하기");
    expect(html).toContain(result.profile.bestMatch.name);
    expect(html).toContain(result.profile.worstMatch.name);
    expect(html).not.toContain("ad-slot");
  });

  it("결과 화면은 16종 어느 유형으로도 그려진다", () => {
    for (const mbti of ["ISTJ", "ENFP", "INTP", "ESFJ", "ENTJ", "ISFP"]) {
      for (const mode of ["kids", "mz"] as const) {
        const session = playAll(mode);
        const result = { ...buildModeResult(session) };
        result.mbti = mbti;
        const html = renderToStaticMarkup(<ModeResultScreen result={result} onRestart={() => {}} />);
        expect(html.length).toBeGreaterThan(2000);
      }
    }
  });
});
