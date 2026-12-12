"""🛡️ 태린이 마을 3단계(v3.2.0) — 10분 웨이브 · 3단계 방어선 · 소굴 토벌 · 평화 보호막 · 변신 · 검은별 교환소.

390×844 · 1280×800 두 크기에서 실제 헤드리스 크롬으로 확인합니다.

  1) 마을 — 상단 `🛡️ 다음 습격까지 MM:SS` 배지
  2) 마을 방어 창 — 방어선(경찰·특공대·포탑 0~3단계) · 소굴 토벌 · ★ 교환소(무기·갑옷)
  3) 습격 전투 — 몬스터 무리가 밀려오고 **경찰·특공대·포탑이 실제로 쏘고**, 아바타가 검을 휘두름
  4) 평화 보호막 — `🕊️ 마을 평화 상태` 배지
  5) 변신 — 별빛 요정 오라·날개를 두른 아바타

서버 시계를 기다릴 수 없으므로 `/api/taerin/defense/state` 응답만 **테스트용으로 흉내 냅니다**
(실제 서버·보상은 그대로). 테스트 아바타는 `검증`/`검증폰`, 키 `1234`.
"""

from __future__ import annotations

import json
import os
import sys

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8321"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/workspace/downloads/taerin-stage3-v320"
os.makedirs(OUT, exist_ok=True)

SEED = """
(name) => {
  const parts = {
    gender: "girl", skin: "peach", hair: "long", hairColor: "brown",
    eyes: "sparkle", mouth: "smile", outfit: "sailor", outfitColor: "navy",
    accessory: "none", back: "none", hand: "none", background: "sky",
  };
  localStorage.setItem("taerin:avatar:config", JSON.stringify({ version: 1, parts }));
  localStorage.setItem("taerin:avatar:name", name);
  localStorage.setItem("taerin:avatar:key", "1234");
  localStorage.setItem("taerin:avatar:admin", "0");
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
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
  };
  const badge = document.querySelector(".taerin-world-defense");
  const attack = document.querySelector(".taerin-world-attack");
  const sheet = document.querySelector(".taerin-defense-sheet");
  return {
    badge: badge ? badge.textContent.trim() : null,
    badgeClass: badge ? [...badge.classList].join(" ") : null,
    attack: attack ? attack.textContent.trim() : null,
    sheet: Boolean(sheet),
    tabs: [...document.querySelectorAll(".taerin-craft-tab")].map((el) => el.textContent.trim()),
    lines: [...document.querySelectorAll(".taerin-defense-line-head b")].map((el) => el.textContent.trim()),
    dots: document.querySelectorAll(".taerin-defense-dots i.is-on").length,
    panelText: sheet ? sheet.innerText.replace(/\\s+/g, " ").slice(0, 900) : "",
    version: document.querySelector(".taerin-version-badge")?.textContent ?? null,
    badgeBox: box(".taerin-world-defense"),
    attackBox: box(".taerin-world-attack"),
    topBox: box(".taerin-world-top"),
    transformBox: box(".taerin-world-transform"),
    dockBox: box(".taerin-world-dock"),
    stickBox: box(".taerin-world-stick-base"),
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  };
}
"""

MONSTERS = [
    {"id": "shadow-slime", "name": "그림자 슬라임", "emoji": "🟣", "look": "slime", "hp": 9, "speed": 1.15, "dark": 1, "count": 1, "slot": 0},
    {"id": "dark-bat", "name": "어둠 박쥐", "emoji": "🦇", "look": "bat", "hp": 9, "speed": 1.75, "dark": 1, "count": 1, "slot": 1},
    {"id": "thorn-boar", "name": "가시 멧돼지", "emoji": "🐗", "look": "boar", "hp": 9, "speed": 1.35, "dark": 1, "count": 1, "slot": 2},
    {"id": "ghost-wolf", "name": "유령 늑대", "emoji": "🐺", "look": "wolf", "hp": 9, "speed": 1.55, "dark": 2, "count": 1, "slot": 3},
    {"id": "stone-golem", "name": "돌 골렘", "emoji": "🗿", "look": "golem", "hp": 9, "speed": 0.85, "dark": 3, "count": 1, "slot": 4},
    {"id": "shadow-knight", "name": "그림자 기사", "emoji": "⚔️", "look": "knight", "hp": 9, "speed": 1.2, "dark": 3, "count": 1, "slot": 5},
    {"id": "spore-mushroom", "name": "포자 버섯", "emoji": "🍄", "look": "mushroom", "hp": 9, "speed": 1.0, "dark": 1, "count": 1, "slot": 6},
    {"id": "storm-spirit", "name": "폭풍 정령", "emoji": "⚡", "look": "spark", "hp": 9, "speed": 1.6, "dark": 2, "count": 1, "slot": 7},
]

LINES = [
    {
        "id": "police", "name": "경찰 초소", "emoji": "🚓", "short": "경찰",
        "desc": "마을 입구를 지키는 경찰이 서는 초소 — 첫 방어선입니다",
        "levels": [
            {"level": 0, "name": "경비 없음", "atk": 0, "range": 0, "rate": 0, "cost_stars": 0, "cost_items": [], "desc": "아직 경찰이 서지 않아요"},
            {"level": 1, "name": "작은 초소", "atk": 1, "range": 8, "rate": 1.6, "cost_stars": 1, "cost_items": [{"item": "log", "qty": 2, "name": "원목", "emoji": "🪵"}], "desc": "경찰 한 명이 입구를 지켜요"},
            {"level": 2, "name": "파출소", "atk": 2, "range": 9.5, "rate": 1.3, "cost_stars": 3, "cost_items": [{"item": "plank", "qty": 2, "name": "판자", "emoji": "🟫"}, {"item": "iron-ingot", "qty": 1, "name": "철괴", "emoji": "🔩"}], "desc": "경찰 두 명이 번갈아 쏴요"},
            {"level": 3, "name": "기동 초소", "atk": 3, "range": 11, "rate": 1.1, "cost_stars": 5, "cost_items": [{"item": "circuit", "qty": 1, "name": "회로 기판", "emoji": "🧩"}, {"item": "iron-ingot", "qty": 2, "name": "철괴", "emoji": "🔩"}], "desc": "기동대가 함께 나섭니다"},
        ],
        "current": 2, "maxed": False,
    },
    {
        "id": "swat", "name": "특공대", "emoji": "🥷", "short": "특공대",
        "desc": "두 번째 방어선 — 방패를 든 특공대가 길 한가운데를 막습니다",
        "levels": [
            {"level": 0, "name": "대기 중", "atk": 0, "range": 0, "rate": 0, "cost_stars": 0, "cost_items": [], "desc": "특공대가 아직 오지 않았어요"},
            {"level": 1, "name": "특공대 1명", "atk": 1, "range": 7, "rate": 1.5, "cost_stars": 2, "cost_items": [{"item": "plank", "qty": 2, "name": "판자", "emoji": "🟫"}], "desc": "방패로 한 번 막아 줘요"},
            {"level": 2, "name": "특공대 2명", "atk": 2, "range": 8.5, "rate": 1.2, "cost_stars": 4, "cost_items": [{"item": "iron-ingot", "qty": 2, "name": "철괴", "emoji": "🔩"}], "desc": "두 명이 앞뒤로 서요"},
            {"level": 3, "name": "특공대 기동대", "atk": 3, "range": 10, "rate": 1.0, "cost_stars": 6, "cost_items": [{"item": "circuit", "qty": 2, "name": "회로 기판", "emoji": "🧩"}], "desc": "빛나는 방패를 든 기동대"},
        ],
        "current": 1, "maxed": False,
    },
    {
        "id": "turret", "name": "방어 포탑", "emoji": "🔫", "short": "포탑",
        "desc": "세 번째 방어선 — 마을 안쪽에서 자동으로 쏘는 포탑입니다",
        "levels": [
            {"level": 0, "name": "포탑 없음", "atk": 0, "range": 0, "rate": 0, "cost_stars": 0, "cost_items": [], "desc": "포탑을 아직 세우지 않았어요"},
            {"level": 1, "name": "나무 포탑", "atk": 1, "range": 9, "rate": 1.7, "cost_stars": 2, "cost_items": [{"item": "stone", "qty": 4, "name": "석재", "emoji": "🪨"}], "desc": "돌을 쏘는 작은 포탑"},
            {"level": 2, "name": "철 포탑", "atk": 2, "range": 11, "rate": 1.35, "cost_stars": 4, "cost_items": [{"item": "iron-ingot", "qty": 2, "name": "철괴", "emoji": "🔩"}], "desc": "유리 조준경이 달린 포탑"},
            {"level": 3, "name": "번개 포탑", "atk": 3, "range": 13, "rate": 1.05, "cost_stars": 6, "cost_items": [{"item": "cog", "qty": 2, "name": "정밀 톱니", "emoji": "⚙️"}], "desc": "번개를 모아 쏩니다"},
        ],
        "current": 3, "maxed": True,
    },
]

BASE_STATE = {
    "ok": True,
    "nickname": "검증",
    "defenses": LINES,
    "levels": {"police": 2, "swat": 1, "turret": 3},
    "total_levels": 6,
    "dark_stars": 11,
    "lair": {"cleared_today": False, "day": "", "rewards": {"party": {"dark": 6, "items": {"ward-core": 1, "peace-feather": 1, "circuit": 1}}, "solo": {"dark": 4, "items": {"shadow-fang": 1, "iron-ingot": 1}}}},
    "materials": [{"id": "ward-core", "name": "수호 코어", "emoji": "🛡️", "desc": "", "qty": 1}],
    "owned": {
        "weapon-thunder-blade": {"kind": "weapon", "qty": 1},
        "armor-starlight-cape": {"kind": "armor", "qty": 1},
        "star-fairy": {"kind": "potion", "qty": 2},
    },
    "equipment": {
        "weapon": "weapon-thunder-blade",
        "armor": "armor-starlight-cape",
        "bonus": {"atk": 3, "guard": 1, "dark": 2, "contribution": 3},
    },
    "today": {"waves": 2, "kills": 5, "dark": 4},
}


def state_payload(
    *,
    mode: str = "calm",
    shield: bool = False,
    transform: bool = False,
    levels: dict | None = None,
) -> dict:
    """화면이 보는 방어 상태 — mode: calm(다음 습격) · wave(습격 중).

    ``levels`` — 방어선 단계(기본 2·1·3). 아바타의 칼이 몬스터를 벨 수 있게
    웨이브 검사에서는 낮은 단계(1·0·0)로 두기도 합니다.
    """
    clock = {
        "wave_number": 42,
        "period": 600,
        "duration": 75,
        "active": mode == "wave",
        "into_sec": 30 if mode == "wave" else 260,
        "ends_in": 60 if mode == "wave" else 0,
        "next_wave_sec": 340 if mode != "wave" else 300,
        "start_ts": 0,
        "next_ts": 0,
        "label": "7번째 습격",
    }
    payload = dict(BASE_STATE)
    payload["clock"] = clock
    payload["wave_monsters"] = MONSTERS
    if levels is not None:
        payload["levels"] = levels
        payload["total_levels"] = sum(levels.values())
        lines = []
        for line in LINES:
            copy = dict(line)
            copy["current"] = levels.get(line["id"], 0)
            copy["maxed"] = copy["current"] >= 3
            lines.append(copy)
        payload["defenses"] = lines
    payload["shield"] = {
        "active": shield,
        "mode": "party" if shield else "none",
        "mode_name": "친구·접속자와 함께" if shield else "",
        "emoji": "👥" if shield else "🛡️",
        "until": 0,
        "remaining_sec": 24 * 3600 if shield else 0,
        "hours": 24 if shield else 0,
    }
    payload["transform"] = (
        {
            "id": "star-fairy",
            "active": True,
            "paused": False,
            "remaining_sec": 540,
            "until": 0,  # 화면은 remaining_sec 로 셉니다(집에 있을 때처럼 until 이 비어도 되게)
            "form": {
                "id": "star-fairy",
                "name": "별빛 요정",
                "emoji": "🧚",
                "price": 3,
                "aura": "#b98bff",
                "accent": "#ffe9a8",
                "desc": "별가루 날개가 반짝이는 요정",
                "accessory": "wings",
                "seconds": 600,
            },
        }
        if transform
        else {"id": "", "active": False, "paused": False, "remaining_sec": 0, "until": 0, "form": None}
    )
    payload["badge"] = "🛡️ 다음 습격까지 05:40"
    return payload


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
            payload_holder = {"state": state_payload()}

            def open_world(
                mode: str = "calm",
                shield: bool = False,
                transform: bool = False,
                levels: dict | None = None,
            ) -> dict:
                nonlocal page
                payload_holder["state"] = state_payload(
                    mode=mode, shield=shield, transform=transform, levels=levels
                )
                page.close()
                page = context.new_page()
                page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
                page.on("pageerror", lambda exc: errors.append(str(exc)))
                page.route(
                    "**/api/taerin/defense/state*",
                    lambda route: route.fulfill(
                        status=200,
                        content_type="application/json",
                        body=json.dumps(payload_holder["state"], ensure_ascii=False),
                    ),
                )
                # 웨이브 보상 요청도 흉내 냅니다 — 실제 서버에는 없는 번호라 400 이 나 콘솔이 지저분해집니다.
                page.route(
                    "**/api/taerin/defense/lair-clear*",
                    lambda route: route.fulfill(
                        status=200,
                        content_type="application/json",
                        body=json.dumps(
                            {
                                "ok": True,
                                "mode": "solo",
                                "dark_awarded": 4,
                                "dark_stars": 15,
                                "shield": {
                                    "active": True,
                                    "mode": "solo",
                                    "mode_name": "혼자 가기 (경찰 AI 동행)",
                                    "emoji": "🚓",
                                    "until": 0,
                                    "remaining_sec": 12 * 3600,
                                    "hours": 12,
                                },
                                "items": [{"item": "shadow-fang", "qty": 1, "name": "그림자 송곳니", "emoji": "🦷"}],
                                "message": "소굴을 정리했어요! 🕊️ 평화 보호막 12시간",
                            },
                            ensure_ascii=False,
                        ),
                    ),
                )
                page.route(
                    "**/api/taerin/defense/wave-complete*",
                    lambda route: route.fulfill(
                        status=200,
                        content_type="application/json",
                        body=json.dumps(
                            {
                                "ok": True,
                                "wave_number": 42,
                                "kills": 2,
                                "score": 8,
                                "dark_awarded": 2,
                                "dark_stars": 13,
                                "drops": [{"item": "log", "qty": 1, "name": "원목", "emoji": "🪵"}],
                                "message": "마을을 지켰어요! 검은별 ★2개",
                            },
                            ensure_ascii=False,
                        ),
                    ),
                )
                page.add_init_script(f"({SEED})({json.dumps(who, ensure_ascii=False)});")
                page.goto(f"{BASE}/#/taerin", wait_until="load")
                page.wait_for_function("() => document.querySelector('.taerin-world-canvas') !== null", timeout=20000)
                page.wait_for_timeout(4200)
                return page.evaluate(SNAP)

            def shot(name: str) -> None:
                page.screenshot(path=f"{OUT}/{label}-{name}.png")

            page = context.new_page()
            errors: list[str] = []

            # ---------- 1) 마을 — 다음 습격 배지 ----------
            state = open_world()
            results[f"{label}:calm"] = state
            shot("1-world-timer")
            if not state["badge"] or "다음 습격까지" not in (state["badge"] or ""):
                problems.append(f"{label}: 상단 웨이브 배지가 없음 — {state['badge']}")
            if state["overflowX"] > 0:
                problems.append(f"{label}: 가로 넘침 {state['overflowX']}px")

            # ---------- 2) 마을 방어 창 — 방어선 ----------
            page.locator(".taerin-world-defense").first.click()
            page.wait_for_selector(".taerin-defense-sheet", timeout=8000)
            page.wait_for_timeout(400)
            panel = page.evaluate(SNAP)
            results[f"{label}:panel-line"] = panel
            shot("2-panel-lines")
            if panel["lines"][:3] != ["경찰 초소", "특공대", "방어 포탑"]:
                problems.append(f"{label}: 방어선 3종이 아님 — {panel['lines']}")
            # v3.3.0 — `🦸 히어로` 탭이 더해져 4개입니다.
            if len(panel["tabs"]) != 4 or "🦸히어로" not in panel["tabs"]:
                problems.append(f"{label}: 탭이 4개(히어로 포함)가 아님 — {panel['tabs']}")
            if "강화하기" not in panel["panelText"]:
                problems.append(f"{label}: 강화 버튼 글자가 없음")

            # ---------- 3) 소굴 토벌 ----------
            page.locator(".taerin-craft-tab").nth(1).click()
            page.wait_for_timeout(350)
            lair = page.evaluate(SNAP)
            results[f"{label}:panel-lair"] = lair
            shot("3-panel-lair")
            if "혼자 가기" not in lair["panelText"] or "12시간" not in lair["panelText"]:
                problems.append(f"{label}: 소굴 탭에 혼자 가기(12시간)가 없음")
            if "24시간" not in lair["panelText"]:
                problems.append(f"{label}: 소굴 탭에 24시간 보호막이 없음")

            # ---------- 4) ★ 교환소 (무기·갑옷) — v3.3.0 부터 4번째 탭 ----------
            page.locator(".taerin-craft-tab").nth(3).click()
            page.wait_for_timeout(350)
            shop = page.evaluate(SNAP)
            results[f"{label}:panel-shop"] = shop
            shot("4-panel-shop")
            for word in ("내 장비", "강철 대검", "번개 검", "수호자 갑옷", "별빛 망토", "별빛 요정 물약", "수호의 깃발"):
                if word not in shop["panelText"]:
                    problems.append(f"{label}: 교환소에 '{word}' 가 없음")
            # ---------- 4b) 소굴 전투 — 우두머리 등장 · 경찰 AI 동행 ----------
            page.locator(".taerin-craft-tab").nth(1).click()
            page.wait_for_timeout(300)
            page.locator(".taerin-defense-lair-card.is-solo .taerin-defense-action").click()
            page.wait_for_timeout(1600)
            shot("4b-lair-battle-1")
            page.wait_for_timeout(2000)
            shot("4c-lair-battle-2")
            lair_live = page.evaluate("() => window.__taerinDefense ? window.__taerinDefense() : null")
            results[f"{label}:lair-battle"] = lair_live
            if not lair_live or not lair_live["active"]:
                problems.append(f"{label}: 소굴 버튼을 눌렀는데 3D 전투가 열리지 않음 — {lair_live}")
            page.wait_for_timeout(1200)
            shot("4d-lair-battle-3")

            # ---------- 5) 습격 — 몬스터 진격 · 방어선 발사 · 검 휘두르기 ----------
            # 웨이브 — 방어선은 약하게(경찰 1단계) 두어 아바타의 칼이 실제로 몬스터를 벨 수 있게 합니다.
            state = open_world(mode="wave", levels={"police": 1, "swat": 0, "turret": 0})
            results[f"{label}:wave"] = state
            shot("5-wave-start")
            page.wait_for_timeout(2600)
            shot("6-wave-march")
            page.wait_for_timeout(2600)
            shot("7-wave-defend")
            attack = page.locator(".taerin-world-attack")
            if attack.count() == 0:
                problems.append(f"{label}: 습격 중인데 공격 버튼이 없음")
            else:
                # 습격이 시작되면 화면이 스스로 조금 당겨집니다(검과 몬스터가 보이게).
                page.wait_for_timeout(600)
                # 몬스터가 아바타 앞(3.4m 안)까지 오기를 기다립니다 — 칼이 닿는 거리.
                for _ in range(24):
                    guard = page.evaluate("() => window.__taerinDefense ? window.__taerinDefense() : null")
                    if guard and guard["nearest"] <= 3.4:
                        break
                    page.wait_for_timeout(500)
                # 아바타가 몬스터 앞에서 실제로 검을 휘두릅니다 — 3번.
                for index in range(3):
                    if attack.count() == 0:
                        problems.append(f"{label}: 휘두르는 중에 습격이 끝나 버림")
                        break
                    try:
                        attack.first.click(timeout=4000)
                    except Exception as error:  # noqa: BLE001 - 버튼이 사라졌으면 상태를 남깁니다
                        problems.append(
                            f"{label}: 공격 버튼 클릭 실패 — {str(error)[:80]} / "
                            f"{json.dumps(page.evaluate('() => window.__taerinDefense?.() ?? null'), ensure_ascii=True)}"
                        )
                        break
                    page.wait_for_timeout(120)
                    shot(f"8-swing-{index + 1}")
                    page.wait_for_timeout(180)
                page.wait_for_timeout(700)
                shot("9-swing-after")
                guard = page.evaluate("() => window.__taerinDefense ? window.__taerinDefense() : null")
                results[f"{label}:defense-live"] = guard
                if guard and guard["kills"] < 1:
                    problems.append(f"{label}: 세 번 휘둘렀는데 처치 0 — {guard}")
            wave_state = page.evaluate(SNAP)
            results[f"{label}:wave-after"] = wave_state
            if wave_state["overflowX"] > 0:
                problems.append(f"{label}: 습격 중 가로 넘침 {wave_state['overflowX']}px")
            if wave_state["attackBox"] and wave_state["stickBox"]:
                if overlap(wave_state["attackBox"], wave_state["stickBox"]) > 80:
                    problems.append(f"{label}: 공격 버튼이 조이스틱을 가림")

            # ---------- 6) 평화 보호막 ----------
            state = open_world(shield=True)
            results[f"{label}:peace"] = state
            shot("10-peace-shield")
            if "평화" not in (state["badge"] or ""):
                problems.append(f"{label}: 보호막인데 평화 배지가 없음 — {state['badge']}")
            if state["badgeClass"] and "is-peace" not in state["badgeClass"]:
                problems.append(f"{label}: 평화 배지 색 클래스가 없음 — {state['badgeClass']}")

            # ---------- 7) 변신 — 별빛 요정 ----------
            state = open_world(transform=True)
            results[f"{label}:transform"] = state
            page.wait_for_timeout(900)
            shot("11-transform")
            if not state["transformBox"]:
                problems.append(f"{label}: 변신 남은 시간 표시가 없음")
            page.wait_for_timeout(600)
            shot("12-transform-close")

            results[f"{label}:errors"] = errors[:8]
            if errors:
                problems.append(f"{label}: 콘솔 오류 {len(errors)}건 — {errors[0][:120]}")
            context.close()
        browser.close()

    with open(f"{OUT}/report.json", "w", encoding="utf-8") as handle:
        json.dump({"problems": problems, "results": results}, handle, ensure_ascii=False, indent=2)

    print(json.dumps({"problems": problems, "shots": sorted(os.listdir(OUT))}, ensure_ascii=False, indent=2))
    return 0 if not problems else 1


if __name__ == "__main__":
    sys.exit(run())
