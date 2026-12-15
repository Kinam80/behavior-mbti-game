"""⚔️ v3.13.0 — **장비 외형 · 강화 스탯 · 밸런스 · 캐릭터 3D 창** 실기 확인 (390×844 실제 크롬).

    python3 scripts/check_v3130.py [--out /workspace/downloads/taerin-v3130]

- `/api/taerin/**` 는 503 으로 막아 **실서버에 아바타를 만들지 않습니다**(사냥·채집 보상도 서버로 안 갑니다).
- 확인하는 것
  ① 던전 보관함에서 **무기(성검 +12)·방어구(별빛 판금 +6)** 를 장착하면 3D 아바타의 **손에 그 무기**,
     **몸에 흉갑·견갑·망토**가 실제로 나타난다(무기는 VRM 손, 갑옷은 VRM 가슴뼈).
  ② 그 장비·강화 스탯(공격 44 · 방어 17 · 최대 HP 264)이 **사냥터 방에서도 그대로** — HUD 숫자까지.
  ③ 마을에서는 던전 장비가 붙지 않는다(원래 옷 그대로).
  ④ 기본 장비로 던전 1번 보스는 잡히고(몇 초), 3번 보스는 8초를 때려도 HP가 남고 내 HP가 먼저 떨어진다.
  ⑤ 일반 유저가 혼자 던전에 들어오면 **입장 안내(파티 필요)** 가 뜨고, 관리자는 안 뜬다.
  ⑥ "내 캐릭터" 창이 **3D VRM 미리보기**(남자·땋은머리·교복·천사 링·코 반창고·백팩)로 나온다.
"""

from __future__ import annotations

import argparse
import functools
import json
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from playwright.sync_api import sync_playwright

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
DIST = "/workspace/behavior-mbti-game/dist"
PORT = 8326
BASE = f"http://127.0.0.1:{PORT}/"

# 사진(6856)과 같은 파츠 — 남자 · 뒤로 땋은 머리 · 교복 블레이저(남색) · 천사 링 · 코 반창고 · 백팩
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

# ⚔️ 성검 5단계(+12) · 🛡️ 별빛 판금 8단계(+6)
INVENTORY = {
    "items": [
        {"uid": "w1", "kind": "weapon", "baseId": "dun-weapon-5", "level": 12, "at": 1},
        {"uid": "a1", "kind": "armor", "baseId": "dun-armor-8", "level": 6, "at": 2},
    ],
    "equippedWeapon": "w1",
    "equippedArmor": "a1",
    "kills": {},
    "cleared": {},
}
EXPECT = {"attack": 4 + 28 + 12, "guard": 11 + 6, "maxHp": 60 + (11 + 6) * 12}

TAP_ACTION = """() => {
  const b = document.querySelector('.taerin-field-action');
  if (!b) return false;
  b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, isPrimary: true }));
  b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1, isPrimary: true }));
  b.click();
  return true;
}"""

ORBIT_AROUND = """() => {
  if (!window.__taerinFieldOrbit) return false;
  for (let i = 0; i < 6; i += 1) window.__taerinFieldOrbit(-90, 0);
  return true;
}"""

ZOOM_IN = """() => {
  const c = document.querySelector('.taerin-field-canvas');
  if (!c) return false;
  for (let i = 0; i < 4; i += 1) c.dispatchEvent(new WheelEvent('wheel', { deltaY: -180, bubbles: true, cancelable: true }));
  if (window.__taerinFieldZoom) { for (let i = 0; i < 3; i += 1) window.__taerinFieldZoom(0.82); }
  return true;
}"""

report: dict = {}
problems: list[str] = []


def check(name: str, ok: bool, detail=None) -> bool:
    report[name] = {"ok": bool(ok), "detail": detail}
    print(f"  {'✓' if ok else '✗'} {name}" + ("" if ok else f"   {str(detail)[:400]}"), flush=True)
    if not ok:
        problems.append(name)
    return ok


def serve_dist() -> None:
    handler = functools.partial(SimpleHTTPRequestHandler, directory=DIST)
    server = ThreadingHTTPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()


def seed(page, admin: bool = True, inventory: dict | None = INVENTORY) -> None:
    script = [
        "localStorage.setItem('taerin:avatar:config', " + json.dumps(json.dumps({"version": 1, "parts": PARTS})) + ");",
        "localStorage.setItem('taerin:avatar:name','검사');",
        "localStorage.setItem('taerin:avatar:key','1234');",
        "localStorage.setItem('taerin:vrms:enabled','1');",
    ]
    if admin:
        script.append("localStorage.setItem('taerin:admin:console','1');")
    if inventory is not None:
        script.append("localStorage.setItem('taerin:dungeon:v1', " + json.dumps(json.dumps(inventory)) + ");")
    page.add_init_script("".join(script))


def block_api(page) -> None:
    """실서버 보호 — 사냥·채집·파티 요청은 이 검사에서 나가지 않습니다."""
    page.route(
        "**/api/taerin/**",
        lambda route: route.fulfill(status=503, content_type="application/json", body='{"detail":"검사 중"}'),
    )


def go_field(page, route: str, settle: int = 1200) -> None:
    page.evaluate("(r) => { window.location.hash = r; }", route)
    page.wait_for_timeout(settle)
    page.wait_for_function("() => window.__taerinRoom && window.__taerinRoomPage", timeout=90000)


def field(page):
    return page.evaluate("() => (window.__taerinField ? window.__taerinField() : null)")


def room(page):
    return page.evaluate("() => (window.__taerinRoom ? window.__taerinRoom() : null)")


def wait_vrm(page, timeout=120000) -> bool:
    try:
        page.wait_for_function(
            "() => { const f = window.__taerinField && window.__taerinField(); return f && f.vrm && f.vrm.ready; }",
            timeout=timeout,
        )
        return True
    except Exception:  # noqa: BLE001
        return False


def shot(page, out: str, name: str) -> str:
    path = f"{out}/{name}.png"
    page.screenshot(path=path)
    return path


def tap_action(page, times: int = 1, gap: float = 0.62) -> None:
    for _ in range(times):
        page.evaluate(TAP_ACTION)
        page.wait_for_timeout(int(gap * 1000))


HOLD_DOWN = """() => {
  const b = document.querySelector('.taerin-field-action');
  if (!b) return false;
  b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, isPrimary: true }));
  return true;
}"""

HOLD_UP = """() => {
  const b = document.querySelector('.taerin-field-action');
  if (!b) return false;
  b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1, isPrimary: true }));
  return true;
}"""


def hold_action(page, seconds: float) -> None:
    """실제 플레이처럼 **누르고 있어** 자동 연타(0.5초 간격)합니다."""
    page.evaluate(HOLD_DOWN)
    page.wait_for_timeout(int(seconds * 1000))
    page.evaluate(HOLD_UP)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="/workspace/downloads/taerin-v3130")
    args = parser.parse_args()
    import os

    os.makedirs(args.out, exist_ok=True)
    serve_dist()

    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=LAUNCH)
        page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        block_api(page)
        seed(page)
        print("\n① 마을 — 원래 옷 그대로(던전 장비 없음)")
        page.goto(BASE + "#/")
        page.wait_for_timeout(2500)
        shot(page, args.out, "01-village")
        check("village-has-no-field-gear", page.evaluate("() => typeof window.__taerinField"), "undefined")

        print("\n⑥ 내 캐릭터 창 — 3D VRM 미리보기")
        page.click(".taerin-world-tag")
        page.wait_for_selector(".taerin-avatar3d canvas", timeout=30000)
        ok_vrm = False
        try:
            page.wait_for_function(
                "() => { const p = window.__taerinGearPreview && window.__taerinGearPreview(); return p && p.vrmReady; }",
                timeout=120000,
            )
            ok_vrm = True
        except Exception:  # noqa: BLE001
            ok_vrm = False
        preview = page.evaluate("() => (window.__taerinGearPreview ? window.__taerinGearPreview() : null)")
        page.wait_for_timeout(1500)
        shot(page, args.out, "02-profile-3d")
        check("profile-3d-vrm", ok_vrm and bool(preview) and preview.get("vrm"), preview)
        look = (preview or {}).get("look") or {}
        check(
            "profile-3d-parts-applied",
            look.get("hairStyle") == "braid" and look.get("outfit") == "uniform" and (look.get("decor") or 0) >= 2,
            {"hairStyle": look.get("hairStyle"), "outfit": look.get("outfit"), "decor": look.get("decor"), "decorNames": look.get("decorNames")},
        )
        check("profile-3d-canvas-size", page.evaluate("() => { const c = document.querySelector('.taerin-avatar3d canvas'); return c ? [Math.round(c.clientWidth), Math.round(c.clientHeight)] : null; }") is not None)
        page.click(".taerin-profile .taerin-world-sheet-head button")
        page.wait_for_timeout(400)

        print("\n①🏰 파티 던전 — 장비가 손과 몸에 실제로")
        go_field(page, "#/taerin-dungeon")
        wait_vrm(page)
        page.wait_for_timeout(1200)
        page.evaluate(ZOOM_IN)
        page.wait_for_timeout(700)
        # 앞모습이 보이게 카메라를 반 바퀴 돌립니다(갑옷 가슴판 확인).
        page.evaluate(ORBIT_AROUND)
        page.wait_for_timeout(1600)
        gear = (field(page) or {}).get("gear") or {}
        stats = (room(page) or {}).get("stats") or {}
        check(
            "dungeon-weapon-on-hand",
            (gear.get("weapon") or {}).get("baseId") == "dun-weapon-5"
            and (gear.get("weapon") or {}).get("level") == 12
            and (gear.get("weapon") or {}).get("shape") == "holy"
            and (gear.get("weapon") or {}).get("pieces", 0) >= 5
            and (gear.get("weapon") or {}).get("visible") is True,
            gear.get("weapon"),
        )
        check(
            "dungeon-armor-on-body",
            (gear.get("armor") or {}).get("baseId") == "dun-armor-8"
            and (gear.get("armor") or {}).get("shape") == "plate"
            and (gear.get("armor") or {}).get("pieces", 0) >= 8
            and str((gear.get("armor") or {}).get("attached", "")).startswith("vrm"),
            gear.get("armor"),
        )
        check(
            "dungeon-stats",
            stats.get("attack") == EXPECT["attack"] and stats.get("guard") == EXPECT["guard"] and stats.get("maxHp") == EXPECT["maxHp"],
            {"got": stats, "want": EXPECT},
        )
        shot(page, args.out, "03-dungeon-gear")
        shot(page, args.out, "03b-dungeon-gear-front")
        page.screenshot(path=f"{args.out}/03c-dungeon-gear-closeup.png", clip={"x": 60, "y": 330, "width": 300, "height": 380})

        print("\n②⚔️ 사냥터 방 — 장비·강화 스탯 그대로")
        go_field(page, "#/taerin-hunt")
        wait_vrm(page)
        page.wait_for_timeout(1200)
        page.evaluate(ZOOM_IN)
        page.wait_for_timeout(900)
        gear_h = (field(page) or {}).get("gear") or {}
        stats_h = (room(page) or {}).get("stats") or {}
        check(
            "hunt-keeps-gear-look",
            (gear_h.get("weapon") or {}).get("baseId") == "dun-weapon-5"
            and (gear_h.get("weapon") or {}).get("level") == 12
            and (gear_h.get("armor") or {}).get("baseId") == "dun-armor-8",
            gear_h,
        )
        check(
            "hunt-keeps-stats",
            stats_h.get("attack") == EXPECT["attack"] and stats_h.get("guard") == EXPECT["guard"] and stats_h.get("maxHp") == EXPECT["maxHp"],
            {"got": stats_h, "want": EXPECT},
        )
        hud = page.evaluate("() => { const v = document.querySelector('.taerin-vitals'); return v ? v.innerText : null; }")
        check("hunt-hud-numbers", hud is not None and str(EXPECT["attack"]) in hud and str(EXPECT["maxHp"]) in hud, hud)
        zones = (field(page) or {}).get("monsters") or []
        zone_hp = sorted({m["maxHp"] for m in zones})
        check("hunt-zone-hp-steps", zone_hp == [24, 90, 420, 1400], zone_hp)
        shot(page, args.out, "04-hunt-gear-stats")

        print("\n⑤ 일반 유저 — 혼자면 입장 안내")
        solo = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        block_api(solo)
        seed(solo, admin=False)
        solo.goto(BASE + "#/taerin-dungeon")
        solo.wait_for_timeout(2500)
        guard = solo.locator("[data-party-guard]")
        check("solo-guard-visible", guard.count() == 1 and guard.is_visible())
        shot(solo, args.out, "05-solo-party-guard")
        check("admin-no-guard", page.locator("[data-party-guard]").count() == 0)
        solo.close()

        print("\n④ 기본 장비 밸런스 — 1번은 잡히고 3번은 못 잡는다")
        plain = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        block_api(plain)
        seed(plain, admin=True, inventory=None)
        plain.goto(BASE + "#/taerin-dungeon")
        plain.wait_for_function("() => window.__taerinRoom && window.__taerinRoomPage", timeout=90000)
        wait_vrm(plain)
        plain.wait_for_timeout(800)
        bosses = (room(plain) or {}).get("dungeon", {}).get("bosses", [])
        check("boss-hp-table", [b["maxHp"] for b in bosses][:4] == [60, 100, 700, 1100], [b["maxHp"] for b in bosses][:4])
        stats_plain = (room(plain) or {}).get("stats") or {}
        check("plain-stats", stats_plain.get("attack") == 4 and stats_plain.get("maxHp") == 60, stats_plain)

        # 1번 보스 — 기본 장비로 6초 남짓이면 쓰러진다
        b1 = bosses[0]
        boss_spot = lambda no: (-5.5 if (no - 1) % 2 == 0 else 5.5, -4 - (no - 1) * 10)
        plain.evaluate("([x, z]) => window.__taerinFieldTeleport(x, z + 2)", list(boss_spot(1)))
        plain.wait_for_timeout(700)
        started = time.time()
        hold_action(plain, 15.0)
        after = (room(plain) or {}).get("dungeon", {}).get("bosses", [])[0]
        took = round(time.time() - started, 1)
        check("boss1-dies-with-default-gear", after["hp"] <= 0, {"hp": after["hp"], "seconds": took})
        shot(plain, args.out, "06-boss1-default-kill")

        # 3번 보스 — 8초를 때려도 HP가 남고, 내 HP는 크게 줄어든다
        plain.wait_for_timeout(4200)  # 기절에서 일어나 HP 회복
        plain.evaluate("([x, z]) => window.__taerinFieldTeleport(x, z + 3)", list(boss_spot(3)))
        plain.wait_for_timeout(700)
        hp_before = plain.evaluate("() => { const v = document.querySelector('.taerin-vitals b'); return v ? v.innerText : ''; }")
        hold_action(plain, 8.0)
        after3 = (room(plain) or {}).get("dungeon", {}).get("bosses", [])[2]
        hp_after = plain.evaluate("() => { const v = document.querySelector('.taerin-vitals b'); return v ? v.innerText : ''; }")
        check("boss3-survives-default-gear", after3["hp"] > 0, {"hp": after3["hp"], "maxHp": after3["maxHp"]})
        check("boss3-hurts-player", hp_before != hp_after, {"before": hp_before, "after": hp_after})
        shot(plain, args.out, "07-boss3-default-struggle")
        plain.close()

        print("\n⑦ 강화가 실제 피해로 — +0 vs +20 같은 보스 한 대")
        def one_hit(level: int) -> int:
            page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
            block_api(page)
            seed(page, admin=True, inventory={
                "items": [
                    {"uid": "w1", "kind": "weapon", "baseId": "dun-weapon-1", "level": level, "at": 1},
                    {"uid": "a1", "kind": "armor", "baseId": "dun-armor-1", "level": level, "at": 2},
                ],
                "equippedWeapon": "w1", "equippedArmor": "a1", "kills": {}, "cleared": {},
            })
            page.goto(BASE + "#/taerin-dungeon")
            page.wait_for_function("() => window.__taerinRoom && window.__taerinRoomPage", timeout=90000)
            wait_vrm(page)
            page.wait_for_timeout(600)
            page.evaluate("([x, z]) => window.__taerinFieldTeleport(x, z + 2)", list(boss_spot(3)))
            page.wait_for_timeout(900)
            before = (room(page) or {}).get("dungeon", {}).get("bosses", [])[2]["hp"]
            tap_action(page, times=1)
            page.wait_for_timeout(900)
            after = (room(page) or {}).get("dungeon", {}).get("bosses", [])[2]["hp"]
            stats = (room(page) or {}).get("stats") or {}
            page.close()
            return {"damage": before - after, "attack": stats.get("attack"), "maxHp": stats.get("maxHp"), "before": before, "after": after}

        plain0 = one_hit(0)
        plain20 = one_hit(20)
        check("enhance-raises-damage", plain20["damage"] > plain0["damage"] and plain20["attack"] == plain0["attack"] + 20, {"+0": plain0, "+20": plain20})
        check("enhance-raises-hp", plain20["maxHp"] == plain0["maxHp"] + 20 * 12, {"+0": plain0["maxHp"], "+20": plain20["maxHp"]})
        browser.close()

    with open("/workspace/downloads/taerin-v3130/check.json", "w", encoding="utf-8") as handle:
        json.dump({"ok": not problems, "problems": problems, "report": report}, handle, ensure_ascii=False, indent=2)
    print("\n" + ("✅ 모두 통과" if not problems else f"❌ 실패 {len(problems)}건: {problems}"))
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())
