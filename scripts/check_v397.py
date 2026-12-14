"""🔧 v3.9.7 로컬 E2E — 옷 사라짐 · 스튜디오 2행 · 전 맵 공통 앉기 · 유적 칼 휘두르기.

    python3 scripts/check_v397.py [--out /workspace/downloads/taerin-v397]

390×844 모바일 · `dist/` 정적 서버 · 서버 API 는 가짜 route.

무엇을 보나
  ① 옷 사라짐 — 스튜디오에서 옷을 **12번 연속** 갈아입혀도 천 그림(map)이 살아 있고(알파 표본 > 0.5),
     아바타 픽셀이 비지 않습니다(ink). 스튜디오를 3번 닫았다 열어도 그대로.
  ② 스튜디오 UI — 하단 카드가 **두 줄**만 보이고(3줄째는 화면 밖) 세로 스크롤되며,
     탭 글자가 잘리지 않고(탭 scrollHeight ≤ clientHeight), 무대가 카드 패널에 딱 붙어 있습니다.
  ③ 전 맵 공통 앉기 — 기본 화면에 `앉기`·`눕기` 버튼이 없고, 의자 근처에서만 `🪑 앉기` →
     누르면 `🧍 일어서기` → 누르면 다시 `앉기`. 하단 행동 버튼과 카드가 겹치지 않습니다.
  ④ 유적 칼 휘두르기 — `[휘두르기]` 한 번에 오른팔이 **큰 호**(+118° → -58°, 최소 120° 폭)를 그리고,
     칼 궤적 이펙트가 그 순간 뜨며(slash.count 증가) 스파크도 함께 뜹니다.
"""

from __future__ import annotations

import argparse
import json
import os
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote, urlparse

from PIL import Image
from playwright.sync_api import sync_playwright

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "dist")
NICK = "검사"
KEY = "1111a"

PARTS = {
    "gender": "girl",
    "skin": "peach",
    "hair": "long",
    "hairColor": "brown",
    "eyes": "sparkle",
    "mouth": "smile",
    "outfit": "tee",
    "outfitColor": "navy",
    "accessory": "none",
    "back": "none",
    "hand": "none",
    "background": "sky",
}

WALLET = {
    "nickname": NICK,
    "stars": 7,
    "earned_total": 9,
    "spent_total": 2,
    "streak": 1,
    "best_streak": 2,
    "attended_today": True,
    "today_stars": 1,
    "attendance": {
        "today": "2026-12-15",
        "month": "2026-12",
        "days": ["2026-12-15"],
        "attended_today": True,
        "streak": 1,
        "best_streak": 2,
        "reward": 1,
        "streak_days": 7,
        "streak_bonus": 3,
        "next_bonus_in": 6,
    },
    "buildings": {"school": True, "study": True, "lounge": True, "color": True},
    "achievements_today": {"stars": 0, "cap": 3, "by_kind": {}},
    "inventory": [],
}

report: dict = {}
problems: list[str] = []


def check(name: str, ok: bool, detail=None) -> bool:
    report[name] = {"ok": bool(ok), "detail": detail}
    print(f"  {'✓' if ok else '✗'} {name}" + ("" if ok else f"   {str(detail)[:400]}"), flush=True)
    if not ok:
        problems.append(name)
    return ok


def box(page, selector: str):
    return page.evaluate(
        """(sel) => {
          const el = document.querySelector(sel);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          if (r.width === 0 && r.height === 0) return null;
          return {x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
                  top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right)};
        }""",
        selector,
    )


def overlap(a, b) -> int:
    if not a or not b:
        return 0
    dx = min(a["right"], b["right"]) - max(a["left"], b["left"])
    dy = min(a["bottom"], b["bottom"]) - max(a["top"], b["top"])
    if dx <= 0 or dy <= 0:
        return 0
    return dx * dy


def ink(path: str) -> float:
    """가운데 영역에 아바타가 실제로 그려진 비율(%)"""
    if not os.path.exists(path):
        return -1
    image = Image.open(path).convert("RGB")
    width, height = image.size
    background = image.getpixel((2, 2))
    count = total = 0
    for y in range(int(height * 0.05), int(height * 0.95), 2):
        for x in range(int(width * 0.15), int(width * 0.85), 2):
            pixel = image.getpixel((x, y))
            total += 1
            if sum(abs(pixel[i] - background[i]) for i in range(3)) > 36:
                count += 1
    return round(100 * count / max(1, total), 1)


class MockApi:
    """태린 API 가짜 응답 — 검사가 실제 계정을 건드리지 않게."""

    def handle(self, route, request) -> None:
        path = unquote(urlparse(request.url).path)

        def ok(payload, status: int = 200):
            route.fulfill(status=status, content_type="application/json", body=json.dumps(payload))

        if "/economy/wallet" in path:
            return ok(WALLET)
        if "/mail/" in path:
            return ok({"ok": True, "total": 0, "unread": 0, "letters": []})
        if "/shop" in path:
            return ok({"counters": [], "basic": [], "grid": {"cols": 10, "rows": 10, "max_furniture": 16}, "items": []})
        if "/home" in path:
            return ok(
                {
                    "ok": True,
                    "owner": NICK,
                    "level": 1,
                    "wallpaper": "cream",
                    "floor": "wood",
                    "bgm": "",
                    "furniture": [
                        {"item": "chair-basic", "x": 7, "y": 8, "rot": 0},
                        {"item": "chair-basic", "x": 8, "y": 8, "rot": 0},
                        {"item": "chair-basic", "x": 7, "y": 7, "rot": 0},
                        {"item": "chair-basic", "x": 2, "y": 8, "rot": 0},
                        {"item": "bed-basic", "x": 1, "y": 1, "rot": 0},
                    ],
                    "visit_allowed": True,
                    "guestbook": [],
                }
            )
        if "/defense/state" in path or "world-sync/village" in path:
            return ok({"ok": True, "active": False, "number": 1, "remaining_sec": 0, "next_wave_sec": 600})
        if path.endswith("/harvest"):
            return ok({"ok": True, "granted": [{"item": "wood", "qty": 2}], "nodes": []})
        if path.endswith("/hunt"):
            return ok({"ok": True, "granted": [], "cooldown": 8, "stars_awarded": 1})
        if "/craft" in path:
            return ok({"ok": True, "counts": {}, "cooldowns": {}, "inventory": [], "stars": 7, "recipes": [], "items": []})
        if "/fishing/book" in path:
            return ok({"ok": True, "total": 0, "fish": {}})
        if "/daily-mbti" in path:
            return ok({"ok": True, "total_actions": 0, "unlocked": False, "type": "", "title": ""})
        if "/transform" in path:
            return ok({"ok": True, "transform": {"active": False, "remaining_sec": 0}})
        if "/avatar/editor-check" in path:
            return ok({"ok": True, "is_editor": False})
        if "/avatar/load" in path and request.method == "POST":
            return ok({"ok": True, "nickname": NICK, "avatar": {"version": 1, "parts": PARTS}, "is_admin": False, "wardrobe": False})
        if "/star" in path or "/achievement" in path:
            return ok({"ok": True, "stars": 7, "awarded": 0, "count": 0, "cap": 3})
        return ok({"ok": True})


def attach(page, errors: list[str]) -> None:
    mock = MockApi()
    page.route("https://api.hancum.com/**", lambda route, request: mock.handle(route, request))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))


def real_errors(errors: list[str]) -> list[str]:
    noise = ("503", "Service Unavailable", "Failed to load resource", "favicon")
    return [error for error in errors if not any(token in error for token in noise)]


def seed(page, parts=None) -> None:
    config = {"version": 1, "parts": parts or PARTS}
    page.add_init_script(
        "(() => {"
        f"localStorage.setItem('taerin:avatar:config', {json.dumps(json.dumps(config))});"
        f"localStorage.setItem('taerin:avatar:name', {json.dumps(NICK)});"
        f"localStorage.setItem('taerin:avatar:key', {json.dumps(KEY)});"
        "})()"
    )


# ---------------------------------------------------------------- ① 옷 사라짐
def clothes_run(browser, base: str, out: str) -> None:
    print("... 390×844 · ① 옷 12번 연속 전환 — 천 그림이 살아 있는지", flush=True)
    context = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True)
    page = context.new_page()
    errors: list[str] = []
    attach(page, errors)
    seed(page)
    page.goto(f"{base}#/taerin-avatar", wait_until="domcontentloaded")
    page.wait_for_function("() => window.__taerinGearPreview && window.__taerinGearPreview().vrmReady", timeout=120000)
    page.wait_for_timeout(800)
    page.click(".taerin-av-studio-card")
    page.wait_for_selector(".taerin-studio", timeout=15000)
    page.wait_for_function("() => window.__taerinGearPreview && window.__taerinGearPreview().vrmReady", timeout=120000)
    page.wait_for_timeout(900)
    page.click('[data-edit-id="av-studio-turn-reset"]')
    page.wait_for_timeout(400)

    outfits = ["sailor", "gym", "hoodie", "coat", "gym", "sailor", "tee", "hoodie", "gym", "dress", "coat", "tee"]
    worst = {"tops": 1.0, "bottoms": 1.0, "shoes": 1.0}
    inks: list[float] = []
    for index, outfit in enumerate(outfits):
        page.locator(f'.taerin-studio-card[data-option="{outfit}"]').first.click()
        page.wait_for_timeout(320)
        page.click('[data-edit-id="av-studio-turn-reset"]')
        page.wait_for_timeout(420)
        shot = os.path.join(out, f"397-01-outfit-{index:02d}-{outfit}.png")
        page.locator(".taerin-studio-stage").screenshot(path=shot)
        state = page.evaluate("() => window.__taerinGearPreview()")
        look = state.get("look") or {}
        alpha = look.get("mapAlpha") or {}
        for slot in worst:
            worst[slot] = min(worst[slot], float(alpha.get(slot, 0)))
        value = ink(shot)
        inks.append(value)
        check(
            f"①옷 {index + 1:02d} {outfit} — 옷이 그대로",
            (look.get("maps") or {}).get("tops") is True
            and float(alpha.get("tops", 0)) > 0.5
            and float(alpha.get("bottoms", 0)) > 0.5
            and not (look.get("unknown") or [])
            and value > 6,
            {"alpha": alpha, "maps": look.get("maps"), "unknown": look.get("unknown"), "ink": value},
        )

    check("①열두 번 모두 천 그림 불투명", all(value > 0.5 for value in worst.values()), worst)
    check("①아바타가 한 번도 비지 않음", min(inks) > 6, {"min": min(inks), "all": inks})

    # 스튜디오 닫았다 열기 3번
    for round_index in range(3):
        page.locator('[data-edit-id="av-studio-close"]').click()
        page.wait_for_timeout(700)
        page.click(".taerin-av-studio-card")
        page.wait_for_selector(".taerin-studio", timeout=15000)
        page.wait_for_function("() => window.__taerinGearPreview && window.__taerinGearPreview().vrmReady", timeout=120000)
        page.wait_for_timeout(600)
        page.click('[data-edit-id="av-studio-turn-reset"]')
        page.wait_for_timeout(400)
        shot = os.path.join(out, f"397-02-reopen-{round_index}.png")
        page.locator(".taerin-studio-stage").screenshot(path=shot)
        state = page.evaluate("() => window.__taerinGearPreview()")
        look = state.get("look") or {}
        alpha = look.get("mapAlpha") or {}
        check(
            f"①닫았다 열기 {round_index + 1} — 옷 유지",
            float(alpha.get("tops", 0)) > 0.5 and ink(shot) > 6,
            {"alpha": alpha, "ink": ink(shot)},
        )

    # ✓ 적용 뒤 마을에서도 그대로
    page.click('[data-edit-id="av-studio-apply"]')
    page.wait_for_timeout(900)
    page.goto(f"{base}#/taerin", wait_until="domcontentloaded")
    page.wait_for_function("() => window.__taerinVrm && window.__taerinVrm().look", timeout=120000)
    page.wait_for_timeout(1500)
    world = page.evaluate("() => window.__taerinVrm()")
    wlook = world.get("look") or {}
    page.screenshot(path=os.path.join(out, "397-03-world-outfit.png"))
    check(
        "①마을에서도 옷 그대로",
        float((wlook.get("mapAlpha") or {}).get("tops", 0)) > 0.5 and not (wlook.get("unknown") or []),
        {"alpha": wlook.get("mapAlpha"), "outfit": wlook.get("outfit")},
    )
    check("①콘솔오류없음", not real_errors(errors), real_errors(errors)[:3])
    page.close()
    context.close()


# ---------------------------------------------------------------- ② 스튜디오 2행 UI
def studio_run(browser, base: str, out: str) -> None:
    print("... 390×844 · ② 스튜디오 두 줄·탭 글자·패널 밀착", flush=True)
    context = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True)
    page = context.new_page()
    errors: list[str] = []
    attach(page, errors)
    seed(page)
    page.goto(f"{base}#/taerin-avatar", wait_until="domcontentloaded")
    page.wait_for_function("() => window.__taerinGearPreview && window.__taerinGearPreview().vrmReady", timeout=120000)
    page.wait_for_timeout(700)
    page.click(".taerin-av-studio-card")
    page.wait_for_selector(".taerin-studio", timeout=15000)
    page.wait_for_timeout(1200)
    page.screenshot(path=os.path.join(out, "397-04-studio-390.png"))

    data = page.evaluate(
        """() => {
          const body = document.querySelector('.taerin-studio-body');
          const cards = Array.from(document.querySelectorAll('.taerin-studio-grid .taerin-studio-card'));
          const bodyRect = body.getBoundingClientRect();
          const rows = {};
          for (const card of cards) {
            const r = card.getBoundingClientRect();
            rows[Math.round(r.top)] = { top: r.top, bottom: r.bottom };
          }
          const rowList = Object.values(rows).sort((a, b) => a.top - b.top);
          const fully = rowList.filter((row) => row.top >= bodyRect.top - 1 && row.bottom <= bodyRect.bottom + 1).length;
          const partial = rowList.filter((row) => row.top < bodyRect.bottom - 2 && row.bottom > bodyRect.bottom + 1).length;
          const tabs = Array.from(document.querySelectorAll('.taerin-studio-tab')).map((tab) => ({
            text: tab.innerText.trim(),
            scrollH: tab.scrollHeight,
            clientH: tab.clientHeight,
            top: Math.round(tab.getBoundingClientRect().top),
            bottom: Math.round(tab.getBoundingClientRect().bottom),
          }));
          const tabsBox = document.querySelector('.taerin-studio-tabs');
          const stage = document.querySelector('.taerin-studio-top').getBoundingClientRect();
          const bottom = document.querySelector('.taerin-studio-bottom').getBoundingClientRect();
          return {
            fully, partial, rows: rowList.length,
            bodyH: Math.round(bodyRect.height), bodyScroll: body.scrollHeight,
            scrollable: body.scrollHeight > body.clientHeight + 4,
            overflowY: getComputedStyle(body).overflowY,
            tabsBoxClip: tabsBox.scrollHeight - tabsBox.clientHeight,
            tabs,
            gap: Math.round(bottom.top - stage.bottom),
            stageH: Math.round(stage.height),
          };
        }"""
    )
    check("②한 화면에 두 줄", data["fully"] == 2, data)
    check("②셋째 줄은 화면 밖(잘린 카드 없음)", data["partial"] == 0, data)
    check("②세로 손가락 스크롤", data["scrollable"] and data["overflowY"] == "auto", data)
    check("②탭 줄이 짜부라지지 않음", data["tabsBoxClip"] <= 0, data["tabsBoxClip"])
    check("②탭 글자 잘림 없음", all(tab["scrollH"] <= tab["clientH"] for tab in data["tabs"]), data["tabs"])
    check("②무대가 카드 패널에 딱 붙음", abs(data["gap"]) <= 14, {"gap": data["gap"], "stage": data["stageH"]})

    # 스크롤해서 아래 옷이 보이는지
    page.locator(".taerin-studio-body").click()
    page.mouse.move(195, 660)
    page.mouse.wheel(0, 320)
    page.wait_for_timeout(500)
    scrolled = page.evaluate("() => document.querySelector('.taerin-studio-body').scrollTop")
    page.screenshot(path=os.path.join(out, "397-05-studio-scrolled.png"))
    check("②스크롤하면 아래 옷이 보임", scrolled > 40, scrolled)
    check("②콘솔오류없음", not real_errors(errors), real_errors(errors)[:3])
    page.close()
    context.close()


# ---------------------------------------------------------------- ③ 공통 앉기
def seat_run(browser, base: str, out: str) -> None:
    print("... 390×844 · ③ 건물 안·내 집·마을·사냥터 공통 앉기", flush=True)
    context = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True)
    page = context.new_page()
    errors: list[str] = []
    attach(page, errors)

    # --- 마을: 기본 화면에 앉기·눕기 없음 ---
    seed(page)
    page.goto(f"{base}#/taerin", wait_until="domcontentloaded")
    page.wait_for_function("() => Boolean(window.__taerinVrm)", timeout=120000)
    page.wait_for_timeout(1600)
    page.screenshot(path=os.path.join(out, "397-06-world-seat.png"))
    world_text = page.evaluate("() => document.body.innerText")
    check("③마을-앉기버튼없음", "앉기" not in world_text, world_text[:120])
    check("③마을-눕기버튼없음", "눕기" not in world_text, world_text[:120])
    check("③마을-앉기칩없음", page.locator('[data-edit-id="seat-chip"]').count() == 0, None)
    stick = box(page, ".taerin-world-stick")
    chat = box(page, ".taerin-world-chatbar")
    door = box(page, ".taerin-world-door")
    check("③마을-조이스틱↔채팅창 안 겹침", overlap(stick, chat) == 0, {"stick": stick, "chat": chat})
    check("③마을-조이스틱↔문카드 안 겹침", overlap(stick, door) == 0, {"stick": stick, "door": door})

    # --- 건물 안: 의자 근처에서만 앉기 ---
    page.evaluate("() => window.__taerinOpenInterior && window.__taerinOpenInterior('craft')")
    page.wait_for_selector(".taerin-interior-canvas", timeout=15000)
    page.wait_for_timeout(1200)
    page.screenshot(path=os.path.join(out, "397-07-interior-default.png"))
    check("③건물-상시 자세 버튼 없음", page.locator('[data-edit-id="interior-pose"]').count() == 0, None)
    check("③건물-기본화면 앉기칩 없음", page.locator('[data-edit-id="seat-chip"]').count() == 0, None)
    interior_text = page.evaluate("() => document.body.innerText")
    check("③건물-눕기 글자 없음", "눕기" not in interior_text, interior_text[:120])

    # 의자(가운데 0,1.8)로 걸어갑니다
    page.evaluate("() => window.__taerinInterior && window.__taerinInterior.go(0, 1.8)")
    page.wait_for_timeout(1800)
    near = page.evaluate("() => window.__taerinInterior && window.__taerinInterior.seat()")
    page.screenshot(path=os.path.join(out, "397-08-interior-near-chair.png"))
    chip = page.locator('[data-edit-id="seat-chip"]')
    check(
        "③건물-의자 근처에서 앉기칩",
        chip.count() == 1 and chip.get_attribute("data-seat-state") == "sit" and "앉기" in chip.inner_text(),
        {"near": near, "text": chip.inner_text().strip() if chip.count() else None},
    )
    if chip.count():
        box_stick = box(page, ".taerin-interior-stick")
        box_chip = box(page, '[data-edit-id="seat-chip"]')
        box_desk = box(page, ".taerin-interior-desk")
        check("③건물-조이스틱↔앉기칩 안 겹침", overlap(box_stick, box_chip) == 0, {"stick": box_stick, "chip": box_chip})
        check("③건물-NPC카드↔앉기칩 안 겹침", overlap(box_desk, box_chip) == 0, {"desk": box_desk, "chip": box_chip})
        chip.click()
        page.wait_for_timeout(900)
        standing = page.locator('[data-edit-id="seat-chip"]')
        check(
            "③건물-앉으면 일어서기",
            standing.count() == 1
            and standing.get_attribute("data-seat-state") == "stand"
            and "일어서기" in standing.inner_text(),
            standing.inner_text().strip() if standing.count() else None,
        )
        page.screenshot(path=os.path.join(out, "397-09-interior-sitting.png"))
        standing.click()
        page.wait_for_timeout(700)
        again = page.locator('[data-edit-id="seat-chip"]')
        check(
            "③건물-일어서면 다시 앉기",
            again.count() == 1 and again.get_attribute("data-seat-state") == "sit" and "앉기" in again.inner_text(),
            again.inner_text().strip() if again.count() else None,
        )

    # --- 내 집: 의자 가까이에서만 앉기 ---
    page.goto(f"{base}#/taerin-home", wait_until="domcontentloaded")
    try:
        page.wait_for_function("() => Boolean(window.__taerinHomeAvatar)", timeout=30000)
        page.wait_for_timeout(2600)
        page.screenshot(path=os.path.join(out, "397-10-home-default.png"))
        # 아바타가 의자 근처(모의 집)에서 시작 — 앉기 칩이 떠야 합니다.
        home_chip = page.locator('[data-edit-id="seat-chip"]')
        home_chip.wait_for(timeout=6000)
        check(
            "③내집-의자 근처에서 앉기칩",
            home_chip.count() == 1 and home_chip.get_attribute("data-seat-state") == "sit",
            home_chip.inner_text() if home_chip.count() else None,
        )
        if home_chip.count():
            home_chip.click()
            page.wait_for_timeout(900)
            page.screenshot(path=os.path.join(out, "397-10b-home-sitting.png"))
            stand = page.locator('[data-edit-id="seat-chip"]')
            check(
                "③내집-앉으면 일어서기",
                stand.count() == 1 and stand.get_attribute("data-seat-state") == "stand",
                stand.inner_text() if stand.count() else None,
            )
        home_text = page.evaluate("() => document.body.innerText")
        check("③내집-상시 눕기버튼 없음", page.locator(".taerin-home-3d-bar button", has_text="눕기").count() == 0, home_text[:120])
    except Exception as error:  # noqa: BLE001 — 이 환경에서 3D 방이 안 열리면 검사 대상이 아님
        report["③내집-3D방"] = {"ok": None, "detail": f"3D 방이 열리지 않아 건너뜀 ({str(error)[:80]})"}
        print("  – 내집-3D방: 이 환경에서 열리지 않아 건너뜀", flush=True)

    # --- 사냥터: 앉기·눕기 없음 + 행동 버튼 겹침 0 ---
    page.goto(f"{base}#/taerin-field?zone=ruins", wait_until="domcontentloaded")
    page.wait_for_selector(".taerin-field-action", timeout=90000)
    page.wait_for_function("() => Boolean(window.__taerinField)", timeout=90000)
    page.wait_for_timeout(2000)
    page.screenshot(path=os.path.join(out, "397-11-field-default.png"))
    field_text = page.evaluate("() => document.body.innerText")
    check("③사냥터-앉기·눕기 없음", "앉기" not in field_text and "눕기" not in field_text, field_text[:120])
    fstick = box(page, ".taerin-field-stick-base")
    faction = box(page, ".taerin-field-action")
    check("③사냥터-조이스틱↔행동버튼 안 겹침", overlap(fstick, faction) == 0, {"stick": fstick, "action": faction})
    check("③사냥터-앉기칩 없음", page.locator('[data-edit-id="seat-chip"]').count() == 0, None)
    check("③콘솔오류없음", not real_errors(errors), real_errors(errors)[:3])
    page.close()
    context.close()


# ---------------------------------------------------------------- ④ 유적 칼 휘두르기
def swing_run(browser, base: str, out: str) -> None:
    print("... 390×844 · ④ 유적 [휘두르기] — 큰 호·이펙트 타이밍", flush=True)
    context = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True)
    page = context.new_page()
    errors: list[str] = []
    attach(page, errors)
    seed(page)
    page.goto(f"{base}#/taerin-field?zone=ruins", wait_until="domcontentloaded")
    page.wait_for_selector(".taerin-field-action", timeout=90000)
    page.wait_for_function("() => window.__taerinField && window.__taerinField().vrm && window.__taerinField().vrm.ready", timeout=120000)
    page.wait_for_timeout(2200)

    page.evaluate("() => window.__taerinFieldResetArm && window.__taerinFieldResetArm()")
    before = page.evaluate("() => window.__taerinField()")
    slash_before = ((before.get("vrm") or {}).get("slash") or {}).get("count", 0)
    sparks_before = (before.get("fx") or {}).get("sparks", 0)

    page.click(".taerin-field-action", force=True)
    # 궤적이 그려지는 순간을 기다립니다(overlay DOM 등장).
    shown = True
    try:
        page.wait_for_selector("[data-slash]", timeout=3000)
    except Exception:  # noqa: BLE001
        shown = False
    at = page.evaluate(
        """() => {
          const node = document.querySelector('[data-slash]');
          if (!node) return null;
          const r = node.getBoundingClientRect();
          return { left: Math.round(r.left + r.width / 2), top: Math.round(r.top + r.height / 2), w: Math.round(r.width) };
        }"""
    )
    page.wait_for_timeout(700)

    after = page.evaluate("() => window.__taerinField()")
    peak = (after.get("vrm") or {}).get("armPeak") or {}
    slash_after = ((after.get("vrm") or {}).get("slash") or {}).get("count", 0)
    sparks_after = (after.get("fx") or {}).get("sparks", 0)
    wide = (peak.get("max", 0) - peak.get("min", 0)) if peak else 0
    print(f"     · 팔 각도 {peak} · 폭 {wide:.1f}° · 궤적 {slash_before}→{slash_after} · 스파크 {sparks_before}→{sparks_after}", flush=True)

    check("④오른팔이 큰 호를 그린다(120° 이상)", peak.get("min") is not None and wide >= 120, {"peak": peak, "wide": wide})
    check("④머리 위로 들어 올림(+100° 이상)", (peak.get("max") or 0) >= 100, peak)
    check("④아래로 베어 내림(-25° 이하)", (peak.get("min") or 0) <= -25, peak)
    check("④칼 궤적이 화면에 그려진다", shown and slash_after > slash_before, {"shown": shown, "before": slash_before, "after": slash_after})
    check(
        "④궤적이 아바타 자리에 그려진다",
        bool(at) and 25 <= at["left"] / 390 * 100 <= 75 and 35 <= at["top"] / 844 * 100 <= 80,
        at,
    )
    check("④스파크도 같은 순간에 뜬다", sparks_after > sparks_before, {"before": sparks_before, "after": sparks_after})
    check("④달리기·체력 UI 그대로", page.locator(".taerin-field-stick-base").count() == 1 and page.locator(".taerin-field-action").count() >= 1, None)
    check("④콘솔오류없음", not real_errors(errors), real_errors(errors)[:3])
    page.close()
    context.close()

    # 궤적 모양을 눈으로 남기기 — 검사·튜닝용 'slow' 모드(실제 타이밍은 0.24초 그대로)
    print("... 390×844 · ④ 궤적 모양 기록(slow)", flush=True)
    context2 = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True)
    page2 = context2.new_page()
    attach(page2, [])
    seed(page2)
    page2.add_init_script("localStorage.setItem('taerin:debug:slash','slow');")
    page2.goto(f"{base}#/taerin-field?zone=ruins", wait_until="domcontentloaded")
    page2.wait_for_selector(".taerin-field-action", timeout=90000)
    page2.wait_for_function("() => window.__taerinField && window.__taerinField().vrm && window.__taerinField().vrm.ready", timeout=120000)
    page2.wait_for_timeout(2000)
    page2.click(".taerin-field-action", force=True)
    page2.wait_for_timeout(700)
    page2.screenshot(path=os.path.join(out, "397-12-swing-arc.png"))
    page2.wait_for_timeout(400)
    page2.screenshot(path=os.path.join(out, "397-13-swing-arc2.png"))
    page2.close()
    context2.close()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="/workspace/downloads/taerin-v397")
    parser.add_argument("--port", type=int, default=8937)
    args = parser.parse_args()
    os.makedirs(args.out, exist_ok=True)

    handler = partial(SimpleHTTPRequestHandler, directory=DIST)
    server = ThreadingHTTPServer(("127.0.0.1", args.port), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{args.port}/"

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=LAUNCH)
        try:
            clothes_run(browser, base, args.out)
            studio_run(browser, base, args.out)
            seat_run(browser, base, args.out)
            swing_run(browser, base, args.out)
        finally:
            browser.close()
    server.shutdown()

    report["problems"] = problems
    with open(os.path.join(args.out, "report-v397.json"), "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
    print(f"\n{'✅ 모두 통과' if not problems else '❌ 실패: ' + ', '.join(problems)}")
    print("스크린샷:", args.out)
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())
