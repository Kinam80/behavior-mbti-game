import { describe, expect, it } from "vitest";
import {
  AD_INTERSTITIAL_COOLDOWN_MS,
  canShowInterstitial,
  createFailingAdProvider,
  createMockAdProvider,
  defaultAdState,
  hasLiveAdSlot,
  loadAdState,
  markInterstitialShown,
  msUntilInterstitial,
  parseAdState,
  recordInterstitialShown,
  resolveAdConfig,
  runRewardedAd,
  runTransitionAd,
  withTimeout,
  type AdOutcome,
  type AdProvider,
} from "./adManager";
import { type StorageLike } from "./storage";

const NOW = 1_700_000_000_000;

function memoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

describe("광고 설정", () => {
  it("설정이 없으면 목업 모드로 동작한다", () => {
    const config = resolveAdConfig({});
    expect(config.mode).toBe("mock");
    expect(config.clientId).toBeNull();
    expect(config.slotId).toBeNull();
    expect(config.fallbackFrom).toBeUndefined();
  });

  it("adsense 모드는 클라이언트 ID와 슬롯 ID가 모두 있어야 켜진다", () => {
    const config = resolveAdConfig({
      VITE_AD_MODE: " Adsense ",
      VITE_ADSENSE_CLIENT: "ca-pub-1234",
      VITE_ADSENSE_SLOT: "9876543210",
    });
    expect(config.mode).toBe("adsense");
    expect(config.clientId).toBe("ca-pub-1234");
    expect(config.slotId).toBe("9876543210");
    expect(config.fallbackFrom).toBeUndefined();
  });

  it("adsense 설정인데 클라이언트 ID가 없으면 mock으로 안전하게 내려온다", () => {
    const config = resolveAdConfig({ VITE_AD_MODE: "adsense", VITE_ADSENSE_SLOT: "111" });
    expect(config.mode).toBe("mock");
    expect(config.fallbackFrom).toBe("adsense");
  });

  it("슬롯 ID가 없으면 빈 광고 박스를 그리지 않도록 mock으로 내려온다", () => {
    const config = resolveAdConfig({
      VITE_AD_MODE: "adsense",
      VITE_ADSENSE_CLIENT: "ca-pub-1234",
    });
    expect(config.mode).toBe("mock");
    expect(config.fallbackFrom).toBe("adsense");
    expect(hasLiveAdSlot(config)).toBe(false);
  });

  it("알 수 없는 모드는 mock으로 처리한다", () => {
    expect(resolveAdConfig({ VITE_AD_MODE: "banner" }).mode).toBe("mock");
  });
});

describe("전환형 광고 쿨다운", () => {
  it("처음에는 보여 줄 수 있고, 90초가 지나야 다시 열린다", () => {
    const fresh = defaultAdState();
    expect(canShowInterstitial(fresh, NOW)).toBe(true);
    expect(msUntilInterstitial(fresh, NOW)).toBe(0);

    const shown = markInterstitialShown(fresh, NOW);
    expect(canShowInterstitial(shown, NOW + 1000)).toBe(false);
    expect(canShowInterstitial(shown, NOW + 89_000)).toBe(false);
    expect(msUntilInterstitial(shown, NOW + 30_000)).toBe(AD_INTERSTITIAL_COOLDOWN_MS - 30_000);
    expect(canShowInterstitial(shown, NOW + AD_INTERSTITIAL_COOLDOWN_MS)).toBe(true);
    expect(canShowInterstitial(shown, NOW + 120_000)).toBe(true);
  });

  it("쿨다운 상태는 저장되고 다시 읽힌다", () => {
    const storage = memoryStorage();
    const state = recordInterstitialShown(NOW, storage);
    expect(loadAdState(storage)).toEqual(state);
    expect(loadAdState(storage).lastInterstitialAt).toBe(NOW);
  });

  it("깨진 광고 상태는 기본값으로 돌아간다", () => {
    expect(parseAdState(null)).toEqual({ lastInterstitialAt: null });
    expect(parseAdState({ lastInterstitialAt: "yesterday" })).toEqual({ lastInterstitialAt: null });
    const storage = memoryStorage();
    storage.setItem("bc:ads:state:v1", "oops");
    expect(loadAdState(storage)).toEqual({ lastInterstitialAt: null });
  });
});

describe("전환형 광고 실행", () => {
  const config = resolveAdConfig({});

  it("광고가 끝나면 노출 시각을 기록한다", async () => {
    const result = await runTransitionAd({
      config,
      state: defaultAdState(),
      now: NOW,
      provider: createMockAdProvider({ interstitial: "completed" }),
    });

    expect(result.shown).toBe(true);
    expect(result.state.lastInterstitialAt).toBe(NOW);
  });

  it("쿨다운 중에는 광고를 요청하지 않는다", async () => {
    let called = 0;
    const provider: AdProvider = {
      showInterstitial: async () => {
        called += 1;
        return "completed";
      },
      showRewarded: async () => "completed",
    };

    const first = await runTransitionAd({ config, state: defaultAdState(), now: NOW, provider });
    expect(first.shown).toBe(true);

    const second = await runTransitionAd({
      config,
      state: first.state,
      now: NOW + 30_000,
      provider,
    });
    expect(second.shown).toBe(false);
    expect(second.reason).toBe("cooldown");
    expect(second.state).toEqual(first.state);
    expect(called).toBe(1);

    const third = await runTransitionAd({
      config,
      state: first.state,
      now: NOW + 91_000,
      provider,
    });
    expect(third.shown).toBe(true);
    expect(called).toBe(2);
  });

  it("사용자가 건너뛰어도 노출로 기록한다", async () => {
    const result = await runTransitionAd({
      config,
      state: defaultAdState(),
      now: NOW,
      provider: createMockAdProvider({ interstitial: "skipped" }),
    });
    expect(result.shown).toBe(true);
    expect(result.state.lastInterstitialAt).toBe(NOW);
  });

  it("광고가 실패하면 쿨다운을 소모하지 않고 조용히 넘어간다", async () => {
    const state = defaultAdState();
    const result = await runTransitionAd({
      config,
      state,
      now: NOW,
      provider: createFailingAdProvider(),
    });
    expect(result.shown).toBe(false);
    expect(result.reason).toBe("failed");
    expect(result.state).toEqual(state);
  });

  it("광고 제공자가 예외를 던져도 실패로 처리한다", async () => {
    const provider: AdProvider = {
      showInterstitial: () => Promise.reject(new Error("blocked by adblock")),
      showRewarded: () => Promise.reject(new Error("blocked by adblock")),
    };
    const result = await runTransitionAd({ config, state: defaultAdState(), now: NOW, provider });
    expect(result.shown).toBe(false);
    expect(result.reason).toBe("failed");
  });

  it("응답이 없으면 타임아웃 후 실패로 처리한다", async () => {
    const provider: AdProvider = {
      showInterstitial: () => new Promise<AdOutcome>(() => {}),
      showRewarded: () => new Promise<AdOutcome>(() => {}),
    };
    const result = await runTransitionAd({
      config,
      state: defaultAdState(),
      now: NOW,
      provider,
      timeoutMs: 10,
    });
    expect(result.shown).toBe(false);
    expect(result.reason).toBe("failed");
  });

  it("force 옵션은 쿨다운을 무시한다 (테스트/관리용)", async () => {
    const state = markInterstitialShown(defaultAdState(), NOW);
    const result = await runTransitionAd({
      config,
      state,
      now: NOW + 1000,
      force: true,
      provider: createMockAdProvider(),
    });
    expect(result.shown).toBe(true);
  });
});

describe("리워드 광고", () => {
  it("끝까지 시청(completed)했을 때만 완료된다", async () => {
    const completed = await runRewardedAd({
      provider: createMockAdProvider({ rewarded: "completed" }),
    });
    expect(completed.status).toBe("completed");

    const canceled = await runRewardedAd({ provider: createMockAdProvider({ rewarded: "skipped" }) });
    expect(canceled.status).toBe("canceled");

    const failed = await runRewardedAd({ provider: createFailingAdProvider() });
    expect(failed.status).toBe("failed");
  });

  it("예외/타임아웃도 실패로 처리해 보상을 주지 않는다", async () => {
    const throwing: AdProvider = {
      showInterstitial: async () => "completed",
      showRewarded: () => Promise.reject(new Error("network")),
    };
    expect((await runRewardedAd({ provider: throwing })).status).toBe("failed");

    const hanging: AdProvider = {
      showInterstitial: async () => "completed",
      showRewarded: () => new Promise<AdOutcome>(() => {}),
    };
    expect((await runRewardedAd({ provider: hanging, timeoutMs: 10 })).status).toBe("failed");
  });
});

describe("withTimeout", () => {
  it("먼저 끝난 쪽의 값을 돌려주고, 늦은 응답은 무시한다", async () => {
    await expect(withTimeout(Promise.resolve(1), 50, 0)).resolves.toBe(1);
    await expect(withTimeout(new Promise<number>(() => {}), 10, 0)).resolves.toBe(0);
    await expect(withTimeout(Promise.reject(new Error("x")), 50, 0)).resolves.toBe(0);
  });
});
