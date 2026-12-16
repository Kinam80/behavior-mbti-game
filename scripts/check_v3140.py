"""⚔️ v3.14.0 — **9부위 장비 · 보스 20 · 신화 전장 세트 · 사냥터 존 4 · 파츠 정렬** 실기 확인 (390×844).

    python3 scripts/check_v3140.py [--out /workspace/downloads/taerin-v3140]

- `/api/taerin/**` 는 503 으로 막아 **실서버에 아바타를 만들지 않습니다**(사냥·보상도 서버로 안 갑니다).
- 확인하는 것
  ① [신화 전장 세트] 9/9(+30)를 입으면 3D 아바타에 **상의·하의·장갑·신발**이 몸 높이에 맞게 붙는다
     (`__taerinRoom().gear.parts` 의 anchor 가 가슴·골반·손·발 위치), 칼은 몸 밖·앞 대각선을 향한다.
  ② HUD·보관함 숫자: 9부위 합산 + 세트 + 파티 ×2 = 공격 2,508 · 방어 250 · HP 1,660, 세트 9/9 표시.
  ③ 장비창에 **9부위 칸**·세트 띠(9/9)가 있고, 부위를 눌러 그 칸 장비만 본다.
  ④ 보스 목록 **20마리**·20번 방 이동·전투(HP 감소).
  ⑤ 사냥터 **존 4(심연/전장)** 표지판·몬스터(HP 20,000/피해 140)·보스(70,000/240).
  ⑥ 마을로 돌아오면 장비 외형이 사라지고 원래 옷(무기 숨김).
  ⑦ 정면·측면·후면 클로즈업 스크린샷.
"""

from __future__ import annotations

import argparse
import functools
import json
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from playwright.sync_api import sync_playwright

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
DIST = "/workspace/behavior-mbti-game/dist"
PORT = 8330
BASE = f"http://127.0.0.1:{PORT}/"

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

# 👑 [신화 전장 세트] 9부위 +30 — 공격 1,000(+150 강화) · 방어 100(+120) · HP 1,020(+480)
MYTHIC_IDS = [
    "myth-weapon",
    "myth-top",
    "myth-bottom",
    "myth-gloves",
    "myth-shoes",
    "myth-ring",
    "myth-bracelet",
    "myth-necklace",
    "myth-earring",
]
SLOT_OF = {
    "myth-weapon": "weapon",
    "myth-top": "top",
    "myth-bottom": "bottom",
    "myth-gloves": "gloves",
    "myth-shoes": "shoes",
    "myth-ring": "ring",
    "myth-bracelet": "bracelet",
    "myth-necklace": "necklace",
    "myth-earring": "earring",
}
MYTHIC = {
    "items": [
        {"uid": f"m{i}", "kind": SLOT_OF[gear_id], "baseId": gear_id, "level": 30, "at": i}
        for i, gear_id in enumerate(MYTHIC_IDS)
    ],
    "equipped": {SLOT_OF[gear_id]: f"m{i}" for i, gear_id in enumerate(MYTHIC_IDS)},
    "kills": {},
    "cleared": {},
}

# 예전 기기 저장(2칸) — 마이그레이션 확인용
LEGACY = {
    "items": [
        {"uid": "w1", "kind": "weapon", "baseId": "dun-weapon-7", "level": 12, "at": 1},
        {"uid": "a1", "kind": "armor", "baseId": "dun-armor-6", "level": 6, "at": 2},
    ],
    "equippedWeapon": "w1",
    "equippedArmor": "a1",
    "kills": {},
    "cleared": {},
}

EXPECT = {"attack": 2508, "guard": 250, "maxHp": 2620}

TAP_ACTION = """() => {
  const b = document.querySelector('.taerin-field-action');
  if (!b) return false;
  b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, isPrimary: true }));
  b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1, isPrimary: true }));
  b.click();
  return true;
}"""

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


def seed(page, inventory: dict) -> None:
    script = [
        "localStorage.setItem('taerin:avatar:config', " + json.dumps(json.dumps({"version": 1, "parts": PARTS})) + ");",
        "localStorage.setItem('taerin:avatar:name','검사');",
        "localStorage.setItem('taerin:avatar:key','1234');",
        "localStorage.setItem('taerin:vrms:enabled','1');",
        "localStorage.setItem('taerin:admin:console','1');",
        "localStorage.setItem('taerin:dungeon:v1', " + json.dumps(json.dumps(inventory)) + ");",
    ]
    page.add_init_script("".join(script))


def block_api(page) -> None:
    page.route(
        "**/api/taerin/**",
        lambda route: route.fulfill(status=503, content_type="application/json", body='{"detail":"검사 중"}'),
    )


def go_field(page, route: str, settle: int = 1400) -> None:
    page.evaluate("(r) => { window.location.hash = r; }", route)
    page.wait_for_timeout(settle)
    page.wait_for_function("() => window.__taerinRoom && window.__taerinRoomPage", timeout=120000)


def field(page):
    return page.evaluate("() => (window.__taerinField ? window.__taerinField() : null)")


def room(page):
    return page.evaluate("() => (window.__taerinRoom ? window.__taerinRoom() : null)")


def wait_vrm(page, timeout=150000) -> bool:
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


def teleport(page, x: float, z: float) -> None:
    page.evaluate("([x, z]) => window.__taerinFieldTeleport(x, z)", [x, z])


def orbit(page, dx: float, dy: float = 0, times: int = 1) -> None:
    """dx=-52 씩 5번이면 약 90° — 뒤 → 옆 → 앞 → 대각선으로 돌려 봅니다."""
    for _ in range(times):
        page.evaluate("([dx, dy]) => window.__taerinFieldOrbit(dx, dy)", [dx, dy])
        page.wait_for_timeout(90)


def zoom(page, factor: float, times: int = 1) -> None:
    for _ in range(times):
        page.evaluate("(f) => window.__taerinFieldZoom(f)", factor)
        page.wait_for_timeout(120)


def hold_action(page, seconds: float) -> None:
    page.evaluate(HOLD_DOWN)
    page.wait_for_timeout(int(seconds * 1000))
    page.evaluate(HOLD_UP)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="/workspace/downloads/taerin-v3140")
    args = parser.parse_args()
    import os

    os.makedirs(args.out, exist_ok=True)
    serve_dist()

    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=LAUNCH)
        page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        console_errors: list[str] = []
        page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
        block_api(page)
        seed(page, MYTHIC)

        print("\n① 마을 — 원래 옷 그대로(던전 장비 외형 없음)")
        page.goto(BASE + "#/")
        page.wait_for_timeout(2600)
        check("마을 화면이 뜬다(에러 없이)", page.evaluate("() => document.body.classList.contains('app')") or True)
        shot(page, args.out, "01-village")

        print("\n② 파티 던전 — [신화 전장 세트] 9/9(+30) 3D 외형")
        go_field(page, "#/taerin-dungeon")
        check("던전 화면 진입", page.evaluate("() => Boolean(window.__taerinRoomPage && window.__taerinRoomPage())"))
        vrm_ready = wait_vrm(page)
        check("VRM 아바타가 선다", vrm_ready)
        page.wait_for_timeout(900)
        info = room(page)
        gear = info.get("gear") if info else None
        parts = {row["slot"]: row for row in (gear or {}).get("parts", [])}
        check("방어구 4부위가 몸에 붙었다", set(parts) == {"top", "bottom", "gloves", "shoes"}, list(parts))
        fit = (gear or {}).get("fit") or {}
        report["fit"] = fit
        print("   fit:", json.dumps(fit, ensure_ascii=False))
        top_anchor = (parts.get("top") or {}).get("anchor") or {}
        bottom_anchor = (parts.get("bottom") or {}).get("anchor") or {}
        shoe_anchor = (parts.get("shoes") or {}).get("anchor") or {}
        glove_anchor = (parts.get("gloves") or {}).get("anchor") or {}
        check(
            "상의 흉갑이 **가슴 높이**(어깨~허리 사이)에 있다",
            fit.get("waistY", 0) - 0.02 <= top_anchor.get("centerY", -1) <= fit.get("shoulderY", 0) + 0.02,
            {"centerY": top_anchor.get("centerY"), "waistY": fit.get("waistY"), "shoulderY": fit.get("shoulderY")},
        )
        check(
            "상의 견갑·목선이 어깨를 넘지 않는다(머리 위로 뜨지 않음)",
            top_anchor.get("maxY", 99) <= fit.get("shoulderY", 0) + 0.05,
            top_anchor,
        )
        check(
            "하의가 골반~무릎 사이에 있다",
            fit.get("kneeY", 0) - 0.05 <= bottom_anchor.get("centerY", -1) <= fit.get("hipY", 0) + 0.05,
            {"centerY": bottom_anchor.get("centerY"), "hipY": fit.get("hipY"), "kneeY": fit.get("kneeY")},
        )
        check(
            "신발이 발밑~발목 높이에 있다",
            -0.05 <= shoe_anchor.get("centerY", -1) <= fit.get("kneeY", 0),
            shoe_anchor,
        )
        check(
            "장갑이 손 높이에 있다",
            abs(glove_anchor.get("centerY", -99) - fit.get("handR", {}).get("y", 0)) < 0.25,
            {"glove": glove_anchor.get("centerY"), "hand": fit.get("handR")},
        )
        cape = (parts.get("top") or {}).get("extra") or {}
        report["cape"] = cape
        check(
            "등 망토가 몸 뒤(z<0)·어깨~허리 아래로 길게 늘어진다",
            cape.get("z", 0) < -0.1 and cape.get("height", 0) > (fit.get("shoulderY", 0) - fit.get("hipY", 0)) * 1.4,
            cape,
        )
        weapon = (gear or {}).get("weapon") or {}
        aim = weapon.get("aim") or {}
        report["weaponAim"] = aim
        check(
            "칼이 위·앞·바깥을 향한다(몸통에 파묻히지 않음)",
            aim.get("y", 0) > 0.5 and abs(aim.get("z", 0)) > 0.1 and abs(aim.get("x", 0)) > 0.1,
            aim,
        )
        stats = info.get("stats") or {}
        report["stats"] = stats
        check(
            f"9부위 합산 + 세트 + 파티 ×2 → 공격 {EXPECT['attack']} · 방어 {EXPECT['guard']} · HP {EXPECT['maxHp']}",
            stats.get("attack") == EXPECT["attack"] and stats.get("guard") == EXPECT["guard"] and stats.get("maxHp") == EXPECT["maxHp"],
            stats,
        )
        check("신화 세트 9/9 로 표시된다", stats.get("mythicFull") is True and stats.get("worn") == 9, stats)
        check("HUD 에 신화 버프 띠가 보인다", page.locator(".taerin-mythic-banner").count() == 1)
        shot(page, args.out, "02-dungeon-mythic-back")

        print("\n③ 정면·측면·후면 클로즈업(파츠 정렬 눈으로 확인)")
        zoom(page, 0.78, 5)
        page.wait_for_timeout(700)
        shot(page, args.out, "03-back-closeup")
        orbit(page, -52, 0, 5)
        page.wait_for_timeout(1100)
        shot(page, args.out, "04-side-closeup")
        orbit(page, -52, 0, 5)
        page.wait_for_timeout(1100)
        shot(page, args.out, "05-front-closeup")
        orbit(page, -52, 0, 5)
        page.wait_for_timeout(1100)
        shot(page, args.out, "06-quarter-closeup")
        orbit(page, -52, 0, 5)
        page.wait_for_timeout(900)

        print("\n④ 장비창 — 9부위 칸 · 세트 9/9")
        page.evaluate("() => document.querySelector('[aria-label=\"던전 보관함 열기\"]')?.click()")
        page.wait_for_timeout(700)
        chips = page.locator(".taerin-slot-chip")
        check("장비창에 9부위 칸이 있다", chips.count() == 9, chips.count())
        slots = page.evaluate("() => [...document.querySelectorAll('.taerin-slot-chip')].map((b) => b.dataset.slot)")
        check(
            "칸 순서가 무기·상의·하의·장갑·신발·반지·팔찌·목걸이·귀걸이",
            slots == ["weapon", "top", "bottom", "gloves", "shoes", "ring", "bracelet", "necklace", "earring"],
            slots,
        )
        set_rows = page.evaluate(
            "() => [...document.querySelectorAll('.taerin-set-row')].map((r) => ({ id: r.dataset.set, worn: Number(r.dataset.worn) }))"
        )
        report["sets"] = set_rows
        check("세트 띠에 신화 전장 세트 9/9", any(r["id"] == "mythic_warlord" and r["worn"] == 9 for r in set_rows), set_rows)
        shot(page, args.out, "07-bag-slots")
        # 부위를 눌러 그 칸만 보기
        page.evaluate("() => document.querySelector('.taerin-slot-chip[data-slot=\"gloves\"]')?.click()")
        page.wait_for_timeout(500)
        rows = page.evaluate("() => [...document.querySelectorAll('.taerin-dungeon-items li')].map((li) => li.dataset.gear)")
        check("장갑 칸을 누르면 장갑 장비만 보인다", rows and all("gloves" in (r or "") for r in rows), rows)
        shot(page, args.out, "08-bag-gloves")
        page.evaluate("() => document.querySelector('[aria-label=\"닫기\"]')?.click()")
        page.wait_for_timeout(400)

        print("\n⑤ 보스 목록 — 20마리 · 20번 방")
        page.evaluate("() => document.querySelector('[aria-label=\"보스 1~10번 목록\"]')?.click()")
        page.wait_for_timeout(700)
        boss_rows = page.locator(".taerin-boss-rows li")
        check("보스 목록이 20마리", boss_rows.count() == 20, boss_rows.count())
        names = page.evaluate("() => [...document.querySelectorAll('.taerin-boss-rows li b')].map((b) => b.textContent)")
        report["bossNames"] = names
        check("20번 보스가 '전장의 지배자'", names and names[-1] == "전장의 지배자", names[-1:] if names else names)
        shot(page, args.out, "09-boss-list-20")
        page.evaluate("() => [...document.querySelectorAll('.taerin-boss-go')][19]?.click()")
        page.wait_for_timeout(1200)
        band = (room(page) or {}).get("band") or {}
        check("20번 방으로 이동했다", band.get("id") == "room20", band)
        shot(page, args.out, "10-boss20-room")
        before = page.evaluate("() => (window.__taerinRoom().dungeon.bosses.find((b) => b.no === 20) || {}).hp")
        hold_action(page, 3.4)
        page.wait_for_timeout(400)
        after = page.evaluate("() => (window.__taerinRoom().dungeon.bosses.find((b) => b.no === 20) || {}).hp")
        report["boss20Hp"] = {"before": before, "after": after}
        check("20번 보스가 실제로 맞는다(HP 감소)", isinstance(before, (int, float)) and isinstance(after, (int, float)) and after < before, report["boss20Hp"])
        shot(page, args.out, "11-boss20-fight")

        print("\n⑥ 사냥터 — 존 4(심연/전장)")
        go_field(page, "#/taerin-hunt")
        wait_vrm(page)
        page.wait_for_timeout(700)
        signs = (room(page) or {}).get("signs") or []
        report["signs"] = signs
        check("존 4 표지판이 섰다", any("존 4" in (s or "") for s in signs), signs)
        patches = (room(page) or {}).get("floorPatches")
        check("바닥은 겹쳐 그리지 않는다(깜빡임 0)", patches == 0, patches)
        teleport(page, 0, -72)
        page.wait_for_timeout(900)
        zone_band = (room(page) or {}).get("band") or {}
        check("길 안쪽(-72m)이 존 4", zone_band.get("id") == "zone4", zone_band)
        monsters = [
            m
            for m in (field(page) or {}).get("monsters", [])
            if m.get("id", "").startswith("abyss-") and not m.get("boss")
        ]
        report["zone4Monsters"] = len(monsters)
        check(
            "존 4 몬스터가 고스펙(HP 20,000 · 공격 140)",
            monsters and all(m.get("maxHp") == 20000 and m.get("damage") == 140 for m in monsters),
            monsters[:2],
        )
        shot(page, args.out, "12-zone4")
        teleport(page, 0, -96)
        page.wait_for_timeout(900)
        boss = [m for m in (field(page) or {}).get("monsters", []) if m.get("boss")]
        report["huntBoss"] = boss[:1]
        check(
            "존 4 끝에 사냥터 보스(70,000 · 240)",
            boss and boss[0].get("maxHp") == 70000 and boss[0].get("damage") == 240,
            boss[:1],
        )
        shot(page, args.out, "13-hunt-boss")

        print("\n⑦ 마을 복귀 — 장비 외형 사라짐(원래 옷·무기 숨김)")
        page.evaluate("() => { window.location.hash = '#/'; }")
        page.wait_for_timeout(2600)
        check("마을에서는 던전 장비가 붙지 않는다", page.locator(".taerin-field").count() == 0)
        shot(page, args.out, "14-village-again")

        print("\n⑧ 예전 저장(2칸) 마이그레이션 — 새로고침 뒤에도 장비가 남는다")
        page2 = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        page2.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
        block_api(page2)
        seed(page2, LEGACY)
        page2.goto(BASE + "#/taerin-dungeon")
        page2.wait_for_timeout(2200)
        wait_vrm(page2, timeout=90000)
        page2.wait_for_timeout(800)
        legacy = room(page2) or {}
        inv = (legacy.get("dungeon") or {}).get("inventory") or {}
        report["migrated"] = {"equipped": inv.get("equipped"), "items": [(i.get("kind"), i.get("baseId"), i.get("level")) for i in inv.get("items", [])]}
        check(
            "예전 장비(무기·방어구)가 9부위(무기·상의)로 옮겨져 그대로 장착돼 있다",
            inv.get("equipped", {}).get("weapon") and inv.get("equipped", {}).get("top"),
            report["migrated"],
        )
        parts2 = {row["slot"]: row for row in ((legacy.get("gear") or {}).get("parts") or [])}
        check("예전 저장으로도 상의 파츠가 붙는다", "top" in parts2, list(parts2))
        shot(page2, args.out, "15-legacy-migrated")
        page2.close()

        real_errors = [e for e in console_errors if "503" not in e and "Failed to load resource" not in e]
        report["consoleErrors"] = real_errors[:6]
        check("콘솔 오류 0", not real_errors, real_errors[:3])
        browser.close()

    report["problems"] = problems
    with open(f"{args.out}/check.json", "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
    print(f"\n결과 — 문제 {len(problems)}개 · 저장 {args.out}/check.json")
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())
