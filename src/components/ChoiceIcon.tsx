import type { ReactElement } from "react";
import type { ChoiceIconId } from "../types/game";

/**
 * 선택지 그림 버튼용 2D 픽토그램 세트.
 * 24x24 좌표계, 획(stroke) 기반이라 어떤 크기에서도 또렷합니다.
 */

const GLYPHS: Record<ChoiceIconId, ReactElement> = {
  magnifier: (
    <>
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="M15 15l5 5" />
      <path d="M8 9h5M8 12h3" />
    </>
  ),
  restart: (
    <>
      <path d="M20 12a8 8 0 1 1-2.6-5.9" />
      <path d="M20 4v4.5h-4.5" />
    </>
  ),
  megaphone: (
    <>
      <path d="M4 10v4h3.5l6.5 4V6L7.5 10H4z" />
      <path d="M18 9c1.6.6 2.5 1.7 2.5 3s-.9 2.4-2.5 3" />
      <path d="M7 14v4" />
    </>
  ),
  book: (
    <>
      <path d="M12 6.2C9.5 4.6 6.8 4.4 4 5.4V19c2.8-1 5.5-.8 8 .8 2.5-1.6 5.2-1.8 8-.8V5.4c-2.8-1-5.5-.8-8 .8z" />
      <path d="M12 6.2V19" />
    </>
  ),
  mail: (
    <>
      <rect x="3" y="5.5" width="18" height="13" rx="2" />
      <path d="M3.5 7l8.5 6 8.5-6" />
    </>
  ),
  table: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 9.5h18M10 9.5V20M16 9.5V20" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="16" rx="2.5" />
      <path d="M3.5 10h17M8 3.5v3M16 3.5v3" />
      <circle cx="12" cy="15" r="1.6" fill="currentColor" stroke="none" />
    </>
  ),
  mic: (
    <>
      <rect x="9" y="3" width="6" height="10.5" rx="3" />
      <path d="M6 11a6 6 0 0 0 12 0M12 17v3.5M9 20.5h6" />
    </>
  ),
  whisper: (
    <>
      <path d="M4 5.5h10a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H9l-3 3v-3H4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2z" transform="translate(2 1)" />
      <path d="M8.5 12.5h6M8.5 15.5h4" />
      <circle cx="18" cy="6" r="1" fill="currentColor" stroke="none" />
      <circle cx="21" cy="6" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  hand: (
    <>
      <path d="M8 20.5c-2.2 0-3.6-1.5-3.6-3.7v-4.3a1.4 1.4 0 0 1 2.8 0v1.8" />
      <path d="M7.2 13.5V8a1.4 1.4 0 0 1 2.8 0v4.5M10 12.5V6.6a1.4 1.4 0 0 1 2.8 0v5.9M12.8 12.6V8a1.4 1.4 0 0 1 2.8 0v6" />
      <path d="M15.6 14.4v-2a1.4 1.4 0 0 1 2.8 0v4.2c0 2.2-1.5 3.9-3.7 3.9H10" />
    </>
  ),
  docshare: (
    <>
      <path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8" />
      <path d="M13 3v5h5M13 3l5 5" />
      <path d="M13 14h7M17 11l3 3-3 3" />
    </>
  ),
  wrench: (
    <>
      <path d="M14.7 6.3a4 4 0 0 0 4.6 4.6l-2.2 2.2-2.4-2.4-2.2 2.2 2.4 2.4-5 5a2.1 2.1 0 0 1-3-3l5-5A4 4 0 0 1 14.7 6.3z" />
    </>
  ),
  heart: (
    <>
      <path d="M12 20.2S3.5 15 3.5 9.3A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8.5 2.3c0 5.7-8.5 10.9-8.5 10.9z" />
    </>
  ),
  calculator: (
    <>
      <rect x="5" y="2.5" width="14" height="19" rx="2.5" />
      <rect x="7.5" y="5" width="9" height="3.5" rx="1" />
      <circle cx="9" cy="12" r="1" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="12" r="1" fill="currentColor" stroke="none" />
      <circle cx="9" cy="16" r="1" fill="currentColor" stroke="none" />
      <circle cx="12" cy="16" r="1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="16" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  scale: (
    <>
      <path d="M12 3.5v17M7 20.5h10M4 8h16" />
      <path d="M7 8l-3 6h6l-3-6zM17 8l-3 6h6l-3-6z" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.2V12l3.2 2" />
    </>
  ),
  badge: (
    <>
      <rect x="5" y="6" width="14" height="15" rx="2" />
      <path d="M9 6V4.5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 4.5V6" />
      <circle cx="9.5" cy="11.5" r="1.7" />
      <path d="M13 11h3M13 14.5h3M6.8 17c.6-1.6 3-1.6 3.6 0" />
    </>
  ),
  phone: (
    <>
      <path d="M6.5 3.5h2.2l1.5 4-2 1.4a12 12 0 0 0 6.9 6.9l1.4-2 4 1.5v2.2a2.5 2.5 0 0 1-2.7 2.5C9.8 19.3 4.7 14.2 4 6.2a2.5 2.5 0 0 1 2.5-2.7z" />
    </>
  ),
  box: (
    <>
      <path d="M3.5 8L12 3.5 20.5 8v8L12 20.5 3.5 16V8z" />
      <path d="M3.5 8L12 12.5 20.5 8M12 12.5v8" />
      <path d="M7.7 5.8l8.6 4.6" />
    </>
  ),
  note: (
    <>
      <path d="M4 4.5h11L20 9.5v10H4z" />
      <path d="M15 4.5v5h5M7 13h8M7 16.5h5" />
    </>
  ),
  handshake: (
    <>
      <path d="M2.5 9.5L6 6l4 3.2 2-1.7L18 6l3.5 3.5" />
      <path d="M6 6v6.5l4.5 4.5a1.6 1.6 0 0 0 2.3 0l4.7-4.7V6" />
      <path d="M10.5 16.5l1.8 1.8M13 14l1.8 1.8" />
    </>
  ),
  rule: (
    <>
      <path d="M6 3h8l4 4v14H6z" />
      <path d="M14 3v4h4M8.5 13l2 2 4-4.5M8.5 18h7" />
    </>
  ),
  handup: (
    <>
      <path d="M9 21v-6.5a3 3 0 0 1 6 0V21" />
      <path d="M9 14.5V5.2a1.6 1.6 0 0 1 3.2 0v5" />
      <path d="M12.2 10.2V4.6a1.6 1.6 0 0 1 3.2 0v9" />
      <path d="M15.4 13.6v-1.4a1.5 1.5 0 0 1 3 0V16a5 5 0 0 1-5 5H9" />
    </>
  ),
  chat: (
    <>
      <path d="M4 5h16a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 20 16H9l-4 4v-4H4a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 4 5z" />
      <circle cx="8" cy="10.2" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="12" cy="10.2" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="16" cy="10.2" r="1.1" fill="currentColor" stroke="none" />
    </>
  ),
  screen: (
    <>
      <rect x="2.5" y="4" width="19" height="12.5" rx="2" />
      <path d="M9 20h6M12 16.5V20" />
      <path d="M6 8h6M6 11h4" />
    </>
  ),
  database: (
    <>
      <ellipse cx="12" cy="5.5" rx="7.5" ry="3" />
      <path d="M4.5 5.5v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-6" />
      <path d="M4.5 11.5v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-6" />
    </>
  ),
  elevator: (
    <>
      <rect x="5" y="3" width="14" height="18" rx="1.5" />
      <path d="M12 3v18" />
      <path d="M8.5 8l1.5-2 1.5 2M15.5 16l-1.5 2-1.5-2" />
    </>
  ),
  exit: (
    <>
      <path d="M14 3.5H5.5v17H14" />
      <path d="M10 12h10M17 8.5l3.5 3.5-3.5 3.5" />
    </>
  ),
  people: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3.5 19c0-3 2.5-5 5.5-5s5.5 2 5.5 5" />
      <circle cx="17.5" cy="9" r="2.4" />
      <path d="M15.5 14.2c2.8-.4 5 1.4 5 4.3" />
    </>
  ),
  scissors: (
    <>
      <circle cx="6" cy="18" r="2.6" />
      <circle cx="18" cy="18" r="2.6" />
      <path d="M8 16L19 4M16 16L5 4" />
    </>
  ),
  shuffle: (
    <>
      <path d="M3 7h4l7 10h4M3 17h4l3-4.3M14 7h4" />
      <path d="M16 4l3 3-3 3M16 14l3 3-3 3" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3l7 3v5.5c0 4.6-3 8-7 9.5-4-1.5-7-4.9-7-9.5V6l7-3z" />
      <path d="M8.8 12l2.2 2.2 4.2-4.4" />
    </>
  ),
  check: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8 12.2l2.7 2.7 5.3-5.6" />
    </>
  ),
  half: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" stroke="none" opacity="0.55" />
    </>
  ),
  signal: (
    <>
      <path d="M4.5 15.5a10.6 10.6 0 0 1 15 0M7.5 18.5a6.4 6.4 0 0 1 9 0" />
      <circle cx="12" cy="20.5" r="1.1" fill="currentColor" stroke="none" />
      <path d="M8 9.5a6 6 0 0 1 8 0" opacity="0.6" />
    </>
  ),
  split: (
    <>
      <path d="M12 20V12M12 12L5 5M12 12l7-7" />
      <path d="M5 8.5V5h3.5M19 8.5V5h-3.5" />
    </>
  ),
  bolt: (
    <>
      <path d="M13 2.5L5 13.5h5.5L10 21.5l8-11h-5.5z" />
    </>
  ),
  gift: (
    <>
      <rect x="3.5" y="9" width="17" height="12" rx="1.5" />
      <path d="M3.5 13h17M12 9v12" />
      <path d="M12 9C10 9 7 8 7 5.8 7 4.3 8.3 3.5 9.5 4 11 4.6 12 9 12 9zM12 9c2 0 5-1 5-3.2C17 4.3 15.7 3.5 14.5 4 13 4.6 12 9 12 9z" />
    </>
  ),
  stamp: (
    <>
      <path d="M9 3.5h6v4l-1.5 3h-3L9 7.5z" />
      <path d="M6 14.5h12v3H6z" />
      <path d="M8 20.5h8" />
    </>
  ),
};

interface ChoiceIconProps {
  name: ChoiceIconId;
  className?: string;
}

export function ChoiceIcon({ name, className = "" }: ChoiceIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`choice-icon ${className}`.trim()}
      aria-hidden="true"
      focusable="false"
      data-icon={name}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {GLYPHS[name]}
    </svg>
  );
}
