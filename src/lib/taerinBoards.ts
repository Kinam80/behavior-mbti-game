/**
 * 🗺️ 태린이 지도 — 카드에 붙는 명찰·명판·주간 왕관 읽기.
 *
 * `GET /api/taerin/boards` 한 번으로
 * - 🏫 학교: 최근 시험 1·2·3등 명찰
 * - 📚 독서실: 명예의 명판(독서실의 1인자 · 독서실의 우주 대스타)
 * - 👑 이번 주 왕관 리그(1등 금색 · 2등 은색 · 3등 동색, 연속 1위 별)
 * 을 받아 옵니다. 기록이 없거나 서버에 닿지 못하면 빈 값이고, 카드는 빈 칸을 그대로 둡니다.
 */

import { useEffect, useState } from "react";

export const BOARDS_API_BASE = (
  import.meta.env?.VITE_TAERIN_API || "https://api.hancum.com"
).replace(/\/+$/, "");

export interface SchoolPlate {
  rank: number;
  nickname: string;
  nameplate: string;
  grade: number;
  class_no: number;
  correct: number;
  total_ms: number;
}

export interface StudyPlate {
  plate: string;
  nickname: string | null;
  score?: number;
  solved_total?: number;
  title?: string;
}

export type Crown = "gold" | "silver" | "bronze";

export interface LeagueBadge {
  nickname: string;
  crown: Crown | null;
  rank: number | null;
  /** 연속 1위 주 수 */
  streak: number;
  /** 별 = 연속 1위 − (빨간 별 × 5) */
  stars: number;
  /** 별 5개 → 빨간 별 1개 */
  red_stars: number;
}

export interface LeagueEntry extends LeagueBadge {
  score: number;
  correct: number;
  solved: number;
  sessions: number;
}

export interface LeagueWeek {
  key: string;
  label: string;
  start: string;
  end: string;
  is_current: boolean;
}

export interface LeagueHistoryEntry {
  key: string;
  label: string;
  champion: string | null;
  players: number;
  top: { rank: number; nickname: string; score: number }[];
}

export interface League {
  week: LeagueWeek | null;
  board: LeagueEntry[];
  badges: Record<string, LeagueBadge>;
  total: number;
  history: LeagueHistoryEntry[];
}

export const EMPTY_LEAGUE: League = {
  week: null,
  board: [],
  badges: {},
  total: 0,
  history: [],
};

export interface Boards {
  school: { plates: SchoolPlate[]; latest: { finished_at: string } | null };
  study: { plates: { first: StudyPlate; star: StudyPlate } };
  league: League;
}

const EMPTY: Boards = {
  school: { plates: [], latest: null },
  study: {
    plates: {
      first: { plate: "독서실의 1인자", nickname: null },
      star: { plate: "독서실의 우주 대스타", nickname: null },
    },
  },
  league: EMPTY_LEAGUE,
};

export function emptyBoards(): Boards {
  return EMPTY;
}

export const CROWN_EMOJI: Record<Crown, string> = {
  gold: "🥇",
  silver: "🥈",
  bronze: "🥉",
};

export const CROWN_LABEL: Record<Crown, string> = {
  gold: "금색 왕관",
  silver: "은색 왕관",
  bronze: "동색 왕관",
};

/** 왕관·별·빨간 별을 짧은 글자로 — 화면 배지(title)에 씁니다. */
export function badgeText(badge: LeagueBadge | null | undefined): string {
  if (!badge) return "";
  const parts: string[] = [];
  if (badge.crown) parts.push(CROWN_LABEL[badge.crown]);
  if (badge.streak > 0) parts.push(`${badge.streak}주 연속 1위`);
  if (badge.red_stars > 0) parts.push(`빨간 별 ${badge.red_stars}개`);
  if (badge.stars > 0) parts.push(`별 ${badge.stars}개`);
  return parts.join(" · ");
}

export function hasBadge(badge: LeagueBadge | null | undefined): boolean {
  return Boolean(badge && (badge.crown || badge.streak > 0));
}

export async function fetchBoards(): Promise<Boards> {
  if (typeof fetch !== "function") return EMPTY;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const response = await fetch(`${BOARDS_API_BASE}/api/taerin/boards`, {
      signal: controller.signal,
    });
    if (!response.ok) return EMPTY;
    const body = (await response.json()) as Partial<Boards> | null;
    if (!body || typeof body !== "object") return EMPTY;
    return {
      school: {
        plates: Array.isArray(body.school?.plates) ? body.school!.plates! : [],
        latest: body.school?.latest ?? null,
      },
      study: {
        plates: {
          first: body.study?.plates?.first ?? EMPTY.study.plates.first,
          star: body.study?.plates?.star ?? EMPTY.study.plates.star,
        },
      },
      league: {
        week: body.league?.week ?? null,
        board: Array.isArray(body.league?.board) ? body.league!.board! : [],
        badges: body.league?.badges && typeof body.league.badges === "object" ? body.league.badges : {},
        total: Number(body.league?.total ?? 0),
        history: Array.isArray(body.league?.history) ? body.league!.history! : [],
      },
    };
  } catch {
    return EMPTY;
  } finally {
    clearTimeout(timer);
  }
}

/** 지도가 열릴 때 한 번 불러옵니다(실패해도 화면은 그대로). */
export function useTaerinBoards(): Boards {
  const [boards, setBoards] = useState<Boards>(EMPTY);
  useEffect(() => {
    let alive = true;
    void fetchBoards().then((next) => {
      if (alive) setBoards(next);
    });
    return () => {
      alive = false;
    };
  }, []);
  return boards;
}

/** 독서실 화면 — 주간 리그만 따로 읽습니다. */
export async function fetchLeague(): Promise<League> {
  if (typeof fetch !== "function") return EMPTY_LEAGUE;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const response = await fetch(`${BOARDS_API_BASE}/api/taerin/league`, {
      signal: controller.signal,
    });
    if (!response.ok) return EMPTY_LEAGUE;
    const body = (await response.json()) as Partial<League> | null;
    if (!body || typeof body !== "object") return EMPTY_LEAGUE;
    return {
      week: body.week ?? null,
      board: Array.isArray(body.board) ? body.board : [],
      badges: body.badges && typeof body.badges === "object" ? body.badges : {},
      total: Number(body.total ?? 0),
      history: Array.isArray(body.history) ? body.history : [],
    };
  } catch {
    return EMPTY_LEAGUE;
  } finally {
    clearTimeout(timer);
  }
}
