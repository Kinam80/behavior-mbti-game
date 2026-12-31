import type { QuizScenario } from "../data/pool/authoring";
import { drawQuiz } from "./draw";
import type { AnswerLog, GameResult, ScenarioNode } from "../types/game";
import { buildGameResult } from "./scoring";

export type StartMode = "lite" | "deep";
export type SessionPhase = "playing" | "result";

export interface SessionState {
  /** 사용자가 처음 고른 모드 (라이트로 시작했는지) */
  startMode: StartMode;
  /** 현재 진행 모드. 라이트에서 이어하면 "deep"으로 바뀝니다. */
  mode: "lite" | "deep";
  phase: SessionPhase;
  /** 이번 세션의 상황 순서 (라이트 8개, 심층 15개, 이어하기는 8+15개) */
  sequence: ScenarioNode[];
  answers: AnswerLog[];
  energy: number;
  trust: number;
  /** 라이트 결과에서 심층으로 이어갔는지 */
  continued: boolean;
}

export const INITIAL_ENERGY = 100;
export const INITIAL_TRUST = 60;
const DEFAULT_ENERGY_COST = -5;

function clamp(value: number, min = 0, max = 100): number {
  return Math.min(max, Math.max(min, value));
}

/** 이번 판에 낼 8문항(라이트) 또는 15문항(심층)을 축 균형으로 뽑습니다. */
export function createSession(startMode: StartMode, sequence?: ScenarioNode[]): SessionState {
  return {
    startMode,
    mode: startMode,
    phase: "playing",
    sequence: sequence ?? drawQuiz(startMode),
    answers: [],
    energy: INITIAL_ENERGY,
    trust: INITIAL_TRUST,
    continued: false,
  };
}

/**
 * ⚡ v3.18.3 — 첫 화면 히어로에 바로 보여 준 '가벼운 행동 MBTI(라이트)' 1번 문항과 보기를
 * 그대로 이어받아, 1번 답변을 채운 채 **질문 2번(진행률 2 / 8)** 부터 시작하는 세션을 만듭니다.
 *
 * - 첫 화면에 띄운 문항 객체(`sequence[0]`)를 세션의 1번으로 그대로 넘기므로 2~8번에서 같은 문제가
 *   다시 나오지 않습니다(새로 뽑지 않음).
 * - 없는 보기 id 이거나 문항이 없으면 `null` — 화면은 아무 일도 하지 않습니다.
 */
export function startLiteFromHero(sequence: ScenarioNode[], choiceId: string): SessionState | null {
  if (!sequence || sequence.length === 0) return null;
  const base = createSession("lite", sequence);
  const next = answerChoice(base, choiceId);
  if (next === base) return null;
  return next;
}

export function currentScenario(session: SessionState): ScenarioNode | null {
  if (session.phase !== "playing") return null;
  return session.sequence[session.answers.length] ?? null;
}

export function progress(session: SessionState): { current: number; total: number; ratio: number } {
  const total = session.sequence.length;
  const answered = session.answers.length;
  const current = Math.min(answered + 1, total);
  return { current, total, ratio: total === 0 ? 0 : answered / total };
}

export function answerChoice(session: SessionState, choiceId: string): SessionState {
  const scenario = currentScenario(session);
  if (!scenario) return session;

  const choice = scenario.choices.find((option) => option.id === choiceId);
  if (!choice) return session;

  const answers: AnswerLog[] = [
    ...session.answers,
    { round: session.answers.length + 1, scenario, choice },
  ];

  return {
    ...session,
    answers,
    energy: clamp(session.energy + (choice.resourceDelta?.energy ?? DEFAULT_ENERGY_COST)),
    trust: clamp(session.trust + (choice.resourceDelta?.trust ?? 0)),
    phase: answers.length >= session.sequence.length ? "result" : "playing",
  };
}

/**
 * 라이트 결과에서 심층 모드로 이어하기.
 * 이미 쌓은 선택/점수는 그대로 두고, 새로 뽑은 심층 15문항을 뒤에 붙입니다.
 */
export function continueToDeep(session: SessionState): SessionState {
  if (session.startMode !== "lite") return session;
  if (session.phase !== "result") return session;
  if (session.mode === "deep") return session;

  const answeredIds = new Set(session.answers.map((answer) => answer.scenario.id));
  const extra: QuizScenario[] = drawQuiz("deep").filter((question) => !answeredIds.has(question.id));

  return {
    ...session,
    mode: "deep",
    phase: "playing",
    sequence: [...session.sequence, ...extra],
    continued: true,
  };
}

export function buildResult(session: SessionState): GameResult {
  return buildGameResult(session.answers, session.mode);
}

export function isFinished(session: SessionState): boolean {
  return session.phase === "result";
}
