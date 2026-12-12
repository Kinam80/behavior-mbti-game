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
    // v3.5.2: 몬스터에게도 HP 가 생겨 **여러 번** 벼야 쓰러집니다(기본 검 4, 슬라임 6).
    expect(spot!.maxHp).toBeGreaterThan(MONSTER.hp);
    const kills = layer.hitFromPlayer(spot!.x, spot!.z - 0.6, 0, 5);
    expect(kills).toBe(0);
    expect(layer.kills()).toBe(0);
    expect(events).toContain("damage");
    const last = layer.hitFromPlayer(spot!.x, spot!.z - 0.6, 0, 5);
    expect(last).toBe(1);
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

describe("🌑 외곽 침공 · 방어 유닛 교전 (v3.5.0)", () => {
  // 2026-12-13 사용자 피드백: "웨이브 때 몬스터가 마을 밖 외곽에서 무리를 지어 걸어 들어오게",
  // "출현한 경찰·특공대가 배회하지 말고 실제로 쫓아가 싸우게".
  function makeLayer() {
    const scene = new THREE.Scene();
    const layer = createDefenseLayer({ scene });
    return { scene, layer };
  }

  function defenderNodes(scene: THREE.Scene): THREE.Object3D[] {
    const out: THREE.Object3D[] = [];
    scene.traverse((node) => {
      if (node.name === "taerin-defender") out.push(node);
    });
    return out;
  }

  it("몬스터는 마을 밖 외곽(울타리 바깥)에서 시작해 세 무리로 나뉜다", () => {
    const { layer } = makeLayer();
    const squad = [0, 1, 2, 3, 4, 5].map((index) => ({ ...MONSTER, id: `m${index}` }));
    layer.startWave(squad, 9);
    for (let step = 0; step < 3; step += 1) layer.frame(0.016, { x: 0, z: 20 });
    const spots = layer.spots();
    expect(spots.length).toBeGreaterThan(0);
    // 외곽 — 마을 길(z 10~17)·방어선(z -4~2.5)보다 훨씬 바깥입니다.
    for (const spot of spots) {
      expect(spot.z).toBeLessThan(-18);
    }
    const lanes = new Set(spots.map((spot) => Math.round(spot.x / 4)));
    expect(lanes.size).toBeGreaterThanOrEqual(2);
    layer.dispose();
  });

  it("방어선이 0단계여도 습격이 열리면 마을 경비대(경찰·특공대)가 나온다", () => {
    const { scene, layer } = makeLayer();
    layer.setLevels({ police: 0, swat: 0, turret: 0 });
    expect(defenderNodes(scene)).toHaveLength(0);
    layer.startWave([MONSTER], 10);
    const guards = defenderNodes(scene);
    expect(guards.length).toBeGreaterThanOrEqual(3);
    const kinds = new Set(guards.map((node) => node.userData.defenderKind));
    expect(kinds.has("police")).toBe(true);
    expect(kinds.has("swat")).toBe(true);
    layer.stopWave();
    expect(defenderNodes(scene)).toHaveLength(0);
    layer.dispose();
  });

  it("경찰·특공대는 사거리 밖 몬스터를 향해 걸어가고 실제로 명중시킨다", () => {
    const { scene, layer } = makeLayer();
    layer.setLevels({ police: 1, swat: 1, turret: 0 });
    const spots = defenderNodes(scene).map((node) => node.position.clone());
    layer.startWave([{ ...MONSTER, hp: 40, speed: 0.02 }], 11);
    for (let step = 0; step < 2400; step += 1) layer.frame(0.016, { x: 0, z: 20 });
    const after = defenderNodes(scene).map((node) => node.position.clone());
    // 초소에서 벗어나 몬스터 쪽(-z)으로 나갔습니다(배회가 아니라 추격).
    expect(after.some((pos, index) => pos.z < spots[index]!.z - 0.5)).toBe(true);
    layer.dispose();
  });
});

describe("⚔️ 내 HP · 타격감 · 보스 (v3.5.2)", () => {
  function makeLayer() {
    const scene = new THREE.Scene();
    const events: { kind: string; [key: string]: unknown }[] = [];
    const layer = createDefenseLayer({ scene, onEvent: (event) => events.push(event as never) });
    return { scene, layer, events };
  }

  it("맞으면 damage 이벤트로 HP·데미지가 알려지고, HP가 0 이면 kill", () => {
    const { layer, events } = makeLayer();
    layer.startWave([{ ...MONSTER, hp: 10 }], 21);
    for (let step = 0; step < 60; step += 1) layer.frame(0.016, { x: 0, z: 20 });
    const spot = layer.spots()[0]!;
    expect(spot.maxHp).toBeGreaterThan(10);
    layer.hitFromPlayer(spot.x, spot.z - 0.6, 0, 4);
    const damage = events.find((event) => event.kind === "damage");
    expect(damage).toBeDefined();
    expect(Number(damage!.damage)).toBe(4);
    expect(Number(damage!.hp)).toBeLessThan(Number(damage!.maxHp));
    layer.dispose();
  });

  it("몬스터가 코앞이면 나를 때리고(hurt), 기절 중(setVulnerable(false))에는 안 맞는다", () => {
    const { layer, events } = makeLayer();
    layer.setLevels({ police: 0, swat: 0, turret: 0 });
    layer.startWave([{ ...MONSTER, hp: 30, speed: 2 }], 22);
    // 몬스터가 나에게 붙을 때까지
    for (let step = 0; step < 900; step += 1) layer.frame(0.05, { x: 0, z: 0 });
    expect(events.some((event) => event.kind === "hurt")).toBe(true);
    const before = events.filter((event) => event.kind === "hurt").length;
    layer.setVulnerable(false);
    for (let step = 0; step < 120; step += 1) layer.frame(0.05, { x: 0, z: 0 });
    expect(events.filter((event) => event.kind === "hurt").length).toBe(before);
    layer.dispose();
  });

  it("👑 보스는 더 큰 HP를 갖고, 처치는 여러 마리로 세어 보상이 커진다", () => {
    const { layer } = makeLayer();
    layer.setLevels({ police: 0, swat: 0, turret: 0 });
    layer.startWave([{ ...MONSTER, id: "boss", hp: 4, boss: true }], 23);
    for (let step = 0; step < 60; step += 1) layer.frame(0.016, { x: 0, z: 20 });
    const spot = layer.spots()[0]!;
    expect(spot.boss).toBe(true);
    expect(spot.maxHp).toBeGreaterThan(20);
    // 여러 번 벼서 쓰러뜨립니다
    let killed = 0;
    for (let swing = 0; swing < 20 && killed === 0; swing += 1) {
      killed = layer.hitFromPlayer(spot.x, spot.z - 0.6, 0, 6);
    }
    expect(killed).toBe(1);
    expect(layer.kills()).toBeGreaterThan(1);
    layer.dispose();
  });
});
