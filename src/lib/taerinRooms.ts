/**
 * 🛋️ 태린이 휴게실 — 친구와 같이 노는 방 API 클라이언트.
 *
 * 사무실 서버(`api.hancum.com`)의 `/api/taerin/*` 를 부릅니다.
 * 방 상태·점수·라운드 전이는 모두 서버가 정하고, 앱은 받아서 그리기만 합니다.
 */

export const TAERIN_API_BASE = (
  import.meta.env?.VITE_TAERIN_API || "https://api.hancum.com"
).replace(/\/+$/, "");

export const TAERIN_API = `${TAERIN_API_BASE}/api/taerin`;

export type RoomStatus = "lobby" | "playing" | "finished";
export type RoomPhase = "lobby" | "playing" | "reveal" | "finished" | "intro" | "question";

export interface RoomPlayer {
  id: string;
  nickname: string;
  score: number;
  ready: boolean;
  is_host: boolean;
  picked: boolean;
  /** 🏫 학교 명찰(예: `5학년 3반 태린`) */
  nameplate: string;
  grade: number;
  class_no: number;
  /** 🏫 지금까지 맞힌 문제 수 */
  correct: number;
  /** 🏫 지금까지 문제에 쓴 시간의 합(ms) */
  total_ms: number;
  /** 🏫 이번 문제에 답했는지 */
  answered: boolean;
}

export interface RoomRank {
  rank: number;
  id: string;
  nickname: string;
  score: number;
  /** 🏫 학교 결과에만 붙습니다 */
  nameplate?: string;
  grade?: number;
  class_no?: number;
  correct?: number;
  total_ms?: number;
  total_questions?: number;
}

export interface RoundResult {
  round: number;
  winner_id: string | null;
  winner_nickname: string | null;
  answer: string | null;
  reason: "correct" | "timeout";
}

/** 🏫 학교 — 서버가 내려 주는 현재 교시·문항 상태 */
export interface SchoolQuestion {
  no: number;
  period: number;
  subject: string;
  prompt: string;
  choices: string[];
}

export interface SchoolRevealEntry {
  id: string;
  nickname: string;
  nameplate: string;
  answered: boolean;
  choice: number | null;
  correct: boolean;
  ms: number;
  correct_count: number;
}

export interface SchoolState {
  period: number;
  periods: number;
  questions_per_period: number;
  total_questions: number;
  question_no: number;
  subject: string | null;
  subjects: string[];
  question: SchoolQuestion | null;
  /** 정답 번호 — 정답 공개(reveal) 뒤에만 내려 옵니다 */
  answer: number | null;
  explain: string | null;
  reveal: {
    question_no: number;
    period: number;
    answer: number;
    explain: string;
    results: SchoolRevealEntry[];
  } | null;
  question_sec: number;
  intro_sec: number;
  reveal_sec: number;
}

export interface RoomState {
  code: string;
  game: string;
  status: RoomStatus;
  phase: RoomPhase;
  round: number;
  total_rounds: number;
  deadline_ms: number | null;
  server_ms: number;
  max_players: number;
  host_id: string;
  players: RoomPlayer[];
  tiles: string[];
  target: string | null;
  palette: Record<string, { label: string; hex: string }>;
  round_winner_id: string | null;
  round_result: RoundResult | null;
  result: {
    game: string;
    total_rounds: number;
    total_questions?: number;
    ranking: RoomRank[];
  } | null;
  school: SchoolState | null;
  you: {
    id: string;
    is_host: boolean;
    score: number;
    ready: boolean;
    picked: boolean;
    can_start: boolean;
    correct: number;
    total_ms: number;
    answered: boolean;
    choice: number | null;
  } | null;
}

/** 방에 들어간 뒤 받는 내 자리(코드·내 id·토큰) */
export interface Seat {
  code: string;
  playerId: string;
  token: string;
  state: RoomState;
}

export const DEFAULT_PALETTE: Record<string, { label: string; hex: string }> = {
  red: { label: "빨강", hex: "#ef4444" },
  orange: { label: "주황", hex: "#f97316" },
  yellow: { label: "노랑", hex: "#facc15" },
  green: { label: "초록", hex: "#22c55e" },
  blue: { label: "파랑", hex: "#3b82f6" },
  purple: { label: "보라", hex: "#a855f7" },
};

export class RoomError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "RoomError";
    this.status = status;
  }
}

const NICKNAME_KEY = "taerin:lounge:nickname";

export function recallNickname(): string {
  try {
    return window.localStorage.getItem(NICKNAME_KEY) ?? "";
  } catch {
    return "";
  }
}

export function rememberNickname(nickname: string): void {
  try {
    window.localStorage.setItem(NICKNAME_KEY, nickname);
  } catch {
    /* 저장을 못 해도 이번 판은 진행됩니다 */
  }
}

const TIMEOUT_MS = 8000;

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const doFetch = typeof fetch === "function" ? fetch : null;
  if (!doFetch) throw new RoomError("지금은 인터넷을 쓸 수 없어요.", 0);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await doFetch(`${TAERIN_API}${path}`, {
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
      throw new RoomError(detail, response.status);
    }
    return body as T;
  } catch (error) {
    if (error instanceof RoomError) throw error;
    throw new RoomError("서버에 닿지 못했어요. 잠시 뒤 다시 해 봐요.", 0);
  } finally {
    clearTimeout(timer);
  }
}

interface SeatBody {
  code: string;
  player_id: string;
  token: string;
  state: RoomState;
}

function toSeat(body: SeatBody): Seat {
  return { code: body.code, playerId: body.player_id, token: body.token, state: body.state };
}

export async function createRoom(
  game: string,
  nickname: string,
  maxPlayers: number,
  extra: { grade?: number; class_no?: number } = {},
): Promise<Seat> {
  const body = await request<SeatBody>("/rooms", {
    method: "POST",
    body: JSON.stringify({ game, nickname, max_players: maxPlayers, ...extra }),
  });
  return toSeat(body);
}

export async function joinRoom(
  code: string,
  nickname: string,
  extra: { grade?: number; class_no?: number } = {},
): Promise<Seat> {
  const body = await request<SeatBody>(`/rooms/${encodeURIComponent(code.trim().toUpperCase())}/join`, {
    method: "POST",
    body: JSON.stringify({ nickname, ...extra }),
  });
  return toSeat(body);
}

export async function fetchRoom(code: string, playerId: string): Promise<RoomState> {
  const body = await request<{ state: RoomState }>(
    `/rooms/${encodeURIComponent(code)}?player_id=${encodeURIComponent(playerId)}`,
  );
  return body.state;
}

export async function roomAction(
  seat: Seat,
  action: string,
  payload?: Record<string, unknown>,
): Promise<RoomState> {
  const body = await request<{ state: RoomState }>(
    `/rooms/${encodeURIComponent(seat.code)}/action`,
    {
      method: "POST",
      body: JSON.stringify({
        player_id: seat.playerId,
        token: seat.token,
        action,
        payload: payload ?? null,
      }),
    },
  );
  return body.state;
}

export async function leaveRoom(seat: Seat): Promise<RoomState | null> {
  const body = await request<{ state: RoomState | null }>(
    `/rooms/${encodeURIComponent(seat.code)}/leave`,
    {
      method: "POST",
      body: JSON.stringify({ player_id: seat.playerId, token: seat.token }),
    },
  );
  return body.state;
}

export const TOTAL_ROUNDS = 5;

/** 서버 시계 기준 남은 시간(ms). 서버가 준 server_ms 로 시계 차이를 보정합니다. */
export function remainingMs(state: RoomState, now: number = Date.now()): number {
  if (!state.deadline_ms) return 0;
  const offset = state.server_ms - now;
  return Math.max(0, state.deadline_ms - (now + offset));
}

export function colorOf(state: RoomState, id: string): { label: string; hex: string } {
  return state.palette?.[id] ?? DEFAULT_PALETTE[id] ?? { label: id, hex: "#ccc" };
}
