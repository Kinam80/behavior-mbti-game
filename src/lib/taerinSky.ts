/**
 * 🌤️ 태린이 마을 — **실제 시간**에 맞춘 24시간 하늘과 날씨.
 *
 * 이 파일은 three.js 를 쓰지 않는 **순수 계산**만 담습니다(테스트하기 쉽게).
 * - `skyLookAt(분)` : 하늘 위·아래 색, 안개, 해·달·별·가로등 세기를 0~24시 사이에서
 *   부드럽게 이어 붙입니다(새벽 05~07 보라·분홍 / 낮 07~17 화창 / 노을 17~19 주황·금빛 /
 *   밤 19~05 남색).
 * - `weatherAt(ms)` : 5분마다 바뀌는 맑음·바람·비 (같은 시각이면 언제 계산해도 같은 값).
 * - `formatKoreanClock` : 상단에 흐르는 작은 시계(`오후 6:12`).
 *
 * 화면(`TaerinWorld3D`)은 이 값을 3D 장면(`setLook`)과 소리 엔진에 그대로 넘깁니다.
 */

export type DayPart = "dawn" | "day" | "dusk" | "night";
export type WeatherKind = "clear" | "wind" | "rain";

export const DAY_PART_LABEL: Record<DayPart, string> = {
  dawn: "새벽",
  day: "낮",
  dusk: "노을",
  night: "밤",
};

export const WEATHER_LABEL: Record<WeatherKind, string> = {
  clear: "맑음",
  wind: "바람",
  rain: "비",
};

/** 하늘·조명 한 벌 — 3D 장면이 이 값으로 색을 바꿉니다. */
export interface SkyLook {
  part: DayPart;
  /** 하늘 꼭대기·지평선 색 */
  top: string;
  bottom: string;
  /** 안개(지평선) 색과 거리 */
  fog: string;
  fogNear: number;
  fogFar: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  sun: string;
  sunIntensity: number;
  /** 추가 환경광(밤에 건물이 완전히 사라지지 않게) */
  ambient: number;
  /** 별 0~1 */
  stars: number;
  /** 가로등·건물 창문 불빛 0~1 */
  lamps: number;
  /** 해·달이 보이는 정도 0~1 */
  sunDisc: number;
  moonDisc: number;
  /** 0(낮)~1(한밤) */
  night: number;
}

/* ------------------------------------------------------------------ *
 * 색 계산 — hex 끼리 부드럽게 섞습니다.
 * ------------------------------------------------------------------ */

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const value = Number.parseInt(clean.length === 3 ? clean.replace(/(.)/g, "$1$1") : clean, 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function rgbToHex(rgb: [number, number, number]): string {
  return `#${rgb
    .map((channel) => Math.max(0, Math.min(255, Math.round(channel))).toString(16).padStart(2, "0"))
    .join("")}`;
}

/** 두 색을 `t`(0~1) 만큼 섞습니다. */
export function mixHex(from: string, to: string, t: number): string {
  const a = hexToRgb(from);
  const b = hexToRgb(to);
  const k = Math.max(0, Math.min(1, t));
  return rgbToHex([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]);
}

/** 색의 밝기(0~1) — 테스트와 야간 판정에 씁니다. */
export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/* ------------------------------------------------------------------ *
 * 24시간 하늘 — 시각별 기준값을 부드럽게 이어 붙입니다.
 * ------------------------------------------------------------------ */

interface SkyKey {
  /** 하루 중 시각(시간 단위, 0~24) */
  at: number;
  top: string;
  bottom: string;
  fog: string;
  fogNear: number;
  fogFar: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  sun: string;
  sunIntensity: number;
  ambient: number;
  stars: number;
  lamps: number;
  sunDisc: number;
  moonDisc: number;
  night: number;
}

const NIGHT: Omit<SkyKey, "at"> = {
  // 2026-12-13 v3.7.0 — 밤에도 길·친구·몬스터가 보이도록 남색을 한 단계 밝혔습니다.
  top: "#1b2450",
  bottom: "#3b4a80",
  fog: "#33406b",
  fogNear: 52,
  fogFar: 105,
  hemiSky: "#6a7cb2",
  hemiGround: "#2c3350",
  hemiIntensity: 0.95,
  sun: "#9fb4ef",
  sunIntensity: 0.22,
  ambient: 0.22,
  stars: 1,
  lamps: 1,
  sunDisc: 0,
  moonDisc: 1,
  night: 1,
};

const DAY: Omit<SkyKey, "at"> = {
  top: "#5fb2f0",
  bottom: "#e9f7ff",
  fog: "#d8efff",
  fogNear: 52,
  fogFar: 120,
  hemiSky: "#dff3ff",
  hemiGround: "#a8c98d",
  hemiIntensity: 1.15,
  sun: "#fff4df",
  sunIntensity: 1.3,
  ambient: 0.02,
  stars: 0,
  lamps: 0,
  sunDisc: 1,
  moonDisc: 0,
  night: 0,
};

const SKY_KEYS: SkyKey[] = [
  { at: 0, ...NIGHT },
  { at: 4.4, ...NIGHT },
  // 새벽 — 은은한 보라·분홍 여명
  {
    at: 5.5,
    ...NIGHT,
    top: "#3d3568",
    bottom: "#f0a7bb",
    fog: "#c9a2b6",
    fogNear: 46,
    fogFar: 112,
    hemiSky: "#8d7bbb",
    hemiGround: "#4a4055",
    hemiIntensity: 0.8,
    sun: "#ffc9a8",
    sunIntensity: 0.45,
    ambient: 0.18,
    stars: 0.45,
    lamps: 0.8,
    sunDisc: 0.5,
    moonDisc: 0.35,
    night: 0.62,
  },
  {
    at: 6.6,
    ...DAY,
    top: "#7b7ec0",
    bottom: "#ffd8c2",
    fog: "#e9c9c6",
    fogNear: 50,
    fogFar: 118,
    hemiSky: "#cfc2e8",
    hemiGround: "#8a8068",
    hemiIntensity: 0.98,
    sun: "#ffd9b4",
    sunIntensity: 0.8,
    ambient: 0.12,
    stars: 0.16,
    lamps: 0.42,
    sunDisc: 0.85,
    moonDisc: 0.05,
    night: 0.3,
  },
  { at: 7.8, ...DAY },
  { at: 16.2, ...DAY },
  // 노을 — 주황·금빛
  {
    at: 17.2,
    ...DAY,
    top: "#7f7cb8",
    bottom: "#ffc395",
    fog: "#f1d2b2",
    fogNear: 50,
    fogFar: 118,
    hemiSky: "#ffdcbb",
    hemiGround: "#8d7d62",
    hemiIntensity: 1.04,
    sun: "#ffb277",
    sunIntensity: 1.05,
    ambient: 0.06,
    stars: 0.06,
    lamps: 0.3,
    sunDisc: 0.95,
    moonDisc: 0.08,
    night: 0.15,
  },
  {
    at: 18.3,
    ...NIGHT,
    top: "#4d4079",
    bottom: "#ff9d61",
    fog: "#dba37f",
    fogNear: 46,
    fogFar: 112,
    hemiSky: "#d29c88",
    hemiGround: "#4f4348",
    hemiIntensity: 0.82,
    sun: "#ff8b4b",
    sunIntensity: 0.6,
    ambient: 0.15,
    stars: 0.42,
    lamps: 0.82,
    sunDisc: 0.55,
    moonDisc: 0.45,
    night: 0.56,
  },
  { at: 19.4, ...NIGHT },
  { at: 24, ...NIGHT },
];

/** 0~1 사이 값 섞기 */
function mixNumber(from: number, to: number, t: number): number {
  return from + (to - from) * Math.max(0, Math.min(1, t));
}

function mixLook(from: SkyKey, to: SkyKey, t: number, part: DayPart): SkyLook {
  return {
    part,
    top: mixHex(from.top, to.top, t),
    bottom: mixHex(from.bottom, to.bottom, t),
    fog: mixHex(from.fog, to.fog, t),
    fogNear: mixNumber(from.fogNear, to.fogNear, t),
    fogFar: mixNumber(from.fogFar, to.fogFar, t),
    hemiSky: mixHex(from.hemiSky, to.hemiSky, t),
    hemiGround: mixHex(from.hemiGround, to.hemiGround, t),
    hemiIntensity: mixNumber(from.hemiIntensity, to.hemiIntensity, t),
    sun: mixHex(from.sun, to.sun, t),
    sunIntensity: mixNumber(from.sunIntensity, to.sunIntensity, t),
    ambient: mixNumber(from.ambient, to.ambient, t),
    // 별은 하늘이 어두워진 뒤에야 보이도록 조금 늦게 켭니다(노을에 흰 점이 뜨지 않게).
    stars: Math.pow(mixNumber(from.stars, to.stars, t), 2.2),
    lamps: mixNumber(from.lamps, to.lamps, t),
    sunDisc: mixNumber(from.sunDisc, to.sunDisc, t),
    moonDisc: mixNumber(from.moonDisc, to.moonDisc, t),
    night: mixNumber(from.night, to.night, t),
  };
}

/** 하루 중 시각(분, 0~1440)으로 시간대를 가릅니다. */
export function dayPartAt(minutes: number): DayPart {
  const m = ((minutes % 1440) + 1440) % 1440;
  if (m >= 300 && m < 420) return "dawn";
  if (m >= 420 && m < 1020) return "day";
  if (m >= 1020 && m < 1140) return "dusk";
  return "night";
}

/** 하루 중 시각(분)에 맞는 하늘·조명 한 벌 */
export function skyLookAt(minutes: number): SkyLook {
  const m = ((minutes % 1440) + 1440) % 1440;
  const part = dayPartAt(m);
  const hour = m / 60;
  for (let index = 0; index < SKY_KEYS.length - 1; index += 1) {
    const from = SKY_KEYS[index]!;
    const to = SKY_KEYS[index + 1]!;
    if (hour >= from.at && hour <= to.at) {
      const span = Math.max(0.0001, to.at - from.at);
      return mixLook(from, to, (hour - from.at) / span, part);
    }
  }
  return mixLook(SKY_KEYS[0]!, SKY_KEYS[0]!, 0, part);
}

/* ------------------------------------------------------------------ *
 * 시계 — 상단에 조그맣게 흐르는 한국 현재 시각
 * ------------------------------------------------------------------ */

export interface ClockText {
  /** `오후 6:12` */
  label: string;
  /** `18:12` */
  hhmm: string;
  hour12: number;
  minute: number;
  part: DayPart;
}

export function minutesOfDay(date: Date): number {
  return date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60;
}

export function formatKoreanClock(date: Date): ClockText {
  const hour = date.getHours();
  const minute = date.getMinutes();
  const ampm = hour < 12 ? "오전" : "오후";
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  const padded = String(minute).padStart(2, "0");
  return {
    label: `${ampm} ${hour12}:${padded}`,
    hhmm: `${String(hour).padStart(2, "0")}:${padded}`,
    hour12,
    minute,
    part: dayPartAt(hour * 60 + minute),
  };
}

/* ------------------------------------------------------------------ *
 * 날씨 — 5분마다 바뀌는 맑음·바람·비 (같은 시각이면 늘 같은 값)
 * ------------------------------------------------------------------ */

export const WEATHER_BLOCK_MS = 5 * 60 * 1000;

export interface WeatherNow {
  kind: WeatherKind;
  /** 비의 세기 0~1 */
  rain: number;
  /** 바람의 세기 0~1 */
  wind: number;
  /** 구름 낀 정도 0~1 */
  cloud: number;
}

export const WEATHER_CLEAR: WeatherNow = { kind: "clear", rain: 0, wind: 0.18, cloud: 0.2 };
export const WEATHER_WINDY: WeatherNow = { kind: "wind", rain: 0, wind: 0.85, cloud: 0.45 };
export const WEATHER_RAIN: WeatherNow = { kind: "rain", rain: 0.8, wind: 0.45, cloud: 0.95 };

/** 정수 하나를 0~1 사이 값으로 바꾸는 작은 해시(같은 값이면 늘 같음) */
function hash01(seed: number): number {
  let x = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

/** 그 시각의 날씨 — 5분 블록마다 새로 뽑습니다(비 18% · 바람 24% · 나머지 맑음). */
export function weatherAt(nowMs: number): WeatherNow {
  const block = Math.floor(nowMs / WEATHER_BLOCK_MS);
  const roll = hash01(block);
  if (roll < 0.18) {
    return {
      kind: "rain",
      rain: 0.55 + hash01(block + 11) * 0.4,
      wind: 0.35 + hash01(block + 23) * 0.3,
      cloud: 0.9 + hash01(block + 37) * 0.1,
    };
  }
  if (roll < 0.42) {
    return {
      kind: "wind",
      rain: 0,
      wind: 0.65 + hash01(block + 41) * 0.35,
      cloud: 0.35 + hash01(block + 53) * 0.3,
    };
  }
  return {
    kind: "clear",
    rain: 0,
    wind: 0.1 + hash01(block + 67) * 0.2,
    cloud: 0.12 + hash01(block + 71) * 0.28,
  };
}

/** 날씨 아이콘 — 시간대에 따라 해·달로 바뀝니다. */
export function weatherIcon(kind: WeatherKind, part: DayPart): string {
  if (kind === "rain") return "🌧️";
  if (kind === "wind") return "🍃";
  if (part === "night") return "🌙";
  if (part === "dawn") return "🌅";
  if (part === "dusk") return "🌇";
  return "☀️";
}

/** 하늘·조명에 날씨를 입힙니다(비 오면 흐리고 답답하게, 별은 가려집니다). */
export function weatherSky(look: SkyLook, weather: WeatherNow): SkyLook {
  const rain = Math.max(0, Math.min(1, weather.rain));
  const cloud = Math.max(0, Math.min(1, weather.cloud));
  if (rain <= 0.01 && cloud <= 0.3) return look;
  const gray = look.night > 0.5 ? "#3a4152" : "#94a3b5";
  const k = Math.min(0.7, rain * 0.6 + (cloud - 0.3) * 0.35);
  return {
    ...look,
    top: mixHex(look.top, gray, k * 0.8),
    bottom: mixHex(look.bottom, mixHex(gray, "#ffffff", 0.25), k * 0.8),
    fog: mixHex(look.fog, gray, k * 0.85),
    fogNear: Math.max(14, look.fogNear - 30 * cloud),
    fogFar: Math.max(48, look.fogFar - 52 * cloud),
    sunIntensity: look.sunIntensity * (1 - 0.55 * rain),
    hemiIntensity: look.hemiIntensity * (1 - 0.22 * rain),
    stars: look.stars * (1 - 0.85 * rain),
    sunDisc: look.sunDisc * (1 - 0.8 * rain),
    moonDisc: look.moonDisc * (1 - 0.8 * rain),
  };
}

/* ------------------------------------------------------------------ *
 * 미리보기 — 날씨 배지를 눌러 맑음·바람·비·새벽·낮·노을·밤을 바로 봅니다
 * ------------------------------------------------------------------ */

export type WeatherPreview = "auto" | WeatherKind;
export type TimePreview = "auto" | DayPart;

/** 미리보기 시간대의 대표 시각(분) */
export const PREVIEW_MINUTES: Record<DayPart, number> = {
  dawn: 6 * 60,
  day: 12 * 60,
  dusk: 18 * 60,
  night: 22 * 60,
};

export function previewWeather(kind: WeatherKind): WeatherNow {
  if (kind === "rain") return WEATHER_RAIN;
  if (kind === "wind") return WEATHER_WINDY;
  return WEATHER_CLEAR;
}

/** 미리보기 선택(날씨·시간대)을 실제 값으로 바꿉니다. */
export function resolveSky(
  now: Date,
  weatherChoice: WeatherPreview,
  timeChoice: TimePreview,
): { look: SkyLook; weather: WeatherNow; minutes: number } {
  const minutes = timeChoice === "auto" ? minutesOfDay(now) : PREVIEW_MINUTES[timeChoice];
  const weather = weatherChoice === "auto" ? weatherAt(now.getTime()) : previewWeather(weatherChoice);
  return { look: weatherSky(skyLookAt(minutes), weather), weather, minutes };
}
