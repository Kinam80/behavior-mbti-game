/**
 * 🦸 동네 주민 히어로 5종 — 카탈로그·영입 조건·쿨타임·각성 안내.
 */

// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
  FALLBACK_HEROES,
  HERO_ORDER,
  cooldownText,
  emptyHeroesState,
  heroById,
  normalizeHeroes,
  readAutoAwaken,
  requirementText,
  saveAutoAwaken,
  summonBlockText,
  type HeroEntry,
} from "./taerinHeroes";

describe("히어로 카탈로그", () => {
  it("한 반장·민 선생님·서 사서·채 화가·강 장인 5명이다", () => {
    expect(HERO_ORDER).toEqual(["captain_han", "teacher_min", "librarian_seo", "painter_chae", "smith_kang"]);
    const names = FALLBACK_HEROES.map((hero) => hero.name);
    expect(names).toEqual(["한 반장", "민 선생님", "서 사서", "채 화가", "강 장인"]);
  });

  it("5명의 3D 모양·이모지·필살기가 모두 다르다", () => {
    expect(new Set(FALLBACK_HEROES.map((hero) => hero.look)).size).toBe(5);
    expect(new Set(FALLBACK_HEROES.map((hero) => hero.emoji)).size).toBe(5);
    expect(new Set(FALLBACK_HEROES.map((hero) => hero.skill.kind)).size).toBe(5);
    expect(new Set(FALLBACK_HEROES.map((hero) => hero.skill.name)).size).toBe(5);
  });

  it("히어로마다 각성 컷인 대사·건물·필살기 값이 있다", () => {
    for (const hero of FALLBACK_HEROES) {
      expect(hero.quote.length).toBeGreaterThan(3);
      expect(hero.building).toBeTruthy();
      expect(hero.title).toBeTruthy();
      expect(hero.cooldown).toBeGreaterThanOrEqual(300);
      expect(hero.skill.damage).toBeGreaterThanOrEqual(2);
      expect(hero.skill.radius).toBeGreaterThanOrEqual(4);
      expect(hero.skill.contribution).toBeGreaterThanOrEqual(1);
    }
    expect(heroById("captain_han")?.skill.kind).toBe("shockwave");
    expect(heroById("teacher_min")?.skill.kind).toBe("laser");
    expect(heroById("librarian_seo")?.skill.kind).toBe("barrier");
    expect(heroById("painter_chae")?.skill.kind).toBe("rainbow");
    expect(heroById("smith_kang")?.skill.kind).toBe("hammer");
  });
});

describe("히어로 상태", () => {
  it("서버가 닿기 전에는 5명 모두 잠겨 있고 조건을 보여 준다", () => {
    const state = emptyHeroesState();
    expect(state.live).toBe(false);
    expect(state.heroes).toHaveLength(5);
    expect(state.heroes.every((entry) => !entry.unlocked)).toBe(true);
    const smith = state.heroes.find((entry) => entry.id === "smith_kang");
    expect(smith?.progress.map((row) => row.key)).toEqual(["stars", "dark", "defense_levels", "waves"]);
  });

  it("서버 응답을 그대로 읽고, 빠진 히어로는 기본값으로 채운다", () => {
    const state = normalizeHeroes({
      ok: true,
      stars: 12,
      dark_stars: 4,
      defense_levels: 3,
      waves_defended: 2,
      wave_number: 7,
      wave_active: true,
      total: 5,
      unlocked: 1,
      heroes: [
        {
          ...FALLBACK_HEROES[0]!,
          unlocked: true,
          summons: 2,
          cooldown_sec: 0,
          ready: true,
          wave_used: false,
          capable: true,
          can_unlock: false,
          progress: [],
        },
      ],
    });
    expect(state.live).toBe(true);
    expect(state.heroes).toHaveLength(5);
    const han = state.heroes[0]!;
    expect(han.unlocked).toBe(true);
    expect(han.summons).toBe(2);
    expect(han.capable).toBe(true);
    const painter = state.heroes.find((entry) => entry.id === "painter_chae")!;
    expect(painter.unlocked).toBe(false);
    expect(painter.progress).toHaveLength(4);
    expect(state.stars).toBe(12);
    expect(state.wave_active).toBe(true);
  });

  it("쿨타임은 MM:SS 로, 조건은 사람이 읽는 문장으로 보여 준다", () => {
    expect(cooldownText(720)).toBe("12:00");
    expect(cooldownText(59)).toBe("00:59");
    expect(requirementText({ key: "stars", name: "별", emoji: "⭐", need: 6, have: 2, met: false, missing: 4 })).toBe(
      "⭐ 6",
    );
    expect(
      requirementText({ key: "defense_levels", name: "방어선", emoji: "🛡️", need: 3, have: 1, met: false, missing: 2 }),
    ).toBe("🛡️ 방어선 3단계");
  });

  it("각성 버튼 안내가 상태마다 다르다", () => {
    const base = emptyHeroesState().heroes[0]! as HeroEntry;
    expect(summonBlockText(base, true)).toBe("아직 영입하지 않았어요");
    const unlocked: HeroEntry = { ...base, unlocked: true, ready: true, capable: true };
    expect(summonBlockText(unlocked, false)).toBe("다음 습격에 각성할 수 있어요");
    expect(summonBlockText({ ...unlocked, cooldown_sec: 125 }, true)).toBe("준비 중 · 02:05");
    expect(summonBlockText({ ...unlocked, wave_used: true }, true)).toBe("이번 습격에 이미 나갔어요");
    expect(summonBlockText(unlocked, true)).toBe("각성 준비 완료");
  });
});

describe("위기 자동 각성 설정", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("처음에는 켜져 있고, 끄면 기억한다", () => {
    expect(readAutoAwaken()).toBe(true);
    saveAutoAwaken(false);
    expect(readAutoAwaken()).toBe(false);
    saveAutoAwaken(true);
    expect(readAutoAwaken()).toBe(true);
  });
});
