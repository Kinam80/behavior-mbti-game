"""👕 v3.10.1 라이브 확인 — https://mbti.hancum.com/ 에 배포된 화면을 **읽기만** 합니다.

    python3 scripts/live_check_v3101.py [--out /workspace/downloads/taerin-v3101-live]

- 아바타를 저장하지 않습니다(✓·[✅ 적용하기]를 누르지 않음). 서버에 아바타를 만들지 않습니다.
- 배포 번들에 v3.10.1 이 들어갔는지 · 옷을 고르면 **후드티가 감춰지고 3D 의상이 갈아입는지**(`look.garmentNames`) ·
  옷 색이 3D 에 반영되는지 · 콘솔 오류 0.
"""

from __future__ import annotations

import argparse
import json
import os

from playwright.sync_api import sync_playwright

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
BASE = "https://mbti.hancum.com/"

report: dict = {}
problems: list[str] = []


def check(name: str, ok: bool, detail=None) -> bool:
    report[name] = {"ok": bool(ok), "detail": detail}
    print(f"  {'✓' if ok else '✗'} {name}" + ("" if ok else f"   {str(detail)[:300]}"), flush=True)
    if not ok:
        problems.append(name)
    return ok


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="/workspace/downloads/taerin-v3101-live")
    args = parser.parse_args()
    os.makedirs(args.out, exist_ok=True)

    with sync_playwright() as p:
        browser = p.chromium.launch(args=LAUNCH)
        page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        errors: list[str] = []
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.add_init_script(
            "localStorage.setItem('taerin:avatar:config', JSON.stringify({version:1, parts:{"
            "gender:'girl', skin:'peach', hair:'long', hairColor:'brown', eyes:'sparkle', mouth:'smile',"
            "outfit:'tee', outfitColor:'navy', accessory:'none', face:'none', back:'none', hand:'none', background:'sky'}}));"
            "localStorage.setItem('taerin:avatar:name','라이브검사');"
        )
        page.goto(f"{BASE}#/taerin-avatar", wait_until="domcontentloaded")
        page.wait_for_function("() => window.__taerinGearPreview && window.__taerinGearPreview().vrmReady", timeout=180000)
        page.wait_for_timeout(1000)
        page.click(".taerin-av-studio-card")
        page.wait_for_selector(".taerin-studio", timeout=30000)
        page.wait_for_timeout(800)
        page.click('[data-edit-id="av-studio-turn-reset"]')
        page.wait_for_timeout(500)
        page.screenshot(path=os.path.join(args.out, "live-v3101-01-studio.png"))

        def look() -> dict:
            return (page.evaluate("() => window.__taerinGearPreview()") or {}).get("look") or {}

        base_look = look()
        check("라이브-후드감춤", len(base_look.get("hiddenBase") or []) >= 2, base_look.get("hiddenBase"))
        check("라이브-기본3D의상", len(base_look.get("garmentNames") or []) >= 5, base_look.get("garmentNames"))

        results = {}
        for outfit in ["cardigan", "animal", "idol", "labcoat"]:
            page.locator(".taerin-studio-tab", has_text="옷").first.click()
            page.wait_for_timeout(200)
            page.locator(f'.taerin-studio-card[data-option="{outfit}"]').first.click()
            page.wait_for_timeout(420)
            page.click('[data-edit-id="av-studio-turn-reset"]')
            page.wait_for_timeout(450)
            shot = os.path.join(args.out, f"live-v3101-02-{outfit}.png")
            page.locator(".taerin-studio-stage").screenshot(path=shot)
            state = look()
            results[outfit] = {
                "outfit": state.get("outfit"),
                "garment": state.get("garmentNames"),
                "hidden": state.get("hiddenBase"),
            }
        report["옷-결과"] = results
        check(
            "라이브-옷4종교체",
            all(
                item["outfit"] == outfit and len(item["garment"] or []) >= 4 and len(item["hidden"] or []) >= 2
                for outfit, item in results.items()
            ),
            {key: (value["outfit"], len(value["garment"] or [])) for key, value in results.items()},
        )

        # 옷 색
        page.locator('.taerin-studio-card[data-option="cardigan"]').first.click()
        page.wait_for_timeout(350)
        navy = look()
        page.locator('.taerin-studio-card[data-option="pink"]').first.click()
        page.wait_for_timeout(420)
        page.click('[data-edit-id="av-studio-turn-reset"]')
        page.wait_for_timeout(450)
        pink = look()
        page.locator(".taerin-studio-stage").screenshot(path=os.path.join(args.out, "live-v3101-03-cardigan-pink.png"))
        report["옷색"] = {"navy": navy.get("topsHex"), "pink": pink.get("topsHex")}
        check("라이브-옷색반영", navy.get("topsHex") != pink.get("topsHex"), report["옷색"])

        # 버전 배지 — 마을 화면 위 알약
        page.goto(f"{BASE}#/taerin", wait_until="domcontentloaded")
        page.wait_for_timeout(2500)
        page.screenshot(path=os.path.join(args.out, "live-v3101-04-world.png"))
        # 버전 배지는 [≡ 마을 메뉴] 안에 있습니다 — 펼쳐서 읽습니다(저장 없음)
        page.click('[data-edit-id="world-menu"]')
        page.wait_for_timeout(600)
        text = page.inner_text('[data-edit-id="world-menu"]') if page.locator('[data-edit-id="world-menu"]').count() else page.inner_text("body")
        badge = page.locator("text=v3.10.1").first
        found = badge.count() > 0
        report["버전"] = {"found": found, "text": text[:200]}
        page.screenshot(path=os.path.join(args.out, "live-v3101-05-world-menu.png"))
        check("라이브-버전v3.10.1", found, report["버전"])

        noise = ("503", "Failed to load resource", "net::ERR")
        real = [error for error in errors if not any(token in error for token in noise)]
        check("라이브-콘솔오류없음", not real, real[:3])
        browser.close()

    report["problems"] = problems
    with open(os.path.join(args.out, "report-live-v3101.json"), "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
    print(f"\n{'✅ 라이브 확인 통과' if not problems else '❌ 실패: ' + ', '.join(problems)}")
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())
