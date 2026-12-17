/**
 * 🎨 v3.9.1 — VRM 실시간 꾸미기(미리보기 → 적용하기) · 사냥터 VRM · 걷기 팔 스윙 검사.
 *
 * 실기 픽셀 검사는 `scripts/check_v391.py`(390×844) · `scripts/live_check_v391.py`(라이브)가 맡습니다.
 * 여기서는 **다시 깨지면 안 되는 규칙**을 소스·수학으로 확인합니다.
 */

import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { armSwingAngles, lateralRotation } from "./lib/taerinVrm";
import vrmRaw from "./lib/taerinVrm.ts?raw";
import lookRaw from "./lib/taerinVrmLook.ts?raw";
import previewRaw from "./lib/taerinGearPreview.ts?raw";
import avatarScreenRaw from "./components/TaerinAvatar.tsx?raw";
import field3dRaw from "./lib/taerinField3D.ts?raw";
import fieldScreenRaw from "./components/TaerinField.tsx?raw";
import worldRaw from "./lib/taerinWorld.ts?raw";
import { TAERIN_VERSION } from "./lib/taerinVersion";

describe("🎨 v3.9.1 — VRM 재질 이름으로 머리·옷 색을 바꾼다", () => {
  it("`.vrm` 의 실제 머티리얼 이름(HAIR · Tops · Bottoms · Shoes)으로 찾는다", () => {
    for (const name of ["HAIR", "Tops", "Bottoms", "Shoes"]) {
      expect(lookRaw).toContain(name);
    }
    // 모델마다 기본 틴트가 달라도 같은 색이 되도록 원래 색을 나눠 곱한다
    expect(lookRaw).toContain("material.color?.set(");
    expect(lookRaw).toContain("VrmLookMaterial");
  });

  it("옷 스타일마다 천(그림)과 재질감을 선언한 명세표가 있다 — OUTFIT_SPECS", () => {
    for (const style of ["sailor", "hoodie", "coat", "dress", "gym", "denim", "cardigan", "hanbok", "princess"]) {
      expect(lookRaw).toContain(`${style}: {`);
    }
    // 👕 v3.9.6 — 옷은 명세표(OUTFIT_SPECS) 한 곳에서만 정의합니다
    expect(lookRaw).toContain("OUTFIT_SPECS");
    expect(lookRaw).toContain("clothOf(");
  });

  it("소품은 실제 뼈(머리·등·손)에 붙이고, 뼈 축이 달라도 모델 축으로 맞춘다", () => {
    // 👒 v3.9.6 — 소품도 PROP_SPECS 한 곳에서 "어느 뼈에 붙일지"만 선언합니다
    expect(lookRaw).toContain("PROP_SPECS");
    expect(lookRaw).toContain('bone: "head"');
    /* 🎨 v3.10.0 — 등 소품(날개·책가방)은 **가슴뼈**에 답니다(허리보다 어깨에 가깝게) */
    expect(lookRaw).toContain('bone: "chest"');
    expect(lookRaw).toContain('bone: "rightHand"');
    expect(lookRaw).toContain('frameAt(host.model, host.bones[name], origin)');
    /* 🐞 v3.10.1 — 분해(decompose) 대신 **행렬을 그대로**: VRM 뼈 사슬의 기울임(shear)을 살립니다 */
    expect(lookRaw).toContain("group.matrix.copy(local)");
  });

  it("붙이기 전에 지난 장식을 먼저 떼고 잰다(장식이 머리 위로 날아가지 않게)", () => {
    const clearAt = lookRaw.indexOf("clearDecor(host);");
    const measureAt = lookRaw.indexOf("const measure = measureModel(host);");
    expect(clearAt).toBeGreaterThan(-1);
    expect(measureAt).toBeGreaterThan(clearAt);
  });
});

describe("🎨 v3.9.1 — 미리보기는 draft, 저장은 [✅ 적용하기]", () => {
  it("파츠를 누르면 draft 만 바뀐다(누르는 즉시 저장하지 않는다)", () => {
    expect(avatarScreenRaw).toContain("const [draft, setDraft] = useState<AvatarParts>");
    expect(avatarScreenRaw).toContain("const update = useCallback((slot: AvatarSlot, value: string) => {\n    setDraft(");
    // 예전처럼 클릭 즉시 storeAvatar 하지 않는다
    expect(avatarScreenRaw).not.toContain("const next: AvatarConfig = { version: 1, parts: { ...current.parts, [slot]: value } };");
  });

  it("[✅ 적용하기] 가 기기 저장 + 모든 VRM 즉시 반영 + 서버 저장을 맡는다", () => {
    expect(avatarScreenRaw).toContain("const handleApply");
    expect(avatarScreenRaw).toContain("storeAvatar(next);");
    expect(avatarScreenRaw).toContain("broadcastVrmLook(next.parts);");
    expect(avatarScreenRaw).toContain("saveAvatarToServer({ nickname, key, config: next, adminKey })");
    expect(avatarScreenRaw).toContain("taerin-av-toast");
  });

  it("[↩️ 되돌리기] 는 마지막으로 적용한 모습으로 되돌린다", () => {
    expect(avatarScreenRaw).toContain("const handleRevert");
    expect(avatarScreenRaw).toContain("setDraft(config.parts);");
    expect(avatarScreenRaw).toContain("taerin-av-savebar");
  });

  it("미리보기 캔버스는 투명 배경 — 뒤의 배경(AvatarBackdrop)이 그대로 보인다", () => {
    expect(previewRaw).toContain("scene.background = null;");
    expect(avatarScreenRaw).toContain('<AvatarBackdrop background={parts.background} className="taerin-av-backdrop" />');
  });
});

describe("🌲 v3.9.1 — 사냥터도 같은 VRM 한 사람", () => {
  it("필드 엔진이 VRM 을 붙이고, 실패했을 때만 인형을 보인다", () => {
    expect(field3dRaw).toContain("mountVrmAvatar({");
    expect(field3dRaw).toContain("figure.body.visible = false;");
    expect(field3dRaw).toContain("onFail");
    expect(field3dRaw).toContain("vrmState");
  });

  it("손 도구를 VRM 손에 쥐고 방향을 월드 기준으로 맞춘다", () => {
    expect(field3dRaw).toContain("syncVrmTool");
    /* ⚔️ v3.14.0 — 칼 방향은 `weaponAim`(몸 밖·앞 대각선)이 정하고, 손뼈에 그 방향으로 쥐여 줍니다. */
    expect(field3dRaw).toContain("aimInHand(vrmTool, hand, new THREE.Vector3(aim.x, aim.y, aim.z))");
    expect(field3dRaw).toContain("actionPose");
  });

  it("사냥터 화면이 기기 설정(VRM 켜짐)을 넘긴다", () => {
    expect(fieldScreenRaw).toContain("vrm: readVrmEnabled()");
    expect(field3dRaw).toContain("options.vrm ?? readVrmEnabled()");
  });
});

describe("🞞 v3.9.1 — 걷기 팔 스윙은 몸의 좌우축 기준", () => {
  it("왼팔과 오른팔이 반대 방향으로 흔들린다", () => {
    const forward = armSwingAngles(0.4);
    expect(forward.right).toBeGreaterThan(0);
    expect(forward.left).toBeLessThan(0);
    expect(forward.left + forward.right).toBeCloseTo(0, 6);
  });

  it("좌우축 회전은 팔을 비틀지 않고 앞뒤로 움직인다(손의 z 가 앞뒤로 간다)", () => {
    // 팔을 내린 상태의 손 방향 = 아래(-Y). 좌우축(X)으로 +0.3 rad 돌리면 앞(-Z)으로 간다
    const axis = new THREE.Vector3(1, 0, 0);
    const down = new THREE.Vector3(0, -1, 0);
    const forwardHand = down.clone().applyQuaternion(lateralRotation(0.3, axis));
    const backwardHand = down.clone().applyQuaternion(lateralRotation(-0.3, axis));
    expect(forwardHand.z).toBeLessThan(-0.2); // 앞
    expect(backwardHand.z).toBeGreaterThan(0.2); // 뒤
    // 예전 방식(팔 로컬 X축 비틀림)이었다면 z 가 거의 0 이었습니다
    expect(Math.abs(forwardHand.y)).toBeGreaterThan(0.9);
  });

  it("걷기 코드가 두 어깨를 반대 각도로 돌린다", () => {
    /* 🚶 v3.16.1 — 걷기 각도는 `taerinGait.gaitPose()` 가 만들고, 두 어깨는 **반대 각도**로 돌립니다. */
    const left = vrmRaw.indexOf('spinWorld("leftUpperArm", side, gait.armL');
    const right = vrmRaw.indexOf('spinWorld("rightUpperArm", side, gait.armR');
    expect(left).toBeGreaterThan(-1);
    expect(right).toBeGreaterThan(-1);
    expect(vrmRaw).toContain("function spinWorld(");
    expect(vrmRaw).toContain("function lateral(");
    // 예전의 로컬 X축 스윙은 남아 있지 않다
    expect(vrmRaw).not.toContain('set("leftUpperArm", armSwing, 0, -0.04);');
  });

  it("마을이 손 좌표를 검사에 내어 준다", () => {
    expect(worldRaw).toContain("vrmHands: () => vrm?.hands()");
    expect(vrmRaw).toContain("hands: () => avatar?.hands()");
  });
});

describe("🏷️ v3.9.1 — 버전", () => {
  it("화면 버전 배지는 v3.9.1 이후로 이어진다", () => {
    expect(TAERIN_VERSION.match(/^v(\d+)\.(\d+)\.(\d+)$/)).toBeTruthy();
    const [major, minor, patch] = TAERIN_VERSION.slice(1).split(".").map(Number);
    expect([major, minor, patch][0]).toBeGreaterThanOrEqual(3);
    expect(major * 10000 + minor * 100 + patch).toBeGreaterThanOrEqual(30901);
  });
});
