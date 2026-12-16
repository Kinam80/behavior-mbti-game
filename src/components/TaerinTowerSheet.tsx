/**
 * 🏰 v3.15.0 — `[방어 타워 강화]` 창.
 *
 * 2026-12-16 사용자 확정 사양(#20032): 마을 방어는 **방어 타워 1개 · 1~5단계**뿐입니다.
 * - 타워 근처로 걸어가거나 타워를 터치하면 이 창이 열립니다.
 * - 단계가 곧 "1분 동안 막아내는 마릿수"입니다(1단계 1마리 … 5단계 5마리).
 * - 강화 재화는 습격에서 쌓이는 **🛡️ 방어 훈장**입니다.
 */

import type { TowerProgress } from "../lib/taerinTower";
import { nextTowerSpec, towerSpec } from "../lib/taerinTower";

export interface RaidHud {
  active: boolean;
  alive: number;
  total: number;
  kills: number;
  left: number;
}

export interface TowerUpgradeCardProps {
  progress: TowerProgress;
  onUpgrade: () => void;
  /** 지금 습격 상황(있으면 창 위에 보여 줍니다) */
  raid?: RaidHud | null;
}

function LevelDots({ level }: { level: number }) {
  return (
    <span className="taerin-tower-dots" aria-label={`${level}단계 / 5단계`}>
      {[1, 2, 3, 4, 5].map((step) => (
        <i key={step} className={step <= level ? "is-on" : ""} />
      ))}
    </span>
  );
}

export function TowerUpgradeCard({ progress, onUpgrade, raid = null }: TowerUpgradeCardProps) {
  const now = towerSpec(progress.level);
  const next = nextTowerSpec(progress.level);
  const affordable = Boolean(next) && progress.medals >= (next?.costMedals ?? 0);
  return (
    <div className="taerin-tower-card">
      <div className="taerin-tower-head">
        <span className="taerin-tower-emoji" aria-hidden="true">
          {now.emoji}
        </span>
        <div className="taerin-tower-title">
          <b>
            {now.name} <small>{now.level}단계</small>
          </b>
          <em>{now.desc}</em>
        </div>
        <LevelDots level={now.level} />
      </div>

      <ul className="taerin-tower-stats">
        <li>
          <span aria-hidden="true">⚔️</span> 공격력 <b>{now.damage}</b>
        </li>
        <li>
          <span aria-hidden="true">🎯</span> 사거리 <b>{now.range}m</b>
        </li>
        <li>
          <span aria-hidden="true">⏱️</span> 발사 주기 <b>{now.interval.toFixed(1)}초</b>
        </li>
        <li>
          <span aria-hidden="true">🛡️</span> 1분 방어 <b>{now.killTarget}마리</b>
        </li>
      </ul>

      {raid?.active ? (
        <p className="taerin-tower-raid" role="status" aria-live="polite">
          🏰 습격 중 — 남은 몬스터 <b>{raid.alive}</b>/{raid.total} · 타워가 막은 <b>{raid.kills}</b>마리 ·{" "}
          <b>{raid.left}초</b>
        </p>
      ) : (
        <p className="taerin-tower-raid is-idle">
          🏰 10분마다 습격 — 몬스터 5마리가 타워 앞으로 몰려옵니다 · 1분 안에 막아요
        </p>
      )}

      {next ? (
        <div className="taerin-tower-next">
          <p>
            다음 → <b>{next.emoji} {next.name}</b> · 공격 {next.damage} · 사거리 {next.range}m ·{" "}
            {next.interval.toFixed(1)}초마다 · 1분에 <b>{next.killTarget}마리</b>
          </p>
          <p className="taerin-tower-cost">
            🛡️ 방어 훈장 <b>{next.costMedals}</b>개 필요 · 지금 <b>{progress.medals}</b>개
          </p>
        </div>
      ) : (
        <p className="taerin-tower-maxed">🌟 5단계 완성 — 1분에 5마리를 혼자 다 막아요</p>
      )}

      <button
        type="button"
        className="taerin-tower-upgrade"
        disabled={!next || !affordable}
        onClick={onUpgrade}
      >
        {!next
          ? "🌟 최고 단계예요"
          : affordable
            ? `⬆️ ${next.level}단계로 강화하기`
            : `🛡️ 방어 훈장 ${(next.costMedals - progress.medals).toLocaleString()}개 더 필요`}
      </button>

      <p className="taerin-tower-note">
        🛡️ 방어 훈장은 습격에서 타워가 막은 마릿수만큼 쌓여요 · 지금까지{" "}
        <b>{progress.kills}</b>마리 방어 · 한 번에 최고 <b>{progress.best_kills}</b>마리
      </p>
    </div>
  );
}

export interface TaerinTowerSheetProps {
  open: boolean;
  onClose: () => void;
  progress: TowerProgress;
  onUpgrade: () => void;
  raid?: RaidHud | null;
}

export function TaerinTowerSheet({ open, onClose, progress, onUpgrade, raid = null }: TaerinTowerSheetProps) {
  if (!open) return null;
  return (
    <div
      className="taerin-craft-backdrop"
      role="presentation"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="taerin-craft-sheet taerin-tower-sheet" role="dialog" aria-modal="true" aria-label="방어 타워 강화">
        <header className="taerin-craft-head">
          <div>
            <h2>🏰 방어 타워 강화</h2>
            <p>마을 방어는 이 타워 하나 — 1~5단계로 올려 습격을 막아요</p>
          </div>
          <div className="taerin-defense-head-actions">
            <button type="button" className="taerin-sheet-close" onClick={onClose} aria-label="닫기">
              닫기
            </button>
          </div>
        </header>
        <div className="taerin-craft-body">
          <TowerUpgradeCard progress={progress} onUpgrade={onUpgrade} raid={raid} />
        </div>
      </div>
    </div>
  );
}
