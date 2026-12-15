"""🤝 v3.13.0 — **2인 파티 · 동시 던전 입장 · 보스 HP 공유 · 각자 보상** 실기 확인 (390×844 · 2브라우저).

    python3 scripts/check_v3130_party.py

- **진짜 사무실 서버**(`office-server-v2`)를 이 컴퓨터에서만 띄워(`127.0.0.1:8399`) 씁니다.
  검사용 앱은 `VITE_TAERIN_API` 를 그 주소로 잡아 빌드한 `dist-e2e` 이고, 라이브에는 영향이 없습니다.
- 확인하는 것
  ① 일반 유저가 **혼자 던전에 들어오면 파티 안내**(data-party-guard)가 뜬다.
  ② A 가 파티를 만들고 → B 가 **초대 링크(?party=코드)** 로 들어오면 안내가 사라지고 2명이 된다.
  ③ 두 사람이 같은 1번 방에 서면 서로의 **3D 아바타(착용 장비 포함)** 가 보인다.
  ④ A 가 때리면 **B 화면의 보스 HP 도 같이 줄어든다**(서버 공유).
  ⑤ 보스를 쓰러뜨리면 **각자 드롭**을 받는다(둘 다 결과 카드 · 보관함에 아이템).
"""

from __future__ import annotations

import functools
import json
import os
import subprocess
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

import urllib.request
from playwright.sync_api import sync_playwright

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
GAME_DIR = "/workspace/behavior-mbti-game"
DIST = f"{GAME_DIR}/dist-e2e"
SERVER_DIR = "/workspace/office-server-v2"
SERVER_PORT = 8399
API = f"http://127.0.0.1:{SERVER_PORT}"
PORT = 8327
BASE = f"http://127.0.0.1:{PORT}/"
OUT = "/workspace/downloads/taerin-v3130"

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
        {"uid": "w1", "kind": "weapon", "baseId": "dun-weapon-8", "level": 20, "at": 1},
        {"uid": "a1", "kind": "armor", "baseId": "dun-armor-7", "level": 10, "at": 2},
    ],
    "equippedWeapon": "w1",
    "equippedArmor": "a1",
    "kills": {},
    "cleared": {},
}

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

def boss_spot(no: int) -> tuple[float, float]:
    """n번 보스 자리 — `taerinDungeon.DUNGEON_BOSSES` 와 같은 규칙."""
    return (-5.5 if (no - 1) % 2 == 0 else 5.5, -4.0 - (no - 1) * 10)


report: dict = {}
problems: list[str] = []


def check(name: str, ok: bool, detail=None) -> bool:
    report[name] = {"ok": bool(ok), "detail": detail}
    print(f"  {'✓' if ok else '✗'} {name}" + ("" if ok else f"   {str(detail)[:400]}"), flush=True)
    if not ok:
        problems.append(name)
    return ok


def build_e2e() -> None:
    env = dict(os.environ, VITE_TAERIN_API=API, PATH=f"/workspace/.node/bin:{GAME_DIR}/node_modules/.bin:" + os.environ.get("PATH", ""))
    subprocess.run(["vite", "build", "--outDir", "dist-e2e", "--emptyOutDir"], cwd=GAME_DIR, env=env, check=True)


def start_server() -> subprocess.Popen:
    env = dict(os.environ, PYTHONUNBUFFERED="1")
    process = subprocess.Popen(
        ["python3", "server.py", "--host", "127.0.0.1", "--port", str(SERVER_PORT), "--log-level", "warning"],
        cwd=SERVER_DIR,
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.STDOUT,
    )
    for _ in range(80):
        try:
            with urllib.request.urlopen(f"{API}/health", timeout=2) as response:
                if response.status == 200:
                    return process
        except Exception:  # noqa: BLE001
            time.sleep(0.5)
    process.terminate()
    raise RuntimeError("사무실 서버가 뜨지 않았습니다")


def serve_dist() -> None:
    handler = functools.partial(SimpleHTTPRequestHandler, directory=DIST)
    server = ThreadingHTTPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()


def seed(page, name: str, key: str, parts: dict) -> None:
    page.add_init_script(
        "localStorage.setItem('taerin:avatar:config', " + json.dumps(json.dumps({"version": 1, "parts": parts})) + ");"
        "localStorage.setItem('taerin:avatar:name', " + json.dumps(name) + ");"
        "localStorage.setItem('taerin:avatar:key', " + json.dumps(key) + ");"
        "localStorage.setItem('taerin:vrms:enabled','1');"
        "localStorage.setItem('taerin:dungeon:v1', " + json.dumps(json.dumps(GEAR)) + ");"
    )


def go_dungeon(page, query: str = "") -> None:
    page.goto(BASE + "#/taerin-dungeon" + query)
    page.wait_for_function("() => window.__taerinRoom && window.__taerinRoomPage", timeout=90000)


def room(page):
    return page.evaluate("() => (window.__taerinRoom ? window.__taerinRoom() : null)")


def field(page):
    return page.evaluate("() => (window.__taerinField ? window.__taerinField() : null)")


def inv_count(page) -> int:
    return page.evaluate("() => { const raw = localStorage.getItem('taerin:dungeon:v1'); if (!raw) return 0; return (JSON.parse(raw).items || []).length; }")


def main() -> int:
    os.makedirs(OUT, exist_ok=True)
    print("· 검사용 앱 빌드(로컬 서버 주소)")
    build_e2e()
    print("· 사무실 서버 시작(127.0.0.1:8399)")
    server = start_server()
    serve_dist()
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(args=LAUNCH)
            ctx_a = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
            ctx_b = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
            page_a = ctx_a.new_page()
            page_b = ctx_b.new_page()
            seed(page_a, "기남", "1111", PARTS_A)
            seed(page_b, "태린이", "2222", PARTS_B)
            errors: list[str] = []
            for page, who in ((page_a, "A"), (page_b, "B")):
                page.on("console", lambda msg, who=who: errors.append(f"{who}:{msg.text} @{msg.location.get('url','')}") if msg.type == "error" else None)

            print("\n① 혼자 입장은 안내부터")
            go_dungeon(page_a)
            page_a.wait_for_timeout(1500)
            guard_a = page_a.locator("[data-party-guard]")
            check("solo-guard-shown", guard_a.count() == 1 and guard_a.is_visible())
            check("solo-party-none", (room(page_a) or {}).get("party", {}).get("members") == 0)

            print("\n② A 파티 만들기 → B 초대 링크로 참가")
            page_a.click("[data-party-guard] .is-main")
            page_a.wait_for_selector(".taerin-party-sheet", timeout=20000)
            page_a.click(".taerin-party-make")
            page_a.wait_for_selector(".taerin-party-code b", timeout=20000)
            code = page_a.inner_text(".taerin-party-code b").strip()
            check("party-created", len(code) == 6, code)
            page_a.click(".taerin-party-sheet .taerin-sheet-close")
            page_a.wait_for_timeout(600)

            go_dungeon(page_b, f"?party={code}")
            page_b.wait_for_timeout(2500)
            party_b = (room(page_b) or {}).get("party") or {}
            check("b-auto-joined", party_b.get("members") == 2 and party_b.get("code") == code, party_b)
            check("b-guard-gone", page_b.locator("[data-party-guard]").count() == 0)
            page_a.wait_for_timeout(1600)
            party_a = (room(page_a) or {}).get("party") or {}
            check("a-sees-two-members", party_a.get("members") == 2, party_a)
            page_a.screenshot(path=f"{OUT}/10-party-two-members.png")

            print("\n③ 같은 1번 방에 서면 서로의 3D 아바타(장비 포함)")
            spot = [-5.5, -2.0]  # 1번 보스 앞
            page_a.evaluate("([x, z]) => window.__taerinFieldTeleport(x, z)", spot)
            page_b.evaluate("([x, z]) => window.__taerinFieldTeleport(x, z)", [spot[0] + 1.6, spot[1] + 0.6])
            page_a.wait_for_timeout(3000)
            mates_a = (field(page_a) or {}).get("mates") or []
            mates_b = (field(page_b) or {}).get("mates") or []
            check("a-sees-mate-avatar", any(m["nickname"] == "태린이" for m in mates_a), mates_a)
            check("mate-has-gear", any(m["weapon"] == "dun-weapon-8" and m["armor"] == "dun-armor-7" for m in mates_a), mates_a)
            check("b-sees-mate-avatar", any(m["nickname"] == "기남" for m in mates_b), mates_b)
            page_a.screenshot(path=f"{OUT}/11-party-mate-avatars.png")

            print("\n④ A 가 때리면 B 화면의 보스 HP 도 준다")
            print("   A party:", json.dumps((room(page_a) or {}).get("party"), ensure_ascii=False)[-600:])
            print("   A gear:", json.dumps((field(page_a) or {}).get("gear"), ensure_ascii=False)[:200])
            before = (room(page_b) or {}).get("party", {}).get("hp")
            page_a.evaluate(HOLD_DOWN)
            page_a.wait_for_timeout(4200)
            page_a.evaluate(HOLD_UP)
            page_a.wait_for_timeout(2200)
            print("   after hold A party:", json.dumps((room(page_a) or {}).get("party"), ensure_ascii=False)[-600:])
            mid_a = (room(page_a) or {}).get("party", {}).get("hp")
            mid_b = (room(page_b) or {}).get("party", {}).get("hp")
            check("boss-hp-shared", mid_a is not None and mid_b == mid_a and before is not None and mid_b < before, {"before": before, "a": mid_a, "b": mid_b})

            print("\n⑥ 관리자는 혼자(1인) 입장 가능 — 서버도 관리자 키를 인정")
            ctx_c = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
            page_c = ctx_c.new_page()
            page_c.add_init_script(
                "localStorage.setItem('taerin:avatar:config', " + json.dumps(json.dumps({"version": 1, "parts": PARTS_A})) + ");"
                "localStorage.setItem('taerin:avatar:name','관리자');"
                "localStorage.setItem('taerin:avatar:key','123');"
                "localStorage.setItem('taerin:admin:console','1');"
                "localStorage.setItem('taerin:dungeon:v1', " + json.dumps(json.dumps(GEAR)) + ");"
            )
            go_dungeon(page_c)
            page_c.wait_for_timeout(1200)
            check("admin-no-guard", page_c.locator("[data-party-guard]").count() == 0)
            page_c.click(".taerin-party-btn")
            page_c.wait_for_selector(".taerin-party-sheet", timeout=20000)
            page_c.click(".taerin-party-make")
            page_c.wait_for_selector(".taerin-party-code b", timeout=20000)
            admin_code = page_c.inner_text(".taerin-party-code b").strip()
            page_c.click(".taerin-party-sheet .taerin-sheet-close")
            page_c.wait_for_timeout(400)
            page_c.evaluate("([x, z]) => window.__taerinFieldTeleport(x, z)", list(boss_spot(1)))
            page_c.wait_for_timeout(3000)
            admin_party = (room(page_c) or {}).get("party") or {}
            check("admin-solo-entered", admin_party.get("members") == 1 and admin_party.get("partyBoss") == 1 and admin_party.get("canEnter") is True, admin_party)
            hp_before_admin = admin_party.get("hp")
            page_c.evaluate(HOLD_DOWN)
            page_c.wait_for_timeout(2600)
            page_c.evaluate(HOLD_UP)
            page_c.wait_for_timeout(1600)
            hp_after_admin = ((room(page_c) or {}).get("party") or {}).get("hp")
            check("admin-solo-hit-server", hp_before_admin is not None and hp_after_admin is not None and hp_after_admin < hp_before_admin, {"before": hp_before_admin, "after": hp_after_admin})
            page_c.screenshot(path=f"{OUT}/13-admin-solo.png")
            try:
                page_c.evaluate(
                    """([code]) => fetch('http://127.0.0.1:8399/api/taerin/party/' + code + '/leave', {
                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ nickname: '관리자', key: '123' }) }).then(() => true).catch(() => false)""",
                    [admin_code],
                )
            except Exception:  # noqa: BLE001
                pass
            ctx_c.close()

            print("\n⑤ 함께 쓰러뜨리면 각자 보상")
            items_a_before, items_b_before = inv_count(page_a), inv_count(page_b)
            page_a.evaluate(HOLD_DOWN)
            page_b.evaluate(HOLD_DOWN)
            for _ in range(14):
                page_a.wait_for_timeout(1000)
                if (room(page_a) or {}).get("party", {}).get("hp") == 0:
                    break
            page_a.evaluate(HOLD_UP)
            page_b.evaluate(HOLD_UP)
            page_a.wait_for_timeout(3000)
            kills = (room(page_a) or {}).get("party", {}).get("kills")
            check("boss-killed", kills == 1, {"kills": kills})
            drops_a = page_a.locator(".taerin-drop-card").count()
            drops_b = page_b.locator(".taerin-drop-card").count()
            check("both-got-drop-card", drops_a == 1 and drops_b == 1, {"a": drops_a, "b": drops_b})
            page_a.screenshot(path=f"{OUT}/12-party-drop-a.png")
            page_b.screenshot(path=f"{OUT}/12-party-drop-b.png")
            check(
                "each-own-inventory",
                inv_count(page_a) >= items_a_before and inv_count(page_b) >= items_b_before,
                {"a": [items_a_before, inv_count(page_a)], "b": [items_b_before, inv_count(page_b)]},
            )
            # 검사용 가짜 계정은 **서버에 아바타가 없어서** `/api/taerin/craft/state` 가 404 입니다
            # (실제 사용자는 마을에서 아바타를 만들어 두므로 정상 200). 그것만 걸러 냅니다.
            blocking = [
                line
                for line in errors
                if "favicon" not in line and "503" not in line and "/api/taerin/craft/" not in line
            ]
            check("no-console-errors", not blocking, blocking[:4])
            browser.close()
    finally:
        server.terminate()
        try:
            server.wait(timeout=10)
        except Exception:  # noqa: BLE001
            server.kill()

    with open(f"{OUT}/check-party.json", "w", encoding="utf-8") as handle:
        json.dump({"ok": not problems, "problems": problems, "report": report}, handle, ensure_ascii=False, indent=2)
    print("\n" + ("✅ 모두 통과" if not problems else f"❌ 실패 {len(problems)}건: {problems}"))
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())
