import { describe, expect, it } from "vitest";
import { KIDS_POOL, MZ_POOL } from "./data/pool/modePool";
import { DEEP_POOL, LITE_POOL } from "./data/pool/quizPool";
import { SURVIVAL_PROFILES } from "./data/survival/profiles";
import { WORLD_PLACES } from "./lib/taerinWorldPlaces";

/**
 * 🧠 v3.9.8 — 문제 은행 200문항 · 간판 MBTI 이름 · 서바이벌 이름 정리.
 *
 * 사용자 요청
 *  - "문항을 축당 50개씩, 4모드 800개로 늘려 줘. 한 바퀴 다 풀 때까지 같은 문제는 다시 나오면 안 돼."
 *  - "건물 간판 이름을 전부 MBTI 때 만든 이름으로 해 줘, 사람들이 MBTI인지 몰라."
 *  - "태린이 물건 고르고 측정하는 건 행동 MBTI야, 태린 이름 빼주고."
 */

const AXES = ["EI", "SN", "TF", "JP"] as const;

describe("🧠 v3.9.8 — 문제 은행 200문항", () => {
  it("네 모드 모두 축당 50문항 이상, 합계 800문항 이상", () => {
    const pools = { lite: LITE_POOL, deep: DEEP_POOL, kids: KIDS_POOL, mz: MZ_POOL };
    let total = 0;
    for (const [mode, pool] of Object.entries(pools)) {
      expect(pool.length, mode).toBeGreaterThanOrEqual(200);
      total += pool.length;
      for (const axis of AXES) {
        expect(pool.filter((question) => question.axis === axis).length, `${mode} ${axis}`).toBeGreaterThanOrEqual(50);
      }
    }
    expect(total).toBeGreaterThanOrEqual(800);
  });
});

describe("🧠 v3.9.8 — 3D 마을 간판 이름", () => {
  it("MBTI 다섯 건물이 MBTI 이름으로 서 있다", () => {
    const names = WORLD_PLACES.map((place) => place.name);
    for (const name of ["행동 MBTI", "심층 MBTI", "MZ MBTI", "어린이 MBTI", "서바이벌 행동 MBTI"]) {
      expect(names, name).toContain(name);
    }
  });

  it("옛 이름(마음 연구소·심층 연구소·센스 클럽·동물 파크·서술형 언덕)은 하나도 남지 않았다", () => {
    const names = WORLD_PLACES.map((place) => place.name);
    for (const old of ["마음 연구소", "심층 연구소", "센스 클럽", "동물 파크", "서술형 언덕"]) {
      expect(names.some((name) => name.includes(old)), old).toBe(false);
    }
  });
});

describe("🧠 v3.9.8 — 서바이벌 이름에서 '태린' 제거", () => {
  it("16종 결과 카드 문구에 '태린'이 없다", () => {
    const texts = Object.values(SURVIVAL_PROFILES).flatMap((profile) => [
      profile.nickname,
      profile.praise,
      profile.style,
      profile.cheer,
      ...profile.strengths,
    ]);
    expect(texts.filter((text) => text.includes("태린"))).toEqual([]);
  });
});
