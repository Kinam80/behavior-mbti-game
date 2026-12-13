/**
 * 🚪 태린이 마을 — **모든 화면 공통 '나가기' 단추**(v3.5.0).
 *
 * 2026-12-13 사용자 피드백: "미니게임(mG)·테스트를 하다가 나가려면 새로고침해야 한다",
 * "화면마다 나가는 버튼 위치·모양이 달라 헷갈린다 — 맨 상단에 통일된 나가기 단추를".
 *
 * 규칙
 * - 위치는 언제나 **맨 위 왼쪽**(각 화면의 첫 줄, 또는 3D 화면의 위쪽 유리 바 첫 자리).
 * - 모양은 `.taerin-exit` 한 가지 — 흰 알약 + 굵은 글씨. 화면마다 색을 바꾸지 않습니다.
 * - 처음부터 끝까지 `← 마을로` 로 통일합니다(마을로 돌아가는 문).
 * - 진행 중인 테스트를 나가면 그 판은 버려집니다 — 확인 창 없이 바로 나갑니다(사용자 요청: 언제든 나가기).
 */

import type { MouseEvent } from "react";

export interface TaerinExitProps {
  /** 단추 글자 — 기본 `← 마을로` */
  label?: string;
  /** 이동할 주소(기본 마을) */
  href?: string;
  /** 주소 대신 할 일(진행 중인 테스트를 정리하며 나가기 등) */
  onClick?: (event: MouseEvent<HTMLAnchorElement | HTMLButtonElement>) => void;
  /** 바깥에서 여백만 더할 때 */
  className?: string;
  /** 화면 맨 위에 고정(스크롤해도 자리를 지킴) */
  floating?: boolean;
  title?: string;
  /** 🎨 편집기에서 이 단추를 따로 고를 수 있게 하는 이름 */
  editId?: string;
}

export function TaerinExit({
  label = "← 마을로",
  href = "#/taerin",
  onClick,
  className,
  floating = false,
  title,
  editId,
}: TaerinExitProps) {
  const classes = ["taerin-exit", floating ? "is-floating" : "", className ?? ""]
    .filter(Boolean)
    .join(" ");
  const aria = title ?? `${label.replace("←", "").trim()} — 이 화면에서 나가기`;
  if (onClick) {
    return (
      <button
        type="button"
        className={classes}
        onClick={onClick}
        aria-label={aria}
        title={title ?? label}
        {...(editId ? { "data-edit-id": editId } : {})}
      >
        {label}
      </button>
    );
  }
  return (
    <a className={classes} href={href} aria-label={aria} title={title ?? label} {...(editId ? { "data-edit-id": editId } : {})}>
      {label}
    </a>
  );
}
