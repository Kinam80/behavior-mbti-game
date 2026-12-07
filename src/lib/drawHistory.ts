import { getStorage, readJSON, writeJSON, type StorageLike } from "./storage";

/**
 * 모드별 "최근에 낸 문항" 기록.
 *
 * 같은 사람이 연속으로 다시 풀 때 방금 본 문항이 또 나오면 문제 은행이 커진 의미가
 * 없습니다. 그래서 마지막 판(last)과 최근 기록(ids)을 브라우저에만 남겨 두고,
 * 다음 판에서 먼저 피합니다. 서버로는 아무것도 보내지 않습니다.
 */
export const DRAW_HISTORY_KEY = "bc:quiz:drawn:v1";

export interface DrawnRecord {
  /** 최근에 낸 문항 id (오래된 것부터) */
  ids: string[];
  /** 가장 최근 한 판에서 낸 문항 id */
  last: string[];
}

const EMPTY: DrawnRecord = { ids: [], last: [] };

type DrawStore = Record<string, DrawnRecord>;

function cleanList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((id): id is string => typeof id === "string" && id.length > 0);
}

export function parseDrawStore(raw: unknown): DrawStore {
  if (!raw || typeof raw !== "object") return {};
  const store: DrawStore = {};
  for (const [mode, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!value || typeof value !== "object") continue;
    const record = value as Record<string, unknown>;
    store[mode] = { ids: cleanList(record.ids), last: cleanList(record.last) };
  }
  return store;
}

export function loadDrawn(mode: string, storage: StorageLike | null = getStorage()): DrawnRecord {
  const store = parseDrawStore(readJSON<unknown>(DRAW_HISTORY_KEY, null, storage));
  return store[mode] ?? EMPTY;
}

export function saveDrawn(
  mode: string,
  record: DrawnRecord,
  storage: StorageLike | null = getStorage(),
): void {
  const store = parseDrawStore(readJSON<unknown>(DRAW_HISTORY_KEY, null, storage));
  store[mode] = { ids: [...record.ids], last: [...record.last] };
  writeJSON(DRAW_HISTORY_KEY, store, storage);
}

export function clearDrawn(mode: string, storage: StorageLike | null = getStorage()): void {
  const store = parseDrawStore(readJSON<unknown>(DRAW_HISTORY_KEY, null, storage));
  delete store[mode];
  writeJSON(DRAW_HISTORY_KEY, store, storage);
}
