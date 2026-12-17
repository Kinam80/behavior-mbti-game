/**
 * 🚶 태린이 지도 — 걷기 속도 1~5단계.
 *
 * 화면 오른쪽 위의 작은 버튼을 누를 때마다 1 → 2 → 3 → 4 → 5 → 1 단계로 바뀌고,
 * 고른 단계는 localStorage 에 남겨 새로고침·다시 방문해도 그대로입니다.
 *
 * - 1단계(느긋) 1.6 : 처음 마을을 걸을 때의 속도
 * - 2단계(기본) 2.4 : **기본값**
 * - 3단계(빠름) 3.4 : 마을 끝까지 금방 가는 속도
 * - 4단계(경보) 4.8 : 급하게 갈 때
 * - 5단계(달리기) 6.5 : 제일 빠른 달리기
 *
 * 🏃 v3.17.0 — **자동 달리기**: 같은 방향으로 **1.1초 이상 계속 이동**하면 위 단계와 상관없이
 * 달리기(`RUN_SPEED` 9.6 ≈ 5단계의 1.48배, "7단계쯤 되는 속도")로 가속되고, 멈추면 다시 걷기로 돌아옵니다.
 *
 * 발걸음은 **실제로 걸은 거리**에 맞춰 흔들리므로, 속도가 올라가면 저절로 빨라집니다.
 * 다만 같은 보폭을 쓰면 발이 너무 잦아 보여서, 속도에 따라 보폭을 조금씩 늘립니다
 * (보폭 = 기본 × √(속도/1.6)). 그래서 걸음 수는 완만하게만 늘어납니다.
 */

export type WalkSpeedStep = 1 | 2 | 3 | 4 | 5;

export interface WalkSpeedOption {
  step: WalkSpeedStep;
  /** 버튼에 쓰는 짧은 이름 */
  label: string;
  /** 안내·말풍선에 쓰는 느낌 */
  name: string;
  speed: number;
}

export const WALK_SPEED_STEPS: readonly WalkSpeedOption[] = [
  { step: 1, label: "1단계", name: "느긋", speed: 1.6 },
  { step: 2, label: "2단계", name: "기본", speed: 2.4 },
  { step: 3, label: "3단계", name: "빠름", speed: 3.4 },
  { step: 4, label: "4단계", name: "경보", speed: 4.8 },
  { step: 5, label: "5단계", name: "달리기", speed: 6.5 },
] as const;

/** 처음 걸을 때의 속도 — 1단계 값입니다(보폭·팔 흔들기의 기준). */
export const BASE_WALK_SPEED = 1.6;
/** 1단계에서의 한 걸음 길이 */
export const BASE_STRIDE = 0.62;

/**
 * 🏃 v3.17.0 — **자동 달리기 최고 속도**(m/s).
 * 5단계 6.5 의 약 1.48배 — 조이스틱을 놓지 않고 1초쯤 걸으면 이 속도까지 올라갑니다.
 */
export const RUN_SPEED = 9.6;
/** 같은 방향으로 이만큼(초) 계속 이동하면 달리기로 전환 */
export const AUTO_RUN_AFTER_SEC = 1.1;
/** 달리기로 붙는·풀리는 부드러움(1/초) — 0.45초쯤에 걸쳐 자연스럽게 */
export const RUN_RAMP = 6.5;
/** 달리기 구간(6.5 m/s 초과)에서 1 m/s 마다 더 길어지는 보폭 배율 — 발이 너무 잦아 보이지 않게 */
export const RUN_STRIDE_PER_MS = 0.55;
/** 새로 온 사람에게는 2단계(기본)로 시작합니다. */
export const DEFAULT_WALK_STEP: WalkSpeedStep = 2;
/** 고른 단계를 남기는 자리 (기기 안에만) */
export const WALK_SPEED_KEY = "taerin:world:speed";

/** localStorage 대신 테스트에서 넣어 볼 수 있는 최소 저장소 모양 */
export interface WalkStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function walkSpeedOption(step: WalkSpeedStep): WalkSpeedOption {
  return WALK_SPEED_STEPS.find((option) => option.step === step) ?? WALK_SPEED_STEPS[1];
}

export function walkSpeedOf(step: WalkSpeedStep): number {
  return walkSpeedOption(step).speed;
}

/** 1 → 2 → 3 → 4 → 5 → 1 … 버튼을 누를 때마다 한 칸 */
export function nextWalkStep(step: WalkSpeedStep): WalkSpeedStep {
  return (step >= 5 ? 1 : step + 1) as WalkSpeedStep;
}

/** 저장된 값이 이상해도(예전 값·오타) 반드시 1~5 중 하나로 읽습니다. */
export function normalizeWalkStep(value: unknown): WalkSpeedStep {
  const number =
    typeof value === "number" ? value : typeof value === "string" ? Number(value.trim()) : NaN;
  return number >= 1 && number <= 5 && Number.isInteger(number)
    ? (number as WalkSpeedStep)
    : DEFAULT_WALK_STEP;
}

function browserStorage(): WalkStorage | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readWalkStep(storage: WalkStorage | null = browserStorage()): WalkSpeedStep {
  try {
    const raw = storage?.getItem(WALK_SPEED_KEY);
    if (raw === null || raw === undefined) return DEFAULT_WALK_STEP;
    return normalizeWalkStep(raw);
  } catch {
    return DEFAULT_WALK_STEP;
  }
}

export function saveWalkStep(
  step: WalkSpeedStep,
  storage: WalkStorage | null = browserStorage(),
): void {
  try {
    storage?.setItem(WALK_SPEED_KEY, String(normalizeWalkStep(step)));
  } catch {
    /* 저장을 못 해도 이번 화면에서는 그대로 걸어요 */
  }
}

/** 걸은 거리 → 다리 흔들기 각도에 쓰는 한 걸음 길이 */
export function strideForSpeed(speed: number): number {
  const safe = Number.isFinite(speed) && speed > 0 ? speed : BASE_WALK_SPEED;
  /* 걷기 구간(1.6~6.5)은 예전 그대로 √ 비율 — 5단계까지는 걸음 수가 2.4~4 걸음/초로 자연스럽습니다. */
  const walkScale = Math.min(2.1, Math.max(0.8, Math.sqrt(safe / BASE_WALK_SPEED)));
  /* 🏃 달리기 구간은 보폭을 더 길게 — 9.6 m/s 에서도 1초에 4걸음 안팎(달리기 리듬)이 됩니다. */
  const scale = safe <= 6.5 ? walkScale : Math.min(3.9, 2.02 + (safe - 6.5) * RUN_STRIDE_PER_MS);
  return BASE_STRIDE * scale;
}

/**
 * 🏃 v3.17.0 — **자동 달리기 혼합값**(0 = 걷기 · 1 = 달리기).
 *
 * 화면은 이 함수 하나로 "얼마나 오래 계속 걸었는지"를 달리기로 바꿉니다.
 * - `hold` 가 `AUTO_RUN_AFTER_SEC` 를 넘으면 목표가 1, 아니면 0
 * - 실제 값은 지수 보간으로 부드럽게 따라갑니다(멈춤·방향 전환에도 뚝 끊기지 않음)
 */
export function runBlend(current: number, hold: number, dt: number): number {
  const target = hold >= AUTO_RUN_AFTER_SEC ? 1 : 0;
  const next = current + (target - current) * (1 - Math.exp(-RUN_RAMP * Math.max(0, dt)));
  if (next < 0.002) return 0;
  if (next > 0.998) return 1;
  return next;
}

/** 걷기 속도 → 실제 이동 속도(달리기 혼합 반영). 5단계보다 느린 단계에서도 달리면 RUN_SPEED 까지 오릅니다. */
export function speedWithRun(walkSpeed: number, run: number): number {
  const base = Number.isFinite(walkSpeed) && walkSpeed > 0 ? walkSpeed : BASE_WALK_SPEED;
  const r = Math.min(1, Math.max(0, run));
  return base + (Math.max(base, RUN_SPEED) - base) * r;
}

/** 1초에 몇 걸음인지 — 테스트로 "빠르지만 우스꽝스럽지 않은지" 확인합니다. */
export function stepsPerSecond(speed: number): number {
  const safe = Number.isFinite(speed) && speed > 0 ? speed : BASE_WALK_SPEED;
  return safe / strideForSpeed(safe);
}

/** 다리·팔을 흔드는 각도(라디안) — 빠를수록 보폭에 맞춰 조금 크게 */
export function legSwingForSpeed(speed: number): number {
  const safe = Number.isFinite(speed) && speed > 0 ? speed : BASE_WALK_SPEED;
  const ratio = Math.min(1.35, Math.max(0.75, safe / BASE_WALK_SPEED));
  return 0.42 * (0.86 + 0.14 * ratio);
}
