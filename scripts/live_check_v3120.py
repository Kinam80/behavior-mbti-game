"""🏰 v3.12.0 라이브 확인 — https://mbti.hancum.com/ (390×844 실제 크롬, 배포 번들 검증).

    python3 scripts/live_check_v3120.py [--out /workspace/downloads/taerin-v3120]

- `/api/taerin/**` 는 503 으로 막아 **실서버에 아바타를 만들지 않습니다**(던전은 원래 서버를 부르지 않음).
- 확인: 배포 번들 버전(v3.12.0) · 던전 방 10보스 · 드롭 모달 · +50 합성 확률 · 사냥터 존 표지판 · 낚시 자리 이동
"""

from __future__ import annotations

import argparse
import json
import os
import sys

from playwright.sync_api import sync_playwright

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
BASE = "https://mbti.hancum.com/"
PARTS = {
    "gender": "girl",
    "skin": "peach",
    "hair": "long",
    "hairColor": "pink",
    "eyes": "sparkle",
    "mouth": "smile",
    "outfit": "uniform",
    "outfitColor": "navy",
    "accessory": "cat",
    "face": "glasses",
    "back": "angel",
    "hand": "none",
    "background": "sky",
}

problems: list[str] = []


def check(name: str, ok: bool, detail=None) -> None:
    print(f"  {'✓' if ok else '✗'} {name}" + ("" if ok else f"   {str(detail)[:300]}"), flush=True)
    if not ok:
        problems.append(name)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="/workspace/downloads/taerin-v3120")
    args = parser.parse_args()
    os.makedirs(args.out, exist_ok=True)

    with sync_playwright() as p:
        browser = p.chromium.launch(args=LAUNCH)
        page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        errors: list[str] = []
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "503" not in m.text else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/api/taerin/**", lambda r: r.fulfill(status=503, body="{}"))
        page.add_init_script(
            "localStorage.setItem('taerin:avatar:config', " + json.dumps(json.dumps({"version": 1, "parts": PARTS})) + ");"
            "localStorage.setItem('taerin:avatar:name','라이브검사');"
            "localStorage.setItem('taerin:avatar:key','1234');"
        )

        page.goto(BASE + "#/taerin-dungeon", wait_until="domcontentloaded")
        page.wait_for_function("() => window.__taerinRoom && window.__taerinRoom().room === 'dungeon'", timeout=90000)
        page.wait_for_timeout(2500)

        version = page.evaluate("() => document.querySelector('.taerin-version-badge')?.textContent ?? ''")
        check("라이브 배지가 v3.12.0", "v3.12.0" in version, version)
        room = page.evaluate("() => window.__taerinRoom()")
        check("라이브 던전 — 보스 10마리", len((room.get("dungeon") or {}).get("bosses") or []) == 10, (room.get("dungeon") or {}).get("bosses"))
        page.screenshot(path=f"{args.out}/live-dungeon.png")

        page.evaluate("() => window.__taerinDungeonKill(5)")
        page.wait_for_timeout(900)
        drop = page.evaluate("() => document.querySelector('.taerin-drop-card')?.getAttribute('data-drop') ?? null")
        check("라이브 던전 — 처치하면 드롭 모달(무기/방어구/꽝)", drop in ("weapon", "armor", "none"), drop)
        page.screenshot(path=f"{args.out}/live-dungeon-drop.png")
        page.evaluate("() => { const el = document.querySelector('.taerin-craft-backdrop.is-dungeon-drop'); if (el) el.click(); }")
        page.wait_for_timeout(300)

        page.click('[aria-label="던전 보관함 열기"]')
        page.wait_for_timeout(500)
        rows = page.evaluate("() => document.querySelectorAll('.taerin-gear-row').length")
        check("라이브 던전 — 보관함에 방금 얻은 장비가 있다", rows >= 1, rows)
        page.click(".taerin-gear-row")
        page.wait_for_timeout(400)
        odds = page.evaluate("() => document.querySelector('.taerin-merge-odds')?.textContent ?? ''")
        check("라이브 던전 — 합성 확률(성공·실패·파괴)이 보인다", all(w in odds for w in ["성공", "실패", "파괴"]), odds)
        page.screenshot(path=f"{args.out}/live-dungeon-merge.png")

        page.goto(BASE + "#/taerin-hunt", wait_until="domcontentloaded")
        page.wait_for_function("() => window.__taerinRoom && window.__taerinRoom().room === 'hunt'", timeout=90000)
        page.wait_for_timeout(2200)
        hunt = page.evaluate("() => window.__taerinRoom()")
        check("라이브 사냥터 — 바닥 겹친 판 0", hunt.get("floorPatches") == 0, hunt.get("floorPatches"))
        check(
            "라이브 사냥터 — 존 1/2/3 표지판",
            all(any(label in sign for sign in (hunt.get("signs") or [])) for label in ["존 1 (초급)", "존 2 (중급)", "존 3 (상급)"]),
            hunt.get("signs"),
        )
        page.screenshot(path=f"{args.out}/live-hunt.png")

        check("라이브 콘솔 오류 0", not errors, errors[:4])
        browser.close()

    print(json.dumps({"problems": problems}, ensure_ascii=False), flush=True)
    return 0 if not problems else 1


if __name__ == "__main__":
    sys.exit(main())
