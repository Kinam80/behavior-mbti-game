import { describe, expect, it } from "vitest";
import { KIDS_POOL, MZ_POOL } from "../data/pool/modePool";
import {
  answerModeChoice,
  buildModeResult,
  createModeSession,
  currentModeScenario,
  modeMbti,
  modeProgress,
  modeShareUrl,
  profileFor,
  type ModeSession,
} from "./modeTest";
import type { MbtiAxis, MbtiPairKey } from "../types/game";
import type { ModeKey, ModeScenario } from "../types/modeTest";

/** 축마다 정해진 수만큼 문제 은행 앞에서부터 꺼내, 매번 같은 순서로 진행합니다. */
function fixedSequence(mode: ModeKey, slots: Record<MbtiPairKey, number>): ModeScenario[] {
  const pool = mode === "kids" ? KIDS_POOL : MZ_POOL;
  const sequence: ModeScenario[] = [];
  for (const pair of ["EI", "SN", "TF", "JP"] as MbtiPairKey[]) {
    sequence.push(...pool.filter((question) => question.axis === pair).slice(0, slots[pair]));
  }
  return sequence;
}

const KIDS_SLOTS: Record<MbtiPairKey, number> = { EI: 3, SN: 3, TF: 2, JP: 2 };
const MZ_SLOTS: Record<MbtiPairKey, number> = { EI: 3, SN: 3, TF: 3, JP: 3 };

function playAll(mode: ModeKey, pick = 0): ModeSession {
  let session = createModeSession(
    mode,
    fixedSequence(mode, mode === "kids" ? KIDS_SLOTS : MZ_SLOTS),
  );
  let guard = 0;
  while (session.phase === "playing" && guard < 40) {
    const scenario = currentModeScenario(session)!;
    session = answerModeChoice(session, scenario.choices[pick % scenario.choices.length].id);
    guard += 1;
  }
  return session;
}

describe("어린이·MZ 테스트 진행", () => {
  it("세션은 첫 문제부터 시작하고 답할수록 진행률이 오른다", () => {
    const sequence = fixedSequence("kids", KIDS_SLOTS);
    const session = createModeSession("kids", sequence);
    expect(session.phase).toBe("playing");
    expect(modeProgress(session)).toEqual({ current: 1, total: 10, ratio: 0 });

    const first = currentModeScenario(session)!;
    const next = answerModeChoice(session, first.choices[0].id);
    expect(next.answers).toHaveLength(1);
    expect(modeProgress(next).current).toBe(2);
    expect(currentModeScenario(next)!.id).toBe(sequence[1].id);
  });

  it("마지막 문항을 답하면 결과 단계가 된다", () => {
    for (const mode of ["kids", "mz"] as const) {
      const finished = playAll(mode);
      expect(finished.phase, mode).toBe("result");
      expect(finished.answers).toHaveLength(mode === "kids" ? 10 : 12);
      expect(currentModeScenario(finished)).toBeNull();
    }
  });

  it("같은 문제에 같은 선택을 하면 같은 결과가 나온다 (결정적)", () => {
    for (const mode of ["kids", "mz"] as const) {
      for (const pick of [0, 1, 2]) {
        const first = modeMbti(playAll(mode, pick).answers);
        const second = modeMbti(playAll(mode, pick).answers);
        expect(first, `${mode} pick ${pick}`).toBe(second);
        expect(first).toMatch(/^[EI][SN][TF][JP]$/);
      }
    }
  });

  it("두 모드 모두 네 축의 양쪽이 실제로 선택지에서 나온다", () => {
    for (const mode of ["kids", "mz"] as const) {
      const pool = mode === "kids" ? KIDS_POOL : MZ_POOL;
      const sides: Record<MbtiAxis, number> = { E: 0, I: 0, S: 0, N: 0, T: 0, F: 0, J: 0, P: 0 };
      for (const scenario of pool) {
        for (const choice of scenario.choices) {
          for (const [axis, value] of Object.entries(choice.mbtiDelta)) {
            if ((value ?? 0) > 0) sides[axis as MbtiAxis] += value ?? 0;
          }
        }
      }
      for (const axis of Object.keys(sides) as MbtiAxis[]) {
        expect(sides[axis], `${mode} ${axis}`).toBeGreaterThanOrEqual(6);
      }
    }
  });

  it("결과는 항상 16종 중 하나의 프로필과 연결된다", () => {
    const finished = playAll("mz");
    const result = buildModeResult(finished);
    expect(result.mode).toBe("mz");
    expect(result.profile.mbti).toBe(result.mbti);
    expect(result.answerCount).toBe(12);

    // 어떤 글자가 나와도 카드가 있어야 한다
    for (const mbti of ["ESTJ", "INFP", "INTJ", "ESFP"]) {
      expect(profileFor("kids", mbti).mbti).toBe(mbti);
      expect(profileFor("mz", mbti).mbti).toBe(mbti);
    }
  });

  it("모르는 보기 아이디는 아무것도 바꾸지 않는다", () => {
    const session = createModeSession("kids", fixedSequence("kids", KIDS_SLOTS));
    expect(answerModeChoice(session, "nope")).toBe(session);
  });

  it("공유 링크는 모드 해시로 만들어진다", () => {
    expect(modeShareUrl("kids")).toBe("https://mbti.hancum.com/#/kids");
    expect(modeShareUrl("mz", "https://example.com", "/index.html")).toBe(
      "https://example.com/index.html#/mz",
    );
    expect(modeShareUrl("mz", "https://example.com", "/?c=abc")).toBe("https://example.com/#/mz");
  });
});
