// @vitest-environment jsdom
/**
 * 🕹️ v3.9.4 — 이동·카메라·모달 모바일 표준.
 *
 * 실기 픽셀·멀티터치 검사는 `scripts/check_v394.py`(390×844)가 맡고,
 * 여기서는 **다시 깨지면 안 되는 규칙**을 계산·소스·CSS 원문으로 확인합니다.
 *
 * 2026-12-14 사용자 요청
 *  - 조이스틱: 데드존 8~10% · 최대 반경 클램프 · 멀티터치(왼손 이동 + 오른손 공격).
 *  - 카메라: 화면 드래그와 조이스틱이 섞이지 않게, 따라가기가 뚝 끊기지 않게, 벽 뒤에서
 *    시야가 가리지 않게 위아래 각도에 상·하한.
 *  - 모달: 작은 폰에서도 제목·닫기 단추가 잘리지 않고(max-height 86dvh) 안에서 스크롤,
 *    바깥 어두운 곳을 눌러 닫기, 닫기 단추 터치 타겟 40~44px.
 *  - 참고: v3.9.3 테스트 중 빈 API 응답에 `다음 습격까지 NaN:NaN` 이 보였음.
 */

import { describe, expect, it } from "vitest";
import {
  ORBIT_SMOOTH_RATE,
  STICK_DEADZONE,
  STICK_MIN_DEADZONE_PX,
  addOrbit,
  dampingFactor,
  easeOrbit,
  easeToward,
  readStick,
  stickDeadzone,
  stickTravel,
} from "./lib/taerinInput";
import {
  WAVE_ANCHOR_TS,
  WAVE_PERIOD_SEC,
  emptyDefenseState,
  formatCountdown,
  formatDuration,
  localWaveClock,
  sanitizeWaveBadge,
  timelineFromClock,
} from "./lib/taerinDefense";
import { NO_CLOCK as SYNC_NO_CLOCK, clockText, waveBadge } from "./lib/taerinWorldSync";
import { TAERIN_VERSION, TAERIN_VERSION_NOTE } from "./lib/taerinVersion";
import worldRaw from "./lib/taerinWorld.ts?raw";
import field3dRaw from "./lib/taerinField3D.ts?raw";
import world3dRaw from "./components/TaerinWorld3D.tsx?raw";
import fieldRaw from "./components/TaerinField.tsx?raw";
import stylesRaw from "./styles.css?raw";

describe("🕹️ 조이스틱 — 데드존·클램프·대각선", () => {
  const TRAVEL = 28;

  it("데드존은 이동 반경의 9%이고 최소 3px", () => {
    expect(STICK_DEADZONE).toBeCloseTo(0.09, 5);
    // 반경 60px 이면 9% = 5.4px
    expect(stickDeadzone(60)).toBeCloseTo(60 * STICK_DEADZONE, 5);
    // 손잡이가 작아 28px 밖에 안 움직이는 조이스틱은 최소 3px(≈10.7%)이 데드존
    expect(stickDeadzone(TRAVEL)).toBe(STICK_MIN_DEADZONE_PX);
    expect(stickDeadzone(20)).toBe(STICK_MIN_DEADZONE_PX);
    expect(stickDeadzone(0)).toBe(STICK_MIN_DEADZONE_PX);
  });

  it("손떨림(반경의 8% 이하)은 0 — 캐릭터가 부르르 떨지 않는다", () => {
    const tremor = readStick(100, 100, TRAVEL, 100, 100 - TRAVEL * 0.08);
    expect(tremor.magnitude).toBe(0);
    expect(tremor.right).toBe(0);
    expect(tremor.forward).toBe(0);
    const tiny = readStick(100, 100, TRAVEL, 102, 100);
    expect(tiny.magnitude).toBe(0);
  });

  it("데드존을 넘으면 0 → 1 로 부드럽게 커진다(중간값이 있다)", () => {
    const half = readStick(100, 100, TRAVEL, 100 + TRAVEL * 0.5, 100);
    expect(half.magnitude).toBeGreaterThan(0.1);
    expect(half.magnitude).toBeLessThan(0.7);
    const edge = readStick(100, 100, TRAVEL, 100 + TRAVEL * 0.99, 100);
    expect(edge.magnitude).toBeGreaterThan(half.magnitude);
    expect(edge.magnitude).toBeLessThanOrEqual(1);
  });

  it("최대 반경 클램프 — 손가락이 원 밖으로 나가도 손잡이는 테두리, 세기는 1", () => {
    const far = readStick(100, 100, TRAVEL, 100, 100 + 400);
    expect(Math.hypot(far.knobX, far.knobY)).toBeCloseTo(TRAVEL, 5);
    expect(far.forward).toBeCloseTo(-1, 5);
    expect(far.magnitude).toBeCloseTo(1, 5);
  });

  it("대각선은 직선보다 빠르지 않다(길이 1 이하) · 방향은 45도", () => {
    const diagonal = readStick(100, 100, TRAVEL, 100 + TRAVEL, 100 - TRAVEL);
    expect(Math.hypot(diagonal.right, diagonal.forward)).toBeLessThanOrEqual(1.0001);
    expect(diagonal.right).toBeCloseTo(diagonal.forward, 5);
    expect(diagonal.right).toBeCloseTo(Math.SQRT1_2, 3);
  });

  it("화면 위로 밀면 앞(forward +), 아래로 밀면 뒤", () => {
    const up = readStick(100, 100, TRAVEL, 100, 100 - TRAVEL);
    expect(up.forward).toBeCloseTo(1, 5);
    expect(up.right).toBeCloseTo(0, 5);
    const down = readStick(100, 100, TRAVEL, 100, 100 + TRAVEL);
    expect(down.forward).toBeCloseTo(-1, 5);
  });

  it("이동 반경은 (바닥 원 - 손잡이)/2 — 손잡이가 원 밖으로 삐져나가지 않는다", () => {
    expect(stickTravel(88, 32)).toBe(28);
    expect(stickTravel(88, 44)).toBe(22);
    expect(stickTravel(0, 0)).toBeGreaterThanOrEqual(16);
  });

  it("이상한 값이 들어와도 0으로 (NaN 방어)", () => {
    const broken = readStick(100, 100, Number.NaN, Number.NaN, 100);
    expect(broken.magnitude).toBe(0);
  });
});

describe("🎥 카메라 — 부드러운 감속 · 위아래 한계", () => {
  it("지수 감속은 dt 가 커도 0~1 사이", () => {
    expect(dampingFactor(0.016, ORBIT_SMOOTH_RATE)).toBeGreaterThan(0);
    expect(dampingFactor(0.016, ORBIT_SMOOTH_RATE)).toBeLessThan(0.5);
    expect(dampingFactor(10, ORBIT_SMOOTH_RATE)).toBeLessThanOrEqual(1);
    expect(dampingFactor(Number.NaN, 10)).toBe(0);
  });

  it("목표 각도는 한 번에 도달하지 않고 여러 프레임에 걸쳐 따라간다", () => {
    const goal = { yaw: Math.PI / 2, pitch: 0.4 };
    const orbit = { yaw: 0, pitch: 0.32 };
    easeOrbit(orbit, goal, 0.016);
    expect(orbit.yaw).toBeGreaterThan(0);
    expect(orbit.yaw).toBeLessThan(goal.yaw);
    for (let index = 0; index < 60; index += 1) easeOrbit(orbit, goal, 0.016);
    expect(orbit.yaw).toBeCloseTo(goal.yaw, 3);
    expect(orbit.pitch).toBeCloseTo(0.4, 3);
  });

  it("위아래 시점은 상·하한을 넘는 목표를 만들지 않는다", () => {
    const goal = { yaw: 0, pitch: 0.3 };
    const options = { yawSpeed: 0.006, pitchSpeed: 0.0045, minPitch: 0.14, maxPitch: 1.1 };
    addOrbit(goal, 0, -10000, options);
    expect(goal.pitch).toBe(0.14);
    addOrbit(goal, 0, 10000, options);
    expect(goal.pitch).toBe(1.1);
    addOrbit(goal, 100, 0, options);
    expect(goal.yaw).toBeLessThan(0);
  });

  it("easeToward 는 NaN 을 옮기지 않는다", () => {
    expect(easeToward(Number.NaN, 3, 0.016, 10)).toBe(3);
    expect(easeToward(2, Number.NaN, 0.016, 10)).toBe(2);
  });

  it("마을·필드 카메라 모두 목표 각도(orbitGoal)를 감속으로 따라간다", () => {
    for (const [name, raw] of [
      ["마을", worldRaw],
      ["외곽 필드", field3dRaw],
    ] as const) {
      expect({ name, goal: raw.includes("const orbitGoal: OrbitGoal") }).toEqual({ name, goal: true });
      expect({ name, ease: raw.includes("easeOrbit(orbit, orbitGoal, dt)") }).toEqual({ name, ease: true });
      expect({ name, add: raw.includes("addOrbit(orbitGoal") }).toEqual({ name, add: true });
    }
    // 하한을 올려 벽·건물 뒤에서 시야가 통째로 가리지 않게
    expect(worldRaw).toContain("const ORBIT_MIN_PITCH = 0.14;");
    expect(field3dRaw).toContain("const ORBIT_MIN_PITCH = 0.15;");
  });
});

describe("🖐️ 멀티터치 — 조이스틱과 시점·공격이 서로 간섭하지 않는다", () => {
  it("마을 조이스틱은 pointerId 하나만 추적하고 데드존 계산을 공용 함수로 한다", () => {
    expect(world3dRaw).toContain("const travel = stickTravel(rect.width");
    expect(world3dRaw).toContain("const read = readStick(");
    expect(world3dRaw).toContain("if (activeId.current !== null && activeId.current !== event.pointerId) return;");
    expect(world3dRaw).toContain("onLostPointerCapture");
  });

  it("외곽 필드 조이스틱도 같은 규칙", () => {
    expect(fieldRaw).toContain("const travel = stickTravel(rect.width");
    expect(fieldRaw).toContain("const read = readStick(");
    expect(fieldRaw).toContain("if (joystick.current.id !== null && joystick.current.id !== event.pointerId) return;");
  });

  it("필드 시점 회전은 한 손가락만 받는다(두 번째 손가락이 스치면 끊기던 문제)", () => {
    expect(fieldRaw).toContain("if (pointer.id !== -1) return;");
    expect(fieldRaw).toContain('canvas.addEventListener("lostpointercapture", onLost)');
  });

  it("마을 캔버스도 캡처가 풀리면 손가락 상태를 비운다", () => {
    expect(world3dRaw).toContain("onLostPointerCapture={onLostCapture}");
    expect(world3dRaw).toContain("const onLostCapture = (event: React.PointerEvent<HTMLCanvasElement>)");
  });

  it("검사용 손잡이가 이동 입력·시점 각도를 내보낸다", () => {
    expect(worldRaw).toContain("touchState,");
    expect(world3dRaw).toContain("__taerinTouch");
    expect(field3dRaw).toContain("touchState: () => ({");
  });
});

describe("🛡️ 습격 타이머 — NaN 을 화면에 내보내지 않는다", () => {
  it("빈 값이면 --:-- (0 으로 지어내지 않는다)", () => {
    expect(formatCountdown(Number.NaN)).toBe("--:--");
    expect(formatCountdown(undefined)).toBe("--:--");
    expect(formatCountdown(null)).toBe("--:--");
    expect(formatDuration(Number.NaN)).toBe("--:--");
    expect(clockText(undefined)).toBe("--:--");
    expect(clockText(Number.NaN)).toBe("--:--");
    expect(SYNC_NO_CLOCK).toBe("--:--");
    // 정상 값은 그대로
    expect(formatCountdown(520)).toBe("08:40");
    expect(clockText(300)).toBe("05:00");
  });

  it("서버 웨이브가 빈 응답이어도 배지에 NaN 이 없다", () => {
    const empty = {} as unknown as Parameters<typeof waveBadge>[0];
    expect(waveBadge(null)).toContain("확인 중");
    expect(waveBadge(empty)).not.toContain("NaN");
    const partial = { active: false } as unknown as Parameters<typeof waveBadge>[0];
    expect(waveBadge(partial)).toBe("🛡️ 다음 습격까지 --:--");
    const active = { active: true } as unknown as Parameters<typeof waveBadge>[0];
    expect(waveBadge(active)).toBe("⚔️ 습격 중!");
  });

  it("서버가 준 배지 글자에 NaN 이 섞이면 현지 시계로 다시 센다", () => {
    // 습격 중이 아닌 시각(기준점 + 5분)으로 고정
    const clock = localWaveClock((WAVE_ANCHOR_TS + 300) * 1000);
    const fixed = sanitizeWaveBadge("🛡️ 다음 습격까지 NaN:NaN", clock, { active: false });
    expect(fixed).not.toContain("NaN");
    expect(fixed).toContain("다음 습격까지");
    // 멀쩡한 글자는 그대로 둔다
    expect(sanitizeWaveBadge("🛡️ 다음 습격까지 04:20", clock)).toBe("🛡️ 다음 습격까지 04:20");
    // 글자가 아예 없으면 시계로 채운다
    expect(sanitizeWaveBadge(undefined, { ...clock, active: false, next_wave_sec: 90 })).toBe(
      "🛡️ 다음 습격까지 01:30",
    );
  });

  it("localWaveClock·timelineFromClock 은 NaN 입력에도 유한한 값", () => {
    const clock = localWaveClock(Number.NaN);
    expect(Number.isFinite(clock.next_wave_sec)).toBe(true);
    expect(Number.isFinite(clock.wave_number)).toBe(true);
    const timeline = timelineFromClock({} as Parameters<typeof timelineFromClock>[0], Number.NaN);
    expect(Number.isFinite(timeline.nextWaveAt)).toBe(true);
    expect(Number.isFinite(timeline.waveNumber)).toBe(true);
  });

  it("기본 상태의 배지는 10:00 에 멈춘 글자가 아니라 지금 시계", () => {
    const state = emptyDefenseState();
    expect(state.badge).not.toContain("NaN");
    const match = /(\d\d):(\d\d)/.exec(state.badge);
    expect(match).not.toBeNull();
    const seconds = Number(match![1]) * 60 + Number(match![2]);
    expect(seconds).toBeGreaterThanOrEqual(0);
    expect(seconds).toBeLessThanOrEqual(WAVE_PERIOD_SEC);
  });
});

describe("🪟 모달 표준 — 86dvh · 안쪽 스크롤 · 닫기 44px", () => {
  const css: string = stylesRaw;

  it("여섯 창 모두 86dvh 를 넘지 않는다(작은 폰에서 제목이 잘리지 않게)", () => {
    const block = css.slice(css.indexOf("v3.9.4 — 모달 · 팝오버 모바일 표준"));
    expect(block.length).toBeGreaterThan(100);
    for (const selector of [
      ".taerin-world-sheet,",
      ".taerin-craft-sheet,",
      ".taerin-craft-sheet.is-detail,",
      ".taerin-admin,",
      ".taerin-defense-sheet",
    ]) {
      expect(block.slice(0, block.indexOf(".taerin-world-sheet,") + 400)).toContain(selector);
    }
    expect(block).toContain("max-height: min(86dvh, 720px);");
    expect(block).toContain("max-height: 86vh;");
  });

  it("스크롤은 내용 상자에서, 손가락 스크롤이 튕겨 나가지 않게", () => {
    expect(css).toContain("-webkit-overflow-scrolling: touch;");
    expect(css).toContain("overscroll-behavior: contain;");
    expect(css).toContain(".taerin-craft-body {");
    expect(css.slice(css.indexOf(".taerin-craft-body {"))).toContain("overflow-y: auto;");
  });

  it("제목·닫기 줄은 sticky — 스크롤해도 위에 남는다", () => {
    const head = css.slice(css.indexOf(".taerin-world-sheet-head {"), css.indexOf(".taerin-world-sheet-head {") + 400);
    expect(head).toContain("position: sticky");
    // 마지막(가장 뒤에 온) 규칙이 실제로 적용되는 규칙입니다.
    const admin = css.slice(css.lastIndexOf(".taerin-admin-head {"), css.lastIndexOf(".taerin-admin-head {") + 400);
    expect(admin).toContain("position: sticky");
    const editorStart = css.lastIndexOf(".taerin-editor-row.is-tabs {");
    expect(css.slice(editorStart, editorStart + 300)).toContain("position: sticky");
  });

  it("닫기 단추는 투명 히트 영역으로 44px 를 확보한다", () => {
    const block = css.slice(css.indexOf(".taerin-world-sheet-head button::after,"));
    expect(block).toContain("inset: -6px");
    for (const selector of [".taerin-sheet-close::after", ".taerin-admin-close::after", ".taerin-editor-close::after"]) {
      expect(block).toContain(selector);
    }
  });

  it("바깥 어두운 곳을 눌러 닫는 길이 여섯 창 모두에 있다", async () => {
    const shop = await import("./components/TaerinShop.tsx?raw");
    const craft = await import("./components/TaerinCraftSheet.tsx?raw");
    const defense = await import("./components/TaerinDefense.tsx?raw");
    const friends = await import("./components/TaerinFriendsWindow.tsx?raw");
    const admin = await import("./components/TaerinAdminPanel.tsx?raw");
    expect(String(shop.default)).toContain("event.target === event.currentTarget");
    expect(String(craft.default)).toContain("taerin-craft-backdrop");
    expect(String(craft.default)).toContain("onClick={onClose}");
    expect(String(defense.default)).toContain("event.target === event.currentTarget");
    expect(String(friends.default)).toContain("event.target === event.currentTarget");
    expect(String(admin.default)).toContain("onClick={onClose}");
  });
});

describe("🏷️ 버전", () => {
  it("버전 배지는 v3.9.4 이상(지금은 상위 버전)", () => {
    // 이후 버전에서도 v3.9.4 의 규칙이 설명에 남아 있는지만 확인합니다.
    expect(TAERIN_VERSION).toMatch(/^v3\.(9|1\d)\.\d+$/);
    expect(TAERIN_VERSION_NOTE).toContain("v3.9.4");
    expect(TAERIN_VERSION_NOTE).toContain("데드존");
  });
});
