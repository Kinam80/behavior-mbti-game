import { describe, expect, it } from "vitest";
import { MBTI_PROFILES } from "../mbtiProfiles";
import { SURVIVAL_ITEM_BY_ID, SURVIVAL_ITEMS, resolveItems } from "./items";
import { SURVIVAL_MAPS, isSurvivalMapId } from "./maps";
import { SURVIVAL_PROFILES } from "./profiles";
import { SURVIVAL_SITUATIONS, situationsForMap } from "./situations";

/**
 * 🎒 서바이벌 행동 MBTI 콘텐츠 점검.
 *
 * 기획서의 숫자(지역 6 · 아이템 28~30 · 상황 80+)와 아이 눈높이를 테스트로 고정합니다.
 * 콘텐츠를 추가해도 이 테스트가 같이 잡아 줍니다.
 */

const MBTI_TYPES = Object.keys(MBTI_PROFILES);

/** 아이 화면에 나오면 안 되는 어른 단어 */
const ADULT_WORDS = [
  "연봉",
  "회의",
  "프로젝트",
  "전략",
  "효율",
  "리스크",
  "보고서",
  "상사",
  "부서원",
  "평가",
  "성과",
  "계약",
  "투자",
  "매출",
  "클라이언트",
  "워크숍",
  "주식",
  "포인트",
];

/** 사람을 깎아내리는 말은 쓰지 않습니다. */
const BANNED_TONE = ["바보", "멍청", "찐따", "무능", "한심", "최악", "틀렸", "못했", "실패"];

describe("지역(맵)", () => {
  it("6개이고 아이디가 겹치지 않는다", () => {
    expect(SURVIVAL_MAPS).toHaveLength(6);
    expect(new Set(SURVIVAL_MAPS.map((map) => map.id)).size).toBe(6);
  });

  it("아이디·이름·소개·미리보기가 모두 채워져 있다", () => {
    for (const map of SURVIVAL_MAPS) {
      expect(map.name.length).toBeGreaterThan(1);
      expect(map.emoji.length).toBeGreaterThan(0);
      expect(map.tagline.length).toBeGreaterThan(5);
      expect(map.preview.length).toBeGreaterThan(5);
      expect(isSurvivalMapId(map.id)).toBe(true);
    }
  });

  it("이름이 겹치지 않고 기획된 6지역을 모두 담는다", () => {
    expect(new Set(SURVIVAL_MAPS.map((map) => map.name)).size).toBe(6);
    expect(SURVIVAL_MAPS.map((map) => map.id).sort()).toEqual(
      ["amazon", "arctic", "cave", "island", "space", "volcano"].sort(),
    );
  });
});

describe("아이템", () => {
  it("28~30개이고 아이디·이름이 겹치지 않는다", () => {
    expect(SURVIVAL_ITEMS.length).toBeGreaterThanOrEqual(28);
    expect(SURVIVAL_ITEMS.length).toBeLessThanOrEqual(30);
    expect(new Set(SURVIVAL_ITEMS.map((item) => item.id)).size).toBe(SURVIVAL_ITEMS.length);
    expect(new Set(SURVIVAL_ITEMS.map((item) => item.name)).size).toBe(SURVIVAL_ITEMS.length);
  });

  it("모든 아이템에 이모지와 한 줄 설명이 있다", () => {
    for (const item of SURVIVAL_ITEMS) {
      expect(item.emoji.length).toBeGreaterThan(0);
      expect(item.note.length).toBeGreaterThan(3);
      expect(item.note.length).toBeLessThanOrEqual(40);
      expect(SURVIVAL_ITEM_BY_ID[item.id]).toBe(item);
    }
  });

  it("기획서에 있던 물건이 빠지지 않았다", () => {
    const names = SURVIVAL_ITEMS.map((item) => item.name);
    for (const required of [
      "연필",
      "지우개",
      "덕트테이프",
      "손거울",
      "손전등",
      "줄넘기",
      "딸기 젤리",
      "나침반",
      "빈 물병",
      "돋보기",
      "호루라기",
      "알루미늄 호일",
      "고무줄",
      "자석",
      "우산",
      "칫솔",
      "성냥",
      "색종이",
      "실타래",
      "스티커 메모",
      "숟가락",
      "방석",
      "선글라스",
      "모기향",
      "휴대용 선풍기",
      "종이컵",
      "스카프",
      "블록",
    ]) {
      expect(names).toContain(required);
    }
  });

  it("resolveItems 는 아는 아이디만 골라 준다", () => {
    expect(resolveItems(["pencil", "nope", "mirror"]).map((item) => item.name)).toEqual(["연필", "손거울"]);
  });
});

describe("위기 상황", () => {
  it("80개 이상이고 아이디·문장이 겹치지 않는다", () => {
    expect(SURVIVAL_SITUATIONS.length).toBeGreaterThanOrEqual(80);
    expect(new Set(SURVIVAL_SITUATIONS.map((s) => s.id)).size).toBe(SURVIVAL_SITUATIONS.length);
    expect(new Set(SURVIVAL_SITUATIONS.map((s) => s.text)).size).toBe(SURVIVAL_SITUATIONS.length);
  });

  // v3.9.9 — 지역당 50개(총 300개) 하한선.
  it("지역당 50개·모두 합쳐 300개다", () => {
    expect(SURVIVAL_SITUATIONS).toHaveLength(300);
    for (const map of SURVIVAL_MAPS) {
      expect(situationsForMap(map.id).length, `${map.id} 위기 수`).toBeGreaterThanOrEqual(50);
    }
  });

  it("6개 지역에 고르게 나뉜다(지역마다 13개 이상)", () => {
    for (const map of SURVIVAL_MAPS) {
      expect(situationsForMap(map.id).length).toBeGreaterThanOrEqual(13);
    }
    expect(SURVIVAL_SITUATIONS.every((s) => isSurvivalMapId(s.map))).toBe(true);
  });

  it("지역 id 접두사와 소속이 맞는다", () => {
    const prefix: Record<string, string> = {
      amazon: "am-",
      arctic: "ar-",
      volcano: "vo-",
      island: "is-",
      cave: "ca-",
      space: "sp-",
    };
    for (const situation of SURVIVAL_SITUATIONS) {
      expect(situation.id.startsWith(prefix[situation.map])).toBe(true);
    }
  });

  it("문장은 짧고 아이 눈높이이며 느낌표로 끝난다", () => {
    for (const situation of SURVIVAL_SITUATIONS) {
      expect(situation.text.length).toBeGreaterThan(6);
      expect(situation.text.length).toBeLessThanOrEqual(70);
      expect(situation.text.trim().endsWith("!")).toBe(true);
      expect(situation.hints).toHaveLength(2);
      for (const hint of situation.hints) {
        expect(hint.length).toBeGreaterThan(5);
        expect(hint.length).toBeLessThanOrEqual(70);
      }
      expect(situation.hints[0]).not.toBe(situation.hints[1]);
    }
  });

  it("어른 단어와 깎아내리는 말이 없다", () => {
    const text = [
      ...SURVIVAL_SITUATIONS.flatMap((s) => [s.text, ...s.hints]),
      ...SURVIVAL_ITEMS.flatMap((item) => [item.name, item.note]),
    ].join(" ");
    for (const word of [...ADULT_WORDS, ...BANNED_TONE]) {
      expect(text.includes(word), `금지 단어: ${word}`).toBe(false);
    }
  });
});

describe("결과 카드", () => {
  it("16가지 MBTI 유형이 모두 있고 기본 유형과 일치한다", () => {
    expect(Object.keys(SURVIVAL_PROFILES).sort()).toEqual([...MBTI_TYPES].sort());
  });

  it("동물 별명이 겹치지 않고 칭찬 톤이 유지된다", () => {
    const profiles = Object.values(SURVIVAL_PROFILES);
    expect(new Set(profiles.map((profile) => profile.nickname)).size).toBe(profiles.length);
    for (const profile of profiles) {
      expect(profile.emoji.length).toBeGreaterThan(0);
      expect(profile.praise.length).toBeGreaterThan(30);
      expect(profile.strengths).toHaveLength(3);
      expect(profile.cheer.length).toBeGreaterThan(10);
      for (const word of BANNED_TONE) {
        expect(profile.praise.includes(word), `${profile.code} 금지 단어 ${word}`).toBe(false);
      }
    }
  });

  it("칭찬 문장이 두 문장 이상이다", () => {
    for (const profile of Object.values(SURVIVAL_PROFILES)) {
      expect(profile.praise.split(".").filter((part) => part.trim()).length).toBeGreaterThanOrEqual(2);
    }
  });
});
