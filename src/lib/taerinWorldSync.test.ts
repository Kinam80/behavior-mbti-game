import { describe, expect, it } from "vitest";
import {
  clockText,
  livingMonsters,
  monsterHpRatio,
  myContribution,
  nearestMonster,
  waveBadge,
  type ServerMonster,
  type VillageWave,
} from "./taerinWorldSync";

function monster(over: Partial<ServerMonster> = {}): ServerMonster {
  return {
    id: "w1-m0",
    name: "그림자 슬라임",
    emoji: "🟣",
    look: "slime",
    boss: false,
    hp: 50,
    max_hp: 50,
    x: 0,
    z: 3,
    progress: 1,
    dead: false,
    breached: false,
    killer: "",
    ...over,
  };
}

function wave(over: Partial<VillageWave> = {}): VillageWave {
  return {
    ok: true,
    server_ms: 0,
    authority: "server",
    number: 12,
    active: true,
    remaining_sec: 64,
    next_wave_sec: 500,
    starts_in_sec: 0,
    started_at: 0,
    ends_at: 0,
    monsters: [monster()],
    turrets: [],
    contributions: [],
    alive: 1,
    ...over,
  };
}

describe("🌍 공용 웨이브 — 서버 값을 화면이 그대로 씁니다", () => {
  it("웨이브가 끝나면 살아 있는 몬스터는 0마리 (잔존 금지)", () => {
    expect(livingMonsters(wave({ active: false }))).toEqual([]);
    expect(livingMonsters(null)).toEqual([]);
  });

  it("쓰러졌거나 지나간 몬스터는 그리지 않습니다", () => {
    const living = livingMonsters(
      wave({ monsters: [monster(), monster({ id: "dead", dead: true }), monster({ id: "gone", breached: true })] }),
    );
    expect(living.map((row) => row.id)).toEqual(["w1-m0"]);
  });

  it("가장 가까운 몬스터를 고릅니다 — 죽은 몬스터는 빼고", () => {
    const list = [monster({ id: "far", x: 8 }), monster({ id: "near", x: 1 }), monster({ id: "dead", x: 0.2, dead: true })];
    expect(nearestMonster(list, 0, 0)?.id).toBe("near");
    expect(nearestMonster(list, 0, 0, 0.5)).toBeNull();
  });

  it("배지 문구 — 습격 중에는 남은 시간, 평화면 다음 습격까지", () => {
    expect(waveBadge(wave({ remaining_sec: 65 }))).toBe("⚔️ 습격 중! 01:05");
    expect(waveBadge(wave({ active: false, next_wave_sec: 300 }))).toBe("🛡️ 다음 습격까지 05:00");
    expect(clockText(-5)).toBe("00:00");
  });

  it("내 기여도 — 서버가 센 피해·처치", () => {
    const list = wave({ contributions: [{ nickname: "태린", damage: 120, kills: 2 }] });
    expect(myContribution(list, "태린")).toEqual({ nickname: "태린", damage: 120, kills: 2 });
    expect(myContribution(list, "친구")).toEqual({ nickname: "친구", damage: 0, kills: 0 });
  });

  it("몬스터 HP 비율은 0~1", () => {
    expect(monsterHpRatio(monster({ hp: 25 }))).toBe(0.5);
    expect(monsterHpRatio(monster({ hp: 0 }))).toBe(0);
    expect(monsterHpRatio(monster({ hp: 999 }))).toBe(1);
  });
});
