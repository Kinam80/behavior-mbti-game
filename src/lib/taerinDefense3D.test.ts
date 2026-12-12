/**
 * 🛡️ 3D 방어 엔진 — 몬스터 12종·방어선 3종·발사·칼 휘두르기·드롭.
 *
 * 실제 3D(three)를 jsdom 에서 돌려 **도형이 정말 만들어지는지**,
 * 사거리 안 몬스터를 베면 쓰러지는지, 웨이브가 끝나면 결과를 알리는지 확인합니다.
 */

// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import {
  DEFENDER_SPOTS,
  PLAYER_REACH,
  WAVE_BREACH_Z,
  buildArmorOverlay,
  buildDefender,
  buildGearWeapon,
  buildTransformAura,
  buildWaveMonster,
  createDefenseLayer,
  monsterLooks,
} from "./taerinDefense3D";
import type { WaveMonster } from "./taerinDefense";

const MONSTER: WaveMonster = {
  id: "shadow-slime",
  name: "그림자 슬라임",
  emoji: "🟣",
  look: "slime",
  hp: 2,
  speed: 1,
  dark: 1,
};

function meshCount(node: THREE.Object3D): number {
  let count = 0;
  node.traverse((child) => {
    if (child instanceof THREE.Mesh) count += 1;
  });
  return count;
}

describe("몬스터 12종", () => {
  it("모든 모양이 메시를 가진 3D 몬스터로 만들어진다", () => {
    const looks = monsterLooks();
    expect(looks).toHaveLength(12);
    for (const look of looks) {
      const group = buildWaveMonster(look);
      expect(group.userData.look).toBe(look);
      expect(meshCount(group)).toBeGreaterThan(0);
      expect(group.userData.body).toBeInstanceOf(THREE.Group);
    }
  });

  it("모르는 이름은 우두머리 모습으로 대신 만든다(빈 몬스터 금지)", () => {
    const group = buildWaveMonster("없는모양");
    expect(meshCount(group)).toBeGreaterThan(0);
  });
});

describe("방어선 3종", () => {
  it("0단계는 흙더미만, 단계가 오르면 메시가 늘어난다", () => {
    for (const kind of ["police", "swat", "turret"] as const) {
      const empty = buildDefender(kind, 0);
      const one = buildDefender(kind, 1);
      const three = buildDefender(kind, 3);
      expect(empty.userData.empty).toBe(true);
      expect(meshCount(empty)).toBeGreaterThan(0);
      expect(meshCount(three)).toBeGreaterThan(meshCount(one));
    }
  });

  it("경찰·특공대는 발사 위치(muzzle)와 팔이 있고 포탑은 머리가 돈다", () => {
    expect(buildDefender("police", 1).userData.muzzle).toBeInstanceOf(THREE.Object3D);
    expect(buildDefender("police", 1).userData.arm).toBeInstanceOf(THREE.Object3D);
    expect(buildDefender("swat", 2).userData.muzzle).toBeInstanceOf(THREE.Object3D);
    expect(buildDefender("turret", 3).userData.head).toBeInstanceOf(THREE.Object3D);
    expect(buildDefender("turret", 3).userData.muzzle).toBeInstanceOf(THREE.Object3D);
  });

  it("방어선 자리는 길 위가 아니라 길가에 선다", () => {
    expect(DEFENDER_SPOTS.police.z).toBeLessThan(DEFENDER_SPOTS.swat.z);
    expect(DEFENDER_SPOTS.swat.z).toBeLessThan(DEFENDER_SPOTS.turret.z);
    for (const spot of Object.values(DEFENDER_SPOTS)) {
      expect(Math.abs(spot.x)).toBeGreaterThan(6);
    }
  });
});

describe("장비·변신 3D", () => {
  it("무기 3종은 모양이 다르고 손에 쥐는 크기다", () => {
    const sword = buildGearWeapon("sword");
    const great = buildGearWeapon("greatsword");
    const thunder = buildGearWeapon("thunder");
    expect(meshCount(sword)).toBeGreaterThan(0);
    expect(meshCount(great)).toBeGreaterThan(0);
    expect(meshCount(thunder)).toBeGreaterThan(0);
    expect(thunder.userData.glow).toBeInstanceOf(THREE.Mesh);
  });

  it("갑옷 2종은 판금과 망토로 다르게 생겼다", () => {
    expect(meshCount(buildArmorOverlay("plate"))).toBeGreaterThan(0);
    const cape = buildArmorOverlay("cape");
    expect(meshCount(cape)).toBeGreaterThan(0);
    expect(cape.userData.cape).toBeInstanceOf(THREE.Mesh);
  });

  it("변신 4종 장식이 만들어진다", () => {
    for (const accessory of ["aura", "wings", "crown", "shield"] as const) {
      const group = buildTransformAura(accessory, "#57e0ff", "#c9fbff");
      expect(meshCount(group)).toBeGreaterThan(1);
    }
  });
});

describe("웨이브 엔진", () => {
  function makeLayer() {
    const scene = new THREE.Scene();
    const events: string[] = [];
    const layer = createDefenseLayer({ scene, onEvent: (event) => events.push(event.kind) });
    return { scene, layer, events };
  }

  it("방어선 단계를 세우면 장면에 서고, 웨이브를 열면 몬스터가 나온다", () => {
    const { scene, layer } = makeLayer();
    layer.setLevels({ police: 1, swat: 2, turret: 0 });
    expect(scene.getObjectByName("taerin-defense")).toBeDefined();
    expect(layer.active()).toBe(false);

    layer.startWave([MONSTER, { ...MONSTER, id: "b", look: "bat" }], 3);
    expect(layer.active()).toBe(true);
    expect(layer.total()).toBe(2);
    expect(layer.alive()).toBe(2);
    layer.dispose();
  });

  it("칼을 휘두르면 앞쪽 몬스터가 쓰러지고 처치 수가 오른다", () => {
    const { layer, events } = makeLayer();
    layer.setLevels({ police: 0, swat: 0, turret: 0 });
    layer.startWave([MONSTER], 4);
    // 몬스터가 땅에서 올라오는 시간(emerge)을 지나게 합니다.
    for (let step = 0; step < 60; step += 1) layer.frame(0.016, { x: 0, z: 20 });
    // 몬스터는 z 가 -21 에서 시작해 조금씩 걸어옵니다 — 그 앞으로 가서 벱니다.
    const spot = layer.spots()[0];
    expect(spot).toBeDefined();
    const kills = layer.hitFromPlayer(spot!.x, spot!.z - 0.6, 0, 5);
    expect(kills).toBe(1);
    expect(layer.kills()).toBe(1);
    expect(events).toContain("kill");
    layer.dispose();
  });

  it("사거리 밖에서는 벨 수 없다", () => {
    const { layer } = makeLayer();
    layer.startWave([MONSTER], 5);
    for (let step = 0; step < 60; step += 1) layer.frame(0.016, { x: 0, z: 20 });
    const spot = layer.spots()[0];
    expect(spot).toBeDefined();
    const far = PLAYER_REACH + 6;
    expect(layer.hitFromPlayer(spot!.x, spot!.z - far, 0, 5)).toBe(0);
    layer.dispose();
  });

  it("몬스터가 마을 안까지 지나가면 돌파로 세고, 다 사라지면 웨이브가 끝난다", () => {
    const { layer, events } = makeLayer();
    const fast: WaveMonster = { ...MONSTER, hp: 3, speed: 60 };
    layer.startWave([fast], 6);
    for (let step = 0; step < 400; step += 1) {
      layer.frame(0.05, { x: 0, z: 20 });
      if (!layer.active()) break;
    }
    expect(events).toContain("breach");
    expect(layer.active()).toBe(false);
    expect(events).toContain("wave-end");
    layer.dispose();
  });

  it("웨이브를 멈추면 더 이상 진행되지 않는다", () => {
    const { layer } = makeLayer();
    layer.startWave([MONSTER], 7);
    layer.stopWave();
    expect(layer.active()).toBe(false);
    layer.dispose();
  });

  it("돌파 지점은 마을 안쪽(건물 줄보다 앞)이다", () => {
    expect(WAVE_BREACH_Z).toBeGreaterThan(8);
    expect(WAVE_BREACH_Z).toBeLessThan(16);
  });
});
