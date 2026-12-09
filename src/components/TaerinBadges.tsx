/**
 * 👑 왕관·별 배지 — 명찰·명판·리그 어디서나 같은 모양으로 붙입니다.
 *
 * - 1·2·3등 왕관: 금색·은색·동색으로 직접 그린 작은 왕관(이모지는 색을 바꿀 수 없어서)
 * - 연속 1위 별(★) — 5개가 모이면 빨간 별(★) 1개로 승급
 * - 아직 이름이 없거나 배지가 없으면 아무것도 그리지 않습니다.
 */

import { badgeText, hasBadge, type Crown, type LeagueBadge } from "../lib/taerinBoards";

const CROWN_NAMES: Record<Crown, string> = {
  gold: "금색 왕관",
  silver: "은색 왕관",
  bronze: "동색 왕관",
};

/** 금·은·동 왕관 하나 */
export function CrownIcon({ tone, className }: { tone: Crown; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 19"
      className={["taerin-crown", `is-${tone}`, className ?? ""].filter(Boolean).join(" ")}
      role="img"
      aria-label={CROWN_NAMES[tone]}
      focusable="false"
    >
      <path
        d="M2.6 14.4 L4.8 4.6 L9.4 9 L12 2.4 L14.6 9 L19.2 4.6 L21.4 14.4 Z"
        fill="currentColor"
        stroke="rgba(60, 40, 10, 0.28)"
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <circle cx="4.8" cy="4.2" r="1.7" fill="currentColor" stroke="rgba(60, 40, 10, 0.28)" strokeWidth="0.8" />
      <circle cx="12" cy="2" r="1.8" fill="currentColor" stroke="rgba(60, 40, 10, 0.28)" strokeWidth="0.8" />
      <circle cx="19.2" cy="4.2" r="1.7" fill="currentColor" stroke="rgba(60, 40, 10, 0.28)" strokeWidth="0.8" />
      <rect x="2.4" y="13.9" width="19.2" height="3.4" rx="1.7" fill="currentColor" />
      <circle cx="12" cy="9.2" r="1.4" fill="rgba(255, 255, 255, 0.72)" />
    </svg>
  );
}

interface LeagueBadgesProps {
  badge?: LeagueBadge | null;
  /** 명판 안처럼 좁은 자리 — 왕관과 별만 작게 */
  compact?: boolean;
  /** 리그 표처럼 옆에 이미 왕관이 있으면 별만 */
  showCrown?: boolean;
}

export function LeagueBadges({ badge, compact = false, showCrown = true }: LeagueBadgesProps) {
  if (!hasBadge(badge)) return null;
  const red = Math.min(6, badge?.red_stars ?? 0);
  const stars = Math.min(4, badge?.stars ?? 0);
  return (
    <span
      className={`taerin-badges${compact ? " is-compact" : ""}`}
      title={badgeText(badge)}
      aria-label={badgeText(badge)}
    >
      {showCrown && badge?.crown ? <CrownIcon tone={badge.crown} /> : null}
      {Array.from({ length: red }).map((_, index) => (
        <span className="taerin-badge-star is-red" key={`red-${index}`} aria-hidden="true">
          ★
        </span>
      ))}
      {Array.from({ length: stars }).map((_, index) => (
        <span className="taerin-badge-star" key={`star-${index}`} aria-hidden="true">
          ★
        </span>
      ))}
    </span>
  );
}

export default LeagueBadges;
