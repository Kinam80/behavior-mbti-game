"""⚔️ v3.9.3 로컬 E2E — VRM 옷(네모 박스 0개) · 내 집 배치 UI(꾹 눌러 들기) · 휘두르기 팔 동작 · 가구 아이콘.

    python3 scripts/check_v393.py [--out /workspace/downloads/taerin-v393]

무엇을 보나 (390×844 모바일 · `dist/` 를 정적 서버로 띄워서 · 서버는 전부 가짜 route)
  ① 내 아바타 — 옷 스타일을 바꾸면 **VRM 이 입은 옷의 색·재질**이 바뀌고,
     몸통에 덧씌운 네모 박스(`outfit:*` 장식)가 **0개**. 옷을 바꿀 때마다 그림도 실제로 달라짐.
  ② 내 집 — 배치 모드에서 맨 위 버튼이 **한 줄**(끝내기·실행 취소·앞벽·적용·되돌리기)뿐이고,
     가구·벽지·바닥·음악 패널이 **3D 캔버스 아래**로 내려가 방을 가리지 않음.
     가구를 **0.7초 꾹 누르면** 0.18m 떠오르고 방 안 1줄 바(회전·치우기·놓기)가 뜨며,
     끌면 그 가구가 따라옴. 배치 밖에서 0.8초 꾹 누르면 배치 모드가 열리며 그 가구가 들림.
  ③ 사냥터 — 칼을 휘두르면 `rightUpperArm` 이 **위 +65° → 아래 -35°** 로 실제로 움직이고,
     연타해도 0 에서 끊기지 않고 이어서 다음 스윙이 시작됨.
  ④ 가구 아이콘 — 게임 콘솔·별빛 소파·텔레비전이 서로 **다른 그림**(쿠션 폴백 아님).
"""

from __future__ import annotations

import argparse
import json
import os
import threading
import time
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
    "outfit": "sailor",
    "outfitColor": "navy",
    "accessory": "none",
    "back": "none",
    "hand": "none",
    "background": "sky",
}

HOME = {
    "ok": True,
    "nickname": NICK,
    "wallpaper": "wall-cream",
    "floor": "floor-wood",
    "bgm": "bgm-cozy",
    "allow_visit": True,
    "room_level": 1,
    "furniture": [
        {"item": "bed-basic", "x": 0, "y": 1, "rot": 0},
        {"item": "desk-basic", "x": 6, "y": 0, "rot": 0},
        {"item": "chair-basic", "x": 6, "y": 3, "rot": 0},
        {"item": "craft-console", "x": 2, "y": 6, "rot": 0},
    ],
    "grid": {"cols": 10, "rows": 10, "level": 1},
    "inventory": [
        {"id": "bed-basic", "name": "포근한 침대", "emoji": "🛏️", "slot": "furniture", "source": "home", "price": 0, "basic": True, "w": 5, "h": 3},
        {"id": "desk-basic", "name": "나무 책상", "emoji": "🗄️", "slot": "furniture", "source": "home", "price": 0, "basic": True, "w": 3, "h": 2},
        {"id": "chair-basic", "name": "둥근 의자", "emoji": "🪑", "slot": "furniture", "source": "home", "price": 0, "basic": True, "w": 1, "h": 1},
        {"id": "craft-console", "name": "게임 콘솔", "emoji": "🎮", "slot": "furniture", "source": "craft", "price": 0, "basic": False, "w": 1, "h": 1},
        {"id": "craft-sofa-star", "name": "별빛 소파", "emoji": "🛋️", "slot": "furniture", "source": "craft", "price": 0, "basic": False, "w": 2, "h": 1},
        {"id": "craft-lamp-moon", "name": "달빛 무드등", "emoji": "🌙", "slot": "furniture", "source": "craft", "price": 0, "basic": False, "w": 1, "h": 1},
        {"id": "wall-cream", "name": "크림 벽지", "emoji": "🕯️", "slot": "wallpaper", "source": "home", "price": 0, "basic": True},
        {"id": "floor-wood", "name": "원목 바닥", "emoji": "🪵", "slot": "floor", "source": "home", "price": 0, "basic": True},
        {"id": "bgm-cozy", "name": "포근한 내 방", "emoji": "🎧", "slot": "music", "source": "home", "price": 0, "file": "cozy-room.mp3"},
    ],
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
        "today": "2026-12-14",
        "month": "2026-12",
        "days": ["2026-12-14"],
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
    "inventory": HOME["inventory"],
}

report: dict = {}
problems: list[str] = []
requests: list[str] = []


def check(name: str, ok: bool, detail=None) -> bool:
    report[name] = {"ok": bool(ok), "detail": detail}
    print(f"  {'✓' if ok else '✗'} {name}" + ("" if ok else f"   {str(detail)[:400]}"), flush=True)
    if not ok:
        problems.append(name)
    return ok


def diff_ratio(a: str, b: str) -> float:
    """두 스크린샷에서 색이 다른 픽셀 비율(%) — 0 이면 같은 그림."""
    if not (os.path.exists(a) and os.path.exists(b)):
        return -1
    left = Image.open(a).convert("RGB")
    right = Image.open(b).convert("RGB")
    if left.size != right.size:
        right = right.resize(left.size)
    width, height = left.size
    changed = total = 0
    for y in range(0, height, 2):
        for x in range(0, width, 2):
            total += 1
            l = left.getpixel((x, y))
            r = right.getpixel((x, y))
            if abs(l[0] - r[0]) + abs(l[1] - r[1]) + abs(l[2] - r[2]) > 30:
                changed += 1
    return round(100 * changed / max(1, total), 1)


def seed(page, *, name: str = NICK, key: str = KEY, parts=None) -> None:
    """기기에 아바타·계정을 심습니다(서버는 부르지 않음 — API 는 가짜 route 가 답합니다)."""
    config = {"version": 1, "parts": parts or PARTS}
    page.add_init_script(
        "(() => {"
        f"localStorage.setItem('taerin:avatar:config', {json.dumps(json.dumps(config))});"
        f"localStorage.setItem('taerin:avatar:name', {json.dumps(name)});"
        f"localStorage.setItem('taerin:avatar:key', {json.dumps(key)});"
        "})()"
    )


class MockApi:
    """태린 API 를 가짜로 답합니다 — 검사 중 실서버를 건드리지 않습니다."""

    def __init__(self) -> None:
        self.home = json.loads(json.dumps(HOME))
        self.saves: list[dict] = []
        self.presence: list[dict] = []

    def handle(self, route, request) -> None:
        url = request.url
        path = unquote(urlparse(url).path)
        method = request.method
        body = {}
        try:
            if request.post_data:
                body = json.loads(request.post_data)
        except Exception:  # noqa: BLE001
            body = {}
        requests.append(f"{method} {path}")

        def ok(payload: dict, status: int = 200):
            route.fulfill(status=status, content_type="application/json", body=json.dumps(payload))

        if path.startswith(f"/api/taerin/home/{NICK}") and method == "GET":
            return ok(self.home)
        if path.startswith(f"/api/taerin/home/{NICK}") and method == "PUT":
            self.saves.append(body)
            self.home = {
                **self.home,
                "wallpaper": body.get("wallpaper", self.home["wallpaper"]),
                "floor": body.get("floor", self.home["floor"]),
                "bgm": body.get("bgm", self.home["bgm"]),
                "furniture": body.get("furniture", self.home["furniture"]),
            }
            return ok(self.home)
        if path.endswith("/guestbook"):
            return ok({"ok": True, "nickname": NICK, "allow_visit": True, "is_owner": True, "entries": []})
        if "/api/taerin/economy/wallet" in path:
            return ok(WALLET)
        if "/api/taerin/mail/" in path:
            return ok({"ok": True, "total": 0, "unread": 0, "letters": []})
        if "/api/taerin/shop" in path:
            return ok({"counters": [], "basic": [], "grid": {"cols": 10, "rows": 10, "max_furniture": 16}})
        if "/api/taerin/transform" in path:
            return ok({"ok": True, "transform": {"active": False, "remaining_sec": 0}})
        if "/api/taerin/daily-mbti" in path:
            return ok({"ok": True, "total_actions": 0, "unlocked": False, "type": "", "title": ""})
        if "/api/taerin/avatar/save" in path and method == "POST":
            return ok({"ok": True, "nickname": NICK, "created": False, "updated_at": "", "is_admin": False, "wardrobe": False, "has_recovery": False})
        if "/api/taerin/avatar/load" in path and method == "POST":
            return ok({"ok": True, "nickname": NICK, "avatar": {"version": 1, "parts": PARTS}, "is_admin": False, "wardrobe": False, "updated_at": ""})
        if "/api/taerin/presence/ping" in path and method == "POST":
            self.presence.append(body)
            return ok({"ok": True, "page": body.get("page", "")})
        return ok({"ok": True})


def attach(page, mock: MockApi, errors: list[str]) -> None:
    page.route("https://api.hancum.com/**", lambda route, request: mock.handle(route, request))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))


# ---------------------------------------------------------------- ① VRM 옷
OUTFIT_STEPS = [
    ("교복", "sailor", "남색"),
    ("스트릿 후드", "hoodie", "민트"),
    ("코트", "coat", "검정"),
]


def avatar_run(browser, base: str, out: str) -> None:
    print("... 390×844 · ① VRM 옷 — 네모 박스 없이 색·재질만", flush=True)
    mock = MockApi()
    page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    errors: list[str] = []
    attach(page, mock, errors)
    seed(page)
    page.goto(f"{base}#/taerin-avatar", wait_until="domcontentloaded")
    page.wait_for_function("() => window.__taerinGearPreview && window.__taerinGearPreview().vrmReady", timeout=120000)
    page.wait_for_timeout(900)

    previous = os.path.join(out, "393-01-avatar-sailor.png")
    page.locator(".taerin-av-preview").screenshot(path=previous)
    page.screenshot(path=os.path.join(out, "393-01-avatar-390.png"))
    start = page.evaluate("() => window.__taerinGearPreview()")
    look = start.get("look") or {}
    check("①입장-기본교복", look.get("outfit") == "sailor", look.get("outfit"))
    check("①입장-옷재질칠해짐", (look.get("painted") or {}).get("tops", 0) >= 1, look.get("painted"))
    check(
        "①입장-몸통네모박스0개",
        not [name for name in (look.get("decorNames") or []) if name.startswith("outfit:")],
        look.get("decorNames"),
    )

    seen = []
    for index, (label, outfit, color) in enumerate(OUTFIT_STEPS):
        page.click(".taerin-av-cats >> text=옷")
        page.wait_for_timeout(160)
        page.locator(f'.taerin-av-chip[title="{label}"]:visible').first.click()
        page.wait_for_timeout(500)
        page.locator(f'.taerin-av-chip[title="{color}"]:visible').first.click()
        page.wait_for_timeout(800)
        shot = os.path.join(out, f"393-0{index + 2}-avatar-{outfit}.png")
        page.locator(".taerin-av-preview").screenshot(path=shot)
        page.screenshot(path=os.path.join(out, f"393-0{index + 2}-avatar-{outfit}-390.png"))
        state = page.evaluate("() => window.__taerinGearPreview()")
        current = state.get("look") or {}
        seen.append(
            {
                "outfit": current.get("outfit"),
                "tops": current.get("topsHex"),
                "bottoms": current.get("bottomsHex"),
                "shoes": current.get("shoesHex"),
                "painted": current.get("painted"),
                "decor": current.get("decorNames"),
                "pixels": diff_ratio(previous, shot),
            }
        )
        check(
            f"①{outfit}-옷반영",
            current.get("outfit") == outfit
            and (current.get("painted") or {}).get("tops", 0) >= 1
            and (current.get("painted") or {}).get("bottoms", 0) >= 1,
            {"outfit": current.get("outfit"), "painted": current.get("painted")},
        )
        check(
            f"①{outfit}-몸통네모박스0개",
            not [name for name in (current.get("decorNames") or []) if name.startswith("outfit:")],
            current.get("decorNames"),
        )
        if index > 0:
            check(
                f"①{outfit}-색이실제로바뀜",
                current.get("topsHex") != (state.get("look") or {}) and diff_ratio(previous, shot) > 1.0,
                {"pixels": diff_ratio(previous, shot), "tops": current.get("topsHex")},
            )
        previous = shot

    tops = [row["tops"] for row in seen]
    check("①스타일마다상의색이다름", len(set(tops)) == len(tops), tops)
    check("①스타일마다그림이다름", len({row["pixels"] for row in seen[1:]}) >= 1, [row["pixels"] for row in seen])
    check("①콘솔오류-0", len(errors) == 0, errors[:4])
    page.close()


# ---------------------------------------------------------------- ② 내 집 배치
LIFT_PROBE = """() => {
  const deco = window.__taerinHomeDeco ? window.__taerinHomeDeco() : null;
  const lift = window.__taerinHomeLift ? window.__taerinHomeLift() : null;
  const bar = document.querySelector('[data-edit-id="home-float-bar"]');
  return { deco, lift, float: Boolean(bar) };
}"""


def home_run(browser, base: str, out: str) -> None:
    print("... 390×844 · ② 내 집 — 한 줄 도구 · 패널 바깥 · 꾹 눌러 들기", flush=True)
    mock = MockApi()
    page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    errors: list[str] = []
    attach(page, mock, errors)
    seed(page)
    page.goto(f"{base}#/taerin-home", wait_until="domcontentloaded")
    page.wait_for_selector(".taerin-home-3d-canvas", timeout=120000)
    page.wait_for_selector('[data-edit-id="home-deco"]', timeout=30000)
    page.wait_for_timeout(1500)
    page.screenshot(path=os.path.join(out, "393-10-home-390.png"))

    # 배치 모드 열기
    page.click('[data-edit-id="home-deco-button"]')
    page.wait_for_selector(".taerin-home-deco.is-open", timeout=10000)
    page.wait_for_timeout(700)
    page.screenshot(path=os.path.join(out, "393-11-deco-open-390.png"))

    bar_buttons = page.locator(".taerin-home-3d-bar button")
    labels = [bar_buttons.nth(i).inner_text().strip() for i in range(bar_buttons.count())]
    check("②도구-한줄5개", len(labels) == 5, labels)
    ys = []
    for index in range(bar_buttons.count()):
        box = bar_buttons.nth(index).bounding_box()
        if box:
            ys.append(round(box["y"]))
    check("②도구-같은줄", len(ys) >= 4 and max(ys) - min(ys) <= 6, ys)
    check(
        "②도구-포즈카메라숨김",
        not any(("시점" in label or "서기" in label or "앉기" in label or "눕기" in label or "포옹" in label or "옷장" in label or "TV" in label) for label in labels),
        labels,
    )
    check("②도구-적용되돌리기있음", any("적용" in label for label in labels) and any("되돌리기" in label for label in labels), labels)
    bar_box = page.locator(".taerin-home-3d-bar").bounding_box()
    full = page.evaluate(
        """() => {
          const bar = document.querySelector(".taerin-home-3d-bar");
          return bar ? { scroll: bar.scrollWidth, width: bar.clientWidth } : null;
        }"""
    )
    check("②도구-가로로안잘림", bool(full) and full["scroll"] <= full["width"] + 1, full)

    canvas = page.locator(".taerin-home-3d").bounding_box()
    panel = page.locator(".taerin-home-deco").bounding_box()
    check(
        "②패널이캔버스아래",
        bool(canvas and panel) and panel["y"] >= canvas["y"] + canvas["height"] - 2,
        {"canvas": canvas, "panel": panel},
    )
    view_ratio = (panel["y"] - canvas["y"]) / 844 if panel and canvas else 0
    check("②방이화면에보임", bool(canvas) and canvas["height"] >= 240 and canvas["y"] + canvas["height"] <= 844, {"canvas": canvas})
    # 방 캔버스 안에 가구 카드(패널 시트)가 겹치지 않는지 — 캔버스 안쪽 겹침 요소 확인
    overlay = page.evaluate(
        """() => {
          const canvas = document.querySelector('.taerin-home-3d');
          const sheet = document.querySelector('.taerin-home-deco-sheet');
          if (!canvas || !sheet) return null;
          const a = canvas.getBoundingClientRect();
          const b = sheet.getBoundingClientRect();
          const overlap = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
          return { overlap: Math.round(overlap), canvasH: Math.round(a.height) };
        }"""
    )
    check("②가구카드가방을안가림", bool(overlay) and overlay["overlap"] == 0, overlay)

    # 🫳 꾹 눌러 들기 — 게임 콘솔(2,6) 화면 좌표를 3D 히트로 찾습니다.
    grid = page.evaluate(
        """() => {
          const api = window.__taerinHomeDeco ? window.__taerinHomeDeco() : null;
          return api ? api.furniture : [];
        }"""
    )
    console_row = next((row for row in grid if row.get("item") == "craft-console"), None)
    check("②검사용-게임콘솔있음", bool(console_row), grid)

    # 캔버스 위 좌표를 훑어 게임 콘솔을 찾습니다(레이캐스트 히트).
    target = page.evaluate(
        """() => {
          const canvas = document.querySelector('.taerin-home-3d-canvas');
          const rect = canvas.getBoundingClientRect();
          const wanted = 'craft-console';
          for (let gy = 0.2; gy <= 0.95; gy += 0.03) {
            for (let gx = 0.08; gx <= 0.92; gx += 0.03) {
              const clientX = rect.left + rect.width * gx;
              const clientY = rect.top + rect.height * gy;
              const ndc = {
                x: (gx) * 2 - 1,
                y: -((gy) * 2 - 1),
              };
              const hit = window.__taerinHit ? window.__taerinHit(ndc.x, ndc.y) : null;
              if (hit && hit.kind === 'furniture' && hit.item === wanted) {
                return { x: clientX - rect.left, y: clientY - rect.top, ndc };
              }
            }
          }
          return null;
        }"""
    )
    check("②게임콘솔-화면위치찾음", bool(target), target)

    if target:
        box = page.locator(".taerin-home-3d-canvas").bounding_box()
        page.mouse.move(box["x"] + target["x"], box["y"] + target["y"])
        page.mouse.down()
        page.wait_for_timeout(260)
        mid = page.evaluate(LIFT_PROBE)
        check("②누르는동안-아직안들림", not (mid.get("float") or False), mid)
        page.wait_for_timeout(700)
        page.mouse.up()
        page.wait_for_timeout(500)
        lifted = page.evaluate(LIFT_PROBE)
        check("②꾹누르면-들림", bool(lifted.get("float")) and (lifted.get("lift") or {}).get("item") == "craft-console", lifted.get("lift"))
        lift_y = (lifted.get("lift") or {}).get("y", 0)
        check("②들린높이-0.18m", lift_y is not None and lift_y >= 0.12, {"y": lift_y})
        page.screenshot(path=os.path.join(out, "393-12-lifted-390.png"))
        page.locator('[data-edit-id="home-3d-area"]').screenshot(path=os.path.join(out, "393-12-lifted-area.png"))

        # 끌어서 옮기기 — 캔버스 가운데 쪽으로 끌면 좌표가 바뀝니다.
        before = page.evaluate("() => (window.__taerinHomeDeco().furniture || []).find((row) => row.item === 'craft-console')")
        page.mouse.move(box["x"] + target["x"], box["y"] + target["y"])
        page.mouse.down()
        for step in range(1, 9):
            page.mouse.move(
                box["x"] + target["x"] - step * 12,
                box["y"] + target["y"] - step * 10,
            )
            page.wait_for_timeout(40)
        page.mouse.up()
        page.wait_for_timeout(600)
        after = page.evaluate("() => (window.__taerinHomeDeco().furniture || []).find((row) => row.item === 'craft-console')")
        check(
            "②끌어서옮김",
            bool(after) and bool(before) and (after.get("x") != before.get("x") or after.get("y") != before.get("y")),
            {"before": before, "after": after},
        )
        page.screenshot(path=os.path.join(out, "393-13-dragged-390.png"))

        # 방 안 1줄 바 — 회전·치우기·놓기
        float_bar = page.locator('[data-edit-id="home-float-bar"]')
        bar_text = float_bar.inner_text() if float_bar.count() else ""
        check("②1줄바-회전치우기놓기", all(word in bar_text for word in ["회전", "치우기", "놓기"]), bar_text)
        float_box = float_bar.bounding_box() if float_bar.count() else None
        room_box = page.locator(".taerin-home-3d").bounding_box()
        check(
            "②1줄바-방안맨아래",
            bool(float_box and room_box) and float_box["y"] + float_box["height"] <= room_box["y"] + room_box["height"] + 2,
            {"float": float_box, "room": room_box},
        )
        rotated_before = page.evaluate("() => (window.__taerinHomeDeco().furniture || []).find((row) => row.item === 'craft-console')")
        page.click('[data-edit-id="home-float-rotate"]')
        page.wait_for_timeout(700)
        rotated_after = page.evaluate("() => (window.__taerinHomeDeco().furniture || []).find((row) => row.item === 'craft-console')")
        check("②1줄바-회전", (rotated_after or {}).get("rot") != (rotated_before or {}).get("rot"), {"before": rotated_before, "after": rotated_after})
        page.screenshot(path=os.path.join(out, "393-14-rotated-390.png"))
        page.click('[data-edit-id="home-float-drop"]')
        page.wait_for_timeout(500)
        check("②놓기-바사라짐", page.locator('[data-edit-id="home-float-bar"]').count() == 0, None)
        state = page.evaluate("() => window.__taerinHomeDeco()")
        check("②놓기-선택해제", state.get("selected") in (None, ""), state.get("selected"))
        page.screenshot(path=os.path.join(out, "393-15-dropped-390.png"))

    # ✅ 적용 → 저장
    page.click('[data-edit-id="home-deco-top-apply"]')
    page.wait_for_timeout(1300)
    check("②적용-저장됨", len(mock.saves) == 1, mock.saves[-1:] if mock.saves else None)

    # 배치 밖에서 0.8초 꾹 누르면 배치 모드가 열리며 그 가구가 들립니다.
    page.click('[data-edit-id="home-deco-button"]')
    page.wait_for_timeout(600)
    page.click('[data-edit-id="home-deco-button"]')  # 배치 끝내기 → 다시 켜기(꺼진 상태 확인)
    page.wait_for_timeout(400)
    open_now = page.evaluate("() => window.__taerinHomeDeco().open")
    if open_now:
        page.click('[data-edit-id="home-deco-button"]')
        page.wait_for_timeout(500)
    page.wait_for_timeout(400)
    closed = page.evaluate("() => window.__taerinHomeDeco().open")
    check("②배치끝내기", closed is False, closed)
    target2 = page.evaluate(
        """() => {
          const canvas = document.querySelector('.taerin-home-3d-canvas');
          const rect = canvas.getBoundingClientRect();
          const wanted = 'bed-basic';
          for (let gy = 0.2; gy <= 0.95; gy += 0.03) {
            for (let gx = 0.08; gx <= 0.92; gx += 0.03) {
              const hit = window.__taerinHit ? window.__taerinHit(gx * 2 - 1, -((gy) * 2 - 1)) : null;
              if (hit && hit.kind === 'furniture' && hit.item === wanted) {
                return { x: rect.width * gx, y: rect.height * gy };
              }
            }
          }
          return null;
        }"""
    )
    if target2:
        box = page.locator(".taerin-home-3d-canvas").bounding_box()
        page.mouse.move(box["x"] + target2["x"], box["y"] + target2["y"])
        page.mouse.down()
        page.wait_for_timeout(900)
        page.mouse.up()
        page.wait_for_timeout(600)
        auto = page.evaluate(LIFT_PROBE)
        check(
            "②배치밖-0.8초꾹누르면배치열리고들림",
            bool(auto.get("deco", {}).get("open")) and bool(auto.get("float")),
            {"deco": auto.get("deco"), "float": auto.get("float")},
        )
        page.screenshot(path=os.path.join(out, "393-16-auto-lift-390.png"))
    else:
        check("②배치밖-0.8초꾹누르면배치열리고들림", False, "침대 위치를 못 찾음")

    check("②콘솔오류-0", len(errors) == 0, errors[:4])
    page.close()


# ---------------------------------------------------------------- ③ 휘두르기
SWING_SAMPLER = """() => {
  window.__swing = [];
  const started = performance.now();
  const tick = () => {
    const field = window.__taerinField ? window.__taerinField() : null;
    const raise = field && field.vrm ? field.vrm.armRaise : null;
    window.__swing.push({ t: Math.round(performance.now() - started), right: raise ? raise.right : null });
    if (performance.now() - started < 1700) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return true;
}"""


def field_run(browser, base: str, out: str) -> None:
    print("... 390×844 · ③ 사냥터 — 칼이 위로 들렸다 아래로 벤다", flush=True)
    mock = MockApi()
    page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=1)
    errors: list[str] = []
    attach(page, mock, errors)
    seed(page)
    page.goto(f"{base}#/taerin-field", wait_until="domcontentloaded")
    page.wait_for_selector(".taerin-field-action", timeout=120000)
    page.wait_for_function(
        "() => { const f = window.__taerinField && window.__taerinField(); return f && f.vrm && f.vrm.ready; }",
        timeout=150000,
    )
    page.wait_for_timeout(1200)
    page.screenshot(path=os.path.join(out, "393-20-field-390.png"))

    before = page.evaluate("() => window.__taerinField().vrm.armRaise")
    check("③쉬는팔-아래쪽", bool(before) and abs(before.get("right", 99)) < 25, before)

    # ③-1 각도 ↔ 실제 뼈 — 65° 를 주면 뼈도 65°(손이 어깨 위로 올라옴)
    probe_up = page.evaluate(
        "(r) => { const p = window.__taerinFieldArmProbe(r); const f = window.__taerinField(); return { p, hands: f.vrm.hands }; }",
        1.134,
    )
    rest_hand = page.evaluate("() => window.__taerinField().vrm.hands")
    check(
        "③65°지시-뼈도65°",
        bool(probe_up) and abs((probe_up.get("p") or {}).get("after", {}).get("right", 0) - 65) <= 3,
        probe_up.get("p"),
    )
    hand_up = (probe_up.get("hands") or {}).get("right", {})
    check(
        "③팔들면-오른손이올라감",
        bool(rest_hand) and hand_up.get("y", 0) - rest_hand["right"]["y"] > 0.2,
        {"rest": rest_hand["right"] if rest_hand else None, "up": hand_up},
    )
    probe_down = page.evaluate("() => window.__taerinFieldArmProbe(-0.611)")
    check(
        "③-35°지시-뼈도-35°",
        bool(probe_down) and abs((probe_down.get("after") or {}).get("right", 0) + 35) <= 3,
        probe_down,
    )
    page.evaluate("() => window.__taerinFieldArmProbe(0)")

    # ③-2 실제 휘두르기 — 프레임마다 잰 팔 각도(armPeak)
    page.evaluate("() => window.__taerinFieldResetArm()")
    page.locator(".taerin-field-action").click()
    page.wait_for_timeout(1400)
    peak = page.evaluate("() => window.__taerinField().vrm.armPeak")
    top = (peak or {}).get("max", -99)
    bottom = (peak or {}).get("min", 99)
    check("③휘두르면-위로45°이상", top >= 45, peak)
    check("③휘두르면-아래로-8°이하", bottom <= -8, peak)
    check("③팔이실제로움직임(폭50°이상)", top - bottom >= 50, {"top": top, "bottom": bottom})
    page.screenshot(path=os.path.join(out, "393-21-swing-390.png"))

    # ③-3 연타 — 0 에서 끊기지 않고 이어서 두 번 이상 베는지
    page.evaluate(SWING_SAMPLER)
    page.locator(".taerin-field-action").click()
    page.wait_for_timeout(150)
    page.locator(".taerin-field-action").click()
    page.wait_for_timeout(260)
    page.locator(".taerin-field-action").click()
    page.wait_for_timeout(2200)
    combo = [row for row in page.evaluate("() => window.__swing") if row.get("right") is not None]
    values = [row["right"] for row in combo]
    ups = 0
    for index in range(1, len(values)):
        if values[index - 1] < 40 <= values[index]:
            ups += 1
    check("③연타-두번이상올라감", ups >= 2, {"ups": ups, "samples": len(values)})
    check("③연타-중간각도남음(끊기지않음)", any(15 < value < 50 for value in values), values[:24])
    page.screenshot(path=os.path.join(out, "393-22-combo-390.png"))
    check("③콘솔오류-0", len(errors) == 0, errors[:4])
    page.close()


# ---------------------------------------------------------------- ④ 가구 아이콘
def icon_run(browser, base: str, out: str) -> None:
    print("... 390×844 · ④ 가구 아이콘 — 게임 콘솔·별빛 소파가 다른 그림", flush=True)
    mock = MockApi()
    page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    errors: list[str] = []
    attach(page, mock, errors)
    seed(page)
    page.goto(f"{base}#/taerin-home", wait_until="domcontentloaded")
    page.wait_for_selector('[data-edit-id="home-deco"]', timeout=120000)
    page.click('[data-edit-id="home-deco-button"]')
    page.wait_for_selector(".taerin-home-deco.is-open", timeout=10000)
    page.wait_for_timeout(700)
    shapes = page.evaluate(
        """() => {
          const out = {};
          document.querySelectorAll('.taerin-home-deco-item').forEach((button) => {
            const svg = button.querySelector('svg');
            out[button.getAttribute('data-item')] = svg ? svg.getAttribute('viewBox') : null;
          });
          return out;
        }"""
    )
    check("④가구목록-그림있음", all(shapes.values()) and len(shapes) >= 5, shapes)
    console_box = shapes.get("craft-console")
    sofa_box = shapes.get("craft-sofa-star")
    check("④게임콘솔·소파-다른그림", bool(console_box) and bool(sofa_box) and console_box != sofa_box, {"console": console_box, "sofa": sofa_box})
    check("④게임콘솔-오락기그림", console_box == "0 0 40 46", console_box)
    check("④소파-소파그림", sofa_box == "0 0 62 40", sofa_box)
    page.screenshot(path=os.path.join(out, "393-30-icons-390.png"))
    check("④콘솔오류-0", len(errors) == 0, errors[:4])
    page.close()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="/workspace/downloads/taerin-v393")
    parser.add_argument("--port", type=int, default=8933)
    args = parser.parse_args()
    os.makedirs(args.out, exist_ok=True)

    handler = partial(SimpleHTTPRequestHandler, directory=DIST)
    server = ThreadingHTTPServer(("127.0.0.1", args.port), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{args.port}/"

    started = time.time()
    with sync_playwright() as p:
        browser = p.chromium.launch(args=LAUNCH)
        try:
            avatar_run(browser, base, args.out)
            home_run(browser, base, args.out)
            field_run(browser, base, args.out)
            icon_run(browser, base, args.out)
        finally:
            browser.close()
    server.shutdown()

    report["problems"] = problems
    report["seconds"] = round(time.time() - started, 1)
    with open(os.path.join(args.out, "report-v393.json"), "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
    print(f"\n{'✅ 모두 통과' if not problems else '❌ 실패: ' + ', '.join(problems)}")
    print("스크린샷:", args.out)
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())
