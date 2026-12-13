import { describe, expect, it } from "vitest";
import {
  DAY_PART_LABEL,
  PREVIEW_MINUTES,
  dayPartAt,
  formatKoreanClock,
  luminance,
  minutesOfDay,
  mixHex,
  previewWeather,
  resolveSky,
  skyLookAt,
  weatherAt,
  weatherIcon,
  weatherSky,
  WEATHER_BLOCK_MS,
} from "./taerinSky";

const at = (hour: number, minute = 0) => new Date(2026, 11, 10, hour, minute, 0);

/**
 * 🌦️ 실제 시각에 맞춘 24시간 하늘 · 날씨 · 시계.
 */
describe("태린이 마을 24시간 하늘", () => {
  it("시간대는 새벽 05~07 · 낮 07~17 · 노을 17~19 · 나머지 밤", () => {
    expect(dayPartAt(0)).toBe("night");
    expect(dayPartAt(4 * 60 + 59)).toBe("night");
    expect(dayPartAt(5 * 60)).toBe("dawn");
    expect(dayPartAt(6 * 60 + 59)).toBe("dawn");
    expect(dayPartAt(7 * 60)).toBe("day");
    expect(dayPartAt(16 * 60 + 59)).toBe("day");
    expect(dayPartAt(17 * 60)).toBe("dusk");
    expect(dayPartAt(18 * 60 + 59)).toBe("dusk");
    expect(dayPartAt(19 * 60)).toBe("night");
    expect(DAY_PART_LABEL.dawn).toBe("새벽");
    expect(DAY_PART_LABEL.day).toBe("낮");
    expect(DAY_PART_LABEL.dusk).toBe("노을");
    expect(DAY_PART_LABEL.night).toBe("밤");
  });

  it("낮은 밝은 하늘 + 해, 별·가로등은 꺼져 있다", () => {
    const look = skyLookAt(12 * 60);
    expect(look.part).toBe("day");
    expect(luminance(look.top)).toBeGreaterThan(0.5);
    expect(luminance(look.bottom)).toBeGreaterThan(0.8);
    expect(look.stars).toBe(0);
    expect(look.lamps).toBe(0);
    expect(look.sunDisc).toBe(1);
    expect(look.moonDisc).toBe(0);
    expect(look.night).toBe(0);
  });

  it("밤은 깊은 남색 하늘 + 별·달·가로등 불빛", () => {
    const look = skyLookAt(22 * 60);
    expect(look.part).toBe("night");
    // v3.7.0 에서 사용자 요청("밤이 너무 어두워 길·몬스터가 안 보인다")으로 남색을 한 단계 밝혔습니다.
    expect(luminance(look.top)).toBeLessThan(0.26);
    expect(luminance(look.top)).toBeGreaterThan(0.12);
    expect(look.stars).toBe(1);
    expect(look.lamps).toBe(1);
    expect(look.moonDisc).toBe(1);
    expect(look.sunDisc).toBe(0);
    expect(look.night).toBe(1);
  });

  it("새벽은 보라·분홍, 노을은 주황·금빛 계열이다", () => {
    const dawn = skyLookAt(6 * 60);
    expect(dawn.part).toBe("dawn");
    expect(dawn.stars).toBeGreaterThan(0);
    expect(dawn.stars).toBeLessThan(1);
    expect(dawn.lamps).toBeGreaterThan(0.3);
    // 지평선(분홍)이 꼭대기(보라)보다 밝다
    expect(luminance(dawn.bottom)).toBeGreaterThan(luminance(dawn.top));

    const dusk = skyLookAt(18 * 60);
    expect(dusk.part).toBe("dusk");
    expect(dusk.lamps).toBeGreaterThan(0.5);
    expect(luminance(dusk.bottom)).toBeGreaterThan(luminance(dusk.top));
  });

  it("시각이 1분 바뀌면 하늘도 조금만 바뀐다(부드럽게 이어짐)", () => {
    const before = skyLookAt(12 * 60);
    const after = skyLookAt(12 * 60 + 1);
    expect(Math.abs(luminance(before.top) - luminance(after.top))).toBeLessThan(0.02);
    expect(Math.abs(before.stars - after.stars)).toBeLessThan(0.02);
    expect(mixHex("#000000", "#ffffff", 0.5)).toBe("#808080");
  });
});

describe("태린이 마을 시계", () => {
  it("한국식으로 '오후 6:12' 처럼 읽는다", () => {
    expect(formatKoreanClock(at(18, 12)).label).toBe("오후 6:12");
    expect(formatKoreanClock(at(18, 12)).hhmm).toBe("18:12");
    expect(formatKoreanClock(at(0, 5)).label).toBe("오전 12:05");
    expect(formatKoreanClock(at(9, 7)).label).toBe("오전 9:07");
    expect(formatKoreanClock(at(12, 0)).label).toBe("오후 12:00");
    expect(formatKoreanClock(at(18, 12)).part).toBe("dusk");
  });

  it("분 단위 시각을 하루 0~1440 으로 센다", () => {
    expect(minutesOfDay(at(6, 30))).toBeCloseTo(390, 3);
    expect(minutesOfDay(at(23, 59))).toBe(1439);
  });
});

describe("태린이 마을 날씨", () => {
  it("5분마다 바뀌고, 같은 시각이면 언제 계산해도 같은 값", () => {
    const now = Date.UTC(2026, 11, 10, 9, 0, 0);
    expect(weatherAt(now)).toEqual(weatherAt(now));
    expect(weatherAt(now + 1000)).toEqual(weatherAt(now));
    expect(WEATHER_BLOCK_MS).toBe(5 * 60 * 1000);
  });

  it("날씨 값은 0~1 사이이고 세 종류 중 하나", () => {
    for (let block = 0; block < 60; block += 1) {
      const weather = weatherAt(block * WEATHER_BLOCK_MS);
      expect(["clear", "wind", "rain"]).toContain(weather.kind);
      for (const value of [weather.rain, weather.wind, weather.cloud]) {
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(1);
      }
      if (weather.kind === "clear") expect(weather.rain).toBe(0);
    }
  });

  it("비가 오면 별이 가려지고 안개가 짙어진다", () => {
    const clear = skyLookAt(22 * 60);
    const rainy = weatherSky(clear, previewWeather("rain"));
    expect(rainy.stars).toBeLessThan(clear.stars);
    expect(rainy.fogFar).toBeLessThan(clear.fogFar);
    expect(rainy.sunIntensity).toBeLessThanOrEqual(clear.sunIntensity);
  });

  it("날씨 아이콘은 시간대에 따라 해·달로 바뀐다", () => {
    expect(weatherIcon("rain", "day")).toBe("🌧️");
    expect(weatherIcon("wind", "day")).toBe("🍃");
    expect(weatherIcon("clear", "day")).toBe("☀️");
    expect(weatherIcon("clear", "night")).toBe("🌙");
    expect(weatherIcon("clear", "dawn")).toBe("🌅");
    expect(weatherIcon("clear", "dusk")).toBe("🌇");
  });

  it("미리보기는 실제 시각·날씨를 저장하지 않고 그 자리에서만 바꾼다", () => {
    const now = at(18, 12);
    const auto = resolveSky(now, "auto", "auto");
    expect(auto.look.part).toBe("dusk");

    const night = resolveSky(now, "auto", "night");
    expect(night.minutes).toBe(PREVIEW_MINUTES.night);
    expect(night.look.part).toBe("night");
    expect(formatKoreanClock(now).label).toBe("오후 6:12");

    const rainy = resolveSky(now, "rain", "day");
    expect(rainy.weather.kind).toBe("rain");
    expect(rainy.look.part).toBe("day");
  });
});
