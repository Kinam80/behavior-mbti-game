import { describe, expect, it } from "vitest";
import { INSTINCT_ROUNDS, JUDGMENT_ROUNDS } from "../data/minigameRounds";
import type { DeepCode } from "../types/game";
import type { MiniGameProfile, MiniGameRound, MiniGameRun } from "../types/minigame";
import {
  answerRound,
  buildMiniGameProfile,
  comboMultiplierFor,
  createMiniGameState,
  currentRound,
  MINI_GAME_RULES,
  pickMiniGameRounds,
  rankFor,
  speedBonusFor,
  summarize,
  syncRateOf,
  timeoutRound,
} from "./minigame";

const PROFILE: MiniGameProfile = {
  mbti: "INTJ",
  primaryCode: "LG",
  codes: ["LG", "UT", "ST", "AN"],
};

function optionForCode(run: MiniGameRun, code: DeepCode): string {
  const round = currentRound(run);
  if (!round) throw new Error("라운드가 없습니다");
  const option = round.options.find((item) => item.code === code);
  if (!option) throw new Error(`${code} 선택지가 없습니다`);
  return option.id;
}

function wrongInstinctOption(run: MiniGameRun): string {
  const round = currentRound(run);
  if (!round) throw new Error("라운드가 없습니다");
  const option = round.options.find((item) => item.code !== run.profile.primaryCode);
  if (!option) throw new Error("오답 선택지가 없습니다");
  return option.id;
}

function judgmentAnswer(run: MiniGameRun, correct: boolean): string {
  const round = currentRound(run);
  if (!round?.answerId) throw new Error("판단 라운드가 아닙니다");
  if (correct) return round.answerId;
  const wrong = round.options.find((item) => item.id !== round.answerId);
  if (!wrong) throw new Error("오답 선택지가 없습니다");
  return wrong.id;
}

/** 테스트마다 라운드 구성을 고정합니다. */
const MIXED_ROUNDS: MiniGameRound[] = [
  INSTINCT_ROUNDS[0],
  INSTINCT_ROUNDS[1],
  JUDGMENT_ROUNDS[0],
  INSTINCT_ROUNDS[2],
  JUDGMENT_ROUNDS[1],
];

describe("라운드 구성", () => {
  it("한 판은 5라운드 (성향 결단 3 + 순간 판단 2)로 만들어진다", () => {
    const rounds = pickMiniGameRounds(7);
    expect(rounds).toHaveLength(5);
    expect(rounds.filter((round) => round.kind === "instinct")).toHaveLength(3);
    expect(rounds.filter((round) => round.kind === "judgment")).toHaveLength(2);
    expect(new Set(rounds.map((round) => round.id)).size).toBe(5);
  });

  it("같은 seed면 라운드와 선택지 순서가 같다", () => {
    const a = pickMiniGameRounds(123);
    const b = pickMiniGameRounds(123);
    expect(a.map((round) => round.id)).toEqual(b.map((round) => round.id));
    expect(a.map((round) => round.options.map((option) => option.id))).toEqual(
      b.map((round) => round.options.map((option) => option.id)),
    );
  });

  it("성향 결단 라운드는 4개 코드를 모두 담고, 순간 판단은 정답이 하나다", () => {
    for (const round of INSTINCT_ROUNDS) {
      expect(round.options.map((option) => option.code).sort()).toEqual(["AN", "LG", "ST", "UT"]);
    }
    for (const round of JUDGMENT_ROUNDS) {
      expect(round.options).toHaveLength(2);
      expect(round.options.filter((option) => option.id === round.answerId)).toHaveLength(1);
    }
  });

  it("진단 결과에서 미니게임 프로필을 만든다", () => {
    const profile = buildMiniGameProfile({
      mode: "deep",
      mbti: "ENFP",
      mbtiTitle: "가능성을 터뜨리는 촉진자",
      mbtiSummary: "",
      deepResults: [
        { code: "ST", nameKo: "판읽기·전략 대응", rawScore: 10, stage: 4, summary: "" },
        { code: "LG", nameKo: "원칙·논리 정합", rawScore: 5, stage: 3, summary: "" },
      ],
      evidences: [],
    });
    expect(profile).toEqual({ mbti: "ENFP", primaryCode: "ST", codes: ["ST", "LG"] });
  });
});

describe("채점 · 콤보 · 스피드 보너스", () => {
  it("콤보 배율은 0.1씩 오르고 3배에서 멈춘다", () => {
    expect(comboMultiplierFor(0)).toBe(1);
    expect(comboMultiplierFor(1)).toBe(1);
    expect(comboMultiplierFor(2)).toBe(1.1);
    expect(comboMultiplierFor(5)).toBe(1.4);
    expect(comboMultiplierFor(25)).toBe(3);
    expect(comboMultiplierFor(100)).toBe(3);
  });

  it("스피드 보너스는 남은 시간 비율(0~60점)로 계산된다", () => {
    expect(speedBonusFor(6000)).toBe(60);
    expect(speedBonusFor(3000)).toBe(30);
    expect(speedBonusFor(0)).toBe(0);
    expect(speedBonusFor(-500)).toBe(0);
    expect(speedBonusFor(99_999)).toBe(60);
  });

  it("성향 일치 + 빠른 응답이 기본 점수와 보너스를 만든다", () => {
    const run = createMiniGameState(PROFILE, 1, { rounds: MIXED_ROUNDS });
    const first = answerRound(run, optionForCode(run, "LG"), 6000);

    expect(first.results).toHaveLength(1);
    expect(first.results[0]).toMatchObject({
      kind: "instinct",
      success: true,
      aligned: true,
      shielded: false,
      timedOut: false,
      points: 160,
      speedBonus: 60,
      multiplier: 1,
      comboAfter: 1,
    });
    expect(first.score).toBe(160);
    expect(first.bestCombo).toBe(1);
    expect(first.alignedCount).toBe(1);
    expect(first.instinctCount).toBe(1);
    expect(first.correctCount).toBe(1);
    expect(first.index).toBe(1);
  });

  it("연속 성공은 콤보 배율을 올리고 마지막 라운드에서 종료된다", () => {
    let run = createMiniGameState(PROFILE, 1, { rounds: MIXED_ROUNDS });
    run = answerRound(run, optionForCode(run, "LG"), 6000);
    run = answerRound(run, optionForCode(run, "LG"), 3000);

    expect(run.results[1]).toMatchObject({
      kind: "instinct",
      success: true,
      aligned: true,
      points: 140,
      speedBonus: 30,
      multiplier: 1.1,
      comboAfter: 2,
    });
    expect(run.score).toBe(300);
    expect(run.correctCount).toBe(2);
    expect(run.alignedCount).toBe(2);

    while (run.status === "playing") {
      const round = currentRound(run)!;
      const answer = round.kind === "instinct" ? optionForCode(run, "LG") : round.answerId!;
      run = answerRound(run, answer, 6000);
    }
    expect(run.status).toBe("finished");
    expect(run.results).toHaveLength(5);
    expect(run.bestCombo).toBe(5);
  });

  it("틀리면 콤보가 끊기고 점수를 받지 못한다", () => {
    const run = createMiniGameState(PROFILE, 1, { rounds: MIXED_ROUNDS });
    const next = answerRound(run, wrongInstinctOption(run), 5000);

    expect(next.results[0]).toMatchObject({ success: false, points: 0, comboAfter: 0, multiplier: 1 });
    expect(next.score).toBe(0);
    expect(next.combo).toBe(0);
    expect(next.correctCount).toBe(0);
    expect(next.alignedCount).toBe(0);
  });

  it("순간 판단은 정답일 때만 성공한다", () => {
    let run = createMiniGameState(PROFILE, 1, { rounds: MIXED_ROUNDS });
    run = answerRound(run, optionForCode(run, "LG"), 6000);
    run = answerRound(run, optionForCode(run, "LG"), 6000);
    expect(currentRound(run)!.kind).toBe("judgment");

    const wrong = answerRound(run, judgmentAnswer(run, false), 6000);
    expect(wrong.results[2].success).toBe(false);
    expect(wrong.results[2].kind).toBe("judgment");
    expect(wrong.combo).toBe(0);
    expect(wrong.alignedCount).toBe(2);

    const right = answerRound(run, judgmentAnswer(run, true), 6000);
    expect(right.results[2].success).toBe(true);
    expect(right.combo).toBe(3);
    // 판단 라운드는 성향 싱크로율에 포함되지 않는다.
    expect(right.instinctCount).toBe(2);
  });

  it("시간 초과는 실패로 기록되고 콤보를 끊는다", () => {
    let run = createMiniGameState(PROFILE, 1, { rounds: MIXED_ROUNDS });
    run = answerRound(run, optionForCode(run, "LG"), 6000);
    const timedOut = timeoutRound(run);

    expect(timedOut.results[1]).toMatchObject({
      timedOut: true,
      success: false,
      optionId: "",
      points: 0,
      comboAfter: 0,
    });
    expect(timedOut.status).toBe("playing");
  });

  it("없는 선택지나 이미 끝난 판은 무시한다", () => {
    const run = createMiniGameState(PROFILE, 1, { rounds: [INSTINCT_ROUNDS[0]] });
    expect(answerRound(run, "없는-선택지", 6000)).toBe(run);
    const answer = optionForCode(run, "LG");
    const finished = answerRound(run, answer, 6000);
    expect(finished.status).toBe("finished");
    expect(currentRound(finished)).toBeNull();
    expect(answerRound(finished, answer, 6000)).toBe(finished);
  });
});

describe("보호막 (실드)", () => {
  it("실수 1회를 막고 콤보를 지킨다", () => {
    let run = createMiniGameState(PROFILE, 1, { rounds: MIXED_ROUNDS, shield: true });
    run = answerRound(run, optionForCode(run, "LG"), 6000);
    expect(run.shieldRemaining).toBe(1);

    const shielded = answerRound(run, wrongInstinctOption(run), 6000);
    const result = shielded.results[1];

    expect(result.shielded).toBe(true);
    expect(result.success).toBe(false);
    expect(result.points).toBe(50);
    expect(result.speedBonus).toBe(0);
    expect(result.comboAfter).toBe(1);
    expect(shielded.combo).toBe(1);
    expect(shielded.shieldRemaining).toBe(0);
    expect(shielded.correctCount).toBe(1);
  });

  it("보호막은 한 번만 쓰고, 이후 실수는 콤보를 끊는다", () => {
    let run = createMiniGameState(PROFILE, 1, { rounds: MIXED_ROUNDS, shield: true });
    run = answerRound(run, optionForCode(run, "LG"), 6000);
    run = answerRound(run, wrongInstinctOption(run), 6000);
    expect(run.shieldRemaining).toBe(0);

    run = answerRound(run, judgmentAnswer(run, false), 6000);
    expect(run.results[2].shielded).toBe(false);
    expect(run.results[2].points).toBe(0);
    expect(run.combo).toBe(0);
  });

  it("보호막이 없으면 실드 표시가 남지 않는다", () => {
    const run = createMiniGameState(PROFILE, 1, { rounds: MIXED_ROUNDS });
    const next = answerRound(run, wrongInstinctOption(run), 6000);
    expect(next.results[0].shielded).toBe(false);
    expect(summarize(next).shieldUsed).toBe(false);
  });
});

describe("성향 싱크로율 · 요약", () => {
  it("성향 결단 라운드 중 일치한 비율이 싱크로율이 된다", () => {
    let run = createMiniGameState(PROFILE, 1, { rounds: MIXED_ROUNDS });
    run = answerRound(run, optionForCode(run, "LG"), 6000); // 일치
    run = answerRound(run, wrongInstinctOption(run), 6000); // 불일치
    expect(syncRateOf(run)).toBe(50);

    run = answerRound(run, judgmentAnswer(run, true), 6000); // 판단 (싱크 제외)
    run = answerRound(run, optionForCode(run, "LG"), 6000); // 일치
    expect(syncRateOf(run)).toBe(67);
  });

  it("요약에는 등급·콤보·정답 수가 담긴다", () => {
    let run = createMiniGameState(PROFILE, 1, { rounds: MIXED_ROUNDS, shield: true });
    while (run.status === "playing") {
      const round = currentRound(run)!;
      const answer = round.kind === "instinct" ? optionForCode(run, "LG") : round.answerId!;
      run = answerRound(run, answer, 6000);
    }
    const summary = summarize(run);

    expect(summary.score).toBe(900);
    expect(summary.bestCombo).toBe(5);
    expect(summary.syncRate).toBe(100);
    expect(summary.rank.grade).toBe("S");
    expect(summary.correctCount).toBe(5);
    expect(summary.totalRounds).toBe(5);
    expect(summary.shieldUsed).toBe(false);
  });

  it("만점은 900점이고 등급 경계가 단계별로 나뉜다", () => {
    expect(rankFor(900).grade).toBe("S");
    expect(rankFor(820).grade).toBe("S");
    expect(rankFor(819).grade).toBe("A");
    expect(rankFor(650).grade).toBe("A");
    expect(rankFor(649).grade).toBe("B");
    expect(rankFor(470).grade).toBe("B");
    expect(rankFor(469).grade).toBe("C");
    expect(rankFor(280).grade).toBe("C");
    expect(rankFor(279).grade).toBe("D");
    expect(rankFor(0).grade).toBe("D");
  });

  it("보호막을 쓴 판은 요약에 표시된다", () => {
    let run = createMiniGameState(PROFILE, 1, { rounds: MIXED_ROUNDS, shield: true });
    run = answerRound(run, wrongInstinctOption(run), 6000);
    expect(summarize(run).shieldUsed).toBe(true);
  });

  it("기본 설정은 6초 · 기본 100점 규칙을 쓴다", () => {
    expect(MINI_GAME_RULES.roundTimeMs).toBe(6000);
    expect(MINI_GAME_RULES.basePoints).toBe(100);
  });
});
