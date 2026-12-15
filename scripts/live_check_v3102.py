"""👟 v3.10.2 라이브 확인 — https://mbti.hancum.com/ 에 배포된 화면을 **읽기만** 합니다.

    python3 scripts/live_check_v3102.py [--out /workspace/downloads/taerin-v3102-live]

- 아바타를 저장하지 않습니다(✓·[✅ 적용하기]를 누르지 않음). 서버에 아바타를 만들지 않습니다.
- 배포 번들에 v3.10.2 가 들어갔는지 · 어깨 캡(소매가 어깨선 위로 솟지 않음) · `garment:yoke` ·
  남자 아바타 **신발** · 콘솔 오류 0.
"""

from __future__ import annotations

import argparse
import json
import os

from playwright.sync_api import sync_playwright

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
BASE = "https://mbti.hancum.com/"
PARTS = {
    "gender": "girl", "skin": "peach", "hair": "long", "hairColor": "brown", "eyes": "sparkle",
    "mouth": "smile", "outfit": "uniform", "outfitColor": "navy", "accessory": "none",
    "face": "none", "back": "none", "hand": "none", "background": "sky",
}
report: dict = {}
problems: list[str] = []


def check(name: str, ok: bool, detail=None) -> bool:
    report[name] = {"ok": bool(ok), "detail": detail}
    print(f"  {'✓' if ok else '✗'} {name}" + ("" if ok else f"   {str(detail)[:300]}"), flush=True)
    if not ok:
        problems.append(name)
    return ok


INFO = """() => {
  const host = (window.__taerinLookHosts || [])[0];
  const look = window.__taerinGearPreview().look;
  const out = {pieces: {}, shoesVisible: 0, names: look.garmentNames, unknown: look.unknown,
               shoulderY: look.measure.shoulderY, shoulderLineY: look.measure.body.shoulderLineY,
               hiddenBase: look.hiddenBase};
  host.root.traverse((n) => {
    if (!n.isMesh || !n.geometry) return;
    const mats = Array.isArray(n.material) ? n.material : [n.material];
    const names = mats.map((m) => m && m.name).filter(Boolean).join('+');
    if (/Shoes/i.test(names) && n.visible) out.shoesVisible += 1;
    let p = n; const chain = [];
    for (let i = 0; i < 4 && p; i += 1) { chain.push(p.name || ''); p = p.parent; }
    const found = chain.find((c) => c.startsWith('garment:')) || '';
    const label = found.replace(/#\\d+$/, '');
    if (!label) return;
    n.geometry.computeBoundingBox();
    const b = n.geometry.boundingBox;
    out.pieces[label] = [b.min.y, b.max.y];
  });
  return out;
}"""


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="/workspace/downloads/taerin-v3102-live")
    args = parser.parse_args()
    os.makedirs(args.out, exist_ok=True)

    with sync_playwright() as p:
        browser = p.chromium.launch(args=LAUNCH)
        for gender in ("girl", "boy"):
            page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
            errors: list[str] = []
            page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: errors.append(str(e)))
            parts = {**PARTS, "gender": gender, "hair": "short" if gender == "boy" else "long", "outfit": "tee"}
            page.add_init_script(
                "localStorage.setItem('taerin:avatar:config', " + json.dumps(json.dumps({"version": 1, "parts": parts})) + ");"
                "localStorage.setItem('taerin:avatar:name','라이브검사');"
            )
            page.goto(f"{BASE}#/taerin-avatar", wait_until="domcontentloaded")
            page.wait_for_function("() => window.__taerinGearPreview && window.__taerinGearPreview().vrmReady", timeout=180000)
            page.wait_for_timeout(1000)
            page.click(".taerin-av-studio-card")
            page.wait_for_selector(".taerin-studio", timeout=30000)
            page.wait_for_timeout(800)
            page.locator(".taerin-studio-tab", has_text="옷").first.click()
            page.wait_for_timeout(250)
            page.locator('.taerin-studio-card[data-option="uniform"]').first.click()
            page.wait_for_timeout(700)
            page.click('[data-edit-id="av-studio-turn-reset"]')
            page.wait_for_timeout(600)
            page.locator(".taerin-studio-stage").screenshot(path=os.path.join(args.out, f"live-v3102-{gender}-uniform.png"))
            info = page.evaluate(INFO)
            sleeves = {k: v for k, v in info["pieces"].items() if k.startswith("garment:sleeve-")}
            ok_sleeve = bool(sleeves) and all(v[1] < info["shoulderLineY"] + 0.03 for v in sleeves.values())
            check(f"라이브-{gender}-어깨캡", ok_sleeve, {k: round(v[1], 3) for k, v in sleeves.items()})
            check(f"라이브-{gender}-yoke", "garment:yoke" in info["pieces"], list(info["pieces"]))
            check(f"라이브-{gender}-후드감춤", len(info["hiddenBase"] or []) >= 2, info["hiddenBase"])
            check(f"라이브-{gender}-unknown없음", not info["unknown"], info["unknown"])
            if gender == "boy":
                check("라이브-boy-신발보임", info["shoesVisible"] >= 1, info["shoesVisible"])
            noise = ("503", "Failed to load resource", "net::ERR", "favicon")
            real = [error for error in errors if not any(token in error for token in noise)]
            check(f"라이브-{gender}-콘솔오류없음", not real, real[:3])
            page.close()

        # 버전 배지 — 마을 메뉴 안
        page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        page.goto(f"{BASE}#/taerin", wait_until="domcontentloaded")
        page.wait_for_timeout(4000)
        page.screenshot(path=os.path.join(args.out, "live-v3102-world.png"))
        if page.locator('[data-edit-id="world-menu"]').count():
            page.click('[data-edit-id="world-menu"]')
            page.wait_for_timeout(700)
        badge = page.locator("text=v3.10.2").first
        found = badge.count() > 0
        page.screenshot(path=os.path.join(args.out, "live-v3102-world-menu.png"))
        check("라이브-버전v3.10.2", found, page.inner_text("body")[:200])
        page.close()
        browser.close()

    report["problems"] = problems
    with open(os.path.join(args.out, "report-live-v3102.json"), "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
    print(f"\n{'✅ 라이브 확인 통과' if not problems else '❌ 실패: ' + ', '.join(problems)}")
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())
