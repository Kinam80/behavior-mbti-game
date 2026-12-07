import { normalizeEvaluation } from "../engine/survival";
import type { SurvivalEvaluation } from "../types/survival";

/**
 * 태린's 서바이벌 MBTI — AI 채점 호출.
 *
 * 사무실 서버(`api.hancum.com`)의 `POST /api/mbti-survival/evaluate`를 부릅니다.
 * 8초 안에 답이 없거나 오류가 나면 null을 돌려주고, 화면은 브라우저 자체
 * 폴백(engine/survival.localEvaluate)으로 이어서 진행합니다. 게임은 절대 멈추지 않습니다.
 */

export const SURVIVAL_API_BASE = (
  import.meta.env?.VITE_SURVIVAL_API || "https://api.hancum.com"
).replace(/\/+$/, "");

export const SURVIVAL_EVALUATE_URL = `${SURVIVAL_API_BASE}/api/mbti-survival/evaluate`;
export const SURVIVAL_TIMEOUT_MS = 8000;

export interface SurvivalEvaluateInput {
  mapName: string;
  situation: string;
  selectedItems: string[];
  freeText: string;
  round: number;
}

export interface RequestOptions {
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
}

export async function requestSurvivalEvaluation(
  input: SurvivalEvaluateInput,
  options: RequestOptions = {},
): Promise<SurvivalEvaluation | null> {
  const timeoutMs = options.timeoutMs ?? SURVIVAL_TIMEOUT_MS;
  const doFetch = options.fetchImpl ?? (typeof fetch === "function" ? fetch : null);
  if (!doFetch) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  options.signal?.addEventListener("abort", onAbort);

  try {
    const response = await doFetch(SURVIVAL_EVALUATE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        map_name: input.mapName,
        situation: input.situation,
        selected_items: input.selectedItems,
        free_text: input.freeText,
        round: input.round,
      }),
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const body: unknown = await response.json();
    if (!body || typeof body !== "object") return null;
    const record = body as Record<string, unknown>;
    if (!record.axes && !record.scores_delta && !record.scores) return null;
    return normalizeEvaluation(record);
  } catch {
    // 타임아웃·네트워크·JSON 오류 모두 조용히 폴백으로 넘깁니다.
    return null;
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", onAbort);
  }
}
