"""⚔️ v3.17.0 — **라이브** 실기 확인(390×844 · 실제 크롬 · `https://mbti.hancum.com/`).

    export LD_LIBRARY_PATH=/workspace/.chromium-libs/usr/lib/x86_64-linux-gnu:/workspace/.chromium-libs/lib/x86_64-linux-gnu:$LD_LIBRARY_PATH
    python3 scripts/live_check_v3170.py

`check_v3170.py --base` 와 같은 절차를 라이브 주소로 돌립니다(로컬 정적 서버 없이).
결과 스크린샷은 `downloads/taerin-v3170/live/`, 숫자는 같은 폴더의 `report.json`.
"""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

if __name__ == "__main__":
    raise SystemExit(
        subprocess.call(
            [
                sys.executable,
                str(ROOT / "scripts/check_v3170.py"),
                "--base",
                "https://mbti.hancum.com/",
                "--out",
                "/workspace/downloads/taerin-v3170/live",
            ]
        )
    )
