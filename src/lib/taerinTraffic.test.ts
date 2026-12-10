import { describe, expect, it } from "vitest";
import {
  CROSSWALK_HALF_X,
  CROSSWALK_ZONE,
  anybodyOnCrosswalk,
  crosswalkStopX,
  onCrosswalk,
  pedestrianInLane,
  stepCar,
  type CarObstacle,
} from "./taerinTraffic";
import { CROSSWALK_Z, PATH_HALF, ROAD_FAR_EDGE, ROAD_NEAR_EDGE } from "./taerinWorldPlaces";

/**
 * 🚗 횡단보도 앞 정지 — 보행자가 건너는데 차가 유령처럼 지나가면 안 됩니다.
 */
describe("태린이 마을 횡단보도 차량 정지", () => {
  it("줄무늬 위·양옆 인도는 보행자 감지 구역이다", () => {
    expect(onCrosswalk({ x: 0, z: CROSSWALK_Z })).toBe(true);
    expect(onCrosswalk({ x: PATH_HALF - 0.4, z: CROSSWALK_Z })).toBe(true);
    expect(onCrosswalk({ x: 0, z: ROAD_NEAR_EDGE })).toBe(true);
    expect(onCrosswalk({ x: 0, z: ROAD_FAR_EDGE })).toBe(true);
    // 인도 끝(건너기 직전)도 미리 봅니다
    expect(onCrosswalk({ x: 0, z: CROSSWALK_ZONE.maxZ })).toBe(true);
    // 길 위에서 한참 떨어진 잔디는 아닙니다
    expect(onCrosswalk({ x: 0, z: CROSSWALK_Z + 8 })).toBe(false);
    expect(onCrosswalk({ x: CROSSWALK_ZONE.maxX + 1, z: CROSSWALK_Z })).toBe(false);
  });

  it("보행자 한 명만 구역에 있어도 '건너는 중'이다", () => {
    expect(anybodyOnCrosswalk([{ x: -9, z: 0 }])).toBe(false);
    expect(
      anybodyOnCrosswalk([
        { x: -9, z: 0 },
        { x: 0.5, z: CROSSWALK_Z + 1 },
      ]),
    ).toBe(true);
  });

  it("정지선은 줄무늬 앞 — 차 앞범퍼가 줄무늬를 넘지 않는다", () => {
    const halfLength = 1.3;
    const lineUp = crosswalkStopX(1, halfLength);
    const lineDown = crosswalkStopX(-1, halfLength);
    expect(lineUp).toBeLessThan(-CROSSWALK_HALF_X);
    expect(lineUp + halfLength).toBeLessThan(-CROSSWALK_HALF_X);
    expect(lineDown).toBeGreaterThan(CROSSWALK_HALF_X);
    expect(lineDown - halfLength).toBeGreaterThan(CROSSWALK_HALF_X);
  });

  it("차선 위 사람만 차 앞을 막는다 (인도·잔디는 통과)", () => {
    const laneZ = CROSSWALK_Z - 1.4;
    expect(pedestrianInLane({ x: 0, z: laneZ }, laneZ)).toBe(true);
    expect(pedestrianInLane({ x: 0, z: laneZ + 1.0 }, laneZ)).toBe(true);
    expect(pedestrianInLane({ x: 0, z: CROSSWALK_Z + 1.4 }, laneZ)).toBe(false);
  });
});

describe("stepCar — 정지선에서 서고, 비면 다시 출발", () => {
  const halfLength = 1.3;
  const stopLine: CarObstacle = { x: crosswalkStopX(1, halfLength), radius: 0, gap: 0 };

  it("막는 것이 멀리 있으면 순항 속도 그대로 간다", () => {
    const step = stepCar({
      x: -40,
      speed: 5,
      dir: 1,
      cruise: 5,
      halfLength,
      dt: 1 / 60,
      obstacles: [stopLine],
    });
    expect(step.speed).toBeCloseTo(5, 5);
    expect(step.x).toBeGreaterThan(-40);
    expect(step.stopped).toBe(false);
  });

  it("정지선에 다가가면 속도가 줄고, 선을 넘지 않고 선다", () => {
    let x = -12;
    let speed = 6;
    let stoppedAt: number | null = null;
    for (let frame = 0; frame < 60 * 20; frame += 1) {
      const step = stepCar({
        x,
        speed,
        dir: 1,
        cruise: 6,
        halfLength,
        dt: 1 / 60,
        obstacles: [stopLine],
      });
      x = step.x;
      speed = step.speed;
      expect(x).toBeLessThanOrEqual(stopLine.x + 1e-6);
      if (step.stopped && stoppedAt === null) stoppedAt = x;
    }
    expect(stoppedAt).not.toBeNull();
    // 앞범퍼가 정지선에 닿은 자리에 서 있다
    expect(x + halfLength).toBeCloseTo(stopLine.x, 1);
    expect(speed).toBe(0);
  });

  it("보행자가 비키면 0 에서 서서히 다시 나아간다", () => {
    let x = crosswalkStopX(1, halfLength);
    let speed = 0;
    // 막는 것이 사라진 첫 프레임은 아직 느리다
    const first = stepCar({ x, speed, dir: 1, cruise: 5, halfLength, dt: 1 / 60, obstacles: [] });
    expect(first.speed).toBeGreaterThan(0);
    expect(first.speed).toBeLessThan(1.5);
    // 3초쯤 지나면 거의 순항 속도
    x = first.x;
    speed = first.speed;
    for (let frame = 0; frame < 180; frame += 1) {
      const step = stepCar({ x, speed, dir: 1, cruise: 5, halfLength, dt: 1 / 60, obstacles: [] });
      x = step.x;
      speed = step.speed;
    }
    expect(speed).toBeGreaterThan(4.5);
    expect(x).toBeGreaterThan(crosswalkStopX(1, halfLength) + 3);
  });

  it("반대 방향(먼 차선)도 자기 정지선에서 선다", () => {
    const downLine: CarObstacle = { x: crosswalkStopX(-1, halfLength), radius: 0, gap: 0 };
    let x = 12;
    let speed = 5;
    for (let frame = 0; frame < 60 * 20; frame += 1) {
      const step = stepCar({
        x,
        speed,
        dir: -1,
        cruise: 5,
        halfLength,
        dt: 1 / 60,
        obstacles: [downLine],
      });
      x = step.x;
      speed = step.speed;
      expect(x).toBeGreaterThanOrEqual(downLine.x - 1e-6);
    }
    expect(speed).toBe(0);
    expect(x - halfLength).toBeCloseTo(downLine.x, 1);
  });

  it("차도 위에 서 있는 사람 앞에서도 선다 (유령 통과 금지)", () => {
    const person: CarObstacle = { x: 12, radius: 0.5, gap: 1.6 };
    let x = -30;
    let speed = 6;
    for (let frame = 0; frame < 60 * 20; frame += 1) {
      const step = stepCar({ x, speed, dir: 1, cruise: 6, halfLength, dt: 1 / 60, obstacles: [person] });
      x = step.x;
      speed = step.speed;
    }
    expect(speed).toBe(0);
    expect(x + halfLength).toBeLessThan(person.x);
  });
});
