/**
 * 📚 독서실 — 혼자 푸는 계단식 난이도 연습 API 클라이언트.
 *
 * 사무실 서버(`api.hancum.com`)의 `/api/taerin/study/*` 를 부릅니다.
 * 문제·채점·단계 상승은 서버가 정하고, 앱은 받아서 그리기만 합니다.
 */

export const STUDY_API_BASE = (
  import.meta.env?.VITE_TAERIN_API || "https://api.hancum.com"
).replace(/\/+$/, "");

export const STUDY_API = `${STUDY_API_BASE}/api/taerin/study`;

export interface StudyQuestion {
  id: string;
  level: number;
  level_name: string;
  subject: string;
  prompt: string;
  choices: string[];
  no: number;
  total: number;
}

export interface StudyResult {
  question_id: string;
  no: number;
  level: number;
  choice: number;
  answer: number;
  correct: boolean;
  explain: string;
  points: number;
}

export interface StudyLevel {
  level: number;
  name: string;
  short: string;
  emoji: string;
  points: number;
  questions: number;
}

export interface StudyState {
  ok: boolean;
  session_id: string;
  level: number;
  level_name: string;
  best_level: number;
  score: number;
  streak: number;
  correct_count: number;
  index: number;
  total: number;
  done: boolean;
  question: StudyQuestion | null;
  last_result: StudyResult | null;
  levels: StudyLevel[];
  /** answer 응답에만 붙습니다 */
  result?: StudyResult;
  leveled_up?: boolean;
}

export interface StudyRecord {
  id: number;
  nickname: string;
  score: number;
  max_level: number;
  solved_count: number;
  correct_count: number;
  created_at: string;
  duplicate: boolean;
  rank: number;
  total: number;
  best_score: number;
  best_level: number;
  solved_total: number;
  title: string;
  is_personal_best: boolean;
}

export interface StudyFinished {
  ok: boolean;
  nickname: string;
  score: number;
  max_level: number;
  solved_count: number;
  correct_count: number;
  title: string;
  record: StudyRecord | null;
}

export interface StudyBoardEntry {
  rank: number;
  nickname: string;
  score: number;
  max_level: number;
  correct_count: number;
  solved_total: number;
  title: string;
}

export interface StudyPlates {
  first: { plate: string; nickname: string | null; score?: number; title?: string };
  star: { plate: string; nickname: string | null; solved_total?: number };
}

export interface StudyLeaderboard {
  ok: boolean;
  board: StudyBoardEntry[];
  total: number;
  plates: StudyPlates;
  levels: StudyLevel[];
}

export class StudyError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "StudyError";
    this.status = status;
  }
}

const TIMEOUT_MS = 10000;

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const doFetch = typeof fetch === "function" ? fetch : null;
  if (!doFetch) throw new StudyError("지금은 인터넷을 쓸 수 없어요.", 0);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await doFetch(`${STUDY_API}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
      signal: controller.signal,
    });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const detail =
        body && typeof body === "object" && typeof (body as { detail?: unknown }).detail === "string"
          ? String((body as { detail: string }).detail)
          : "잠시 문제가 생겼어요. 다시 해 볼까요?";
      throw new StudyError(detail, response.status);
    }
    return body as T;
  } catch (error) {
    if (error instanceof StudyError) throw error;
    throw new StudyError("서버에 닿지 못했어요. 잠시 뒤 다시 해 봐요.", 0);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 연습 시작 — `grade` 0 = 계단식(Lv.1→Lv.4), 1~3 = 그 학년 문제만(섞이지 않음, v3.6.0).
 */
export async function startSession(grade = 0): Promise<StudyState> {
  return request<StudyState>("/sessions", { method: "POST", body: JSON.stringify({ grade }) });
}

/** 학년별 학업 난이도 — 화면 선택기 */
export const STUDY_GRADE_OPTIONS = [
  { grade: 0, name: "계단식", emoji: "🪜", desc: "Lv.1 → Lv.4 로 올라가요" },
  { grade: 1, name: "1학년", emoji: "🌱", desc: "Lv.1 기초 문제만" },
  { grade: 2, name: "2학년", emoji: "🌿", desc: "Lv.2 중급 문제만 · 점수 1.2배" },
  { grade: 3, name: "3학년", emoji: "🌳", desc: "Lv.3 심화 문제만 · 점수 1.5배" },
] as const;

export async function answerQuestion(sessionId: string, choice: number): Promise<StudyState> {
  return request<StudyState>(`/sessions/${encodeURIComponent(sessionId)}/answer`, {
    method: "POST",
    body: JSON.stringify({ choice }),
  });
}

export async function easierLevel(sessionId: string): Promise<StudyState> {
  return request<StudyState>(`/sessions/${encodeURIComponent(sessionId)}/level`, {
    method: "POST",
    body: JSON.stringify({ action: "down" }),
  });
}

export async function finishSession(sessionId: string, nickname: string): Promise<StudyFinished> {
  return request<StudyFinished>(`/sessions/${encodeURIComponent(sessionId)}/finish`, {
    method: "POST",
    body: JSON.stringify({ nickname }),
  });
}

export async function fetchLeaderboard(): Promise<StudyLeaderboard> {
  return request<StudyLeaderboard>("/leaderboard");
}

const NICKNAME_KEY = "taerin:study:nickname";

export function recallStudyNickname(): string {
  try {
    return window.localStorage.getItem(NICKNAME_KEY) ?? "";
  } catch {
    return "";
  }
}

export function rememberStudyNickname(nickname: string): void {
  try {
    window.localStorage.setItem(NICKNAME_KEY, nickname);
  } catch {
    /* 저장을 못 해도 이번 연습은 그대로 진행됩니다 */
  }
}
