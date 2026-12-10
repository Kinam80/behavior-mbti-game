"""라이브 390×844 검증 — mbti.hancum.com 아바타 꾸미기 작화 업그레이드.

① 태린/123 으로 불러와 새 공주 세트를 입혀 본 화면
② 관리자/123 남자 아바타 화면
③ 모두의 옷장 새 옷 목록
"""

import json
import os

from playwright.sync_api import sync_playwright

OUT = "/workspace/preview-shots/taerin-avatar-v3-live"
os.makedirs(OUT, exist_ok=True)
URL = "https://mbti.hancum.com/#/taerin-avatar"

report = {}


def load_account(page, nickname, key):
    inputs = page.query_selector_all(".taerin-av-field input")
    inputs[0].fill(nickname)
    inputs[1].fill(key)
    page.get_by_role("button", name="📥 불러오기").click()
    page.wait_for_timeout(1800)


with sync_playwright() as p:
    browser = p.chromium.launch()

    # ① 태린 — 123
    page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    errors = []
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.goto(URL, wait_until="networkidle")
    page.wait_for_timeout(800)
    load_account(page, "태린", "123")
    report["taerin_load"] = page.inner_text(".taerin-av-status") if page.query_selector(".taerin-av-status") else ""
    report["taerin_loaded"] = page.inner_text(".taerin-av-who") if page.query_selector(".taerin-av-who") else ""
    page.screenshot(path=f"{OUT}/1-taerin-loaded.png")

    # 태린 전용 옷장 → 공주님 세트
    tabs = page.query_selector_all(".taerin-av-tab")
    tabs[1].click()
    page.wait_for_timeout(500)
    set_btn = page.query_selector('.taerin-av-set[title="공주님 세트"]')
    report["set_button"] = bool(set_btn)
    if set_btn:
        set_btn.click()
        page.wait_for_timeout(600)
    page.evaluate("() => window.scrollTo(0, 0)")
    page.wait_for_timeout(300)
    page.screenshot(path=f"{OUT}/2-taerin-princess.png")
    report["taerin_after"] = page.evaluate(
        """() => {
            const fig = document.querySelector('.taerin-av-figure');
            const svg = fig ? fig.innerHTML : '';
            return {
                figureW: fig ? Math.round(fig.getBoundingClientRect().width) : null,
                hasTiara: svg.includes('8fe0ff'),
                hasWand: svg.includes('ffd166'),
                hasWing: svg.includes('fdfdff') || svg.includes('eaf7ff'),
                status: document.querySelector('.taerin-av-status')?.textContent?.trim(),
                name: document.querySelector('.taerin-av-who')?.textContent?.trim(),
                scrollWidth: document.documentElement.scrollWidth,
            };
        }"""
    )
    report["console_errors"] = errors[:5]

    # ③ 모두의 옷장 — 새 옷 목록
    tabs = page.query_selector_all(".taerin-av-tab")
    tabs[0].click()
    page.wait_for_timeout(500)
    outfit_row = page.evaluate(
        """() => {
            const rows = Array.from(document.querySelectorAll('.taerin-av-row'));
            const row = rows.find((el) => el.querySelector('.taerin-av-row-title')?.textContent?.includes('옷'));
            if (row) row.scrollIntoView({ block: 'center' });
            const chips = row ? Array.from(row.querySelectorAll('.taerin-av-chip')).map((el) => el.getAttribute('title')) : [];
            return { chips, top: row ? Math.round(row.getBoundingClientRect().top) : null };
        }"""
    )
    page.wait_for_timeout(400)
    page.screenshot(path=f"{OUT}/3-common-outfits.png")
    report["common_outfits"] = outfit_row

    # ② 관리자 — 123
    page2 = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    page2.goto(URL, wait_until="networkidle")
    page2.wait_for_timeout(800)
    load_account(page2, "관리자", "123")
    report["admin_loaded"] = page2.inner_text(".taerin-av-who") if page2.query_selector(".taerin-av-who") else ""
    report["admin_gender"] = page2.evaluate(
        """() => {
            const svg = document.querySelector('.taerin-av-figure')?.innerHTML || '';
            return { blush: svg.includes('#ff9fb3'), len: svg.length };
        }"""
    )
    page2.screenshot(path=f"{OUT}/4-admin-boy.png")

    browser.close()

print(json.dumps(report, ensure_ascii=False, indent=2))
