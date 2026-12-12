/**
 * 🛡️ 3단계 방어 규칙 — 서버 시계·배지·장비·상점 폴백.
 *
 * 여기서 지키는 것
 * - 10분(600초) 시계에서 '다음 습격까지' 초가 정확히 줄어든다.
 * - 보호막이면 배지가 🕊️ 평화, 아니면 🛡️ 카운트다운 / 습격 중이면 ⚔️.
 * - 무기·갑옷에 따라 3D 모양(sword/greatsword/thunder, plate/cape)이 정해진다.
 * - 서버가 닿지 않아도 상점·12종 몬스터 기본값이 있다.
 */

// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
  FALLBACK_GEAR,
  FALLBACK_MONSTERS,
  FALLBACK_SHOP,
  armorLook,
  badgeText,
  decorateLine,
  emptyDefenseState,
  fallbackComposition,
  formatCountdown,
  formatDuration,
  recallEquipment,
  rememberEquipment,
  WAVE_ANCHOR_TS,
  localWaveClock,
  secondsLeft,
  timelineFromClock,
  weaponLook,
  type DefenseState,
  type WaveClock,
} from "./taerinDefense";
import { FALLBACK_DEFENSE_LINES } from "./taerinDefense";

const CLOCK: WaveClock = {
  wave_number: 120,
  period: 600,
  duration: 75,
  active: false,
  into_sec: 260,
  ends_in: 0,
  next_wave_sec: 340,
  start_ts: 0,
  next_ts: 0,
  label: "11바퀴 1번째 습격",
};

describe("웨이브 시계", () => {
  it("다음 습격까지 남은 초를 1초 단위로 센다", () => {
    const timeline = timelineFromClock(CLOCK, 1_000_000);
    expect(timeline.active).toBe(false);
    expect(secondsLeft(timeline, 1_000_000)).toBe(340);
    expect(secondsLeft(timeline, 1_030_000)).toBe(310);
    expect(secondsLeft(timeline, 2_000_000)).toBe(0);
  });

  it("습격 중이면 끝나는 시각까지 센다", () => {
    const active: WaveClock = { ...CLOCK, active: true, into_sec: 25, ends_in: 50 };
    const timeline = timelineFromClock(active, 5_000);
    expect(timeline.active).toBe(true);
    expect(secondsLeft(timeline, 5_000)).toBe(50);
    expect(secondsLeft(timeline, 25_000)).toBe(30);
  });

  it("MM:SS · 시간/분 표기", () => {
    expect(formatCountdown(340)).toBe("05:40");
    expect(formatCountdown(0)).toBe("00:00");
    expect(formatDuration(24 * 3600)).toBe("24시간");
    expect(formatDuration(12 * 3600 + 600)).toBe("12시간 10분");
    expect(formatDuration(240)).toBe("4분");
  });
});

describe("상단 배지", () => {
  const state: DefenseState = emptyDefenseState();

  it("보호막이면 🕊️ 평화 상태", () => {
    const timeline = timelineFromClock(CLOCK, 0);
    const peace: DefenseState = {
      ...state,
      shield: { ...state.shield, active: true, remaining_sec: 24 * 3600, mode: "party" },
    };
    expect(badgeText(peace, timeline, 0)).toContain("🕊️ 마을 평화 상태");
    expect(badgeText(peace, timeline, 0)).toContain("24시간");
  });

  it("아니면 🛡️ 다음 습격까지, 습격 중이면 ⚔️", () => {
    const timeline = timelineFromClock(CLOCK, 0);
    expect(badgeText(state, timeline, 0)).toBe("🛡️ 다음 습격까지 05:40");
    const active = timelineFromClock({ ...CLOCK, active: true, ends_in: 42 }, 0);
    expect(badgeText(state, active, 0)).toBe("⚔️ 습격 중! 00:42");
  });
});

describe("방어선·웨이브 기본값", () => {
  it("방어선 3종은 0~3단계이고 다음 단계 값을 알려 준다", () => {
    expect(FALLBACK_DEFENSE_LINES.map((line) => line.id)).toEqual(["police", "swat", "turret"]);
    for (const line of FALLBACK_DEFENSE_LINES) {
      expect(line.levels).toHaveLength(4);
      const level2 = decorateLine(line, 2);
      expect(level2.current).toBe(2);
      expect(level2.next?.level).toBe(3);
      expect(level2.maxed).toBe(false);
      const maxed = decorateLine(line, 3);
      expect(maxed.maxed).toBe(true);
      expect(maxed.next).toBeNull();
    }
  });

  it("웨이브 무리는 12종을 돌아가며 5~8마리", () => {
    expect(FALLBACK_MONSTERS).toHaveLength(12);
    const firsts = new Set<string>();
    for (let number = 0; number < 12; number += 1) {
      const wave = fallbackComposition(number);
      expect(wave.length).toBeGreaterThanOrEqual(5);
      expect(wave.length).toBeLessThanOrEqual(8);
      firsts.add(wave[0]?.id ?? "");
      expect(wave.map((entry) => entry.id)).toEqual(fallbackComposition(number).map((entry) => entry.id));
    }
    expect(firsts.size).toBe(12);
  });

  it("서버가 닿지 않아도 교환소에 변신·무기·갑옷·가구가 있다", () => {
    const kinds = new Set(FALLBACK_SHOP.items.map((entry) => entry.kind));
    expect(kinds).toEqual(new Set(["potion", "weapon", "armor", "furniture"]));
    expect(FALLBACK_GEAR.filter((gear) => gear.slot === "weapon")).toHaveLength(2);
    expect(FALLBACK_GEAR.filter((gear) => gear.slot === "armor")).toHaveLength(2);
    expect(FALLBACK_SHOP.items.every((entry) => entry.price > 0)).toBe(true);
  });
});

describe("장비", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("무기·갑옷에 따라 3D 모양이 정해진다", () => {
    expect(weaponLook({ weapon: null, armor: null, bonus: { atk: 0, guard: 0, dark: 0, contribution: 0 } })).toBe("sword");
    expect(
      weaponLook({ weapon: "weapon-steel-greatsword", armor: null, bonus: { atk: 2, guard: 0, dark: 0, contribution: 1 } }),
    ).toBe("greatsword");
    expect(
      weaponLook({ weapon: "weapon-thunder-blade", armor: null, bonus: { atk: 3, guard: 0, dark: 1, contribution: 1 } }),
    ).toBe("thunder");
    expect(armorLook({ weapon: null, armor: null, bonus: { atk: 0, guard: 0, dark: 0, contribution: 0 } })).toBeNull();
    expect(
      armorLook({ weapon: null, armor: "armor-guardian-plate", bonus: { atk: 0, guard: 2, dark: 0, contribution: 2 } }),
    ).toBe("plate");
    expect(
      armorLook({ weapon: null, armor: "armor-starlight-cape", bonus: { atk: 0, guard: 1, dark: 1, contribution: 2 } }),
    ).toBe("cape");
  });

  it("장비를 기기에 남기고 다시 읽는다 (필드에서도 같은 무기)", () => {
    rememberEquipment({
      weapon: "weapon-thunder-blade",
      armor: "armor-starlight-cape",
      bonus: { atk: 3, guard: 1, dark: 2, contribution: 3 },
    });
    const back = recallEquipment();
    expect(back.weapon).toBe("weapon-thunder-blade");
    expect(back.armor).toBe("armor-starlight-cape");
    expect(back.bonus.atk).toBe(3);
  });

  it("저장된 장비가 없으면 기본값", () => {
    expect(recallEquipment().weapon).toBeNull();
    window.localStorage.setItem("taerin:defense:gear", "깨진 값");
    expect(recallEquipment().weapon).toBeNull();
  });
});

describe("현지 시계 웨이브 (v3.5.0)", () => {
  // 2026-12-13 사용자 피드백: "타이머가 10:00 에 멈춰 있다".
  it("서버가 닿지 않아도 1초마다 줄어든다 — 같은 웨이브 안에서 남은 초가 1씩 감소", () => {
    const base = (WAVE_ANCHOR_TS + 600 * 300 + 120) * 1000; // 어떤 10분 칸의 2분 지점
    const a = localWaveClock(base);
    const b = localWaveClock(base + 1000);
    expect(a.active).toBe(false);
    expect(b.next_wave_sec).toBe(a.next_wave_sec - 1);
    expect(a.next_wave_sec).toBe(480);
  });

  it("10분마다(00·10·20…분) 새 습격이 열리고 75초 동안 이어진다", () => {
    const startMs = (WAVE_ANCHOR_TS + 600 * 300) * 1000;
    const atStart = localWaveClock(startMs);
    expect(atStart.active).toBe(true);
    expect(atStart.wave_number).toBe(299 + 1); // 기준점이 0번째
    expect(atStart.ends_in).toBe(75);
    const during = localWaveClock(startMs + 74_000);
    expect(during.active).toBe(true);
    expect(during.ends_in).toBe(1);
    const after = localWaveClock(startMs + 75_000);
    expect(after.active).toBe(false);
    expect(after.next_wave_sec).toBe(525);
  });

  it("서버 기준점과 같은 시각에 같은 웨이브 번호를 낸다(서버 파이썬과 같은 식)", () => {
    const ts = WAVE_ANCHOR_TS + 600 * 7 + 30;
    const clock = localWaveClock(ts * 1000);
    expect(clock.wave_number).toBe(7);
    expect(clock.into_sec).toBe(30);
    expect(clock.label).toBe("8번째 습격");
  });
});
