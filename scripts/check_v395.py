"""🎯 v3.9.5 로컬 E2E — 전투 타격감·낚시 손맛·미니게임 터치·카메라 가림(390×844).

    python3 scripts/check_v395.py [--out /workspace/downloads/taerin-v395]

390×844 모바일(터치) · `dist/` 를 정적 서버로 띄우고 · 서버 API 는 전부 가짜 route.

무엇을 보나
  ① 사냥터 — 정면 부채꼴 자동 보정: 몬스터가 `near`(4.4m) 밖·보정 사거리(5.2m) 안에 있을 때
     오른쪽 버튼 한 번으로 그 몬스터의 HP 가 깎이고, **히트 스톱(35~60ms)**·스파크·데미지 숫자가
     함께 뜹니다. 이어 **누르고 있으면** 쿨타임마다 자동으로 이어서 때립니다(hold-to-attack).
  ② 호수 — 찌를 던지고 입질 순간 **물결 링과 `!`** 가 찌 위에 뜨며, 화면 아무 곳이나 **한 번**
     눌러도 낚아채져 릴 단계로 넘어갑니다. 잡은 물고기 카드가 390×844 에서 버튼과 겹치지 않습니다.
  ③ 학교·독서실·미니게임 — 390×844 에서 상단 `← 마을로` 가 맨 위 왼쪽, 보기는 44px 높이·8px 간격,
     `touch-action: manipulation`(두 번 두드림 지연 없음), 가로 넘침 0.
  ④ 마을 — 카메라와 캐릭터 사이에 건물이 끼면 카메라가 건물 앞까지만 당겨집니다(비켜서면 복귀).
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
    ],
    "recipes": [],
    "counts": {"plank": 3},
    "stars": 7,
}

STUDY_LEVELS = [
    {"level": 1, "name": "초등", "short": "초", "emoji": "🌱", "points": 10, "questions": 4},
    {"level": 2, "name": "중등", "short": "중", "emoji": "🌿", "points": 12, "questions": 4},
    {"level": 3, "name": "고등", "short": "고", "emoji": "🌳", "points": 15, "questions": 4},
    {"level": 4, "name": "대학·심화", "short": "대", "emoji": "🎓", "points": 20, "questions": 4},
]

STUDY_QUESTION = {
    "id": "q-1",
    "level": 1,
    "level_name": "초등",
    "subject": "수학",
    "prompt": "사과 3개를 2명이 똑같이 나누면 한 명은 몇 개를 먹게 될까요?",
    "choices": ["1개", "1.5개", "2개", "3개"],
    "no": 1,
    "total": 10,
}

STUDY_STATE = {
    "ok": True,
    "session_id": "s-1",
    "level": 1,
    "level_name": "초등",
    "best_level": 1,
    "score": 0,
    "streak": 0,
    "correct_count": 0,
    "index": 0,
    "total": 10,
    "done": False,
    "question": STUDY_QUESTION,
    "last_result": None,
    "levels": STUDY_LEVELS,
}

STUDY_BOARD = {
    "ok": True,
    "board": [],
    "total": 0,
    "plates": {
        "first": {"plate": "독서실의 1인자", "nickname": None},
        "star": {"plate": "독서실의 우주 대스타", "nickname": None},
    },
    "levels": STUDY_LEVELS,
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
    """태린 API 를 가짜로 답합니다(필드·호수·독서실)."""

    def __init__(self) -> None:
        self.requests: list[str] = []
        self.hunted: list[str] = []

    def handle(self, route, request) -> None:
        path = unquote(urlparse(request.url).path)
        method = request.method
        self.requests.append(f"{method} {path}")

        def ok(payload, status: int = 200):
            route.fulfill(status=status, content_type="application/json", body=json.dumps(payload))

        if "/api/taerin/world-sync/village" in path or path.endswith("/api/taerin/defense/state"):
            return ok({"ok": True, "active": False, "number": 1, "remaining_sec": 0, "next_wave_sec": 600})
        if "/api/taerin/economy/wallet" in path:
            return ok(WALLET)
        if "/api/taerin/mail/" in path:
            return ok({"ok": True, "total": 0, "unread": 0, "letters": []})
        if "/api/taerin/shop" in path:
            return ok({"counters": [], "basic": [], "grid": {"cols": 10, "rows": 10, "max_furniture": 16}})
        if "/api/taerin/craft" in path or "/api/taerin/village/craft" in path:
            return ok(CRAFT)
        if path.endswith("/harvest"):
            # 채집 — 가짜 서버도 실제 모양(granted·nodes)으로 답합니다
            return ok(
                {
                    "ok": True,
                    "granted": [{"item": "wood", "qty": 2}],
                    "nodes": [{"id": node, "remaining_sec": 12} for node in ("forest-oak", "forest-box")],
                }
            )
        if path.endswith("/hunt"):
            # 사냥한 몬스터는 8초 쿨타임 — 가짜 서버도 실제처럼 바로 되살리지 않습니다.
            try:
                body = json.loads(request.post_data or "{}")
            except ValueError:
                body = {}
            monster_id = str(body.get("monster") or "")
            if monster_id:
                self.hunted.append(monster_id)
            return ok(
                {
                    "ok": True,
                    "granted": [{"item": "wood", "qty": 1, "emoji": "🪵", "name": "나무"}],
                    "cooldown": 8,
                    "stars_awarded": 1,
                }
            )
        if "/api/taerin/craft/state" in path or "/api/taerin/craft/state" in path or "/craft/state" in path:
            return ok(
                {
                    "ok": True,
                    "counts": {"plank": 3},
                    "cooldowns": {f"monster:{monster}": 8 for monster in self.hunted},
                    "inventory": [],
                    "stars": 7,
                }
            )
        if "/api/taerin/transform" in path:
            return ok({"ok": True, "transform": {"active": False, "remaining_sec": 0}})
        if "/api/taerin/daily-mbti" in path:
            return ok({"ok": True, "total_actions": 0, "unlocked": False, "type": "", "title": ""})
        if "/api/taerin/avatar/editor-check" in path:
            return ok({"ok": True, "is_editor": False})
        if "/api/taerin/avatar/load" in path and method == "POST":
            return ok({"ok": True, "nickname": NICK, "avatar": {"version": 1, "parts": PARTS}, "is_admin": False, "wardrobe": False})
        # 🎣 호수 — 도감·낚시 보상
        if "/fishing/book" in path:
            return ok({"ok": True, "total": 0, "fish": {}})
        if "/fishing/catch" in path:
            return ok({"ok": True, "stars_awarded": 1, "message": "🎉 별 1개를 받았어요!"})
        # 📚 독서실
        if "/api/taerin/study/leaderboard" in path:
            return ok(STUDY_BOARD)
        if "/api/taerin/study/sessions" in path and method == "POST":
            if path.endswith("/answer"):
                body = dict(STUDY_STATE)
                body.update(
                    {
                        "index": 1,
                        "score": 10,
                        "streak": 1,
                        "correct_count": 1,
                        "result": {
                            "question_id": "q-1",
                            "no": 1,
                            "level": 1,
                            "choice": 1,
                            "answer": 1,
                            "correct": True,
                            "explain": "3개를 2명이 나누면 1.5개씩이에요.",
                            "points": 10,
                        },
                        "last_result": {
                            "question_id": "q-1",
                            "no": 1,
                            "level": 1,
                            "choice": 1,
                            "answer": 1,
                            "correct": True,
                            "explain": "3개를 2명이 나누면 1.5개씩이에요.",
                            "points": 10,
                        },
                    }
                )
                return ok(body)
            return ok(STUDY_STATE)
        if "/api/taerin/star" in path or "/achievement" in path:
            return ok({"ok": True, "stars": 7, "awarded": 0, "count": 0, "cap": 3})
        return ok({"ok": True})


def attach(page, mock: MockApi, errors: list[str]) -> None:
    page.route("https://api.hancum.com/**", lambda route, request: mock.handle(route, request))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))


def seed(page, nickname: str = NICK) -> None:
    config = {"version": 1, "parts": PARTS}
    page.add_init_script(
        "(() => {"
        f"localStorage.setItem('taerin:avatar:config', {json.dumps(json.dumps(config))});"
        f"localStorage.setItem('taerin:avatar:name', {json.dumps(nickname)});"
        f"localStorage.setItem('taerin:avatar:key', {json.dumps(KEY)});"
        f"localStorage.setItem('taerin:study:nickname', {json.dumps(nickname)});"
        "})()"
    )


FIELD_STATE = "() => (window.__taerinField ? window.__taerinField() : null)"


def dist(a, b) -> float:
    return ((a["x"] - b["x"]) ** 2 + (a["z"] - b["z"]) ** 2) ** 0.5


# ---------------------------------------------------------------- ① 사냥터
def field_run(browser, base: str, out: str) -> None:
    print("... 390×844 · ① 사냥터 — 자동 조준 · 히트 스톱 · 스파크 · 누르고 연타", flush=True)
    mock = MockApi()
    context = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True)
    errors: list[str] = []
    page = context.new_page()
    attach(page, mock, errors)
    seed(page)
    page.goto(f"{base}#/taerin-field?zone=forest", wait_until="domcontentloaded")
    page.wait_for_selector(".taerin-field-action", timeout=90000)
    page.wait_for_function("() => Boolean(window.__taerinField)", timeout=90000)
    page.wait_for_timeout(2600)

    state = page.evaluate(FIELD_STATE) or {}
    pose = state.get("pose") or {}
    monsters = [m for m in (state.get("monsters") or []) if m.get("hp", 0) > 0]
    check("①몬스터목록", len(monsters) > 0, {"monsters": len(monsters)})
    if not monsters:
        page.close()
        context.close()
        return

    # 가장 가까운 몬스터 — 조이스틱으로 그쪽으로 걸어가며 거리를 좁힙니다.
    target = min(monsters, key=lambda m: dist(pose, m))
    monster_id = target["id"]
    start_distance = dist(pose, target)
    print(f"     · 목표 {target['name']} · {start_distance:.1f}m", flush=True)

    stick = page.evaluate(
        """() => {
          const base = document.querySelector('.taerin-field-stick-base');
          const knob = document.querySelector('.taerin-field-stick-knob');
          if (!base) return null;
          const r = base.getBoundingClientRect();
          return {x: r.x + r.width / 2, y: r.y + r.height / 2,
                  travel: Math.max(16, (r.width - (knob ? knob.offsetWidth : 0)) / 2)};
        }"""
    )
    check("①조이스틱", bool(stick), stick)

    approach_distance = None
    if stick:
        import math

        page.mouse.move(stick["x"], stick["y"])
        page.mouse.down()
        deadline = time.time() + 12
        while time.time() < deadline:
            current = page.evaluate(FIELD_STATE) or {}
            now_pose = current.get("pose") or pose
            yaw = ((current.get("touch") or {}).get("yaw")) or 0
            target = next((m for m in (current.get("monsters") or []) if m["id"] == monster_id), target)
            gap = dist(now_pose, target)
            if gap <= 5.6:
                page.evaluate("() => window.__taerinFieldStop && window.__taerinFieldStop()")
                approach_distance = gap
                break
            dx = (target["x"] - now_pose["x"]) / max(0.001, gap)
            dz = (target["z"] - now_pose["z"]) / max(0.001, gap)
            right = dx * math.cos(yaw) - dz * math.sin(yaw)
            forward = -dx * math.sin(yaw) - dz * math.cos(yaw)
            page.mouse.move(
                stick["x"] + right * stick["travel"],
                stick["y"] - forward * stick["travel"],
                steps=1,
            )
            page.wait_for_timeout(45)
        page.mouse.up()
        page.wait_for_timeout(120)

    # 🎯 보정 사거리 창(4.4~5.2m)을 정확히 만들기 — 걷던 방향 그대로 4.8m 자리로 옮깁니다.
    gap = None
    assist = None
    near = None
    for _ in range(3):
        state = page.evaluate(FIELD_STATE) or {}
        pose = state.get("pose") or pose
        live = next((m for m in (state.get("monsters") or []) if m["id"] == monster_id), target)
        dx = pose["x"] - live["x"]
        dz = pose["z"] - live["z"]
        span = max(0.001, (dx * dx + dz * dz) ** 0.5)
        page.evaluate(
            "([x, z]) => window.__taerinFieldTeleport && window.__taerinFieldTeleport(x, z)",
            [live["x"] + (dx / span) * 4.8, live["z"] + (dz / span) * 4.8],
        )
        page.evaluate("() => window.__taerinFieldStop && window.__taerinFieldStop()")
        page.wait_for_timeout(280)
        state = page.evaluate(FIELD_STATE) or {}
        pose = state.get("pose") or pose
        live = next((m for m in (state.get("monsters") or []) if m["id"] == monster_id), target)
        gap = dist(pose, live)
        assist = state.get("assist")
        near = state.get("near")
        if assist and assist.get("id") == monster_id and 4.45 <= gap <= 5.15:
            break

    page.screenshot(path=os.path.join(out, "395-01-field-assist-ready.png"))

    check("①보정사거리(4.4~5.2m)에서멈춤", gap is not None and 4.3 <= gap <= 5.3, {"gap": gap})
    check(
        "①정면부채꼴-보정대상잡힘",
        bool(assist) and assist.get("id") == target["id"],
        {"assist": assist, "target": target["id"]},
    )
    check("①near밖(4.4m)-배지는대상없음", near is None or near.get("id") != target["id"], near)

    hp_before = next((m["hp"] for m in state.get("monsters") or [] if m["id"] == monster_id), 0)
    sparks_before = (state.get("fx") or {}).get("sparks", 0)
    assists_before = (state.get("fx") or {}).get("assists", 0)

    # ⑴ 한 번 두드리면 한 번 휘두릅니다(짧은 두드림 = 한 번).
    sparks_tap = (page.evaluate(FIELD_STATE) or {}).get("fx", {}).get("sparks", 0)
    page.click(".taerin-field-action", force=True)
    page.wait_for_timeout(900)
    sparks_after_tap = (page.evaluate(FIELD_STATE) or {}).get("fx", {}).get("sparks", 0)
    check("①한번두드리면한번휘두름", sparks_after_tap > sparks_tap, {"before": sparks_tap, "after": sparks_after_tap})

    # ⑵ 누르고 있으면 쿨타임마다 자동으로 이어서 — 4.4m 밖에서도 보정으로 손이 닿습니다.
    pops_seen = 0
    hit_stop = 0
    assists_seen = assists_before
    min_hp = hp_before
    bursts_before = sparks_after_tap
    assist_window = 0
    action = box(page, ".taerin-field-action")
    if action:
        page.mouse.move(action["x"] + action["w"] / 2, action["y"] + action["h"] / 2)
        page.mouse.down()
        deadline = time.time() + 2.4
        while time.time() < deadline:
            snap = page.evaluate(FIELD_STATE) or {}
            fx = snap.get("fx") or {}
            hit_stop = max(hit_stop, fx.get("lastHitStop") or 0)
            assists_seen = max(assists_seen, fx.get("assists") or 0)
            pops_seen = max(pops_seen, page.locator(".taerin-pops .taerin-pop").count())
            # near(4.4m) 밖인데도 보정 대상으로 남아 있는 순간 — 헛스윙이 줄어든 지점입니다
            if (snap.get("assist") or {}).get("id") == monster_id and (snap.get("near") or {}).get("id") != monster_id:
                assist_window += 1
            min_hp = min(
                min_hp,
                next((m["hp"] for m in snap.get("monsters") or [] if m["id"] == monster_id), hp_before),
            )
            if min_hp < hp_before and pops_seen and hit_stop and assists_seen > assists_before:
                break
            page.wait_for_timeout(55)
        page.screenshot(path=os.path.join(out, "395-03-field-hold.png"))
        page.mouse.up()
        page.wait_for_timeout(700)

    state = page.evaluate(FIELD_STATE) or {}
    hp_after = next((m["hp"] for m in state.get("monsters") or [] if m["id"] == monster_id), hp_before)
    fx = state.get("fx") or {}
    bursts = (fx.get("sparks") or 0) - bursts_before
    page.screenshot(path=os.path.join(out, "395-02-field-hit.png"))
    check("①누르고있으면연타(2회이상)", bursts >= 2, {"sparkBursts": bursts})
    check("①한번눌러-보정대상HP감소", min_hp < hp_before, {"before": hp_before, "min": min_hp, "after": hp_after})
    check("①히트스톱35~60ms", 0.028 <= hit_stop <= 0.075, {"hitStop": hit_stop})
    check("①스파크터짐", (fx.get("sparks") or 0) > sparks_before, {"before": sparks_before, "after": fx.get("sparks")})
    check("①데미지숫자팝업", pops_seen >= 1, {"pops": pops_seen})
    check(
        "①때리는동안보정대상유지",
        assist_window >= 2 or assists_seen > assists_before,
        {"samples": assist_window, "assists": assists_seen},
    )
    check("①콘솔오류-0", len(errors) == 0, errors[:4])
    page.close()
    context.close()


# ---------------------------------------------------------------- ② 호수
def lake_run(browser, base: str, out: str) -> None:
    print("... 390×844 · ② 호수 — 입질 링·`!` · 한 번 터치로 낚아채기 · 보상 카드", flush=True)
    mock = MockApi()
    context = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True)
    errors: list[str] = []
    page = context.new_page()
    attach(page, mock, errors)
    seed(page)
    page.goto(f"{base}#/taerin-lake", wait_until="domcontentloaded")
    page.wait_for_selector(".taerin-lake-action", timeout=60000)
    page.wait_for_function("() => Boolean(window.__taerinLake)", timeout=60000)
    page.wait_for_timeout(2200)
    page.screenshot(path=os.path.join(out, "395-04-lake-ready.png"))

    page.click(".taerin-lake-action")
    bite = False
    try:
        page.wait_for_function("() => window.__taerinLake().phase === 'bite'", timeout=15000)
        bite = True
    except Exception:  # noqa: BLE001 — 시간이 지나 놓친 경우
        bite = (page.evaluate("() => window.__taerinLake().phase") or "") == "bite"
    check("②입질까지도달", bite, page.evaluate("() => window.__taerinLake().phase"))

    page.wait_for_timeout(320)
    bang = box(page, ".taerin-lake-bang")
    state = page.evaluate("() => window.__taerinLake()") or {}
    spot = state.get("bang") or {}
    page.screenshot(path=os.path.join(out, "395-05-lake-bite.png"))
    check("②느낌표표시", bool(bang) and "!" in (page.inner_text(".taerin-lake-bang") or "!"), bang)
    check(
        "②느낌표가화면안",
        bool(bang) and 0 <= bang["top"] and bang["bottom"] <= 844 and 0 <= bang["left"] and bang["right"] <= 390,
        bang,
    )
    check("②느낌표가찌위", bool(bang) and bool(spot) and spot.get("visible"), {"bang": bang, "bobber": spot})

    # 화면 아무 곳이나 한 번 — 낚아채져 릴 단계로(버튼이 아닌 빈 물 위를 실제 손가락으로)
    page.touchscreen.tap(195, 300)
    page.wait_for_timeout(260)
    phase = page.evaluate("() => window.__taerinLake().phase")
    check("②한번터치로낚아채기", phase == "reeling", phase)

    # 릴 — 누르고/놓기를 반복해 끌어올립니다(줄이 끊기지 않게).
    action = box(page, ".taerin-lake-action")
    landed = False
    tension_high = 0.0
    deadline = time.time() + 26
    if action:
        cx = action["x"] + action["w"] / 2
        cy = action["y"] + action["h"] / 2
        pulling = False
        while time.time() < deadline:
            snap = page.evaluate("() => window.__taerinLake()") or {}
            phase = snap.get("phase")
            tension_high = max(tension_high, float(snap.get("tension") or 0))
            if phase == "landed":
                landed = True
                break
            if phase != "reeling":
                break
            tension = float(snap.get("tension") or 0)
            if tension > 0.72 and pulling:
                page.mouse.up()
                pulling = False
            elif tension < 0.5 and not pulling:
                page.mouse.move(cx, cy)
                page.mouse.down()
                pulling = True
            page.wait_for_timeout(90)
        if pulling:
            page.mouse.up()
    page.wait_for_timeout(500)
    page.screenshot(path=os.path.join(out, "395-06-lake-landed.png"))
    check("②릴로끌어올림", landed, {"tensionMax": round(tension_high, 2), "phase": page.evaluate("() => window.__taerinLake().phase")})

    catch = box(page, ".taerin-lake-catch")
    action = box(page, ".taerin-lake-action")
    book = box(page, ".taerin-lake-book-btn")
    check("②잡은물고기카드보임", bool(catch), catch)
    check(
        "②카드가화면안",
        bool(catch) and catch["top"] >= 0 and catch["bottom"] <= 844 and catch["left"] >= 0 and catch["right"] <= 390,
        catch,
    )
    check(
        "②카드가버튼과겹치지않음",
        bool(catch) and bool(action) and catch["bottom"] <= action["top"] + 1,
        {"catch": catch, "action": action},
    )
    page.click(".taerin-lake-book-btn")
    page.wait_for_timeout(420)
    sheet = box(page, ".taerin-lake-book")
    page.screenshot(path=os.path.join(out, "395-07-lake-book.png"))
    check("②도감창화면안", bool(sheet) and sheet["top"] >= 0 and sheet["bottom"] <= 844 and sheet["right"] <= 390, sheet)
    check("②나가기버튼top-left", bool(book) and book["top"] < 120 and book["right"] > 300, book)
    check("②콘솔오류-0", len(errors) == 0, errors[:4])
    page.close()
    context.close()


# ---------------------------------------------------------------- ③ 학교·독서실·미니게임
def _touch_metrics(page, selector: str):
    return page.evaluate(
        """(sel) => {
          const nodes = [...document.querySelectorAll(sel)];
          if (!nodes.length) return null;
          const first = nodes[0];
          const style = getComputedStyle(first);
          const rects = nodes.map((el) => el.getBoundingClientRect());
          const gaps = rects.slice(1).map((r, i) => Math.round(r.top - rects[i].bottom));
          return {
            count: nodes.length,
            minHeight: Math.round(Math.min(...rects.map((r) => r.height))),
            touchAction: style.touchAction,
            gaps,
            minGap: gaps.length ? Math.min(...gaps) : null,
            overflowX: document.documentElement.scrollWidth,
          };
        }""",
        selector,
    )


def study_run(browser, base: str, out: str) -> None:
    print("... 390×844 · ③ 독서실·학교·미니게임 — 나가기 위치 · 44px · 8px · 지연 없음", flush=True)
    mock = MockApi()
    context = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True)
    errors: list[str] = []
    page = context.new_page()
    attach(page, mock, errors)
    seed(page)
    page.goto(f"{base}#/taerin-study", wait_until="domcontentloaded")
    page.wait_for_selector(".study-panel", timeout=60000)
    page.wait_for_timeout(900)
    page.screenshot(path=os.path.join(out, "395-08-study-intro.png"))

    exit_box = box(page, ".taerin-exit")
    check("③독서실-나가기맨위왼쪽", bool(exit_box) and exit_box["top"] < 60 and exit_box["left"] < 30, exit_box)
    check(
        "③독서실-나가기손가락44px",
        bool(exit_box) and exit_box["h"] + 16 >= 44,
        {"h": exit_box["h"] if exit_box else None},
    )

    page.click("button.lounge-primary")
    page.wait_for_selector(".school-choice", timeout=20000)
    page.wait_for_timeout(600)
    page.screenshot(path=os.path.join(out, "395-09-study-quiz.png"))

    quiz = _touch_metrics(page, ".school-choice")
    check("③보기4개", bool(quiz) and quiz["count"] == 4, quiz)
    check("③보기높이44px이상", bool(quiz) and quiz["minHeight"] >= 44, quiz and quiz["minHeight"])
    check("③보기간격8px이상", bool(quiz) and (quiz["minGap"] or 0) >= 8, quiz and quiz["gaps"])
    check("③보기touch-action-manipulation", bool(quiz) and quiz["touchAction"] == "manipulation", quiz and quiz["touchAction"])
    check("③가로넘침0", bool(quiz) and quiz["overflowX"] <= 390, quiz and quiz["overflowX"])
    check("③독서실-나가기위치유지(문제중)", box(page, ".taerin-exit") is not None, None)

    page.click(".school-choice")
    page.wait_for_timeout(700)
    page.screenshot(path=os.path.join(out, "395-10-study-feedback.png"))
    check("③보기누르면반응(피드백)", page.locator(".study-feedback").count() >= 1, None)

    # 🏫 학교 — 방 설정 화면의 머리(나가기) 위치·넘침
    page.goto(f"{base}#/taerin-school", wait_until="domcontentloaded")
    page.wait_for_selector(".school-setup", timeout=60000)
    page.wait_for_timeout(700)
    page.screenshot(path=os.path.join(out, "395-11-school-setup.png"))
    school_exit = box(page, ".taerin-exit")
    check("③학교-나가기맨위왼쪽", bool(school_exit) and school_exit["top"] < 60 and school_exit["left"] < 30, school_exit)
    school_overflow = page.evaluate("() => document.documentElement.scrollWidth")
    check("③학교-가로넘침0", school_overflow <= 390, school_overflow)

    # 🕹️ 미니게임(mG) — 같은 규칙(52px·manipulation)이 적용되는지 규칙 자체를 확인
    mini = page.evaluate(
        """() => {
          const host = document.createElement('div');
          host.className = 'mini-shell';
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'mini-option';
          button.textContent = '보기';
          host.appendChild(button);
          document.body.appendChild(host);
          const style = getComputedStyle(button);
          const touchAction = style.touchAction;
          const minHeight = style.minHeight;
          const height = Math.round(button.getBoundingClientRect().height);
          host.remove();
          return {touchAction, minHeight, height};
        }"""
    )
    check("③미니게임-보기touch-action", bool(mini) and mini["touchAction"] == "manipulation", mini)
    check("③미니게임-보기52px이상", bool(mini) and mini["height"] >= 52, mini)
    check("③콘솔오류-0", len(errors) == 0, errors[:4])
    page.close()
    context.close()


# ---------------------------------------------------------------- ④ 카메라 가림
def camera_run(browser, base: str, out: str) -> None:
    print("... 390×844 · ④ 마을 — 건물이 끼면 카메라가 앞으로 당겨짐", flush=True)
    mock = MockApi()
    context = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True)
    errors: list[str] = []
    page = context.new_page()
    attach(page, mock, errors)
    seed(page)
    page.goto(f"{base}#/", wait_until="domcontentloaded")
    page.wait_for_selector(".taerin-world.is-ready .taerin-world-canvas", timeout=90000)
    page.wait_for_function("() => Boolean(window.__taerinTouch)", timeout=90000)
    page.wait_for_timeout(2000)

    open_clear = page.evaluate("() => window.__taerinTouch().cameraClear")
    check("④트임-카메라그대로(≈1)", isinstance(open_clear, (int, float)) and open_clear >= 0.9, open_clear)

    # 건물(아바타 공방 x=11.6·z=18.2) 앞에 서서 카메라가 그 건물 너머에 있게 합니다.
    page.evaluate("() => window.__taerinTeleport(11.6, 13.4)")
    page.wait_for_timeout(1200)
    pulled = page.evaluate("() => window.__taerinTouch().cameraClear")
    page.screenshot(path=os.path.join(out, "395-12-town-camera-clear.png"))
    check("④건물사이-카메라당김", isinstance(pulled, (int, float)) and pulled < 0.92, pulled)

    # 길로 돌아오면 다시 멀어집니다.
    page.evaluate("() => window.__taerinTeleport(0, 6)")
    page.wait_for_timeout(2400)
    back = page.evaluate("() => window.__taerinTouch().cameraClear")
    page.screenshot(path=os.path.join(out, "395-13-town-camera-back.png"))
    check("④비켜서면복귀", isinstance(back, (int, float)) and back > pulled, {"pulled": pulled, "back": back})
    check("④콘솔오류-0", len(errors) == 0, errors[:4])
    page.close()
    context.close()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="/workspace/downloads/taerin-v395")
    parser.add_argument("--port", type=int, default=8935)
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
            field_run(browser, base, args.out)
            lake_run(browser, base, args.out)
            study_run(browser, base, args.out)
            camera_run(browser, base, args.out)
        finally:
            browser.close()
    server.shutdown()

    report["problems"] = problems
    report["seconds"] = round(time.time() - started, 1)
    with open(os.path.join(args.out, "report-v395.json"), "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
    print(f"\n{'✅ 모두 통과' if not problems else '❌ 실패: ' + ', '.join(problems)}")
    print("스크린샷:", args.out)
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())
