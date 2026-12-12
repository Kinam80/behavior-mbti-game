"""🦸 태린이 마을 4단계(v3.3.0) — 동네 주민 히어로 5종 · 각성 컷인 · 긴급 속보.

390×844 · 1280×800 두 크기에서 실제 헤드리스 크롬으로 확인합니다.

  1) `🛡️ 마을 방어` 창 — 탭 4개(방어선·소굴 토벌·히어로·교환소) + 히어로 5명 카드
  2) 습격 중 — 왼쪽 아래 **빠른 각성** 버튼
  3) 각성 — **만화풍 각성 컷인**(중앙) + 🚨 **[긴급 속보]** 배너, 누르면 즉시 닫힘
  4) 3D — 히어로가 길로 달려 나와 **필살기 이펙트**로 몬스터를 실제로 쓰러뜨림
  5) 위기 자동 각성 — 몬스터가 코앞이면 준비된 히어로가 스스로 나감

서버 시계·보상은 기다릴 수 없으므로 `/api/taerin/defense/state` · `/api/taerin/heroes*` 응답만
**테스트용으로 흉내 냅니다**(실제 서버 값·규칙은 그대로). 테스트 아바타는 `검증`/`검증폰`, 키 `1234`.
"""

from __future__ import annotations

import json
import os
import sys

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8321"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/workspace/downloads/taerin-stage4-v330"
os.makedirs(OUT, exist_ok=True)

SEED = """
([name, auto]) => {
  const parts = {
    gender: "girl", skin: "peach", hair: "long", hairColor: "brown",
    eyes: "sparkle", mouth: "smile", outfit: "sailor", outfitColor: "navy",
    accessory: "none", back: "none", hand: "none", background: "sky",
  };
  localStorage.setItem("taerin:avatar:config", JSON.stringify({ version: 1, parts }));
  localStorage.setItem("taerin:avatar:name", name);
  localStorage.setItem("taerin:avatar:key", "1234");
  localStorage.setItem("taerin:avatar:admin", "0");
  localStorage.setItem("taerin:heroes:auto", auto);
  localStorage.setItem("taerin:defense:gear", JSON.stringify({
    weapon: "weapon-thunder-blade", armor: "armor-starlight-cape",
    bonus: { atk: 3, guard: 1, dark: 2, contribution: 3 },
  }));
}
"""

SNAP = """
() => {
  const box = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") return null;
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
  };
  const sheet = document.querySelector(".taerin-defense-sheet");
  const cutin = document.querySelector(".taerin-cutin");
  const breaking = document.querySelector(".taerin-breaking");
  return {
    cutin: Boolean(cutin),
    cutinText: cutin ? cutin.innerText.replace(/\\s+/g, " ").trim().slice(0, 200) : null,
    cutinBox: box(".taerin-cutin-card"),
    breaking: breaking ? breaking.innerText.replace(/\\s+/g, " ").trim().slice(0, 160) : null,
    breakingBox: box(".taerin-breaking"),
    quick: box(".taerin-hero-quick"),
    quickCount: document.querySelectorAll(".taerin-hero-quick-btn").length,
    attackBox: box(".taerin-world-attack"),
    stickBox: box(".taerin-world-stick-base"),
    badgeBox: box(".taerin-world-defense"),
    topBox: box(".taerin-world-top"),
    sheet: Boolean(sheet),
    tabs: [...document.querySelectorAll(".taerin-craft-tab")].map((el) => el.textContent.trim()),
    heroNames: [...document.querySelectorAll(".taerin-hero-title b")].map((el) => el.textContent.trim()),
    panelText: sheet ? sheet.innerText.replace(/\\s+/g, " ").slice(0, 1400) : "",
    version: document.querySelector(".taerin-version-badge")?.textContent ?? null,
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    viewport: { w: window.innerWidth, h: window.innerHeight },
  };
}
"""

MONSTERS = [
    {"id": "shadow-slime", "name": "그림자 슬라임", "emoji": "🟣", "look": "slime", "hp": 3, "speed": 3.4, "dark": 1, "count": 1, "slot": 0},
    {"id": "dark-bat", "name": "어둠 박쥐", "emoji": "🦇", "look": "bat", "hp": 3, "speed": 3.6, "dark": 1, "count": 1, "slot": 1},
    {"id": "thorn-boar", "name": "가시 멧돼지", "emoji": "🐗", "look": "boar", "hp": 3, "speed": 3.2, "dark": 1, "count": 1, "slot": 2},
    {"id": "ghost-wolf", "name": "유령 늑대", "emoji": "🐺", "look": "wolf", "hp": 3, "speed": 3.5, "dark": 2, "count": 1, "slot": 3},
    {"id": "stone-golem", "name": "돌 골렘", "emoji": "🗿", "look": "golem", "hp": 3, "speed": 3.0, "dark": 3, "count": 1, "slot": 4},
    {"id": "shadow-knight", "name": "그림자 기사", "emoji": "⚔️", "look": "knight", "hp": 3, "speed": 3.3, "dark": 3, "count": 1, "slot": 5},
]

LINES = [
    {"id": "police", "name": "경찰 초소", "emoji": "🚓", "short": "경찰", "desc": "", "levels": [{"level": 0, "name": "경비 없음", "atk": 0, "range": 0, "rate": 0, "cost_stars": 0, "cost_items": [], "desc": "아직 경찰이 서지 않아요"}], "current": 0, "maxed": False},
    {"id": "swat", "name": "특공대", "emoji": "🥷", "short": "특공대", "desc": "", "levels": [{"level": 0, "name": "대기 중", "atk": 0, "range": 0, "rate": 0, "cost_stars": 0, "cost_items": [], "desc": "특공대가 아직 오지 않았어요"}], "current": 0, "maxed": False},
    {"id": "turret", "name": "방어 포탑", "emoji": "🔫", "short": "포탑", "desc": "", "levels": [{"level": 0, "name": "포탑 없음", "atk": 0, "range": 0, "rate": 0, "cost_stars": 0, "cost_items": [], "desc": "포탑을 아직 세우지 않았어요"}], "current": 0, "maxed": False},
]

BASE_STATE = {
    "ok": True,
    "nickname": "검증",
    "defenses": LINES,
    "levels": {"police": 0, "swat": 0, "turret": 0},
    "total_levels": 0,
    "dark_stars": 9,
    "lair": {"cleared_today": False, "day": "", "rewards": {"party": {"dark": 6, "items": {}}, "solo": {"dark": 4, "items": {}}}},
    "materials": [],
    "owned": {},
    "equipment": {
        "weapon": "weapon-thunder-blade",
        "armor": "armor-starlight-cape",
        "bonus": {"atk": 3, "guard": 1, "dark": 2, "contribution": 3},
    },
    "today": {"waves": 1, "kills": 2, "dark": 2},
}

# 히어로 상태 — 이름·필살기·조건·쿨타임은 화면 폴백 카탈로그가 채웁니다(서버 응답은 상태만).
HERO_ROWS = [
    {"id": "captain_han", "unlocked": True, "summons": 2, "cooldown_sec": 0, "ready": True, "wave_used": False, "capable": True, "can_unlock": False},
    {"id": "teacher_min", "unlocked": True, "summons": 1, "cooldown_sec": 0, "ready": True, "wave_used": False, "capable": True, "can_unlock": False},
    {"id": "librarian_seo", "unlocked": True, "summons": 0, "cooldown_sec": 640, "ready": False, "wave_used": False, "capable": False, "can_unlock": False},
    {"id": "painter_chae", "unlocked": False, "summons": 0, "cooldown_sec": 0, "ready": False, "wave_used": False, "capable": False, "can_unlock": True},
    {"id": "smith_kang", "unlocked": False, "summons": 0, "cooldown_sec": 0, "ready": False, "wave_used": False, "capable": False, "can_unlock": False},
]


TOUGH = [
    {**monster, "hp": 40, "speed": 1.6}
    for monster in MONSTERS
]


def state_payload(*, mode: str = "calm") -> dict:
    clock = {
        "wave_number": 42,
        "period": 600,
        "duration": 75,
        "active": mode in {"wave", "parade"},
        "into_sec": 20 if mode in {"wave", "parade"} else 260,
        "ends_in": 70 if mode in {"wave", "parade"} else 0,
        "next_wave_sec": 340 if mode not in {"wave", "parade"} else 300,
        "start_ts": 0,
        "next_ts": 0,
        "label": "7번째 습격",
    }
    payload = dict(BASE_STATE)
    payload["clock"] = clock
    payload["wave_monsters"] = TOUGH if mode == "parade" else MONSTERS
    payload["shield"] = {"active": False, "mode": "none", "mode_name": "", "emoji": "🛡️", "until": 0, "remaining_sec": 0, "hours": 0}
    payload["transform"] = {"id": "", "active": False, "paused": False, "remaining_sec": 0, "until": 0, "form": None}
    payload["badge"] = "🛡️ 다음 습격까지 05:40"
    return payload


def heroes_payload(*, mode: str = "calm") -> dict:
    rows = HERO_ROWS
    if mode == "parade":
        # 세 사람 모두 바로 나갈 수 있게(쿨타임 검사는 서버 테스트가 맡습니다).
        rows = [
            {**row, "cooldown_sec": 0, "ready": True, "capable": True, "wave_used": False}
            if row["id"] in {"captain_han", "teacher_min", "librarian_seo"}
            else row
            for row in HERO_ROWS
        ]
    return {
        "ok": True,
        "nickname": "검증",
        "heroes": rows,
        "stars": 18,
        "dark_stars": 9,
        "defense_levels": 3,
        "waves_defended": 2,
        "unlocked": 3,
        "total": 5,
        "contribution_total": 4,
        "kills_total": 1,
        "wave_number": 42,
        "wave_active": mode in {"wave", "parade"},
    }


def overlap(a, b) -> int:
    if not a or not b:
        return 0
    ox = min(a["x"] + a["w"], b["x"] + b["w"]) - max(a["x"], b["x"])
    oy = min(a["y"] + a["h"], b["y"] + b["h"]) - max(a["y"], b["y"])
    return int(ox * oy) if ox > 0 and oy > 0 else 0


def run() -> int:
    results: dict = {}
    problems: list[str] = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
        )
        for label, width, height, who in (
            ("1280", 1280, 800, "검증"),
            ("390", 390, 844, "검증폰"),
        ):
            context = browser.new_context(viewport={"width": width, "height": height})
            holder = {"mode": "calm"}
            errors: list[str] = []

            def new_page():
                page = context.new_page()

                def console(message):
                    if message.type == "error" and "403" not in message.text:
                        errors.append(message.text)

                page.on("console", console)
                page.on("pageerror", lambda exc: errors.append(str(exc)))

                def route(handler):
                    def wrapped(route_obj):
                        url = route_obj.request.url
                        if "/api/taerin/defense/state" in url:
                            route_obj.fulfill(status=200, content_type="application/json", body=json.dumps(state_payload(mode=holder["mode"]), ensure_ascii=False))
                        elif "/api/taerin/heroes" in url and route_obj.request.method == "POST":
                            if "/summon" in url:
                                route_obj.fulfill(status=200, content_type="application/json", body=json.dumps({
                                    "ok": True,
                                    "hero": {"id": "captain_han", "name": "한 반장", "emoji": "🛡️", "skill": {"name": "방패 충격파", "emoji": "💥"}},
                                    "wave_number": 42,
                                    "contribution": 2,
                                    "kills": 1,
                                    "cooldown_sec": 480,
                                    "ready_in": 480,
                                    "message": "🛡️ 한 반장 각성! 💥 방패 충격파",
                                }, ensure_ascii=False))
                            else:
                                route_obj.fulfill(status=200, content_type="application/json", body=json.dumps({
                                    "ok": True,
                                    "hero": {"id": "painter_chae", "name": "채 화가", "emoji": "🖌️"},
                                    "stars": 8,
                                    "dark_stars": 4,
                                    "spent": {"stars": 0, "dark": 5},
                                    "message": "🖌️ 채 화가 영입!",
                                }, ensure_ascii=False))
                        elif "/api/taerin/heroes" in url:
                            route_obj.fulfill(status=200, content_type="application/json", body=json.dumps(heroes_payload(mode=holder["mode"]), ensure_ascii=False))
                        elif "/api/taerin/defense/wave-complete" in url:
                            route_obj.fulfill(status=200, content_type="application/json", body=json.dumps({
                                "ok": True, "wave_number": 42, "kills": 0, "score": 5,
                                "dark_awarded": 1, "dark_stars": 10, "hero_contribution": 2, "hero_kills": 1,
                                "drops": [], "message": "마을을 지켰어요! 검은별 ★1개 · 히어로 공헌 +2",
                            }, ensure_ascii=False))
                        else:
                            handler(route_obj)

                    return wrapped

                page.route("**/api/taerin/**", route(lambda route_obj: route_obj.continue_()))
                return page

            def open_world(mode: str, auto: str = "1"):
                holder["mode"] = mode
                page = new_page()
                page.add_init_script(f"({SEED})({json.dumps([who, auto], ensure_ascii=False)});")
                page.goto(f"{BASE}/#/taerin", wait_until="load")
                page.wait_for_function("() => document.querySelector('.taerin-world-canvas') !== null", timeout=20000)
                page.wait_for_timeout(4200)
                return page

            def shot(page, name: str) -> None:
                page.screenshot(path=f"{OUT}/{label}-{name}.png")

            # ---------- 1) 마을 — 버전 · 히어로 탭 ----------
            page = open_world("calm")
            state = page.evaluate(SNAP)
            results[f"{label}:world"] = state
            shot(page, "1-world")
            if not (state["version"] or "").startswith("v3."):
                problems.append(f"{label}: 버전 배지가 없음 — {state['version']}")
            if state["overflowX"] > 0:
                problems.append(f"{label}: 가로 넘침 {state['overflowX']}px")

            page.locator(".taerin-world-defense").first.click()
            page.wait_for_selector(".taerin-defense-sheet", timeout=8000)
            page.wait_for_timeout(500)
            page.locator(".taerin-craft-tab").nth(2).click()
            page.wait_for_timeout(500)
            hero_tab = page.evaluate(SNAP)
            results[f"{label}:hero-tab"] = hero_tab
            shot(page, "2-hero-tab")
            if len(hero_tab["tabs"]) != 4:
                problems.append(f"{label}: 탭이 4개가 아님 — {hero_tab['tabs']}")
            if hero_tab["heroNames"] != ["한 반장", "민 선생님", "서 사서", "채 화가", "강 장인"]:
                problems.append(f"{label}: 히어로 5명이 아님 — {hero_tab['heroNames']}")
            for word in ("영입", "각성", "위기 자동 각성", "방패 충격파", "별빛 분필 레이저", "고대 마법서 결계", "무지개 붓 폭풍", "불꽃 대장간 망치"):
                if word not in hero_tab["panelText"]:
                    problems.append(f"{label}: 히어로 탭에 '{word}' 가 없음")
            if hero_tab["overflowX"] > 0:
                problems.append(f"{label}: 히어로 탭 가로 넘침 {hero_tab['overflowX']}px")
            page.locator(".taerin-sheet-close").first.click()
            page.wait_for_timeout(300)

            # ---------- 2) 습격 — 빠른 각성 버튼 (자동 각성은 꺼 두고 손으로) ----------
            page.close()
            page = open_world("wave", auto="0")
            page.wait_for_timeout(1200)
            state = page.evaluate(SNAP)
            results[f"{label}:wave"] = state
            shot(page, "3-wave-quick")
            if not state["quick"]:
                problems.append(f"{label}: 습격 중인데 빠른 각성 버튼이 없음")
            if state["quickCount"] < 3:
                problems.append(f"{label}: 빠른 각성 버튼 수가 3 미만 — {state['quickCount']}")
            if state["quick"] and state["stickBox"] and overlap(state["quick"], state["stickBox"]) > 80:
                problems.append(f"{label}: 빠른 각성 버튼이 조이스틱을 가림")
            if state["quick"] and state["attackBox"] and overlap(state["quick"], state["attackBox"]) > 80:
                problems.append(f"{label}: 빠른 각성 버튼이 공격 버튼을 가림")
            if not state["breaking"] or "[긴급 속보]" not in (state["breaking"] or ""):
                problems.append(f"{label}: 웨이브 시작 긴급 속보가 없음 — {state['breaking']}")
            if state["breakingBox"]:
                box = state["breakingBox"]
                if box["x"] < 0 or box["x"] + box["w"] > width + 1:
                    problems.append(f"{label}: 긴급 속보가 화면 밖으로 나감 — {box}")
                if state["topBox"] and overlap(box, state["topBox"]) > 40:
                    problems.append(f"{label}: 긴급 속보가 상단 바를 가림")
                if state["badgeBox"] and overlap(box, state["badgeBox"]) > 40:
                    problems.append(f"{label}: 긴급 속보가 웨이브 배지를 가림")
            shot(page, "4-breaking-news")

            # 몬스터가 코앞(4m)까지 오기를 기다립니다.
            for _ in range(30):
                guard = page.evaluate("() => window.__taerinDefense ? window.__taerinDefense() : null")
                if guard and guard["nearest"] <= 4.0:
                    break
                page.wait_for_timeout(300)
            before = page.evaluate("() => window.__taerinDefense ? window.__taerinDefense() : null")
            results[f"{label}:before-summon"] = before

            # ---------- 3) 각성 — 버튼 → 컷인 → 스킵 ----------
            ready = page.locator(".taerin-hero-quick-btn.is-ready").first
            if ready.count() == 0:
                problems.append(f"{label}: 준비된 빠른 각성 버튼이 없음")
            else:
                ready.click()
                page.wait_for_selector(".taerin-cutin", timeout=8000)
                page.wait_for_timeout(220)
                cut = page.evaluate(SNAP)
                results[f"{label}:cutin"] = cut
                shot(page, "5-cutin")
                if not cut["cutin"]:
                    problems.append(f"{label}: 각성 컷인이 뜨지 않음")
                if cut["cutinBox"]:
                    box = cut["cutinBox"]
                    center = box["x"] + box["w"] / 2
                    if abs(center - width / 2) > 4:
                        problems.append(f"{label}: 각성 컷인이 가운데가 아님 — {box} (center {center})")
                    if box["x"] < 0 or box["x"] + box["w"] > width + 1 or box["y"] < 0 or box["y"] + box["h"] > height + 1:
                        problems.append(f"{label}: 각성 컷인이 화면 밖 — {box}")
                if not cut["cutinText"] or "한 반장" not in (cut["cutinText"] or ""):
                    problems.append(f"{label}: 컷인에 히어로 이름/대사가 없음 — {cut['cutinText']}")
                if "각성" not in (cut["cutinText"] or ""):
                    problems.append(f"{label}: 컷인에 '각성' 표시가 없음")
                if not cut["breaking"] or "[긴급 속보]" not in (cut["breaking"] or "") or "한 반장" not in (cut["breaking"] or ""):
                    problems.append(f"{label}: 각성 속보가 없음 — {cut['breaking']}")
                # 누르면 즉시 닫힙니다(컷인은 1.5초 뒤 스스로 닫히므로 대기 없이 바로 누름).
                try:
                    page.locator(".taerin-cutin").click(force=True, timeout=3000)
                except Exception:  # noqa: BLE001 - 이미 닫혔으면 아래에서 확인합니다
                    pass
                page.wait_for_timeout(220)
                skipped = page.evaluate(SNAP)
                results[f"{label}:cutin-skip"] = skipped
                if skipped["cutin"]:
                    problems.append(f"{label}: 눌러도 컷인이 닫히지 않음")

                # ---------- 4) 3D 필살기 ----------
                # 달려 나와 필살기를 펼치는 순간을 잡습니다(최대 4초).
                moved = False
                skill_shot = False
                effect_shot = False
                stats = None
                for _ in range(60):
                    hero_live = page.evaluate("() => window.__taerinHeroes ? window.__taerinHeroes() : null")
                    if hero_live and hero_live["active"]:
                        moved = True
                    if hero_live and not skill_shot and any(spot["state"] != "home" for spot in hero_live["spots"]):
                        skill_shot = True
                        shot(page, "6-skill")
                    stats = page.evaluate("() => window.__taerinHeroStats ? window.__taerinHeroStats() : null")
                    if stats and stats.get("strikes", 0) > 0 and not effect_shot:
                        effect_shot = True
                        shot(page, "6b-skill-effect")
                        break
                    page.wait_for_timeout(80)
                results[f"{label}:hero-live"] = hero_live
                results[f"{label}:hero-stats"] = stats
                if not moved:
                    problems.append(f"{label}: 각성했는데 3D 히어로가 움직이지 않음 — {hero_live}")
                if not skill_shot:
                    problems.append(f"{label}: 히어로가 길로 나오는 장면을 잡지 못함 — {hero_live}")
                page.wait_for_timeout(400)
                shot(page, "7-skill-impact")
                page.wait_for_timeout(700)
                shot(page, "8-skill-after")
                after = page.evaluate("() => window.__taerinDefense ? window.__taerinDefense() : null")
                results[f"{label}:after-skill"] = after
                if before and after:
                    if after["alive"] >= before["alive"]:
                        problems.append(
                            f"{label}: 필살기를 썼는데 살아 있는 몬스터가 줄지 않음 — before {before['alive']} / after {after['alive']}"
                        )
                else:
                    problems.append(f"{label}: 전투 상태를 읽지 못함")

            # ---------- 4b) 히어로 3명이 차례로 나와 저마다 다른 필살기 ----------
            page.close()
            page = open_world("parade", auto="0")
            parade: list[str] = []
            for hero_name, slug in (("한 반장", "captain"), ("민 선생님", "teacher"), ("서 사서", "librarian")):
                button = page.locator(f'.taerin-hero-quick-btn[aria-label^="{hero_name}"]')
                if button.count() == 0:
                    problems.append(f"{label}: 빠른 각성에 {hero_name} 버튼이 없음")
                    break
                before_stats = page.evaluate("() => window.__taerinHeroStats ? window.__taerinHeroStats() : {}") or {}
                try:
                    button.first.click(timeout=4000)
                except Exception:  # noqa: BLE001
                    problems.append(f"{label}: {hero_name} 각성 버튼을 누르지 못함")
                    break
                # 컷인을 바로 건너뜁니다.
                try:
                    page.locator(".taerin-cutin").click(force=True, timeout=3000)
                except Exception:  # noqa: BLE001
                    pass
                # 필살기가 터지는 순간을 기다렸다가 찍습니다.
                captured = False
                for _ in range(60):
                    stats_now = page.evaluate("() => window.__taerinHeroStats ? window.__taerinHeroStats() : {}") or {}
                    if stats_now.get("strikes", 0) > before_stats.get("strikes", 0):
                        page.wait_for_timeout(160)
                        shot(page, f"10-parade-{slug}")
                        parade.append(slug)
                        captured = True
                        break
                    page.wait_for_timeout(80)
                if not captured:
                    problems.append(f"{label}: {hero_name} 필살기가 터지지 않음")
                # 다음 히어로를 위해 제자리로 돌아올 때까지 기다립니다.
                for _ in range(50):
                    hero_live = page.evaluate("() => window.__taerinHeroes ? window.__taerinHeroes() : null")
                    if hero_live and not hero_live["active"]:
                        break
                    page.wait_for_timeout(150)
            results[f"{label}:parade"] = parade
            if len(parade) < 3:
                problems.append(f"{label}: 히어로 3명의 필살기를 모두 보지 못함 — {parade}")

            # ---------- 5) 위기 자동 각성 (누르지 않아도 나감) ----------
            page.close()
            page = open_world("wave", auto="1")
            auto_cut = False
            auto_stats = None
            for _ in range(60):
                if page.locator(".taerin-cutin").count() > 0:
                    auto_cut = True
                    shot(page, "9-auto-awaken")
                auto_stats = page.evaluate("() => window.__taerinHeroStats ? window.__taerinHeroStats() : null")
                if auto_stats and auto_stats.get("autoSummons", 0) > 0:
                    if not auto_cut:
                        shot(page, "9-auto-awaken")
                    break
                page.wait_for_timeout(300)
            results[f"{label}:auto"] = {"cutin": auto_cut, "stats": auto_stats}
            if not auto_stats or auto_stats.get("autoSummons", 0) < 1:
                problems.append(f"{label}: 위기 상황에서 자동 각성이 일어나지 않음 — {auto_stats}")

            results[f"{label}:errors"] = errors[:8]
            if errors:
                problems.append(f"{label}: 콘솔 오류 {len(errors)}건 — {errors[0][:140]}")
            context.close()
        browser.close()

    with open(f"{OUT}/report.json", "w", encoding="utf-8") as handle:
        json.dump({"problems": problems, "results": results}, handle, ensure_ascii=False, indent=2)

    print(json.dumps({"problems": problems, "shots": sorted(os.listdir(OUT))}, ensure_ascii=False, indent=2))
    return 0 if not problems else 1


if __name__ == "__main__":
    sys.exit(run())
