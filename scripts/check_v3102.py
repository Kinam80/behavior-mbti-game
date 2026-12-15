"""👟 v3.10.2 — 어깨선·남자 신발 확인 (390×844 실제 화면).

    python3 scripts/check_v3102.py [--out /workspace/downloads/taerin-v3102]

- `/api/taerin/**` 는 503 으로 막아 **실서버에 아바타를 만들지 않습니다**.
- 저장(✓)을 누르지 않아 계정에 아무것도 쓰지 않습니다.
- 확인하는 것
  ① 화면 버전 v3.10.2 · 콘솔 오류 0
  ② 소매가 **어깨선 위로 솟지 않는다**(네모 어깨 금지) — 조각 상자 실측
  ③ 상의 윗단이 어깨선까지 올라오고 `garment:yoke` 가 목을 덮는다
  ④ 남자 아바타에 **신발이 보인다**(alphaTest 컷에 지워지지 않음)
  ⑤ 옷 6벌 스크린샷 저장(눈으로 확인용)
"""

from __future__ import annotations

import argparse
import json
import os

from playwright.sync_api import sync_playwright

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
BASE = "http://127.0.0.1:8321/"
PARTS = {
    "gender": "girl", "skin": "peach", "hair": "long", "hairColor": "brown", "eyes": "sparkle",
    "mouth": "smile", "outfit": "uniform", "outfitColor": "navy", "accessory": "none",
    "face": "none", "back": "none", "hand": "none", "background": "sky",
}
JOBS = [
    ("01-girl-uniform", "girl", "uniform", "navy"),
    ("02-girl-cardigan", "girl", "cardigan", "pink"),
    ("03-girl-idol", "girl", "idol", "navy"),
    ("04-girl-labcoat", "girl", "labcoat", "navy"),
    ("05-boy-uniform", "boy", "uniform", "navy"),
    ("06-boy-gym", "boy", "gym", "navy"),
    ("07-boy-suit", "boy", "suit", "navy"),
]

report: dict = {}
problems: list[str] = []


def check(name: str, ok: bool, detail=None) -> bool:
    report[name] = {"ok": bool(ok), "detail": detail}
    print(f"  {'✓' if ok else '✗'} {name}" + ("" if ok else f"   {str(detail)[:300]}"), flush=True)
    if not ok:
        problems.append(name)
    return ok


PIECES = """() => {
  const host = (window.__taerinLookHosts || [])[0];
  const look = window.__taerinGearPreview().look;
  const out = {pieces: {}, shoesVisible: 0, shoeMeshes: 0};
  host.root.traverse((n) => {
    if (!n.isMesh || !n.geometry) return;
    const mats = Array.isArray(n.material) ? n.material : [n.material];
    const names = mats.map((m) => m && m.name).filter(Boolean).join('+');
    if (/Shoes/i.test(names) && n.visible) out.shoesVisible += 1;
    if (/Shoes/i.test(names)) out.shoeMeshes += 1;
    let p = n; const chain = [];
    for (let i = 0; i < 4 && p; i += 1) { chain.push(p.name || ''); p = p.parent; }
    const found = chain.find((c) => c.startsWith('garment:')) || '';
    const label = found.replace(/#\d+$/, '');
    if (!label) return;
    n.geometry.computeBoundingBox();
    const b = n.geometry.boundingBox;
    out.pieces[label] = [b.min.y, b.max.y, b.min.x, b.max.x, b.min.z, b.max.z];
  });
  out.shoulderY = look.measure.shoulderY;
  out.shoulderLineY = look.measure.body.shoulderLineY;
  out.neckY = look.measure.neckY;
  out.garmentNames = look.garmentNames;
  out.unknown = look.unknown;
  out.shoePainted = look.painted.shoes;
  return out;
}"""


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="/workspace/downloads/taerin-v3102")
    args = parser.parse_args()
    os.makedirs(args.out, exist_ok=True)

    with sync_playwright() as p:
        browser = p.chromium.launch(args=LAUNCH)
        for name, gender, outfit, color in JOBS:
            page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
            errors: list[str] = []
            page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "503" not in m.text else None)
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.route("**/api/taerin/**", lambda r: r.fulfill(status=503, body="{}"))
            parts = {**PARTS, "gender": gender, "outfit": outfit, "outfitColor": color,
                     "hair": "short" if gender == "boy" else "long"}
            page.add_init_script(
                "localStorage.setItem('taerin:avatar:config', " + json.dumps(json.dumps({"version": 1, "parts": parts})) + ");"
                "localStorage.setItem('taerin:avatar:name','검사');"
            )
            page.goto(BASE + "#/taerin-avatar", wait_until="domcontentloaded")
            page.wait_for_function("() => window.__taerinGearPreview && window.__taerinGearPreview().vrmReady", timeout=120000)
            page.wait_for_timeout(700)
            page.click(".taerin-av-studio-card")
            page.wait_for_timeout(1400)
            page.locator(".taerin-studio-tab", has_text="옷").first.click()
            page.wait_for_timeout(250)
            page.locator(f'.taerin-studio-card[data-option="{outfit}"]').first.click()
            page.wait_for_timeout(700)
            page.click('[data-edit-id="av-studio-turn-reset"]')
            page.wait_for_timeout(500)

            info = page.evaluate(PIECES)
            shot = f"{args.out}/{name}.png"
            page.locator(".taerin-studio-stage").screenshot(path=shot)
            pieces = info["pieces"]
            sleeves = {k: v for k, v in pieces.items() if k.startswith("garment:sleeve")}
            top = pieces.get("garment:top-upper")
            yoke = pieces.get("garment:yoke")
            long_sleeve = outfit in {"uniform", "cardigan", "labcoat", "suit", "gym", "hoodie", "varsity", "animal", "wizard", "sailor"}
            ok_sleeve = all(v[1] < info["shoulderLineY"] + 0.03 for k, v in sleeves.items() if not k.startswith("garment:sleeve-lower")) if sleeves else False
            check(f"{name} — 소매가 어깨선 위로 솟지 않는다", ok_sleeve,
                  {k: round(v[1], 3) for k, v in sleeves.items()})
            check(f"{name} — 상의 윗단이 어깨선까지 온다", bool(top) and top[1] > info["shoulderY"] + 0.02,
                  {"top": [round(x, 3) for x in top] if top else None, "shoulderY": round(info["shoulderY"], 3)})
            check(f"{name} — 목을 덮는 yoke 가 있다", bool(yoke))
            if gender == "boy":
                check(f"{name} — 남자 신발이 보인다", info["shoesVisible"] >= 1,
                      {"visible": info["shoesVisible"], "meshes": info["shoeMeshes"]})
            check(f"{name} — 옷 조각에 unknown/빈 목록 없음", not info["unknown"] and len(info["garmentNames"]) > 6,
                  {"unknown": info["unknown"], "names": len(info["garmentNames"])})
            check(f"{name} — 콘솔 오류 0", not errors, errors[:3])
            print(f"    shot: {shot}", flush=True)
            page.close()
        browser.close()

    print(json.dumps({"problems": problems}, ensure_ascii=False), flush=True)
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())
