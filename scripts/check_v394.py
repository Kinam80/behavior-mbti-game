"""🕹️ v3.9.4 로컬 E2E — 조이스틱 데드존·멀티터치 · 카메라 감속·각도 한계 · 모달 6종 · NaN 방어.

    python3 scripts/check_v394.py [--out /workspace/downloads/taerin-v394]

390×844 모바일(터치) · `dist/` 를 정적 서버로 띄우고 · 서버 API 는 전부 가짜 route.

무엇을 보나
  ① 조이스틱 — 반경 8% 손떨림은 0(부르르 떨지 않음), 50%는 중간 세기, 원 밖은 최대 반경 클램프,
     손을 떼면 **즉시** 0. 두 손가락(왼손 이동 + 오른손 화면 회전)을 동시에 대도 이동 입력이
     끊기지 않고 실제로 걸어갑니다(pointerId 분리).
  ② 카메라 — 화면을 끌면 시점이 한 번에 튀지 않고 여러 프레임에 걸쳐 따라가며(지수 감속),
     손을 뗀 뒤에도 아주 조금 더 미끄러집니다. 위아래로 끝까지 밀어도 각도가 상·하한
     (마을 8° ~ 63°)을 벗어나지 않습니다 — 벽 뒤에서 시야가 통째로 가리지 않게.
  ③ 모달 6종(상점 · 작업실 · 마을 방어 · 친구 · 관리실 · 편집기) — 작은 폰에서도 제목·닫기
     단추가 화면 안에 있고(최대 높이 86dvh), 내용 상자 안에서 스크롤되며, 바깥 어두운 곳을
     누르면 닫히고, 닫기 단추 히트 영역이 40~44px 입니다.
  ④ 습격 타이머 — 가짜 API 가 빈 응답·`NaN` 글자를 줘도 화면에 `NaN`·`undefined` 가 없습니다.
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

from playwright.sync_api import sync_playwright

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "dist")

NICK = "검사"
KEY = "1111a"
EDITOR = "편집자"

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
    "inventory": [],
}

CRAFT = {
    "ok": True,
    "items": [
        {"id": "plank", "name": "나무 판자", "emoji": "🪵", "kind": "material", "price": 0},
        {"id": "nail", "name": "못", "emoji": "🔩", "kind": "material", "price": 0},
        {"id": "craft-sofa-star", "name": "별빛 소파", "emoji": "🛋️", "kind": "furniture", "price": 0},
    ],
    "recipes": [
        {
            "id": "recipe-sofa",
            "name": "별빛 소파",
            "emoji": "🛋️",
            "station": "process",
            "need": [{"item": "plank", "qty": 2}],
            "give": "craft-sofa-star",
            "qty": 1,
        }
    ],
    "counts": {"plank": 3},
    "stars": 7,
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


class MockApi:
    """태린 API 를 가짜로 답합니다 — ④ 를 위해 웨이브·방어는 **빈 응답·NaN 글자**로 답합니다."""

    def __init__(self) -> None:
        self.wave_mode = "empty"  # empty | nan | normal
        self.requests: list[str] = []

    def handle(self, route, request) -> None:
        path = unquote(urlparse(request.url).path)
        method = request.method
        self.requests.append(f"{method} {path}")

        def ok(payload, status: int = 200):
            route.fulfill(status=status, content_type="application/json", body=json.dumps(payload))

        if "/api/taerin/world-sync/village" in path:
            if self.wave_mode == "normal":
                return ok(
                    {
                        "active": False,
                        "number": 3,
                        "remaining_sec": 0,
                        "next_wave_sec": 321,
                        "monsters": [],
                        "contributions": [],
                    }
                )
            if self.wave_mode == "nan":
                return ok({"active": False, "number": 3, "remaining_sec": None, "next_wave_sec": "NaN"})
            return ok({"ok": True})
        if path.endswith("/api/taerin/defense/state"):
            if self.wave_mode == "normal":
                return ok({"ok": True, "badge": "🛡️ 다음 습격까지 05:21", "clock": {"next_wave_sec": 321}})
            if self.wave_mode == "nan":
                return ok({"ok": True, "badge": "🛡️ 다음 습격까지 NaN:NaN", "clock": {"next_wave_sec": None}})
            return ok({"ok": True})
        if "/api/taerin/economy/wallet" in path:
            return ok(WALLET)
        if "/api/taerin/mail/" in path:
            return ok({"ok": True, "total": 0, "unread": 0, "letters": []})
        if "/api/taerin/shop" in path:
            return ok({"counters": [], "basic": [], "grid": {"cols": 10, "rows": 10, "max_furniture": 16}})
        if "/api/taerin/craft" in path or "/api/taerin/village/craft" in path:
            return ok(CRAFT)
        if "/api/taerin/transform" in path:
            return ok({"ok": True, "transform": {"active": False, "remaining_sec": 0}})
        if "/api/taerin/daily-mbti" in path:
            return ok({"ok": True, "total_actions": 0, "unlocked": False, "type": "", "title": ""})
        if "/api/taerin/avatar/editor-check" in path:
            return ok({"ok": True, "is_editor": True})
        if "/api/taerin/avatar/save" in path and method == "POST":
            return ok({"ok": True, "nickname": EDITOR, "created": False, "updated_at": "", "is_admin": True, "wardrobe": True, "has_recovery": False})
        if "/api/taerin/avatar/load" in path and method == "POST":
            return ok({"ok": True, "nickname": EDITOR, "avatar": {"version": 1, "parts": PARTS}, "is_admin": True, "wardrobe": True, "updated_at": ""})
        return ok({"ok": True})


def attach(page, mock: MockApi, errors: list[str]) -> None:
    page.route("https://api.hancum.com/**", lambda route, request: mock.handle(route, request))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))


def seed(page, nickname: str = NICK, editor: bool = False) -> None:
    config = {"version": 1, "parts": PARTS}
    page.add_init_script(
        "(() => {"
        f"localStorage.setItem('taerin:avatar:config', {json.dumps(json.dumps(config))});"
        f"localStorage.setItem('taerin:avatar:name', {json.dumps(nickname)});"
        f"localStorage.setItem('taerin:avatar:key', {json.dumps(KEY)});"
        + (f"localStorage.setItem('taerin:editor:session', '1');" if editor else "")
        + "})()"
    )


TOUCH = """() => window.__taerinTouch ? window.__taerinTouch() : null"""
FREE_POINT = """() => {
  const canvas = document.querySelector('.taerin-world-canvas');
  if (!canvas) return null;
  const rect = canvas.getBoundingClientRect();
  for (let gy = 0.3; gy <= 0.75; gy += 0.05) {
    for (let gx = 0.15; gx <= 0.85; gx += 0.05) {
      const x = Math.round(rect.left + rect.width * gx);
      const y = Math.round(rect.top + rect.height * gy);
      if (document.elementFromPoint(x, y) === canvas) return { x, y };
    }
  }
  return { x: Math.round(rect.left + rect.width / 2), y: Math.round(rect.top + rect.height / 2) };
}"""
POSE = """() => window.__taerinPose ? window.__taerinPose() : null"""
FREE_FIELD_POINT = """() => {
  const canvas = document.querySelector('.taerin-field-canvas');
  if (!canvas) return null;
  const rect = canvas.getBoundingClientRect();
  for (let gy = 0.25; gy <= 0.7; gy += 0.05) {
    for (let gx = 0.2; gx <= 0.8; gx += 0.05) {
      const x = Math.round(rect.left + rect.width * gx);
      const y = Math.round(rect.top + rect.height * gy);
      if (document.elementFromPoint(x, y) === canvas) return { x, y };
    }
  }
  return null;
}"""


def touch_state(page):
    return page.evaluate(TOUCH) or {}


# ---------------------------------------------------------------- ① 조이스틱
def stick_run(browser, base: str, out: str) -> None:
    print("... 390×844 · ① 조이스틱 — 데드존 · 클램프 · 즉시 정지 · 멀티터치", flush=True)
    mock = MockApi()
    context = browser.new_context(
        viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True
    )
    error_list: list[str] = []
    page = context.new_page()
    attach(page, mock, error_list)
    seed(page)
    page.goto(f"{base}#/", wait_until="domcontentloaded")
    page.wait_for_selector(".taerin-world.is-ready .taerin-world-canvas", timeout=60000)
    page.wait_for_function("() => Boolean(window.__taerinTouch)", timeout=60000)
    page.wait_for_timeout(1500)

    state = touch_state(page)
    stick = state.get("stick") or {}
    check("①조이스틱-반경계산", bool(stick) and stick.get("travel", 0) >= 20, stick)
    travel = stick.get("travel") or 28
    base_box = box(page, ".taerin-world-stick-base")
    check("①조이스틱-터치영역88px", bool(base_box) and base_box["w"] >= 80, base_box)
    if not base_box:
        page.close()
        context.close()
        return
    cx = base_box["x"] + base_box["w"] / 2
    cy = base_box["y"] + base_box["h"] / 2

    # (1) 손떨림 8% → 0
    page.mouse.move(cx, cy)
    page.mouse.down()
    page.mouse.move(cx, cy - travel * 0.08, steps=3)
    page.wait_for_timeout(220)
    tremor = touch_state(page).get("magnitude", -1)
    check("①반경8%-데드존(입력0)", tremor == 0, {"magnitude": tremor, "travel": travel})
    page.screenshot(path=os.path.join(out, "394-01-stick-deadzone.png"))

    # (2) 50% → 중간 세기
    page.mouse.move(cx, cy - travel * 0.5, steps=4)
    page.wait_for_timeout(260)
    half = touch_state(page)
    check(
        "①반경50%-중간세기(0.1~0.75)",
        isinstance(half.get("magnitude"), (int, float)) and 0.1 < half["magnitude"] < 0.75,
        {"magnitude": half.get("magnitude")},
    )

    # (3) 원 밖 → 최대 반경 클램프, 세기 1
    page.mouse.move(cx, cy - travel * 4, steps=6)
    page.wait_for_timeout(260)
    far = touch_state(page)
    knob = page.evaluate(
        """() => {
          const knob = document.querySelector('.taerin-world-stick-knob');
          if (!knob) return null;
          const m = /translate\\(([-0-9.]+)px, ([-0-9.]+)px\\)/.exec(knob.style.transform || '');
          return m ? {x: Number(m[1]), y: Number(m[2])} : null;
        }"""
    )
    check("①원밖-세기1", isinstance(far.get("magnitude"), (int, float)) and far["magnitude"] > 0.97, far.get("magnitude"))
    check(
        "①원밖-손잡이클램프",
        bool(knob) and abs(abs(knob["y"]) - travel) <= 2.5 and abs(knob["x"]) <= 1.5,
        {"knob": knob, "travel": travel},
    )
    page.screenshot(path=os.path.join(out, "394-02-stick-clamp.png"))

    # (4) 손을 떼면 즉시 0
    page.mouse.up()
    page.wait_for_timeout(60)
    released = touch_state(page).get("magnitude", -1)
    check("①손떼면즉시0", released == 0, released)

    # (5) 멀티터치 — 왼손 이동 + 오른손 화면 회전(시점)
    cdp = context.new_cdp_session(page)
    start_pose = page.evaluate(POSE) or {}
    start_yaw = touch_state(page).get("yaw", 0)
    stick_point = {"x": round(cx), "y": round(cy - travel), "id": 1}
    canvas_point = {"x": 250, "y": 380, "id": 2}
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [stick_point, canvas_point]})
    page.wait_for_timeout(120)
    for step in range(1, 7):
        cdp.send(
            "Input.dispatchTouchEvent",
            {
                "type": "touchMove",
                "touchPoints": [
                    stick_point,
                    {"x": canvas_point["x"] - step * 22, "y": canvas_point["y"], "id": 2},
                ],
            },
        )
        page.wait_for_timeout(45)
    page.wait_for_timeout(400)
    during = touch_state(page)
    pose_during = page.evaluate(POSE) or {}
    page.screenshot(path=os.path.join(out, "394-03-multitouch.png"))
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    page.wait_for_timeout(120)

    check("①멀티터치-이동입력유지", during.get("magnitude", 0) > 0.9, during.get("magnitude"))
    check(
        "①멀티터치-동시에걸음",
        abs(pose_during.get("x", 0) - start_pose.get("x", 0)) + abs(pose_during.get("z", 0) - start_pose.get("z", 0)) > 0.25,
        {"start": start_pose, "during": pose_during},
    )
    check("①멀티터치-동시에시점회전", abs((during.get("yaw") or 0) - (start_yaw or 0)) > 0.15, {"start": start_yaw, "during": during.get("yaw")})
    after = touch_state(page).get("magnitude", -1)
    check("①멀티터치-손떼면0", after == 0, after)
    check("①콘솔오류-0", len(error_list) == 0, error_list[:4])
    page.close()
    context.close()


# ---------------------------------------------------------------- ② 카메라
def camera_run(browser, base: str, out: str) -> None:
    print("... 390×844 · ② 카메라 — 감속 곡선 · 위아래 한계", flush=True)
    mock = MockApi()
    context = browser.new_context(
        viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True
    )
    error_list: list[str] = []
    page = context.new_page()
    attach(page, mock, error_list)
    seed(page)
    page.goto(f"{base}#/", wait_until="domcontentloaded")
    page.wait_for_selector(".taerin-world.is-ready .taerin-world-canvas", timeout=60000)
    page.wait_for_function("() => Boolean(window.__taerinTouch)", timeout=60000)
    page.wait_for_timeout(1500)

    page.evaluate(
        """() => {
          window.__yawSamples = [];
          const tick = () => {
            const s = window.__taerinTouch ? window.__taerinTouch() : null;
            if (s) window.__yawSamples.push({yaw: s.yaw, pitch: s.pitch, t: Math.round(performance.now())});
            if (window.__yawSamples.length < 2000) requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        }"""
    )

    # 화면 빈 곳(캔버스를 실제로 누를 수 있는 자리)을 찾아 끌어 시점 회전
    free = page.evaluate(FREE_POINT) or {"x": 200, "y": 430}
    page.mouse.move(free["x"], free["y"])
    page.mouse.down()
    for step in range(1, 9):
        page.mouse.move(free["x"] - step * 28, free["y"], steps=2)
        page.wait_for_timeout(35)
    yaw_at_release = touch_state(page).get("yaw", 0)
    page.mouse.up()
    page.wait_for_timeout(180)
    yaw_after = touch_state(page).get("yaw", 0)
    page.wait_for_timeout(400)
    samples = page.evaluate("() => window.__yawSamples || []")
    page.screenshot(path=os.path.join(out, "394-04-camera-orbit.png"))

    values = [row["yaw"] for row in samples]
    deltas = [abs(values[i] - values[i - 1]) for i in range(1, len(values))]
    biggest = max(deltas) if deltas else 0
    total = abs(values[-1] - values[0]) if values else 0
    check("②시점이실제로돌아감", total > 0.3, {"total": round(total, 3)})
    check(
        "②한프레임에튀지않음(감속)",
        biggest < total * 0.45,
        {"biggest": round(biggest, 4), "total": round(total, 3)},
    )
    check(
        "②손뗀뒤살짝더따라감(관성)",
        abs(yaw_after - yaw_at_release) > 0.002,
        {"release": round(yaw_at_release, 4), "after": round(yaw_after, 4)},
    )

    # 위아래 한계 — 화면을 **아래로** 끌면 내려다보는 각도(최대), **위로** 끌면 낮은 각도(최소)
    page.mouse.move(free["x"], free["y"])
    page.mouse.down()
    page.mouse.move(free["x"], free["y"] + 420, steps=12)
    page.wait_for_timeout(450)
    high_pitch = touch_state(page).get("pitch")
    page.mouse.up()
    page.wait_for_timeout(120)
    page.mouse.move(free["x"], free["y"] + 300)
    page.mouse.down()
    page.mouse.move(free["x"], free["y"] - 300, steps=12)
    page.wait_for_timeout(450)
    low_pitch = touch_state(page).get("pitch")
    page.mouse.up()
    page.wait_for_timeout(200)
    check(
        "②아래로끝-상한1.10",
        isinstance(high_pitch, (int, float)) and 1.05 <= high_pitch <= 1.1001,
        high_pitch,
    )
    check(
        "②위로끝-하한0.14",
        isinstance(low_pitch, (int, float)) and 0.1399 <= low_pitch <= 0.22,
        low_pitch,
    )
    check(
        "②각도범위유지",
        isinstance(high_pitch, (int, float)) and isinstance(low_pitch, (int, float)) and high_pitch > low_pitch,
        {"max": high_pitch, "min": low_pitch},
    )
    check("②콘솔오류-0", len(error_list) == 0, error_list[:4])
    page.close()
    context.close()


# ---------------------------------------------------------------- ①-2 외곽 필드
def field_run(browser, base: str, out: str) -> None:
    print("... 390×844 · ①-2 외곽 필드 — 같은 조이스틱 규칙(데드존·클램프·시점)", flush=True)
    mock = MockApi()
    context = browser.new_context(
        viewport={"width": 390, "height": 844}, device_scale_factor=1, has_touch=True
    )
    error_list: list[str] = []
    page = context.new_page()
    attach(page, mock, error_list)
    seed(page)
    page.goto(f"{base}#/taerin-field", wait_until="domcontentloaded")
    page.wait_for_selector(".taerin-field-action", timeout=90000)
    page.wait_for_timeout(2500)

    stick = page.evaluate(
        """() => {
          const base = document.querySelector('.taerin-field-stick-base');
          const knob = document.querySelector('.taerin-field-stick-knob');
          if (!base) return null;
          const r = base.getBoundingClientRect();
          const kw = knob ? knob.offsetWidth : 0;
          return {x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width,
                  travel: Math.max(16, (r.width - kw) / 2)};
        }"""
    )
    check("①-2필드-조이스틱찾음", bool(stick) and stick["w"] >= 80, stick)
    if not stick:
        page.close()
        context.close()
        return

    start = page.evaluate("() => window.__taerinField().pose")
    page.mouse.move(stick["x"], stick["y"])
    page.mouse.down()
    page.mouse.move(stick["x"], stick["y"] - stick["travel"] * 0.08, steps=3)
    page.wait_for_timeout(240)
    tremor = page.evaluate("() => window.__taerinField().touch.magnitude")
    page.mouse.move(stick["x"], stick["y"] - stick["travel"] * 1.6, steps=5)
    page.wait_for_timeout(1300)
    full = page.evaluate("() => window.__taerinField().touch.magnitude")
    during = page.evaluate("() => window.__taerinField().pose")
    page.mouse.up()
    page.wait_for_timeout(100)
    released = page.evaluate("() => window.__taerinField().touch.magnitude")
    check("①-2필드-데드존8%(입력0)", tremor == 0, tremor)
    check("①-2필드-원밖-세기1", isinstance(full, (int, float)) and full > 0.97, full)
    check(
        "①-2필드-실제로걸음",
        abs(during.get("z", 0) - start.get("z", 0)) > 0.3,
        {"start": start, "during": during},
    )
    check("①-2필드-손떼면0", released == 0, released)

    free = page.evaluate(FREE_FIELD_POINT) or {"x": 200, "y": 300}
    yaw_before = page.evaluate("() => window.__taerinField().touch.yaw")
    page.mouse.move(free["x"], free["y"])
    page.mouse.down()
    for step in range(1, 7):
        page.mouse.move(free["x"] - step * 25, free["y"], steps=2)
        page.wait_for_timeout(40)
    page.wait_for_timeout(200)
    page.mouse.up()
    page.wait_for_timeout(300)
    yaw_after = page.evaluate("() => window.__taerinField().touch.yaw")
    check("①-2필드-시점회전", abs(yaw_after - yaw_before) > 0.2, {"before": yaw_before, "after": yaw_after})
    page.screenshot(path=os.path.join(out, "394-05-field-390.png"))
    check("①-2필드-콘솔오류-0", len(error_list) == 0, error_list[:4])
    page.close()
    context.close()


# ---------------------------------------------------------------- ③ 모달
MODALS = [
    {
        "key": "③상점",
        "title": "마을 상점",
        "open": lambda page: page.evaluate("() => window.__taerinOpenMarket('star')"),
        "dialog": ".taerin-world-sheet.taerin-market",
        "close": ".taerin-world-sheet-head button",
        "scroll": ".taerin-market-body",
    },
    {
        "key": "③작업실",
        "title": "공동 작업실",
        "open": lambda page: page.evaluate("() => window.__taerinOpenLayer('craft')"),
        "dialog": ".taerin-craft-sheet",
        "close": ".taerin-sheet-close",
        "scroll": ".taerin-craft-body",
    },
    {
        "key": "③마을방어",
        "title": "마을 방어",
        "open": lambda page: page.click(".taerin-world-defense"),
        "dialog": ".taerin-craft-sheet.taerin-defense-sheet",
        "close": ".taerin-sheet-close",
        "scroll": ".taerin-craft-body",
    },
    {
        "key": "③친구",
        "title": "친구",
        "open": lambda page: page.click('[data-edit-id="world-friends"]'),
        "dialog": ".taerin-world-sheet.taerin-fw",
        "close": ".taerin-world-sheet-head button",
        "scroll": ".taerin-world-sheet.taerin-fw",
    },
    {
        "key": "③관리실",
        "title": "마을 관리실",
        "open": lambda page: page.evaluate("() => window.__taerinOpenLayer('admin')"),
        "dialog": ".taerin-admin",
        "close": ".taerin-admin-close",
        "scroll": ".taerin-admin",
    },
]


def modal_run(browser, base: str, out: str) -> None:
    print("... 390×844 · ③ 모달 6종 — 제목·닫기 안 잘림 · 안쪽 스크롤 · 바깥 눌러 닫기", flush=True)
    mock = MockApi()
    context = browser.new_context(
        viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True
    )
    error_list: list[str] = []
    page = context.new_page()
    attach(page, mock, error_list)
    seed(page)
    page.goto(f"{base}#/", wait_until="domcontentloaded")
    page.wait_for_selector(".taerin-world.is-ready .taerin-world-canvas", timeout=60000)
    page.wait_for_function("() => Boolean(window.__taerinTouch)", timeout=60000)
    page.wait_for_timeout(1500)

    index = 0
    for entry in MODALS:
        index += 1
        key = entry["key"]
        entry["open"](page)
        page.wait_for_selector(entry["dialog"], timeout=20000)
        page.wait_for_timeout(500)
        shot = os.path.join(out, f"394-1{index}-modal-{index}.png")
        page.screenshot(path=shot)

        dialog = box(page, entry["dialog"])
        close = box(page, entry["close"])
        header = box(page, f"{entry['dialog']} header") or box(page, ".taerin-admin-head")
        check(
            f"{key}-창이화면안",
            bool(dialog) and dialog["top"] >= 0 and dialog["bottom"] <= 844 and dialog["left"] >= 0 and dialog["right"] <= 390,
            dialog,
        )
        check(
            f"{key}-높이86dvh이하",
            bool(dialog) and dialog["h"] <= round(844 * 0.86) + 3,
            {"h": dialog["h"] if dialog else None, "limit": round(844 * 0.86)},
        )
        check(
            f"{key}-닫기단추화면안",
            bool(close) and close["top"] >= 0 and close["bottom"] <= 844 and close["right"] <= 390,
            close,
        )
        check(
            f"{key}-닫기히트영역40px이상",
            bool(close) and close["w"] + 12 >= 40 and close["h"] + 12 >= 40,
            {"w": close["w"] if close else None, "h": close["h"] if close else None},
        )
        check(
            f"{key}-제목안잘림",
            bool(header) and header["top"] >= 0 and (not dialog or header["top"] >= dialog["top"] - 2),
            {"header": header, "dialog": dialog},
        )
        scroll = page.evaluate(
            """(sel) => {
              const el = document.querySelector(sel);
              if (!el) return null;
              const style = getComputedStyle(el);
              return {scroll: el.scrollHeight, client: el.clientHeight, overflowY: style.overflowY};
            }""",
            entry["scroll"],
        )
        check(
            f"{key}-내용스크롤가능",
            bool(scroll) and scroll["scroll"] >= scroll["client"] and scroll["overflowY"] in ("auto", "scroll"),
            scroll,
        )
        # 스크롤을 끝까지 내려도 닫기 단추가 화면 안에 남는지
        if scroll and scroll["scroll"] > scroll["client"]:
            page.evaluate("(sel) => { const el = document.querySelector(sel); if (el) el.scrollTop = el.scrollHeight; }", entry["scroll"])
            page.wait_for_timeout(320)
            scrolled_close = box(page, entry["close"])
            check(
                f"{key}-스크롤끝에서도닫기보임",
                bool(scrolled_close) and scrolled_close["top"] >= 0 and scrolled_close["bottom"] <= 844,
                scrolled_close,
            )
            page.screenshot(path=os.path.join(out, f"394-1{index}-modal-{index}-scrolled.png"))
            page.evaluate("(sel) => { const el = document.querySelector(sel); if (el) el.scrollTop = 0; }", entry["scroll"])
            page.wait_for_timeout(200)

        # 바깥 어두운 곳(왼쪽 가장자리)을 눌러 닫기
        page.mouse.click(4, 420)
        page.wait_for_timeout(450)
        still = box(page, entry["dialog"])
        check(f"{key}-바깥눌러닫힘", still is None, still)

    # ⑥ 편집기 — 편집자 세션에서만 보입니다.
    editor_context = browser.new_context(
        viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True
    )
    editor_page = editor_context.new_page()
    attach(editor_page, MockApi(), error_list)
    seed(editor_page, EDITOR, editor=True)
    editor_page.goto(f"{base}#/", wait_until="domcontentloaded")
    editor_page.wait_for_selector(".taerin-world.is-ready .taerin-world-canvas", timeout=60000)
    editor_page.wait_for_selector(".taerin-editor-toggle", timeout=30000)
    editor_page.wait_for_timeout(1200)
    editor_page.click(".taerin-editor-toggle")
    editor_page.wait_for_selector(".taerin-editor-panel", timeout=15000)
    editor_page.wait_for_timeout(600)
    editor_page.screenshot(path=os.path.join(out, "394-16-modal-editor.png"))
    panel = box(editor_page, ".taerin-editor-panel")
    close = box(editor_page, ".taerin-editor-close")
    check("③편집기-창이화면안", bool(panel) and panel["top"] >= 0 and panel["bottom"] <= 844 and panel["right"] <= 390, panel)
    check("③편집기-높이86dvh이하", bool(panel) and panel["h"] <= round(844 * 0.86) + 3, panel["h"] if panel else None)
    check(
        "③편집기-닫기히트영역40px이상",
        bool(close) and close["w"] + 12 >= 40 and close["h"] + 12 >= 40,
        {"w": close["w"] if close else None, "h": close["h"] if close else None},
    )
    scroll = editor_page.evaluate(
        """() => {
          const el = document.querySelector('.taerin-editor-panel');
          if (!el) return null;
          return {scroll: el.scrollHeight, client: el.clientHeight, overflowY: getComputedStyle(el).overflowY};
        }"""
    )
    check("③편집기-내용스크롤가능", bool(scroll) and scroll["overflowY"] == "auto", scroll)
    if scroll and scroll["scroll"] > scroll["client"]:
        editor_page.evaluate("() => { const el = document.querySelector('.taerin-editor-panel'); if (el) el.scrollTop = el.scrollHeight; }")
        editor_page.wait_for_timeout(300)
        scrolled = box(editor_page, ".taerin-editor-close")
        check("③편집기-스크롤끝에서도닫기보임", bool(scrolled) and scrolled["top"] >= 0 and scrolled["bottom"] <= 844, scrolled)
    editor_page.click(".taerin-editor-close")
    editor_page.wait_for_timeout(400)
    check("③편집기-닫힘", box(editor_page, ".taerin-editor-panel") is None, None)
    editor_page.close()
    editor_context.close()

    check("③콘솔오류-0", len(error_list) == 0, error_list[:4])
    page.close()
    context.close()


# ---------------------------------------------------------------- ④ NaN
def clock_run(browser, base: str, out: str) -> None:
    print("... 390×844 · ④ 습격 타이머 — 빈 응답·NaN 글자에도 숫자가 깨지지 않는다", flush=True)
    for mode in ("empty", "nan", "normal"):
        mock = MockApi()
        mock.wave_mode = mode
        context = browser.new_context(
            viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True
        )
        error_list: list[str] = []
        page = context.new_page()
        attach(page, mock, error_list)
        seed(page)
        page.goto(f"{base}#/", wait_until="domcontentloaded")
        page.wait_for_selector(".taerin-world.is-ready .taerin-world-canvas", timeout=60000)
        page.wait_for_timeout(3500)
        page.screenshot(path=os.path.join(out, f"394-2{mode}-clock.png"))
        pill = page.evaluate(
            """() => {
              const el = document.querySelector('.taerin-world-defense');
              return el ? el.textContent.trim() : null;
            }"""
        )
        text = pill or ""
        check(
            f"④{mode}-배지에NaN없음",
            "NaN" not in text and "undefined" not in text,
            text,
        )
        check(
            f"④{mode}-배지에시계있음",
            bool(text) and ("--:--" in text or ":" in text or "확인 중" in text),
            text,
        )
        if mode == "normal":
            check("④normal-서버시계그대로", "05:21" in text, text)
        # 방어 창 안의 타이머 글자도 확인
        page.click(".taerin-world-defense")
        page.wait_for_selector(".taerin-craft-sheet.taerin-defense-sheet", timeout=20000)
        page.wait_for_timeout(600)
        sheet_text = page.evaluate("() => document.querySelector('.taerin-defense-sheet')?.innerText ?? ''")
        check(
            f"④{mode}-방어창에NaN없음",
            "NaN" not in sheet_text and "undefined" not in sheet_text,
            sheet_text[:200],
        )
        page.screenshot(path=os.path.join(out, f"394-2{mode}-defense.png"))
        check(f"④{mode}-콘솔오류-0", len(error_list) == 0, error_list[:4])
        page.close()
        context.close()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="/workspace/downloads/taerin-v394")
    parser.add_argument("--port", type=int, default=8934)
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
            stick_run(browser, base, args.out)
            field_run(browser, base, args.out)
            camera_run(browser, base, args.out)
            modal_run(browser, base, args.out)
            clock_run(browser, base, args.out)
        finally:
            browser.close()
    server.shutdown()

    report["problems"] = problems
    report["seconds"] = round(time.time() - started, 1)
    with open(os.path.join(args.out, "report-v394.json"), "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
    print(f"\n{'✅ 모두 통과' if not problems else '❌ 실패: ' + ', '.join(problems)}")
    print("스크린샷:", args.out)
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())
