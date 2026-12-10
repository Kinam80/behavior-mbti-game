import { describe, expect, it } from "vitest";
import { SHARE_TEXT, SHARE_TITLE, SHARE_URL, shareWorld } from "./taerinShare";

/** 🔗 공유 — 폰은 공유 시트, PC 는 주소 복사 */
describe("친구에게 공유하기", () => {
  it("공유 시트가 열리면 shared", async () => {
    const calls: unknown[] = [];
    const result = await shareWorld({
      share: async (data) => {
        calls.push(data);
      },
    });
    expect(result).toBe("shared");
    expect(calls[0]).toEqual({ title: SHARE_TITLE, text: SHARE_TEXT, url: SHARE_URL });
  });

  it("사용자가 공유를 그냥 닫으면 cancelled", async () => {
    const result = await shareWorld({
      share: async () => {
        const error = new Error("닫음");
        error.name = "AbortError";
        throw error;
      },
    });
    expect(result).toBe("cancelled");
  });

  it("공유를 못 쓰는 브라우저는 주소를 복사합니다", async () => {
    let copied = "";
    const result = await shareWorld({
      clipboard: {
        writeText: async (text) => {
          copied = text;
        },
      },
    });
    expect(result).toBe("copied");
    expect(copied).toBe(SHARE_URL);
  });

  it("공유도 복사도 안 되면 failed", async () => {
    expect(await shareWorld({})).toBe("failed");
    expect(
      await shareWorld({
        clipboard: {
          writeText: async () => {
            throw new Error("denied");
          },
        },
      }),
    ).toBe("failed");
  });
});
