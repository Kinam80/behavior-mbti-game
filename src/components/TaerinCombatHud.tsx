/**
 * ⚔️ 전투 HUD (v3.5.2) — 내 HP 게이지 · 떠오르는 데미지 숫자 · 기절 안내.
 *
 * 마을 습격(`TaerinWorld3D`)과 외곽 필드(`TaerinField`)가 **같은 모양**을 쓰도록 한 곳에 둡니다.
 * 위치는 화면이 정합니다(클래스 `is-world` / `is-field`).
 *
 * 2026-12-13 사용자 요청: *"자기도 HP가 있고 몬스터도 HP가 있어야 하며… 타격감도 있어야 하고"*
 */

import type { CombatProfile } from "../lib/taerinCombat";
import { hpRatio } from "../lib/taerinCombat";

export interface DamagePop {
  id: number;
  /** 화면 px (3D 자리에서 계산해 넘겨줍니다) */
  x: number;
  y: number;
  text: string;
  crit: boolean;
  /** 나도 맞았을 때는 빨강, 내가 때리면 노랑 */
  tone: "hit" | "hurt";
  /** 보스에게 준 한 방은 크게 */
  big?: boolean;
}

export function TaerinVitals({
  hp,
  maxHp,
  profile,
  faint = false,
  className = "",
}: {
  hp: number;
  maxHp: number;
  profile: CombatProfile;
  faint?: boolean;
  className?: string;
}) {
  const ratio = hpRatio(hp, maxHp);
  const tone = ratio > 0.5 ? "is-good" : ratio > 0.25 ? "is-warn" : "is-danger";
  return (
    <div
      className={`taerin-vitals ${tone}${faint ? " is-faint" : ""}${className ? ` ${className}` : ""}`}
      role="status"
      aria-label={`내 HP ${Math.round(hp)} / ${maxHp} · 공격 ${profile.attack} · 갑옷 ${profile.armorName}`}
    >
      <span className="taerin-vitals-heart" aria-hidden="true">
        {faint ? "💫" : "❤️"}
      </span>
      <span className="taerin-vitals-bar" aria-hidden="true">
        <i style={{ width: `${Math.round(ratio * 100)}%` }} />
      </span>
      <b>
        {Math.max(0, Math.round(hp))}
        <em>/{maxHp}</em>
      </b>
      <span className="taerin-vitals-gear" aria-hidden="true">
        ⚔️{profile.attack}
        <i>🛡️{profile.armorName === "맨몸" ? "-" : profile.guard}
        </i>
      </span>
    </div>
  );
}

/** 떠오르는 `-28` · `💥 -42` — 0.9초 동안 위로 뜨며 사라집니다. */
export function TaerinDamagePops({ pops, className = "" }: { pops: DamagePop[]; className?: string }) {
  return (
    <div className={`taerin-pops${className ? ` ${className}` : ""}`} aria-hidden="true">
      {pops.map((pop) => (
        <span
          key={pop.id}
          className={`taerin-pop is-${pop.tone}${pop.crit ? " is-crit" : ""}${pop.big ? " is-big" : ""}`}
          style={{ left: `${Math.round(pop.x)}px`, top: `${Math.round(pop.y)}px` }}
        >
          {pop.text}
        </span>
      ))}
    </div>
  );
}

/** 💫 기절 — 잠시 뒤 문 앞에서 일어납니다(게임 오버로 갇히지 않게). */
export function TaerinFaint({ show, where }: { show: boolean; where: string }) {
  if (!show) return null;
  return (
    <div className="taerin-faint" role="status">
      <span aria-hidden="true">💫</span>
      <b>기절했어요!</b>
      <em>{where}에서 잠시 뒤 일어나요 · HP가 회복됩니다</em>
    </div>
  );
}
