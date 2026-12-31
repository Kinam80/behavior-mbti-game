/**
 * 🆔 익명 영구 방문자 id(`vid`, v3.18.4) — 로그인·이름 수집 없이 "같은 브라우저가
 * 며칠에 걸쳐 다시 왔는지"만 셀 수 있게 하는 무작위 값입니다.
 *
 * - `localStorage["mbti:vid:v1"]` 에 영문 소문자·숫자 20자(무작위)로 저장합니다.
 * - 날이 바뀌어도 그대로 — 기존 `taerin:presence:v1` 세션 id(하루마다 새로)와 달리
 *   D1/D7 재방문을 잴 수 있습니다.
 * - 개인정보(이름·이메일·전화번호·IP 등)는 전혀 담지 않습니다. 무작위 값 하나뿐입니다.
 * - 저장을 못 하는 브라우저(사생활 보호 모드 등)에서는 이번 화면 동안만 쓰는 임시 값을
 *   돌려주고, 어디에도 남기지 않습니다.
 */

export const VISITOR_ID_KEY = "mbti:vid:v1";

/** 서버(`site_analytics_store.clean_vid`)와 같은 모양 — 영문 소문자·숫자 16~32자 */
export const VISITOR_ID_PATTERN = /^[a-z0-9]{16,32}$/;

const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

/** 저장을 못 하는 브라우저에서 이번 화면 동안만 쓰는 임시 vid */
let fallbackVid = "";

/** 무작위 vid 만들기(crypto 우선, 없으면 Math.random) */
export function createVisitorId(length = 20): string {
  let out = "";
  try {
    if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
      const bytes = new Uint8Array(length);
      crypto.getRandomValues(bytes);
      for (const byte of bytes) out += ALPHABET[byte % ALPHABET.length];
      return out;
    }
  } catch {
    /* 아래 Math.random 으로 */
  }
  for (let index = 0; index < length; index += 1) {
    out += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  }
  return out;
}

/** 저장된 vid 읽기 — 없거나 모양이 틀리면 빈 값 */
export function readStoredVisitorId(): string {
  if (typeof window === "undefined") return "";
  try {
    const raw = window.localStorage.getItem(VISITOR_ID_KEY) ?? "";
    return VISITOR_ID_PATTERN.test(raw) ? raw : "";
  } catch {
    return "";
  }
}

/**
 * 이 브라우저의 익명 영구 방문자 id — 처음 한 번만 만들고, 그 뒤로는 같은 값을 돌려줍니다.
 * 저장을 못 하면(vid 가 비면) 보내는 쪽에서 그냥 빈 값을 씁니다.
 */
export function getVisitorId(): string {
  if (typeof window === "undefined") return "";
  const stored = readStoredVisitorId();
  if (stored) return stored;
  const next = createVisitorId();
  try {
    window.localStorage.setItem(VISITOR_ID_KEY, next);
    return next;
  } catch {
    if (!fallbackVid) fallbackVid = next;
    return fallbackVid;
  }
}

/** 테스트용 — 임시 값 기억을 비웁니다. */
export function resetVisitorIdForTest(): void {
  fallbackVid = "";
}
