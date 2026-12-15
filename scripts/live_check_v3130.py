"""⚔️ v3.13.0 — **라이브**(`https://mbti.hancum.com/`) 실기 확인 (390×844 · 방문자 시점).

    python3 scripts/live_check_v3130.py [--out /workspace/downloads/taerin-v3130/live]

- 배포된 번들이 `v3.13.0` 인지, 장비 외형·스탯이 나오는지, 혼자 입장 안내가 뜨는지,
  **실서버(api.hancum.com)와 2인 파티**가 되는지(같은 방·보스 HP 공유)를 확인합니다.
- 검사용 닉네임(`검사`)은 서버에 아바타가 없어 `/api/taerin/craft/state` 만 404 — 그 외 오류는 잡습니다.
- 끝나면 파티는 `leave` 로 정리합니다(서버 메모리만 쓰고 남는 데이터는 없습니다).
"""

from __future__ import annotations

import argparse
import json
import os

from playwright.sync_api import sync_playwright

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
SITE = "https://mbti.hancum.com/"
PARTS_A = {
    "gender": "boy", "skin": "peach", "hair": "braid", "hairColor": "black", "eyes": "cat",
    "mouth": "pout", "outfit": "uniform", "outfitColor": "navy", "accessory": "halo",
    "face": "nose-patch", "back": "backpack", "hand": "none", "background": "sky",
}
PARTS_B = {
    "gender": "girl", "skin": "light", "hair": "twin", "hairColor": "pink", "eyes": "sparkle",
    "mouth": "smile", "outfit": "sailor", "outfitColor": "mint", "accessory": "cat-ears",
    "face": "none", "back": "angel", "hand": "none", "background": "sky",
}
GEAR = {
    "items": [
        {"uid": "w1", "kind": "weapon", "baseId": "dun-weapon-8", "level": 12, "at": 1},
        {"uid": "a1", "kind": "armor", "baseId": "dun-armor-8", "level": 6, "at": 2},
    ],
    "equippedWeapon": "w1",
    "equippedArmor": "a1",
    "kills": {},
    "cleared": {},
}
HOLD_DOWN = """() => { const b=document.querySelector('.taerin-field-action'); if(!b) return false;
  b.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:1,isPrimary:true})); return true; }"""
HOLD_UP = """() => { const b=document.querySelector('.taerin-field-action'); if(!b) return false;
  b.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:1,isPrimary:true})); return true; }"""

report: dict = {}
problems: list[str] = []


def check(name: str, ok: bool, detail=None) -> bool:
    report[name] = {"ok": bool(ok), "detail": detail}
    print(f"  {'✓' if ok else '✗'} {name}" + ("" if ok else f"   {str(detail)[:400]}"), flush=True)
    if not ok:
        problems.append(name)
    return ok


def seed(page, name: str, key: str, parts: dict, admin: bool = False) -> None:
    script = (
        "localStorage.setItem('taerin:avatar:config', " + json.dumps(json.dumps({"version": 1, "parts": parts})) + ");"
        "localStorage.setItem('taerin:avatar:name', " + json.dumps(name) + ");"
        "localStorage.setItem('taerin:avatar:key', " + json.dumps(key) + ");"
        "localStorage.setItem('taerin:vrms:enabled','1');"
        "localStorage.setItem('taerin:dungeon:v1', " + json.dumps(json.dumps(GEAR)) + ");"
    )
    if admin:
        script += "localStorage.setItem('taerin:admin:console','1');"
    page.add_init_script(script)


def room(page):
    return page.evaluate("() => (window.__taerinRoom ? window.__taerinRoom() : null)")


def field(page):
    return page.evaluate("() => (window.__taerinField ? window.__taerinField() : null)")


def go_dungeon(page, query: str = "") -> None:
    page.goto(SITE + "#/taerin-dungeon" + query)
    page.wait_for_function("() => window.__taerinRoom && window.__taerinRoomPage", timeout=120000)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="/workspace/downloads/taerin-v3130/live")
    args = parser.parse_args()
    os.makedirs(args.out, exist_ok=True)

    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=LAUNCH)
        ctx_a = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        ctx_b = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        page_a = ctx_a.new_page()
        page_b = ctx_b.new_page()
        seed(page_a, "검사", "live3130a", PARTS_A)
        seed(page_b, "검사2", "live3130b", PARTS_B)
        errors: list[str] = []
        for page, who in ((page_a, "A"), (page_b, "B")):
            page.on(
                "console",
                lambda msg, who=who: errors.append(f"{who}:{msg.text}@{msg.location.get('url','')}")
                if msg.type == "error"
                else None,
            )

        print("\n① 라이브 마을")
        page_a.goto(SITE)
        page_a.wait_for_timeout(4000)
        page_a.screenshot(path=f"{args.out}/20-live-village.png")

        print("\n② 캐릭터 창 3D")
        page_a.click(".taerin-world-tag")
        page_a.wait_for_selector(".taerin-avatar3d canvas", timeout=30000)
        try:
            page_a.wait_for_function(
                "() => { const p = window.__taerinGearPreview && window.__taerinGearPreview(); return p && p.vrmReady; }",
                timeout=120000,
            )
        except Exception:  # noqa: BLE001
            pass
        preview = page_a.evaluate("() => (window.__taerinGearPreview ? window.__taerinGearPreview() : null)") or {}
        look = preview.get("look") or {}
        page_a.wait_for_timeout(1200)
        page_a.screenshot(path=f"{args.out}/21-live-profile-3d.png")
        check("live-profile-3d", bool(preview.get("vrmReady")) and look.get("hairStyle") == "braid", {"vrmReady": preview.get("vrmReady"), "hair": look.get("hairStyle")})
        page_a.click(".taerin-profile .taerin-world-sheet-head button")
        page_a.wait_for_timeout(400)

        print("\n③ 던전 — 장비 외형·스탯")
        go_dungeon(page_a)
        page_a.wait_for_function("() => { const f = window.__taerinField && window.__taerinField(); return f && f.vrm && f.vrm.ready; }", timeout=120000)
        page_a.wait_for_timeout(1200)
        page_a.evaluate(
            "() => { if (window.__taerinFieldZoom) { for (let i=0;i<3;i+=1) window.__taerinFieldZoom(0.82); }"
            " if (window.__taerinFieldOrbit) { for (let i=0;i<6;i+=1) window.__taerinFieldOrbit(-90, 0); } }"
        )
        page_a.wait_for_timeout(1600)
        gear = (field(page_a) or {}).get("gear") or {}
        stats = (room(page_a) or {}).get("stats") or {}
        check("live-gear-weapon", (gear.get("weapon") or {}).get("baseId") == "dun-weapon-8" and (gear.get("weapon") or {}).get("visible") is True, gear.get("weapon"))
        check("live-gear-armor", str((gear.get("armor") or {}).get("attached", "")).startswith("vrm"), gear.get("armor"))
        check("live-stats", stats.get("attack") == 4 + 54 + 12 and stats.get("maxHp") == 60 + (11 + 6) * 12, stats)
        page_a.screenshot(path=f"{args.out}/22-live-dungeon-gear.png")
        page_a.screenshot(path=f"{args.out}/22b-live-dungeon-gear-closeup.png", clip={"x": 60, "y": 330, "width": 300, "height": 380})

        print("\n④ 사냥터 — 장비·스탯 유지")
        page_a.goto(SITE + "#/taerin-hunt")
        page_a.wait_for_function("() => window.__taerinRoom && window.__taerinRoomPage", timeout=120000)
        page_a.wait_for_timeout(1600)
        badge = page_a.evaluate("() => { const b = document.querySelector('.taerin-version-badge'); return b ? b.innerText : null; }")
        check("live-version", badge is not None and "v3.13.0" in badge, badge)
        stats_h = (room(page_a) or {}).get("stats") or {}
        check("live-hunt-keeps-stats", stats_h.get("attack") == stats.get("attack") and stats_h.get("maxHp") == stats.get("maxHp"), stats_h)
        page_a.screenshot(path=f"{args.out}/23-live-hunt-gear.png")

        print("\n⑤ 혼자 입장 — 파티 안내")
        go_dungeon(page_b)
        page_b.wait_for_timeout(1800)
        guard = page_b.locator("[data-party-guard]")
        check("live-solo-guard", guard.count() == 1 and guard.is_visible())
        page_b.screenshot(path=f"{args.out}/24-live-solo-guard.png")

        print("\n⑥ 실서버와 2인 파티 — 같은 방 · 보스 HP 공유")
        page_b.click("[data-party-guard] .is-main")
        page_b.wait_for_selector(".taerin-party-sheet", timeout=30000)
        page_b.click(".taerin-party-make")
        page_b.wait_for_selector(".taerin-party-code b", timeout=30000)
        code = page_b.inner_text(".taerin-party-code b").strip()
        check("live-party-created", len(code) == 6, code)
        page_b.click(".taerin-party-sheet .taerin-sheet-close")
        page_b.wait_for_timeout(500)

        go_dungeon(page_a, f"?party={code}")
        page_a.wait_for_timeout(3200)
        party_a = (room(page_a) or {}).get("party") or {}
        check("live-party-two", party_a.get("members") == 2 and party_a.get("code") == code, party_a)
        check("live-party-guard-gone", page_a.locator("[data-party-guard]").count() == 0)

        spot = [-5.5, -2.0]
        page_a.evaluate("([x, z]) => window.__taerinFieldTeleport(x, z)", spot)
        page_b.evaluate("([x, z]) => window.__taerinFieldTeleport(x, z)", [spot[0] + 1.6, spot[1] + 0.6])
        page_a.wait_for_timeout(4000)
        mates = (field(page_a) or {}).get("mates") or []
        check("live-mate-avatar", any(m["nickname"] == "검사2" for m in mates), mates)
        page_a.screenshot(path=f"{args.out}/25-live-party-room.png")

        before = (room(page_b) or {}).get("party", {}).get("hp")
        page_a.evaluate(HOLD_DOWN)
        page_a.wait_for_timeout(3500)
        page_a.evaluate(HOLD_UP)
        page_a.wait_for_timeout(2400)
        mid_a = (room(page_a) or {}).get("party", {}).get("hp")
        mid_b = (room(page_b) or {}).get("party", {}).get("hp")
        check("live-boss-hp-shared", mid_a is not None and mid_a == mid_b and before is not None and mid_b < before, {"before": before, "a": mid_a, "b": mid_b})
        check("live-partyBoss-entered", ((room(page_a) or {}).get("party") or {}).get("partyBoss") == 1, (room(page_a) or {}).get("party"))
        page_a.screenshot(path=f"{args.out}/26-live-party-hit.png")

        # 정리 — 서버 메모리에 남는 파티를 지웁니다(남는 데이터 없음).
        for page, name, key in ((page_a, "검사", "live3130a"), (page_b, "검사2", "live3130b")):
            try:
                page.evaluate(
                    """([code, nickname, key]) => fetch('https://api.hancum.com/api/taerin/party/' + code + '/leave', {
                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ nickname, key }) }).then(() => true).catch(() => false)""",
                    [code, name, key],
                )
            except Exception:  # noqa: BLE001
                pass

        # 검사용 가짜 계정(서버에 아바타 없음)이 부르는 인증 API 는 404 가 정상입니다.
        # 그 밖의 오류(스크립트 예외·5xx·CORS)는 그대로 잡습니다.
        blocking = [
            line
            for line in errors
            if "favicon" not in line and not ("404" in line and "/api/taerin/" in line)
        ]
        check("live-no-console-errors", not blocking, blocking[:4])
        browser.close()

    with open("/workspace/downloads/taerin-v3130/live-check.json", "w", encoding="utf-8") as handle:
        json.dump({"ok": not problems, "problems": problems, "report": report}, handle, ensure_ascii=False, indent=2)
    print("\n" + ("✅ 라이브 모두 통과" if not problems else f"❌ 라이브 실패 {len(problems)}건: {problems}"))
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())
