"""로컬(빌드 결과) 390×844 · 1280×800 검증 — 배포 전 체크리스트 적용.

- 하단 독·채팅창·입장 카드·조이스틱의 중심 x 가 같은지(밀림 0)
- 요소끼리 겹침(교차) 0
- 가로 넘침(scrollWidth > clientWidth) 0
- 내 집 문 앞까지 걸어가 입장 카드 확인
- 횡단보도 위에 서서 차가 정지선에 서는지(스크린샷 2장)
- WASD 키 고착: 키를 누른 채 blur → 걸음이 멈추는지
"""

import json
import os
import sys

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8321"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/workspace/downloads/taerin-pc-fix/local"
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
})();
"""

POS = """
() => {
  const dot = document.querySelector('.taerin-world-minimap .taerin-map-me');
  if (!dot) return null;
  const left = parseFloat(dot.style.left);
  const top = parseFloat(dot.style.top);
  if (!Number.isFinite(left) || !Number.isFinite(top)) return null;
  // mapPercent 의 역함수 (MAP_VIEW: x -18~18, z -52.5~27)
  return { x: -18 + (left / 100) * 36, z: -52.5 + (top / 100) * 79.5 };
}
"""

MEASURE = """
() => {
  const box = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    if (style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0) {
      return { hidden: true };
    }
    return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2, bottom: r.bottom };
  };
  const overlap = (a, b) => {
    if (!a || !b || a.hidden || b.hidden) return 0;
    const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    return w > 1 && h > 1 ? Math.round(w * h) : 0;
  };
  const dock = box('.taerin-world-dock');
  const chat = box('.taerin-world-chatbar');
  const door = box('.taerin-world-door');
  const stick = box('.taerin-world-stick');
  const doc = document.documentElement;
  return {
    vw: window.innerWidth,
    vh: window.innerHeight,
    dock, chat, door, stick,
    centers: {
      dock: dock && !dock.hidden ? Math.round(dock.cx) : null,
      chat: chat && !chat.hidden ? Math.round(chat.cx) : null,
      door: door && !door.hidden ? Math.round(door.cx) : null,
      stick: stick && !stick.hidden ? Math.round(stick.cx) : null,
    },
    overlaps: {
      doorDock: overlap(door, dock),
      doorChat: overlap(door, chat),
      doorStick: overlap(door, stick),
      chatDock: overlap(chat, dock),
      stickChat: overlap(stick, chat),
      stickDock: overlap(stick, dock),
    },
    overflowX: doc.scrollWidth - doc.clientWidth,
    doorText: document.querySelector('.taerin-world-door')?.innerText?.trim().replace(/\\s+/g, ' ') ?? null,
  };
}
"""


def pos(page):
    return page.evaluate(POS)


def walk_until(page, key, target, axis, max_ms=9000):
    page.keyboard.down(key)
    walked = 0
    while walked < max_ms:
        page.wait_for_timeout(160)
        walked += 160
        spot = pos(page)
        if not spot:
            continue
        value = spot[axis]
        if abs(value - target) < 0.9:
            break
        # 지나쳤으면 멈춥니다 (a·w 는 값이 줄고, d·s 는 늘어납니다)
        if key in ("a", "w"):
            if value < target:
                break
        elif value > target:
            break
    page.keyboard.up(key)
    page.wait_for_timeout(500)
    return pos(page)


def run(browser, width, height, mobile, tag):
    context = browser.new_context(
        viewport={"width": width, "height": height},
        device_scale_factor=1,
        is_mobile=mobile,
        has_touch=mobile,
    )
    context.add_init_script(SEED)
    page = context.new_page()
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    # 📊 접속 현황 ping 은 가로채 '받았다'로만 답합니다 — 검증 실행이 실제 방문자 수를
    # 부풀리지 않게(콘솔 오류도 남기지 않게) 하기 위한 것입니다.
    page.route(
        "**/api/taerin/presence/**",
        lambda route: route.fulfill(
            status=200, content_type="application/json", body='{"ok": true}'
        ),
    )
    page.goto(BASE + "/#/", wait_until="networkidle")
    page.wait_for_selector(".taerin-world.is-ready .taerin-world-canvas", timeout=30000)
    page.wait_for_timeout(2500)

    report = {"size": f"{width}x{height}"}
    report["start"] = pos(page)
    report["idle"] = page.evaluate(MEASURE)
    page.screenshot(path=f"{OUT}/{tag}-1-idle.png")

    # 내 집 문 앞(-8.5, 18.4)까지 왼쪽으로
    report["after_left"] = walk_until(page, "a", -8.5, "x")
    page.wait_for_timeout(700)
    report["door"] = page.evaluate(MEASURE)
    page.screenshot(path=f"{OUT}/{tag}-2-door-card.png")

    # 키 고착: 'a' 를 누른 채 blur → 멈춰야 한다
    page.keyboard.down("a")
    page.wait_for_timeout(500)
    page.evaluate("window.dispatchEvent(new Event('blur'))")
    page.wait_for_timeout(800)
    stuck_from = pos(page)
    page.wait_for_timeout(1200)
    stuck_to = pos(page)
    page.keyboard.up("a")
    report["blur_stop"] = {
        "from": stuck_from,
        "to": stuck_to,
        "moved": None
        if not (stuck_from and stuck_to)
        else round(abs(stuck_to["x"] - stuck_from["x"]) + abs(stuck_to["z"] - stuck_from["z"]), 3),
    }

    # 횡단보도(0, 12.8)로: 오른쪽으로 돌아간 뒤 앞으로
    walk_until(page, "d", 0, "x")
    report["crosswalk_pos"] = walk_until(page, "w", 12.8, "z", max_ms=6000)
    page.wait_for_timeout(600)
    report["crosswalk"] = page.evaluate(MEASURE)
    page.screenshot(path=f"{OUT}/{tag}-3-crosswalk.png")

    # 입구 아치문이 3D 화면 가운데를 가리므로, 시점을 옆으로 돌려 차도가 보이게 합니다.
    page.mouse.move(width * 0.5, height * 0.42)
    page.mouse.down()
    page.mouse.move(width * 0.5 + 260, height * 0.42, steps=12)
    page.mouse.up()
    page.wait_for_timeout(800)

    # 차는 한 바퀴 170m — 33초 안에 반드시 정지선으로 옵니다. 도착해 설 때까지 기다렸다 찍습니다.
    for i in range(6):
        page.wait_for_timeout(6000)
        page.screenshot(path=f"{OUT}/{tag}-4-wait-{i}.png")

    # 보행자가 횡단보도를 비키면 차가 다시 출발하는지 — 앞으로 걸어 나갑니다.
    walk_until(page, "w", 8.0, "z", max_ms=4000)
    page.wait_for_timeout(2500)
    page.screenshot(path=f"{OUT}/{tag}-5-after-clear.png")
    report["after_clear"] = pos(page)

    report["errors"] = [e for e in errors if "404" not in e][:10]
    context.close()
    return report


with sync_playwright() as p:
    browser = p.chromium.launch(
        args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"]
    )
    out = {
        "pc": run(browser, 1280, 800, False, "pc"),
        "mobile": run(browser, 390, 844, True, "mobile"),
    }
    browser.close()

print(json.dumps(out, ensure_ascii=False, indent=2))
