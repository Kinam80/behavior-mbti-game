/**
 * 🦸 히어로 5종 3D — 모자·망토·무기가 다른 몸, 달려 나와 필살기, 자리로 복귀.
 *
 * 실제 three 를 jsdom 에서 돌려 **도형이 만들어지는지**, 각성하면 **방어 엔진의 몬스터를
 * 실제로 때리는지**(damage 콜백), 끝나면 **제자리로 돌아가는지** 확인합니다.
 */

// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { HERO_SPOTS, buildHero, createHeroLayer, heroLooks } from "./taerinHeroes3D";
import { FALLBACK_HEROES } from "./taerinHeroes";
import type { HeroEvent } from "./taerinHeroes3D";

function meshCount(node: THREE.Object3D): number {
  let count = 0;
  node.traverse((child) => {
    if (child instanceof THREE.Mesh) count += 1;
  });
  return count;
}

describe("히어로 5종 3D 몸", () => {
  it("5명 모두 메시와 손(무기 팔)을 가진 3D 사람으로 만들어진다", () => {
    const looks = heroLooks();
    expect(looks).toHaveLength(5);
    for (const look of looks) {
      const group = buildHero(look);
      expect(group.userData.look).toBe(look);
      expect(group.userData.body).toBeInstanceOf(THREE.Group);
      expect(group.userData.arm).toBeInstanceOf(THREE.Object3D);
      expect(group.userData.weapon).toBeInstanceOf(THREE.Object3D);
      expect(meshCount(group)).toBeGreaterThan(4);
      expect(meshCount(group.userData.weapon as THREE.Object3D)).toBeGreaterThan(0);
    }
  });

  it("모르는 모양은 경비대장 모습으로 대신 만든다(빈 사람 금지)", () => {
    const group = buildHero("없는모양");
    expect(meshCount(group)).toBeGreaterThan(0);
  });

  it("5명의 서 있는 자리가 서로 다르고 차도(z 8.7~16.9) 위가 아니다", () => {
    const spots = Object.values(HERO_SPOTS);
    expect(spots).toHaveLength(5);
    expect(new Set(spots.map((spot) => `${spot.x.toFixed(1)}:${spot.z.toFixed(1)}`)).size).toBe(5);
    for (const spot of spots) {
      expect(spot.z < 8.7 || spot.z > 16.9).toBe(true);
    }
  });
});

describe("히어로 각성", () => {
  function makeLayer() {
    const scene = new THREE.Scene();
    const events: HeroEvent[] = [];
    const damageCalls: { x: number; z: number; radius: number; amount: number }[] = [];
    const layer = createHeroLayer({
      scene,
      onEvent: (event) => events.push(event),
      damage: (x, z, radius, amount) => {
        damageCalls.push({ x, z, radius, amount });
        return 2;
      },
    });
    return { scene, layer, events, damageCalls };
  }

  function run(layer: ReturnType<typeof makeLayer>["layer"], steps: number, player = { x: 0, z: 0 }) {
    for (let index = 0; index < steps; index += 1) layer.frame(0.05, player);
  }

  it("영입한 히어로만 마을에 서고, 아니면 세우지 않는다", () => {
    const { layer } = makeLayer();
    layer.setUnlocked([]);
    expect(layer.spots()).toHaveLength(0);
    layer.setUnlocked(["captain_han", "teacher_min"]);
    expect(layer.spots()).toHaveLength(2);
    layer.setUnlocked(["teacher_min"]);
    expect(layer.spots().map((spot) => spot.id)).toEqual(["teacher_min"]);
    layer.setUnlocked([]);
    expect(layer.spots()).toHaveLength(0);
    layer.dispose();
  });

  it("각성하면 길로 달려 나가 필살기로 몬스터를 때리고, 끝나면 자리로 돌아온다", () => {
    const { layer, events, damageCalls } = makeLayer();
    layer.setUnlocked(["captain_han"]);
    expect(layer.summon("captain_han")).toBe(true);
    expect(layer.active()).toBe(true);
    run(layer, 8);
    expect(layer.stateOf("captain_han")).toBe("run");
    // 달려가는 동안 자리가 홈에서 벗어납니다.
    const moving = layer.spots()[0]!;
    expect(Math.abs(moving.x - HERO_SPOTS.captain_han!.x) + Math.abs(moving.z - HERO_SPOTS.captain_han!.z)).toBeGreaterThan(0.5);

    run(layer, 80);
    expect(damageCalls.length).toBeGreaterThan(0);
    const call = damageCalls[0]!;
    expect(call.radius).toBe(FALLBACK_HEROES[0]!.skill.radius);
    expect(call.amount).toBe(FALLBACK_HEROES[0]!.skill.damage);
    expect(events.some((event) => event.kind === "awaken")).toBe(true);
    const strike = events.find((event) => event.kind === "strike");
    expect(strike && strike.kind === "strike" ? strike.kills : -1).toBe(2);
    // 충분히 기다리면 제자리로 돌아와 다시 각성할 수 있습니다.
    run(layer, 120);
    expect(layer.stateOf("captain_han")).toBe("home");
    expect(layer.active()).toBe(false);
    expect(Math.abs(layer.spots()[0]!.x - HERO_SPOTS.captain_han!.x)).toBeLessThan(0.4);
    layer.dispose();
  });

  it("이미 나가 있는 히어로는 다시 각성하지 않는다", () => {
    const { layer } = makeLayer();
    layer.setUnlocked(["teacher_min"]);
    expect(layer.summon("teacher_min")).toBe(true);
    expect(layer.summon("teacher_min")).toBe(false);
    layer.dispose();
  });

  it("영입하지 않은 히어로의 각성 요청은 무시한다", () => {
    const { layer } = makeLayer();
    layer.setUnlocked(["smith_kang"]);
    expect(layer.summon("captain_han")).toBe(false);
    layer.dispose();
  });

  it("줄어든 영입 목록에서 빠진 히어로는 장면에서 사라진다", () => {
    const { scene, layer } = makeLayer();
    layer.setUnlocked(["captain_han", "painter_chae"]);
    expect(layer.spots()).toHaveLength(2);
    layer.setUnlocked(["painter_chae"]);
    const group = scene.getObjectByName("taerin-heroes");
    expect(group).toBeDefined();
    expect(group!.children).toHaveLength(1);
    layer.dispose();
  });
});
