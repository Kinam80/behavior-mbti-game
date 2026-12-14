"""🏠 v3.9.2 라이브 확인 — 배포된 `mbti.hancum.com` · `api.hancum.com` 이 이번 작업을 담고 있는지.

    python3 scripts/live_check_v392.py [--out /workspace/downloads/taerin-v392]

**읽기만 합니다** — 실서버에 아바타를 만들거나 바꾸지 않습니다(계정 저장·초기화 요청 없음).

무엇을 보나
  1) 화면 버전 배지가 `v3.9.2` (마을 `☰ ▾` 메뉴 · 내 집 상단)
  2) `?qa=1` 점검 접속은 `presence/ping` 을 보내지 않는다 / 보통 접속은 보낸다(`qa:false`)
  3) 서버 `GET /api/taerin/craft/master` 가 새 레시피(옷·소품·무기·갑옷)와 `storage` 안내를 준다
  4) 서버 `POST /api/taerin/presence/ping` 이 `qa:true` 를 받으면 `counted:false` 로 돌려준다
  5) 서버 `POST /api/taerin/avatar/recovery/question` 이 없는 닉네임에 404 (새 라우터가 살아 있다)
"""

from __future__ import annotations

import argparse
import json
import os

from playwright.sync_api import sync_playwright

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
SITE = "https://mbti.hancum.com/"
API = "https://api.hancum.com"
VERSION = "v3.9.2"

report: dict = {}
problems: list[str] = []


def check(name: str, ok: bool, detail=None) -> bool:
    report[name] = {"ok": bool(ok), "detail": detail}
    print(f"  {'✓' if ok else '✗'} {name}" + ("" if ok else f"   {str(detail)[:300]}"), flush=True)
    if not ok:
        problems.append(name)
    return ok


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="/workspace/downloads/taerin-v392")
    args = parser.parse_args()
    os.makedirs(args.out, exist_ok=True)

    with sync_playwright() as p:
        browser = p.chromium.launch(args=LAUNCH)

        # 1) 마을 — 버전 배지
        page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        pings: list[dict] = []
        page.on(
            "request",
            lambda request: pings.append(json.loads(request.post_data or "{}"))
            if "/api/taerin/presence/ping" in request.url and request.method == "POST"
            else None,
        )
        page.goto(f"{SITE}?qa=1#/taerin", wait_until="domcontentloaded")
        page.wait_for_timeout(6000)
        # 마을의 버전 배지는 `☰ ▾` 메뉴 안에 있습니다(v3.5.3 규칙) — 메뉴를 열어 확인합니다.
        try:
            page.evaluate(
                """() => {
                    const button = [...document.querySelectorAll('button')].find((el) =>
                      (el.textContent || '').includes('☰'));
                    button?.click();
                }"""
            )
            page.wait_for_timeout(800)
        except Exception:  # noqa: BLE001 - 이미 열려 있으면 그대로 본문에서 찾습니다
            pass
        body = page.inner_text("body")
        check("라이브-버전배지", VERSION in body, f"{VERSION} not in body" if VERSION not in body else "ok")
        check("라이브-QA-ping없음", pings == [], pings[:2])
        page.screenshot(path=os.path.join(args.out, "392-50-live-world-390.png"))
        page.close()

        # 2) 보통 접속(자동화 표시 제거) — ping 이 나가고 qa:false
        page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        page.add_init_script(
            "Object.defineProperty(navigator, 'webdriver', { configurable: true, get: () => false });"
        )
        normal: list[dict] = []
        page.on(
            "request",
            lambda request: normal.append(json.loads(request.post_data or "{}"))
            if "/api/taerin/presence/ping" in request.url and request.method == "POST"
            else None,
        )
        page.goto(f"{SITE}#/taerin", wait_until="domcontentloaded")
        page.wait_for_timeout(5000)
        check("라이브-보통방문-ping", len(normal) > 0, normal[:1])
        check("라이브-보통방문-qa플래그", bool(normal) and normal[0].get("qa") is False, normal[:1])
        page.close()

        # 3) 서버 — 공방 마스터(새 레시피 + 보관함 안내)
        page = browser.new_page(viewport={"width": 390, "height": 844})
        page.goto(f"{SITE}?qa=1#/", wait_until="domcontentloaded")
        page.wait_for_timeout(1500)
        master = page.evaluate(
            """async (api) => {
                const res = await fetch(`${api}/api/taerin/craft/master`);
                return { status: res.status, body: await res.json() };
            }""",
            API,
        )
        items = {item["id"]: item for item in (master.get("body") or {}).get("items", [])}
        recipes = {recipe["out"] for recipe in (master.get("body") or {}).get("recipes", [])}
        check("라이브-공방마스터", master.get("status") == 200, master.get("status"))
        check(
            "라이브-새레시피",
            {"craft-sword-moon", "craft-outfit-apron"} <= recipes,
            sorted(recipes)[:12],
        )
        check(
            "라이브-보관함안내",
            (items.get("craft-sword-moon") or {}).get("storage", {}).get("id") == "gear"
            and (items.get("craft-outfit-apron") or {}).get("storage", {}).get("id") == "closet",
            {key: (items.get(key) or {}).get("storage") for key in ("craft-sword-moon", "craft-outfit-apron")},
        )

        # 4) 서버 — QA ping 은 세지 않는다
        qa_ping = page.evaluate(
            """async (api) => {
                const res = await fetch(`${api}/api/taerin/presence/ping`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ session_id: 'qacheckv392', page: 'qa', view: 'v1', qa: true }),
                });
                return { status: res.status, body: await res.json() };
            }""",
            API,
        )
        check(
            "라이브-QA핑-세지않음",
            qa_ping.get("status") == 200 and (qa_ping.get("body") or {}).get("counted") is False,
            qa_ping,
        )

        # 5) 서버 — 새 복구 질문 라우터가 살아 있다(없는 닉네임은 404)
        recovery = page.evaluate(
            """async (api) => {
                const res = await fetch(`${api}/api/taerin/avatar/recovery/question`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ nickname: '없는사람v392', key: '' }),
                });
                return { status: res.status, body: await res.json() };
            }""",
            API,
        )
        check(
            "라이브-복구질문라우터",
            recovery.get("status") in (400, 404),
            recovery,
        )
        page.close()
        browser.close()

    report["problems"] = problems
    with open(os.path.join(args.out, "live-v392.json"), "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
    print(f"\n{'✅ 라이브 모두 통과' if not problems else '❌ 라이브 실패: ' + ', '.join(problems)}")
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())
