/**
 * 🎵 마이홈 BGM — `public/taerin-audio/bgm/` 의 오리지널 연주곡을 부드럽게 틀어 줍니다.
 *
 * - 곡은 **상점에서 별로 산 것만** 고를 수 있고, 유저가 파일을 올리는 길은 없습니다.
 * - 브라우저가 자동 재생을 막으므로, 화면에는 늘 ▶️/⏸ 버튼을 두고 손가락으로 누르면
 *   그때부터 재생합니다. (집에 들어올 때 한 번 조용히 시도해 보고, 막히면 조용히 넘어갑니다)
 * - 한 번에 한 곡만 — 새 곡을 틀면 앞 곡은 멈춥니다.
 */

import { useCallback, useEffect, useRef, useState } from "react";

export function bgmPath(file: string): string {
  const base = String(import.meta.env?.BASE_URL ?? "./");
  const root = base.endsWith("/") ? base : `${base}/`;
  return `${root}taerin-audio/bgm/${file}`;
}

let current: HTMLAudioElement | null = null;

function ensureAudio(): HTMLAudioElement | null {
  if (typeof window === "undefined" || typeof window.Audio !== "function") return null;
  if (!current) {
    try {
      current = new Audio();
      current.loop = true;
      current.preload = "auto";
      current.setAttribute("playsinline", "");
      current.volume = 0.55;
    } catch {
      return null;
    }
  }
  return current;
}

export function stopBgm(): void {
  if (!current) return;
  try {
    current.pause();
    current.currentTime = 0;
  } catch {
    /* 기기마다 막는 속성이 있습니다 */
  }
}

export interface BgmState {
  /** 지금 재생 중인 곡의 파일 이름 (없으면 null) */
  playing: string | null;
  play: (file: string) => Promise<boolean>;
  pause: () => void;
  volume: number;
  setVolume: (value: number) => void;
}

export function useBgm(): BgmState {
  const [playing, setPlaying] = useState<string | null>(null);
  const [volume, setVolumeState] = useState(0.55);
  const wanted = useRef<string | null>(null);

  const pause = useCallback(() => {
    wanted.current = null;
    stopBgm();
    setPlaying(null);
  }, []);

  const play = useCallback(async (file: string) => {
    const audio = ensureAudio();
    if (!audio) return false;
    wanted.current = file;
    if (audio.src !== bgmPath(file)) {
      try {
        audio.src = bgmPath(file);
      } catch {
        return false;
      }
    }
    try {
      audio.volume = 0.55;
      await audio.play();
      setPlaying(file);
      return true;
    } catch {
      // 자동 재생 차단 — 버튼을 누르면 그때 다시 시도합니다.
      setPlaying(null);
      return false;
    }
  }, []);

  const setVolume = useCallback((value: number) => {
    const next = Math.max(0, Math.min(1, value));
    setVolumeState(next);
    if (current) current.volume = next;
  }, []);

  useEffect(() => {
    const audio = ensureAudio();
    if (!audio) return;
    const onEnd = () => setPlaying(null);
    const onPause = () => {
      if (audio.paused) setPlaying(null);
    };
    audio.addEventListener("ended", onEnd);
    audio.addEventListener("pause", onPause);
    return () => {
      audio.removeEventListener("ended", onEnd);
      audio.removeEventListener("pause", onPause);
    };
  }, []);

  // 화면을 떠나면 음악도 멈춥니다(마을로 돌아갔을 때 겹치지 않게).
  useEffect(() => () => stopBgm(), []);

  return { playing, play, pause, volume, setVolume };
}
