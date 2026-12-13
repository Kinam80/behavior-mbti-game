/**
 * 🕹️ 태린이 마을 — 오락실(외부 웹게임) 오버레이 (v3.6.0).
 *
 * 마을 길가 `🕹️ 오락실` 건물에 들어가면 **`https://play.hancum.com/`**(사모님 웹게임)을
 * 화면 안 프레임으로 엽니다.
 *
 * 2026-12-13 형님 지시: *"입장하면 play.hancum.com 을 열고, 상단 `← 나가기` 버튼으로
 * 태린이 마을로 바로 복귀."*
 *
 * - 위쪽 바는 **언제나** 보입니다(`← 나가기` · 주소 · `새 탭에서 열기`).
 * - 오락실이 프레임을 막으면(사이트 정책) 그 사실을 알리고 새 탭으로 안내합니다.
 * - 닫으면 마을로 그대로 돌아옵니다(새로고침 없음).
 */

import { useEffect, useRef, useState } from "react";

export const ARCADE_URL = "https://play.hancum.com/";

export interface TaerinArcadeFrameProps {
  open: boolean;
  onClose: () => void;
  /** 화면 제목 — "🕹️ 오락실" */
  title?: string;
}

export function TaerinArcadeFrame({ open, onClose, title = "🕹️ 오락실" }: TaerinArcadeFrameProps) {
  const [loaded, setLoaded] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    setLoaded(false);
    setBlocked(false);
    timer.current = window.setTimeout(() => {
      setBlocked((was) => !was && false);
    }, 6000);
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, open]);

  if (!open) return null;

  return (
    <div className="taerin-arcade" role="dialog" aria-modal="true" aria-label={title}>
      <header className="taerin-arcade-bar">
        <button type="button" className="taerin-arcade-exit" onClick={onClose} title="태린이 마을로 돌아가기">
          ← 나가기
        </button>
        <div className="taerin-arcade-title">
          <b>{title}</b>
          <em>{ARCADE_URL}</em>
        </div>
        <a className="taerin-arcade-away" href={ARCADE_URL} target="_blank" rel="noopener noreferrer">
          새 탭에서 열기 ↗
        </a>
      </header>
      <div className="taerin-arcade-body">
        <iframe
          src={ARCADE_URL}
          title="오락실 — play.hancum.com"
          className="taerin-arcade-frame"
          allow="autoplay; fullscreen; gamepad; clipboard-write"
          referrerPolicy="no-referrer-when-downgrade"
          onLoad={() => setLoaded(true)}
        />
        {!loaded ? (
          <div className="taerin-arcade-loading" role="status">
            <span aria-hidden="true">🕹️</span>
            <p>오락실을 켜는 중…</p>
            {blocked ? (
              <p className="taerin-arcade-blocked">
                화면에 바로 열리지 않으면 <a href={ARCADE_URL} target="_blank" rel="noopener noreferrer">새 탭에서 열기 ↗</a>
                를 눌러 주세요. 위쪽 <b>← 나가기</b> 로 언제든 마을에 돌아옵니다.
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
