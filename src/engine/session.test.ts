import { describe, expect, it } from "vitest";
import { ALL_SCENARIOS, DEEP_SCENARIOS, LITE_SCENARIOS } from "../data/scenarios";
import {
  INITIAL_ENERGY,
  INITIAL_TRUST,
  answerChoice,
  buildResult,
  continueToDeep,
  createSession,
  currentScenario,
  progress,
  type SessionState,
} from "./session";

function answerWith(session: SessionState, choiceId?: string): SessionState {
  const scenario = currentScenario(session);
  if (!scenario) return session;
  const choice = choiceId ? scenario.choices.find((item) => item.id === choiceId) : undefined;
  return answerChoice(session, (choice ?? scenario.choices[0]).id);
}

function playAll(session: SessionState): SessionState {
  let next = session;
  let guard = 0;
  while (next.phase === "playing" && guard < 50) {
    next = answerWith(next);
    guard += 1;
  }
  return next;
}

describe("세션 흐름", () => {
  it("라이트 세션은 8상황, 심층 세션은 15상황으로 시작한다", () => {
    const lite = createSession("lite");
    expect(lite.sequence).toHaveLength(8);
    expect(lite.mode).toBe("lite");
    expect(lite.answers).toHaveLength(0);
    expect(lite.energy).toBe(INITIAL_ENERGY);
    expect(lite.trust).toBe(INITIAL_TRUST);
    expect(currentScenario(lite)?.id).toBe(LITE_SCENARIOS[0].id);

    const deep = createSession("deep");
    expect(deep.sequence).toHaveLength(15);
    expect(deep.mode).toBe("deep");
    expect(deep.continued).toBe(false);
  });

  it("진행률과 게이지가 선택에 따라 갱신된다", () => {
    let session = createSession("lite");
    expect(progress(session)).toEqual({ current: 1, total: 8, ratio: 0 });

    const first = currentScenario(session)!.choices[0];
    session = answerChoice(session, first.id);

    expect(session.answers).toHaveLength(1);
    expect(session.answers[0].round).toBe(1);
    expect(session.energy).toBe(
      Math.min(100, INITIAL_ENERGY + (first.resourceDelta?.energy ?? 0)),
    );
    expect(session.trust).toBe(
      Math.max(0, Math.min(100, INITIAL_TRUST + (first.resourceDelta?.trust ?? 0))),
    );
    expect(progress(session)).toMatchObject({ current: 2, total: 8 });
  });

  it("존재하지 않는 선택지는 무시한다", () => {
    const session = createSession("lite");
    const next = answerChoice(session, "없는-선택지");
    expect(next).toBe(session);
  });

  it("8상황을 모두 고르면 라이트 결과 단계가 된다", () => {
    const finished = playAll(createSession("lite"));
    expect(finished.phase).toBe("result");
    expect(finished.answers).toHaveLength(8);
    expect(currentScenario(finished)).toBeNull();

    const result = buildResult(finished);
    expect(result.mode).toBe("lite");
  });

  it("심층 세션은 라이트 상황부터 15개를 순서대로 진행한다", () => {
    const session = createSession("deep");
    expect(session.sequence[0].id).toBe(LITE_SCENARIOS[0].id);
    expect(session.sequence[8].id).toBe(DEEP_SCENARIOS[0].id);
    expect(session.sequence[14].id).toBe(DEEP_SCENARIOS[6].id);
    expect([...LITE_SCENARIOS, ...DEEP_SCENARIOS]).toHaveLength(ALL_SCENARIOS.length);
  });
});

describe("라이트 → 심층 이어하기", () => {
  it("라이트 선택과 점수를 그대로 두고 7상황을 덧붙인다", () => {
    const liteDone = playAll(createSession("lite"));
    expect(liteDone.phase).toBe("result");

    const continued = continueToDeep(liteDone);

    expect(continued.mode).toBe("deep");
    expect(continued.phase).toBe("playing");
    expect(continued.continued).toBe(true);
    expect(continued.sequence).toHaveLength(15);
    expect(continued.answers).toHaveLength(8);
    expect(continued.answers.map((answer) => answer.choice.id)).toEqual(
      liteDone.answers.map((answer) => answer.choice.id),
    );
    expect(continued.energy).toBe(liteDone.energy);
    expect(continued.trust).toBe(liteDone.trust);

    // 이어지는 첫 상황은 9번째(심층 1번째)
    expect(currentScenario(continued)?.id).toBe(DEEP_SCENARIOS[0].id);

    const next = answerWith(continued);
    expect(next.answers).toHaveLength(9);
    expect(next.answers[8].round).toBe(9);
    expect(next.answers[8].scenario.mode).toBe("deep");
  });

  it("이어하기를 마치면 15상황 기준 심층 결과가 나온다", () => {
    const continued = continueToDeep(playAll(createSession("lite")));
    const finished = playAll(continued);

    expect(finished.phase).toBe("result");
    expect(finished.answers).toHaveLength(15);
    expect(finished.answers.map((answer) => answer.round)).toEqual(
      Array.from({ length: 15 }, (_, index) => index + 1),
    );

    const result = buildResult(finished);
    expect(result.mode).toBe("deep");
    expect(result.deepResults).toHaveLength(4);
    expect(result.evidences.length).toBeGreaterThanOrEqual(2);
    // 근거에는 라이트 구간(1~8)과 심층 구간(9~15)이 모두 쓰일 수 있다.
    for (const line of result.evidences) {
      const round = Number(line.match(/^(\d+)번/)![1]);
      expect(round).toBeGreaterThanOrEqual(1);
      expect(round).toBeLessThanOrEqual(15);
    }
  });

  it("심층으로 시작한 세션은 이어하기 대상이 아니다", () => {
    const deep = createSession("deep");
    expect(continueToDeep(deep)).toBe(deep);
  });

  it("이미 이어간 세션을 다시 이어가도 중복되지 않는다", () => {
    const continued = continueToDeep(playAll(createSession("lite")));
    expect(continueToDeep(continued)).toBe(continued);
  });

  it("결과 단계가 아니면 이어할 수 없다", () => {
    const playing = createSession("lite");
    expect(continueToDeep(playing)).toBe(playing);
  });
});
