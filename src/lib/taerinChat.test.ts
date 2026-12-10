import { describe, expect, it } from "vitest";
import {
  CHAT_HISTORY_LIMIT,
  CHAT_MAX_LENGTH,
  appendChatLine,
  cleanChatText,
  latestChatLine,
  makeChatLine,
} from "./taerinChat";

/** 💬 한마디 — 길이·공백 다듬기와 최근 몇 줄만 남기기 */
describe("태린이 마을 한마디", () => {
  it("줄바꿈·앞뒤 공백을 다듬습니다", () => {
    expect(cleanChatText("  안녕   하세요 \n")).toBe("안녕 하세요");
    expect(cleanChatText("탭\t탭")).toBe("탭 탭");
    expect(cleanChatText("")).toBe("");
    expect(cleanChatText(null)).toBe("");
    expect(cleanChatText(42)).toBe("");
  });

  it("너무 긴 말은 말풍선 크기에 맞게 자릅니다", () => {
    const long = "가".repeat(CHAT_MAX_LENGTH + 20);
    expect(Array.from(cleanChatText(long)).length).toBe(CHAT_MAX_LENGTH);
  });

  it("말풍선에 띄울 한 줄은 누가·언제·무엇을 담습니다", () => {
    const line = makeChatLine("  안녕!  ", "태린", 1000, "id-1");
    expect(line).toEqual({ id: "id-1", text: "안녕!", author: "태린", at: 1000 });
    expect(makeChatLine("안녕", "  ").author).toBe("나");
  });

  it("최근 몇 줄만 남기고, 마지막 줄이 머리 위 말풍선입니다", () => {
    let lines = appendChatLine([], makeChatLine("첫째", "나", 1));
    for (let index = 2; index <= CHAT_HISTORY_LIMIT + 3; index += 1) {
      lines = appendChatLine(lines, makeChatLine(`${index}번째`, "나", index));
    }
    expect(lines.length).toBe(CHAT_HISTORY_LIMIT);
    expect(latestChatLine(lines)?.text).toBe(`${CHAT_HISTORY_LIMIT + 3}번째`);
    expect(latestChatLine([])).toBeNull();
  });

  it("빈 말은 말풍선에 올리지 않습니다", () => {
    expect(cleanChatText("   \n  ")).toBe("");
  });
});
