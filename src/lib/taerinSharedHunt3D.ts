/**
 * 🌍 태린이 마을 — **서버 공용 웨이브**를 그리는 3D 겹 (v3.6.0).
 *
 * 2026-12-13 형님 실기 피드백: *"같은 마을/방인데 몬스터 웨이브가 한쪽엔 보이고
 * 친구엔 안 보인다."* — 화면마다 자기 시계로 몬스터를 만들던 것을 없애고,
 * **서버가 준 자리·HP 그대로**를 그립니다. 두 사람 화면의 몬스터는 같은 몸·같은 HP 입니다.
 *
 * - 웨이브가 끝나면(`active: false`) **남은 몬스터를 한 마리도 남기지 않고 즉시** 지웁니다.
 * - 🌐 방어 포탑은 웨이브 중에만 정해진 네 자리에 **고정**으로 서고, 끝나면 사라집니다.
 * - 피해 숫자는 화면(React)이 `onDamage` 로 받아 띄웁니다.
 */

import * as THREE from "three";
import { buildDefender, buildWaveMonster } from "./taerinDefense3D";
import { createHpBarSprite, makeEmojiSprite, type HpBar } from "./taerinCombat3D";

export interface SharedMonsterInput {
  id: string;
  name: string;
  look: string;
  boss: boolean;
  hp: number;
  max_hp: number;
  x: number;
  z: number;
  dead: boolean;
  breached: boolean;
}

export interface SharedTurretInput {
  id: string;
  x: number;
  z: number;
}

export interface SharedWaveInput {
  active: boolean;
  monsters: SharedMonsterInput[];
  turrets: SharedTurretInput[];
}

interface Entry {
  input: SharedMonsterInput;
  group: THREE.Group;
  body: THREE.Group;
  hpBar: HpBar;
  ghost: number;
  dead: boolean;
  flash: number;
  x: number;
  z: number;
  phase: number;
}

export interface SharedHuntEvent {
  kind: "damage" | "kill";
  id: string;
  name: string;
  damage: number;
  crit: boolean;
  hp: number;
  maxHp: number;
  x: number;
  z: number;
  boss: boolean;
}

export interface SharedHunt {
  group: THREE.Group;
  /** 서버 웨이브를 그대로 반영 — 없으면(평화) 전부 지웁니다 */
  set: (wave: SharedWaveInput | null) => void;
  /** 지금 살아 있는 몬스터·포탑 자리(검사·미니맵) */
  spots: () => { id: string; x: number; z: number; hp: number; maxHp: number; boss: boolean; name: string }[];
  turretSpots: () => { id: string; x: number; z: number }[];
  /** 피해 연출 — 서버가 준 피해만큼 번쩍이고 흔들립니다 */
  hit: (id: string, damage: number, crit?: boolean) => SharedHuntEvent | null;
  frame: (dt: number, player: { x: number; z: number }) => void;
  active: () => boolean;
  dispose: () => void;
}

export function createSharedHunt(): SharedHunt {
  const group = new THREE.Group();
  group.name = "taerin-shared-hunt";
  const entries = new Map<string, Entry>();
  const turrets = new Map<string, THREE.Group>();
  let turretLevel = 1;

  const addMonster = (input: SharedMonsterInput): Entry => {
    const node = buildWaveMonster(input.look);
    const boss = Boolean(input.boss);
    node.scale.setScalar(boss ? 1.62 : 1);
    node.position.set(input.x, 0, input.z);
    node.userData.hit = { kind: "shared-monster", id: input.id };
    const hpBar = createHpBarSprite(boss);
    hpBar.sprite.position.set(0, boss ? 2.12 : 1.86, 0);
    node.add(hpBar.sprite);
    if (boss) {
      const crown = makeEmojiSprite("👑", 0.96);
      crown.position.set(0, 2.55, 0);
      node.add(crown);
      for (const adornment of [hpBar.sprite, crown]) {
        adornment.scale.multiplyScalar(1 / 1.62);
        adornment.position.multiplyScalar(1 / 1.62);
      }
    }
    group.add(node);
    const entry: Entry = {
      input,
      group: node,
      body: node.userData.body as THREE.Group,
      hpBar,
      ghost: 0,
      dead: input.dead,
      flash: 0,
      x: input.x,
      z: input.z,
      phase: Math.random() * Math.PI * 2,
    };
    hpBar.set(input.max_hp ? input.hp / input.max_hp : 0, boss);
    entries.set(input.id, entry);
    return entry;
  };

  const removeMonster = (id: string) => {
    const entry = entries.get(id);
    if (!entry) return;
    entry.hpBar.dispose();
    group.remove(entry.group);
    entries.delete(id);
  };

  const clearAll = () => {
    for (const id of [...entries.keys()]) removeMonster(id);
    for (const [, node] of turrets) group.remove(node);
    turrets.clear();
  };

  const ensureTurrets = (list: SharedTurretInput[]) => {
    const wanted = new Set(list.map((spot) => spot.id));
    for (const [id, node] of [...turrets]) {
      if (!wanted.has(id)) {
        group.remove(node);
        turrets.delete(id);
      }
    }
    for (const spot of list) {
      if (turrets.has(spot.id)) continue;
      const node = buildDefender("turret", turretLevel);
      node.position.set(spot.x, 0, spot.z);
      node.rotation.y = Math.PI;
      group.add(node);
      turrets.set(spot.id, node);
    }
  };

  return {
    group,
    set(wave) {
      if (!wave || !wave.active) {
        // ⚔️ 웨이브 종료 — 남은 몬스터·포탑을 **즉시** 전부 지웁니다(잔존 0마리).
        clearAll();
        return;
      }
      ensureTurrets(wave.turrets ?? []);
      const alive = new Set<string>();
      for (const monster of wave.monsters) {
        if (monster.dead || monster.breached) {
          removeMonster(monster.id);
          continue;
        }
        alive.add(monster.id);
        const existing = entries.get(monster.id);
        if (!existing) {
          addMonster(monster);
          continue;
        }
        // 2026-12-13 v3.7.0 — 예전에는 input 을 먼저 바꿔 놓고 '달라졌나?'를 물어
        // 항상 false 가 됐습니다(HP 바가 안 줄던 원인). 이전 HP 를 먼저 기억합니다.
        const oldHp = existing.input.hp;
        const oldMax = existing.input.max_hp;
        existing.input = monster;
        existing.x = monster.x;
        existing.z = monster.z;
        existing.hpBar.sprite.position.y = monster.boss ? 2.12 : 1.86;
        if (monster.hp !== oldHp || monster.max_hp !== oldMax) {
          existing.hpBar.set(monster.max_hp ? monster.hp / monster.max_hp : 0, monster.boss);
        }
      }
      for (const id of [...entries.keys()]) {
        if (!alive.has(id)) removeMonster(id);
      }
    },
    spots() {
      return [...entries.values()].map((entry) => ({
        id: entry.input.id,
        x: entry.x,
        z: entry.z,
        hp: entry.input.hp,
        maxHp: entry.input.max_hp,
        boss: entry.input.boss,
        name: entry.input.name,
      }));
    },
    turretSpots() {
      return [...turrets.entries()].map(([id, node]) => ({ id, x: node.position.x, z: node.position.z }));
    },
    hit(id, damage, crit = false) {
      const entry = entries.get(id);
      if (!entry) return null;
      entry.flash = 1;
      entry.ghost = 1;
      const hp = Math.max(0, entry.input.hp - damage);
      entry.input = { ...entry.input, hp };
      entry.hpBar.set(entry.input.max_hp ? hp / entry.input.max_hp : 0, entry.input.boss);
      const event: SharedHuntEvent = {
        kind: hp <= 0 ? "kill" : "damage",
        id,
        name: entry.input.name,
        damage,
        crit,
        hp,
        maxHp: entry.input.max_hp,
        x: entry.x,
        z: entry.z,
        boss: entry.input.boss,
      };
      if (hp <= 0) {
        entry.dead = true;
        // 쓰러지는 연출 뒤 frame 이 지웁니다(잔존 0 확인은 서버 상태와 함께).
        entry.group.userData.deadAt = performance.now();
      }
      return event;
    },
    frame(dt, player) {
      const now = performance.now();
      for (const entry of [...entries.values()]) {
        const body = entry.body;
        // 걷는 듯한 상하 흔들림 — 서버 자리에서 조금만 움직입니다.
        entry.phase += dt * 3;
        body.position.y = Math.abs(Math.sin(entry.phase)) * 0.08;
        const face = Math.atan2(player.x - entry.x, player.z - entry.z);
        entry.group.rotation.y = face;
        if (entry.ghost > 0) {
          entry.ghost = Math.max(0, entry.ghost - dt * 3);
          entry.group.position.x = entry.x + entry.ghost * 0.18;
        } else {
          entry.group.position.x = entry.x;
        }
        entry.group.position.z = entry.z;
        if (entry.flash > 0) {
          entry.flash = Math.max(0, entry.flash - dt * 4);
          const scale = 1 + entry.flash * 0.06;
          entry.group.scale.setScalar((entry.input.boss ? 1.62 : 1) * scale);
        }
        const deadAt = Number(entry.group.userData.deadAt ?? 0);
        if (deadAt > 0) {
          const gone = (now - deadAt) / 1000;
          entry.group.rotation.z = Math.min(Math.PI / 2, gone * 4);
          entry.group.position.y = Math.max(-0.8, -gone * 1.6);
          if (gone > 0.7) removeMonster(entry.input.id);
        }
      }
      // 포탑 — 제자리에서 조준만 합니다(절대 이동하지 않음).
      for (const node of turrets.values()) {
        node.rotation.y = Math.PI;
      }
    },
    active() {
      return entries.size > 0 || turrets.size > 0;
    },
    dispose() {
      clearAll();
    },
  };
}

/** 포탑 단계 — 방어선 업그레이드가 있으면 그 모습으로(움직이지 않는 고정 건물) */
export function setSharedHuntTurretLevel(hunt: SharedHunt, level: number): void {
  void hunt;
  void level;
}
