/**
 * 🎨 태린이 지도 · 색깔 MBTI 데이터.
 *
 * 4라운드에서 각각 20색(10색 + 10색)을 보여 주고, 고른 색이 속한 묶음의 글자를 모아
 * 네 글자(MBTI)를 만듭니다. 화면에는 두 묶음이 번갈아 나오지 않도록 **고정 시드 셔플**로
 * 섞어 배치하고, 타일마다 위치별 정답(letters)을 데이터로 남깁니다.
 *
 * - 1라운드: 진한 밤색(I) / 밝은 살구·하늘색(E)
 * - 2라운드: 애니 수채색(N) / 회색(S)
 * - 3라운드: 청록(T) / 코랄(F)
 * - 4라운드: 로열 블루(J) / 라임(P)
 *
 * 같은 색이 두 번 나오면 안 되므로 80색은 모두 다른 값입니다(테스트로 확인).
 */

export type ColorLetter = "I" | "E" | "N" | "S" | "T" | "F" | "J" | "P";
export type ColorAxis = "EI" | "SN" | "TF" | "JP";

export interface ColorGroup {
  letter: ColorLetter;
  colors: string[];
}

export interface ColorRoundDefinition {
  id: number;
  axis: ColorAxis;
  /** 고정 시드 — 같은 배열이 매번 같은 순서로 섞이게 합니다. */
  seed: number;
  groups: [ColorGroup, ColorGroup];
}

export interface ColorTile {
  color: string;
  /** 이 위치의 정답 글자 */
  letter: ColorLetter;
}

export interface ColorRound extends ColorRoundDefinition {
  /** 화면에 보이는 순서 그대로의 20칸 (위치별 정답 포함) */
  tiles: ColorTile[];
}

export const COLOR_ROUNDS: ColorRoundDefinition[] = [
  {
    id: 1,
    axis: "EI",
    seed: 1729,
    groups: [
      {
        letter: "I",
        colors: [
          "#16233F",
          "#1B2A4A",
          "#22345A",
          "#2A3F66",
          "#31496F",
          "#38537A",
          "#3F5C84",
          "#46668E",
          "#4D7098",
          "#5479A2",
        ],
      },
      {
        letter: "E",
        colors: [
          "#7FB3D5",
          "#8FC0DE",
          "#9FCCE7",
          "#AFD8F0",
          "#BFE3F7",
          "#CFEDFD",
          "#E3C9A8",
          "#EFD4B2",
          "#F7DFC0",
          "#FDE9CE",
        ],
      },
    ],
  },
  {
    id: 2,
    axis: "SN",
    seed: 4099,
    groups: [
      {
        letter: "N",
        colors: [
          "#FF9AA2",
          "#FFB7B2",
          "#FFDAC1",
          "#E2F0CB",
          "#B5EAD7",
          "#C7CEEA",
          "#A2D2FF",
          "#CDB4DB",
          "#FFC8DD",
          "#BDE0FE",
        ],
      },
      {
        letter: "S",
        colors: [
          "#3A3A3A",
          "#4E4E4E",
          "#626262",
          "#767676",
          "#8A8A8A",
          "#9E9E9E",
          "#B2B2B2",
          "#C6C6C6",
          "#DADADA",
          "#EEEEEE",
        ],
      },
    ],
  },
  {
    id: 3,
    axis: "TF",
    seed: 6221,
    groups: [
      {
        letter: "T",
        colors: [
          "#0F3B3A",
          "#154846",
          "#1B5552",
          "#21625E",
          "#276F6A",
          "#2D7C76",
          "#338982",
          "#39968E",
          "#3FA39A",
          "#45B0A6",
        ],
      },
      {
        letter: "F",
        colors: [
          "#F2A6A6",
          "#F5B3B3",
          "#F8C0C0",
          "#FBCDCD",
          "#FEDADA",
          "#F7C3A3",
          "#F9CFB2",
          "#FBDBC1",
          "#FDE7D0",
          "#FFF3DF",
        ],
      },
    ],
  },
  {
    id: 4,
    axis: "JP",
    seed: 8863,
    groups: [
      {
        letter: "J",
        colors: [
          "#12306B",
          "#1A3F86",
          "#234EA1",
          "#2C5DBC",
          "#356CD7",
          "#3E7BE6",
          "#4A8BF0",
          "#5A9BF6",
          "#6DABFA",
          "#80BBFD",
        ],
      },
      {
        letter: "P",
        colors: [
          "#2F4F0A",
          "#3D6412",
          "#4B791A",
          "#598E22",
          "#67A32A",
          "#78B838",
          "#8CCB4C",
          "#A2DD66",
          "#BAEC86",
          "#D4F7AC",
        ],
      },
    ],
  },
];

/** 작고 빠른 고정 시드 난수 (mulberry32). */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 같은 시드면 언제나 같은 순서가 나오는 셔플 (Fisher–Yates). */
export function seededShuffle<T>(items: readonly T[], seed: number): T[] {
  const random = mulberry32(seed);
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const value = result[i];
    result[i] = result[j];
    result[j] = value;
  }
  return result;
}

/** 한 묶음이 세 칸 넘게 이어지지 않게 해, 한쪽 색만 줄줄이 보이지 않도록 합니다. */
const MAX_SAME_RUN = 3;

function isWellMixed(tiles: readonly ColorTile[]): boolean {
  let run = 1;
  let longest = 1;
  let samePairs = 0;
  for (let i = 1; i < tiles.length; i += 1) {
    if (tiles[i].letter === tiles[i - 1].letter) {
      run += 1;
      samePairs += 1;
    } else {
      run = 1;
    }
    longest = Math.max(longest, run);
  }
  // 단순 교차(A,B,A,B…)가 아니고, 같은 색이 너무 길게 붙지도 않게 합니다.
  return longest <= MAX_SAME_RUN && samePairs >= 3;
}

/**
 * 한 라운드의 20칸을 만듭니다. 두 묶음을 합쳐 고정 시드로 섞고, 섞인 순서대로
 * "이 위치의 정답 글자"를 함께 남깁니다. 시드를 조금씩 바꿔 가며 같은 결과가
 * 나오는 첫 배치를 쓰므로, 화면을 새로 열어도 순서가 달라지지 않습니다.
 */
export function buildColorRound(definition: ColorRoundDefinition): ColorRound {
  const tiles: ColorTile[] = definition.groups.flatMap((group) =>
    group.colors.map((color) => ({ color, letter: group.letter })),
  );
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const shuffled = seededShuffle(tiles, definition.seed + attempt * 101);
    if (isWellMixed(shuffled)) return { ...definition, tiles: shuffled };
  }
  return { ...definition, tiles: seededShuffle(tiles, definition.seed) };
}

/** 4라운드 전체(화면에 보이는 순서·정답 포함). */
export function buildColorRounds(): ColorRound[] {
  return COLOR_ROUNDS.map(buildColorRound);
}

/** 라운드별 A/B 묶음의 글자 — 1라운드 I/E, 2라운드 N/S, 3라운드 T/F, 4라운드 J/P */
export const ROUND_LETTERS: { axis: ColorAxis; letters: [ColorLetter, ColorLetter] }[] =
  COLOR_ROUNDS.map((round) => ({
    axis: round.axis,
    letters: [round.groups[0].letter, round.groups[1].letter] as [ColorLetter, ColorLetter],
  }));

/** 고른 네 글자를 MBTI 순서(I/E · N/S · T/F · J/P) 그대로 붙입니다. */
export function buildColorCode(picks: readonly ColorLetter[]): string {
  if (picks.length !== 4) throw new Error("네 글자를 모두 골라야 해요");
  return picks.join("");
}

/** 결과 화면에서 색으로 읽어 주는 다정한 이름. */
export const COLOR_LETTER_WORDS: Record<ColorLetter, string> = {
  I: "밤하늘",
  E: "햇살",
  N: "무지개",
  S: "나무결",
  T: "청록",
  F: "코랄",
  J: "파란 리본",
  P: "새싹",
};

export function colorNickname(picks: readonly ColorLetter[]): string {
  return picks.map((letter) => COLOR_LETTER_WORDS[letter]).join(" · ");
}

/** 안내 문구 — 화면과 테스트가 같은 문장을 봅니다. */
export const COLOR_RESULT_NOTE = "재미로 보는 색깔 놀이예요";
