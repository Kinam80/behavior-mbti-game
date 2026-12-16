/**
 * 🏰 v3.15.0 — 방어 타워 1~5단계 밸런스 · 습격 시계 · 강화 재화 검사.
 *
 * 사용자 확정 사양(#20032): 마을 습격은 몬스터 5마리·60초, 타워 L단계는 1분에 L마리를 막아야 합니다.
 */
import { describe, expect, it } from "vitest";
import {
  RAID_MONSTER_COUNT,
  RAID_SECONDS,
  RAID_SPAWNS,
  RAID_RING,
  TOWER_LEVELS,
  TOWER_MAX_LEVEL,
  TOWER_SPOT,
  clampTowerLevel,
  nextTowerSpec,
  raidClock,
  settleTowerRaid,
  simulateTowerRaid,
  towerSpec,
  upgradeTower,
  EMPTY_TOWER_PROGRESS,
} from "./taerinTower";
import { WAVE_ANCHOR_TS } from "./taerinDefense";

describe("🏰 v3.15.0 — 방어 타워 1~5단계", () => {
  it("단계가 1~5 이고 단계마다 이름·피해·사거리·주기가 있다", () => {
    expect(TOWER_MAX_LEVEL).toBe(5);
    expect(TOWER_LEVELS.map((entry) => entry.level)).toEqual([1, 2, 3, 4, 5]);
    for (const entry of TOWER_LEVELS) {
      expect(entry.damage).toBe(entry.level);
      expect(entry.killTarget).toBe(entry.level);
      expect(entry.interval).toBe(1);
      expect(entry.range).toBeGreaterThanOrEqual(11);
      expect(entry.range).toBeLessThanOrEqual(13);
      expect(entry.name.length).toBeGreaterThan(1);
    }
  });

  it("단계 값은 1~5 로 맞춰진다(0·NaN·과대값)", () => {
    expect(clampTowerLevel(0)).toBe(1);
    expect(clampTowerLevel(Number.NaN)).toBe(1);
    expect(clampTowerLevel(9)).toBe(5);
    expect(clampTowerLevel("3")).toBe(3);
    expect(towerSpec(2).name).toBe("돌 탑");
    expect(nextTowerSpec(5)).toBeNull();
  });
});

describe("🏰 v3.15.0 — 마을 습격 5마리 · 60초", () => {
  it("몬스터는 5마리, 모두 타워에서 13m 안에서 시작한다", () => {
    expect(RAID_MONSTER_COUNT).toBe(5);
    expect(RAID_SPAWNS).toHaveLength(5);
    expect(RAID_RING).toHaveLength(5);
    for (const spawn of RAID_SPAWNS) {
      const distance = Math.hypot(spawn.x - TOWER_SPOT.x, spawn.z - TOWER_SPOT.z);
      expect(distance).toBeLessThanOrEqual(13);
      expect(distance).toBeGreaterThan(6);
    }
    for (const ring of RAID_RING) {
      const distance = Math.hypot(ring.x - TOWER_SPOT.x, ring.z - TOWER_SPOT.z);
      expect(distance).toBeLessThanOrEqual(3.6);
    }
  });

  it("10분마다 60초만 습격이다", () => {
    const startMs = WAVE_ANCHOR_TS * 1000;
    const atStart = raidClock(startMs);
    expect(atStart.active).toBe(true);
    expect(atStart.remaining_sec).toBe(60);
    const at59 = raidClock(startMs + 59_000);
    expect(at59.active).toBe(true);
    const at61 = raidClock(startMs + 61_000);
    expect(at61.active).toBe(false);
    expect(at61.next_sec).toBeGreaterThan(500);
    const nextRaid = raidClock(startMs + 600_000);
    expect(nextRaid.active).toBe(true);
    expect(nextRaid.number).toBe(atStart.number + 1);
  });
});

describe("🏰 v3.15.0 — 단계별 처치 능력(1분)", () => {
  it("L단계 타워는 1분에 정확히 L마리를 막는다", () => {
    for (const level of [1, 2, 3, 4, 5]) {
      const result = simulateTowerRaid(level, RAID_SECONDS);
      expect(result.kills, `${level}단계 처치 수`).toBe(level);
      expect(result.meetsTarget).toBe(true);
      for (const time of result.killTimes) expect(time).toBeLessThanOrEqual(RAID_SECONDS);
    }
  });

  it("5단계는 다섯 마리를 모두 막고, 마지막 처치가 60초 전에 끝난다", () => {
    const result = simulateTowerRaid(5, RAID_SECONDS);
    expect(result.kills).toBe(5);
    expect(Math.max(...result.killTimes)).toBeLessThan(RAID_SECONDS - 3);
  });

  it("1단계는 한 마리만 막는다(2마리째는 60초를 넘긴다)", () => {
    const result = simulateTowerRaid(1, RAID_SECONDS);
    expect(result.kills).toBe(1);
    const longer = simulateTowerRaid(1, RAID_SECONDS * 2);
    expect(longer.kills).toBe(2);
  });

  it("단계가 높을수록 더 빨리 잡는다", () => {
    const first = simulateTowerRaid(1, RAID_SECONDS);
    const fifth = simulateTowerRaid(5, RAID_SECONDS);
    expect(fifth.killTimes[0]!).toBeLessThan(first.killTimes[0]!);
  });
});

describe("🏰 v3.15.0 — 방어 훈장으로 1→5단계", () => {
  it("훈장이 모자라면 올릴 수 없고, 모으면 단계가 오른다", () => {
    const poor = upgradeTower({ ...EMPTY_TOWER_PROGRESS, medals: 0 });
    expect(poor.ok).toBe(false);
    expect(poor.progress.level).toBe(1);
    const rich = upgradeTower({ level: 1, medals: 3, kills: 0, best_kills: 0, last_raid: Number.NaN });
    expect(rich.ok).toBe(true);
    expect(rich.progress.level).toBe(2);
    expect(rich.progress.medals).toBe(2); // 2단계 비용 1
  });

  it("습격이 끝나면 잡은 마릿수만큼 훈장이 쌓이고, 같은 습격은 두 번 세지 않는다", () => {
    const once = settleTowerRaid({ ...EMPTY_TOWER_PROGRESS }, 12, 3);
    expect(once.medals).toBe(3);
    expect(once.kills).toBe(3);
    expect(once.best_kills).toBe(3);
    const twice = settleTowerRaid(once, 12, 3);
    expect(twice.medals).toBe(3);
    const next = settleTowerRaid(twice, 13, 5);
    expect(next.medals).toBe(8);
    expect(next.best_kills).toBe(5);
  });

  it("5단계에서는 더 올라가지 않는다", () => {
    const maxed = upgradeTower({ level: 5, medals: 99, kills: 0, best_kills: 0, last_raid: Number.NaN });
    expect(maxed.ok).toBe(false);
    expect(maxed.progress.level).toBe(5);
  });
});
