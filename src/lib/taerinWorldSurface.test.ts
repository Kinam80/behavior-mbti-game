import { describe, expect, it } from "vitest";
import { surfaceAt } from "./taerinWorldSurface";
import {
  CROSSWALK_Z,
  PATH_HALF,
  ROAD_FAR_EDGE,
  ROAD_NEAR_EDGE,
  WORLD_PLACES,
  doorPaths,
  doorStepFor,
} from "./taerinWorldPlaces";

/**
 * 👟 발밑 바닥 — 걸을 때 돌길 소리(step-road)인지 풀밭 소리(step-grass)인지.
 */
describe("태린이 마을 발밑 바닥", () => {
  it("가운데 돌길은 돌바닥이다", () => {
    expect(surfaceAt(0, 20)).toBe("road");
    expect(surfaceAt(PATH_HALF - 0.3, 0)).toBe("road");
    expect(surfaceAt(-PATH_HALF + 0.3, -30)).toBe("road");
  });

  it("길에서 벗어난 잔디는 풀밭이다", () => {
    expect(surfaceAt(PATH_HALF + 2.4, 0)).toBe("grass");
    expect(surfaceAt(-8, -20)).toBe("grass");
    expect(surfaceAt(0, 30)).toBe("grass");
  });

  it("차도와 양옆 인도도 돌·아스팔트 바닥이다", () => {
    expect(surfaceAt(0, CROSSWALK_Z)).toBe("road");
    expect(surfaceAt(14, ROAD_NEAR_EDGE - 0.2)).toBe("road");
    expect(surfaceAt(-14, ROAD_FAR_EDGE + 0.2)).toBe("road");
    expect(surfaceAt(14, ROAD_NEAR_EDGE + 3)).toBe("grass");
  });

  it("건물 앞 오솔길도 돌바닥이라 발소리가 바뀐다", () => {
    const paths = doorPaths();
    expect(paths.length).toBeGreaterThan(0);
    for (const path of paths.slice(0, 4)) {
      const middleX = (path.start.x + path.end.x) / 2;
      const middleZ = (path.start.z + path.end.z) / 2;
      expect(surfaceAt(middleX, middleZ)).toBe("road");
    }
  });

  it("내 집 문 앞(오솔길 끝)은 돌바닥이다 — 문을 나서면 발소리가 바뀐다", () => {
    const home = WORLD_PLACES.find((place) => place.id === "home");
    expect(home).toBeTruthy();
    if (!home) return;
    const door = doorStepFor(home);
    expect(surfaceAt(door.x, door.z)).toBe("road");
  });
});
