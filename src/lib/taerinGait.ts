/**
 * 🚶 v3.16.2 — **사람 보행 한 곡선** (Three 를 모르는 순수 규칙).
 *
 * 2026-12-18 권기남 님 제보(`#20902`, 폰으로 직접 찍은 걷기 영상 `6939`)
 *  - "앞다리가 뻗을 때 종아리(무릎)가 뒤로 굽지 않고 **앞·위로 꺾여 발차기하듯** 들린다."
 *  - "상체가 앞으로 실리지 않고 **뒤로 젖혀진** 느낌이다."
 *
 * ## v3.16.1 이 왜 그렇게 보였나 — **부호를 정면 사진만 보고 정했습니다**
 * VRM 뼈의 로컬 X축이 다리·몸통에서 어느 쪽을 향하는지는 파일마다 다를 수 있는데,
 * v3.16.1 은 "무릎 +각 = 굽힘", "몸통 +각 = 숙임"이라고 **추측**하고 값을 넣었습니다.
 * 실제 `.vrm`(`public/avatars/taerin-boy.vrm`·`taerin-girl.vrm`)의 rest 변환을 재어 보니
 * (`node scripts/measure-gait-axes.mjs`) 두 모델 모두 이렇게 나왔습니다.
 *
 * | 뼈 | 로컬 +X 회전 | 사람이 원하는 값 |
 * |---|---|---|
 * | `upperLeg` | 다리를 **앞으로** | 앞 = +  ✅ (맞았음) |
 * | `lowerLeg` | 정강이를 **앞으로** = 무릎 **과신전** | 굽힘(뒤) = **−** ❌ (부호가 반대였음) |
 * | `foot` | 발끝 **들기** | 들기 = + ✅ |
 * | `spine`·`chest` | 상체를 **뒤로** = 젖힘 | 숙임 = **−** ❌ (부호가 반대였음) |
 *
 * 그래서 v3.16.1 은 무릎이 **한 번도 뒤로 굽지 않고 늘 앞으로 꺾였고**(발차기),
 * 허리는 걸을수록 **뒤로 젖혀졌습니다**.
 *
 * ## v3.16.2 규칙 — 의미는 사람 기준, 부호는 `VRM_BONE_SIGN` 한 곳에서만
 * 이 파일의 각도는 **사람 기준 의미**입니다(무릎은 언제나 0 이상 = 굽힘, 척추 +는 숙임).
 * 뼈에 넣을 때는 `gaitBones()` 를 거쳐 위 표의 부호를 곱합니다. 그래서
 * **무릎이 앞으로 꺾이는 값은 구조적으로 나올 수 없습니다**(`lowerLeg` 는 0 이하만 나옴).
 *
 * 한 주기(2π) = 두 걸음:
 *   p = π/2  왼발 **뒤꿈치 닿는 순간**(가장 앞)   ·  p = π  왼발이 몸 아래(딛는 중)
 *   p = 3π/2 왼발 **발끝 떨어지는 순간**(가장 뒤)  ·  p = 0  왼발이 몸 아래(들어 앞으로)
 *
 * 각도 단위는 라디안입니다.
 */

/** 한 걸음(발 하나)의 위상 폭 — 한 주기(2π) 안에 두 걸음 */
export const GAIT_STEP = Math.PI;

/**
 * 🧭 VRM 뼈 로컬 X축 **실측 부호** (2026-12-18, `scripts/measure-gait-axes.mjs` — 남·여 동일)
 * 값은 "로컬 +X 회전이 사람 기준 어느 쪽인가"입니다.
 */
export const VRM_BONE_SIGN = {
  /** `upperLeg` — +X 는 다리를 **앞으로** → 앞으로 들 때 + */
  upperLeg: 1,
  /** `lowerLeg` — +X 는 정강이를 **앞으로**(무릎 과신전) → 굽힐 때 − */
  lowerLeg: -1,
  /** `foot` — +X 는 발끝 **들기** → 들 때 + */
  foot: 1,
  /** `spine`·`chest` — +X 는 상체를 **뒤로**(젖힘) → 숙일 때 − */
  torso: -1,
} as const;

/** 보행 자세 한 순간의 뼈 각도 — **사람 기준 의미**(라디안) */
export interface GaitPose {
  /** 넓적다리(고관절) — + 앞 */
  thighL: number;
  thighR: number;
  /** 무릎 굽힘 — **언제나 0 이상**(+ 굽힘 = 뒤꿈치가 엉덩이 쪽) */
  kneeL: number;
  kneeR: number;
  /** 발목 — + 발끝 들기 */
  ankleL: number;
  ankleR: number;
  /** 어깨 앞뒤 — + 앞 */
  armL: number;
  armR: number;
  /** 팔꿈치 굽힘 — **언제나 0 이상**(+ 굽힘) */
  elbowL: number;
  elbowR: number;
  /** 골반 위아래(발밑 기준 m, - 내려앉음) */
  hipsY: number;
  /** 골반 좌우 기울기 */
  hipsRoll: number;
  /** 골반 비틀기 */
  hipsYaw: number;
  /** 가슴(어깨) 비틀기 — 골반과 반대 */
  chestYaw: number;
  /** 몸통 앞으로 숙임 — **+ 앞** (뒤로 젖히는 값은 나오지 않음) */
  spinePitch: number;
  /** 어깨 들썩임(걸음마다 반대) */
  shoulderLift: number;
}

/** `gaitBones()` 가 돌려주는 **뼈 로컬 각도**(부호를 이미 곱한 값) */
export interface GaitBoneAngles {
  upperLegL: number;
  upperLegR: number;
  /** 0 이하만 나옵니다 — 앞으로 꺾이면 과신전 */
  lowerLegL: number;
  lowerLegR: number;
  footL: number;
  footR: number;
  spine: number;
  chest: number;
}

const RAD = Math.PI / 180;
const TWO_PI = Math.PI * 2;

/** 위상 차를 -π~π 로 접습니다 */
function wrapDelta(a: number, b: number): number {
  let d = (a - b) % TWO_PI;
  if (d < -Math.PI) d += TWO_PI;
  if (d > Math.PI) d -= TWO_PI;
  return d;
}

/** 위상 `p` 에서 `center` 를 중심으로 반폭 `half` 인 부드러운 마루(0~1) — 주기 함수 */
function lobe(p: number, center: number, half: number): number {
  const d = Math.abs(wrapDelta(p, center));
  if (d >= half) return 0;
  return 0.5 * (1 + Math.cos((Math.PI * d) / half));
}

/** 걷는 속도에 따른 보폭·팔 흔들기 크기 — 빠를수록 크게 (0.55~1.15) */
export function gaitAmplitude(weight: number): number {
  const w = Math.min(1, Math.max(0, weight));
  return 0.62 + 0.5 * w;
}

/** 뒤로 차는 다리(딛는 구간)의 살짝 굽힘 — 체중이 실릴 때 무릎이 조금 꺾입니다 */
const KNEE_STANCE_AMP = 0.2;
/** 발이 떠서 앞으로 넘어오는 구간의 굽힘 — 사람의 스윙 무릎(≈41°) */
const KNEE_SWING_AMP = 0.70;
/** 무릎은 **완전히 펴지지 않습니다**(사람도 서 있을 때 2~3° 굽어 있습니다) */
const KNEE_BASE = 0.04;

/**
 * 무릎 곡선 — 발끝을 떼고 나서(뒤) 가장 크게 굽혔다가, 몸 아래를 지나며 펴지고,
 * 뒤꿈치가 닿는 순간에는 거의 펴집니다. 무릎 **최대 굽힘은 발끝을 뗀 직후**입니다
 * (스윙 한복판으로 미루면 다리를 높이 치켜들어 행진처럼 보입니다).
 */
function kneeBend(phase: number): number {
  const swing = lobe(phase, 6.0, 1.5); // 몸 아래를 지나기 직전 — 뒤꿈치가 엉덩이 쪽으로
  const stance = lobe(phase, 2.05, 0.95); // 뒤꿈치가 닿은 직후의 충격 흡수
  return KNEE_BASE + swing * KNEE_SWING_AMP + stance * KNEE_STANCE_AMP;
}

/**
 * 한 순간의 보행 자세(사람 기준).
 *
 * @param phase  0~2π (왼다리 위상) — 화면은 **걸은 거리**로 위상을 쌓습니다
 * @param weight 0(서 있음)~1(완전히 걷는 중)
 */
export function walkPose(phase: number, weight = 1): GaitPose {
  const w = Math.min(1, Math.max(0, weight));
  const amp = gaitAmplitude(w) * w;
  const p = phase % TWO_PI;
  const half = p + Math.PI;

  /** 넓적다리 — 앞으로 25°, 뒤로 20° (사람 걸음의 앞뒤 비대칭, 보폭과 맞춘 값) */
  const thigh = (x: number): number => {
    const s = Math.sin(x);
    return (s >= 0 ? s * 0.42 : s * 0.335) * amp;
  };
  /**
   * 발목 — 스윙 중간에 발끝을 들어 바닥에 끌리지 않게, 발끝을 떼고 차는 순간엔
   * 발끝이 아래로(뒤꿈치가 들림). 뒤꿈치가 닿는 순간에는 살짝만 들려 있습니다.
   */
  const ankle = (x: number): number => Math.cos(x - 0.6) * 0.17 * amp;
  /** 팔 — 다리와 반대(왼다리가 나가면 왼팔은 뒤로) — 사람 걸음의 25° 안팎 */
  const arm = (x: number): number => -Math.sin(x) * 0.4 * amp;
  /** 팔꿈치 — 팔이 앞으로 나갈수록 조금 더 굽습니다(사람의 팔은 일자가 아님, 늘 5° 이상 굽음) */
  const elbow = (x: number): number => (0.21 - Math.sin(x) * 0.13) * amp;

  return {
    thighL: thigh(p),
    thighR: thigh(half),
    kneeL: kneeBend(p) * amp,
    kneeR: kneeBend(half) * amp,
    ankleL: ankle(p),
    ankleR: ankle(half),
    armL: arm(p),
    armR: arm(half),
    elbowL: elbow(p),
    elbowR: elbow(half),
    /* 두 걸음마다 한 번 내려앉습니다(위상의 두 배) — 뒤꿈치가 닿을 때 가장 낮습니다 */
    hipsY: -(1 - Math.cos(p * 2)) * 0.011 * amp,
    /* 좌우 체중 이동 — 한 걸음에 한 번 */
    hipsRoll: Math.sin(p) * 0.045 * amp,
    /* 골반 비틀기 — 다리와 같은 쪽이 앞으로 */
    hipsYaw: Math.sin(p) * 0.085 * amp,
    /* 어깨는 골반과 반대로 */
    chestYaw: -Math.sin(p) * 0.11 * amp,
    /* 🧍 몸통은 **아주 살짝 앞으로**(2~3°) — 뒤로 젖히면 넘어질 듯 보입니다 */
    spinePitch: (0.05 + Math.abs(Math.sin(p)) * 0.006) * w,
    shoulderLift: Math.cos(p) * 0.02 * amp,
  };
}

/**
 * 🏃 v3.17.0 — **달리기 자세 상수** (사람 기준 의미, 라디안)
 *
 * 2026-12-18 제보(`#21402`, Run Cycles 레퍼런스 `.tmp/v6949/f02.jpg`):
 *  ① 상체를 **앞으로 12~16°** 숙이고 ② 팔꿈치를 **80~95°** 굽혀 힘차게 젓고
 *  ③ **앞무릎을 높이고 뒤꿈치를 뒤로 차오르게** 달립니다.
 *
 * 무릎은 언제나 **0 이상(굽힘)** — 뼈에 넣을 때 `VRM_BONE_SIGN.lowerLeg`(−1)를 거치므로
 * **앞으로 꺾이는(과신전) 값은 구조적으로 나올 수 없습니다**.
 */
export const RUN_POSE = {
  /** 상체 숙임 — 0.24rad ≈ 13.8° (레퍼런스 12~16° 안) */
  spinePitch: 0.24,
  /** 넓적다리 — 앞 45° / 뒤 32° (달리기는 걷기보다 크게) */
  thighForward: 0.78,
  thighBack: 0.56,
  /** 뒤꿈치를 뒤로 차오르는 무릎(83°) · 앞무릎 들기(32°) · 딛는 충격 흡수(32°) */
  kneeKick: 1.45,
  kneeLift: 0.56,
  kneeStance: 0.55,
  /** 발목 — 뒤로 차일 때 발끝이 아래로 · 앞으로 나올 때 발끝 들기 */
  ankle: 0.34,
  /** 팔 — 어깨 앞뒤 41°, 팔꿈치는 **항상 80° 이상** 굽힌 채로 흔듭니다(레퍼런스 80~95°) */
  armSwing: 0.72,
  elbowCurl: 1.48,
  elbowSwing: 0.08,
  /** 골반 상하 바운스 — 달리기는 두 걸음마다 크게 내려앉습니다 */
  hipsBounce: 0.045,
  hipsRoll: 0.05,
  hipsYaw: 0.13,
  chestYaw: 0.19,
  /** 치솟는 높이(미터) — 무게중심이 떴다 내려앉는 느낌은 화면이 씁니다 */
  lift: 0.02,
} as const;

/**
 * 🏃 한 순간의 **달리기** 자세(사람 기준) — 걷기와 같은 위상 규칙을 씁니다.
 * 앞무릎을 높게 들고 뒤꿈치를 뒤로 차며, 팔꿈치를 굽힌 채 크게 젓습니다.
 */
export function runCycle(phase: number, weight = 1): GaitPose {
  const w = Math.min(1, Math.max(0, weight));
  const p = phase % TWO_PI;
  const half = p + Math.PI;

  const thigh = (x: number): number => {
    const s = Math.sin(x);
    return (s >= 0 ? s * RUN_POSE.thighForward : s * RUN_POSE.thighBack) * w;
  };
  /* 무릎 — 발끝을 떼고 뒤로 차는 순간(≈5.9) 가장 크게, 앞으로 나오며(≈1.0) 높이 들고,
     뒤꿈치가 닿은 직후(≈2.0) 충격을 받아 조금 굽습니다. 언제나 0 이상. */
  const knee = (x: number): number => {
    const kick = lobe(x, 5.9, 1.7);
    const lift = lobe(x, 1.0, 1.25);
    const stance = lobe(x, 2.0, 0.95);
    return (0.1 + kick * RUN_POSE.kneeKick + lift * RUN_POSE.kneeLift + stance * RUN_POSE.kneeStance) * w;
  };
  const ankle = (x: number): number => Math.cos(x - 0.9) * RUN_POSE.ankle * w;
  /* 팔 — 다리와 반대. 어깨는 크게, 팔꿈치는 굽힌 채로 젓습니다. */
  const arm = (x: number): number => -Math.sin(x) * RUN_POSE.armSwing * w;
  const elbow = (x: number): number => RUN_POSE.elbowCurl * w + Math.sin(x) * RUN_POSE.elbowSwing * w;

  return {
    thighL: thigh(p),
    thighR: thigh(half),
    kneeL: knee(p),
    kneeR: knee(half),
    ankleL: ankle(p),
    ankleR: ankle(half),
    armL: arm(p),
    armR: arm(half),
    elbowL: elbow(p),
    elbowR: elbow(half),
    hipsY: -(1 - Math.cos(p * 2)) * RUN_POSE.hipsBounce * w,
    hipsRoll: Math.sin(p) * RUN_POSE.hipsRoll * w,
    hipsYaw: Math.sin(p) * RUN_POSE.hipsYaw * w,
    chestYaw: -Math.sin(p) * RUN_POSE.chestYaw * w,
    /* 상체를 앞으로 — 달리기의 핵심(걷기는 3°, 달리기는 14°) */
    spinePitch: (RUN_POSE.spinePitch + Math.abs(Math.sin(p)) * 0.02) * w,
    shoulderLift: Math.cos(p) * 0.05 * w,
  };
}

/** 두 자세를 `t`(0~1)만큼 섞습니다 — 값은 전부 사람 기준 의미라 그대로 더해도 됩니다. */
export function blendGait(walk: GaitPose, run: GaitPose, t: number): GaitPose {
  const k = Math.min(1, Math.max(0, t));
  if (k <= 0) return walk;
  if (k >= 1) return run;
  const mix = (a: number, b: number) => a + (b - a) * k;
  return {
    thighL: mix(walk.thighL, run.thighL),
    thighR: mix(walk.thighR, run.thighR),
    kneeL: mix(walk.kneeL, run.kneeL),
    kneeR: mix(walk.kneeR, run.kneeR),
    ankleL: mix(walk.ankleL, run.ankleL),
    ankleR: mix(walk.ankleR, run.ankleR),
    armL: mix(walk.armL, run.armL),
    armR: mix(walk.armR, run.armR),
    elbowL: mix(walk.elbowL, run.elbowL),
    elbowR: mix(walk.elbowR, run.elbowR),
    hipsY: mix(walk.hipsY, run.hipsY),
    hipsRoll: mix(walk.hipsRoll, run.hipsRoll),
    hipsYaw: mix(walk.hipsYaw, run.hipsYaw),
    chestYaw: mix(walk.chestYaw, run.chestYaw),
    spinePitch: mix(walk.spinePitch, run.spinePitch),
    shoulderLift: mix(walk.shoulderLift, run.shoulderLift),
  };
}

/**
 * 한 순간의 보행 자세 — **걷기 + (선택) 달리기**를 섞어 돌려줍니다.
 *
 * @param phase  0~2π (왼다리 위상) — 화면은 **걸은 거리**로 위상을 쌓습니다
 * @param weight 0(서 있음)~1(완전히 걷는 중)
 * @param run    0(걷기)~1(달리기) — v3.17.0 자동 달리기 혼합값
 */
export function gaitPose(phase: number, weight = 1, run = 0): GaitPose {
  const walk = walkPose(phase, weight);
  const r = Math.min(1, Math.max(0, run));
  if (r <= 0) return walk;
  return blendGait(walk, runCycle(phase, weight), r);
}

/**
 * 🧭 사람 기준 자세 → **뼈 로컬 각도**.
 * 부호를 여기 한 곳에서만 곱하므로, 무릎(`lowerLeg`)은 **0 이하**,
 * 몸통(`spine`·`chest`)도 **0 이하**(= 뒤로 젖힘 없음)만 나옵니다.
 */
export function gaitBones(pose: GaitPose): GaitBoneAngles {
  return {
    upperLegL: pose.thighL * VRM_BONE_SIGN.upperLeg,
    upperLegR: pose.thighR * VRM_BONE_SIGN.upperLeg,
    lowerLegL: Math.max(0, pose.kneeL) * VRM_BONE_SIGN.lowerLeg,
    lowerLegR: Math.max(0, pose.kneeR) * VRM_BONE_SIGN.lowerLeg,
    footL: pose.ankleL * VRM_BONE_SIGN.foot,
    footR: pose.ankleR * VRM_BONE_SIGN.foot,
    spine: pose.spinePitch * VRM_BONE_SIGN.torso,
    chest: pose.spinePitch * 0.45 * VRM_BONE_SIGN.torso,
  };
}

/** 서 있을 때(대기) — 아주 작은 호흡·무게 이동 (로봇처럼 얼어붙지 않게) */
export function idlePose(seconds: number, weight = 1): { hipsY: number; chestPitch: number; hipsRoll: number } {
  const breathe = Math.sin(seconds * 1.5);
  const sway = Math.sin(seconds * 0.6);
  return {
    hipsY: breathe * 0.004 * weight,
    chestPitch: breathe * 0.012,
    hipsRoll: sway * 0.006 * weight,
  };
}

/** 각도(도)를 라디안으로 — 바깥에서 읽기 쉽게 남겨 둡니다 */
export function deg(value: number): number {
  return value * RAD;
}
