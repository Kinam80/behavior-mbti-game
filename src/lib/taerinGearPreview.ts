/**
 * 🧑‍🎨 아바타·장비 3D 미리보기 (v3.7.0).
 *
 * 아바타 화면에서 무기·갑옷을 고를 때, 손에 든 검과 몸에 걸친 갑옷이 **바로** 보이도록
 * 작은 스튜디오(둥근 발판 + 부드러운 조명)에서 천천히 도는 인형을 그립니다.
 */

import * as THREE from "three";
import { buildAvatarFigure, type Figure } from "./taerinWorldArt";
import { buildArmorOverlay, buildGearWeapon } from "./taerinDefense3D";
import type { AvatarParts } from "./taerinAvatar";
import type { Equipment } from "./taerinDefense";
import { REST_VALUES } from "./taerinPoses";
import { mountVrmAvatar, type VrmRig } from "./taerinVrm";

export interface GearPreview {
  frame: () => void;
  resize: (width: number, height: number) => void;
  setParts: (parts: AvatarParts) => void;
  setEquipment: (equipment: Equipment, weaponLook?: string, armorLook?: string) => void;
  dispose: () => void;
}

export function createGearPreview(
  canvas: HTMLCanvasElement,
  parts: AvatarParts,
  options: { vrm?: boolean } = {},
): GearPreview {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setSize(canvas.clientWidth || 320, canvas.clientHeight || 260, false);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#eef6ff");
  const hemi = new THREE.HemisphereLight(0xffffff, 0xbcd0e0, 1.6);
  scene.add(hemi);
  const ambient = new THREE.AmbientLight(0xffffff, 0.4);
  scene.add(ambient);
  const key = new THREE.DirectionalLight(0xfff4e0, 1.5);
  key.position.set(2.6, 4.2, 3.4);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xcfe6ff, 0.8);
  rim.position.set(-3, 2.4, -2.4);
  scene.add(rim);

  // 둥근 발판
  const floor = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 1.25, 0.12, 32),
    new THREE.MeshLambertMaterial({ color: "#dbe9f8" }),
  );
  floor.position.y = -0.06;
  scene.add(floor);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.18, 0.035, 6, 40),
    new THREE.MeshBasicMaterial({ color: "#9cc8ee" }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.02;
  scene.add(ring);

  let currentParts = parts;
  let figure: Figure = buildAvatarFigure(currentParts, false);
  figure.root.position.y = 0.02;
  scene.add(figure.root);

  /* 🧍 v3.8.0 — VRM 이 켜져 있으면 이 미리보기의 캐릭터도 **VRM 한 사람**입니다.
     (옛날 2D 그림·로폴리 인형이 따로 보이던 문제를 없앱니다.) */
  let rig: VrmRig | null = null;
  /** 미리보기에서 VRM 이 정면을 보도록 돌리는 각도 */
  const previewSpin = Math.PI;
  if (options.vrm) {
    figure.body.visible = false;
    rig = mountVrmAvatar({
      parent: figure.root,
      gender: parts.gender === "boy" ? "boy" : "girl",
      delayMs: 0,
      /* 미리보기는 **앞모습**을 보여 줍니다 — VRM 모델이 등을 보이고 있으면 180도 돌립니다. */
      spin: previewSpin,
      onReady: () => {
        figure.body.visible = false;
        weaponLook = "";
        armorLook = "";
        setEquipment(lastEquipment);
      },
    });
  }

  let weapon: THREE.Group | null = null;
  let armor: THREE.Group | null = null;
  let weaponLook = "";
  let armorLook = "";
  let lastEquipment: Equipment = { weapon: null, armor: null, bonus: { atk: 0, guard: 0, dark: 0, contribution: 0 } };

  const handHolder = (): THREE.Object3D => rig?.rightHand() ?? figure.arms[1];
  const bodyHolder = (): THREE.Object3D => rig?.chest() ?? figure.body;

  function clearGear(): void {
    if (weapon) {
      weapon.parent?.remove(weapon);
      weapon.traverse((node) => (node as THREE.Mesh).geometry?.dispose());
      weapon = null;
    }
    if (armor) {
      armor.parent?.remove(armor);
      armor.traverse((node) => (node as THREE.Mesh).geometry?.dispose());
      armor = null;
    }
  }

  function setEquipment(equipment: Equipment, nextWeapon = "", nextArmor = ""): void {
    lastEquipment = equipment;
    const weaponKind = nextWeapon || (equipment.weapon === "weapon-thunder-blade" ? "thunder" : equipment.weapon === "weapon-steel-greatsword" ? "greatsword" : "sword");
    const armorKind = nextArmor || (equipment.armor === "armor-starlight-cape" ? "cape" : equipment.armor === "armor-guardian-plate" ? "plate" : "");
    if (weaponKind !== weaponLook) {
      if (weapon) {
        weapon.parent?.remove(weapon);
        weapon = null;
      }
      weaponLook = weaponKind;
      const mesh = buildGearWeapon(weaponKind as "sword" | "greatsword" | "thunder");
      const vrmHand = rig?.rightHand() ?? null;
      if (vrmHand) {
        // VRM 손 — 손바닥 기준으로 검을 앞으로 쥡니다(모델 배율만큼 줄여 손에 맞춤).
        mesh.position.set(0, 0.02, 0.02);
        mesh.rotation.set(1.42, 0, -0.3);
        mesh.scale.setScalar(0.9 / Math.max(0.001, rig?.scale() ?? 1));
      } else {
        mesh.position.set(0, -0.34, 0.03);
        mesh.rotation.x = 1.42;
        mesh.rotation.z = -0.3;
      }
      mesh.visible = weaponKind !== "sword";
      handHolder().add(mesh);
      weapon = mesh;
    }
    if (armorKind !== armorLook) {
      if (armor) {
        armor.parent?.remove(armor);
        armor = null;
      }
      armorLook = armorKind;
      if (armorKind) {
        armor = buildArmorOverlay(armorKind as "plate" | "cape");
        if (rig?.chest()) armor.scale.setScalar(1 / Math.max(0.001, rig.scale()));
        bodyHolder().add(armor);
      }
    }
  }

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 40);
  if (options.vrm) {
    // VRM 한 사람이 화면을 채우도록 조금 더 가까이 — 머리부터 발끝까지.
    camera.position.set(0, 1.25, 3.05);
    camera.lookAt(0, 0.95, 0);
  } else {
    camera.position.set(0, 1.35, 4.2);
    camera.lookAt(0, 0.95, 0);
  }

  let yaw = -0.4;
  let raf = 0;
  let last = performance.now();
  function frame(): void {
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    yaw += dt * 0.45;
    figure.root.rotation.y = Math.sin(yaw) * 0.75;
    figure.body.position.y = Math.sin(now / 900) * 0.012;
    rig?.update({ swing: 0, walking: false, idle: now / 1000, pose: REST_VALUES, poseWeight: 0 });
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  return {
    frame: () => undefined,
    resize(width: number, height: number): void {
      if (width <= 0 || height <= 0) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    },
    setParts(next: AvatarParts): void {
      if (JSON.stringify(next) === JSON.stringify(currentParts)) return;
      const genderChanged = (next.gender === "boy") !== (currentParts.gender === "boy");
      currentParts = next;
      clearGear();
      scene.remove(figure.root);
      figure = buildAvatarFigure(currentParts, false);
      figure.root.position.y = 0.02;
      if (options.vrm) figure.body.visible = false;
      scene.add(figure.root);
      if (options.vrm && genderChanged && rig) {
        rig.dispose();
        rig = mountVrmAvatar({
          parent: figure.root,
          gender: currentParts.gender === "boy" ? "boy" : "girl",
          delayMs: 0,
          spin: previewSpin,
          onReady: () => {
            figure.body.visible = false;
            weaponLook = "";
            armorLook = "";
            setEquipment(lastEquipment);
          },
        });
      }
      weaponLook = "";
      armorLook = "";
    },
    setEquipment,
    dispose(): void {
      cancelAnimationFrame(raf);
      clearGear();
      rig?.dispose();
      rig = null;
      scene.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(material)) material.forEach((entry) => entry.dispose());
        else material?.dispose();
      });
      renderer.dispose();
    },
  };
}
