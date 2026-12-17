/**
 * ⚔️🚶 v3.16.1 — 2026-12-17 제보 4건을 규칙으로 못 박습니다.
 *
 *  1. `#20869` "착용 장비와 VRM 발/팔/다리가 따로 놀며 발이 삐져나온다"
 *  2. `#20869` "지금 갑옷도 그냥 박스 씌워 놓은 것 같잖아. 딱 달라붙는 게 아니고."
 *  3. `#20869` "칼질을 위에서 아래로 내려베기로 / 뚱뚱뚱 너무 느리다"
 *  4. `#20880` "꼭 로보트가 걷는 느낌인데 뼈대를 좀 더 자연스럽게"
 */

import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  DOLL_FIT,
  bindGearToBones,
  boundBoneNames,
  buildBottomArmor,
  buildShoesArmor,
  buildTopArmor,
  measureBodyFit,
  syncGearBones,
  type BodyFit,
} from "./lib/taerinGear3D";
import { gaitPose, idlePose } from "./lib/taerinGait";
import { SWING_DEG, SWING_SECONDS, SWING_TIMING, swingPose } from "./lib/taerinSwing";
import { TAERIN_VERSION, TAERIN_VERSION_NOTE } from "./lib/taerinVersion";
import type { GearLook } from "./lib/taerinDungeon";

import { readSource as read } from "./testSource";
const field3dSource = read("./lib/taerinField3D.ts");
const vrmSource = read("./lib/taerinVrm.ts");
const stylesSource = read("./styles.css");
const worldSource = read("./components/TaerinWorld3D.tsx");

const lookOf = (baseId: string, level = 0): GearLook => ({
  baseId,
  kind: "top",
  level,
  tier: baseId.includes("myth") ? 21 : 8,
  color: "#ffe08a",
  glow: "#fff8d2",
  grade: "신화",
  setId: undefined,
});

describe("🏷️ v3.16.1 — 버전", () => {
  it("화면 버전이 v3.16.1 이고 설명에 뼈 붙임·내려베기·걷기가 적혀 있다", () => {
    expect(TAERIN_VERSION).toBe("v3.17.1");
    expect(TAERIN_VERSION_NOTE).toContain("v3.16.1");
    expect(TAERIN_VERSION_NOTE).toContain("뼈에");
    expect(TAERIN_VERSION_NOTE).toContain("내려베기");
    expect(TAERIN_VERSION_NOTE).toContain("무릎");
  });
});

describe("🛡️ 장비 — 뼈에 붙는다(따로 놀지 않음)", () => {
  it("파츠마다 붙을 뼈가 정해져 있다 — 흉갑 chest · 각반 upperLeg/lowerLeg · 부츠 foot", () => {
    const fit = DOLL_FIT;
    const top = buildTopArmor(lookOf("myth-top"), fit);
    const bottom = buildBottomArmor(lookOf("myth-bottom"), fit);
    const shoes = buildShoesArmor(lookOf("myth-shoes"), fit);
    expect(top.children.map((child) => child.userData.bindBone)).toContain("chest");
    expect(bottom.children.map((child) => child.userData.bindBone)).toEqual(
      expect.arrayContaining(["hips", "leftUpperLeg", "rightUpperLeg", "leftLowerLeg", "rightLowerLeg"]),
    );
    expect(shoes.children.map((child) => child.userData.bindBone)).toEqual(
      expect.arrayContaining(["leftFoot", "rightFoot", "leftLowerLeg", "rightLowerLeg"]),
    );
  });

  it("뼈를 돌리면 파츠가 **같이** 움직인다 — 몸 좌표에 멈춰 있지 않다", () => {
    const root = new THREE.Group();
    const scene = new THREE.Group();
    scene.add(root);
    const bone = new THREE.Group();
    bone.position.set(0.1, 1, 0);
    root.add(bone);

    const part = new THREE.Group();
    part.position.set(0, 1, 0);
    part.userData.bindBone = "chest";
    const host = new THREE.Group();
    host.add(part);
    root.add(host);

    expect(bindGearToBones(host, (name) => (name === "chest" ? bone : null), root)).toBe(1);
    expect(boundBoneNames(host)).toEqual(["chest"]);
    scene.updateMatrixWorld(true);
    syncGearBones(host, root);
    scene.updateMatrixWorld(true);
    const before = new THREE.Vector3().setFromMatrixPosition(part.matrixWorld);

    /* 뼈를 90° 돌리면 파츠도 그만큼 돌아야 합니다. */
    bone.rotation.z = Math.PI / 2;
    scene.updateMatrixWorld(true);
    syncGearBones(host, root);
    scene.updateMatrixWorld(true);
    const after = new THREE.Vector3().setFromMatrixPosition(part.matrixWorld);
    /* 뼈 원점에서 0.1m 떨어져 있었으니 90° 돌면 0.14m 움직입니다 */
    expect(before.distanceTo(after)).toBeGreaterThan(0.1);
    /* 뼈를 옮기면 파츠도 따라 옮겨집니다. */
    bone.position.y = 1.4;
    scene.updateMatrixWorld(true);
    syncGearBones(host, root);
    scene.updateMatrixWorld(true);
    const moved = new THREE.Vector3().setFromMatrixPosition(part.matrixWorld);
    expect(moved.y).toBeGreaterThan(after.y + 0.3);
  });

  it("각진 상자 대신 **몸에 밀착한 곡면** — 원기둥·캡슐로 그리고 실측 두께를 쓴다", () => {
    const source = read("./lib/taerinGear3D.ts");
    expect(source).toContain("CylinderGeometry");
    expect(source).toContain("CapsuleGeometry");
    expect(source).toContain("export function measureLimbRadii");
    expect(source).toContain("export function measureClothFit");
    /* 큰 상자(BoxGeometry)는 흉갑·각반·부츠에 더 이상 쓰지 않습니다 */
    const topBlock = source.slice(source.indexOf("export function buildTopArmor"), source.indexOf("export function buildBottomArmor"));
    expect(topBlock).not.toContain("BoxGeometry");
    const shoeBlock = source.slice(source.indexOf("export function buildShoesArmor"), source.indexOf("export function buildBodyParts"));
    expect(shoeBlock).not.toContain("BoxGeometry");
  });

  it("옷(3D 의상)보다 큰 값이 실측돼도 사람 비율 창 안으로 다듬는다", () => {
    const fit: BodyFit = measureBodyFit({
      height: 1.54,
      shoulderY: 1.31,
      shoulderHalfW: 0.11,
      hipY: 0.94,
      hipHalfW: 0.079,
      rig: {
        pos: {},
        radius: {
          /* 옷·소매가 섞여 부풀어 오른 값 */
          leftUpperLeg: { r: 0.1414, rx: 0.13, rz: 0.16, length: 0.36 },
          leftLowerLeg: { r: 0.0754, rx: 0.05, rz: 0.085, length: 0.43 },
        },
      },
    });
    expect(fit.rig.radius.leftUpperLeg.r).toBeLessThanOrEqual(1.54 * 0.04 + 0.0001);
    expect(fit.rig.radius.leftLowerLeg.r).toBeLessThanOrEqual(1.54 * 0.03 + 0.0001);
    expect(fit.rig.radius.leftUpperLeg.r).toBeGreaterThan(0.02);
  });

  it("아바타가 입은 옷 바깥을 덮는다 — cloth 실측값을 흉갑·골반 띠가 쓴다", () => {
    const source = read("./lib/taerinGear3D.ts");
    expect(source).toContain("const clothChest = fit.rig?.cloth?.chest;");
    expect(source).toContain("const clothHips = fit.rig?.cloth?.hips;");
    expect(field3dSource).toContain("measureClothFit(avatarRoot, root)");
  });

  it("사냥터가 매 프레임 뼈에 맞춰 갑옷을 다시 놓는다", () => {
    expect(field3dSource).toContain("bindGearToBones(mesh, gearBoneOf, figure.root)");
    expect(field3dSource).toContain("syncBodyGear();");
    expect(field3dSource).toContain("function syncBodyGear(): void {");
    /* 파티원도 같은 규칙 */
    expect(field3dSource).toContain("bindGearToBones(group, (name) => mateBones[name] ?? null, entry.figure.root)");
  });
});

describe("⚔️ 칼질 — 위에서 아래로, 한 단계 빠르게", () => {
  it("머리 위에서 시작해 몸 앞으로 내려찍는다(몸 뒤로 넘어가지 않음)", () => {
    expect(SWING_DEG.up).toBeGreaterThan(150);
    expect(SWING_DEG.down).toBeGreaterThan(0);
    const dur = SWING_SECONDS.attack;
    expect(swingPose(dur * SWING_TIMING.raise, dur).deg).toBeGreaterThan(150);
    expect(swingPose(dur * SWING_TIMING.strike, dur).deg).toBeLessThan(40);
    expect(swingPose(dur * SWING_TIMING.strike, dur).deg).toBeGreaterThan(0);
  });

  it("한 주기 0.4초 — 들기·베기·복귀 순서가 지켜진다", () => {
    expect(SWING_SECONDS.attack).toBeLessThanOrEqual(0.4);
    expect(SWING_TIMING.raise).toBeLessThan(SWING_TIMING.strike);
    expect(SWING_TIMING.strike).toBeLessThan(1);
    /* 들기 24% · 베기 28% · 복귀 48% — 복귀가 가장 길고, 들기·베기가 짧아 경쾌합니다 */
    expect(SWING_TIMING.strike - SWING_TIMING.raise).toBeLessThan(1 - SWING_TIMING.strike);
  });

  it("칼끝도 궤적을 따라 — 들면 위, 내려치면 앞·아래", () => {
    const source = read("./lib/taerinGear3D.ts");
    expect(source).toContain("0.82 - raised * 1.42");
    expect(field3dSource).toContain("const chop = actionPose.playing ? Math.min(1, Math.max(0, (2.2 - actionPose.armX) / 1.8)) : 0;");
  });
});

describe("🚶 걷기 — 로봇이 아니라 사람", () => {
  it("무릎이 굽혀졌다 펴진다(일자 다리 0 아님)", () => {
    const poses = [0, 0.6, 1.2, 1.8, 2.4, 3.0, 3.6, 4.2, 4.8, 5.4].map((p) => gaitPose(p, 1));
    const knees = poses.flatMap((pose) => [pose.kneeL, pose.kneeR]);
    expect(Math.max(...knees)).toBeGreaterThan(0.35);
    expect(Math.min(...knees)).toBeLessThan(0.06);
  });

  it("팔꿈치가 걷는 내내 조금 굽어 있고 앞뒤로 흔들린다", () => {
    const poses = [0, 1.0, 2.0, 3.0, 4.0, 5.0].map((p) => gaitPose(p, 1));
    for (const pose of poses) {
      expect(pose.elbowL).toBeGreaterThan(0.02);
      expect(pose.elbowR).toBeGreaterThan(0.02);
    }
    const elbows = poses.map((pose) => pose.elbowL);
    expect(Math.max(...elbows) - Math.min(...elbows)).toBeGreaterThan(0.05);
  });

  it("골반과 어깨가 반대로 비틀리고, 골반이 위아래로 오른다", () => {
    const poses = [0.4, 1.2, 2.0, 2.8, 3.6].map((p) => gaitPose(p, 1));
    const hips = poses.map((pose) => pose.hipsYaw);
    const chest = poses.map((pose) => pose.chestYaw);
    expect(Math.max(...hips) - Math.min(...hips)).toBeGreaterThan(0.05);
    for (let i = 0; i < poses.length; i += 1) {
      expect(Math.sign(hips[i])).toBe(-Math.sign(chest[i]));
    }
    const bounce = poses.map((pose) => pose.hipsY);
    expect(Math.max(...bounce) - Math.min(...bounce)).toBeGreaterThan(0.004);
  });

  it("서 있을 때도 아주 작은 호흡·무게 이동이 있다", () => {
    const a = idlePose(0.4, 1);
    const b = idlePose(1.2, 1);
    expect(a.chestPitch).not.toBeCloseTo(b.chestPitch, 5);
    expect(Math.abs(a.hipsRoll)).toBeGreaterThan(0);
  });

  it("VRM 이 보행 곡선을 쓰고, 화면이 위상·세기를 넘긴다", () => {
    /* 🏃 v3.17.0 — 걷기/달리기를 섞는 세 번째 인자(`run`)가 더해졌습니다. */
    expect(vrmSource).toContain("gaitPose(phase, walkBlend, runNow)");
    /* v3.16.2 — 뼈에 넣는 값은 `gaitBones()` 를 거친 **부호 보정된** 각도입니다 */
    expect(vrmSource).toContain("gaitBones(gait)");
    expect(vrmSource).toContain('set("leftLowerLeg", bones3.lowerLegL, 0, 0)');
    expect(vrmSource).toContain('spinWorld("leftLowerArm", side, gait.elbowL');
    expect(vrmSource).toContain("walkBlend += (targetWeight - walkBlend) * 0.22");
    expect(field3dSource).toContain("walkPhase: player.phase");
    expect(field3dSource).toContain("walkWeight: player.swing");
  });
});

describe("🐞 하단 미리보기 바 — 장소 버튼에 가리지 않는다", () => {
  it("토글이 떠 있으면 미리보기 바를 그 위로 올린다", () => {
    expect(stylesSource).toContain(".taerin-chat-peek.is-docked");
    expect(worldSource).toContain('!chatOpen && !typing ? " is-docked" : ""');
  });
});
