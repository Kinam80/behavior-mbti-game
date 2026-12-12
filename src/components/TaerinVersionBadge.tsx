/**
 * 🏷️ 화면 버전 배지 — 3D 마을·3D 내 집 위에 작은 알약으로 붙습니다.
 * 새로고침이 됐는지(브라우저 캐시에 옛 화면이 남았는지) 바로 확인할 수 있습니다.
 */

import { TAERIN_VERSION, TAERIN_VERSION_NOTE } from "../lib/taerinVersion";

export function TaerinVersionBadge({ className = "" }: { className?: string }) {
  return (
    <span
      className={`taerin-version-badge ${className}`.trim()}
      title={TAERIN_VERSION_NOTE}
      aria-label={`화면 버전 ${TAERIN_VERSION}`}
    >
      {TAERIN_VERSION}
    </span>
  );
}
