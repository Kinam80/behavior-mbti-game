import { useCallback, useEffect, useRef, useState } from "react";
import {
  isTownMuted,
  playTownSound,
  primeTownAudio,
  primeTownVoices,
  setTownMuted,
  speakTownLine,
} from "./taerinTownAudio";

/**
 * 지도 동네의 터치 반응 — 소리·말풍선·산타 점수.
 *
 * - 고양이·강아지는 2번째 터치부터, 어른은 3번째 터치부터 반응합니다.
 * - 산타는 등장 1회에 한 번만 +5점(등장이 바뀌면 다시 받을 수 있음).
 * - 점수는 localStorage 에 쌓아 둡니다(나중에 계급·리그 점수로 이어 쓸 수 있게).
 */

export type TownVoice = "cat" | "dog" | "adult" | "elephant" | "gorilla" | "santa" | "mulbora";

const SCORE_KEY = "taerin:town:score";
const BUBBLE_MS = 1500;
const TAP_RESET_MS = 3200;
const RAPID_MS = 1100;

const LINES: Record<Exclude<TownVoice, "santa">, { calm: string[]; cross: string[] }> = {
  cat: { calm: ["야옹~"], cross: ["야옹~"] },
  dog: { calm: ["멍멍!"], cross: ["멍멍!"] },
  elephant: { calm: ["뿌오~"], cross: ["뿌오~"] },
  gorilla: { calm: ["우우~"], cross: ["우우~"] },
  adult: {
    calm: ["누구세요?", "왜 그래요?"],
    cross: ["하지 마!", "왜 그래요?", "그만 좀 해요!"],
  },
  mulbora: {
    calm: [
      "숙제 다 했어? 난 아직 안 했어…",
      "오늘도 수고했어!",
      "공부 지치면 나 불러!",
      "색깔 마을에서 뭐 나왔어?",
      "여기 길 진짜 길다, 그치?",
      "나도 중학교 가 보고 싶다…",
      "쉬었다 가, 쉬는 것도 공부야.",
    ],
    cross: [
      "숙제 다 했어? 난 아직 안 했어…",
      "오늘도 수고했어!",
      "공부 지치면 나 불러!",
      "색깔 마을에서 뭐 나왔어?",
      "여기 길 진짜 길다, 그치?",
      "나도 중학교 가 보고 싶다…",
      "쉬었다 가, 쉬는 것도 공부야.",
    ],
  },
};

interface TapState {
  count: number;
  last: number;
  level: number;
}

export function readTownScore(): number {
  try {
    const raw = Number(window.localStorage.getItem(SCORE_KEY) ?? "0");
    return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0;
  } catch {
    return 0;
  }
}

function writeTownScore(value: number): void {
  try {
    window.localStorage.setItem(SCORE_KEY, String(value));
  } catch {
    /* 저장을 못 해도 이번 화면에서는 보입니다 */
  }
}

export interface TownController {
  muted: boolean;
  toggleMuted: () => void;
  score: number;
  bubble: (id: string) => string | null;
  startled: (id: string) => boolean;
  sparkling: (id: string) => boolean;
  /** extra 를 주면 그 대사를 그대로 말합니다(물보라 변장 대사 등) */
  tap: (id: string, voice: TownVoice, extra?: string) => void;
  /** 산타 등장이 바뀌면 점수를 다시 받을 수 있게 */
  resetSanta: () => void;
}

export function useTaerinTown(): TownController {
  const [muted, setMuted] = useState<boolean>(() => isTownMuted());
  const [score, setScore] = useState<number>(() => readTownScore());
  const [bubbles, setBubbles] = useState<Record<string, string>>({});
  const [startles, setStartles] = useState<Record<string, boolean>>({});
  const [sparkles, setSparkles] = useState<Record<string, boolean>>({});
  const [santaAwarded, setSantaAwarded] = useState(false);

  const taps = useRef<Record<string, TapState>>({});
  const lastLine = useRef<Record<string, string>>({});
  const timers = useRef<Record<string, number>>({});

  useEffect(() => {
    const store = timers.current;
    return () => {
      Object.values(store).forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  // 음성 합성 목소리 목록은 크롬에서 늦게 채워집니다 — 미리 한 번 불러 둡니다.
  useEffect(() => {
    primeTownVoices();
  }, []);

  const flash = useCallback((setter: typeof setStartles, id: string, ms: number) => {
    setter((current) => ({ ...current, [id]: true }));
    const key = `${id}:flash`;
    if (timers.current[key]) window.clearTimeout(timers.current[key]);
    timers.current[key] = window.setTimeout(() => {
      setter((current) => ({ ...current, [id]: false }));
    }, ms);
  }, []);

  const say = useCallback((id: string, text: string) => {
    // 긴 대사(변장한 물보라)는 읽을 시간을 조금 더 줍니다.
    const hold = text.length > 24 ? BUBBLE_MS + 1100 : BUBBLE_MS;
    setBubbles((current) => ({ ...current, [id]: text }));
    const key = `${id}:bubble`;
    if (timers.current[key]) window.clearTimeout(timers.current[key]);
    timers.current[key] = window.setTimeout(() => {
      setBubbles((current) => {
        if (!(id in current)) return current;
        const next = { ...current };
        delete next[id];
        return next;
      });
    }, hold);
  }, []);

  const toggleMuted = useCallback(() => {
    setMuted((current) => {
      const next = !current;
      setTownMuted(next);
      return next;
    });
  }, []);

  const resetSanta = useCallback(() => {
    setSantaAwarded(false);
  }, []);

  const tap = useCallback(
    (id: string, voice: TownVoice, extra?: string) => {
      // 첫 손가락 터치 안에서 음원을 받아 두어야 다음부터 바로 납니다.
      primeTownAudio();
      const now = typeof performance !== "undefined" ? performance.now() : Date.now();
      const state = taps.current[id] ?? { count: 0, last: 0, level: 0 };
      const rapid = state.last > 0 && now - state.last < RAPID_MS;
      const stale = state.last > 0 && now - state.last > TAP_RESET_MS;
      const count = stale ? 1 : state.count + 1;

      if (voice === "santa") {
        taps.current[id] = { count, last: now, level: state.level };
        playTownSound("santa");
        playTownSound("sparkle");
        flash(setSparkles, id, 700);
        if (!santaAwarded) {
          setSantaAwarded(true);
          setScore((current) => {
            const next = current + 5;
            writeTownScore(next);
            return next;
          });
          say(id, "선물이야! +5");
        } else {
          say(id, "메리 크리스마스!");
        }
        return;
      }

      const level = rapid ? Math.min(state.level + 1, 3) : 0;
      taps.current[id] = { count, last: now, level };

      if (voice === "mulbora") {
        // 물보라 — 한 번만 불러도 대답하고, 같은 대사가 연달아 나오지 않습니다.
        flash(setStartles, id, 320);
        if (extra) {
          say(id, `나 사실 물보라인데, 오늘 약속이 있어서 이렇게 꾸며봤어. ${extra}`);
        } else {
          const pool = LINES.mulbora.calm.filter((line) => line !== lastLine.current[id]);
          const line = pool[Math.floor(Math.random() * pool.length)] ?? "오늘도 수고했어!";
          lastLine.current[id] = line;
          say(id, line);
        }
        playTownSound("mulbora");
        return;
      }

      if (voice === "adult") {
        flash(setStartles, id, 260);
        if (count < 3) return; // 1~2번째 터치는 반응 없음
        const lines = level >= 2 ? LINES.adult.cross : LINES.adult.calm;
        const line = lines[Math.floor(Math.random() * lines.length)] ?? lines[0];
        say(id, line);
        // 실제로 말해 주고, 음성 합성을 못 쓰는 브라우저에서만 귀여운 효과음을 대신 냅니다.
        const spoke = speakTownLine(line, {
          pitch: level >= 2 ? 1.72 : 1.42,
          rate: level >= 2 ? 1.12 : 1.02,
        });
        if (!spoke) playTownSound("sparkle");
        return;
      }

      flash(setStartles, id, 320);

      if (voice === "elephant" || voice === "gorilla") {
        say(id, LINES[voice].calm[0]);
        playTownSound(voice);
        return;
      }

      if (count >= 2) {
        say(id, LINES[voice].calm[0]);
        playTownSound(voice === "cat" ? "meow" : "bark");
      }
    },
    [flash, santaAwarded, say],
  );

  return {
    muted,
    toggleMuted,
    score,
    bubble: (id: string) => bubbles[id] ?? null,
    startled: (id: string) => Boolean(startles[id]),
    sparkling: (id: string) => Boolean(sparkles[id]),
    tap,
    resetSanta,
  };
}
