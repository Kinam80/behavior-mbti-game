import { normalizeAnalysis } from "../engine/survival";
import type { SurvivalAnalysis, SurvivalItem } from "../types/survival";

/**
 * 태린's 서바이벌 MBTI — 3라운드 종합 채점 호출.
 *
 * 사무실 서버(`api.hancum.com`)의 `POST /api/mbti-survival/evaluate-session`을
 * 3라운드를 마친 뒤 **한 번만** 부릅니다. 1·2라운드에서는 AI를 부르지 않습니다.
 * 15초 안에 답이 없거나 오류가 나면 null을 돌려주고, 화면은 브라우저 자체
 * 규칙 분석(`engine/survival.analyseSessionLocally`)으로 이어서 결과를 냅니다.
 * 게임은 절대 멈추지 않습니다.
 */

export const SURVIVAL_API_BASE = (
  import.meta.env?.VITE_SURVIVAL_API || "https://api.hancum.com"
).replace(/\/+$/, "");

export const SURVIVAL_SESSION_URL = `${SURVIVAL_API_BASE}/api/mbti-survival/evaluate-session`;
export const SURVIVAL_TIMEOUT_MS = 15000;

export interface SurvivalSessionRoundInput {
  round: number;
  situation: string;
  usedItems: SurvivalItem[];
  freeText: string;
}

export interface SurvivalSessionInput {
  mapName: string;
  selectedItems: SurvivalItem[];
  rounds: SurvivalSessionRoundInput[];
}

export interface RequestOptions {
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
}

/**
 * 서버 응답을 `fallback`(브라우저 규칙 분석)에 덮어 정리해 돌려줍니다.
 * 서버가 일부 항목을 빠뜨려도 화면은 여섯 항목을 모두 갖춘 결과를 그립니다.
 */
export async function requestSurvivalAnalysis(
  input: SurvivalSessionInput,
  fallback: SurvivalAnalysis,
  options: RequestOptions = {},
): Promise<SurvivalAnalysis> {
  const timeoutMs = options.timeoutMs ?? SURVIVAL_TIMEOUT_MS;
  const doFetch = options.fetchImpl ?? (typeof fetch === "function" ? fetch : null);
  if (!doFetch) return fallback;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  options.signal?.addEventListener("abort", onAbort);

  try {
    const response = await doFetch(SURVIVAL_SESSION_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        map_name: input.mapName,
        selected_items: input.selectedItems.map((item) => item.name),
        rounds: input.rounds.map((round) => ({
          round: round.round,
          situation: round.situation,
          used_items: round.usedItems.map((item) => item.name),
          free_text: round.freeText,
        })),
      }),
      signal: controller.signal,
    });
    if (!response.ok) return fallback;
    const body: unknown = await response.json();
    if (!body || typeof body !== "object") return fallback;
    const record = body as Record<string, unknown>;
    if (!record.axes && !record.summary) return fallback;
    return normalizeAnalysis(record, fallback);
  } catch {
    // 타임아웃·네트워크·JSON 오류 모두 조용히 폴백으로 넘깁니다.
    return fallback;
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", onAbort);
  }
}
