/**
 * ⚡ 태린이 마을 — 폰(모바일 브라우저) 3D·통신 최적화 도구 (v3.9.0).
 *
 * 사용자가 주로 **휴대폰 웹 브라우저**로 `https://mbti.hancum.com/` 을 놀기 때문에,
 * - 3D 는 폰 해상도(devicePixelRatio 2~3)를 그대로 쓰면 픽셀 수가 4~9배로 늘어 끊깁니다.
 *   → 기기 종류에 따라 **pixelRatio 상한**(폰 1.5 · PC 1.75)을 두고, 프레임이 계속 느리면 더 낮춥니다.
 * - 통신은 `presence`·`world-sync`·`world-chat`·`friends` 가 각자 돌아, 화면을 가리거나
 *   모달을 열어도 계속 요청이 나갔습니다.
 *   → **화면이 가려지면 요청을 쉬고**, `429`(요청 과다)에는 **스스로 간격을 늘리는(백오프)** 공용 폴링 루프를 씁니다.
 *
 * 이 파일은 3D·통신 어느 쪽에서도 같은 규칙을 쓰도록 **한 곳**에 모읍니다.
 * (규칙은 `docs/TAERIN_WORLD_CHECKLIST.md` §10 · `/workspace/guides/game-ui-rules.md` §6)
 */

/* ---------------- 1. 화질(pixelRatio) 상한 ---------------- */

/** 폰에서 허용하는 최대 pixelRatio — 1.5 면 390×844 화면이 585×1266 로 그려집니다(2.0 대비 픽셀 44% 절약) */
export const MOBILE_PIXEL_RATIO_CAP = 1.5;
/** PC(넓은 화면)에서 허용하는 최대 pixelRatio — 그 이상은 눈으로 구분되지 않습니다 */
export const DESKTOP_PIXEL_RATIO_CAP = 1.75;
/** 아무리 느려도 이 아래로는 내리지 않습니다(너무 흐려지면 못 노는 것과 같음) */
export const MIN_PIXEL_RATIO = 1;

export interface DeviceLike {
  devicePixelRatio?: number;
  userAgent?: string;
  maxTouchPoints?: number;
  width?: number;
  height?: number;
  coarsePointer?: boolean;
}

/**
 * 폰·태블릿으로 볼 기기인가.
 * - UA 에 Android·iPhone·iPad·Mobile 이 있거나,
 * - 손가락 터치만 있는 기기(pointer: coarse)이거나,
 * - 창이 작은 경우(<= 900px) — 폰 가로모드·작은 창도 포함합니다.
 */
export function isMobileLike(device: DeviceLike = readDevice()): boolean {
  const ua = (device.userAgent ?? "").toLowerCase();
  if (/android|iphone|ipod|ipad|mobile|silk|kindle/.test(ua)) return true;
  // iPadOS 13+ 는 UA 가 Mac 과 같습니다 — 터치가 여러 개면 패드로 봅니다.
  if (/macintosh/.test(ua) && (device.maxTouchPoints ?? 0) > 1) return true;
  if (device.coarsePointer) return true;
  const width = device.width ?? Number.POSITIVE_INFINITY;
  return width <= 900;
}

function readDevice(): DeviceLike {
  if (typeof window === "undefined") return {};
  const coarse =
    typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
  return {
    devicePixelRatio: window.devicePixelRatio,
    userAgent: typeof navigator === "undefined" ? "" : navigator.userAgent,
    maxTouchPoints: typeof navigator === "undefined" ? 0 : navigator.maxTouchPoints,
    width: window.innerWidth,
    height: window.innerHeight,
    coarsePointer: coarse,
  };
}

/** Three.js `renderer.setPixelRatio()` 에 넣을 값 — 기기별 상한을 지킵니다. */
export function scenePixelRatio(
  dpr: number = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1,
  mobile: boolean = isMobileLike(),
): number {
  const cap = mobile ? MOBILE_PIXEL_RATIO_CAP : DESKTOP_PIXEL_RATIO_CAP;
  const value = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  return Math.max(MIN_PIXEL_RATIO, Math.min(value, cap));
}

/* ---------------- 2. 프레임 감시(자동 화질) ---------------- */

export interface QualityWatchOptions {
  /** 가장 낮게 내려갈 값 */
  min?: number;
  /** 이 fps 아래가 두 번(약 3초) 이어지면 화질을 낮춥니다 */
  slowFps?: number;
  /** 이 fps 위가 여러 번 이어지면 다시 올립니다 */
  fastFps?: number;
  /** fps 를 재는 창(초) */
  windowSec?: number;
  /** 화질을 바꾼 뒤 이 시간(초) 동안은 다시 바꾸지 않습니다 */
  cooldownSec?: number;
  /** @internal 테스트용 시계 */
  now?: () => number;
}

export interface QualityWatch {
  /** 지금 적용 중인 pixelRatio */
  readonly ratio: number;
  /** 방금 잰 초당 프레임 */
  readonly fps: number;
  /**
   * 프레임 시간(초)을 넣습니다.
   * 화질을 바꿔야 하면 **새 pixelRatio** 를, 그대로면 `null` 을 돌려줍니다.
   */
  sample(dt: number): number | null;
}

/**
 * 처음 몇 초만 보고 끝내던 예전 `tuneQuality` 를 대신하는 **계속 보는** 감시자.
 * 폰이 뜨거워져 느려지거나, 친구가 많이 들어와 무거워지면 스스로 해상도를 낮추고,
 * 다시 가벼워지면 천천히 되돌립니다(깜빡이지 않게 히스테리시스 + 쿨다운).
 */
export function createQualityWatch(cap: number, options: QualityWatchOptions = {}): QualityWatch {
  const min = Math.max(MIN_PIXEL_RATIO, Math.min(options.min ?? MIN_PIXEL_RATIO, cap));
  const slowFps = options.slowFps ?? 42;
  const fastFps = options.fastFps ?? 57;
  const windowSec = options.windowSec ?? 1.5;
  const cooldownSec = options.cooldownSec ?? 8;
  const now = options.now;

  let ratio = cap;
  let time = 0;
  let frames = 0;
  let fps = 60;
  let slowWindows = 0;
  let fastWindows = 0;
  let clock = 0;
  let cooldownUntil = 0;

  const round = (value: number) => Math.round(value * 100) / 100;

  return {
    get ratio() {
      return ratio;
    },
    get fps() {
      return fps;
    },
    sample(dt: number): number | null {
      const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0;
      if (step <= 0) return null;
      time += step;
      frames += 1;
      clock = now ? now() / 1000 : clock + step;
      if (time < windowSec) return null;
      fps = Math.round((frames / time) * 10) / 10;
      time = 0;
      frames = 0;
      if (fps < slowFps) {
        slowWindows += 1;
        fastWindows = 0;
      } else if (fps > fastFps) {
        fastWindows += 1;
        slowWindows = 0;
      } else {
        slowWindows = 0;
        fastWindows = 0;
      }
      if (slowWindows >= 2 && ratio > min) {
        ratio = Math.max(min, round(ratio - 0.25));
        slowWindows = 0;
        cooldownUntil = clock + cooldownSec;
        return ratio;
      }
      if (fastWindows >= 8 && ratio < cap && clock >= cooldownUntil) {
        ratio = Math.min(cap, round(ratio + 0.25));
        fastWindows = 0;
        cooldownUntil = clock + cooldownSec;
        return ratio;
      }
      return null;
    },
  };
}

/* ---------------- 3. 모달·가려진 탭에서 프레임 줄이기 ---------------- */

/** 모달이 화면을 덮은 동안의 프레임 간격 — 초당 15장이면 충분합니다(배터리·발열·GPU 부하 1/4) */
export const OVERLAY_FRAME_MS = 66;

/**
 * 이번 프레임을 그리지 않고 건너뛸까?
 * - 탭이 가려졌으면 `true`(아예 그리지 않음 — 브라우저가 rAF 도 멈춥니다)
 * - 모달·큰 창이 화면을 덮었으면 66ms 에 한 번만 그립니다.
 */
export function shouldSkipFrame(input: {
  now: number;
  lastDraw: number;
  hidden: boolean;
  overlayOpen: boolean;
  overlayFrameMs?: number;
}): boolean {
  if (input.hidden) return true;
  if (!input.overlayOpen) return false;
  return input.now - input.lastDraw < (input.overlayFrameMs ?? OVERLAY_FRAME_MS);
}

/* ---------------- 4. 통신 폴링(가려지면 쉼 · 429 백오프) ---------------- */

/** 429 를 받았을 때 늘어날 수 있는 최대 배수(간격의 8배까지) */
export const POLL_MAX_FACTOR = 8;

export interface PollLoopStats {
  requests: number;
  ok: number;
  limited: number;
  skippedHidden: number;
  delayMs: number;
}

export interface PollLoopOptions {
  /** 한 번의 요청. 실패하면 throw — 상태 코드가 `status` 에 담겨 있으면 429 를 구분합니다. */
  tick: () => void | Promise<void>;
  /** 기본 간격(ms) */
  baseMs: number;
  /** 429 일 때 간격을 늘릴 최대 배수 */
  maxFactor?: number;
  /** 창이 가려졌는지 (기본: `document.hidden`) */
  isHidden?: () => boolean;
  /** 429 를 처음 받았을 때만 부릅니다 — 안내 토스트용 */
  onRateLimit?: (detail: string, delayMs: number) => void;
  /** 429 가 아닌 실패 (기본: 조용히) */
  onError?: (error: unknown) => void;
}

export interface PollLoop {
  stop: () => void;
  /** 지금 당장 한 번 (창이 다시 보일 때 등) */
  kick: () => void;
  stats: () => PollLoopStats;
}

function defaultHidden(): boolean {
  return typeof document !== "undefined" && Boolean(document.hidden);
}

function statusOf(error: unknown): number {
  if (error && typeof error === "object" && "status" in error) {
    const status = (error as { status?: unknown }).status;
    if (typeof status === "number") return status;
  }
  return 0;
}

function detailOf(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return "잠시 요청이 많아요. 조금 뒤에 다시 해 볼게요.";
}

/**
 * 화면이 켜져 있는 동안 도는 폴링 루프.
 *
 * - 한 번에 하나만 돕니다(같은 순간 같은 API 두 번 호출 금지).
 * - `document.hidden` 이면 **요청을 보내지 않고** 건너뜁니다(창이 돌아오면 바로 한 번).
 * - `429` 를 받으면 간격을 2배씩(최대 8배) 늘리고, 다시 성공하면 원래 간격으로 돌아옵니다.
 *   첫 429 에서만 안내를 띄워 토스트가 도배되지 않게 합니다.
 */
export function startPollLoop(options: PollLoopOptions): PollLoop {
  const baseMs = Math.max(200, Math.round(options.baseMs));
  const maxFactor = Math.max(1, options.maxFactor ?? POLL_MAX_FACTOR);
  const isHidden = options.isHidden ?? defaultHidden;
  const maxMs = baseMs * maxFactor;

  let delay = baseMs;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;
  let running = false;
  let stats: PollLoopStats = { requests: 0, ok: 0, limited: 0, skippedHidden: 0, delayMs: baseMs };

  const clear = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const schedule = (ms: number) => {
    if (stopped) return;
    clear();
    timer = setTimeout(() => {
      void run();
    }, ms);
  };

  const run = async () => {
    timer = null;
    if (stopped) return;
    if (running) return;
    if (isHidden()) {
      // 가려진 탭 — 요청도, 그리기 콜백도 보내지 않고 시간만 흘립니다.
      stats = { ...stats, skippedHidden: stats.skippedHidden + 1, delayMs: delay };
      schedule(baseMs);
      return;
    }
    running = true;
    stats = { ...stats, requests: stats.requests + 1 };
    try {
      await options.tick();
      stats = { ...stats, ok: stats.ok + 1 };
      delay = baseMs;
    } catch (error) {
      if (statusOf(error) === 429) {
        const first = delay === baseMs;
        delay = Math.min(maxMs, Math.max(baseMs, delay * 2));
        stats = { ...stats, limited: stats.limited + 1 };
        if (first) options.onRateLimit?.(detailOf(error), delay);
      } else {
        options.onError?.(error);
      }
    } finally {
      running = false;
      stats = { ...stats, delayMs: delay };
      schedule(delay);
    }
  };

  // 첫 회는 바로 — 창이 가려져 있으면 run 이 알아서 쉽니다(예전 `void tick()` 과 같은 순서).
  void run();

  // 창이 다시 보이면 기다리지 않고 한 번 새로 받습니다.
  let onVisible: (() => void) | null = null;
  if (typeof document !== "undefined") {
    onVisible = () => {
      if (!document.hidden) {
        schedule(0);
      }
    };
    document.addEventListener("visibilitychange", onVisible);
  }

  return {
    stop: () => {
      stopped = true;
      clear();
      if (onVisible && typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisible);
      }
    },
    kick: () => {
      if (stopped) return;
      schedule(0);
    },
    stats: () => ({ ...stats }),
  };
}
