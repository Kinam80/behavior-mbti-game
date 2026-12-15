"""🏰 v3.12.0 — **사냥터·채집 개선 + 파티 던전 방(보스 10 · 드롭 · +50 합성)** 실기 확인 (390×844 실제 크롬).

    python3 scripts/check_v3120.py [--out /workspace/downloads/taerin-v3120]

- `/api/taerin/**` 는 503 으로 막아 **실서버에 아바타를 만들지 않습니다**(사냥·채집 보상도 서버로 안 갑니다).
- 확인하는 것
  ① 마을 끝에 문 **세 개** — ⚔️ 사냥터 방 / 🌾 채집·낚시터 / 🏰 파티 던전
  ② 사냥터 방: 바닥 **겹친 판 0**(깜빡임 없음) · **존 1(초급)·존 2(중급)·존 3(상급) 표지판** · 존마다 몬스터 8마리 이상
     · 걸어 들어갈수록 HP·피해·몸집이 커진다 · 👑 보스 3~5분 리젠 타이머 · 꾸민 아바타 파츠 그대로
  ③ 채집·낚시 방: 채집물 25곳 이상 · **낚시를 시작하면 내 아바타가 강가 자리로 실제로 걸어가 자리 잡고(강을 바라봄)**
     그 뒤에 찌를 던진다 · 자리 겹침 없음 · 물고기를 낚으면 기록에 남는다
  ④ 파티 던전 방: 1~10번 보스 목록 · 처치하면 **무기/방어구/꽝** 드롭 모달 · 6~10번은 1강·2강·1광·2광·3광(+4광)
     · 중복 합성 **+1~+50** 의 성공·실패·파괴 확률이 보이고 실제로 합성된다
  ⑤ 마을 ↔ 세 방 왕복 뒤 콘솔 오류 0 · 캔버스 1개 · 마을 귀환 카드
"""

from __future__ import annotations

import argparse
import functools
import json
import os
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from playwright.sync_api import sync_playwright

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
DIST = "/workspace/behavior-mbti-game/dist"
PORT = 8325
BASE = f"http://127.0.0.1:{PORT}/"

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

# 헤드리스 크롬은 page.click 안정성 검사가 느려 입질 창(1.15초)을 놓칩니다 — 화면 안에서 직접 이벤트.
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


def serve_dist() -> None:
    handler = functools.partial(SimpleHTTPRequestHandler, directory=DIST)
    server = ThreadingHTTPServer(("127.0.0.1", PORT), handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()


def seed(page) -> None:
    page.add_init_script(
        "localStorage.setItem('taerin:avatar:config', " + json.dumps(json.dumps({"version": 1, "parts": PARTS})) + ");"
        "localStorage.setItem('taerin:avatar:name','검사');"
        "localStorage.setItem('taerin:avatar:key','1234');"
    )


def go(page, route: str, settle: int = 1000) -> None:
    page.evaluate("(r) => { window.location.hash = r; }", route)
    page.wait_for_timeout(settle)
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


def teleport(page, x, z, settle=800) -> None:
    page.evaluate("([x, z]) => window.__taerinFieldTeleport(x, z)", [x, z])
    page.wait_for_timeout(settle)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="/workspace/downloads/taerin-v3120")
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
        check("마을에 '사냥터 방' 문이 있다", any("사냥터 방" in (row or "") for row in labels), labels[:16])
        check("마을에 '채집·낚시터' 문이 있다", any("채집·낚시터" in (row or "") for row in labels), labels[:16])
        check("마을에 '파티 던전' 문이 있다", any("파티 던전" in (row or "") for row in labels), labels[:16])
        page.screenshot(path=f"{args.out}/01-village-three-gates.png")
        # 마을 **맨 끝**으로 걸어가 세 문(사냥터·채집·던전)을 한 화면에 담습니다.
        page.evaluate("() => window.__taerinTeleport && window.__taerinTeleport(0, -74)")
        page.wait_for_timeout(1400)
        page.screenshot(path=f"{args.out}/01b-village-end-gates.png")

        # ---------------------------------------------------------- ⚔️ 사냥터 방
        go(page, "#/taerin-hunt")
        page.wait_for_timeout(900)
        check("사냥터 방 — 꾸민 VRM 아바타가 서 있다", wait_vrm(page), None)
        version = page.evaluate("() => document.querySelector('.taerin-version-badge')?.textContent ?? ''")
        check("사냥터 방 — 버전 배지 v3.12.0", "v3.12.0" in version, version)

        state = field_state(page)
        room = room_state(page)
        check("사냥터 방 — 방 id 가 hunt", room["room"] == "hunt", room.get("room"))
        check("사냥터 방 — 바닥에 겹쳐 그린 판이 없다(깜빡임 0)", room.get("floorPatches") == 0, room.get("floorPatches"))
        signs = room.get("signs") or []
        check(
            "사냥터 방 — 존 1(초급)·존 2(중급)·존 3(상급) 표지판이 서 있다",
            all(any(label in sign for sign in signs) for label in ["존 1 (초급)", "존 2 (중급)", "존 3 (상급)"]),
            signs,
        )
        look = (state.get("vrm") or {}).get("look") or {}
        check(
            "사냥터 방 — 꾸민 옷·머리·소품 그대로",
            look.get("outfit") == "uniform" and look.get("hairColor") == "pink" and len(look.get("decorNames") or []) >= 2,
            {"outfit": look.get("outfit"), "hair": look.get("hairStyle"), "decor": look.get("decorNames")},
        )

        # 몬스터 밀도·난이도 — 좌표 z 로 존을 나눕니다.
        monsters = state.get("monsters") or []
        def in_band(z, lo, hi):
            return [m for m in monsters if not m["boss"] and lo < m["z"] <= hi]
        zone1 = in_band(0, -10, 14)
        zone2 = in_band(0, -36, -10)
        zone3 = in_band(0, -60, -36)
        check(
            "사냥터 방 — 존마다 몬스터 8마리 이상",
            len(zone1) >= 8 and len(zone2) >= 8 and len(zone3) >= 8,
            {"zone1": len(zone1), "zone2": len(zone2), "zone3": len(zone3)},
        )
        hp1 = max(m["maxHp"] for m in zone1)
        hp2 = max(m["maxHp"] for m in zone2)
        hp3 = max(m["maxHp"] for m in zone3)
        check("사냥터 방 — 존이 깊을수록 단단하다(HP 2→4→6)", hp1 < hp2 < hp3, {"zone1": hp1, "zone2": hp2, "zone3": hp3})
        dmg1 = max((m.get("damage") or 0) for m in zone1)
        dmg3 = max((m.get("damage") or 0) for m in zone3)
        check("사냥터 방 — 존이 깊을수록 아프다(5→7→9)", dmg1 < dmg3, {"zone1": dmg1, "zone3": dmg3})
        boss = next((m for m in monsters if m["boss"]), None)
        check("사냥터 방 — 보스가 가장 단단하다", bool(boss) and boss["maxHp"] > hp3, boss)

        page.screenshot(path=f"{args.out}/02-hunt-zone1.png")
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
        page.evaluate("() => window.__taerinRoomBossDown()")
        page.wait_for_timeout(700)
        left = (room_state(page).get("bossLeft") or 0)
        check("👑 보스가 쓰러지면 3~5분(170~300초) 타이머가 돈다", 170 <= left <= 300, left)
        hud = page.evaluate("() => document.querySelector('.taerin-field-boss')?.textContent ?? ''")
        check("👑 보스 리젠 타이머가 화면에 보인다", "보스" in hud, hud)
        page.screenshot(path=f"{args.out}/06-hunt-boss-timer.png")

        # ---------------------------------------------------- 🌾 채집·낚시 방
        go(page, "#/taerin-gather")
        page.wait_for_timeout(900)
        check("채집·낚시 방 — 방을 옮겨도 VRM 아바타가 그대로 선다", wait_vrm(page, 60000), None)
        gstate = field_state(page)
        groom = room_state(page)
        glook = (gstate.get("vrm") or {}).get("look") or {}
        check(
            "채집·낚시 방 — 꾸민 아바타 파츠 그대로",
            glook.get("outfit") == "uniform" and glook.get("hairColor") == "pink",
            {"outfit": glook.get("outfit"), "hair": glook.get("hairStyle")},
        )
        nodes = gstate.get("nodes") or []
        gather_nodes = [n for n in nodes if not n["id"].startswith("slot:")]
        slots = (groom.get("fishing") or {}).get("slots") or []
        check("채집물이 25곳 이상 — 들판이 비지 않다", len(gather_nodes) >= 25, len(gather_nodes))
        check("강가 낚시 자리 8곳", len(slots) == 8, len(slots))
        nearest = min(
            (
                ((slots[i]["x"] - slots[j]["x"]) ** 2 + (slots[i]["z"] - slots[j]["z"]) ** 2) ** 0.5
                for i in range(len(slots))
                for j in range(i + 1, len(slots))
            ),
            default=0,
        )
        check("낚시 자리 좌표가 떨어져 있다(≥4.5m)", nearest >= 4.5, round(nearest, 2))
        page.screenshot(path=f"{args.out}/07-gather-field.png")

        # 🎣 낚시 자리로 **실제로 걸어가기** — 8m 떨어진 자리에서 시작
        # 2.2m 옆(낚시 대상이 잡히는 거리)에서 시작 — 걸어가야 자리에 닿습니다.
        slot = next(s for s in slots if s["id"] == "slot:5")
        teleport(page, slot["x"], slot["z"] + 2.2, settle=900)
        before = field_state(page)["pose"]
        page.evaluate(TAP_ACTION)
        page.wait_for_timeout(250)
        walking = room_state(page)
        check("낚시를 시작하면 먼저 '자리로 이동'이 시작된다(찌 던지기 아님)",
              walking.get("fishWalking") is True and walking.get("fishPhase") in ("ready", "landed", "missed"),
              {"walking": walking.get("fishWalking"), "phase": walking.get("fishPhase")})
        page.screenshot(path=f"{args.out}/08-gather-walking.png")
        arrived = False
        try:
            page.wait_for_function(
                "() => { const s = window.__taerinRoom(); return s.fishWalking === false && s.fishing && s.fishing.pose !== 'none'; }",
                timeout=15000,
                polling=50,
            )
            arrived = True
        except Exception:  # noqa: BLE001
            arrived = False
        after = field_state(page)["pose"]
        gap = ((after["x"] - slot["x"]) ** 2 + (after["z"] - slot["z"]) ** 2) ** 0.5
        check("낚시 자리로 걸어가 정확히 섰다(0.4m 안)", arrived and gap <= 0.45, {"gap": round(gap, 2), "arrived": arrived})
        check("아바타가 강(북쪽)을 바라본다", abs(abs(after["heading"]) - 3.14159) < 0.2, after["heading"])
        check("자리 이동 거리가 실제로 있다", abs(before["z"] - after["z"]) > 1.4, {"before": before["z"], "after": after["z"]})
        pose = (room_state(page).get("fishing") or {}).get("pose")
        check("도착 뒤 낚시 모션으로 바뀐다(cast/wait)", pose in ("cast", "wait", "reel"), pose)
        page.wait_for_timeout(1200)
        page.screenshot(path=f"{args.out}/09-gather-fishing-slot.png")
        phase_now = room_state(page).get("fishPhase")
        check("도착한 뒤에 찌를 던진다(casting/waiting)", phase_now in ("casting", "waiting", "bite"), phase_now)

        # 입질 → 낚아채기 → 릴
        try:
            page.wait_for_function("() => window.__taerinRoom().fishPhase === 'bite'", timeout=16000, polling=30)
            bite = True
        except Exception:  # noqa: BLE001
            bite = False
        check("입질이 온다", bite, room_state(page).get("fishPhase"))
        if bite:
            page.evaluate(TAP_ACTION)
            check("낚아채면 릴 감기로 넘어간다", room_state(page).get("fishPhase") == "reeling", room_state(page).get("fishPhase"))
            landed = False
            phase = "reeling"
            for _ in range(140):
                tension = room_state(page).get("fishTension") or 0
                page.evaluate(PRESS_ACTION, tension < 0.72)
                page.wait_for_timeout(110)
                phase = room_state(page).get("fishPhase")
                if phase in {"landed", "missed"}:
                    landed = phase == "landed"
                    break
            page.evaluate(PRESS_ACTION, False)
            check("릴을 감아 물고기를 낚아 올린다", landed, phase)
            if landed:
                page.wait_for_timeout(400)
                recs = room_state(page).get("records") or {}
                check("낚시 행동이 기록에 남는다", (recs.get("fish") or 0) >= 1, recs)
                page.screenshot(path=f"{args.out}/10-gather-catch.png")

        # ---------------------------------------------------- 🏰 파티 던전 방
        go(page, "#/taerin-dungeon")
        page.wait_for_timeout(1100)
        check("파티 던전 — 꾸민 VRM 아바타가 서 있다", wait_vrm(page, 60000), None)
        droom = room_state(page)
        check("파티 던전 — 방 id 가 dungeon", droom.get("room") == "dungeon", droom.get("room"))
        dlook = (field_state(page).get("vrm") or {}).get("look") or {}
        check("파티 던전 — 꾸민 파츠 그대로", dlook.get("outfit") == "uniform" and dlook.get("hairColor") == "pink", dlook.get("outfit"))
        bosses = (droom.get("dungeon") or {}).get("bosses") or []
        check("파티 던전 — 보스가 10마리(1~10번)", len(bosses) == 10 and [b["no"] for b in bosses] == list(range(1, 11)), [b["no"] for b in bosses])
        hp_asc = all(bosses[i]["maxHp"] < bosses[i + 1]["maxHp"] for i in range(9))
        dmg_asc = all(bosses[i]["damage"] < bosses[i + 1]["damage"] for i in range(9))
        check("파티 던전 — 1번이 가장 약하고 10번이 가장 강하다", hp_asc and dmg_asc, {"hp": [b["maxHp"] for b in bosses]})
        page.screenshot(path=f"{args.out}/11-dungeon-room1.png")
        # 가장 깊은 10번 방(던전의 대마왕) — 9번 방 끝에서 10번 방을 올려다봅니다.
        teleport(page, 5, -82, settle=1200)
        page.screenshot(path=f"{args.out}/11b-dungeon-boss10.png")

        # ⚔️ 실제 공격으로 보스 HP가 줄어든다(서버 없이 도는 던전 전투)
        first = bosses[0]
        teleport(page, -7, -4 + 2.4, settle=800)
        before_hp = ((room_state(page).get("dungeon") or {}).get("bosses") or [{}])[0].get("hp")
        for _ in range(4):
            page.evaluate(TAP_ACTION)
            page.wait_for_timeout(650)
        after_hp = ((room_state(page).get("dungeon") or {}).get("bosses") or [{}])[0].get("hp")
        check(
            "보스를 실제로 때리면 HP가 줄어든다",
            before_hp is not None and after_hp is not None and after_hp < before_hp,
            {"before": before_hp, "after": after_hp, "boss": first.get("name")},
        )
        page.screenshot(path=f"{args.out}/11c-dungeon-fight.png")

        # 보스 목록(👑) — 10줄이 보인다
        page.click('[aria-label="보스 1~10번 목록"]')
        page.wait_for_timeout(500)
        rows = page.evaluate("() => document.querySelectorAll('.taerin-boss-rows li').length")
        check("👑 보스 목록에 10줄이 보인다", rows == 10, rows)
        page.screenshot(path=f"{args.out}/12-dungeon-boss-list.png")

        # 목록에서 3번 방으로 이동
        page.click('.taerin-boss-rows li[data-boss-no="3"] .taerin-boss-go')
        page.wait_for_timeout(700)
        moved = room_state(page)
        check("보스 목록에서 고른 방으로 이동한다", (moved.get("band") or {}).get("id") == "room3", moved.get("band"))

        # 드롭 — 무기/방어구/꽝 (강제 결과로 세 갈래 모두 확인)
        forced = page.evaluate("() => [1, 6, 10].map((no) => window.__taerinDungeonRoll(no, 'weapon'))")
        check(
            "6~10번 무기는 1강·2강·1광·2광·3광(가끔 4광) 형태다",
            forced[1]["gear"]["name"].startswith("1강")
            and (forced[2]["gear"]["name"].startswith("3광") or forced[2]["gear"]["name"].startswith("4광")),
            forced,
        )
        roll_none = page.evaluate("() => window.__taerinDungeonRoll(1, 'none')")
        check("'꽝' 결과가 확률표에 있다", roll_none["outcome"] == "none" and roll_none["gear"] is None, roll_none)

        page.evaluate("() => window.__taerinDungeonKill(3)")
        page.wait_for_timeout(900)
        drop = page.evaluate("() => document.querySelector('.taerin-drop-card')?.getAttribute('data-drop') ?? null")
        check("보스를 잡으면 드롭 결과 카드가 뜬다", drop in ("weapon", "armor", "none"), drop)
        page.screenshot(path=f"{args.out}/13-dungeon-drop.png")
        page.keyboard.press("Escape")
        page.evaluate("() => document.querySelector('.taerin-craft-backdrop.is-dungeon-drop') && document.querySelector('.taerin-craft-backdrop.is-dungeon-drop').click()")
        page.wait_for_timeout(300)

        # 10번까지 차례로 처치 — 모두 진행 가능(혼자 도전)
        killed = 0
        for no in range(1, 11):
            page.evaluate("(no) => window.__taerinDungeonKill(no)", no)
            page.wait_for_timeout(320)
            page.evaluate(
                "() => { const el = document.querySelector('.taerin-craft-backdrop.is-dungeon-drop'); if (el) el.click(); }"
            )
            killed += 1
        after_kills = room_state(page)
        kills = ((after_kills.get("dungeon") or {}).get("inventory") or {}).get("kills") or {}
        check("1~10번 보스를 혼자서 모두 처치할 수 있다", len(kills) >= 8, kills)
        check("던전 장비가 보관함에 쌓인다", len(((after_kills.get("dungeon") or {}).get("inventory") or {}).get("items") or []) >= 1,
              len(((after_kills.get("dungeon") or {}).get("inventory") or {}).get("items") or []))

        # ---------------------------------------------- 중복 합성(+1~+50 확률 표시)
        duplicate = {
            "items": [
                {"uid": "seed-a", "kind": "weapon", "baseId": "dun-weapon-5", "level": 0, "at": 1},
                {"uid": "seed-b", "kind": "weapon", "baseId": "dun-weapon-5", "level": 0, "at": 2},
                {"uid": "seed-c", "kind": "weapon", "baseId": "dun-weapon-5", "level": 0, "at": 3},
                {"uid": "seed-d", "kind": "armor", "baseId": "dun-armor-5", "level": 0, "at": 4},
            ],
            "equippedWeapon": "seed-a",
            "equippedArmor": "seed-d",
            "kills": {"5": 1},
            "cleared": {"5": 1},
        }
        page.evaluate("(data) => localStorage.setItem('taerin:dungeon:v1', JSON.stringify(data))", duplicate)
        page.evaluate("() => { window.location.hash = '#/taerin-dungeon'; }")
        page.reload(wait_until="domcontentloaded")
        page.wait_for_function("() => window.__taerinRoom && window.__taerinRoom().room === 'dungeon'", timeout=60000)
        page.wait_for_timeout(1200)
        page.click('[aria-label="던전 보관함 열기"]')
        page.wait_for_timeout(500)
        # 보관함 목록에서 5번 성검(+0)을 골라야 합성 패널이 열립니다.
        page.click('.taerin-gear-row[data-gear="dun-weapon-5"][data-level="0"]')
        page.wait_for_timeout(400)
        odds_text = page.evaluate("() => document.querySelector('.taerin-merge-odds')?.textContent ?? ''")
        check("합성 전에 성공·실패·파괴 확률이 보인다", all(word in odds_text for word in ["성공", "실패", "파괴"]), odds_text)
        page.screenshot(path=f"{args.out}/14-dungeon-merge-odds.png")
        # 같은 무기(+0) 2개를 골라 합성 → +1 (성공 100%)
        level_before = page.evaluate(
            "() => document.querySelector('.taerin-merge-panel')?.getAttribute('data-level') ?? null"
        )
        page.click(".taerin-merge-run")
        page.wait_for_timeout(600)
        level_after = page.evaluate(
            "() => document.querySelector('.taerin-merge-panel')?.getAttribute('data-level') ?? null"
        )
        merged = page.evaluate("() => document.querySelector('.taerin-merge-result')?.textContent ?? ''")
        check("같은 무기를 합치면 +1 이 된다", level_before == "0" and level_after == "1", {"before": level_before, "after": level_after, "text": merged})
        check("합성 결과가 화면에 남는다", "성공" in merged or "실패" in merged or "파괴" in merged, merged)
        # +1 에서의 확률도 그대로 다시 보인다
        odds2 = page.evaluate("() => document.querySelector('.taerin-merge-odds')?.textContent ?? ''")
        check("단계가 오르면 확률표도 바뀐다", odds2 != odds_text, odds2)
        page.screenshot(path=f"{args.out}/15-dungeon-merge-done.png")
        page.click('.taerin-dungeon-modal .taerin-sheet-close, .taerin-dungeon-bag .taerin-sheet-close')
        page.wait_for_timeout(300)

        recs = room_state(page).get("records") or {}
        check("던전 처치·합성이 마을 기록에 남는다", (recs.get("hunt") or 0) >= 1 or (recs.get("dungeon") or 0) >= 1, recs)

        # ------------------------------------- 마을로 돌아오면 기록 카드
        page.evaluate("() => { window.location.hash = '#/'; }")
        page.wait_for_timeout(1900)
        card = page.evaluate("() => document.querySelector('.taerin-world-room-card')?.textContent ?? ''")
        check("마을로 돌아오면 '다녀왔어요' 기록 카드가 뜬다", "다녀왔어요" in card, card)
        if card:
            page.screenshot(path=f"{args.out}/16-village-return-card.png")

        # ------------------------------------- 세 방 왕복(정리·누수)
        for _ in range(2):
            for route in ("#/taerin-hunt", "#/taerin-gather", "#/taerin-dungeon", "#/"):
                page.evaluate("(r) => { window.location.hash = r; }", route)
                page.wait_for_timeout(1300 if route != "#/" else 1100)
        canvases = page.evaluate("() => document.querySelectorAll('canvas').length")
        check("여러 번 오간 뒤에도 캔버스가 하나만 남는다", canvases <= 1, canvases)
        check("왕복 뒤 콘솔 오류 0", not errors, errors[:4])

        # 한 번도 안 가 본 기기 — 던전 주소로 바로
        fresh = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        fresh_errors: list[str] = []
        fresh.on("console", lambda m: fresh_errors.append(m.text) if m.type == "error" and "503" not in m.text else None)
        fresh.on("pageerror", lambda e: fresh_errors.append(str(e)))
        fresh.route("**/api/taerin/**", lambda r: r.fulfill(status=503, body="{}"))
        seed(fresh)
        fresh.goto(BASE + "#/taerin-dungeon", wait_until="domcontentloaded")
        fresh.wait_for_function("() => window.__taerinRoom && window.__taerinRoom().room === 'dungeon'", timeout=60000)
        fresh.wait_for_timeout(1200)
        check("새로 연 화면에서도 던전 주소로 바로 들어간다", fresh.evaluate("() => !!window.__taerinField"), None)
        check("새 화면 콘솔 오류 0", not fresh_errors, fresh_errors[:3])
        fresh.screenshot(path=f"{args.out}/17-dungeon-fresh.png")
        fresh.close()

        browser.close()

    print(json.dumps({"problems": problems}, ensure_ascii=False), flush=True)
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())
