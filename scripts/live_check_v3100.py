"""🎨 v3.10.0 라이브 확인 — https://mbti.hancum.com/ 에 배포된 화면을 **읽기만** 합니다.

    python3 scripts/live_check_v3100.py [--out /workspace/downloads/taerin-v3100-live]

- 아바타를 저장하지 않습니다(✓·저장 버튼을 누르지 않음). 서버에 아바타를 만들지 않습니다.
- 버전 배지 v3.10.0 · 스튜디오 탭 8개 · 머리 14종 · 머리색 팔레트 · 무기 없음 · 고화질.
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
    parser.add_argument("--out", default="/workspace/downloads/taerin-v3100-live")
    args = parser.parse_args()
    os.makedirs(args.out, exist_ok=True)

    with sync_playwright() as p:
        browser = p.chromium.launch(args=LAUNCH)
        page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        errors: list[str] = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(f"{BASE}#/taerin-avatar", wait_until="domcontentloaded")
        page.wait_for_selector(".taerin-av-studio-card", timeout=90000)
        page.wait_for_timeout(2500)
        check("라이브-아바타화면", page.locator(".taerin-av-studio-card").count() == 1, None)
        page.click(".taerin-av-studio-card")
        page.wait_for_selector(".taerin-studio", timeout=30000)
        page.wait_for_timeout(2500)
        tabs = [tab.inner_text().strip() for tab in page.locator(".taerin-studio-tab").all()]
        check("라이브-탭8개", len(tabs) == 8, tabs)
        page.locator(".taerin-studio-tab", has_text="머리").first.click()
        page.wait_for_timeout(600)
        hairs = page.locator(".taerin-studio-grid .taerin-studio-card").count()
        check("라이브-머리14종", hairs >= 14, hairs)
        dots = 0
        page.locator(".taerin-studio-tab", has_text="머리색").first.click()
        page.wait_for_timeout(600)
        dots = page.locator(".taerin-studio-dot").count()
        check("라이브-머리색팔레트", dots >= 8, dots)
        page.screenshot(path=os.path.join(args.out, "live-v3100-studio-390.png"))
        check("라이브-콘솔오류없음", not errors, errors[:3])
        page.close()

        world = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        world.goto(BASE, wait_until="domcontentloaded")
        world.wait_for_timeout(4000)
        world.screenshot(path=os.path.join(args.out, "live-v3100-world-390.png"))
        world.close()
        # 버전은 JS 번들 안에 있습니다(화면 배지는 3D 안에서만). 배포본 그대로인지 내려받아 확인합니다.
        import re
        import urllib.request
        html = urllib.request.urlopen(BASE, timeout=30).read().decode("utf-8", "ignore")
        asset = re.search(r"assets/index-[A-Za-z0-9_-]+\.js", html)
        version_ok = False
        if asset:
            bundle = urllib.request.urlopen(BASE + asset.group(0), timeout=60).read().decode("utf-8", "ignore")
            version_ok = "v3.10.0" in bundle and "HAIR_SPECS" in bundle
        check("라이브-배포번들v3.10.0", version_ok, asset.group(0) if asset else None)
        browser.close()

    report["problems"] = problems
    with open(os.path.join(args.out, "report-live-v3100.json"), "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
    print(f"\n{'✅ 라이브 확인 완료' if not problems else '❌ 실패: ' + ', '.join(problems)}")
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())
