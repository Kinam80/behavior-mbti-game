/**
 * 🧑‍🎨 아바타·장비 3D 미리보기 (v3.7.0 · v3.8.1 대개편).
 *
 * 아바타 화면에서 무기·갑옷을 고를 때, 손에 든 검과 몸에 걸친 갑옷이 **바로** 보이도록
 * 작은 스튜디오(둥근 발판 + 부드러운 조명)에서 천천히 도는 인형을 그립니다.
 *
 * ## 🐞 v3.8.1 — 아바타가 사라지던 원인과 규칙 (2026-12-14)
 *
 * 현상: `내 아바타` 에서 옷·머리·소품을 **한 번이라도 고르면** 무대에 남는 것이 없었습니다.
 *
 * 원인:
 * 1. `setParts()` 가 파츠가 바뀔 때마다 `figure.root` 를 **통째로 새로 만들어 갈아 끼웠습니다.**
 *    VRM 은 그 옛 `figure.root` **안에** 붙어 있었으므로, 갈아 끼우는 순간 씬에서 함께 사라졌고
 *    (성별이 바뀔 때만 다시 붙였습니다), 로폴리 인형 몸은 이미 감춘 뒤라 빈 무대만 남았습니다.
 * 2. VRM 을 붙이자마자(로드 전에) 로폴리 인형 몸을 감춰서, 12MB `.vrm` 이 오는 동안 **빈 화면**이었습니다.
 *    로드가 실패하면 그대로 영원히 비었습니다.
 * 3. 파츠를 바꾸면 손의 무기·몸의 갑옷도 지운 뒤 다시 붙이지 않았습니다.
 *
 * 규칙(다시 깨지 않게):
 * - 인형과 VRM 은 **흔들리지 않는 무대(`stage`) 하나**에 붙입니다. 파츠가 바뀌어도 무대는 그대로라
 *   VRM 이 씬에서 떨어져 나가지 않습니다.
 * - 로폴리 인형 몸은 **VRM 이 실제로 도착한 뒤에만** 감춥니다. 로딩 중·실패 시엔 인형이 그대로 보입니다.
 * - 파츠·성별·무기·갑옷이 바뀌면 `syncGear()` 가 지금 상태를 **한 번에** 다시 겁니다(지운 채 두지 않음).
 * - 이 파일은 화면이 사라지는지 검사할 수 있게 `window.__taerinGearPreview` 로 상태를 내보냅니다.
 */

import * as THREE from "three";
import { buildAvatarFigure, type Figure } from "./taerinWorldArt";
import { buildArmorOverlay, buildGearWeapon } from "./taerinDefense3D";
import type { AvatarParts } from "./taerinAvatar";
import type { Equipment } from "./taerinDefense";
import { REST_VALUES } from "./taerinPoses";
import { mountVrmAvatar, type VrmRig } from "./taerinVrm";
import type { VrmLookState } from "./taerinVrmLook";
import { isMobileLike, scenePixelRatio } from "./taerinPerf";

export interface GearPreview {
  frame: () => void;
  resize: (width: number, height: number) => void;
  setParts: (parts: AvatarParts) => void;
  setEquipment: (equipment: Equipment, weaponLook?: string, armorLook?: string) => void;
  /** 🎨 v3.9.6 — 꾸미기 스튜디오의 `↻ 자동 회전` / `↺ 회전 초기화` */
  setSpin: (on: boolean) => void;
  resetSpin: () => void;
  /** 🎨 v3.9.6 — 제자리에서 정면을 보게 고정(회전 초기화) */
  setStill: (on: boolean) => void;
  /** 🆕 v3.15.1 — 검사(E2E)용 **보는 각도 고정** — 0 = 정면, π = 뒤통수 */
  setYaw: (radians: number) => void;
  dispose: () => void;
}

/** 화면이 읽는 상태 — 검사(E2E)가 "아바타가 서 있는가"를 직접 물어봅니다. */
interface PreviewStatus {
  vrm: boolean;
  vrmReady: boolean;
  bodyVisible: boolean;
  weapon: string;
  armor: string;
  parts: AvatarParts;
  /** 🞞 v3.9.0 — 검날이 향하는 월드 방향(역수 그립 검사). 위(+y)여야 정상 */
  weaponAim: { x: number; y: number; z: number } | null;
  /** 🞞 v3.9.0 — VRM 발 경계(바닥에 닿는지) */
  foot: { minY: number; height: number } | null;
  /** v3.9.0 — 모델이 보는 방향(월드 XZ). 미리보기는 카메라(+Z) 쪽을 봐야 정면 */
  facing: { x: number; z: number } | null;
  /** 🎨 v3.9.1 — 실제로 입힌 꾸미기(머리색·옷·소품). 옷·머리를 눌렀을 때 바뀌었는지 검사합니다. */
  look: VrmLookState | null;
  /** 🆕 v3.10.0 — 화질 설정(검사용) — antialias · pixelRatio · 캔버스/버퍼 크기 */
  quality: { antialias: boolean; pixelRatio: number; css: [number, number]; buffer: [number, number] };
  /** 🆕 v3.10.0 — 무기를 다는 화면인가(꾸미기 스튜디오는 false) */
  gear: boolean;
}

/** 인형에서 지오메트리·재질을 정리합니다(파츠를 갈아 끼울 때마다 쌓이지 않게). */
function disposeObject(root: THREE.Object3D): void {
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
    for (const entry of Array.isArray(material) ? material : material ? [material] : []) {
      const textured = entry as THREE.MeshStandardMaterial;
      /* 🐞 v3.9.7 — 옷 천 그림(`clothTexture`)은 **모든 화면이 함께 쓰는 공용** 텍스처입니다.
         여기서 지우면 마을·내 집·사냥터의 옷이 다음 프레임에 비거나 사라질 수 있어 건드리지 않습니다. */
      if (!textured.map?.userData?.shared) textured.map?.dispose();
      flattened(textured.normalMap)?.dispose();
      entry.dispose();
    }
  });
}

function flattened<T>(value: T | null | undefined): T | undefined {
  return value ?? undefined;
}

export function createGearPreview(
  canvas: HTMLCanvasElement,
  parts: AvatarParts,
  options: { vrm?: boolean; onFail?: () => void; onContextLost?: () => void; highQuality?: boolean; showGear?: boolean } = {},
): GearPreview {
  /* ⚡ v3.9.0 — 미리보기도 폰에서는 pixelRatio 상한을 두어 가볍게.
     🎨 v3.10.0 — 꾸미기 스튜디오(`highQuality`)는 **계단 없는 화질**이 먼저입니다:
       antialias 켜기 + pixelRatio min(devicePixelRatio, 2.5) + 캔버스 CSS 크기 = 버퍼 크기. */
  const mobile = isMobileLike();
  const highQuality = Boolean(options.highQuality);
  const showGear = options.showGear !== false;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: highQuality ? true : !mobile,
    alpha: true,
    powerPreference: "high-performance",
  });
  const devicePixelRatio = Math.min(window.devicePixelRatio || 1, 2.5);
  renderer.setPixelRatio(highQuality ? Math.max(2, devicePixelRatio) : scenePixelRatio(window.devicePixelRatio || 1, mobile));
  /* `false` — 캔버스의 **CSS 크기는 스타일시트가 정합니다**(100%). 버퍼만 CSS×pixelRatio 로 맞춥니다. */
  renderer.setSize(canvas.clientWidth || 320, canvas.clientHeight || 260, false);
  if (highQuality) canvas.style.imageRendering = "auto";

  const scene = new THREE.Scene();
  /* 🎨 v3.9.1 — 배경은 **투명**으로 둡니다. 뒤에 깔린 `AvatarBackdrop`(별빛·벚꽃·오로라 …)과
     화면이 고른 그라데이션이 그대로 보여야 [배경] 탭을 눌렀을 때 바로 바뀝니다. */
  scene.background = null;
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

  /* 🧍 흔들리지 않는 무대 — 파츠를 갈아 끼워도 이 그룹은 씬에 그대로 남습니다.
     인형·VRM 모두 이 무대에 붙으므로, 파츠가 바뀌어도 VRM 이 씬에서 떨어지지 않습니다. */
  const stage = new THREE.Group();
  stage.position.y = 0.02;
  scene.add(stage);

  let currentParts = parts;
  let figure: Figure = buildAvatarFigure(currentParts, false);
  stage.add(figure.root);

  /* ---------------- 무기·갑옷 ---------------- */
  let weapon: THREE.Group | null = null;
  let armor: THREE.Group | null = null;
  let weaponLook = "";
  let armorLook = "";
  let lastEquipment: Equipment = { weapon: null, armor: null, bonus: { atk: 0, guard: 0, dark: 0, contribution: 0 } };

  /* ---------------- VRM ---------------- */
  let rig: VrmRig | null = null;
  let rigReady = false;
  /** 🞞 v3.9.0 — VRM 로드가 실패했으면 인형을 fallback 으로 보여 줍니다 */
  let rigFailed = false;
  /** 미리보기에서 VRM 이 정면을 보도록 돌리는 각도
   *  🞞 v3.9.0 — VRM 모델을 인형과 같은 +Z 정면으로 맞췄으므로(previewSpin 이 π 였던 시절과 달리)
   *  카메라(+Z) 쪽을 그대로 보면 됩니다 — 0. */
  const previewSpin = 0;

  const handHolder = (): THREE.Object3D => rig?.rightHand() ?? figure.arms[1];
  const bodyHolder = (): THREE.Object3D => rig?.chest() ?? figure.body;

  function clearGear(): void {
    if (weapon) {
      weapon.parent?.remove(weapon);
      disposeObject(weapon);
      weapon = null;
    }
    if (armor) {
      armor.parent?.remove(armor);
      disposeObject(armor);
      armor = null;
    }
  }

  /** 지금 상태(무기·갑옷)를 손·몸에 **다시** 겁니다 — 지운 채로 두지 않습니다. */
  function syncGear(): void {
    clearGear();
    /* 🎨 v3.10.0 — 꾸미기 스튜디오는 **무기·갑옷을 달지 않습니다**.
       (제보 `6829`~`6831`: 등 뒤의 거대한 칼이 얼굴과 옷을 가렸습니다. 마을·사냥터는 그대로입니다.) */
    if (!showGear) {
      weaponLook = "";
      armorLook = "";
      return;
    }
    const equipment = lastEquipment;
    const weaponKind =
      weaponLook ||
      (equipment.weapon === "weapon-thunder-blade"
        ? "thunder"
        : equipment.weapon === "weapon-steel-greatsword"
          ? "greatsword"
          : "sword");
    const armorKind =
      armorLook ||
      (equipment.armor === "armor-starlight-cape"
        ? "cape"
        : equipment.armor === "armor-guardian-plate"
          ? "plate"
          : "");
    weaponLook = weaponKind;
    armorLook = armorKind;

    const mesh = buildGearWeapon(weaponKind as "sword" | "greatsword" | "thunder");
    const vrmHand = rigReady ? rig?.rightHand() ?? null : null;
    if (vrmHand && rig) {
      // 🞞 v3.9.0 — VRM 손 — 손뼈의 **월드 회전**을 읽어 칼날이 위·앞을 향하게 쥡니다(역수 그립 금지).
      mesh.position.set(0, 0.02, 0.02);
      mesh.scale.setScalar(0.9 / Math.max(0.001, rig.scale()));
      rig.aimInHand(mesh, new THREE.Vector3(0, 1, 0.34));
    } else {
      mesh.position.set(0, -0.34, 0.03);
      mesh.rotation.x = 1.42;
      mesh.rotation.z = -0.3;
    }
    mesh.visible = weaponKind !== "sword";
    handHolder().add(mesh);
    weapon = mesh;

    if (armorKind) {
      armor = buildArmorOverlay(armorKind as "plate" | "cape");
      if (rigReady && rig?.chest()) armor.scale.setScalar(1 / Math.max(0.001, rig.scale()));
      bodyHolder().add(armor);
    }
  }

  function setEquipment(equipment: Equipment, nextWeapon = "", nextArmor = ""): void {
    lastEquipment = equipment;
    weaponLook = nextWeapon;
    armorLook = nextArmor;
    syncGear();
  }

  /** VRM 을 무대 위에 답니다 — v3.9.0 부터는 미리 받은 템플릿을 복제해 ** 바로** 세웁니다. */
  function mountRig(gender: "girl" | "boy"): void {
    rigReady = false;
    rigFailed = false;
    // 🞞 v3.9.0 — VRM 을 쓰면 인형은 처음부터 감춥니다(로드 전 인형이 번쩍이지 않게).
    figure.body.visible = !options.vrm;
    rig = mountVrmAvatar({
      parent: stage,
      gender,
      delayMs: 0,
      spin: previewSpin,
      /* 🎨 v3.9.1 — 미리보기는 화면이 들고 있는 draft 파츠(저장 전 조합)를 그대로 입습니다. */
      parts: currentParts,
      onReady: () => {
        rigReady = true;
        // 🧍 VRM 이 실제로 도착한 뒤에만 인형 몸을 감춥니다(로딩 중 빈 화면 금지).
        figure.body.visible = false;
        rig?.applyLook(currentParts);
        // 손·몸이 VRM 뼈로 바뀌었으니 무기·갑옷을 그 자리에 다시 겁니다.
        syncGear();
      },
      onFail: () => {
        // 로드 실패 — 인형이 그대로 서 있어 화면이 비지 않습니다.
        rigReady = false;
        rigFailed = true;
        figure.body.visible = true;
        syncGear();
      },
    });
  }

  if (options.vrm) mountRig(currentParts.gender === "boy" ? "boy" : "girl");

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 40);
  if (options.vrm) {
    // VRM 한 사람이 화면을 채우도록 조금 더 가까이 — 머리부터 발끝까지.
    // 🐞 v3.8.1 — 시선을 살짝 낮춰(0.95 → 0.88) 발끝이 아래 이름표에 가리지 않게 합니다.
    camera.position.set(0, 1.25, 3.05);
    camera.lookAt(0, 0.88, 0);
  } else {
    camera.position.set(0, 1.35, 4.2);
    camera.lookAt(0, 0.95, 0);
  }

  let yaw = -0.4;
  let raf = 0;
  let last = performance.now();
  let alive = true;
  /** 🎨 v3.9.6 — 스튜디오의 자동 회전 스위치 */
  let spinning = false;
  /** 🎨 v3.9.6 — ↺ 회전 초기화: 흔들리지 않고 정면에 섭니다 */
  let still = false;
  /** 🆕 v3.15.1 — 검사용 고정 각도(null 이면 평소대로) */
  let fixedYaw: number | null = null;

  /** 🐞 WebGL 컨텍스트를 잃으면 화면이 통째로 비므로, 화면(React)에 알려 2D 그림으로 넘깁니다. */
  const onContextLost = (event: Event): void => {
    event.preventDefault();
    /* 🆕 v3.10.0 — 화면이 먼저 **한 번 다시 만들기**를 시도하고, 그것도 안 되면 2D 로 넘깁니다. */
    if (options.onContextLost) options.onContextLost();
    else options.onFail?.();
  };
  canvas.addEventListener("webglcontextlost", onContextLost);

  function frame(): void {
    if (!alive) return;
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    yaw += dt * (spinning ? 1.15 : 0.45);
    if (fixedYaw !== null) {
      /* 검사용 고정 각도 — 정면(0) · 옆(π/2) · 뒤(π) */
      stage.rotation.y = fixedYaw;
    } else if (still) {
      /* 회전 초기화 — 정면에서 멈춥니다 */
      stage.rotation.y = 0;
    } else if (spinning) {
      /* 천천히 한 바퀴 — 옷의 앞·뒤·옆을 다 볼 수 있게 */
      stage.rotation.y = yaw;
    } else {
      stage.rotation.y = Math.sin(yaw) * 0.75;
    }
    figure.body.position.y = Math.sin(now / 900) * 0.012;
    rig?.update({ swing: 0, walking: false, idle: now / 1000, pose: REST_VALUES, poseWeight: 0 });
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  /* 검사(E2E)용 상태 — 화면이 "아바타가 서 있는지" 직접 물어볼 수 있게 */
  const status = (): PreviewStatus => {
    let weaponAim: { x: number; y: number; z: number } | null = null;
    if (weapon) {
      const world = new THREE.Quaternion();
      weapon.getWorldQuaternion(world);
      const dir = new THREE.Vector3(0, 1, 0).applyQuaternion(world).normalize();
      weaponAim = { x: Number(dir.x.toFixed(3)), y: Number(dir.y.toFixed(3)), z: Number(dir.z.toFixed(3)) };
    }
    const foot = rig?.foot();
    return {
      vrm: Boolean(options.vrm),
      vrmReady: rigReady,
      bodyVisible: figure.body.visible,
      weapon: weaponLook,
      armor: armorLook,
      parts: currentParts,
      weaponAim,
      foot: foot ? { minY: foot.minY, height: foot.height } : null,
      facing: rig?.facing() ?? null,
      look: rig?.look() ?? null,
      quality: {
        antialias: highQuality,
        pixelRatio: renderer.getPixelRatio(),
        css: [Math.round(canvas.clientWidth), Math.round(canvas.clientHeight)],
        buffer: [Math.round(renderer.domElement.width), Math.round(renderer.domElement.height)],
      },
      gear: showGear,
    };
  };
  (window as unknown as { __taerinGearPreview?: () => PreviewStatus }).__taerinGearPreview = status;
  /* 🆕 v3.15.1 — 검사(E2E)가 **앞·뒤를 같은 각도로** 찍을 수 있게 보는 각도를 고정합니다. */
  const setView = (radians: number): void => {
    spinning = false;
    still = true;
    fixedYaw = radians;
    stage.rotation.y = radians;
  };
  (window as unknown as { __taerinPreviewYaw?: (radians: number) => void }).__taerinPreviewYaw = setView;

  return {
    frame: () => undefined,
    setSpin(on: boolean): void {
      fixedYaw = null;
      spinning = on;
      still = false;
      if (!on) yaw = 0;
    },
    setStill(on: boolean): void {
      fixedYaw = null;
      still = on;
      if (on) {
        spinning = false;
        yaw = 0;
        stage.rotation.y = 0;
      }
    },
    resetSpin(): void {
      fixedYaw = null;
      spinning = false;
      still = true;
      yaw = 0;
      stage.rotation.y = 0;
    },
    setYaw(radians: number): void {
      spinning = false;
      still = true;
      yaw = 0;
      fixedYaw = radians;
      stage.rotation.y = radians;
    },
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

      /* 🐞 v3.8.1 — 무대는 그대로 두고 **인형만** 갈아 끼웁니다.
         (예전에는 figure.root 를 통째로 바꿔, 그 안에 붙어 있던 VRM 이 씬에서 사라졌습니다.) */
      clearGear();
      stage.remove(figure.root);
      disposeObject(figure.root);
      figure = buildAvatarFigure(currentParts, false);
      // 🞞 v3.9.0 — VRM 을 쓰는 중이면 인형은 안 보입니다(실패했을 때만 fallback).
      figure.body.visible = !options.vrm || rigFailed;
      stage.add(figure.root);

      if (options.vrm && genderChanged) {
        // 성별이 바뀌면 그 성별의 VRM 으로 — 새 VRM 이 도착할 때까지 인형이 보입니다.
        rig?.dispose();
        rig = null;
        mountRig(currentParts.gender === "boy" ? "boy" : "girl");
      } else {
        // 같은 VRM 이 그대로 서 있으니, 무기·갑옷만 새 손·몸에 다시 겁니다.
        /* 🎨 v3.9.1 — 그리고 **머리색·옷·소품을 즉시 다시 입힙니다**(탭을 옮겨 다니는 동안 실시간). */
        rig?.applyLook(currentParts);
        syncGear();
      }
    },
    setEquipment,
    dispose(): void {
      alive = false;
      cancelAnimationFrame(raf);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      const globals = window as unknown as { __taerinGearPreview?: () => PreviewStatus; __taerinPreviewYaw?: (radians: number) => void };
      if (globals.__taerinGearPreview === status) delete globals.__taerinGearPreview;
      if (globals.__taerinPreviewYaw === setView) delete globals.__taerinPreviewYaw;
      clearGear();
      rig?.dispose();
      rig = null;
      scene.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
        for (const entry of Array.isArray(material) ? material : material ? [material] : []) {
          const textured = entry as THREE.MeshStandardMaterial;
          /* 🐞 v3.9.7 — 옷 천 그림 등 **공용 텍스처는 지우지 않습니다**(다른 화면이 같은 것을 씁니다). */
          if (!textured.map?.userData?.shared) textured.map?.dispose();
          flattened(textured.normalMap)?.dispose();
          entry.dispose();
        }
      });
      /* 🐞 v3.8.1 — 컨텍스트를 반납합니다. 예전에는 dispose 만 해서, 탭을 오갈수록
         WebGL 컨텍스트가 쌓여 브라우저가 오래된 것부터 끊었습니다(그 창이 빈 캔버스가 됨). */
      renderer.forceContextLoss();
      renderer.dispose();
    },
  };
}
