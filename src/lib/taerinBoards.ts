/**
 * 🗺️ 태린이 지도 — 카드에 붙는 명찰·명판 읽기.
 *
 * `GET /api/taerin/boards` 한 번으로
 * - 🏫 학교: 최근 시험 1·2·3등 명찰
 * - 📚 독서실: 명예의 명판(독서실의 1인자 · 독서실의 우주 대스타)
 * 을 받아 옵니다. 기록이 없거나 서버에 닿지 못하면 `null` 이고, 카드는 빈 칸을 그대로 둡니다.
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

export interface Boards {
  school: { plates: SchoolPlate[]; latest: { finished_at: string } | null };
  study: { plates: { first: StudyPlate; star: StudyPlate } };
}

const EMPTY: Boards = {
  school: { plates: [], latest: null },
  study: {
    plates: {
      first: { plate: "독서실의 1인자", nickname: null },
      star: { plate: "독서실의 우주 대스타", nickname: null },
    },
  },
};

export function emptyBoards(): Boards {
  return EMPTY;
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
