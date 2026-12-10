/**
 * 💬 태린이 지도 — 한마디(채팅).
 *
 * 지금은 **내 캐릭터 머리 위 말풍선** 하나지만, 나중에 친구들과 함께 쓰는 채팅으로
 * 늘리기 좋게 정리해 두었습니다.
 * - `ChatLine` 은 누가·언제·무슨 말을 했는지만 담습니다(그리기는 화면이 맡습니다).
 * - `appendChatLine` 은 최근 몇 줄만 남겨, 말풍선·채팅 기록 어디에 붙여도 그대로 씁니다.
 * - `cleanChatText` 가 길이·공백을 다듬어 서버로 보내기 전에도 안전합니다.
 */

export interface ChatLine {
  id: string;
  text: string;
  /** 말한 사람 (지금은 내 이름) */
  author: string;
  /** 말한 시각(ms) */
  at: number;
}

/** 한마디 최대 글자 수 — 말풍선이 화면을 덮지 않을 만큼 */
export const CHAT_MAX_LENGTH = 48;
/** 말풍선이 머리 위에 떠 있는 시간 */
export const CHAT_BUBBLE_MS = 5600;
/** 화면에 남겨 둘 최근 줄 수 */
export const CHAT_HISTORY_LIMIT = 6;

let counter = 0;

/** 줄바꿈·탭을 공백으로, 앞뒤 공백 제거, 너무 길면 자르기 */
export function cleanChatText(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const text = raw
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return "";
  return Array.from(text).slice(0, CHAT_MAX_LENGTH).join("").trim();
}

export function makeChatLine(text: string, author: string, at = Date.now(), id?: string): ChatLine {
  counter += 1;
  return {
    id: id ?? `chat-${at}-${counter}`,
    text: cleanChatText(text),
    author: author.trim() || "나",
    at,
  };
}

/** 최근 것부터 limit 줄만 남깁니다(새 줄이 뒤). */
export function appendChatLine(lines: ChatLine[], line: ChatLine, limit = CHAT_HISTORY_LIMIT): ChatLine[] {
  const next = [...lines, line];
  return next.length > limit ? next.slice(next.length - limit) : next;
}

/** 머리 위에 띄울 가장 최근 한 줄 */
export function latestChatLine(lines: ChatLine[]): ChatLine | null {
  return lines.length ? lines[lines.length - 1] : null;
}
