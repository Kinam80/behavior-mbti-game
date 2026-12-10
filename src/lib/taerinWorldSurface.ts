/**
 * 👟 발밑이 **어떤 바닥**인지 — 걸을 때 나는 발자국 소리를 고릅니다.
 *
 * - 돌길(가운데 판석길) · 차도/횡단보도 · 인도 · 건물 앞 오솔길 → `road`
 * - 그 밖의 잔디·풀밭 → `grass`
 *
 * 좌표는 3D 마을과 같은 `taerinWorldPlaces` 값을 그대로 씁니다.
 */

import {
  CROSSWALK_Z,
  PATH_HALF,
  ROAD_HALF_DEPTH,
  SIDEWALK_DEPTH,
  VILLAGE_FAR_Z,
  VILLAGE_NEAR_Z,
  doorPaths,
} from "./taerinWorldPlaces";

export type WalkSurface = "road" | "grass";

/** 점 하나가 그 건물 앞 오솔길 위에 있는지 */
function nearDoorPath(x: number, z: number): boolean {
  for (const path of doorPaths()) {
    const { start, end } = path;
    const dx = end.x - start.x;
    const dz = end.z - start.z;
    const lengthSq = dx * dx + dz * dz;
    if (lengthSq < 0.0001) continue;
    const t = Math.max(0, Math.min(1, ((x - start.x) * dx + (z - start.z) * dz) / lengthSq));
    const px = start.x + dx * t;
    const pz = start.z + dz * t;
    if (Math.hypot(x - px, z - pz) <= 0.95) return true;
  }
  return false;
}

/**
 * 그 자리의 바닥 — 돌길·차도·인도·오솔길이면 `road`, 나머지는 `grass`.
 * (발자국 소리 고르기 말고는 쓰지 않습니다.)
 */
export function surfaceAt(x: number, z: number): WalkSurface {
  // 가운데 돌길
  if (Math.abs(x) <= PATH_HALF + 0.2 && z >= VILLAGE_FAR_Z - 0.5 && z <= VILLAGE_NEAR_Z + 0.6) {
    return "road";
  }
  // 차도 + 양옆 인도
  if (Math.abs(z - CROSSWALK_Z) <= ROAD_HALF_DEPTH + SIDEWALK_DEPTH) return "road";
  // 건물 앞 오솔길
  if (nearDoorPath(x, z)) return "road";
  return "grass";
}
