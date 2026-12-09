import { describe, expect, it } from "vitest";
import {
  COLOR_LETTER_WORDS,
  COLOR_ROUNDS,
  buildColorCode,
  buildColorRound,
  buildColorRounds,
  colorNickname,
  seededShuffle,
  type ColorLetter,
} from "./colorMbti";
import { MBTI_PROFILES } from "./mbtiProfiles";

/**
 * 색깔 MBTI 데이터 검증.
 *
 * - 라운드별 묶음 글자(1:I/E, 2:N/S, 3:T/F, 4:J/P)가 브리프와 같은지
 * - 화면에 놓인 20칸의 위치별 정답이 원래 묶음과 맞는지
 * - 고정 시드 셔플이라 순서가 매번 같은지, 단순 교차가 아닌지
 * - 4라운드 80색이 서로 겹치지 않는지
 * - 네 번의 선택 조합 16가지가 모두 16유형 프로필로 이어지는지
 */

const EXPECTED_LETTERS: Record<number, [ColorLetter, ColorLetter]> = {
  1: ["I", "E"],
  2: ["N", "S"],
  3: ["T", "F"],
  4: ["J", "P"],
};

function longestRun(letters: ColorLetter[]): number {
  let longest = 1;
  let run = 1;
  for (let i = 1; i < letters.length; i += 1) {
    run = letters[i] === letters[i - 1] ? run + 1 : 1;
    longest = Math.max(longest, run);
  }
  return longest;
}

describe("색깔 MBTI 데이터", () => {
  it("라운드마다 정해진 두 글자를 쓴다", () => {
    expect(COLOR_ROUNDS).toHaveLength(4);
    for (const round of COLOR_ROUNDS) {
      expect([round.groups[0].letter, round.groups[1].letter]).toEqual(EXPECTED_LETTERS[round.id]);
      expect(round.axis).toBe(
        { 1: "EI", 2: "SN", 3: "TF", 4: "JP" }[round.id as 1 | 2 | 3 | 4],
      );
    }
  });

  it("20칸의 위치별 정답이 원래 묶음과 정확히 맞는다", () => {
    for (const definition of COLOR_ROUNDS) {
      const round = buildColorRound(definition);
      expect(round.tiles).toHaveLength(20);

      const owner = new Map<string, ColorLetter>();
      for (const group of definition.groups) {
        expect(group.colors).toHaveLength(10);
        for (const color of group.colors) owner.set(color.toLowerCase(), group.letter);
      }

      for (const tile of round.tiles) {
        expect(tile.letter).toBe(owner.get(tile.color.toLowerCase()));
      }

      // 두 묶음이 정확히 10칸씩
      const counts = new Map<ColorLetter, number>();
      for (const tile of round.tiles) counts.set(tile.letter, (counts.get(tile.letter) ?? 0) + 1);
      expect([...counts.values()]).toEqual([10, 10]);
    }
  });

  it("고정 시드 셔플이라 새로 열어도 같은 순서가 나온다", () => {
    const first = buildColorRounds().map((round) => round.tiles.map((tile) => tile.color));
    const second = buildColorRounds().map((round) => round.tiles.map((tile) => tile.color));
    expect(first).toEqual(second);

    const items = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    expect(seededShuffle(items, 42)).toEqual(seededShuffle(items, 42));
    expect(seededShuffle(items, 42)).not.toEqual(items);
  });

  it("두 묶음이 단순 교차하지 않고 자연스럽게 섞여 있다", () => {
    for (const round of buildColorRounds()) {
      const letters = round.tiles.map((tile) => tile.letter);
      const samePairs = letters.filter((letter, index) => index > 0 && letter === letters[index - 1]);
      expect(samePairs.length).toBeGreaterThanOrEqual(3);
      expect(longestRun(letters)).toBeLessThanOrEqual(3);
      // 첫 줄부터 한쪽 색만 몰려 있지는 않다
      expect(new Set(letters.slice(0, 4)).size).toBe(2);
    }
  });

  it("80색이 서로 겹치지 않는다", () => {
    const all = buildColorRounds().flatMap((round) =>
      round.tiles.map((tile) => tile.color.toLowerCase()),
    );
    expect(all).toHaveLength(80);
    expect(new Set(all).size).toBe(80);
  });

  it("네 번의 선택으로 나오는 16가지 조합이 모두 16유형 프로필과 이어진다", () => {
    const rounds = buildColorRounds();
    const codes = new Set<string>();

    for (const a of [0, 1]) {
      for (const b of [0, 1]) {
        for (const c of [0, 1]) {
          for (const d of [0, 1]) {
            const picks: ColorLetter[] = [
              rounds[0].groups[a].letter,
              rounds[1].groups[b].letter,
              rounds[2].groups[c].letter,
              rounds[3].groups[d].letter,
            ];
            const code = buildColorCode(picks);
            expect(code).toMatch(/^[EI][NS][TF][JP]$/);
            expect(MBTI_PROFILES[code]).toBeDefined();
            expect(MBTI_PROFILES[code].title.length).toBeGreaterThan(0);
            codes.add(code);
          }
        }
      }
    }

    expect(codes.size).toBe(16);
  });

  it("네 글자가 아니면 결과를 만들지 않는다", () => {
    expect(() => buildColorCode(["I", "N"])).toThrow();
  });

  it("색 이름은 글자마다 다르고, 네 글자를 이어 붙인다", () => {
    expect(new Set(Object.values(COLOR_LETTER_WORDS)).size).toBe(8);
    expect(colorNickname(["I", "N", "F", "P"])).toBe("밤하늘 · 무지개 · 코랄 · 새싹");
  });
});
