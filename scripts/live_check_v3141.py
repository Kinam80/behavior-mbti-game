"""🔧 v3.14.1 라이브 2인 확인 — 실제 `https://mbti.hancum.com/` + `https://api.hancum.com` 로
신규 유저 두 명이 아바타를 만들어 같은 1채널에서 만나고, 다른 폰에서 불러오기까지 확인합니다.

    python3 scripts/live_check_v3141.py [--base https://mbti.hancum.com/] \
        [--out /workspace/downloads/taerin-v3141/live]

- 실제 서버에 임시 시험 계정 2개(`검사3141a…`)를 만들고, 끝나면 `/api/taerin/avatar/delete` 와
  채널 `leave` 로 정리합니다(계정이 이미 있으면 무작위 접미사를 바꿔 다시 시도).
- `scripts/check_v3141.py --battle` 의 습격 중 검사는 로컬 서버 시계를 당겨 확인했습니다.
  라이브에서는 지금이 습격 중이면 함께, 평화 상태면 일반 HUD 겹침만 확인합니다.
"""
from __future__ import annotations

import argparse
import json
import math
import os
import random
import string
import urllib.request

from playwright.sync_api import sync_playwright

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]

report: dict = {}
problems: list[str] = []


def check(name: str, ok: bool, detail=None) -> bool:
    report[name] = {"ok": bool(ok), "detail": detail}
    print(f"  {'✓' if ok else '✗'} {name}" + ("" if ok else f"   {str(detail)[:400]}"), flush=True)
    if not ok:
        problems.append(name)
    return ok


def rect(page, selector: str):
    return page.evaluate(
        """(sel) => {
          const el = document.querySelector(sel);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          if (r.width <= 0 || r.height <= 0) return null;
          const cs = getComputedStyle(el);
          if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) return null;
          return {x: r.x, y: r.y, w: r.width, h: r.height};
        }""",
        selector,
    )


def overlap_area(a, b) -> float:
    if not a or not b:
        return 0.0
    x = max(0.0, min(a["x"] + a["w"], b["x"] + b["w"]) - max(a["x"], b["x"]))
    y = max(0.0, min(a["y"] + a["h"], b["y"] + b["h"]) - max(a["y"], b["y"]))
    return x * y


def label_overlaps(page):
    return page.evaluate(
        """() => {
          const els = Array.from(document.querySelectorAll('.taerin-world-label'))
            .filter((el) => {
              const cs = getComputedStyle(el);
              return cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05;
            });
          const rects = els.map((el) => {
            const r = el.getBoundingClientRect();
            return { text: (el.textContent || '').trim().slice(0, 20), x: r.x, y: r.y, w: r.width, h: r.height };
          }).filter((r) => r.w > 0 && r.h > 0);
          const hits = [];
          for (let i = 0; i < rects.length; i += 1) {
            for (let j = i + 1; j < rects.length; j += 1) {
              const a = rects[i], b = rects[j];
              const ix = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
              const iy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
              if (ix > 2 && iy > 2) hits.push([a.text, b.text, Math.round(ix * iy)]);
            }
          }
          return { count: rects.length, hits };
        }"""
    )


def _headers() -> dict:
    # 실서버 앞 Cloudflare 가 `Python-urllib` 기본 User-Agent 를 403 으로 막습니다.
    return {
        "Content-Type": "application/json",
        "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
        "Origin": "https://mbti.hancum.com",
        "Referer": "https://mbti.hancum.com/",
    }


def api_post(api: str, path: str, body: dict):
    req = urllib.request.Request(
        f"{api}{path}",
        data=json.dumps(body).encode("utf-8"),
        headers=_headers(),
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=10) as resp:
        return json.loads(resp.read().decode("utf-8"))


def api_get(api: str, path: str):
    req = urllib.request.Request(f"{api}{path}", headers=_headers())
    with urllib.request.urlopen(req, timeout=10) as resp:
        return json.loads(resp.read().decode("utf-8"))


def new_page(browser, tag: str):
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True)
    page = ctx.new_page()
    page._tag = tag  # type: ignore[attr-defined]
    page._errors = []  # type: ignore[attr-defined]
    page._bad = []  # type: ignore[attr-defined]
    page.on("pageerror", lambda e: page._errors.append(str(e)))
    page.on("console", lambda m: page._errors.append("console:" + m.text) if m.type == "error" else None)
    page.on("response", lambda r: page._bad.append(f"{r.status} {r.url}") if r.status >= 400 else None)
    return ctx, page


def wait_world(page):
    page.wait_for_function("() => Boolean(window.__taerinVrm)", timeout=120000)
    page.wait_for_timeout(2200)


def pill(page):
    if not page.locator(".taerin-channel-pill").count():
        return "NONE"
    return " ".join(page.locator(".taerin-channel-pill").first.inner_text().split())


def friend_names(page):
    return page.evaluate("() => Array.from(document.querySelectorAll('.taerin-world-friend-tag b')).map((e) => e.textContent.trim())")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="https://mbti.hancum.com/")
    parser.add_argument("--api", default="https://api.hancum.com")
    parser.add_argument("--out", default="/workspace/downloads/taerin-v3141/live")
    args = parser.parse_args()
    os.makedirs(args.out, exist_ok=True)

    suffix = "".join(random.choice(string.ascii_lowercase + string.digits) for _ in range(3))
    name_a = f"검사가{suffix}"[:12]
    name_b = f"검사나{suffix}"[:12]
    key_a = f"ka{suffix}3141"
    key_b = f"kb{suffix}3141"
    print(f"임시 계정: {name_a} / {name_b}", flush=True)

    created_cleanup: list[tuple[str, str]] = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=LAUNCH)
        try:
            # ---------- A: 손님 → 스튜디오에서 꾸미고 [✨ 아바타 생성하기] ----------
            print("\n[A] 라이브 — 신규 손님", flush=True)
            actx, a = new_page(browser, "A")
            a.goto(f"{args.base}#/taerin", wait_until="domcontentloaded")
            wait_world(a)
            check("A-손님 배너 보임", a.locator(".taerin-world-guest").count() == 1, a.locator(".taerin-world-guest").count())
            a.wait_for_timeout(1400)
            check("A-손님도 1채널 배지", "1채널" in pill(a), pill(a))
            check(
                "A-손님은 HP·휘두르기·조이스틱 없음",
                a.locator(".taerin-vitals").count() == 0 and a.locator(".taerin-world-attack").count() == 0 and a.locator(".taerin-world-stick").count() == 0,
                {"vitals": a.locator(".taerin-vitals").count(), "attack": a.locator(".taerin-world-attack").count(), "stick": a.locator(".taerin-world-stick").count()},
            )
            check("A-손님 배너에 엉뚱한 방 초대 문구 없음", a.locator(".taerin-world-guest-invite").count() == 0)
            # 화면 버전 배지 확인 (☰ 메뉴 안)
            a.locator(".taerin-world-menu-toggle").click()
            a.wait_for_timeout(400)
            badge = a.locator(".taerin-version-badge").first.inner_text() if a.locator(".taerin-version-badge").count() else ""
            check("라이브 화면 버전 v3.14.1", badge.strip() == "v3.14.1", badge)
            a.keyboard.press("Escape")
            a.wait_for_timeout(400)
            # 겹침 검사(손님 배너)
            banner = rect(a, ".taerin-world-guest")
            hits = []
            for sel in [".taerin-world-attack", ".taerin-vitals", ".taerin-world-stick", ".taerin-world-chatbar", ".taerin-world-dock-toggle", ".taerin-world-hunt", ".taerin-world-defense", ".taerin-world-friends-btn", ".taerin-exit", ".taerin-world-menu-toggle", ".taerin-world-speed", ".taerin-channel", ".taerin-world-mini-toggle"]:
                el = rect(a, sel)
                if el and overlap_area(banner, el) > 1:
                    hits.append((sel, round(overlap_area(banner, el))))
            check("A-손님 배너가 HUD와 겹치지 않음", not hits, hits)
            a.screenshot(path=os.path.join(args.out, "01-live-guest.png"))

            print("\n[A] 아바타 만들기 → 스튜디오에서 새 머리·옷 고르고 생성", flush=True)
            a.locator(".taerin-world-guest button").first.click()
            a.wait_for_timeout(900)
            check("A-생성 카드 보임", a.locator('[data-edit-id="av-create"]').count() == 1)
            a.screenshot(path=os.path.join(args.out, "02-live-create-card.png"))
            a.locator(".taerin-av-studio-card").click()
            a.wait_for_timeout(800)
            inputs = a.locator('[data-edit-id="av-studio-create"] input')
            inputs.nth(0).fill(name_a)
            inputs.nth(1).fill(key_a)
            a.locator(".taerin-studio-tab", has_text="머리").first.click()
            a.wait_for_timeout(250)
            a.locator('.taerin-studio-card[title="양갈래 트윈테일"]').first.click()
            a.wait_for_timeout(250)
            a.locator(".taerin-studio-tab", has_text="옷").first.click()
            a.wait_for_timeout(250)
            a.locator('.taerin-studio-card[title="교복 블레이저"]').first.click()
            a.wait_for_timeout(350)
            a.screenshot(path=os.path.join(args.out, "03-live-studio-create.png"))
            a.locator('[data-edit-id="av-studio-apply-btn"]').click()
            a.wait_for_function("() => location.hash === '#/taerin'", timeout=20000)
            wait_world(a)
            created_cleanup.append((name_a, key_a))
            a.wait_for_timeout(2000)
            ls = a.evaluate("() => ({name: localStorage.getItem('taerin:avatar:name'), config: localStorage.getItem('taerin:avatar:config')})")
            parts = json.loads(ls["config"])["parts"] if ls["config"] else {}
            check("A-로컬 저장 이름", ls["name"] == name_a, ls["name"])
            check("A-로컬 외형(twin/uniform)", parts.get("hair") == "twin" and parts.get("outfit") == "uniform", (parts.get("hair"), parts.get("outfit")))
            loaded = api_post(args.api, "/api/taerin/avatar/load", {"nickname": name_a, "key": key_a})
            check("A-라이브 서버에 아바타 등록됨", loaded.get("ok") and loaded["avatar"]["parts"].get("hair") == "twin", loaded.get("nickname"))
            check("A-배너 사라짐", a.locator(".taerin-world-guest").count() == 0)
            check("A-채널 배지 1채널", "1채널" in pill(a), pill(a))
            tag = a.locator(".taerin-world-tag").inner_text() if a.locator(".taerin-world-tag").count() else ""
            check("A-내 이름표", name_a in tag, tag)
            a.screenshot(path=os.path.join(args.out, "04-live-a-world.png"))

            a.reload(wait_until="domcontentloaded")
            wait_world(a)
            check("A-새로고침 후 배너 없음·이름표 유지", a.locator(".taerin-world-guest").count() == 0 and name_a in (a.locator(".taerin-world-tag").inner_text() if a.locator(".taerin-world-tag").count() else ""))

            # ---------- B: 두 번째 폰 ----------
            print("\n[B] 라이브 — 두 번째 폰에서 생성", flush=True)
            bctx, b = new_page(browser, "B")
            b.goto(f"{args.base}#/taerin", wait_until="domcontentloaded")
            wait_world(b)
            b.wait_for_timeout(1400)
            check("B-손님으로 1채널에 들어감", "1채널" in pill(b), pill(b))
            b.locator(".taerin-world-guest button").first.click()
            b.wait_for_timeout(900)
            b.locator('[data-edit-id="av-create-name"]').fill(name_b)
            b.locator('[data-edit-id="av-create-key"]').fill(key_b)
            b.locator('[data-edit-id="av-create-go"]').click()
            b.wait_for_function("() => location.hash === '#/taerin'", timeout=20000)
            wait_world(b)
            created_cleanup.append((name_b, key_b))
            b.wait_for_timeout(2400)
            check("B-배너 사라짐", b.locator(".taerin-world-guest").count() == 0)
            check("B-채널 배지 2/10명", "1채널" in pill(b) and "(2/10명)" in pill(b), pill(b))
            a.wait_for_timeout(2600)
            check("A-채널 배지 2/10명", "1채널" in pill(a) and "(2/10명)" in pill(a), pill(a))
            check("A-화면에 B 아바타 보임", any(name_b in n for n in friend_names(a)), friend_names(a))
            check("B-화면에 A 아바타 보임", any(name_a in n for n in friend_names(b)), friend_names(b))
            state = api_get(args.api, "/api/taerin/world-rooms/CH1")
            members = state["state"]["members"]
            by_name = {m["nickname"]: m for m in members}
            check("라이브 CH1 에 두 사람", name_a in by_name and name_b in by_name, list(by_name))
            if name_a in by_name:
                av = by_name[name_a]["avatar"]
                check("라이브가 A 외형을 그대로 보관(twin/uniform)", av.get("hair") == "twin" and av.get("outfit") == "uniform", av)
                check("라이브가 기본옷(tee) 외형도 받음", by_name.get(name_b, {}).get("avatar", {}).get("outfit") == "tee", by_name.get(name_b, {}).get("avatar"))
            a.screenshot(path=os.path.join(args.out, "05-live-a-sees-b.png"))
            b.screenshot(path=os.path.join(args.out, "05-live-b-sees-a.png"))

            # 이동 동기화
            print("\n[이동 동기화]", flush=True)
            before = rect(a, ".taerin-world-friend-tag")
            pose_a = a.evaluate("() => window.__taerinPose && window.__taerinPose()")
            h = pose_a["heading"] if pose_a else 3.14159
            tx = round(pose_a["x"] + math.sin(h) * 4.2 + math.cos(h) * 1.4, 2) if pose_a else 1.4
            tz = round(pose_a["z"] + math.cos(h) * 4.2 - math.sin(h) * 1.4, 2) if pose_a else 16.2
            b.evaluate("([x, z]) => window.__taerinTeleport && window.__taerinTeleport(x, z)", [tx, tz])
            b.wait_for_timeout(2800)
            after = rect(a, ".taerin-world-friend-tag")
            moved = before and after and (abs(before["x"] - after["x"]) > 4 or abs(before["y"] - after["y"]) > 4)
            check("A 화면에서 B 아바타가 이동함", bool(moved), {"before": before, "after": after, "target": [tx, tz]})
            nb = next((m for m in api_get(args.api, "/api/taerin/world-rooms/CH1")["state"]["members"] if m["nickname"] == name_b), None)
            check("라이브 서버에 B 새 위치 반영", nb is not None and abs(nb["x"] - tx) < 0.5 and abs(nb["z"] - tz) < 0.5, nb and (nb["x"], nb["z"]))
            a.screenshot(path=os.path.join(args.out, "06-live-after-move-a.png"))

            # HUD 겹침·간판 (라이브가 습격 중이면 전투 HUD 포함)
            in_battle = a.locator(".taerin-world-attack").count() > 0
            report["live_in_battle"] = in_battle
            selectors = [".taerin-world-attack", ".taerin-vitals", ".taerin-world-stick", ".taerin-world-chatbar", ".taerin-world-dock-toggle", ".taerin-world-hunt", ".taerin-world-defense", ".taerin-world-friends-btn", ".taerin-exit", ".taerin-world-menu-toggle", ".taerin-world-speed", ".taerin-channel", ".taerin-world-mini-toggle", ".taerin-world-guest"]
            hrects = {sel: rect(a, sel) for sel in selectors}
            names = [n for n in hrects if hrects[n]]
            hud_hits = []
            for i in range(len(names)):
                for j in range(i + 1, len(names)):
                    area = overlap_area(hrects[names[i]], hrects[names[j]])
                    if area > 1:
                        hud_hits.append((names[i], names[j], round(area)))
            check(f"A HUD 서로 겹치지 않음 ({'습격 중' if in_battle else '평화'})", not hud_hits, {"hits": hud_hits, "seen": sorted(names)})
            la = label_overlaps(a)
            check("A 3D 간판 라벨 겹침 없음", not la["hits"], la)
            a.screenshot(path=os.path.join(args.out, "07-live-hud-a.png"))

            # ---------- C: 새 폰에서 [📥 불러오기] ----------
            print("\n[C] 라이브 — 새 폰에서 [📥 불러오기]", flush=True)
            cctx, c = new_page(browser, "C")
            c.goto(f"{args.base}#/taerin-avatar", wait_until="domcontentloaded")
            c.wait_for_timeout(900)
            c.locator('[data-edit-id="av-create-name"]').fill(name_a)
            c.locator('[data-edit-id="av-create-key"]').fill(key_a)
            c.locator('[data-edit-id="av-create-load"]').click()
            c.wait_for_function("() => location.hash === '#/taerin'", timeout=20000)
            wait_world(c)
            c.wait_for_timeout(2200)
            ls_c = c.evaluate("() => ({name: localStorage.getItem('taerin:avatar:name'), config: localStorage.getItem('taerin:avatar:config')})")
            parts_c = json.loads(ls_c["config"])["parts"] if ls_c["config"] else {}
            check("C-불러온 이름", ls_c["name"] == name_a, ls_c["name"])
            check("C-불러온 외형(twin/uniform)", parts_c.get("hair") == "twin" and parts_c.get("outfit") == "uniform", (parts_c.get("hair"), parts_c.get("outfit")))
            check("C-배너 없음·이름표", c.locator(".taerin-world-guest").count() == 0 and name_a in (c.locator(".taerin-world-tag").inner_text() if c.locator(".taerin-world-tag").count() else ""))
            check("C-채널 1채널", "1채널" in pill(c), pill(c))
            c.screenshot(path=os.path.join(args.out, "08-live-c-loaded.png"))

            # 콘솔/네트워크 오류 (외부 광고 스크립트는 제외하고 기록)
            third_party = ("googlesyndication", "googleads", "doubleclick", "googletagmanager", "google-analytics", "adtrafficquality", "pagead2", "fundingchoices")
            for p in (a, b, c):
                errs = [e for e in p._errors if not any(host in e for host in third_party)]
                bad = [x for x in p._bad if not any(host in x for host in third_party)]
                check(f"콘솔 오류 없음 ({p._tag})", not errs, errs[:4])
                check(f"네트워크 4xx/5xx 없음 ({p._tag})", not bad, bad[:4])
            report["third_party_errors"] = {p._tag: [e for e in p._errors if any(h in e for h in third_party)][:2] for p in (a, b, c)}  # type: ignore[attr-defined]
        finally:
            # 정리: 채널 자리 비우기 + 임시 아바타 삭제
            try:
                for ctx_page in (a, b, c):
                    try:
                        seat = ctx_page.evaluate("() => { const raw = localStorage.getItem('taerin:channel:seat'); return raw ? JSON.parse(raw) : null; }")
                        if seat and seat.get("memberId") and seat.get("token"):
                            api_post(args.api, "/api/taerin/world-channels/leave", {"member_id": seat["memberId"], "token": seat["token"]})
                    except Exception:
                        pass
            except Exception:
                pass
            for nickname, key in created_cleanup:
                try:
                    api_post(args.api, "/api/taerin/avatar/delete", {"nickname": nickname, "key": key})
                    print(f"정리: 임시 아바타 삭제 {nickname}", flush=True)
                except Exception as exc:  # noqa: BLE001
                    print(f"정리 실패 {nickname}: {exc}", flush=True)
            browser.close()

    report["problems"] = problems
    with open(os.path.join(args.out, "live-check.json"), "w", encoding="utf-8") as fh:
        json.dump(report, fh, ensure_ascii=False, indent=2)
    print(f"\n{'✅ 라이브 통과' if not problems else '❌ 라이브 실패: ' + ', '.join(problems)}")
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())
