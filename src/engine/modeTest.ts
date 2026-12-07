import { KIDS_ANIMALS } from "../data/kidsAnimals";
import { MZ_PROFILES } from "../data/mzProfiles";
import type { ModeQuestion } from "../data/pool/authoring";
import { MODE_POOLS } from "../data/pool/modePool";
import type {
  ModeAnswer,
  ModeKey,
  ModeProfile,
  ModeResult,
  ModeScenario,
} from "../types/modeTest";
import { computeMbti } from "./scoring";
import { drawModeQuestions } from "./draw";

/**
 * 어린이(kids)·MZ(mz) 테스트의 진행과 결과 계산.
 *
 * 문항은 매번 문제 은행에서 축 균형으로 새로 뽑습니다(어린이 10 · MZ 12).
 * MBTI 4축은 기존 정밀 테스트와 같은 계산기(computeMbti)를 씁니다.
 */

export const MODE_POOLS_BY_KEY: Record<ModeKey, ModeQuestion[]> = {
  kids: MODE_POOLS.kids,
  mz: MODE_POOLS.mz,
};

export const MODE_PROFILES: Record<ModeKey, Record<string, ModeProfile>> = {
  kids: KIDS_ANIMALS,
  mz: MZ_PROFILES,
};

export type ModePhase = "playing" | "result";

export interface ModeSession {
  mode: ModeKey;
  phase: ModePhase;
  /** 이번 판에 낼 문항 (뽑힌 순서) */
  sequence: ModeScenario[];
  /** 지금까지 답한 수 = 다음 문제의 번호 */
  answered: number;
  answers: ModeAnswer[];
}

export function createModeSession(mode: ModeKey, sequence?: ModeScenario[]): ModeSession {
  return {
    mode,
    phase: "playing",
    sequence: sequence ?? drawModeQuestions(mode),
    answered: 0,
    answers: [],
  };
}

export function currentModeScenario(session: ModeSession): ModeScenario | null {
  if (session.phase !== "playing") return null;
  return session.sequence[session.answered] ?? null;
}

export function modeProgress(session: ModeSession): {
  current: number;
  total: number;
  ratio: number;
} {
  const total = session.sequence.length;
  const answered = session.answers.length;
  return { current: Math.min(answered + 1, total), total, ratio: total === 0 ? 0 : answered / total };
}

export function answerModeChoice(session: ModeSession, choiceId: string): ModeSession {
  const scenario = currentModeScenario(session);
  if (!scenario) return session;
  const choice = scenario.choices.find((option) => option.id === choiceId);
  if (!choice) return session;

  const answers: ModeAnswer[] = [
    ...session.answers,
    { round: session.answers.length + 1, scenario, choice },
  ];

  return {
    ...session,
    answers,
    answered: answers.length,
    phase: answers.length >= session.sequence.length ? "result" : "playing",
  };
}

/** 결과 MBTI. 어떤 축도 건드리지 않았으면 computeMbti 기본값(I·N·T·J)을 씁니다. */
export function modeMbti(answers: readonly ModeAnswer[]): string {
  return computeMbti(answers).mbti;
}

export function profileFor(mode: ModeKey, mbti: string): ModeProfile {
  const table = MODE_PROFILES[mode];
  return table[mbti] ?? Object.values(table)[0];
}

export function buildModeResult(session: ModeSession): ModeResult {
  const mbti = modeMbti(session.answers);
  return {
    mode: session.mode,
    mbti,
    profile: profileFor(session.mode, mbti),
    answerCount: session.answers.length,
  };
}

/** 결과 공유 문구 (아이도 부모님께 그대로 보여 줄 수 있는 한 줄) */
export function modeShareText(result: ModeResult): string {
  return result.profile.shareLine;
}

/** 공유 링크: 지금 사이트의 홈 주소 + 모드 해시 */
export function modeShareUrl(mode: ModeKey, origin = "https://mbti.hancum.com/", pathname = "/"): string {
  const base = `${origin.replace(/\/+$/, "")}/${pathname.replace(/^\/+/, "")}`.replace(/[?#].*$/, "");
  return `${base}#/${mode}`;
}
