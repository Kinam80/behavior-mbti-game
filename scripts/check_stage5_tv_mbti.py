"""📺 태린이 마을 5단계(v3.4.0) — 오늘의 1일 행동 MBTI + 내 집 TV 방송.

390×844 · 1280×800 두 크기에서 실제 헤드리스 크롬(WebGL)으로 확인합니다.

  1) 집 화면 배지 — `📺 오늘 행동 N/5`
  2) **TV 가구를 3D 화면에서 직접 눌러** 방송이 열리는지(hitTest 로 TV 위치를 찾아 클릭)
  3) 5회 미만 — "방송 준비 중! … 3번만 더 … (현재 2/5회)" + 5칸 점 2개
  4) 5회 이상 — 아나운서 자막 · 유형·별명 · 4축 막대 · 오늘 한 행동 배지 · 한 줄 평 · 지난 7일
  5) 3D TV 화면이 **실제로 밝아지는지**(캔버스 평균 밝기 비교) + 아바타가 TV 쪽을 보는지

서버 응답은 테스트용으로 흉내 냅니다(`page.route`) — 라이브 계정·DB 는 건드리지 않습니다.
테스트 아바타는 `검증` / 키 `123`.

    python3 scripts/check_stage5_tv_mbti.py http://127.0.0.1:8321 /workspace/downloads/taerin-stage5-v340
"""

from __future__ import annotations

import io
import json
import os
import sys

from PIL import Image
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8321"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/workspace/downloads/taerin-stage5-v340"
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
  localStorage.setItem("taerin:avatar:admin", "0");
  localStorage.removeItem("taerin:daily-mbti");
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
    {"id": "floor-wood", "name": "원목 바닥", "emoji": "🪵", "slot": "floor", "source": "home", "price": 0, "basic": True},
    {"id": "bgm-cozy", "name": "포근한 내 방", "emoji": "🎧", "slot": "music", "source": "home", "price": 0, "file": "cozy-room.mp3"},
]

# TV 를 방 뒤쪽 벽 가운데에 두고, 아바타는 방 가운데에서 시작합니다.
FURNITURE = [
    {"item": "tv-basic", "x": 3, "y": 0, "rot": 0},
    {"item": "table-basic", "x": 2, "y": 3, "rot": 0},
    {"item": "desk-basic", "x": 6, "y": 1, "rot": 0},
    {"item": "chair-basic", "x": 6, "y": 3, "rot": 0},
    {"item": "jukebox-basic", "x": 7, "y": 6, "rot": 0},
    {"item": "bed-basic", "x": 0, "y": 7, "rot": 0},
    {"item": "home-fishtank", "x": 7, "y": 0, "rot": 0},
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
    "buildings": {"school": True, "study": True, "lounge": True, "color": False},
    "achievements_today": {"stars": 1, "cap": 3, "by_kind": {"school": 1}},
    "inventory": INVENTORY,
}


def home_payload() -> dict:
    return {
        "ok": True,
        "nickname": "검증",
        "layout": 3,
        "room_level": 1,
        "room": {
            "level": 1,
            "name": "아담한 원룸",
            "desc": "포근한 10×10 원룸",
            "terrace": False,
        },
        "wallpaper": "wall-cream",
        "floor": "floor-wood",
        "bgm": "bgm-cozy",
        "furniture": FURNITURE,
        "allow_visit": True,
        "grid": {"cols": 10, "rows": 10, "max_furniture": 16, "level": 1, "terrace": False},
        "inventory": INVENTORY,
        "state": {"muted_until": "", "muted_left": 0, "banned": False},
    }


AXES = [
    {"axis": "EI", "left": "E", "right": "I", "left_label": "밖으로", "right_label": "안으로", "left_pct": 43, "right_pct": 57, "winner": "I", "gap": 14},
    {"axis": "SN", "left": "S", "right": "N", "left_label": "현실", "right_label": "상상", "left_pct": 90, "right_pct": 10, "winner": "S", "gap": 80},
    {"axis": "TF", "left": "T", "right": "F", "left_label": "이치", "right_label": "마음", "left_pct": 88, "right_pct": 12, "winner": "T", "gap": 76},
    {"axis": "JP", "left": "J", "right": "P", "left_label": "계획", "right_label": "즉흥", "left_pct": 91, "right_pct": 9, "winner": "J", "gap": 82},
]

RECENT = [
    {"day": "2026-12-06", "total_actions": 0, "unlocked": False, "type": "", "title": "", "emoji": ""},
    {"day": "2026-12-07", "total_actions": 3, "unlocked": False, "type": "", "title": "", "emoji": ""},
    {"day": "2026-12-08", "total_actions": 6, "unlocked": True, "type": "ENFP", "title": "아이디어 폭죽", "emoji": "🎆"},
    {"day": "2026-12-09", "total_actions": 2, "unlocked": False, "type": "", "title": "", "emoji": ""},
    {"day": "2026-12-10", "total_actions": 8, "unlocked": True, "type": "ESFJ", "title": "다정한 이웃", "emoji": "💛"},
    {"day": "2026-12-11", "total_actions": 7, "unlocked": True, "type": "ESFP", "title": "마을의 무대", "emoji": "🎤"},
    {"day": "2026-12-12", "total_actions": 9, "unlocked": True, "type": "ISTJ", "title": "한길 반장", "emoji": "🧭"},
]


def daily_payload(total: int) -> dict:
    locked = total < 5
    return {
        "ok": True,
        "day": "2026-12-12",
        "total_actions": total,
        "min_actions": 5,
        "unlocked": not locked,
        "needed": max(0, 5 - total),
        "axes": AXES if not locked else [
            {**axis, "left_pct": 50, "right_pct": 50, "winner": axis["left"], "gap": 0} for axis in AXES
        ],
        "type": "ESTJ" if locked else "ISTJ",
        "title": "실행 대장" if locked else "한길 반장",
        "emoji": "🚩" if locked else "🧭",
        "line": (
            "무엇이든 척척 진행한 하루 — 오늘 목표를 다 해냈어요."
            if locked
            else "한 우물을 깊게 판 하루 — 맡은 일을 끝까지 해냈어요."
        ),
        "summary": (
            "아직 오늘 한 일이 없어요 — 마을에서 한 번 놀아 볼까요?"
            if locked
            else "채집·채굴·낚시 3회·마을 방어·히어로 2회로 현실 감각(S)과 실행력(J)이 돋보였어요!"
        ),
        "message": "📺 오늘의 행동 MBTI 방송이 켜졌어요!" if not locked else "방송 준비 중!",
        "evidence": (
            []
            if locked
            else [
                {"action": "gather", "emoji": "🪓", "label": "채집·채굴·낚시", "count": 3},
                {"action": "defense", "emoji": "🛡️", "label": "마을 방어·히어로", "count": 2},
                {"action": "social", "emoji": "👋", "label": "이웃·방명록·편지", "count": 2},
            ]
        ),
        "recent": RECENT,
    }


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
  const modal = document.querySelector(".taerin-tv");
  const screen = document.querySelector(".taerin-tv-screen");
  return {
    modal: Boolean(modal),
    setBox: box(".taerin-tv-set"),
    headerText: (document.querySelector(".taerin-tv-head")?.innerText ?? "").replace(/\\s+/g, " ").trim(),
    screenText: (screen?.innerText ?? "").replace(/\\s+/g, " ").trim(),
    anchor: document.querySelector(".taerin-tv-anchor")?.textContent ?? null,
    typeCode: document.querySelector(".taerin-tv-code")?.textContent ?? null,
    axisCount: document.querySelectorAll(".taerin-tv-axis").length,
    axisLabels: [...document.querySelectorAll(".taerin-tv-letter")].map((el) => el.textContent.trim()),
    badges: [...document.querySelectorAll(".taerin-tv-badge")].map((el) => el.textContent.replace(/\\s+/g, " ").trim()),
    dots: document.querySelectorAll(".taerin-tv-dots li").length,
    dotsFull: document.querySelectorAll(".taerin-tv-dots li.is-full").length,
    recent: [...document.querySelectorAll(".taerin-tv-day")].map((el) => el.textContent.replace(/\\s+/g, " ").trim()),
    footer: document.querySelector(".taerin-tv-foot")?.innerText.replace(/\\s+/g, " ").trim() ?? null,
    chip: document.querySelector(".taerin-home-tvchip")?.textContent?.trim() ?? null,
    version: document.querySelector(".taerin-version-badge")?.textContent ?? null,
    tv: typeof window.__taerinHomeTv === "function" ? window.__taerinHomeTv() : null,
    daily: typeof window.__taerinDaily === "function" ? window.__taerinDaily() : null,
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    viewport: { w: window.innerWidth, h: window.innerHeight },
  };
}
"""


def brightness(png_bytes: bytes) -> float:
    image = Image.open(io.BytesIO(png_bytes)).convert("L")
    pixels = list(image.getdata())
    return round(sum(pixels) / max(1, len(pixels)), 2)


def tv_clip(point: dict | None, width: int, height: int) -> dict | None:
    """TV 화면 둘레만 잘라 비교할 상자 — 3D 방 안 작은 화면의 밝기 변화를 봅니다."""
    if not point:
        return None
    half_w = 70 if width > 600 else 52
    half_h = 34 if width > 600 else 26
    x = max(0, point["x"] - half_w)
    y = max(0, point["y"] - half_h)
    return {
        "x": x,
        "y": y,
        "width": min(width - x, half_w * 2),
        "height": min(height - y, half_h * 2),
    }


def inside(box: dict | None, width: int, height: int) -> bool:
    if not box:
        return False
    return box["x"] >= -1 and box["y"] >= -1 and box["x"] + box["w"] <= width + 1 and box["y"] + box["h"] <= height + 1


def find_tv_point(page) -> dict | None:
    """3D 방에서 TV 가 보이는 화면 좌표 — hitTest 로 훑어 찾습니다(진짜 클릭용)."""
    return page.evaluate(
        """() => {
          if (typeof window.__taerinHit !== "function") return null;
          const canvas = document.querySelector(".taerin-home-3d-canvas");
          if (!canvas) return null;
          const rect = canvas.getBoundingClientRect();
          for (let ny = 0.75; ny >= -0.85; ny -= 0.06) {
            for (let nx = -0.85; nx <= 0.85; nx += 0.05) {
              const hit = window.__taerinHit(nx, ny);
              if (hit && hit.kind === "furniture" && hit.item === "tv-basic") {
                return {
                  x: Math.round(rect.left + ((nx + 1) / 2) * rect.width),
                  y: Math.round(rect.top + ((1 - ny) / 2) * rect.height),
                  ndc: [nx, ny],
                };
              }
            }
          }
          return null;
        }"""
    )


def run(width: int, height: int, label: str, browser, results: dict) -> None:
    context = browser.new_context(viewport={"width": width, "height": height})
    page = context.new_page()
    errors: list[str] = []
    page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
    page.on("pageerror", lambda exc: errors.append(str(exc)))

    state = {"total": 2}

    def handler(route):
        url = route.request.url
        if "/api/taerin/daily-mbti/today" in url:
            route.fulfill(json=daily_payload(state["total"]))
            return
        if "/api/taerin/daily-mbti/track" in url:
            route.fulfill(json=daily_payload(state["total"]))
            return
        if "/api/taerin/daily-mbti/catalog" in url:
            route.fulfill(json={"ok": True, "min_actions": 5, "actions": []})
            return
        if "/api/taerin/home/" in url and "/guestbook" in url:
            route.fulfill(json={"ok": True, "nickname": "검증", "allow_visit": True, "is_owner": True, "entries": []})
            return
        if "/api/taerin/home/" in url:
            route.fulfill(json=home_payload())
            return
        if "/api/taerin/economy/wallet" in url:
            route.fulfill(json=WALLET)
            return
        if "/api/taerin/mail/count" in url:
            route.fulfill(json={"total": 0, "unread": 0})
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
    page.wait_for_function("() => document.querySelector('.taerin-home-3d-canvas') !== null", timeout=25000)
    page.wait_for_timeout(3600)

    data: dict = {}

    # ---------- 1) 집 화면 배지 — 📺 오늘 행동 2/5 ----------
    base = page.evaluate(SNAP)
    data["home"] = base
    page.screenshot(path=f"{OUT}/{label}-1-home-chip.png")
    if base["version"] != "v3.4.0":
        errors.append(f"버전 배지가 v3.4.0 이 아님 — {base['version']}")
    if base["chip"] != "📺 오늘 행동 2/5":
        errors.append(f"배지 문구가 다름 — {base['chip']}")
    if base["overflowX"] > 0:
        errors.append(f"가로 넘침 {base['overflowX']}px")

    tv_before = base.get("tv") or {}
    data["tvBefore"] = tv_before
    page.locator(".taerin-home-3d-canvas").screenshot(path=f"{OUT}/{label}-1-canvas-off.png")

    # ---------- 2) TV 가구를 3D 에서 직접 눌러 방송 켜기 ----------
    point = find_tv_point(page)
    data["tvPoint"] = point
    clip = tv_clip(point, width, height)
    data["tvClip"] = clip
    if clip:
        shot_before = page.screenshot(clip=clip)
        with open(f"{OUT}/{label}-1-tv-off.png", "wb") as handle:
            handle.write(shot_before)
        data["canvasBrightnessOff"] = brightness(shot_before)
    if not point:
        errors.append("3D 방에서 TV(tv-basic)를 찾지 못했습니다")
        page.get_by_role("button", name="오늘의 행동 MBTI 방송 켜기").click()
    else:
        page.mouse.click(point["x"], point["y"])
    page.wait_for_selector(".taerin-tv", timeout=8000)
    page.wait_for_timeout(1400)

    prepare = page.evaluate(SNAP)
    data["prepare"] = prepare
    page.screenshot(path=f"{OUT}/{label}-2-tv-prepare.png")
    if "HANCUM TV" not in prepare["headerText"] or "오늘의 행동 MBTI" not in prepare["headerText"]:
        errors.append(f"방송 헤더가 다름 — {prepare['headerText']}")
    for word in ("방송 준비 중!", "3번만 더", "(현재 2/5회)", "바로 마을로 나가기"):
        if word not in prepare["screenText"]:
            errors.append(f"준비 화면에 '{word}' 가 없음")
    if prepare["dots"] != 5 or prepare["dotsFull"] != 2:
        errors.append(f"5칸 점이 2/5 가 아님 — {prepare['dotsFull']}/{prepare['dots']}")
    if not inside(prepare["setBox"], width, height):
        errors.append(f"방송 창이 화면 밖으로 나감 — {prepare['setBox']}")
    elif abs((prepare["setBox"]["x"] + prepare["setBox"]["w"] / 2) - width / 2) > 2:
        errors.append("방송 창이 가운데가 아님")
    if prepare["overflowX"] > 0:
        errors.append(f"준비 화면 가로 넘침 {prepare['overflowX']}px")

    # 3D TV 가 켜지고 아바타가 TV 를 보는지
    tv_on = prepare.get("tv") or {}
    data["tvOn"] = tv_on
    if not tv_on.get("on"):
        errors.append(f"3D TV 가 켜지지 않음 — {tv_on}")
    if tv_on.get("screens") != 1:
        errors.append(f"TV 화면 수가 1이 아님 — {tv_on}")
    if not tv_on.get("facing"):
        errors.append(f"아바타가 TV 쪽을 보지 않음 — {tv_on}")

    # 방송을 끄고 — TV 화면이 실제로 밝아졌는지 캔버스 밝기로 비교
    page.locator(".taerin-tv-close").click()
    page.wait_for_timeout(900)
    page.locator(".taerin-home-3d-canvas").screenshot(path=f"{OUT}/{label}-3-tv-lit.png")
    if clip:
        shot_after = page.screenshot(clip=clip)
        with open(f"{OUT}/{label}-3-tv-on.png", "wb") as handle:
            handle.write(shot_after)
        data["canvasBrightnessOn"] = brightness(shot_after)
    lit = page.evaluate(SNAP)
    data["lit"] = lit
    if lit["modal"]:
        errors.append("방송을 껐는데 창이 남아 있음")
    if not (lit.get("tv") or {}).get("on"):
        errors.append("창을 껐다고 3D TV 가 꺼짐(켜진 채여야 함)")

    # ---------- 3) 5회 이상 — 오늘의 방송 리포트 ----------
    state["total"] = 9
    page.get_by_role("button", name="오늘의 행동 MBTI 방송 켜기").click()
    page.wait_for_selector(".taerin-tv", timeout=8000)
    page.wait_for_timeout(1200)
    report = page.evaluate(SNAP)
    data["report"] = report
    page.screenshot(path=f"{OUT}/{label}-4-tv-report.png")

    if report["anchor"] != "“오늘 검증 아바타님의 행동 MBTI는 [ISTJ · 한길 반장]입니다!”":
        errors.append(f"아나운서 자막이 다름 — {report['anchor']}")
    if report["typeCode"] != "ISTJ":
        errors.append(f"유형이 ISTJ 가 아님 — {report['typeCode']}")
    if report["axisCount"] != 4:
        errors.append(f"4축 막대가 {report['axisCount']}개")
    for word in ("E 43%", "I 57%", "S 90%", "N 10%", "T 88%", "F 12%", "J 91%", "P 9%"):
        if word not in report["axisLabels"]:
            errors.append(f"축 비율 '{word}' 가 없음 — {report['axisLabels']}")
    for word in ("🪓 채집·채굴·낚시 3회", "🛡️ 마을 방어·히어로 2회", "👋 이웃·방명록·편지 2회"):
        if word not in report["badges"]:
            errors.append(f"행동 배지 '{word}' 가 없음 — {report['badges']}")
    if "현실 감각(S)과 실행력(J)이 돋보였어요!" not in report["screenText"]:
        errors.append("행동 한 줄 평이 없음")
    if len(report["recent"]) != 7:
        errors.append(f"지난 7일이 {len(report['recent'])}칸")
    if "오늘 5/5회" not in (report["footer"] or ""):
        errors.append(f"아래 요약이 다름 — {report['footer']}")
    if not inside(report["setBox"], width, height):
        errors.append(f"리포트 창이 화면 밖으로 나감 — {report['setBox']}")

    # ESC 로 닫히는지
    page.keyboard.press("Escape")
    page.wait_for_timeout(400)
    if page.evaluate("() => Boolean(document.querySelector('.taerin-tv'))"):
        errors.append("ESC 로 방송이 닫히지 않음")

    data["errors"] = errors
    data["brightnessDelta"] = round(
        float(data["canvasBrightnessOn"]) - float(data["canvasBrightnessOff"]), 2
    )
    if data["brightnessDelta"] < 10.0:
        errors.append(
            f"3D TV 화면이 밝아지지 않음 — 켜짐 {data['canvasBrightnessOn']} vs 꺼짐 {data['canvasBrightnessOff']}"
        )

    results[label] = data
    context.close()


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
    )
    results: dict = {}
    for label, width, height in (("1280", 1280, 800), ("390", 390, 844)):
        run(width, height, label, browser, results)
    browser.close()

with open(f"{OUT}/report.json", "w", encoding="utf-8") as handle:
    json.dump(results, handle, ensure_ascii=False, indent=2)

summary = {
    label: {
        "problems": value.get("errors", []),
        "chip": (value.get("home") or {}).get("chip"),
        "version": (value.get("home") or {}).get("version"),
        "tv": value.get("tvOn"),
        "brightness": [value.get("canvasBrightnessOff"), value.get("canvasBrightnessOn")],
        "delta": value.get("brightnessDelta"),
        "type": (value.get("report") or {}).get("typeCode"),
    }
    for label, value in results.items()
}
print(json.dumps(summary, ensure_ascii=False, indent=2))
problems = [problem for value in results.values() for problem in value.get("errors", [])]
print(f"\nproblems: {problems}")
sys.exit(0 if not problems else 1)
