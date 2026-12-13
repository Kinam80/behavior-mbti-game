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

export interface GearPreview {
  frame: () => void;
  resize: (width: number, height: number) => void;
  setParts: (parts: AvatarParts) => void;
  setEquipment: (equipment: Equipment, weaponLook?: string, armorLook?: string) => void;
  dispose: () => void;
}

export function createGearPreview(canvas: HTMLCanvasElement, parts: AvatarParts): GearPreview {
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

  let weapon: THREE.Group | null = null;
  let armor: THREE.Group | null = null;
  let weaponLook = "";
  let armorLook = "";

  function clearGear(): void {
    if (weapon) {
      figure.arms[1].remove(weapon);
      weapon.traverse((node) => (node as THREE.Mesh).geometry?.dispose());
      weapon = null;
    }
    if (armor) {
      figure.body.remove(armor);
      armor.traverse((node) => (node as THREE.Mesh).geometry?.dispose());
      armor = null;
    }
  }

  function setEquipment(equipment: Equipment, nextWeapon = "", nextArmor = ""): void {
    const weaponKind = nextWeapon || (equipment.weapon === "weapon-thunder-blade" ? "thunder" : equipment.weapon === "weapon-steel-greatsword" ? "greatsword" : "sword");
    const armorKind = nextArmor || (equipment.armor === "armor-starlight-cape" ? "cape" : equipment.armor === "armor-guardian-plate" ? "plate" : "");
    if (weaponKind !== weaponLook) {
      if (weapon) {
        figure.arms[1].remove(weapon);
        weapon = null;
      }
      weaponLook = weaponKind;
      const mesh = buildGearWeapon(weaponKind as "sword" | "greatsword" | "thunder");
      mesh.position.set(0, -0.34, 0.03);
      mesh.rotation.x = 1.42;
      mesh.rotation.z = -0.3;
      mesh.visible = weaponKind !== "sword";
      figure.arms[1].add(mesh);
      weapon = mesh;
    }
    if (armorKind !== armorLook) {
      if (armor) {
        figure.body.remove(armor);
        armor = null;
      }
      armorLook = armorKind;
      if (armorKind) {
        armor = buildArmorOverlay(armorKind as "plate" | "cape");
        figure.body.add(armor);
      }
    }
  }

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 40);
  camera.position.set(0, 1.35, 4.2);
  camera.lookAt(0, 0.95, 0);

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
      currentParts = next;
      clearGear();
      scene.remove(figure.root);
      figure = buildAvatarFigure(currentParts, false);
      figure.root.position.y = 0.02;
      scene.add(figure.root);
      weaponLook = "";
      armorLook = "";
    },
    setEquipment,
    dispose(): void {
      cancelAnimationFrame(raf);
      clearGear();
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
