/**
 * 🔊 태린이 마을 **길 위의 소리** — 배경음악 · 발자국 · 차 · 비 · 바람.
 *
 * - `public/taerin-audio/town/` 의 CC0 녹음 음원을 Web Audio 로 **끊김 없이 반복**합니다.
 *   (mp3 를 <audio loop> 로 돌리면 매번 아주 짧은 틈이 생겨, 배경음악이 툭툭 끊깁니다.)
 * - 걸을 때만 발자국이 나고, 멈추면 약 0.1초 만에 사라집니다. 바닥이 돌길이면
 *   `step-road`, 잔디면 `step-grass` 로 **부드럽게 바뀝니다**.
 * - 지나가는 차는 **내 자리에서 가까울수록** 커지고 멀어지면 0 이 됩니다.
 * - 비·바람은 날씨에 따라 은은히 깔립니다.
 * - 전체 음량(0~100%)과 음소거는 `localStorage` 에 남겨 다음에 와도 그대로입니다.
 * - 음원을 못 받거나 브라우저가 소리를 막으면 **조용히** 아무 일도 하지 않습니다.
 */

import type { WalkSurface } from "./taerinWorldSurface";

export type WorldChannel = "bgm" | "stepRoad" | "stepGrass" | "traffic" | "rain" | "wind";

/** 채널별 음원 파일 — 모두 CC0(출처는 `public/taerin-audio/town/README.md`) */
export const MIX_FILES: Record<WorldChannel, string> = {
  bgm: "bgm-loop.mp3",
  stepRoad: "step-road.mp3",
  stepGrass: "step-grass.mp3",
  traffic: "traffic.mp3",
  rain: "rain.mp3",
  wind: "wind.mp3",
};

/**
 * 전체 음량 위에 곱하는 **내부 균형** — 기본 50% 에서도 하나도 시끄럽지 않게.
 * (BGM 0.25 · 발자국 0.25 · 차/비/바람 0.20)
 */
export const MIX_LEVELS = {
  bgm: 0.25,
  step: 0.25,
  traffic: 0.2,
  rain: 0.2,
  wind: 0.18,
} as const;

export const DEFAULT_VOLUME = 50;
export const VOLUME_KEY = "taerin:world:volume";
export const MUTED_KEY = "taerin:world:muted";

export interface VolumeStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

/** 0~100 정수로 다듬습니다(슬라이더·저장·표시가 같은 값을 씁니다). */
export function normalizeVolume(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_VOLUME;
  return Math.max(0, Math.min(100, Math.round(value)));
}

/** 저장된 음량(없거나 깨졌으면 기본 50%) */
export function readStoredVolume(storage?: VolumeStorage | null): number {
  const store = storage ?? (typeof window !== "undefined" ? window.localStorage : null);
  if (!store) return DEFAULT_VOLUME;
  try {
    const raw = store.getItem(VOLUME_KEY);
    if (raw === null) return DEFAULT_VOLUME;
    return normalizeVolume(Number(raw));
  } catch {
    return DEFAULT_VOLUME;
  }
}

export function saveStoredVolume(value: number, storage?: VolumeStorage | null): number {
  const next = normalizeVolume(value);
  const store = storage ?? (typeof window !== "undefined" ? window.localStorage : null);
  if (store) {
    try {
      store.setItem(VOLUME_KEY, String(next));
    } catch {
      /* 저장을 못 해도 이번 화면에서는 적용됩니다 */
    }
  }
  return next;
}

export function readStoredMuted(storage?: VolumeStorage | null): boolean {
  const store = storage ?? (typeof window !== "undefined" ? window.localStorage : null);
  if (!store) return false;
  try {
    return store.getItem(MUTED_KEY) === "1";
  } catch {
    return false;
  }
}

export function saveStoredMuted(muted: boolean, storage?: VolumeStorage | null): void {
  const store = storage ?? (typeof window !== "undefined" ? window.localStorage : null);
  if (!store) return;
  try {
    store.setItem(MUTED_KEY, muted ? "1" : "0");
  } catch {
    /* 저장을 못 해도 이번 화면에서는 적용됩니다 */
  }
}

export function volumeLabel(percent: number): string {
  return `${normalizeVolume(percent)}%`;
}

export interface MixInput {
  walking: boolean;
  surface: WalkSurface;
  /** 지금 걷는 속도(초당 거리) */
  speed: number;
  /** 가까운 차 0(멀리)~1(바로 옆) */
  traffic: number;
  /** 비 0~1 */
  rain: number;
  /** 바람 0~1 */
  wind: number;
}

export interface WorldMix {
  /** 손가락이 처음 닿은 순간 부릅니다(모바일 자동 재생 잠금 해제) */
  unlock: () => void;
  update: (input: MixInput) => void;
  setVolume: (percent: number) => void;
  setMuted: (muted: boolean) => void;
  readonly ready: boolean;
  dispose: () => void;
}

const IDLE: MixInput = { walking: false, surface: "grass", speed: 0, traffic: 0, rain: 0, wind: 0 };

function audioPath(file: string): string {
  const base = String(import.meta.env?.BASE_URL ?? "./");
  const root = base.endsWith("/") ? base : `${base}/`;
  return `${root}taerin-audio/town/${file}`;
}

type AudioContextCtor = typeof AudioContext;

function contextConstructor(): AudioContextCtor | null {
  if (typeof window === "undefined") return null;
  const scope = window as typeof window & { webkitAudioContext?: AudioContextCtor };
  return scope.AudioContext ?? scope.webkitAudioContext ?? null;
}

/** Safari 의 예전 콜백 형식까지 받아 줍니다. */
function decode(context: AudioContext, data: ArrayBuffer): Promise<AudioBuffer> {
  return new Promise((resolve, reject) => {
    try {
      const maybe = context.decodeAudioData(data, resolve, reject);
      if (maybe && typeof maybe.then === "function") maybe.then(resolve, reject);
    } catch (error) {
      reject(error);
    }
  });
}

/** 채널마다 지금 목표 음량(내부 균형 · 전체 음량과는 곱해집니다) */
export function channelTarget(channel: WorldChannel, input: MixInput): number {
  const clamp01 = (value: number) => (Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0);
  switch (channel) {
    case "bgm":
      return MIX_LEVELS.bgm;
    case "stepRoad":
      return input.walking && input.surface === "road"
        ? MIX_LEVELS.step * Math.max(0.4, clamp01(input.speed / 2.4))
        : 0;
    case "stepGrass":
      return input.walking && input.surface === "grass"
        ? MIX_LEVELS.step * Math.max(0.4, clamp01(input.speed / 2.4))
        : 0;
    case "traffic":
      return MIX_LEVELS.traffic * clamp01(input.traffic);
    case "rain":
      return MIX_LEVELS.rain * clamp01(input.rain);
    case "wind":
      return MIX_LEVELS.wind * clamp01(input.wind);
    default:
      return 0;
  }
}

export function createWorldMix(options: { volume?: number; muted?: boolean } = {}): WorldMix {
  let context: AudioContext | null = null;
  let master: GainNode | null = null;
  let volume = normalizeVolume(options.volume ?? DEFAULT_VOLUME) / 100;
  let muted = options.muted ?? false;
  let started = false;
  let disposed = false;
  let last: MixInput = { ...IDLE };
  const gains = new Map<WorldChannel, GainNode>();
  const sources = new Map<WorldChannel, AudioBufferSourceNode>();

  function ensureContext(): AudioContext | null {
    if (context) return context;
    const Ctor = contextConstructor();
    if (!Ctor) return null;
    try {
      context = new Ctor();
      master = context.createGain();
      master.gain.value = 0;
      master.connect(context.destination);
    } catch {
      context = null;
      master = null;
    }
    return context;
  }

  function gainFor(channel: WorldChannel): GainNode | null {
    const audio = ensureContext();
    if (!audio || !master) return null;
    const found = gains.get(channel);
    if (found) return found;
    const node = audio.createGain();
    node.gain.value = 0;
    node.connect(master);
    gains.set(channel, node);
    return node;
  }

  function applyMaster(): void {
    if (!context || !master) return;
    const target = muted ? 0 : volume;
    master.gain.setTargetAtTime(target, context.currentTime, 0.08);
  }

  function applyChannels(input: MixInput): void {
    if (!context) return;
    const now = context.currentTime;
    for (const channel of Object.keys(MIX_FILES) as WorldChannel[]) {
      const node = gains.get(channel);
      if (!node) continue;
      const quick = channel === "stepRoad" || channel === "stepGrass";
      node.gain.setTargetAtTime(channelTarget(channel, input), now, quick ? 0.06 : 0.45);
      const source = sources.get(channel);
      if (quick && source) {
        // 빨리 걸으면 발걸음도 조금 빨라집니다.
        source.playbackRate.setValueAtTime(
          Math.max(0.8, Math.min(1.45, 0.85 + input.speed * 0.12)),
          now,
        );
      }
    }
  }

  async function startLoops(): Promise<void> {
    if (started || disposed) return;
    const audio = ensureContext();
    if (!audio) return;
    started = true;
    for (const channel of Object.keys(MIX_FILES) as WorldChannel[]) {
      try {
        const response = await fetch(audioPath(MIX_FILES[channel]));
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const buffer = await decode(audio, await response.arrayBuffer());
        if (disposed || !context) return;
        const node = gainFor(channel);
        if (!node) continue;
        const source = audio.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.loopStart = 0;
        source.loopEnd = buffer.duration;
        source.connect(node);
        source.start();
        sources.set(channel, source);
      } catch {
        // 못 받은 소리는 그 채널만 조용히 쉽니다.
      }
    }
    applyMaster();
    applyChannels(last);
  }

  const onVisibility = () => {
    if (typeof document === "undefined") return;
    applyChannels(document.hidden ? { ...last, walking: false, traffic: 0 } : last);
  };

  return {
    get ready() {
      return Boolean(context) && started;
    },
    unlock() {
      if (disposed) return;
      const audio = ensureContext();
      if (!audio) return;
      void audio.resume?.().catch?.(() => undefined);
      if (!started) void startLoops();
      applyMaster();
      if (typeof document !== "undefined") {
        document.addEventListener("visibilitychange", onVisibility);
      }
    },
    update(input: MixInput) {
      if (disposed) return;
      const hidden = typeof document !== "undefined" && document.hidden;
      last = hidden ? { ...input, walking: false, traffic: 0 } : input;
      if (!context) return;
      applyChannels(last);
    },
    setVolume(percent: number) {
      volume = normalizeVolume(percent) / 100;
      applyMaster();
    },
    setMuted(next: boolean) {
      muted = next;
      applyMaster();
    },
    dispose() {
      disposed = true;
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibility);
      }
      for (const source of sources.values()) {
        try {
          source.stop();
          source.disconnect();
        } catch {
          /* 이미 멈췄습니다 */
        }
      }
      sources.clear();
      for (const node of gains.values()) {
        try {
          node.disconnect();
        } catch {
          /* 무시 */
        }
      }
      gains.clear();
      if (master) {
        try {
          master.gain.value = 0;
          master.disconnect();
        } catch {
          /* 무시 */
        }
        master = null;
      }
      if (context) {
        void context.close?.().catch?.(() => undefined);
        context = null;
      }
      started = false;
    },
  };
}
