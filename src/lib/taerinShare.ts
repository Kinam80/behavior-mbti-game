/**
 * 🔗 태린이 지도 — 친구에게 공유하기.
 *
 * 폰에서는 `navigator.share` 로 카카오톡·문자 공유 시트를 바로 열고,
 * 지원하지 않는 브라우저(PC 등)에서는 주소를 복사해 안내 문구를 띄웁니다.
 */

export const SHARE_TITLE = "태린이의 비밀 놀이터";
export const SHARE_TEXT = "태린이 3D 마을에서 아바타 꾸미고 같이 놀자!";
export const SHARE_URL = "https://mbti.hancum.com/";

export type ShareResult = "shared" | "copied" | "cancelled" | "failed";

/** 테스트에서 갈아 끼울 수 있는 최소 모양 */
export interface ShareTarget {
  share?: (data: { title: string; text: string; url: string }) => Promise<void>;
  clipboard?: { writeText: (text: string) => Promise<void> };
}

export async function shareWorld(target: ShareTarget | undefined = globalThis.navigator): Promise<ShareResult> {
  const data = { title: SHARE_TITLE, text: SHARE_TEXT, url: SHARE_URL };

  if (target && typeof target.share === "function") {
    try {
      await target.share(data);
      return "shared";
    } catch (error) {
      // 사용자가 공유 시트를 그냥 닫은 경우 — 실패라고 말하지 않습니다.
      if ((error as { name?: string } | null)?.name === "AbortError") return "cancelled";
      // 공유가 막힌 브라우저면 복사로 이어 갑니다.
    }
  }

  try {
    if (!target?.clipboard) return "failed";
    await target.clipboard.writeText(SHARE_URL);
    return "copied";
  } catch {
    return "failed";
  }
}
