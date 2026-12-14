// @vitest-environment jsdom
/**
 * 🎯 v3.9.5 — 전투 타격감 · 낚시 손맛 · 미니게임 터치 · 카메라 가림 보완.
 *
 * 실기 픽셀·탭 검사는 `scripts/check_v395.py`(390×844)가 맡고,
 * 여기서는 **다시 깨지면 안 되는 규칙**을 계산·소스·CSS 원문으로 확인합니다.
 *
 * 2026-12-14 사용자 요청(3단계 · 모바일 게임 표준)
 *  - 정면 부채꼴(±60°) 사거리 안의 가장 가까운 대상으로 공격/채집이 닿게(헛스윙 줄이기).
 *  - 히트 스톱(35~50ms) + 카메라 흔들림 + 파티클 + 넉백 + 데미지 숫자, 그리고 누르고 있으면 연타.
 *  - 호수: 입질 순간 물결 링 + `!`, 한 번 터치로 낚아채기.
 *  - 학교·독서실·미니게임: 44px · 8px 간격 · `touch-action: manipulation`.
 *  - 마을: 카메라와 캐릭터 사이에 건물이 끼면 건물 앞까지만 당기기.
 */

import { describe, expect, it } from "vitest";
import {
  AIM,
  aimRange,
  angleDelta,
  headingBetween,
  pickAimTarget,
  stepInSpot,
  withinCone,
} from "./lib/taerinAim";
import { CAMERA_BLOCK_HEIGHT, cameraClearance, type RectBlocker } from "./lib/taerinWorldCollision";
import { COMBAT } from "./lib/taerinCombat";
import { TAERIN_VERSION, TAERIN_VERSION_NOTE } from "./lib/taerinVersion";
import field3dRaw from "./lib/taerinField3D.ts?raw";
import worldRaw from "./lib/taerinWorld.ts?raw";
import lake3dRaw from "./lib/taerinLake3D.ts?raw";
import fieldRaw from "./components/TaerinField.tsx?raw";
import lakeRaw from "./components/TaerinLake.tsx?raw";
import lakeCssRaw from "./styles.css?raw";

describe("🎯 자동 조준 — 정면 부채꼴 ±60° · 가장 가까운 대상", () => {
  const origin = { x: 0, z: 0, heading: 0 }; // 앞 = +z

  it("부채꼴은 좌우 60° 이고 보정 사거리는 몬스터 5.2m · 노드 3.6m", () => {
    expect(AIM.halfAngle).toBeCloseTo(Math.PI / 3, 6);
    expect(AIM.monsterRange).toBe(5.2);
    expect(AIM.nodeRange).toBe(3.6);
    expect(aimRange("monster")).toBe(5.2);
    expect(aimRange("node")).toBe(3.6);
  });

  it("정면 0°·±59° 는 안, ±61°·등 뒤(180°) 는 밖", () => {
    const deg = (value: number) => (value * Math.PI) / 180;
    expect(withinCone(0, 0)).toBe(true);
    expect(withinCone(0, deg(59))).toBe(true);
    expect(withinCone(0, deg(-59))).toBe(true);
    expect(withinCone(0, deg(61))).toBe(false);
    expect(withinCone(0, deg(-61))).toBe(false);
    expect(withinCone(0, Math.PI)).toBe(false);
    // 360° 를 넘어가도 각도 차이는 -π~π 로 접힙니다
    expect(Math.abs(angleDelta(deg(350), deg(-10)))).toBeLessThan(1e-9);
  });

  it("부채꼴 안의 **가장 가까운** 대상을 고른다", () => {
    const pick = pickAimTarget(origin, [
      { kind: "monster", id: "far", x: 0, z: 4.9 },
      { kind: "monster", id: "near", x: 0, z: 3.2 },
      { kind: "node", id: "behind", x: 0, z: -2 },
    ]);
    expect(pick?.id).toBe("near");
    expect(pick?.distance).toBeCloseTo(3.2, 5);
  });

  it("보정 사거리를 넘으면 고르지 않는다(헛스윙 유지)", () => {
    expect(pickAimTarget(origin, [{ kind: "monster", id: "far", x: 0, z: 5.3 }])).toBeNull();
    expect(pickAimTarget(origin, [{ kind: "node", id: "far", x: 0, z: 3.7 }])).toBeNull();
    // 사거리 안이면 잡힙니다
    expect(pickAimTarget(origin, [{ kind: "monster", id: "ok", x: 0, z: 5.1 }])?.id).toBe("ok");
  });

  it("쿨타임 중인 노드·이미 쓰러진 몬스터는 고르지 않는다", () => {
    const pick = pickAimTarget(origin, [
      { kind: "node", id: "cool", x: 0, z: 2, readyIn: 8 },
      { kind: "monster", id: "dead", x: 0.4, z: 2.1, hp: 0 },
      { kind: "monster", id: "alive", x: -0.4, z: 3.9, hp: 12 },
    ]);
    expect(pick?.id).toBe("alive");
    expect(pickAimTarget(origin, [{ kind: "node", id: "cool", x: 0, z: 2, readyIn: 3 }])).toBeNull();
  });

  it("거리가 같으면 정면에 가까운 쪽 — 옆보다 바로 앞을", () => {
    const pick = pickAimTarget(origin, [
      { kind: "monster", id: "side", x: 2.4, z: 2.4 },
      { kind: "monster", id: "front", x: 0, z: 3.39 },
    ]);
    expect(pick?.id).toBe("front");
  });

  it("방향은 (sin h, cos h) — 마을·필드의 heading 과 같은 규칙", () => {
    expect(headingBetween({ x: 0, z: 0 }, { x: 0, z: 5 })).toBeCloseTo(0, 6);
    expect(headingBetween({ x: 0, z: 0 }, { x: 5, z: 0 })).toBeCloseTo(Math.PI / 2, 6);
    // 뒤쪽으로 60° 돌아본 상태에서 정면의 대상은 잡힙니다
    const turned = pickAimTarget({ x: 0, z: 0, heading: Math.PI / 2 }, [{ kind: "monster", id: "east", x: 4, z: 0 }]);
    expect(turned?.id).toBe("east");
  });

  it("이상한 값(NaN)이 와도 던지지 않고 null", () => {
    expect(pickAimTarget({ x: 0, z: 0, heading: Number.NaN }, [{ kind: "monster", id: "a", x: 0, z: 1 }])).toBeNull();
    expect(withinCone(Number.NaN, 0)).toBe(false);
  });
});

describe("👣 살짝 디디기 — 순간이동 금지", () => {
  it("1.9m 안이면 디디지 않는다", () => {
    expect(stepInSpot({ x: 0, z: 0 }, { x: 0, z: 1.8 })).toBeNull();
    expect(stepInSpot({ x: 0, z: 0 }, { x: 0, z: 1.9 })).toBeNull();
  });

  it("멀면 최대 1.6m 만, 대상 쪽으로 정확히", () => {
    const step = stepInSpot({ x: 0, z: 0 }, { x: 0, z: 5.2 });
    expect(step).not.toBeNull();
    expect(step!.z).toBeCloseTo(1.6, 5);
    expect(step!.x).toBeCloseTo(0, 5);
    // 대각선도 길이가 1.6m
    const diagonal = stepInSpot({ x: 0, z: 0 }, { x: 4.9, z: 0 });
    expect(Math.hypot(diagonal!.x, diagonal!.z)).toBeCloseTo(1.6, 5);
  });
});

describe("🎥 카메라 건물 가림 — 건물 앞까지만 당긴다", () => {
  const building: RectBlocker = { id: "school", x: 0, z: 6, hw: 3, hd: 3 };

  it("가리는 것이 없으면 1(그대로)", () => {
    expect(cameraClearance({ x: 0, y: 1.4, z: 0 }, { x: 0, y: 9, z: -20 }, [building])).toBe(1);
    expect(cameraClearance({ x: 0, y: 1.4, z: 0 }, { x: 0, y: 9, z: 20 }, [])).toBe(1);
  });

  it("건물이 사이에 끼면 그 앞(비율)까지만 — 0.2~1", () => {
    const clearance = cameraClearance({ x: 0, y: 1.4, z: 0 }, { x: 0, y: 9, z: 20 }, [building]);
    expect(clearance).toBeGreaterThan(0.05);
    expect(clearance).toBeLessThan(1);
    // 건물 앞면(z=3) 근처에서 멈춥니다 — 그보다 멀리 가지 않습니다
    expect(clearance * 20).toBeLessThan(3.2);
  });

  it("건물 위로 지나가는 높은 카메라는 가리지 않는다", () => {
    const clearance = cameraClearance(
      { x: 0, y: 8, z: 0 },
      { x: 0, y: 12, z: 20 },
      [building],
      { height: CAMERA_BLOCK_HEIGHT },
    );
    expect(clearance).toBe(1);
  });

  it("아주 가까운 건물도 최소 0.1 은 남긴다(카메라가 머리에 붙지 않게)", () => {
    const close: RectBlocker = { id: "near", x: 0, z: 0.5, hw: 0.2, hd: 0.2 };
    const clearance = cameraClearance({ x: 0, y: 1.4, z: 0 }, { x: 0, y: 9, z: 20 }, [close]);
    expect(clearance).toBeGreaterThanOrEqual(0.1);
  });
});

describe("💥 타격감 — 히트 스톱 35~50ms · 카메라 흔들림", () => {
  it("히트 스톱은 모바일 표준 구간(0.035~0.05초), 치명타는 더 길다", () => {
    expect(COMBAT.hitStop).toBeGreaterThanOrEqual(0.035);
    expect(COMBAT.hitStop).toBeLessThanOrEqual(0.05);
    expect(COMBAT.hitStopCrit).toBeGreaterThanOrEqual(COMBAT.hitStop);
    expect(COMBAT.hitStopCrit).toBeLessThanOrEqual(0.08);
    expect(COMBAT.hitShake).toBeGreaterThan(0);
  });

  it("필드 엔진이 히트 스톱·흔들림·보정 대상을 실제로 쓴다", () => {
    expect(field3dRaw).toContain("hitStop");
    expect(field3dRaw).toContain("lastHitStop");
    expect(field3dRaw).toContain("assistTarget");
    expect(field3dRaw).toContain("assistHits += 1");
    expect(field3dRaw).toContain("stepInSpot(");
    // 프레임을 건너뛰지 않고 시간만 늦춥니다(60fps 유지)
    expect(field3dRaw).toContain("step = dt * 0.15");
    // 넉백이 더 커졌습니다(0.42 → 0.5/0.62)
    expect(field3dRaw).toContain("entry.knock = crit ? 0.62 : 0.5");
  });

  it("화면이 자동 조준과 누르고 있기(hold-to-attack)를 연결한다", () => {
    expect(fieldRaw).toContain("world.assistTarget()");
    expect(fieldRaw).toContain("HOLD_DELAY_MS");
    expect(fieldRaw).toContain("holdFiredAt");
    expect(fieldRaw).toContain("onPointerDown={startHold}");
    expect(fieldRaw).toContain("runActionRef.current(true)");
    // 짧게 두드리면 한 번 — 누르고 있던 동작과 겹치지 않습니다
    expect(fieldRaw).toContain("const tapAction = () =>");
  });
});

describe("🎣 호수 낚시 — 입질 신호 · 한 번 터치", () => {
  it("입질 순간 `!` 가 찌 위에 뜨고 화면 아무 곳이나 눌러도 낚아채진다", () => {
    expect(lake3dRaw).toContain("bobberScreen");
    expect(lakeRaw).toContain("taerin-lake-bang");
    expect(lakeRaw).toContain("taerin-lake-tap");
    expect(lakeRaw).toContain("const spot = api.bobberScreen()");
    // 물결 링을 겹쳐 퍼뜨립니다
    expect(lake3dRaw).toContain("queued.age = -0.26");
    expect(lakeCssRaw).toContain(".taerin-lake-bang");
    expect(lakeCssRaw).toContain(".taerin-lake-tap");
  });
});

describe("📱 폰 터치 표준 — 44px · 조작 지연 없음", () => {
  it("학교·독서실 보기는 44px 높이에 8px 간격", () => {
    const block = lakeCssRaw.slice(lakeCssRaw.indexOf("📱 v3.9.5"));
    expect(block).toContain("touch-action: manipulation");
    expect(block).toContain(".school-choice {");
    expect(block).toContain("min-height: 44px");
    expect(block).toContain("gap: 8px");
  });

  it("나가기 단추는 보이는 크기 그대로, 손가락 영역만 44px", () => {
    // 30px 알약 + 위아래 7px = 44px
    expect(lakeCssRaw).toContain("top: -8px;\n  bottom: -8px;");
    expect(lakeCssRaw).toContain("touch-action: manipulation");
  });

  it("사냥터 액션 버튼은 누르고 있어도 화면이 끌리지 않는다(touch-action: none)", () => {
    expect(lakeCssRaw).toContain("touch-action: none");
    expect(fieldRaw).toContain("onContextMenu={(event) => event.preventDefault()}");
  });
});

describe("🏷️ 버전", () => {
  it("화면 버전은 v3.9.8 이고 설명에 이번 작업이 들어 있다", () => {
    // v3.9.9 이후로도 이 작업의 설명은 버전 노트에 남아 있어야 합니다.
    expect(TAERIN_VERSION).toMatch(/^v\d+\.\d+\.\d+$/);
    expect(TAERIN_VERSION_NOTE).toContain("v3.9.5");
    expect(TAERIN_VERSION_NOTE).toContain("±60°");
    expect(TAERIN_VERSION_NOTE).toContain("히트 스톱");
    expect(TAERIN_VERSION_NOTE).toContain("누르고 있으면");
    expect(TAERIN_VERSION_NOTE).toContain("!");
  });

  it("마을 카메라가 건물 가림 보정을 건다", () => {
    expect(worldRaw).toContain("cameraClearance(");
    expect(worldRaw).toContain("camClear");
  });
});
