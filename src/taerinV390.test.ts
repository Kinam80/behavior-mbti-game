/**
 * ⚡ v3.9.0 — 폰 3D·통신 최적화 + VRM 3건(발·그립·깜빡임) 이 다시 깨지지 않는지 소스 원문으로 확인.
 *
 * 실기 픽셀·프레임 검사는 `scripts/live_check_v390.py`(390×844 라이브)가 맡습니다.
 */

import { describe, expect, it } from "vitest";
import worldRaw from "./lib/taerinWorld.ts?raw";
import home3dRaw from "./lib/taerinHome3D.ts?raw";
import interior3dRaw from "./lib/taerinInterior3D.ts?raw";
import lake3dRaw from "./lib/taerinLake3D.ts?raw";
import field3dRaw from "./lib/taerinField3D.ts?raw";
import previewRaw from "./lib/taerinGearPreview.ts?raw";
import vrmRaw from "./lib/taerinVrm.ts?raw";
import perfRaw from "./lib/taerinPerf.ts?raw";
import world3dRaw from "./components/TaerinWorld3D.tsx?raw";
import roomRaw from "./lib/useTaerinWorldRoom.ts?raw";

/** 3D 화면들 — 모두 같은 pixelRatio 상한(scenePixelRatio)을 써야 합니다. */
const SCENES: [string, string][] = [
  ["마을", worldRaw],
  ["내 집", home3dRaw],
  ["건물 안", interior3dRaw],
  ["낚시터", lake3dRaw],
  ["외곽 필드", field3dRaw],
  ["아바타 미리보기", previewRaw],
];

describe("⚡ v3.9.0 — 폰 3D 화질 상한", () => {
  it("모든 3D 화면이 scenePixelRatio(폰 1.5 · PC 1.75)를 쓴다", () => {
    for (const [name, source] of SCENES) {
      expect(source, name).toContain("scenePixelRatio(");
    }
  });

  it("예전의 1.75 하드코딩이 남아 있지 않다", () => {
    for (const [name, source] of SCENES) {
      expect(source, name).not.toContain("Math.min(window.devicePixelRatio || 1, 1.75)");
    }
  });

  it("폰에서는 안티에일리어싱(MSAA)을 끈다", () => {
    expect(worldRaw).toContain("antialias: !mobile");
    expect(home3dRaw).toContain("antialias: !mobile");
    expect(field3dRaw).toContain("antialias: !mobile");
  });

  it("프레임이 계속 느리면 스스로 화질을 낮추는 감시자를 쓴다", () => {
    expect(worldRaw).toContain("createQualityWatch(");
    expect(perfRaw).toContain("export function createQualityWatch(");
  });
});

describe("🪟 v3.9.0 — 모달·가려진 탭 프레임 절전", () => {
  it("모달이 덮였거나 탭이 숨겨지면 프레임을 건너뛴다", () => {
    expect(world3dRaw).toContain("shouldSkipFrame(");
    expect(world3dRaw).toContain("overlayOpenRef.current = anyWindowOpen");
  });
});

describe("📡 v3.9.0 — 통신 폴링 다이어트", () => {
  it("마을·채팅·친구 폴링이 공용 루프(가려지면 쉼)를 쓴다", () => {
    const uses = world3dRaw.split("startPollLoop(").length - 1;
    expect(uses).toBeGreaterThanOrEqual(4); // 공용 웨이브 · 채팅 · 친구 · 하트
    expect(roomRaw).toContain("startPollLoop(");
  });

  it("429 는 에러로 멈추지 않고 간격을 늘리며 안내한다", () => {
    expect(perfRaw).toContain("onRateLimit");
    expect(perfRaw).toContain("statusOf(error) === 429");
    expect(roomRaw).toContain("caught.status === 429");
  });
});

describe("🧍 v3.9.0 — VRM 제보 3건", () => {
  it("발바닥을 실제(스킨 적용) 경계로 재서 y=0 에 맞춘다", () => {
    expect(vrmRaw).toContain("measureSkinnedBounds(");
    expect(vrmRaw).toContain("VRM_FOOT_CLEARANCE");
    expect(vrmRaw).toContain("model.position.y = -footDrop");
  });

  it("VRM 을 쓰면 처음부터 인형 몸을 감춘다(로드 실패에만 fallback)", () => {
    for (const [name, source] of [
      ["마을", worldRaw],
      ["내 집", home3dRaw],
      ["건물 안", interior3dRaw],
      ["낚시터", lake3dRaw],
      ["미리보기", previewRaw],
    ] as [string, string][]) {
      expect(source, name).toContain("onFail");
    }
    expect(worldRaw).toContain("figure.body.visible = false;\n    vrm = mountVrmAvatar");
    expect(previewRaw).toContain("figure.body.visible = !options.vrm");
  });

  it("손에 쥐는 소품(사냥터 무기·낚싯대)은 손 뼈 월드 회전으로 정방향을 잡는다", () => {
    /* 🏰 v3.15.0 — 마을에서는 무기를 들지 않으므로(`syncVrmWeapon` 삭제) 검사 대상에서 마을을 뺐습니다.
       사냥터 방·아바타 미리보기·낚시는 그대로 `aimInHand` 로 정방향을 잡습니다. */
    expect(vrmRaw).toContain("export function aimInHand(");
    expect(worldRaw).not.toContain("function syncVrmWeapon(");
    expect(previewRaw).toContain("rig.aimInHand(mesh");
    expect(lake3dRaw).toContain("rig.aimInHand(rod");
  });

  it("VRM 을 앱 진입 때 미리 받아 두고, 템플릿을 복제해 쓴다", () => {
    expect(vrmRaw).toContain("export function preloadVrm(");
    expect(vrmRaw).toContain("cloneSkinned(");
    expect(vrmRaw).toContain("THREE.Cache.enabled = true");
  });
});
