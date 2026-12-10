import { readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_VOLUME,
  MIX_FILES,
  MIX_LEVELS,
  VOLUME_KEY,
  channelTarget,
  normalizeVolume,
  readStoredMuted,
  readStoredVolume,
  saveStoredMuted,
  saveStoredVolume,
  volumeLabel,
  type VolumeStorage,
} from "./taerinWorldMix";

const TOWN_AUDIO = new URL("../../public/taerin-audio/town/", import.meta.url);

function memoryStorage(seed: Record<string, string> = {}): VolumeStorage & {
  data: Record<string, string>;
} {
  const data = { ...seed };
  return {
    data,
    getItem: (key) => (key in data ? data[key]! : null),
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

/**
 * 🔊 길 위의 소리 — 은은한 균형, 걸을 때만 나는 발자국, 저장되는 전체 음량.
 */
describe("태린이 마을 소리 균형", () => {
  it("기본 음량은 50% 이고, 내부 균형은 BGM 0.25 · 발자국 0.25 · 차/비/바람 0.20", () => {
    expect(DEFAULT_VOLUME).toBe(50);
    expect(MIX_LEVELS.bgm).toBe(0.25);
    expect(MIX_LEVELS.step).toBe(0.25);
    expect(MIX_LEVELS.traffic).toBe(0.2);
    expect(MIX_LEVELS.rain).toBe(0.2);
    expect(MIX_LEVELS.wind).toBe(0.18);
  });

  it("걸을 때만 발자국이 나고, 바닥에 따라 소리가 바뀐다", () => {
    const walk = { walking: true, surface: "road" as const, speed: 2.4, traffic: 0, rain: 0, wind: 0 };
    expect(channelTarget("stepRoad", walk)).toBeCloseTo(0.25, 5);
    expect(channelTarget("stepGrass", walk)).toBe(0);
    expect(channelTarget("stepRoad", { ...walk, surface: "grass" })).toBe(0);
    expect(channelTarget("stepGrass", { ...walk, surface: "grass" })).toBeCloseTo(0.25, 5);
    // 멈추면 즉시 0
    expect(channelTarget("stepRoad", { ...walk, walking: false, speed: 0 })).toBe(0);
  });

  it("차·비·바람은 거리·세기에 비례해 은은히 커진다", () => {
    const idle = { walking: false, surface: "grass" as const, speed: 0, traffic: 0, rain: 0, wind: 0 };
    expect(channelTarget("traffic", idle)).toBe(0);
    expect(channelTarget("traffic", { ...idle, traffic: 0.5 })).toBeCloseTo(0.1, 5);
    expect(channelTarget("traffic", { ...idle, traffic: 1 })).toBeCloseTo(0.2, 5);
    expect(channelTarget("rain", { ...idle, rain: 1 })).toBeCloseTo(0.2, 5);
    expect(channelTarget("wind", { ...idle, wind: 1 })).toBeCloseTo(0.18, 5);
    // BGM 은 늘 같은 균형
    expect(channelTarget("bgm", idle)).toBeCloseTo(0.25, 5);
  });

  it("전체 음량은 0~100 정수로 저장·복원된다", () => {
    expect(normalizeVolume(-10)).toBe(0);
    expect(normalizeVolume(140)).toBe(100);
    expect(normalizeVolume(50.4)).toBe(50);
    expect(normalizeVolume(Number.NaN)).toBe(DEFAULT_VOLUME);
    expect(volumeLabel(0)).toBe("0%");
    expect(volumeLabel(37)).toBe("37%");

    const storage = memoryStorage();
    expect(readStoredVolume(storage)).toBe(DEFAULT_VOLUME);
    expect(saveStoredVolume(66, storage)).toBe(66);
    expect(storage.data[VOLUME_KEY]).toBe("66");
    expect(readStoredVolume(storage)).toBe(66);

    expect(readStoredMuted(storage)).toBe(false);
    saveStoredMuted(true, storage);
    expect(readStoredMuted(storage)).toBe(true);
  });
});

describe("태린이 마을 음원 파일", () => {
  it("6종 mp3 가 public/taerin-audio/town/ 에 실제로 들어 있다", () => {
    expect(Object.keys(MIX_FILES)).toEqual([
      "bgm",
      "stepRoad",
      "stepGrass",
      "traffic",
      "rain",
      "wind",
    ]);
    for (const name of Object.values(MIX_FILES)) {
      const path = new URL(name, TOWN_AUDIO);
      const size = statSync(path).size;
      expect(size).toBeGreaterThan(20_000);
      expect(size).toBeLessThan(300_000);
      const head = readFileSync(path).subarray(0, 3);
      const isId3 = head.toString("latin1") === "ID3";
      const isFrame = head[0] === 0xff && (head[1] & 0xe0) === 0xe0;
      expect(isId3 || isFrame).toBe(true);
    }
  });

  it("배경음악은 6초 하이라이트가 아니라 18초 루프 전체다", () => {
    const size = statSync(new URL("bgm-loop.mp3", TOWN_AUDIO)).size;
    expect(size).toBeGreaterThan(120_000);
  });

  it("출처와 CC0 라이선스를 README 에 적어 둔다", () => {
    const readme = readFileSync(new URL("README.md", TOWN_AUDIO)).toString("utf8");
    expect(readme).toContain("CC0");
    expect(readme).toContain("freesound.org");
    for (const name of Object.values(MIX_FILES)) expect(readme).toContain(name);
  });
});
