/**
 * 🪑 태린이 마을 — 공용 3D 포즈(앉기 · 눕기 · 포옹) (v3.7.0).
 *
 * 같은 자세를 **마을 벤치 · 내 집 침대/의자 · 친구 집 · 건물 안 의자** 어디서나 씁니다.
 * 값만 돌려주는 순수 함수라 three 없이 테스트할 수 있고, 3D 화면(`taerinWorld`,
 * `taerinHome3D`, `taerinInterior3D`)이 같은 값을 인형에 겁니다.
 *
 * - `sit`  : 다리를 앞으로 접고 몸을 의자 높이만큼 낮춥니다.
 * - `lie`  : 몸을 눕혀 침대·바닥에 뉩니다.
 * - `hug`  : 두 팔을 앞으로 벌려 안는 자세 — 친구·NPC와 마주 보면 포옹이 됩니다.
 */

export type PoseId = "stand" | "sit" | "lie" | "hug";

export interface PoseValues {
  /** 몸통 앞뒤로 숙이기(음수 = 앞으로) */
  bodyPitch: number;
  /** 몸통 좌우 기울기 */
  bodyRoll: number;
  /** 몸(몸통+팔+다리)을 아래로 내리는 높이 — 앉으면 마이너스 */
  bodyY: number;
  /** 몸을 앞뒤로 옮기는 거리 — 눕으면 침대 가운데로 */
  bodyZ: number;
  /** 발밑(루트) 높이 */
  rootY: number;
  /** 두 다리 앞뒤 각도 */
  legX: number;
  /** 왼팔·오른팔 앞뒤 각도 */
  armX: number;
  /** 두 팔 옆으로 벌리기(왼팔 -, 오른팔 +) */
  armZ: number;
}

export const REST_VALUES: PoseValues = {
  bodyPitch: 0,
  bodyRoll: 0,
  bodyY: 0,
  bodyZ: 0,
  rootY: 0,
  legX: 0,
  armX: 0,
  armZ: 0,
};

export interface PoseDef {
  id: PoseId;
  label: string;
  short: string;
  emoji: string;
  /** 계속 유지되는 자세인지(걷기 시작하면 풀립니다) */
  persistent: boolean;
  values: PoseValues;
}

export const POSES: readonly PoseDef[] = [
  {
    id: "stand",
    label: "일어나기",
    short: "서기",
    emoji: "🧍",
    persistent: false,
    values: REST_VALUES,
  },
  {
    id: "sit",
    label: "앉기",
    short: "앉기",
    emoji: "🪑",
    persistent: true,
    // 의자 높이(약 0.34)만큼 몸을 낮추고, 다리는 앞으로 90도 가까이 접습니다.
    values: { ...REST_VALUES, bodyY: -0.34, bodyZ: 0.06, legX: -1.35, armX: -0.22, armZ: 0.05 },
  },
  {
    id: "lie",
    label: "눕기",
    short: "눕기",
    emoji: "🛏️",
    persistent: true,
    // 몸을 뒤로 눕혀(몸통 회전) 침대 가운데로 옮깁니다.
    values: { ...REST_VALUES, bodyPitch: -Math.PI / 2, bodyY: 0.5, bodyZ: -0.72, legX: 0.04, armX: -0.12 },
  },
  {
    id: "hug",
    label: "포옹",
    short: "포옹",
    emoji: "🤗",
    persistent: true,
    values: { ...REST_VALUES, bodyPitch: -0.06, bodyY: -0.03, armX: -1.18, armZ: 0.36 },
  },
] as const;

export const POSE_IDS = POSES.map((pose) => pose.id);

export function poseById(id: string): PoseDef | null {
  return POSES.find((pose) => pose.id === id) ?? null;
}

export function isPose(id: string): id is PoseId {
  return POSE_IDS.includes(id as PoseId);
}

/** 자세 값 보간 — 0(서기) → 1(그 자세) */
export function blendPose(from: PoseValues, to: PoseValues, weight: number): PoseValues {
  const k = Math.max(0, Math.min(1, weight));
  const mix = (a: number, b: number) => a + (b - a) * k;
  return {
    bodyPitch: mix(from.bodyPitch, to.bodyPitch),
    bodyRoll: mix(from.bodyRoll, to.bodyRoll),
    bodyY: mix(from.bodyY, to.bodyY),
    bodyZ: mix(from.bodyZ, to.bodyZ),
    rootY: mix(from.rootY, to.rootY),
    legX: mix(from.legX, to.legX),
    armX: mix(from.armX, to.armX),
    armZ: mix(from.armZ, to.armZ),
  };
}

/** 자세마다 인형에 걸 값 — 다리·팔 좌우를 살짝 다르게 해 자연스럽게 */
export function figurePose(values: PoseValues): {
  bodyPitch: number;
  bodyRoll: number;
  bodyY: number;
  bodyZ: number;
  rootY: number;
  legL: number;
  legR: number;
  armL: number;
  armR: number;
  armLZ: number;
  armRZ: number;
} {
  return {
    bodyPitch: values.bodyPitch,
    bodyRoll: values.bodyRoll,
    bodyY: values.bodyY,
    bodyZ: values.bodyZ,
    rootY: values.rootY,
    legL: values.legX,
    legR: values.legX * 0.92,
    armL: values.armX,
    armR: values.armX * 0.96,
    armLZ: -values.armZ,
    armRZ: values.armZ,
  };
}

/** 화면 칩에 보여 줄 것 — 서기 빼고 3개 */
export const POSE_CHIPS = POSES.filter((pose) => pose.id !== "stand");
