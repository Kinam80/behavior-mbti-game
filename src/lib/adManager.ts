import { AD_STORAGE_KEY, getStorage, readJSON, writeJSON, type StorageLike } from "./storage";

/**
 * 광고 슬롯 정책.
 *
 * - `mock`(기본): 개발/미설정 환경. 실제 광고 요청 없이 카운트다운 모달만 보여 줍니다.
 * - `adsense`: VITE_ADSENSE_CLIENT 가 있을 때만. 스크립트 로드 실패(AdBlock 등)는
 *   모두 "실패"로 처리해 UI가 얼어붙지 않게 합니다.
 * - 전환형(interstitial) 광고는 90초 쿨다운을 지킵니다.
 * - 리워드 광고는 onComplete(끝까지 시청)에서만 보상합니다.
 */

export type AdMode = "mock" | "adsense";

export interface AdConfig {
  mode: AdMode;
  clientId: string | null;
  /** AdSense 광고 단위(slot) ID. 클라이언트 ID와 함께 있어야 실제 슬롯을 그립니다. */
  slotId: string | null;
  /** 목업 광고 재생 시간 (ms) */
  mockDurationMs: number;
  /** adsense 설정이 있었지만 클라이언트/슬롯 ID가 없어 mock으로 내려온 경우 */
  fallbackFrom?: "adsense";
}

export const AD_INTERSTITIAL_COOLDOWN_MS = 90_000;
export const AD_LOAD_TIMEOUT_MS = 8_000;

type EnvRecord = Record<string, string | undefined>;

function readImportMetaEnv(): EnvRecord {
  try {
    const meta = import.meta as unknown as { env?: EnvRecord };
    return meta.env ?? {};
  } catch {
    return {};
  }
}

export function resolveAdConfig(env: EnvRecord = readImportMetaEnv()): AdConfig {
  const requested = (env.VITE_AD_MODE ?? "").trim().toLowerCase();
  const clientId = (env.VITE_ADSENSE_CLIENT ?? "").trim();
  const slotId = (env.VITE_ADSENSE_SLOT ?? "").trim();
  const base: AdConfig = {
    mode: "mock",
    clientId: clientId || null,
    slotId: slotId || null,
    mockDurationMs: 3_200,
  };

  if (requested !== "adsense") return base;
  if (!clientId || !slotId) return { ...base, fallbackFrom: "adsense" };
  return { ...base, mode: "adsense" };
}

/**
 * 목업 광고 UI(카운트다운 모달, AD 자리 표시)를 보여 줄지 여부.
 * 개발 빌드에서만 보여 주고, 실제 배포 빌드에서는 빈 광고 박스가 남지 않게 감춥니다.
 */
export function showsMockAdUi(): boolean {
  try {
    return Boolean((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV);
  } catch {
    return false;
  }
}

/** 실제 AdSense 슬롯을 그릴 수 있는 상태인지 */
export function hasLiveAdSlot(config: AdConfig = adConfig()): boolean {
  return config.mode === "adsense" && Boolean(config.clientId) && Boolean(config.slotId);
}

export function adConfig(): AdConfig {
  return resolveAdConfig();
}

/* ------------------------------------------------------------------ *
 * 전환형 광고 쿨다운
 * ------------------------------------------------------------------ */

export interface AdState {
  lastInterstitialAt: number | null;
}

export function defaultAdState(): AdState {
  return { lastInterstitialAt: null };
}

export function parseAdState(raw: unknown): AdState {
  if (!raw || typeof raw !== "object") return defaultAdState();
  const value = raw as Record<string, unknown>;
  return {
    lastInterstitialAt:
      typeof value.lastInterstitialAt === "number" && Number.isFinite(value.lastInterstitialAt)
        ? value.lastInterstitialAt
        : null,
  };
}

export function loadAdState(storage: StorageLike | null = getStorage()): AdState {
  return parseAdState(readJSON<unknown>(AD_STORAGE_KEY, null, storage));
}

export function saveAdState(state: AdState, storage: StorageLike | null = getStorage()): void {
  writeJSON(AD_STORAGE_KEY, state, storage);
}

export function canShowInterstitial(
  state: AdState,
  now: number = Date.now(),
  cooldownMs: number = AD_INTERSTITIAL_COOLDOWN_MS,
): boolean {
  if (state.lastInterstitialAt === null) return true;
  return now - state.lastInterstitialAt >= cooldownMs;
}

/** 쿨다운이 끝나기까지 남은 시간 (ms) */
export function msUntilInterstitial(
  state: AdState,
  now: number = Date.now(),
  cooldownMs: number = AD_INTERSTITIAL_COOLDOWN_MS,
): number {
  if (state.lastInterstitialAt === null) return 0;
  return Math.max(0, state.lastInterstitialAt + cooldownMs - now);
}

export function markInterstitialShown(state: AdState, now: number = Date.now()): AdState {
  return { ...state, lastInterstitialAt: now };
}

/** 전환형 광고를 실제로 보여 준 뒤 호출: 쿨다운을 저장합니다. */
export function recordInterstitialShown(
  now: number = Date.now(),
  storage: StorageLike | null = getStorage(),
): AdState {
  const next = markInterstitialShown(loadAdState(storage), now);
  saveAdState(next, storage);
  return next;
}

/* ------------------------------------------------------------------ *
 * 광고 제공자 (테스트/목업 주입용)
 * ------------------------------------------------------------------ */

export type AdOutcome = "completed" | "skipped" | "failed";

export interface AdProvider {
  showInterstitial(): Promise<AdOutcome>;
  showRewarded(): Promise<AdOutcome>;
}

export function createMockAdProvider(
  options: { durationMs?: number; interstitial?: AdOutcome; rewarded?: AdOutcome } = {},
): AdProvider {
  const durationMs = options.durationMs ?? 0;
  const wait = () =>
    durationMs <= 0
      ? Promise.resolve()
      : new Promise<void>((resolve) => setTimeout(resolve, durationMs));
  return {
    async showInterstitial() {
      await wait();
      return options.interstitial ?? "completed";
    },
    async showRewarded() {
      await wait();
      return options.rewarded ?? "completed";
    },
  };
}

/** 광고 로드 자체가 실패한 상황(AdBlock, 스크립트 오류)을 흉내 냅니다. */
export function createFailingAdProvider(): AdProvider {
  return {
    showInterstitial: () => Promise.resolve("failed"),
    showRewarded: () => Promise.resolve("failed"),
  };
}

export function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise<T>((resolve) => {
    let settled = false;
    const finish = (value: T) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => finish(fallback), Math.max(0, ms));
    promise.then(finish).catch(() => finish(fallback));
  });
}

/* ------------------------------------------------------------------ *
 * 정책 실행 함수
 * ------------------------------------------------------------------ */

export interface TransitionAdOptions {
  config: AdConfig;
  state: AdState;
  now?: number;
  provider?: AdProvider;
  timeoutMs?: number;
  /** 쿨다운을 무시할 때 (테스트/관리자용) */
  force?: boolean;
}

export interface TransitionAdResult {
  shown: boolean;
  reason?: "cooldown" | "failed";
  state: AdState;
}

/**
 * 미니게임 종료 → 결과 요약 사이에 한 번만 보여 주는 전환형 광고.
 * 쿨다운 중이거나 광고가 실패하면 조용히 넘어갑니다(사용자를 가두지 않음).
 */
export async function runTransitionAd(options: TransitionAdOptions): Promise<TransitionAdResult> {
  const now = options.now ?? Date.now();
  if (!options.force && !canShowInterstitial(options.state, now)) {
    return { shown: false, reason: "cooldown", state: options.state };
  }

  const provider =
    options.provider ?? createMockAdProvider({ durationMs: options.config.mockDurationMs });
  const outcome = await withTimeout(
    provider.showInterstitial(),
    options.timeoutMs ?? AD_LOAD_TIMEOUT_MS,
    "failed" as AdOutcome,
  );

  if (outcome === "failed") {
    return { shown: false, reason: "failed", state: options.state };
  }

  return { shown: true, state: markInterstitialShown(options.state, now) };
}

export interface RewardedAdOptions {
  provider: AdProvider;
  timeoutMs?: number;
}

export interface RewardedAdResult {
  status: "completed" | "canceled" | "failed";
}

/**
 * 리워드 광고 결과. `completed` 일 때만 보상을 지급하세요.
 * 실패/취소/시간 초과는 모두 보상 없음입니다.
 */
export async function runRewardedAd(options: RewardedAdOptions): Promise<RewardedAdResult> {
  const outcome = await withTimeout(
    options.provider.showRewarded(),
    options.timeoutMs ?? AD_LOAD_TIMEOUT_MS,
    "failed" as AdOutcome,
  );
  if (outcome === "completed") return { status: "completed" };
  if (outcome === "skipped") return { status: "canceled" };
  return { status: "failed" };
}

/** 한 번의 시청으로 지급하는 도전 횟수 */
export const REWARDED_ATTEMPTS_REWARD = 2;

/* ------------------------------------------------------------------ *
 * AdSense 스크립트 (브라우저 전용)
 * ------------------------------------------------------------------ */

const ADSENSE_SCRIPT_FLAG = "data-behavior-code-adsense";

/** 같은 클라이언트 ID의 스크립트 로드를 한 번만 수행합니다 (StrictMode 재마운트 대응). */
let adsenseLoad: { clientId: string; promise: Promise<boolean> } | null = null;

/** AdSense 스크립트를 한 번만 로드합니다. 실패/차단/timeout 은 false. */
export function loadAdsenseScript(
  clientId: string | null,
  timeoutMs: number = AD_LOAD_TIMEOUT_MS,
): Promise<boolean> {
  if (typeof document === "undefined" || !clientId) return Promise.resolve(false);
  if (adsenseLoad && adsenseLoad.clientId === clientId) return adsenseLoad.promise;

  const existing = document.querySelector<HTMLScriptElement>(`script[${ADSENSE_SCRIPT_FLAG}]`);
  if (existing?.dataset.loaded === "true") return Promise.resolve(true);

  const promise = new Promise<boolean>((resolve) => {
    const script = document.createElement("script");
    script.async = true;
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(clientId)}`;
    script.setAttribute(ADSENSE_SCRIPT_FLAG, "1");
    script.crossOrigin = "anonymous";

    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      script.dataset.loaded = ok ? "true" : "false";
      resolve(ok);
    };

    script.onload = () => finish(true);
    script.onerror = () => finish(false);
    setTimeout(() => finish(false), Math.max(0, timeoutMs));
    document.head.appendChild(script);
  });

  adsenseLoad = { clientId, promise };
  return promise;
}

/** AdSense 슬롯 하나를 렌더링합니다. 스크립트가 없으면 조용히 무시합니다. */
export function pushAdsenseSlot(): boolean {
  try {
    const w = window as unknown as { adsbygoogle?: unknown[] };
    w.adsbygoogle = w.adsbygoogle ?? [];
    w.adsbygoogle.push({});
    return true;
  } catch {
    return false;
  }
}
