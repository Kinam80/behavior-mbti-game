import { describe, expect, it } from "vitest";
import {
  PLAYER_RADIUS,
  blockedAt,
  nearestBlocked,
  slideStep,
  type Blockers,
} from "./taerinWorldCollision";

const blockers: Blockers = {
  rects: [{ id: "house", x: 0, z: 0, hw: 2, hd: 1 }],
  circles: [{ id: "tree", x: 6, z: 0, radius: 0.5 }],
};

/**
 * 🧱 오픈월드 충돌 — 건물 본체와 나무만 살짝 피해 가고, 벽에 닿으면 미끄러집니다.
 */
describe("태린이 마을 충돌", () => {
  it("건물 안쪽은 막히고, 조금 떨어진 잔디는 걸을 수 있습니다", () => {
    expect(blockedAt(0, 0, blockers)).toBe(true);
    expect(blockedAt(1.5, 0.5, blockers)).toBe(true);
    expect(blockedAt(0, 1.1, blockers)).toBe(true); // 반폭 + 몸 반지름
    expect(blockedAt(0, 1.6, blockers)).toBe(false); // 건물 앞 잔디
    expect(blockedAt(-5, -5, blockers)).toBe(false);
  });

  it("나무 기둥도 피해 갑니다", () => {
    expect(blockedAt(6, 0, blockers)).toBe(true);
    expect(blockedAt(6, 1.1, blockers)).toBe(false);
    expect(PLAYER_RADIUS).toBeGreaterThan(0.2);
  });

  it("벽을 만나면 벽을 따라 미끄러집니다 (걷다가 멈추지 않음)", () => {
    // 건물 모서리에 비스듬히 들어가는 상황 — x 는 가고 z 만 막힘
    const result = slideStep(2.5, 3, 2.0, 1.0, blockers);
    expect(result.blocked).toBe(true);
    expect(result.x).toBe(2.0); // x 는 그대로 갈 수 있음
    expect(result.z).toBe(3); // z 만 막힘
  });

  it("완전히 막히면 제자리에 섭니다", () => {
    const result = slideStep(0, 3, 0, 0, blockers);
    expect(result.blocked).toBe(true);
    expect(result.x).toBe(0);
    expect(result.z).toBe(3);
  });

  it("막힌 것을 이름으로 돌려줍니다", () => {
    expect(nearestBlocked(blockers, 0, 0)).toBe("house");
    expect(nearestBlocked(blockers, 6, 0.2)).toBe("tree");
    expect(nearestBlocked(blockers, -8, 8)).toBeNull();
  });
});
