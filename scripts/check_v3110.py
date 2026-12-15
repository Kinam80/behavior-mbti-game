"""🏞️ v3.11.0 — **사냥터 방 / 채집·낚시 방** 실기 확인 (390×844 실제 크롬).

    python3 scripts/check_v3110.py [--out /workspace/downloads/taerin-v3110]

- `/api/taerin/**` 는 503 으로 막아 **실서버에 아바타를 만들지 않습니다**(사냥·채집 보상도 서버로 안 갑니다).
- 확인하는 것
  ① 마을 끝에 문이 **두 개**뿐 — ⚔️ 사냥터 방 / 🌾 채집·낚시 방
  ② 사냥터 방: 하나로 이어진 필드에서 걸어 들어가며 존 1 → 존 2 → 존 3 → 보스
  ③ 사냥터 방에서도 **꾸민 옷·머리·소품 그대로**(기본 후드로 돌아가지 않음)
  ④ 👑 보스가 쓰러지면 **3~5분 리젠 타이머**가 화면에 뜬다
  ⑤ 채집·낚시 방: 나무/돌/약초 노드 + 강 + **낚시 자리 8곳(좌표 분리)** + NPC 낚시꾼
  ⑥ 강가에서 **찌 → 입질 → 릴** 낚시가 실제로 돌아간다
  ⑦ 마을 ↔ 두 방을 여러 번 오가도 콘솔 오류 0 · 캔버스 1개(이전 방 정리)
  ⑧ 방에서 돌아오면 마을에 **획득 아이템 + 행동 기록** 카드가 뜬다
"""

from __future__ import annotations

import argparse
import functools
import json
import math
import os
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from playwright.sync_api import sync_playwright

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
DIST = "/workspace/behavior-mbti-game/dist"
PORT = 8323
BASE = f"http://127.0.0.1:{PORT}/"


def serve_dist() -> None:
    """dist 를 이 스크립트 안에서 직접 띄웁니다(따로 서버를 켜 두지 않아도 됩니다)."""
    handler = functools.partial(SimpleHTTPRequestHandler, directory=DIST)
    server = ThreadingHTTPServer(("127.0.0.1", PORT), handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()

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


# 헤드리스 크롬에서는 `page.click` 이 안정성 검사를 하느라 1초 넘게 걸립니다.
# 입질 창(1.15초)을 놓치지 않게, 화면 안에서 실제 포인터 이벤트를 그대로 보냅니다.
TAP_ACTION = """() => {
  const b = document.querySelector('.taerin-field-action');
  if (!b) return false;
  b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, isPrimary: true }));
  b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1, isPrimary: true }));
  b.click();
  return true;
}"""

PRESS_ACTION = """(down) => {
  const b = document.querySelector('.taerin-field-action');
  if (!b) return false;
  b.dispatchEvent(new PointerEvent(down ? 'pointerdown' : 'pointerup', { bubbles: true, pointerId: 1, isPrimary: true }));
  return true;
}"""

report: dict = {}
problems: list[str] = []


def check(name: str, ok: bool, detail=None) -> bool:
    report[name] = {"ok": bool(ok), "detail": detail}
    print(f"  {'✓' if ok else '✗'} {name}" + ("" if ok else f"   {str(detail)[:300]}"), flush=True)
    if not ok:
        problems.append(name)
    return ok


def seed(page) -> None:
    page.add_init_script(
        "localStorage.setItem('taerin:avatar:config', " + json.dumps(json.dumps({"version": 1, "parts": PARTS})) + ");"
        "localStorage.setItem('taerin:avatar:name','검사');"
        "localStorage.setItem('taerin:avatar:key','1234');"
    )


def wait_field(page, timeout=120000) -> None:
    page.wait_for_function("() => window.__taerinRoom && window.__taerinRoomPage", timeout=timeout)


def go_room(page, route: str) -> None:
    """마을·방 사이 이동은 **해시**로 — 실제 사용자가 문을 눌러 옮겨 다니는 방식 그대로."""
    page.evaluate("(r) => { window.location.hash = r; }", route)
    page.wait_for_timeout(900)
    page.wait_for_function("() => window.__taerinRoom && window.__taerinRoomPage", timeout=60000)


def wait_vrm(page, timeout=120000) -> bool:
    try:
        page.wait_for_function(
            "() => { const f = window.__taerinField && window.__taerinField(); return f && f.vrm && f.vrm.ready; }",
            timeout=timeout,
        )
        return True
    except Exception:  # noqa: BLE001
        return False


def field_state(page):
    return page.evaluate("() => window.__taerinField ? window.__taerinField() : null")


def room_state(page):
    return page.evaluate("() => window.__taerinRoom ? window.__taerinRoom() : null")


def teleport(page, x: float, z: float, settle=900) -> None:
    page.evaluate("([x, z]) => window.__taerinFieldTeleport(x, z)", [x, z])
    page.wait_for_timeout(settle)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="/workspace/downloads/taerin-v3110")
    args = parser.parse_args()
    os.makedirs(args.out, exist_ok=True)
    serve_dist()

    with sync_playwright() as p:
        browser = p.chromium.launch(args=LAUNCH)

        # ---------------------------------------------------------------- 마을
        page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        errors: list[str] = []
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "503" not in m.text else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/api/taerin/**", lambda r: r.fulfill(status=503, body="{}"))
        seed(page)
        page.goto(BASE + "#/", wait_until="domcontentloaded")
        page.wait_for_timeout(6000)
        labels = page.evaluate(
            "() => [...document.querySelectorAll('.taerin-world-label')].map((el) => el.textContent.trim())"
        )
        check("마을에 '사냥터 방' 문이 있다", any("사냥터 방" in (row or "") for row in labels), labels[:12])
        check("마을에 '채집·낚시터' 문이 있다", any("채집·낚시터" in (row or "") for row in labels), labels[:12])
        page.screenshot(path=f"{args.out}/01-village-two-gates.png")

        # ---------------------------------------------------------- ⚔️ 사냥터 방
        go_room(page, "#/taerin-hunt")
        page.wait_for_timeout(1200)
        check("사냥터 방 — 꾸민 VRM 아바타가 서 있다", wait_vrm(page), None)
        page.wait_for_timeout(600)
        version = page.evaluate("() => document.querySelector('.taerin-version-badge')?.textContent ?? ''")
        check("사냥터 방 — 버전 배지 v3.11.0", "v3.11.0" in version, version)

        state = field_state(page)
        room = room_state(page)
        check("사냥터 방 — 방 id 가 hunt", room["room"] == "hunt", room.get("room"))
        check("사냥터 방 — 입구는 존 1(초급)", (room.get("band") or {}).get("id") == "zone1", room.get("band"))

        look = (state.get("vrm") or {}).get("look") or {}
        check(
            "사냥터 방 — 꾸민 옷 그대로(uniform)",
            look.get("outfit") == "uniform",
            {"outfit": look.get("outfit"), "hiddenBase": len(look.get("hiddenBase") or [])},
        )
        check(
            "사냥터 방 — 머리색·머리모양 그대로(pink·long)",
            look.get("hairColor") == "pink" and look.get("hairStyle") == "long",
            {"hairColor": look.get("hairColor"), "hairStyle": look.get("hairStyle")},
        )
        check(
            "사냥터 방 — 소품(고양이 귀·안경·날개) 그대로",
            len(look.get("decorNames") or []) >= 2,
            look.get("decorNames"),
        )
        check("사냥터 방 — 기본 후드티가 남아 있지 않다", not (look.get("hiddenBase") or []) == [], look.get("hiddenBase"))
        page.screenshot(path=f"{args.out}/02-hunt-zone1.png")

        # 존 2 · 존 3 · 보스 둥지로 걸어 들어간 자리
        for name, x, z, band in [
            ("03-hunt-zone2", 0, -20, "zone2"),
            ("04-hunt-zone3", 0, -45, "zone3"),
            ("05-hunt-boss-nest", 0, -62, "boss"),
        ]:
            teleport(page, x, z)
            info = room_state(page)
            check(f"사냥터 방 — {band} 자리에서 존 배지가 바뀐다", (info.get("band") or {}).get("id") == band, info.get("band"))
            page.screenshot(path=f"{args.out}/{name}.png")

        # 👑 보스 리젠 3~5분
        boss_before = room_state(page)
        check("보스가 필드 가장 안쪽에 있다", bool(boss_before.get("bossId")), boss_before.get("bossId"))
        check("보스가 살아 있을 때는 리젠 타이머 0", (boss_before.get("bossLeft") or 0) == 0, boss_before.get("bossLeft"))
        page.evaluate("() => window.__taerinRoomBossDown()")
        page.wait_for_timeout(700)
        after = room_state(page)
        left = after.get("bossLeft") or 0
        check("👑 보스가 쓰러지면 3~5분(180~300초) 타이머가 돈다", 170 <= left <= 300, left)
        boss_hud = page.evaluate("() => document.querySelector('.taerin-field-boss')?.textContent ?? ''")
        check("👑 보스 리젠 타이머가 화면에 보인다", "보스" in boss_hud, boss_hud)
        page.screenshot(path=f"{args.out}/06-hunt-boss-timer.png")
        page.wait_for_timeout(2200)
        ticked = room_state(page).get("bossLeft")
        check("👑 리젠 남은 시간이 줄어든다", ticked is not None and ticked < left, {"before": left, "after": ticked})

        # ---------------------------------------------------- 🌾 채집·낚시 방
        go_room(page, "#/taerin-gather")
        page.wait_for_timeout(1000)
        check("채집·낚시 방 — 방을 옮겨도 VRM 아바타가 그대로 선다", wait_vrm(page, 60000), None)
        page.wait_for_timeout(500)

        gstate = field_state(page)
        groom = room_state(page)
        check("채집·낚시 방 — 방 id 가 gather", groom["room"] == "gather", groom.get("room"))
        glook = (gstate.get("vrm") or {}).get("look") or {}
        check(
            "채집·낚시 방 — 꾸민 아바타 파츠 그대로",
            glook.get("outfit") == "uniform" and glook.get("hairColor") == "pink" and len(glook.get("decorNames") or []) >= 2,
            {"outfit": glook.get("outfit"), "hair": glook.get("hairStyle"), "decor": glook.get("decorNames")},
        )

        slots = (groom.get("fishing") or {}).get("slots") or []
        check("강가 낚시 자리가 8곳", len(slots) == 8, len(slots))
        nearest = 99.0
        for i in range(len(slots)):
            for j in range(i + 1, len(slots)):
                d = math.hypot(slots[i]["x"] - slots[j]["x"], slots[i]["z"] - slots[j]["z"])
                nearest = min(nearest, d)
        check("낚시 자리 좌표가 서로 떨어져 있다(≥4.5m)", nearest >= 4.5, round(nearest, 2))
        check("NPC 낚시꾼이 자리에 서 있다", sum(1 for s in slots if s["angler"]) >= 4, [s["id"] for s in slots if s["angler"]])

        # 채집 노드(나무·돌·약초) — 3D 필드에 서 있다
        nodes = page.evaluate("() => window.__taerinField().nodes")
        tools = {n["tool"] for n in nodes}
        check("채집 필드에 나무·돌·약초가 다 있다", {"axe", "pickaxe", "hand"} <= tools, sorted(tools))

        # 강가로 걸어가 낚시 자리에 서기
        slot3 = next(s for s in slots if s["id"] == "slot:3")
        teleport(page, slot3["x"], slot3["z"] + 1.6, settle=1200)
        page.screenshot(path=f"{args.out}/07-gather-river.png")
        near = page.evaluate("() => window.__taerinField().near")
        check("낚시 자리 앞에 서면 '낚시' 대상이 잡힌다", bool(near) and near.get("id") == "slot:3", near)
        label = page.evaluate("() => document.querySelector('.taerin-field-action-label')?.textContent ?? ''")
        check("액션 버튼이 '낚시'로 바뀐다", label.strip() == "낚시", label)

        # 🎣 찌 → 입질 → 릴  (입질 창은 1.15초 — 화면 안에서 바로 잡아챕니다)
        page.evaluate(TAP_ACTION)
        cast_ok = True
        try:
            page.wait_for_function(
                "() => ['casting', 'waiting'].includes(window.__taerinRoom().fishPhase)", timeout=4000, polling=30
            )
        except Exception:  # noqa: BLE001
            cast_ok = False
        check("찌를 던지면 낚시가 시작된다(casting/waiting)", cast_ok, room_state(page).get("fishPhase"))
        bite = True
        try:
            page.wait_for_function(
                "() => window.__taerinRoom().fishPhase === 'bite'", timeout=14000, polling=30
            )
        except Exception:  # noqa: BLE001
            bite = False
        check("입질이 온다", bite, room_state(page).get("fishPhase"))
        if bite:
            # 입질 순간 — 1.15초 안에 낚아채기(스크린샷은 그 뒤에)
            page.evaluate(TAP_ACTION)
            reeling = room_state(page).get("fishPhase")
            check("낚아채면 릴 감기로 넘어간다", reeling == "reeling", reeling)
            page.screenshot(path=f"{args.out}/08-gather-reeling.png")
            # 누르고 있으면 감기고, 놓으면 느슨 — 긴장을 보며 번갈아 눌러 올립니다
            landed = False
            phase = "reeling"
            holding = False
            for _ in range(140):
                tension = room_state(page).get("fishTension") or 0
                want = tension < 0.72
                page.evaluate(PRESS_ACTION, want)
                holding = want
                page.wait_for_timeout(110)
                phase = room_state(page).get("fishPhase")
                if phase in {"landed", "missed"}:
                    landed = phase == "landed"
                    break
            page.evaluate(PRESS_ACTION, False)
            check("릴을 감아 물고기를 낚아 올린다", landed, phase)
            if landed:
                page.wait_for_timeout(500)
                card = page.evaluate("() => document.querySelector('.taerin-field-catch')?.textContent ?? ''")
                check("낚은 물고기 카드가 뜬다", "kg" in card, card)
                page.screenshot(path=f"{args.out}/09-gather-catch.png")
                recs = room_state(page).get("records") or {}
                check("낚시 행동이 기록에 남는다", (recs.get("fish") or 0) >= 1, recs)

        # ------------------------------------- 마을로 돌아오면 기록 카드
        page.evaluate("() => { window.location.hash = '#/'; }")
        page.wait_for_timeout(1800)
        room_card = page.evaluate("() => document.querySelector('.taerin-world-room-card')?.textContent ?? ''")
        check("마을로 돌아오면 '다녀왔어요' 기록 카드가 뜬다", "다녀왔어요" in room_card, room_card)
        if room_card:
            page.screenshot(path=f"{args.out}/10-village-return-card.png")

        # ------------------------------------- 마을 ↔ 두 방 왕복(정리·누수)
        for _ in range(2):
            for route in ("#/taerin-hunt", "#/taerin-gather", "#/"):
                page.evaluate("(r) => { window.location.hash = r; }", route)
                page.wait_for_timeout(1400 if route != "#/" else 1100)
        canvases = page.evaluate("() => document.querySelectorAll('canvas').length")
        check("여러 번 오간 뒤에도 캔버스가 하나만 남는다", canvases <= 1, canvases)
        check("왕복 뒤 콘솔 오류 0", not errors, errors[:4])

        heap = page.evaluate("() => performance.memory ? Math.round(performance.memory.usedJSHeapSize/1048576) : null")

        # 한 번도 안 가 본 기기(새로고침·링크 공유) — 방 주소로 바로 들어가도 열린다
        fresh = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        fresh_errors: list[str] = []
        fresh.on("console", lambda m: fresh_errors.append(m.text) if m.type == "error" and "503" not in m.text else None)
        fresh.on("pageerror", lambda e: fresh_errors.append(str(e)))
        fresh.route("**/api/taerin/**", lambda r: r.fulfill(status=503, body="{}"))
        seed(fresh)
        fresh.goto(BASE + "#/taerin-gather", wait_until="domcontentloaded")
        fresh.wait_for_function("() => window.__taerinRoom && window.__taerinRoom().room === 'gather'", timeout=60000)
        fresh.wait_for_timeout(1200)
        check("새로 연 화면에서도 방 주소로 바로 들어간다", fresh.evaluate("() => !!window.__taerinField"), None)
        check("새 화면 콘솔 오류 0", not fresh_errors, fresh_errors[:3])
        fresh.close()
        report["heap_mb"] = heap

        browser.close()

    print(json.dumps({"problems": problems, "heap_mb": report.get("heap_mb")}, ensure_ascii=False), flush=True)
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())
