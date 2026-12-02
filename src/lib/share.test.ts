import { describe, expect, it } from "vitest";
import type { MiniGameSummary } from "../types/minigame";
import {
  MAX_SHARE_TOKEN_LENGTH,
  buildChallengeText,
  buildShareUrl,
  challengeFromSummary,
  decodeChallenge,
  decodeToken,
  encodeChallenge,
  encodeToken,
  parseChallenge,
  readChallengeFromLocation,
  type SharedChallenge,
} from "./share";

const CHALLENGE: SharedChallenge = { v: 1, m: "INTJ", c: "LG", s: 812, y: 67 };

describe("도전장 토큰", () => {
  it("인코딩 → 디코딩 왕복이 값을 그대로 보존한다", () => {
    const token = encodeChallenge(CHALLENGE);
    expect(decodeChallenge(token)).toEqual(CHALLENGE);
  });

  it("URL에 그대로 넣을 수 있는 문자만 쓴다", () => {
    const token = encodeChallenge(CHALLENGE);
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(token).not.toContain("+");
    expect(token).not.toContain("/");
    expect(token).not.toContain("=");
  });

  it("한글 등 비ASCII 문자열도 토큰 왕복이 된다", () => {
    const text = "성향 챌린지 812점";
    expect(decodeToken(encodeToken(text))).toBe(text);
  });

  it("깨지거나 조작된 토큰은 null로 떨어진다", () => {
    expect(decodeChallenge(null)).toBeNull();
    expect(decodeChallenge(undefined)).toBeNull();
    expect(decodeChallenge("")).toBeNull();
    expect(decodeChallenge("!!!!not-base64!!!!")).toBeNull();
    expect(decodeChallenge("AAAA")).toBeNull();
    expect(decodeChallenge("A".repeat(MAX_SHARE_TOKEN_LENGTH + 1))).toBeNull();
  });

  it("검증을 통과하지 못한 값은 버린다", () => {
    expect(parseChallenge(null)).toBeNull();
    expect(parseChallenge("intj")).toBeNull();
    expect(parseChallenge({ ...CHALLENGE, v: 2 })).toBeNull();
    expect(parseChallenge({ ...CHALLENGE, m: "INT" })).toBeNull();
    expect(parseChallenge({ ...CHALLENGE, m: "XXXX" })).toBeNull();
    expect(parseChallenge({ ...CHALLENGE, c: "ZZ" })).toBeNull();
    expect(parseChallenge({ ...CHALLENGE, s: -1 })).toBeNull();
    expect(parseChallenge({ ...CHALLENGE, s: 1.5 })).toBeNull();
    expect(parseChallenge({ ...CHALLENGE, s: 100_000 })).toBeNull();
    expect(parseChallenge({ ...CHALLENGE, y: 101 })).toBeNull();
    expect(parseChallenge({ ...CHALLENGE, y: 50.5 })).toBeNull();
    expect(parseChallenge({ v: 1, m: "INTJ", c: "LG", s: 10 })).toBeNull();
  });

  it("유효한 값은 그대로 통과한다", () => {
    expect(parseChallenge({ v: 1, m: "ESFP", c: "AN", s: 0, y: 0 })).toEqual({
      v: 1,
      m: "ESFP",
      c: "AN",
      s: 0,
      y: 0,
    });
  });
});

describe("공유 링크", () => {
  it("주소가 주어지면 그 주소 뒤에 ?c= 로 붙는다", () => {
    const url = buildShareUrl(CHALLENGE, "https://example.com/app/");
    expect(url.startsWith("https://example.com/app/?c=")).toBe(true);
    expect(decodeChallenge(url.split("?c=")[1])).toEqual(CHALLENGE);
  });

  it("주소가 없으면 상대 경로로 만든다", () => {
    const url = buildShareUrl(CHALLENGE);
    expect(url.startsWith("?c=")).toBe(true);
  });

  it("location.search에서 도전장을 읽고, 이상한 값은 무시한다", () => {
    const token = encodeChallenge(CHALLENGE);
    expect(readChallengeFromLocation(`?c=${token}`)).toEqual(CHALLENGE);
    expect(readChallengeFromLocation(`c=${token}`)).toEqual(CHALLENGE);
    expect(readChallengeFromLocation(`?c=${token}&utm=share`)).toEqual(CHALLENGE);
    expect(readChallengeFromLocation("?c=broken")).toBeNull();
    expect(readChallengeFromLocation("?foo=1")).toBeNull();
    expect(readChallengeFromLocation("")).toBeNull();
  });

  it("미니게임 요약에서 도전장을 만들고 문구를 만든다", () => {
    const summary: MiniGameSummary = {
      score: 812,
      bestCombo: 5,
      syncRate: 67,
      rank: { grade: "A", label: "판이 읽히는 사람", blurb: "" },
      correctCount: 5,
      totalRounds: 5,
      shieldUsed: false,
    };
    const challenge = challengeFromSummary({ mbti: "INTJ", primaryCode: "LG", codes: ["LG"] }, summary);
    expect(challenge).toEqual({ v: 1, m: "INTJ", c: "LG", s: 812, y: 67 });

    const text = buildChallengeText(challenge);
    expect(text).toContain("812");
    expect(text).toContain("67%");
    expect(text).toContain("INTJ");
    expect(text).toContain("LG");
  });
});
