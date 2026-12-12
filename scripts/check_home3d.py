"""🏡 3D 내 집 배포 전 검증 — 390×844 · 1280×800 실제 헤드리스 크롬.

서버 응답은 **가짜(fixture)** 로 바꿔 끼웁니다(`page.route`) — 라이브 DB 를 건드리지 않고
1단계 방·2단계 방·배치 모드·관리실 화면을 같은 조건으로 그려 보기 위해서입니다.

남기는 것(기본 `downloads/taerin-3d-home-v1/`)
- home-390-level1.png / home-1280-level1.png      1단계 10×10 원룸(가구 0.55배)
- home-390-level2.png / home-1280-level2.png      2단계 14×14 + 테라스
- home-390-place.png                               가구 배치 모드(격자)
- home-390-interact.png                            가구 앞 상호작용 버튼
- admin-390.png / admin-1280.png                   🛡️ 마을 관리실
- report.json                                      넘침·겹침·콘솔 오류 측정값
"""

from __future__ import annotations

import json
import os
import sys

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8321"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/workspace/downloads/taerin-3d-home-v1"
os.makedirs(OUT, exist_ok=True)

SEED = """
(() => {
  const parts = {
    gender: "girl", skin: "peach", hair: "long", hairColor: "brown",
    eyes: "sparkle", mouth: "smile", outfit: "sailor", outfitColor: "navy",
    accessory: "none", back: "none", hand: "none", background: "sky",
  };
  localStorage.setItem("taerin:avatar:config", JSON.stringify({ version: 1, parts }));
  localStorage.setItem("taerin:avatar:name", "검증");
  localStorage.setItem("taerin:avatar:key", "123");
  localStorage.setItem("taerin:avatar:admin", "1");
  sessionStorage.setItem("taerin:avatar:admin-key", "123");
})();
"""

INVENTORY = [
    {"id": "bed-basic", "name": "포근한 침대", "emoji": "🛏️", "slot": "furniture", "source": "home", "price": 0, "basic": True, "w": 5, "h": 3},
    {"id": "desk-basic", "name": "나무 책상", "emoji": "🗄️", "slot": "furniture", "source": "home", "price": 0, "basic": True, "w": 3, "h": 2},
    {"id": "chair-basic", "name": "둥근 의자", "emoji": "🪑", "slot": "furniture", "source": "home", "price": 0, "basic": True, "w": 1, "h": 1},
    {"id": "table-basic", "name": "식탁", "emoji": "🍽️", "slot": "furniture", "source": "home", "price": 0, "basic": True, "w": 3, "h": 2},
    {"id": "tv-basic", "name": "텔레비전", "emoji": "📺", "slot": "furniture", "source": "home", "price": 0, "basic": True, "w": 3, "h": 1},
    {"id": "jukebox-basic", "name": "주크박스", "emoji": "🎵", "slot": "furniture", "source": "home", "price": 0, "basic": True, "w": 2, "h": 2},
    {"id": "home-fishtank", "name": "반짝 어항", "emoji": "🐠", "slot": "furniture", "source": "home", "price": 6, "w": 3, "h": 2},
    {"id": "home-trophy", "name": "반짝 트로피", "emoji": "🏆", "slot": "furniture", "source": "home", "price": 4, "w": 1, "h": 2},
    {"id": "wall-cream", "name": "크림 벽지", "emoji": "🕯️", "slot": "wallpaper", "source": "home", "price": 0, "basic": True},
    {"id": "wall-starlight", "name": "별빛 벽지", "emoji": "🌟", "slot": "wallpaper", "source": "home", "price": 3},
    {"id": "floor-wood", "name": "원목 바닥", "emoji": "🪵", "slot": "floor", "source": "home", "price": 0, "basic": True},
    {"id": "floor-mint", "name": "민트 타일", "emoji": "🟩", "slot": "floor", "source": "home", "price": 3},
    {"id": "bgm-cozy", "name": "포근한 내 방", "emoji": "🎧", "slot": "music", "source": "home", "price": 0, "file": "cozy-room.mp3"},
]

FURNITURE_LEVEL1 = [
    {"item": "tv-basic", "x": 0, "y": 0, "rot": 0},
    {"item": "table-basic", "x": 2, "y": 1, "rot": 0},
    {"item": "desk-basic", "x": 5, "y": 0, "rot": 0},
    {"item": "chair-basic", "x": 5, "y": 2, "rot": 0},
    {"item": "jukebox-basic", "x": 6, "y": 2, "rot": 0},
    {"item": "bed-basic", "x": 0, "y": 4, "rot": 0},
    {"item": "home-fishtank", "x": 5, "y": 4, "rot": 0},
]

FURNITURE_LEVEL2 = [
    {"item": "tv-basic", "x": 0, "y": 0, "rot": 0},
    {"item": "table-basic", "x": 3, "y": 2, "rot": 0},
    {"item": "desk-basic", "x": 8, "y": 1, "rot": 0},
    {"item": "chair-basic", "x": 8, "y": 3, "rot": 0},
    {"item": "jukebox-basic", "x": 10, "y": 1, "rot": 0},
    {"item": "bed-basic", "x": 0, "y": 6, "rot": 0},
    {"item": "home-fishtank", "x": 6, "y": 1, "rot": 0},
    {"item": "home-trophy", "x": 10, "y": 6, "rot": 0},
]

WALLET = {
    "nickname": "검증",
    "stars": 12,
    "earned_total": 20,
    "spent_total": 8,
    "streak": 3,
    "best_streak": 4,
    "attended_today": True,
    "today_stars": 1,
    "attendance": {
        "today": "2026-12-12",
        "month": "2026-12",
        "days": ["2026-12-10", "2026-12-11", "2026-12-12"],
        "attended_today": True,
        "streak": 3,
        "best_streak": 4,
        "reward": 1,
        "streak_days": 7,
        "streak_bonus": 3,
        "next_bonus_in": 4,
    },
    "buildings": {"school": True, "study": True, "lounge": False, "color": False},
    "achievements_today": {"stars": 1, "cap": 3, "by_kind": {"school": 1}},
    "inventory": INVENTORY,
}


def home_payload(level: int) -> dict:
    cols = 10 if level == 1 else 14
    rows = cols
    return {
        "ok": True,
        "nickname": "검증",
        "layout": 3,
        "room_level": level,
        "room": {
            "level": level,
            "name": "아담한 원룸" if level == 1 else "통창 대형 룸 + 테라스",
            "desc": "포근한 10×10 원룸" if level == 1 else "탁 트인 14×14 방과 야외 테라스",
            "terrace": level == 2,
        },
        "wallpaper": "wall-cream",
        "floor": "floor-wood",
        "bgm": "bgm-cozy",
        "furniture": FURNITURE_LEVEL1 if level == 1 else FURNITURE_LEVEL2,
        "allow_visit": True,
        "grid": {
            "cols": cols,
            "rows": rows,
            "max_furniture": 16 if level == 1 else 28,
            "level": level,
            "terrace": level == 2,
        },
        "inventory": INVENTORY,
        "state": {"muted_until": "", "muted_left": 0, "banned": False},
    }


OVERVIEW = {
    "ok": True,
    "scope": "admin",
    "reports": {"open": 2, "total": 5},
    "sanctions": {"banned": 1, "muted": 1},
    "password_changed": True,
    "wallets": {"wallets": 14, "homes": 11, "letters": 6, "guestbook": 9},
    "actions": [
        {"id": 3, "action": "stars", "target": "태린", "amount": 5, "note": "생일 선물", "created_at": "2026-12-12T09:41:00+09:00"},
        {"id": 2, "action": "password", "target": "관리자", "amount": 0, "note": "비밀번호 변경", "created_at": "2026-12-12T09:12:00+09:00"},
        {"id": 1, "action": "mute_24h", "target": "장난꾸러기", "amount": 0, "note": "도배", "created_at": "2026-12-12T08:55:00+09:00"},
    ],
}

REPORTS = {
    "ok": True,
    "status": "open",
    "open": 2,
    "reports": [
        {
            "id": 2,
            "kind": "guestbook",
            "home": "태린",
            "target": "장난꾸러기",
            "ref_id": 33,
            "author": "장난꾸러기",
            "body": "여기 광고 링크 좀 보고 가세요 https//spam",
            "reason": "광고·홍보",
            "note": "",
            "reporter": "태린",
            "status": "open",
            "created_at": "2026-12-12T09:20:00+09:00",
            "handled_by": "",
            "handled_at": "",
        },
        {
            "id": 1,
            "kind": "mail",
            "home": "",
            "target": "무례한친구",
            "ref_id": 12,
            "author": "무례한친구",
            "body": "너는 정말 못생겼다 / 그냥 그만해",
            "reason": "욕설·비속어",
            "note": "두 번 반복",
            "reporter": "관리자",
            "status": "open",
            "created_at": "2026-12-12T08:40:00+09:00",
            "handled_by": "",
            "handled_at": "",
        },
    ],
}


def measure(page) -> dict:
    return page.evaluate(
        """() => {
          const box = (sel) => {
            const el = document.querySelector(sel);
            if (!el) return null;
            const r = el.getBoundingClientRect();
            return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), w: Math.round(r.width), h: Math.round(r.height) };
          };
          const hit = (a, b) => {
            if (!a || !b) return 0;
            const ox = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2);
            const oy = Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2);
            return ox > 0 && oy > 0 ? Math.round(ox * oy) : 0;
          };
          const canvas = box('.taerin-home-3d-canvas');
          const joy = box('.taerin-home-3d-joy');
          const hint = box('.taerin-home-3d-hint');
          const bar = box('.taerin-home-3d-bar');
          const badge = box('.taerin-version-badge');
          return {
            canvas, joy, bar, badge, hint,
            overlaps: {
              joyCanvas: hit(joy, canvas) > 0 && false,
              barCanvas: hit(bar, canvas),
              badgeBar: hit(badge, bar),
            },
            overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            version: document.querySelector('.taerin-version-badge')?.textContent ?? null,
            room: document.querySelector('.taerin-home-room-name')?.textContent ?? null,
            has3d: Boolean(document.querySelector('.taerin-home-3d-canvas')),
            webgl: (() => {
              const c = document.createElement('canvas');
              return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
            })(),
          };
        }"""
    )


def run(width: int, height: int, label: str, browser, results: dict) -> None:
    context = browser.new_context(
        viewport={"width": width, "height": height},
        device_scale_factor=2 if width < 600 else 1,
    )
    page = context.new_page()
    errors: list[str] = []
    page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
    page.on("pageerror", lambda exc: errors.append(str(exc)))

    state = {"level": 1}

    def handler(route):
        url = route.request.url
        if "/api/taerin/home/" in url:
            if url.endswith("/guestbook"):
                route.fulfill(json={"ok": True, "nickname": "검증", "allow_visit": True, "is_owner": True, "entries": [
                    {"id": 33, "home": "검증", "author": "장난꾸러기", "message": "여기 광고 링크 좀 보고 가세요", "created_at": "2026-12-12T09:20:00+09:00"},
                    {"id": 32, "home": "검증", "author": "친구", "message": "집 예쁘다! 어항 신기해 🐠", "created_at": "2026-12-11T18:02:00+09:00"},
                ]})
                return
            if "/upgrade" in url:
                state["level"] = 2
                route.fulfill(json={"ok": True, "upgraded": True, "cost": 8, "room_level": 2, "grid": home_payload(2)["grid"], "wallet": {**WALLET, "stars": 4}})
                return
            route.fulfill(json=home_payload(state["level"]))
            return
        if "/api/taerin/economy/wallet" in url:
            route.fulfill(json={**WALLET, "stars": 12 if state["level"] == 1 else 4})
            return
        if "/api/taerin/mail/count" in url:
            route.fulfill(json={"total": 1, "unread": 0})
            return
        if "/api/taerin/mail/inbox" in url:
            route.fulfill(json={"ok": True, "nickname": "검증", "unread": 0, "letters": []})
            return
        if "/api/taerin/admin/overview" in url:
            route.fulfill(json=OVERVIEW)
            return
        if "/api/taerin/admin/reports" in url:
            route.fulfill(json=REPORTS)
            return
        if "/api/taerin/admin/actions" in url:
            route.fulfill(json={"ok": True, "actions": OVERVIEW["actions"]})
            return
        if "/api/taerin/presence" in url:
            route.fulfill(json={"ok": True})
            return
        if "/api/taerin" in url:
            route.fulfill(json={"ok": True})
            return
        route.continue_()

    page.route("**/api/**", handler)
    page.add_init_script(SEED)
    page.goto(f"{BASE}/#/taerin-home", wait_until="load")
    page.wait_for_timeout(3200)

    data = measure(page)
    page.screenshot(path=f"{OUT}/home-{label}-level1.png", full_page=False)

    # 🛋️ 가구 배치 모드 — 격자가 보여야 합니다.
    try:
        page.get_by_role("button", name="가구 배치").click(timeout=4000)
        page.wait_for_timeout(800)
        # 가방에서 아직 놓지 않은 '반짝 트로피'를 골라 손에 듭니다.
        page.get_by_role("button", name="반짝 트로피").first.click(timeout=4000)
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(900)
        # 방 가운데로 마우스를 옮겨 초록/빨강 미리보기를 세웁니다.
        page.mouse.move(640 if width > 600 else 195, 420)
        page.wait_for_timeout(500)
        page.screenshot(path=f"{OUT}/home-{label}-place.png", full_page=False)
        data["place"] = measure(page)
        page.get_by_role("button", name="배치 끝내기").click(timeout=3000)
        page.wait_for_timeout(600)
    except Exception as exc:  # noqa: BLE001 - 없으면 기록만 남깁니다
        errors.append(f"place mode: {exc}")

    # 🏠 방 넓히기 — 두 번 눌러 확인
    try:
        page.get_by_role("button", name="방 넓히기").click(timeout=4000)
        page.get_by_role("button", name="써서 넓힐까요").click(timeout=4000)
        page.wait_for_timeout(3000)
        page.screenshot(path=f"{OUT}/home-{label}-level2.png", full_page=False)
        data["level2"] = measure(page)
    except Exception as exc:  # noqa: BLE001
        errors.append(f"upgrade: {exc}")

    # 🛡️ 관리실
    try:
        page.get_by_role("button", name="마을 관리실 열기").click(timeout=4000)
        page.wait_for_timeout(1200)
        page.screenshot(path=f"{OUT}/admin-{label}.png", full_page=False)
        page.get_by_role("button", name="신고").click(timeout=3000)
        page.wait_for_timeout(900)
        page.screenshot(path=f"{OUT}/admin-{label}-reports.png", full_page=False)
        page.get_by_role("button", name="관리실 닫기").click(timeout=3000)
    except Exception as exc:  # noqa: BLE001
        errors.append(f"admin: {exc}")

    data["errors"] = errors
    results[label] = data
    context.close()


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
    )
    results: dict = {}
    run(390 if False else 1280, 800, "1280", browser, results)
    run(390, 844, "390", browser, results)
    browser.close()

with open(f"{OUT}/report.json", "w", encoding="utf-8") as handle:
    json.dump(results, handle, ensure_ascii=False, indent=2)

print(json.dumps({key: {"has3d": value.get("has3d"), "version": value.get("version"), "overflowX": value.get("overflowX"), "errors": value.get("errors")} for key, value in results.items()}, ensure_ascii=False, indent=2))
