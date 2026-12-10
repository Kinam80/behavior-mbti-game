/**
 * 지도 동네 소리 — **실제로 녹음된 소리**를 재생합니다.
 *
 * 예전에는 WebAudio 오실레이터로 삐빅거리는 전자음을 만들었지만, 이제는
 * `public/taerin-audio/` 에 담아 둔 CC0 실제 음원(mp3)을 그대로 틀어 줍니다.
 * (고양이 야옹 · 강아지 멍멍 · 코끼리 뿌오 · 고릴라 우우 · 썰매 종소리 · 짤랑 · 뿌우)
 * 출처와 라이선스는 `public/taerin-audio/README.md` 에 적어 두었습니다.
 *
 * - 소리는 반드시 **손가락으로 누른 그 순간** play() 해야 모바일에서 납니다.
 * - 🔊/🔇 상태는 localStorage 에 남깁니다.
 * - 음원을 못 받거나(테스트·오프라인) 재생이 막히면 조용히 아무 일도 하지 않습니다.
 * - 어른의 대사는 브라우저 음성 합성(Web Speech API, ko-KR)으로 읽어 줍니다.
 */

export type TownSound =
  | "meow"
  | "bark"
  | "elephant"
  | "gorilla"
  | "santa"
  | "sparkle"
  | "mulbora";

const MUTED_KEY = "taerin:town:muted";

/** 소리 이름 → 실제 음원 파일 (모두 CC0) */
const SOUND_FILES: Record<Exclude<TownSound, "adult">, string> = {
  meow: "cat-meow.mp3",
  bark: "dog-bark.mp3",
  elephant: "elephant-trumpet.mp3",
  gorilla: "gorilla-grunt.mp3",
  santa: "santa-bells.mp3",
  sparkle: "gift-chime.mp3",
  mulbora: "mulbora-boing.mp3",
};

/** 같은 소리를 연달아 눌러도 겹쳐 날 수 있게 몇 개씩 돌려 씁니다. */
const POOL_SIZE = 3;

let muted = readMuted();
/** 마을 전체 음량(0~1) — 3D 길의 음량 슬라이더가 효과음에도 함께 적용합니다. */
let volumeScale = 1;
const pools = new Map<string, HTMLAudioElement[]>();

function readMuted(): boolean {
  try {
    return window.localStorage.getItem(MUTED_KEY) === "1";
  } catch {
    return false;
  }
}

export function isTownMuted(): boolean {
  return muted;
}

export function setTownMuted(value: boolean): void {
  muted = value;
  if (muted) stopAll();
  try {
    window.localStorage.setItem(MUTED_KEY, value ? "1" : "0");
  } catch {
    /* 저장을 못 해도 이번 화면에서는 적용됩니다 */
  }
}

/** 마을 전체 음량(0~1) — 슬라이더를 내리면 동물·종소리 효과음도 같이 작아집니다. */
export function setTownVolumeScale(scale: number): void {
  volumeScale = Number.isFinite(scale) ? Math.max(0, Math.min(1, scale)) : 1;
}

export function townVolumeScale(): number {
  return volumeScale;
}

function audioPath(file: string): string {
  const base = String(import.meta.env?.BASE_URL ?? "./");
  return `${base.endsWith("/") ? base : `${base}/`}taerin-audio/${file}`;
}

function poolFor(file: string): HTMLAudioElement[] | null {
  if (typeof window === "undefined" || typeof window.Audio !== "function") return null;
  const cached = pools.get(file);
  if (cached) return cached;
  try {
    const list: HTMLAudioElement[] = [];
    for (let index = 0; index < POOL_SIZE; index += 1) {
      const element = new Audio(audioPath(file));
      element.preload = "auto";
      element.setAttribute("playsinline", "");
      list.push(element);
    }
    pools.set(file, list);
    return list;
  } catch {
    return null;
  }
}

function safePlay(element: HTMLAudioElement): void {
  try {
    const played = element.play() as Promise<void> | undefined;
    if (played && typeof played.then === "function") played.catch(() => {});
  } catch {
    /* 자동 재생이 막힌 브라우저 — 조용히 넘어갑니다 */
  }
}

function playFile(file: string, volume = 0.9, rate = 1): void {
  if (muted) return;
  const list = poolFor(file);
  if (!list || list.length === 0) return;
  const element = list.find((item) => item.paused || item.ended) ?? list[0];
  try {
    element.pause();
    element.currentTime = 0;
    element.volume = Math.max(0, Math.min(1, volume * volumeScale));
    element.playbackRate = Math.max(0.5, Math.min(2, rate));
  } catch {
    /* 기기마다 막는 속성이 있습니다 */
  }
  safePlay(element);
}

function stopAll(): void {
  for (const list of pools.values()) {
    for (const element of list) {
      try {
        element.pause();
      } catch {
        /* 무시 */
      }
    }
  }
}

/** 처음 손가락이 닿을 때 미리 받아 두면 두 번째부터 바로 납니다. */
export function primeTownAudio(): void {
  if (muted) return;
  for (const file of Object.values(SOUND_FILES)) poolFor(file);
}

/**
 * 소리 하나를 재생합니다. `level`(0~3)은 빠르게 여러 번 눌렀을 때
 * 조금 더 높고 급한 소리가 나게 합니다.
 */
export function playTownSound(sound: TownSound, level = 0): void {
  if (muted) return;
  const file = SOUND_FILES[sound as Exclude<TownSound, "adult">];
  if (!file) return;
  const step = Math.max(0, Math.min(3, level));
  const rate = sound === "meow" || sound === "bark" ? 1 + step * 0.07 : 1;
  const volume = 0.85 + step * 0.04;
  playFile(file, volume, rate);
}

export interface SpeakOptions {
  /** 목소리 높낮이 — 어른이 화났을 때는 조금 높입니다. */
  pitch?: number;
  rate?: number;
}

/**
 * 한국어 대사를 소리 내어 읽어 줍니다(Web Speech API).
 * 음성 합성을 못 쓰는 브라우저에서는 `false` 를 돌려주고, 부르는 쪽이 효과음을 대신 냅니다.
 */
export function speakTownLine(text: string, options: SpeakOptions = {}): boolean {
  if (muted) return true;
  if (typeof window === "undefined") return false;
  const synth = window.speechSynthesis;
  if (!synth || typeof window.SpeechSynthesisUtterance !== "function") return false;
  try {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "ko-KR";
    utterance.pitch = Math.max(0.5, Math.min(2, options.pitch ?? 1.5));
    utterance.rate = Math.max(0.5, Math.min(2, options.rate ?? 1.05));
    utterance.volume = Math.max(0, Math.min(1, 0.95 * volumeScale));
    const voices = synth.getVoices?.() ?? [];
    const korean = voices.find((voice) => /^ko([-_]|$)/i.test(voice.lang) || /korean|한국/i.test(voice.name));
    if (korean) utterance.voice = korean;
    synth.cancel();
    synth.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

/** 음성 합성이 준비되면 목소리 목록을 미리 받아 둡니다(크롬은 비동기로 채워집니다). */
export function primeTownVoices(): void {
  if (typeof window === "undefined") return;
  try {
    window.speechSynthesis?.getVoices?.();
  } catch {
    /* 없으면 그냥 넘어갑니다 */
  }
}
