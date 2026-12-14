/**
 * ⚡ v3.9.0 폰 3D·통신 최적화 검사 — pixelRatio 상한 · 자동 화질 · 모달 프레임 · 429 백오프 폴링.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DESKTOP_PIXEL_RATIO_CAP,
  MIN_PIXEL_RATIO,
  MOBILE_PIXEL_RATIO_CAP,
  OVERLAY_FRAME_MS,
  POLL_MAX_FACTOR,
  createQualityWatch,
  isMobileLike,
  scenePixelRatio,
  shouldSkipFrame,
  startPollLoop,
} from "./taerinPerf";

describe("📱 기기 판별 (isMobileLike)", () => {
  it("갤럭시·아이폰·아이패드는 폰으로 본다", () => {
    expect(isMobileLike({ userAgent: "Mozilla/5.0 (Linux; Android 14; SM-S921N)", width: 390 })).toBe(true);
    expect(isMobileLike({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)", width: 390 })).toBe(true);
    expect(isMobileLike({ userAgent: "Mozilla/5.0 (iPad; CPU OS 17_0)", width: 820 })).toBe(true);
  });

  it("iPadOS 13+ 처럼 Mac UA 여도 터치가 여러 개면 패드로 본다", () => {
    expect(isMobileLike({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X)", maxTouchPoints: 5 })).toBe(true);
    expect(isMobileLike({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X)", maxTouchPoints: 0, width: 1440 })).toBe(false);
  });

  it("손가락 터치만 있는 기기·작은 창도 모바일 취급", () => {
    expect(isMobileLike({ userAgent: "Mozilla/5.0 (X11; Linux)", coarsePointer: true, width: 1280 })).toBe(true);
    expect(isMobileLike({ userAgent: "Mozilla/5.0 (X11; Linux)", width: 700 })).toBe(true);
  });

  it("넓은 PC 창은 PC로 본다", () => {
    expect(isMobileLike({ userAgent: "Mozilla/5.0 (Windows NT 10.0)", width: 1440 })).toBe(false);
  });
});

describe("⚡ pixelRatio 상한 (scenePixelRatio)", () => {
  it("폰(dpr 3)은 1.5 로 제한 — 픽셀 수가 4분의 1로 줄어든다", () => {
    expect(scenePixelRatio(3, true)).toBe(MOBILE_PIXEL_RATIO_CAP);
    expect(scenePixelRatio(2, true)).toBe(1.5);
  });

  it("PC(dpr 3)는 1.75, dpr 1 PC는 그대로", () => {
    expect(scenePixelRatio(3, false)).toBe(DESKTOP_PIXEL_RATIO_CAP);
    expect(scenePixelRatio(1, false)).toBe(1);
  });

  it("이상한 값(0·NaN·음수)이 와도 1 이상, 상한 이하", () => {
    expect(scenePixelRatio(0, true)).toBe(MIN_PIXEL_RATIO);
    expect(scenePixelRatio(Number.NaN, false)).toBe(MIN_PIXEL_RATIO);
    expect(scenePixelRatio(-4, true)).toBe(MIN_PIXEL_RATIO);
    expect(scenePixelRatio(0.5, true)).toBe(MIN_PIXEL_RATIO);
  });
});

describe("🌡️ 계속 보는 자동 화질 (createQualityWatch)", () => {
  it("느린 프레임이 3초 이어지면 화질을 낮추고, 최저값 아래로는 내리지 않는다", () => {
    const watch = createQualityWatch(1.5);
    const changes: number[] = [];
    // 20fps(0.05s) 로 1.5초 창을 여러 번 채웁니다.
    for (let i = 0; i < 60; i += 1) {
      const next = watch.sample(0.05);
      if (next !== null) changes.push(next);
    }
    expect(changes.length).toBeGreaterThan(0);
    expect(changes[0]).toBe(1.25);
    expect(changes.every((value) => value >= MIN_PIXEL_RATIO && value < 1.5)).toBe(true);
  });

  it("빠른 프레임이 이어지면(쿨다운 뒤) 다시 올린다", () => {
    let clock = 0;
    const watch = createQualityWatch(1.5, { now: () => clock * 1000 });
    const down: number[] = [];
    for (let i = 0; i < 90; i += 1) {
      clock += 0.05;
      const next = watch.sample(0.05);
      if (next !== null) down.push(next);
    }
    const lowest = watch.ratio;
    expect(lowest).toBeLessThan(1.5);
    const up: number[] = [];
    for (let i = 0; i < 1400; i += 1) {
      clock += 1 / 60;
      const next = watch.sample(1 / 60);
      if (next !== null) up.push(next);
    }
    expect(up.length).toBeGreaterThan(0);
    expect(watch.ratio).toBeGreaterThan(lowest);
    expect(watch.ratio).toBeLessThanOrEqual(1.5);
  });

  it("정상 속도(60fps)에서는 화질을 건드리지 않는다", () => {
    const watch = createQualityWatch(1.5);
    for (let i = 0; i < 600; i += 1) expect(watch.sample(1 / 60)).toBeNull();
    expect(watch.ratio).toBe(1.5);
  });
});

describe("🪟 모달·가려진 탭 프레임 (shouldSkipFrame)", () => {
  it("탭이 가려지면 그리지 않는다", () => {
    expect(shouldSkipFrame({ now: 1000, lastDraw: 0, hidden: true, overlayOpen: false })).toBe(true);
  });

  it("모달이 덮으면 66ms 에 한 번만 그린다", () => {
    expect(shouldSkipFrame({ now: 30, lastDraw: 0, hidden: false, overlayOpen: true })).toBe(true);
    expect(shouldSkipFrame({ now: OVERLAY_FRAME_MS, lastDraw: 0, hidden: false, overlayOpen: true })).toBe(false);
  });

  it("평상시에는 프레임을 건너뛰지 않는다", () => {
    expect(shouldSkipFrame({ now: 5, lastDraw: 0, hidden: false, overlayOpen: false })).toBe(false);
  });
});

describe("📡 폴링 루프 (startPollLoop)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("기본 간격마다 요청하고, 같은 순간에 두 번 보내지 않는다", async () => {
    vi.useFakeTimers();
    const tick = vi.fn().mockResolvedValue(undefined);
    const loop = startPollLoop({ tick, baseMs: 1000, isHidden: () => false });
    await vi.advanceTimersByTimeAsync(0);
    expect(tick).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(tick).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(3000);
    expect(tick.mock.calls.length).toBeLessThanOrEqual(6);
    loop.stop();
  });

  it("화면이 가려져 있으면 요청을 보내지 않는다", async () => {
    vi.useFakeTimers();
    let hidden = true;
    const tick = vi.fn().mockResolvedValue(undefined);
    const loop = startPollLoop({ tick, baseMs: 1000, isHidden: () => hidden });
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(5000);
    expect(tick).not.toHaveBeenCalled();
    expect(loop.stats().skippedHidden).toBeGreaterThan(0);
    // 창이 돌아오면 곧바로 한 번 받습니다.
    hidden = false;
    loop.kick();
    await vi.advanceTimersByTimeAsync(0);
    expect(tick).toHaveBeenCalledTimes(1);
    loop.stop();
  });

  it("429 를 받으면 간격을 2배로 늘리고 안내는 한 번만, 성공하면 원래대로", async () => {
    vi.useFakeTimers();
    const limited = vi.fn();
    const tick = vi
      .fn()
      .mockRejectedValueOnce(Object.assign(new Error("요청이 너무 많아요"), { status: 429 }))
      .mockRejectedValueOnce(Object.assign(new Error("요청이 너무 많아요"), { status: 429 }))
      .mockResolvedValue(undefined);
    const loop = startPollLoop({ tick, baseMs: 1000, isHidden: () => false, onRateLimit: limited });

    await vi.advanceTimersByTimeAsync(0); // 1번째 — 429
    expect(tick).toHaveBeenCalledTimes(1);
    expect(limited).toHaveBeenCalledTimes(1);
    expect(limited.mock.calls[0][1]).toBe(2000);

    await vi.advanceTimersByTimeAsync(1000); // 아직 2초가 안 지나 요청 없음
    expect(tick).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1100); // 2초 뒤 2번째 — 또 429
    expect(tick).toHaveBeenCalledTimes(2);
    expect(limited).toHaveBeenCalledTimes(1); // 두 번째는 안내하지 않음(도배 금지)
    expect(loop.stats().delayMs).toBe(4000);

    await vi.advanceTimersByTimeAsync(4100); // 4초 뒤 3번째 — 성공
    expect(tick).toHaveBeenCalledTimes(3);
    expect(loop.stats().delayMs).toBe(1000);
    expect(loop.stats().limited).toBe(2);

    await vi.advanceTimersByTimeAsync(1000);
    expect(tick).toHaveBeenCalledTimes(4);
    loop.stop();
  });

  it("429 가 계속되면 간격이 최대 배수까지만 늘어난다", async () => {
    vi.useFakeTimers();
    const tick = vi.fn().mockRejectedValue(Object.assign(new Error("과다"), { status: 429 }));
    const loop = startPollLoop({ tick, baseMs: 500, isHidden: () => false });
    await vi.advanceTimersByTimeAsync(60000);
    expect(loop.stats().delayMs).toBe(500 * POLL_MAX_FACTOR);
    loop.stop();
  });

  it("stop 뒤에는 아무것도 보내지 않는다", async () => {
    vi.useFakeTimers();
    const tick = vi.fn().mockResolvedValue(undefined);
    const loop = startPollLoop({ tick, baseMs: 500, isHidden: () => false });
    await vi.advanceTimersByTimeAsync(0);
    loop.stop();
    await vi.advanceTimersByTimeAsync(5000);
    expect(tick).toHaveBeenCalledTimes(1);
  });

  it("429 가 아닌 실패는 onError 로만 알리고 간격은 그대로", async () => {
    vi.useFakeTimers();
    const onError = vi.fn();
    const tick = vi.fn().mockRejectedValue(new Error("서버에 닿지 못했어요"));
    const loop = startPollLoop({ tick, baseMs: 1000, isHidden: () => false, onError });
    await vi.advanceTimersByTimeAsync(0);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(loop.stats().delayMs).toBe(1000);
    loop.stop();
  });
});
