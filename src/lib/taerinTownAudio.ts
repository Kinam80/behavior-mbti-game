/**
 * 지도 동네 소리 — WebAudio 로 바로 합성합니다(외부 음원 없음).
 *
 * - 첫 손가락 터치 안에서 AudioContext 를 만들어야 모바일에서 소리가 납니다.
 * - 🔊/🔇 상태는 localStorage 에 남깁니다.
 * - AudioContext 가 없는 환경(테스트)에서는 조용히 아무 일도 하지 않습니다.
 */

export type TownSound =
  | "meow"
  | "bark"
  | "elephant"
  | "gorilla"
  | "adult"
  | "santa"
  | "sparkle"
  | "mulbora";

const MUTED_KEY = "taerin:town:muted";

let context: AudioContext | null = null;
let muted = readMuted();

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
  try {
    window.localStorage.setItem(MUTED_KEY, value ? "1" : "0");
  } catch {
    /* 저장을 못 해도 이번 화면에서는 적용됩니다 */
  }
}

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    if (!context) context = new Ctor();
    if (context.state === "suspended") void context.resume();
    return context;
  } catch {
    return null;
  }
}

interface Note {
  type: OscillatorType;
  from: number;
  to: number;
  start: number;
  duration: number;
  gain: number;
  vibratoHz?: number;
  vibratoDepth?: number;
}

function playNotes(notes: Note[]): void {
  const ctx = audio();
  if (!ctx) return;
  const now = ctx.currentTime;
  for (const note of notes) {
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    const startAt = now + note.start;
    const endAt = startAt + note.duration;

    osc.type = note.type;
    osc.frequency.setValueAtTime(note.from, startAt);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, note.to), endAt);

    amp.gain.setValueAtTime(0.0001, startAt);
    amp.gain.exponentialRampToValueAtTime(note.gain, startAt + Math.min(0.05, note.duration * 0.3));
    amp.gain.exponentialRampToValueAtTime(0.0001, endAt);

    if (note.vibratoHz && note.vibratoDepth) {
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = note.vibratoHz;
      lfoGain.gain.value = note.vibratoDepth;
      lfo.connect(lfoGain).connect(osc.frequency);
      lfo.start(startAt);
      lfo.stop(endAt);
    }

    osc.connect(amp).connect(ctx.destination);
    osc.start(startAt);
    osc.stop(endAt + 0.02);
  }
}

/** 성인 목소리 톤은 level 이 올라갈수록 조금 더 높고 세게 납니다. */
export function playTownSound(sound: TownSound, level = 0): void {
  if (muted) return;
  switch (sound) {
    case "meow":
      playNotes([
        { type: "triangle", from: 660, to: 380, start: 0, duration: 0.42, gain: 0.09, vibratoHz: 7, vibratoDepth: 22 },
        { type: "sine", from: 990, to: 560, start: 0.02, duration: 0.36, gain: 0.03 },
      ]);
      break;
    case "bark":
      playNotes([
        { type: "square", from: 260, to: 130, start: 0, duration: 0.09, gain: 0.1 },
        { type: "square", from: 230, to: 120, start: 0.16, duration: 0.1, gain: 0.1 },
      ]);
      break;
    case "elephant":
      playNotes([
        {
          type: "sawtooth",
          from: 130,
          to: 210,
          start: 0,
          duration: 0.55,
          gain: 0.11,
          vibratoHz: 6,
          vibratoDepth: 18,
        },
        { type: "sawtooth", from: 205, to: 120, start: 0.5, duration: 0.5, gain: 0.09, vibratoHz: 7, vibratoDepth: 14 },
      ]);
      break;
    case "gorilla":
      playNotes([
        { type: "square", from: 140, to: 90, start: 0, duration: 0.5, gain: 0.1, vibratoHz: 9, vibratoDepth: 10 },
        { type: "triangle", from: 300, to: 200, start: 0.05, duration: 0.35, gain: 0.05 },
      ]);
      break;
    case "adult": {
      const base = 300 + Math.min(level, 3) * 45;
      playNotes([
        {
          type: "square",
          from: base,
          to: base * 0.82,
          start: 0,
          duration: 0.2,
          gain: 0.05 + Math.min(level, 3) * 0.012,
        },
      ]);
      break;
    }
    case "santa":
      playNotes([
        { type: "sine", from: 1046, to: 1046, start: 0, duration: 0.13, gain: 0.07 },
        { type: "sine", from: 1318, to: 1318, start: 0.12, duration: 0.13, gain: 0.07 },
        { type: "sine", from: 1568, to: 1568, start: 0.24, duration: 0.22, gain: 0.07 },
      ]);
      break;
    case "sparkle":
      playNotes([
        { type: "sine", from: 1760, to: 2637, start: 0, duration: 0.28, gain: 0.045 },
      ]);
      break;
    case "mulbora":
      // 물보라의 "뿌우?" — 짧게 올라갔다 내려오는 귀여운 소리
      playNotes([
        { type: "sine", from: 520, to: 760, start: 0, duration: 0.13, gain: 0.06 },
        {
          type: "triangle",
          from: 720,
          to: 430,
          start: 0.12,
          duration: 0.2,
          gain: 0.05,
          vibratoHz: 11,
          vibratoDepth: 30,
        },
      ]);
      break;
    default:
      break;
  }
}
