import { describe, expect, it } from "vitest";
import {
  DEFAULT_GATE_SIGN,
  GATE_SUBTITLE_KEY,
  GATE_TITLE_KEY,
  GATE_TITLE_MAX,
  canEditGate,
  cleanGateTitle,
  readGateSign,
  saveGateSign,
  type GateStorage,
} from "./taerinGateSign";

function memoryStorage(seed: Record<string, string> = {}): GateStorage & { data: Record<string, string> } {
  const data = { ...seed };
  return {
    data,
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

/**
 * 🪧 입구 현판 — 기본 글자는 "태린이의 비밀 놀이터", 주인이 바꾼 글자는 기기에 남습니다.
 */
describe("입구 현판 글자", () => {
  it("기본 현판은 태린이의 비밀 놀이터", () => {
    expect(DEFAULT_GATE_SIGN.title).toBe("태린이의 비밀 놀이터");
    expect(DEFAULT_GATE_SIGN.subtitle).toContain("환영합니다");
    expect(readGateSign(memoryStorage())).toEqual(DEFAULT_GATE_SIGN);
  });

  it("빈 제목은 기본 제목으로 돌아가고, 너무 길면 자릅니다", () => {
    expect(cleanGateTitle("   ")).toBe(DEFAULT_GATE_SIGN.title);
    expect(cleanGateTitle("  태린이의   놀이터 ")).toBe("태린이의 놀이터");
    expect(Array.from(cleanGateTitle("가".repeat(40))).length).toBe(GATE_TITLE_MAX);
  });

  it("저장한 글자는 localStorage 에 남아 다시 읽힙니다", () => {
    const storage = memoryStorage();
    const saved = saveGateSign("  기남이의 비밀 놀이터  ", "오늘도 환영해요", storage);
    expect(saved.title).toBe("기남이의 비밀 놀이터");
    expect(storage.data[GATE_TITLE_KEY]).toBe("기남이의 비밀 놀이터");
    expect(storage.data[GATE_SUBTITLE_KEY]).toBe("오늘도 환영해요");
    expect(readGateSign(storage)).toEqual({ title: "기남이의 비밀 놀이터", subtitle: "오늘도 환영해요" });
  });

  it("작은 한 줄은 비워도 됩니다", () => {
    const storage = memoryStorage();
    saveGateSign("새 이름", "", storage);
    expect(readGateSign(storage).subtitle).toBe("");
    expect(readGateSign(storage).title).toBe("새 이름");
  });

  it("v3.6.0 — 아바타가 있으면 누구나 자기 현판을 고칩니다", () => {
    expect(canEditGate(true)).toBe(true);
    expect(canEditGate(false)).toBe(false);
  });

  it("현판은 닉네임별로 따로 저장됩니다", () => {
    const storage = memoryStorage();
    saveGateSign("기남이의 길", "환영해요", storage, "권기남");
    saveGateSign("친구의 길", "놀러 와요", storage, "친구");
    expect(readGateSign(storage, "권기남").title).toBe("기남이의 길");
    expect(readGateSign(storage, "친구").title).toBe("친구의 길");
    // 닉네임 없이 읽으면 기본 글자
    expect(readGateSign(storage).title).toBe(DEFAULT_GATE_SIGN.title);
    // 예전 키에 저장된 글자는 닉네임별 값이 없을 때 그대로 이어집니다
    storage.setItem(GATE_TITLE_KEY, "예전 현판");
    expect(readGateSign(storage, "새사람").title).toBe("예전 현판");
  });
});
