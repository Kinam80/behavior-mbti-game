"""🏠 v3.9.2 로컬 E2E — 방 안쪽 가구 바 · 제작 자동 분류 · 접속 키/복구 질문 · 관리실 1111 · QA 방문자 제외.

    python3 scripts/check_v392.py [--out /workspace/downloads/taerin-v392]

무엇을 보나 (390×844 모바일 · `dist/` 를 정적 서버로 띄워서)
  ① 내 집 — `🛋️ 가구 배치` 를 누르면 **3D 방 안쪽 아래**에 가구·벽지·바닥·음악 슬림 바가
     가로 한 줄로 펴지고, 방을 보면서 미리보기(아직 저장 안 됨) → `[✅ 적용하기]` 로 확정,
     `[↩️ 되돌리기]` 로 직전 모습 복구. 놓인 가구를 고르면 옮기기·회전·치우기,
     다른 가구를 누르면 그 자리에 교체되는지.
  ② 계정 — `🔑 접속 키 변경`, `🧩 복구 질문`(경고 + 동의 체크 필수), `❓ 비밀번호 찾기`.
  ③ 관리실 — 닉네임 목록에서 `[🔑 접속 키 초기화]` → 두 번 눌러 **1111** 로 초기화.
  ④ QA — `?qa=1` / `navigator.webdriver` 로 들어온 점검 접속은 방문자 ping 을 보내지 않음.

서버는 전부 가짜(fetch route)로 대신합니다 — **실서버에 아바타를 만들거나 바꾸지 않습니다.**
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
        {"item": "jukebox-basic", "x": 2, "y": 6, "rot": 0},
    ],
    "grid": {"cols": 10, "rows": 10, "level": 1},
    "inventory": [
        {"id": "bed-basic", "name": "포근한 침대", "emoji": "🛏️", "slot": "furniture", "source": "home", "price": 0, "basic": True, "w": 5, "h": 3},
        {"id": "desk-basic", "name": "나무 책상", "emoji": "🗄️", "slot": "furniture", "source": "home", "price": 0, "basic": True, "w": 3, "h": 2},
        {"id": "chair-basic", "name": "둥근 의자", "emoji": "🪑", "slot": "furniture", "source": "home", "price": 0, "basic": True, "w": 1, "h": 1},
        {"id": "jukebox-basic", "name": "주크박스", "emoji": "🎵", "slot": "furniture", "source": "home", "price": 0, "basic": True, "w": 2, "h": 2},
        {"id": "craft-sofa-star", "name": "별빛 소파", "emoji": "🛋️", "slot": "furniture", "source": "craft", "price": 0, "basic": False, "w": 2, "h": 1},
        {"id": "craft-lamp-moon", "name": "달빛 무드등", "emoji": "🌙", "slot": "furniture", "source": "craft", "price": 0, "basic": False, "w": 1, "h": 1},
        {"id": "wall-cream", "name": "크림 벽지", "emoji": "🕯️", "slot": "wallpaper", "source": "home", "price": 0, "basic": True},
        {"id": "wall-starlight", "name": "별빛 벽지", "emoji": "🌟", "slot": "wallpaper", "source": "home", "price": 3},
        {"id": "wall-cherry", "name": "벚꽃 벽지", "emoji": "🌸", "slot": "wallpaper", "source": "home", "price": 3},
        {"id": "floor-wood", "name": "원목 바닥", "emoji": "🪵", "slot": "floor", "source": "home", "price": 0, "basic": True},
        {"id": "floor-mint", "name": "민트 타일", "emoji": "🟩", "slot": "floor", "source": "home", "price": 2},
        {"id": "bgm-cozy", "name": "포근한 내 방", "emoji": "🎧", "slot": "music", "source": "home", "price": 0, "file": "cozy-room.mp3"},
        {"id": "bgm-village", "name": "별빛 마을 산책", "emoji": "🌠", "slot": "music", "source": "home", "price": 2, "file": "village-walk.mp3"},
    ],
}

WALLET = {
    "nickname": NICK,
    "stars": 5,
    "earned_total": 9,
    "spent_total": 4,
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

MASTER = {
    "ok": True,
    "zones": [],
    "items": [
        {"id": "iron-ingot", "name": "철괴", "emoji": "🔩", "kind": "processed", "desc": "", "paths": [], "used_in": []},
        {"id": "plank", "name": "판자", "emoji": "🟫", "kind": "processed", "desc": "", "paths": [], "used_in": []},
        {"id": "quartz", "name": "석영", "emoji": "💠", "kind": "material", "desc": "", "paths": [], "used_in": []},
        {
            "id": "craft-sword-moon",
            "name": "달빛 장검",
            "emoji": "🗡️",
            "kind": "weapon",
            "desc": "",
            "gear": "weapon-moon-blade",
            "storage": {"id": "gear", "label": "무기·갑옷 장비칸", "emoji": "⚔️", "where": "", "message": ""},
            "paths": [],
            "used_in": [],
        },
        {
            "id": "craft-outfit-apron",
            "name": "공방 앞치마",
            "emoji": "🧵",
            "kind": "outfit",
            "desc": "",
            "part": "outfit",
            "value": "overalls|butter",
            "storage": {"id": "closet", "label": "옷장", "emoji": "👗", "where": "", "message": ""},
            "paths": [],
            "used_in": [],
        },
    ],
    "recipes": [
        {
            "id": "build-sword-moon",
            "station": "build",
            "out": "craft-sword-moon",
            "out_name": "달빛 장검",
            "out_emoji": "🗡️",
            "out_kind": "weapon",
            "out_qty": 1,
            "cost": [{"item": "iron-ingot", "qty": 1, "name": "철괴", "emoji": "🔩"}],
        },
        {
            "id": "build-outfit-apron",
            "station": "build",
            "out": "craft-outfit-apron",
            "out_name": "공방 앞치마",
            "out_emoji": "🧵",
            "out_kind": "outfit",
            "out_qty": 1,
            "cost": [{"item": "plank", "qty": 1, "name": "판자", "emoji": "🟫"}],
        },
    ],
    "tools": {},
    "kinds": {"weapon": "무기", "outfit": "옷·소품"},
}

CRAFT_STATE = {
    "ok": True,
    "nickname": NICK,
    "inventory": [
        {"id": "iron-ingot", "name": "철괴", "emoji": "🔩", "kind": "processed", "qty": 3},
        {"id": "plank", "name": "판자", "emoji": "🟫", "kind": "processed", "qty": 3},
    ],
    "counts": {"iron-ingot": 3, "plank": 3},
    "cooldowns": {},
    "today": {"gather": 0, "hunt": 0},
    "stars": 5,
}

report: dict = {}
problems: list[str] = []
requests: list[str] = []


def check(name: str, ok: bool, detail=None) -> bool:
    report[name] = {"ok": bool(ok), "detail": detail}
    print(f"  {'✓' if ok else '✗'} {name}" + ("" if ok else f"   {str(detail)[:300]}"), flush=True)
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


def seed(page, *, name: str = NICK, key: str = KEY, admin_console: bool = False, parts=None) -> None:
    """기기에 아바타·계정을 심습니다(서버는 부르지 않음 — API 는 가짜 route 가 답합니다)."""
    config = {"version": 1, "parts": parts or PARTS}
    admin = "localStorage.setItem('taerin:admin:console','1');" if admin_console else ""
    passkey = "sessionStorage.setItem('taerin:avatar:admin-key','123');" if admin_console else ""
    page.add_init_script(
        "(() => {"
        f"localStorage.setItem('taerin:avatar:config', {json.dumps(json.dumps(config))});"
        f"localStorage.setItem('taerin:avatar:name', {json.dumps(name)});"
        f"localStorage.setItem('taerin:avatar:key', {json.dumps(key)});"
        f"{admin}{passkey}"
        "})()"
    )


class MockApi:
    """태린 API 를 가짜로 답합니다 — 검사 중 실서버를 건드리지 않습니다."""

    def __init__(self) -> None:
        self.home = json.loads(json.dumps(HOME))
        self.saves: list[dict] = []
        self.avatar: dict = {"key": KEY, "question": "", "answer": ""}
        self.avatar_calls: list[dict] = []
        self.presence: list[dict] = []
        self.admin_resets: list[str] = []
        self.craft_toasts: list[str] = []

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

        # --- 내 집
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
        if "/api/taerin/craft/master" in path:
            return ok(MASTER)
        if "/api/taerin/craft/state" in path:
            return ok(CRAFT_STATE)
        if "/api/taerin/craft/build" in path:
            recipe = body.get("recipe", "")
            if "outfit" in recipe:
                made = {
                    "item": "craft-outfit-apron",
                    "name": "공방 앞치마",
                    "emoji": "🧵",
                    "kind": "outfit",
                    "qty": 1,
                    "goes_to_home": False,
                    "storage": {
                        "id": "closet",
                        "label": "옷장",
                        "emoji": "👗",
                        "where": "내 집 › 👗 옷장",
                        "message": "옷장에 넣었어요 — 내 집 옷장에서 바로 입을 수 있어요",
                    },
                }
                self.craft_toasts.append("옷장")
            else:
                made = {
                    "item": "craft-sword-moon",
                    "name": "달빛 장검",
                    "emoji": "🗡️",
                    "kind": "weapon",
                    "qty": 1,
                    "goes_to_home": False,
                    "storage": {
                        "id": "gear",
                        "label": "무기·갑옷 장비칸",
                        "emoji": "⚔️",
                        "where": "내 아바타 › ⚔️ 무기·갑옷",
                        "message": "무기·갑옷 장비칸에 넣었어요 — 아바타에서 바로 낄 수 있어요",
                        "equipped": True,
                        "slot": "weapon",
                    },
                }
                self.craft_toasts.append("장비칸")
            return ok({"ok": True, "recipe": MASTER["recipes"][0], "made": made, "inventory": CRAFT_STATE["inventory"]})

        # --- 아바타 계정
        if path == "/api/taerin/avatar/save" and method == "POST":
            self.avatar_calls.append({"path": "save", "body": body})
            if body.get("recovery_question") and not body.get("recovery_agree"):
                return ok({"detail": "복구 질문을 저장하려면 경고를 읽고 동의해 주세요."}, 400)
            if body.get("recovery_question"):
                self.avatar["question"] = body["recovery_question"]
                self.avatar["answer"] = body.get("recovery_answer", "")
            return ok(
                {
                    "ok": True,
                    "nickname": body.get("nickname", NICK),
                    "created": False,
                    "updated_at": "2026-12-14T10:00:00+09:00",
                    "is_admin": False,
                    "wardrobe": False,
                    "has_recovery": bool(self.avatar["question"]),
                    "recovery_question": self.avatar["question"],
                }
            )
        if path == "/api/taerin/avatar/key/change" and method == "POST":
            self.avatar_calls.append({"path": "key/change", "body": body})
            if body.get("key") != self.avatar["key"]:
                return ok({"detail": "지금 쓰는 접속 키가 맞지 않아요."}, 403)
            self.avatar["key"] = body.get("new_key", self.avatar["key"])
            return ok({"ok": True, "nickname": body.get("nickname"), "changed": True, "message": "접속 키를 바꿨어요 — 다음부터 새 키로 들어오세요"})
        if path == "/api/taerin/avatar/recovery/question" and method == "POST":
            self.avatar_calls.append({"path": "recovery/question", "body": body})
            return ok(
                {
                    "ok": True,
                    "nickname": NICK,
                    "question": self.avatar["question"] or "내가 가장 좋아하는 색은?",
                    "has_recovery": True,
                    "message": "",
                }
            )
        if path == "/api/taerin/avatar/recovery/set" and method == "POST":
            self.avatar_calls.append({"path": "recovery/set", "body": body})
            if not body.get("agree"):
                return ok({"detail": "경고를 읽고 동의해 주세요."}, 400)
            self.avatar["question"] = body.get("recovery_question", "")
            self.avatar["answer"] = body.get("recovery_answer", "")
            return ok({"ok": True, "nickname": NICK, "recovery_question": self.avatar["question"], "has_recovery": True, "message": "복구 질문을 저장했어요"})
        if path == "/api/taerin/avatar/recovery/reset" and method == "POST":
            self.avatar_calls.append({"path": "recovery/reset", "body": body})
            if not body.get("agree"):
                return ok({"detail": "동의가 필요해요."}, 400)
            return ok({"ok": True, "nickname": NICK, "changed": True, "message": "새 접속 키를 정했어요 — 이제 그 키로 들어오세요"})
        if path == "/api/taerin/avatar/load" and method == "POST":
            return ok({"ok": True, "nickname": NICK, "avatar": {"version": 1, "parts": PARTS}, "is_admin": False, "wardrobe": False, "updated_at": ""})

        # --- 관리실
        if path == "/api/taerin/admin/avatars" and method == "GET":
            return ok(
                {
                    "ok": True,
                    "avatars": [
                        {"nickname": "기남", "is_admin": False, "created_at": "2026-12-10T10:00:00", "updated_at": "2026-12-14T09:00:00", "has_recovery": True},
                        {"nickname": "형님", "is_admin": False, "created_at": "2026-12-11T10:00:00", "updated_at": "2026-12-13T09:00:00", "has_recovery": False},
                    ],
                    "total": 2,
                    "reset_key": "1111",
                }
            )
        if path == "/api/taerin/admin/avatars/key-reset" and method == "POST":
            self.admin_resets.append(body.get("nickname", ""))
            return ok({"ok": True, "nickname": body.get("nickname"), "reset_key": "1111", "message": f"{body.get('nickname')} 님의 접속 키를 1111 로 초기화했어요"})
        if path == "/api/taerin/admin/overview":
            return ok({"ok": True, "reports": {"open": 0, "total": 0}, "sanctions": {"banned": 0, "muted": 0}, "password_changed": False, "wallets": {}, "actions": []})

        # --- 접속 현황
        if path == "/api/taerin/presence/ping" and method == "POST":
            self.presence.append(body)
            return ok({"ok": True, "page": body.get("page", "")})

        return ok({"ok": True})


def attach(page, mock: MockApi, errors: list[str]) -> None:
    page.route("https://api.hancum.com/**", lambda route, request: mock.handle(route, request))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))


def home_run(browser, base: str, out: str) -> None:
    print("... 390×844 · 내 집 방 안쪽 가구 바", flush=True)
    mock = MockApi()
    page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    errors: list[str] = []
    attach(page, mock, errors)
    seed(page)
    page.goto(f"{base}#/taerin-home", wait_until="domcontentloaded")
    page.wait_for_selector(".taerin-home-3d-canvas", timeout=90000)
    page.wait_for_selector('[data-edit-id="home-deco"]', timeout=30000)
    page.wait_for_timeout(1200)
    page.screenshot(path=os.path.join(out, "392-01-home-390.png"))

    bar = page.locator(".taerin-home-deco-bar")
    check("바-3D방안에있음", bar.count() > 0, bar.count())
    box_area = page.locator('[data-edit-id="home-3d-area"]').bounding_box()
    box_bar = bar.bounding_box()
    check(
        "바-방화면안쪽아래",
        bool(box_area and box_bar)
        and box_bar["y"] > box_area["y"] + box_area["height"] * 0.6
        and box_bar["y"] + box_bar["height"] <= box_area["y"] + box_area["height"] + 2,
        {"area": box_area, "bar": box_bar},
    )

    # 접힌 상태 — 탭 4개가 한 줄, 아이템 줄은 없음
    tabs = bar.locator("button")
    ys = []
    for index in range(min(4, tabs.count())):
        box = tabs.nth(index).bounding_box()
        if box:
            ys.append(round(box["y"]))
    check("탭-가로한줄", len(ys) >= 4 and max(ys) - min(ys) <= 4, ys)
    check("접힘-아이템줄없음", page.locator(".taerin-home-deco-strip").count() == 0, None)

    # 🛋️ 가구 배치 → 펼침(방 안쪽 아래)
    page.click('[data-edit-id="home-deco-button"]')
    page.wait_for_selector(".taerin-home-deco.is-open", timeout=10000)
    page.wait_for_timeout(400)
    check("펼침-아이템줄", page.locator(".taerin-home-deco-strip").count() > 0, None)
    check("펼침-조이스틱숨김", page.locator(".taerin-home-3d-joy").is_hidden(), None)
    box_sheet = page.locator(".taerin-home-deco-sheet").bounding_box()
    check(
        "펼침-시트가방안쪽",
        bool(box_sheet and box_area)
        and box_sheet["y"] + box_sheet["height"] <= box_area["y"] + box_area["height"] + 2
        and box_sheet["y"] > box_area["y"],
        {"sheet": box_sheet},
    )
    page.screenshot(path=os.path.join(out, "392-02-deco-open-390.png"))

    room = page.locator(".taerin-home-3d")
    before = os.path.join(out, "392-03-before-wallpaper.png")
    room.screenshot(path=before)

    # 🎨 벽지 탭 → 다른 벽지 = 방 안에서 즉시 미리보기
    page.click('[data-edit-id="home-deco-tab-wallpaper"]')
    page.wait_for_timeout(250)
    page.click('.taerin-home-deco-item[data-item="wall-starlight"]')
    page.wait_for_timeout(900)
    after = os.path.join(out, "392-04-preview-wallpaper.png")
    room.screenshot(path=after)
    changed = diff_ratio(before, after)
    check("벽지-방안미리보기", changed > 1.0, {"pixels": changed})
    check("미리보기-아직저장안됨", len(mock.saves) == 0, mock.saves)
    check(
        "미리보기-안내보임",
        "미리보기" in page.locator(".taerin-home-deco-pending").inner_text(),
        page.locator(".taerin-home-deco-pending").inner_text(),
    )
    page.screenshot(path=os.path.join(out, "392-05-preview-390.png"))

    # ✅ 적용하기 → 저장 + 토스트
    page.click('[data-edit-id="home-deco-apply"]')
    page.wait_for_timeout(1200)
    check("적용-저장됨", len(mock.saves) == 1 and mock.saves[0]["wallpaper"] == "wall-starlight", mock.saves)
    toast = page.locator(".taerin-home-3d-toast")
    check("적용-토스트", toast.count() > 0 and "적용" in toast.inner_text(), toast.inner_text() if toast.count() else None)
    check("적용-미리보기해제", page.locator(".taerin-home-deco-pending").count() == 0, None)
    applied_shot = os.path.join(out, "392-06-applied.png")
    room.screenshot(path=applied_shot)
    page.screenshot(path=os.path.join(out, "392-06-applied-390.png"))

    # 다시 바꾼 뒤 ↩️ 되돌리기 → 적용본으로
    page.click('[data-edit-id="home-deco-tab-wallpaper"]')
    page.wait_for_timeout(200)
    page.click('.taerin-home-deco-item[data-item="wall-cherry"]')
    page.wait_for_timeout(800)
    preview_shot = os.path.join(out, "392-07-preview-cherry.png")
    room.screenshot(path=preview_shot)
    check("되돌리기-전-미리보기바뀜", diff_ratio(applied_shot, preview_shot) > 1.0, diff_ratio(applied_shot, preview_shot))
    page.click('[data-edit-id="home-deco-revert"]')
    page.wait_for_timeout(900)
    reverted = os.path.join(out, "392-08-reverted.png")
    room.screenshot(path=reverted)
    state = page.evaluate("() => window.__taerinHomeDeco ? window.__taerinHomeDeco() : null")
    check(
        "되돌리기-적용본복귀",
        bool(state) and state.get("wallpaper") == "wall-starlight" and state.get("pending") is False,
        {"state": state, "pixels": diff_ratio(applied_shot, reverted)},
    )
    check("되돌리기-저장안함", len(mock.saves) == 1, mock.saves)

    # 🛋️ 놓인 가구를 고르면 옮기기·회전·치우기
    page.click('[data-edit-id="home-deco-tab-furniture"]')
    page.wait_for_timeout(250)
    page.click('.taerin-home-deco-item[data-item="desk-basic"]')
    page.wait_for_timeout(600)
    check("가구-고르면동작줄", page.locator('[data-edit-id="home-deco-rotate"]').count() > 0, None)
    before_rotate = os.path.join(out, "392-09-desk.png")
    room.screenshot(path=before_rotate)
    desk_before = page.evaluate(
        "() => (window.__taerinHomeDeco ? window.__taerinHomeDeco().furniture : []).find((row) => row.item === 'desk-basic')"
    )
    page.click('[data-edit-id="home-deco-rotate"]')
    page.wait_for_timeout(900)
    after_rotate = os.path.join(out, "392-10-desk-rotated.png")
    room.screenshot(path=after_rotate)
    desk_after = page.evaluate(
        "() => (window.__taerinHomeDeco ? window.__taerinHomeDeco().furniture : []).find((row) => row.item === 'desk-basic')"
    )
    rotated = diff_ratio(before_rotate, after_rotate)
    check(
        "가구-회전미리보기",
        rotated > 0.15 and bool(desk_after) and desk_after.get("rot") != (desk_before or {}).get("rot"),
        {"pixels": rotated, "before": desk_before, "after": desk_after},
    )
    page.screenshot(path=os.path.join(out, "392-10-selected-390.png"))

    # 다른 가구를 누르면 **그 자리에 교체**
    page.click('.taerin-home-deco-item[data-item="craft-lamp-moon"]')
    page.wait_for_timeout(800)
    replaced = page.evaluate("() => window.__taerinHomeDeco ? window.__taerinHomeDeco() : null")
    toast_text = page.locator(".taerin-home-3d-toast").inner_text() if page.locator(".taerin-home-3d-toast").count() else ""
    replaced_row = next(
        (row for row in (replaced or {}).get("furniture", []) if row.get("item") == "craft-lamp-moon"), None
    )
    check(
        "가구-다른가구로교체",
        bool(replaced_row)
        and replaced_row.get("x") == (desk_before or {}).get("x")
        and replaced_row.get("y") == (desk_before or {}).get("y"),
        {"state": replaced, "toast": toast_text, "desk_before": desk_before},
    )
    page.screenshot(path=os.path.join(out, "392-11-replaced-390.png"))

    # 적용 → 저장된 가구 목록이 바뀌었는지
    page.click('[data-edit-id="home-deco-apply"]')
    page.wait_for_timeout(1200)
    items = [row["item"] for row in (mock.saves[-1]["furniture"] if mock.saves else [])]
    check(
        "가구-적용저장",
        "craft-lamp-moon" in items and "desk-basic" not in items,
        {"furniture": items, "saves": len(mock.saves)},
    )
    page.screenshot(path=os.path.join(out, "392-12-furniture-applied-390.png"))

    check("내집-콘솔오류-0", len(errors) == 0, errors[:4])
    page.close()


def avatar_run(browser, base: str, out: str) -> None:
    print("... 390×844 · 🔑 접속 키 변경 · 🧩 복구 질문 · ❓ 비밀번호 찾기", flush=True)
    mock = MockApi()
    page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    errors: list[str] = []
    attach(page, mock, errors)
    seed(page)
    page.goto(f"{base}#/taerin-avatar", wait_until="domcontentloaded")
    page.wait_for_selector('[data-edit-id="av-account"]', timeout=60000)
    page.wait_for_timeout(700)

    # 🔑 계정 카드 펼치기
    page.click('[data-edit-id="av-account"] button.taerin-av-account-toggle')
    page.wait_for_selector('[data-edit-id="av-key-change"]', timeout=10000)
    page.screenshot(path=os.path.join(out, "392-20-account-390.png"))

    # 1) 접속 키 변경
    page.click('[data-edit-id="av-key-change"]')
    page.wait_for_selector('[data-edit-id="av-key-change-go"]', timeout=10000)
    fields = page.locator(".taerin-av-keybox input[type=password]")
    fields.nth(0).fill(KEY)
    fields.nth(1).fill("2222b")
    fields.nth(2).fill("2222b")
    page.click('[data-edit-id="av-key-change-go"]')
    page.wait_for_timeout(900)
    key_call = [call for call in mock.avatar_calls if call["path"] == "key/change"]
    status = page.locator(".taerin-av-status").inner_text() if page.locator(".taerin-av-status").count() else ""
    check(
        "접속키변경-서버저장",
        bool(key_call) and key_call[0]["body"]["key"] == KEY and key_call[0]["body"]["new_key"] == "2222b",
        key_call,
    )
    check("접속키변경-안내", "바꿨" in status, status)
    page.screenshot(path=os.path.join(out, "392-21-key-changed-390.png"))

    # 2) 복구 질문 — 동의 체크 없이는 저장 안 됨
    page.click('text=🧩 복구 질문')
    page.wait_for_selector('[data-edit-id="av-recovery-save"]', timeout=10000)
    page.fill(".taerin-av-keybox input[placeholder='예: 내가 가장 좋아하는 색은?']", "내가 가장 좋아하는 색은?")
    page.fill(".taerin-av-keybox input[placeholder='나만 아는 답']", "하늘색")
    warning = page.locator(".taerin-av-warn").first.inner_text()
    check(
        "복구질문-경고문구",
        "잊어버리면 영영 계정을 찾을 수 없" in warning,
        warning,
    )
    check("복구질문-동의체크있음", page.locator('[data-edit-id="av-recovery-agree"]').count() > 0, None)
    page.click('[data-edit-id="av-recovery-save"]')
    page.wait_for_timeout(600)
    denied = [call for call in mock.avatar_calls if call["path"] == "recovery/set"]
    notice = page.locator(".taerin-av-keybox-note").first.inner_text() if page.locator(".taerin-av-keybox-note").count() else ""
    check("복구질문-동의없이는안됨", not denied and "동의" in notice, {"calls": denied, "notice": notice})
    page.screenshot(path=os.path.join(out, "392-22-recovery-warn-390.png"))
    page.check('[data-edit-id="av-recovery-agree"]')
    page.screenshot(path=os.path.join(out, "392-23-recovery-agree-390.png"))
    page.click('[data-edit-id="av-recovery-save"]')
    page.wait_for_timeout(900)
    saved = [call for call in mock.avatar_calls if call["path"] == "recovery/set"]
    check(
        "복구질문-동의하면저장",
        bool(saved) and saved[0]["body"]["agree"] is True and saved[0]["body"]["recovery_answer"] == "하늘색",
        saved,
    )
    page.screenshot(path=os.path.join(out, "392-24-recovery-saved-390.png"))

    # 3) ❓ 비밀번호 찾기 — 질문 보기 → 답 + 새 키 + 동의
    page.click('[data-edit-id="av-find-key"]')
    page.wait_for_selector('[data-edit-id="av-find-question"]', timeout=10000)
    page.fill(".taerin-av-find-row input", "검사")
    page.click('[data-edit-id="av-find-question"]')
    page.wait_for_timeout(700)
    question = page.locator(".taerin-av-find-question").inner_text() if page.locator(".taerin-av-find-question").count() else ""
    check("비밀번호찾기-질문보임", "색" in question or "?" in question, question)
    page.fill(".taerin-av-keybox.is-find input[placeholder='답을 넣어 주세요']", "하늘색")
    page.fill(".taerin-av-keybox.is-find input[autocomplete='new-password']", "3333c")
    page.check('[data-edit-id="av-find-agree"]')
    page.screenshot(path=os.path.join(out, "392-25-find-390.png"))
    page.click('[data-edit-id="av-find-go"]')
    page.wait_for_timeout(900)
    resets = [call for call in mock.avatar_calls if call["path"] == "recovery/reset"]
    status = page.locator(".taerin-av-status").inner_text() if page.locator(".taerin-av-status").count() else ""
    check(
        "비밀번호찾기-새키설정",
        bool(resets) and resets[0]["body"]["new_key"] == "3333c" and resets[0]["body"]["agree"] is True,
        resets,
    )
    check("비밀번호찾기-안내", "새 접속 키" in status or "정했" in status, status)
    page.screenshot(path=os.path.join(out, "392-26-find-done-390.png"))

    check("계정-콘솔오류-0", len(errors) == 0, errors[:4])
    page.close()


def admin_run(browser, base: str, out: str) -> None:
    print("... 390×844 · 🛡️ 관리실 — 닉네임 목록 · 접속 키 1111 초기화", flush=True)
    mock = MockApi()
    page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    errors: list[str] = []
    attach(page, mock, errors)
    seed(page, admin_console=True)
    page.goto(f"{base}#/taerin-home", wait_until="domcontentloaded")
    page.wait_for_selector(".taerin-home-admin", timeout=60000)
    page.click(".taerin-home-admin")
    page.wait_for_selector(".taerin-admin", timeout=20000)
    page.click('nav.taerin-admin-tabs >> text=닉네임')
    page.wait_for_selector(".taerin-admin-avatars", timeout=20000)
    page.wait_for_timeout(400)
    page.screenshot(path=os.path.join(out, "392-30-admin-list-390.png"))

    names = page.locator(".taerin-admin-avatars li b").all_inner_texts()
    check("관리실-닉네임목록", any("기남" in name for name in names), names)
    check("관리실-초기화단추", page.locator('[data-edit-id="admin-reset-기남"]').count() > 0, None)

    # 첫 번째 누름 = 확인, 두 번째 누름 = 실제 초기화
    page.click('[data-edit-id="admin-reset-기남"]')
    page.wait_for_timeout(400)
    check("관리실-한번더확인", mock.admin_resets == [], mock.admin_resets)
    page.screenshot(path=os.path.join(out, "392-31-admin-ask-390.png"))
    page.click('[data-edit-id="admin-reset-기남"]')
    page.wait_for_timeout(900)
    message = page.locator(".taerin-admin-message").inner_text() if page.locator(".taerin-admin-message").count() else ""
    check("관리실-1111로초기화", mock.admin_resets == ["기남"] and "1111" in message, {"resets": mock.admin_resets, "message": message})
    page.screenshot(path=os.path.join(out, "392-32-admin-done-390.png"))

    check("관리실-콘솔오류-0", len(errors) == 0, errors[:4])
    page.close()


def qa_run(browser, base: str, out: str) -> None:
    print("... 390×844 · 🧪 QA 접속은 방문자 카운터에서 제외", flush=True)
    # 1) ?qa=1 — ping 을 아예 보내지 않는다
    mock = MockApi()
    page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    errors: list[str] = []
    attach(page, mock, errors)
    seed(page)
    page.goto(f"{base}?qa=1#/taerin", wait_until="domcontentloaded")
    page.wait_for_timeout(3000)
    page.screenshot(path=os.path.join(out, "392-40-qa-390.png"))
    check("QA-qa1-ping없음", mock.presence == [], mock.presence)
    page.close()

    # 2) navigator.webdriver === true (Playwright 기본) — 역시 ping 없음
    mock = MockApi()
    page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    errors = []
    attach(page, mock, errors)
    seed(page)
    page.goto(f"{base}#/taerin", wait_until="domcontentloaded")
    webdriver = page.evaluate("() => navigator.webdriver")
    page.wait_for_timeout(3000)
    check("QA-webdriver-인식", webdriver is True, webdriver)
    check("QA-webdriver-ping없음", mock.presence == [], mock.presence)
    page.screenshot(path=os.path.join(out, "392-41-webdriver-390.png"))
    page.close()

    # 3) 보통 방문(자동화 표시를 지운 브라우저) — ping 은 나가고 qa:false
    mock = MockApi()
    page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    errors = []
    attach(page, mock, errors)
    page.add_init_script(
        "Object.defineProperty(navigator, 'webdriver', { configurable: true, get: () => false });"
    )
    seed(page)
    page.goto(f"{base}#/taerin", wait_until="domcontentloaded")
    page.wait_for_timeout(3500)
    check("일반방문-ping나감", len(mock.presence) > 0, mock.presence[:2])
    check(
        "일반방문-qa플래그false",
        bool(mock.presence) and mock.presence[0].get("qa") is False,
        mock.presence[:1],
    )
    page.screenshot(path=os.path.join(out, "392-42-normal-390.png"))
    page.close()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="/workspace/downloads/taerin-v392")
    parser.add_argument("--port", type=int, default=8932)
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
            home_run(browser, base, args.out)
            avatar_run(browser, base, args.out)
            admin_run(browser, base, args.out)
            qa_run(browser, base, args.out)
        finally:
            browser.close()
    server.shutdown()

    report["problems"] = problems
    report["seconds"] = round(time.time() - started, 1)
    with open(os.path.join(args.out, "report-v392.json"), "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
    print(f"\n{'✅ 모두 통과' if not problems else '❌ 실패: ' + ', '.join(problems)}")
    print("스크린샷:", args.out)
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())
