/**
 * 🕕🌦️ 3D 마을 위쪽의 **작은 시계·날씨 배지**와 **전체 음량 판**.
 *
 * - 시계: 한국 현재 시각(`오후 6:12`)이 1초마다 흐르고, 옆에 지금 날씨 아이콘이 붙습니다.
 * - 배지를 누르면 **미리보기 판**이 열려 맑음·바람·비, 새벽·낮·노을·밤을 바로 볼 수 있습니다.
 *   (기본은 실제 시각·날씨 — 미리보기는 저장하지 않습니다.)
 * - 🔊 를 누르면 나오는 음량 판: 0~100% 슬라이더 + 음소거. 값은 부모가 저장합니다.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import {
  DAY_PART_LABEL,
  WEATHER_LABEL,
  formatKoreanClock,
  resolveSky,
  weatherIcon,
  type SkyLook,
  type TimePreview,
  type WeatherNow,
  type WeatherPreview,
} from "../lib/taerinSky";
import { volumeLabel } from "../lib/taerinWorldMix";

const WEATHER_CHOICES: { value: WeatherPreview; label: string; emoji: string }[] = [
  { value: "auto", label: "자동", emoji: "🔄" },
  { value: "clear", label: WEATHER_LABEL.clear, emoji: "☀️" },
  { value: "wind", label: WEATHER_LABEL.wind, emoji: "🍃" },
  { value: "rain", label: WEATHER_LABEL.rain, emoji: "🌧️" },
];

const TIME_CHOICES: { value: TimePreview; label: string; emoji: string }[] = [
  { value: "auto", label: "자동", emoji: "🕒" },
  { value: "dawn", label: DAY_PART_LABEL.dawn, emoji: "🌅" },
  { value: "day", label: DAY_PART_LABEL.day, emoji: "☀️" },
  { value: "dusk", label: DAY_PART_LABEL.dusk, emoji: "🌇" },
  { value: "night", label: DAY_PART_LABEL.night, emoji: "🌙" },
];

export interface SkyBadgeProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 시각·날씨가 바뀔 때마다 3D 장면과 소리 엔진에 알립니다 */
  onSky: (look: SkyLook, weather: WeatherNow, minutes: number) => void;
}

export function TaerinSkyBadge({ open, onOpenChange, onSky }: SkyBadgeProps) {
  const [now, setNow] = useState(() => new Date());
  const [weather, setWeather] = useState<WeatherNow>(() => resolveSky(new Date(), "auto", "auto").weather);
  const [weatherChoice, setWeatherChoice] = useState<WeatherPreview>("auto");
  const [timeChoice, setTimeChoice] = useState<TimePreview>("auto");
  const sent = useRef("");
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let alive = true;
    const tick = () => {
      if (!alive) return;
      const date = new Date();
      const resolved = resolveSky(date, weatherChoice, timeChoice);
      setNow(date);
      setWeather(resolved.weather);
      const key = [
        Math.floor(resolved.minutes / 5),
        weatherChoice,
        timeChoice,
        resolved.weather.kind,
      ].join("|");
      if (key === sent.current) return;
      sent.current = key;
      onSky(resolved.look, resolved.weather, resolved.minutes);
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [onSky, weatherChoice, timeChoice]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onOpenChange(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  const clock = useMemo(() => formatKoreanClock(now), [now]);
  const icon = weatherIcon(weather.kind, clock.part);
  const activeWeather = WEATHER_CHOICES.find((choice) => choice.value === weatherChoice);
  const activeTime = TIME_CHOICES.find((choice) => choice.value === timeChoice);
  const previewing = weatherChoice !== "auto" || timeChoice !== "auto";

  return (
    <div className="taerin-weather" ref={panelRef}>
      <button
        type="button"
        className={`taerin-weather-badge${previewing ? " is-preview" : ""}`}
        onClick={() => onOpenChange(!open)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`지금 ${DAY_PART_LABEL[clock.part]} ${clock.label}, ${WEATHER_LABEL[weather.kind]} — 눌러서 시간·날씨 미리보기`}
        title="시간·날씨 미리보기"
      >
        <span className="taerin-weather-icon" aria-hidden="true">
          {icon}
        </span>
        <b>{clock.label}</b>
        <span className="taerin-weather-part" aria-hidden="true">
          {DAY_PART_LABEL[clock.part]}
        </span>
      </button>

      {open ? (
        <div className="taerin-weather-panel" role="dialog" aria-label="시간·날씨 미리보기">
          <p className="taerin-weather-title">
            지금 마을 · <b>{DAY_PART_LABEL[clock.part]}</b>
            <span aria-hidden="true"> · </span>
            <b>
              {activeWeather?.emoji} {WEATHER_LABEL[weather.kind]}
            </b>
          </p>
          <div className="taerin-weather-row" role="group" aria-label="날씨 미리보기">
            <span className="taerin-weather-row-label">날씨</span>
            {WEATHER_CHOICES.map((choice) => (
              <button
                key={choice.value}
                type="button"
                className={`taerin-weather-chip${weatherChoice === choice.value ? " is-on" : ""}`}
                onClick={() => setWeatherChoice(choice.value)}
                aria-pressed={weatherChoice === choice.value}
              >
                <span aria-hidden="true">{choice.emoji}</span> {choice.label}
              </button>
            ))}
          </div>
          <div className="taerin-weather-row" role="group" aria-label="시간 미리보기">
            <span className="taerin-weather-row-label">시간</span>
            {TIME_CHOICES.map((choice) => (
              <button
                key={choice.value}
                type="button"
                className={`taerin-weather-chip${timeChoice === choice.value ? " is-on" : ""}`}
                onClick={() => setTimeChoice(choice.value)}
                aria-pressed={timeChoice === choice.value}
              >
                <span aria-hidden="true">{choice.emoji}</span> {choice.label}
              </button>
            ))}
          </div>
          <p className="taerin-weather-note">
            {previewing
              ? `미리 보기 중이에요 — ${activeTime?.label === "자동" ? "실제 시각" : activeTime?.label} · ${
                  activeWeather?.label === "자동" ? "실제 날씨" : activeWeather?.label
                }. '자동'을 누르면 실제로 돌아가요.`
              : "해가 지면 노을·밤으로 바뀌고, 가끔 비가 내려요. 눌러서 미리 볼 수 있어요."}
          </p>
        </div>
      ) : null}
    </div>
  );
}

export interface VolumePanelProps {
  volume: number;
  muted: boolean;
  onChange: (value: number) => void;
  onToggleMute: () => void;
}

export function TaerinVolumePanel({ volume, muted, onChange, onToggleMute }: VolumePanelProps) {
  return (
    <div className="taerin-weather-panel taerin-volume-panel" role="dialog" aria-label="마을 소리 음량">
      <div className="taerin-volume-head">
        <b>🔊 마을 소리</b>
        <span>{muted ? "음소거" : volumeLabel(volume)}</span>
      </div>
      <div className="taerin-volume-row">
        <button
          type="button"
          className={`taerin-volume-mute${muted ? " is-muted" : ""}`}
          onClick={onToggleMute}
          aria-pressed={muted}
          aria-label={muted ? "소리 켜기" : "음소거"}
        >
          {muted || volume === 0 ? "🔇" : "🔊"}
        </button>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={muted ? 0 : volume}
          onChange={(event) => onChange(Number(event.target.value))}
          aria-label="마을 소리 전체 음량"
          aria-valuetext={muted ? "음소거" : volumeLabel(volume)}
        />
      </div>
      <p className="taerin-weather-note">배경음악 · 발자국 · 차 · 비 · 바람이 모두 이 음량으로 들려요.</p>
    </div>
  );
}

