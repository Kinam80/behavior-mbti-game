"""⚔️ v3.14.0 — **라이브**(`https://mbti.hancum.com/`) 실기 확인 (390×844 · 방문자 시점).

    python3 scripts/live_check_v3140.py [--out /workspace/downloads/taerin-v3140/live]

- 배포된 번들이 `v3.14.0` 인지, 9부위 장비창·세트 9/9·신화 배율·보스 20·존 4 표지판이 실제로 뜨는지 봅니다.
- 실서버에 **파티를 만들지 않습니다**(읽기만). 파티·보스 HP·피해 상한은 `docs/TAERIN_V3140_9SLOT_20BOSS.md` 의
  실호출 기록(별도 확인)으로 남겼습니다.
"""

from __future__ import annotations

import argparse
import json
import os

from playwright.sync_api import sync_playwright

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
SITE = "https://mbti.hancum.com/"
PARTS = {
    "gender": "boy",
    "skin": "peach",
    "hair": "braid",
    "hairColor": "black",
    "eyes": "cat",
    "mouth": "pout",
    "outfit": "uniform",
    "outfitColor": "navy",
    "accessory": "halo",
    "face": "nose-patch",
    "back": "backpack",
    "hand": "none",
    "background": "sky",
}
MYTHIC_IDS = [
    ("myth-weapon", "weapon"),
    ("myth-top", "top"),
    ("myth-bottom", "bottom"),
    ("myth-gloves", "gloves"),
    ("myth-shoes", "shoes"),
    ("myth-ring", "ring"),
    ("myth-bracelet", "bracelet"),
    ("myth-necklace", "necklace"),
    ("myth-earring", "earring"),
]
MYTHIC = {
    "items": [{"uid": f"m{i}", "kind": slot, "baseId": gear_id, "level": 30, "at": i} for i, (gear_id, slot) in enumerate(MYTHIC_IDS)],
    "equipped": {slot: f"m{i}" for i, (_gear_id, slot) in enumerate(MYTHIC_IDS)},
    "kills": {},
    "cleared": {},
}

report: dict = {}
problems: list[str] = []


def check(name: str, ok: bool, detail=None) -> bool:
    report[name] = {"ok": bool(ok), "detail": detail}
    print(f"  {'✓' if ok else '✗'} {name}" + ("" if ok else f"   {str(detail)[:400]}"), flush=True)
    if not ok:
        problems.append(name)
    return ok


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="/workspace/downloads/taerin-v3140/live")
    args = parser.parse_args()
    os.makedirs(args.out, exist_ok=True)

    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=LAUNCH)
        page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        errors: list[str] = []
        page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
        page.add_init_script(
            "localStorage.setItem('taerin:avatar:config', " + json.dumps(json.dumps({"version": 1, "parts": PARTS})) + ");"
            "localStorage.setItem('taerin:avatar:name','검사');"
            "localStorage.setItem('taerin:avatar:key','1234');"
            "localStorage.setItem('taerin:vrms:enabled','1');"
            "localStorage.setItem('taerin:admin:console','1');"
            "localStorage.setItem('taerin:dungeon:v1', " + json.dumps(json.dumps(MYTHIC)) + ");"
        )

        print("\n① 라이브 마을")
        page.goto(SITE + "?v=3140", wait_until="domcontentloaded")
        page.wait_for_timeout(3500)
        page.screenshot(path=f"{args.out}/01-live-village.png")

        print("\n② 라이브 파티 던전 — 9부위 · 신화 세트")
        page.evaluate("() => { window.location.hash = '#/taerin-dungeon'; }")
        page.wait_for_timeout(2200)
        page.wait_for_function("() => window.__taerinRoom && window.__taerinRoomPage", timeout=120000)
        page.wait_for_function(
            "() => { const f = window.__taerinField && window.__taerinField(); return f && f.vrm && f.vrm.ready; }",
            timeout=150000,
        )
        page.wait_for_timeout(1200)
        badge = page.evaluate("() => document.querySelector('.taerin-version-badge')?.textContent?.trim() || ''")
        report["badge"] = badge
        check("라이브 화면 버전이 v3.14.0", "v3.14.0" in badge, badge)
        info = page.evaluate("() => window.__taerinRoom()")
        gear = info.get("gear") or {}
        parts = [row["slot"] for row in gear.get("parts", [])]
        check("라이브에서 방어구 4부위가 몸에 붙는다", sorted(parts) == ["bottom", "gloves", "shoes", "top"], parts)
        stats = info.get("stats") or {}
        report["stats"] = stats
        check(
            "라이브 HUD 숫자(공격 2,508 · 방어 250 · HP 2,620 · 신화 ×2)",
            stats.get("attack") == 2508 and stats.get("guard") == 250 and stats.get("maxHp") == 2620 and stats.get("attackMul") == 2,
            stats,
        )
        check("라이브에 신화 세트 띠가 뜬다", page.locator(".taerin-mythic-banner").count() == 1)
        page.screenshot(path=f"{args.out}/02-live-dungeon.png")

        page.evaluate("() => document.querySelector('[aria-label=\"던전 보관함 열기\"]')?.click()")
        page.wait_for_timeout(800)
        check("라이브 장비창에 9부위 칸", page.locator(".taerin-slot-chip").count() == 9, page.locator(".taerin-slot-chip").count())
        sets = page.evaluate("() => [...document.querySelectorAll('.taerin-set-row')].map((r) => r.dataset.set + ':' + r.dataset.worn)")
        report["sets"] = sets
        check("라이브 세트 띠에 신화 9/9", "mythic_warlord:9" in sets, sets)
        page.screenshot(path=f"{args.out}/03-live-bag.png")
        page.evaluate("() => document.querySelector('[aria-label=\"닫기\"]')?.click()")
        page.wait_for_timeout(400)

        print("\n③ 라이브 보스 20 · 20번 방")
        page.evaluate("() => document.querySelector('[aria-label=\"보스 1~10번 목록\"]')?.click()")
        page.wait_for_timeout(800)
        count = page.locator(".taerin-boss-rows li").count()
        check("라이브 보스 목록이 20마리", count == 20, count)
        page.screenshot(path=f"{args.out}/04-live-boss-list.png")
        page.evaluate("() => [...document.querySelectorAll('.taerin-boss-go')][19]?.click()")
        page.wait_for_timeout(1600)
        band = (page.evaluate("() => window.__taerinRoom()") or {}).get("band") or {}
        check("라이브 20번 방으로 이동", band.get("id") == "room20", band)
        page.screenshot(path=f"{args.out}/05-live-boss20.png")

        print("\n④ 라이브 사냥터 존 4")
        page.evaluate("() => { window.location.hash = '#/taerin-hunt'; }")
        page.wait_for_timeout(2400)
        page.wait_for_function("() => window.__taerinRoom && window.__taerinRoomPage", timeout=120000)
        page.wait_for_timeout(1200)
        signs = (page.evaluate("() => window.__taerinRoom()") or {}).get("signs") or []
        report["signs"] = signs
        check("라이브 존 4 표지판", any("존 4" in str(sign) for sign in signs), signs)
        page.evaluate("() => window.__taerinFieldTeleport(0, -76)")
        page.wait_for_timeout(1000)
        band4 = (page.evaluate("() => window.__taerinRoom()") or {}).get("band") or {}
        check("라이브 -76m 가 존 4(심연/전장)", band4.get("id") == "zone4", band4)
        page.screenshot(path=f"{args.out}/06-live-zone4.png")

        real = [e for e in errors if "404" not in e and "Failed to load resource" not in e]
        report["consoleErrors"] = real[:6]
        check("라이브 콘솔 오류 0(검사 계정의 404 제외)", not real, real[:3])
        browser.close()

    with open(f"{args.out}/live-check.json", "w", encoding="utf-8") as handle:
        json.dump({"problems": problems, **report}, handle, ensure_ascii=False, indent=2)
    print(f"\n결과 — 문제 {len(problems)}개 · 저장 {args.out}/live-check.json")
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())
