/**
 * 🏰 v3.12.0 — **파티 던전 방**의 화면 조각들.
 *
 *  - `TaerinBossList`  : 1~10번 보스 목록(HP·공격·드롭·처치 횟수) + 그 방으로 이동
 *  - `TaerinDropCard`  : 보스를 잡은 뒤 **무기 / 방어구 / 꽝** 결과 모달
 *  - `TaerinDungeonBag`: 던전 보관함(장착) + **중복 합성(+1~+50 · 성공·실패·파괴 확률)**
 *
 * 3D·전투는 `TaerinField`(room="dungeon")가 맡고, 이 파일은 그 위에 얹히는 창만 그립니다.
 */

import { useMemo, useState } from "react";
import {
  DUNGEON_MAX_LEVEL,
  gearById,
  gearTitle,
  itemById,
  mergeItem,
  mergeMaterial,
  mergeOdds,
  oddsText,
  stacksOf,
  type DungeonGear,
  type DungeonInventory,
  type DungeonItem,
  type MergeOutcome,
  type MergeResult,
} from "../lib/taerinDungeon";

/* ------------------------------------------------------------------ *\
 * 1~10번 보스 목록
\* ------------------------------------------------------------------ */

export interface BossRow {
  no: number;
  id: string;
  name: string;
  emoji: string;
  hp: number;
  maxHp: number;
  damage: number;
  readyIn: number;
  kills: number;
  weapon: DungeonGear | null;
  armor: DungeonGear | null;
}

export function TaerinBossList({
  open,
  bosses,
  onClose,
  onGo,
}: {
  open: boolean;
  bosses: BossRow[];
  onClose: () => void;
  onGo: (no: number) => void;
}) {
  if (!open) return null;
  const cleared = bosses.filter((boss) => boss.kills > 0).length;
  return (
    <div className="taerin-craft-backdrop" role="presentation" onClick={onClose}>
      <div
        className="taerin-dungeon-modal taerin-boss-list"
        role="dialog"
        aria-modal="true"
        aria-label="파티 던전 보스 목록"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="taerin-dungeon-head">
          <h2>🏰 파티 던전 · 보스 10</h2>
          <button type="button" onClick={onClose} aria-label="닫기">
            ✕
          </button>
        </div>
        <p className="taerin-dungeon-note">
          1번이 가장 약하고 10번이 가장 강해요. 처치한 보스는 <b>{cleared}/10</b> — 잡은 자리에서 다시 도전할 수 있어요.
        </p>
        <ul className="taerin-boss-rows">
          {bosses.map((boss) => {
            const down = boss.hp <= 0;
            return (
              <li key={boss.id} className={down ? "is-down" : ""} data-boss-no={boss.no}>
                <span className="taerin-boss-no" aria-hidden="true">
                  {boss.no}
                </span>
                <span className="taerin-boss-emoji" aria-hidden="true">
                  {boss.emoji}
                </span>
                <div className="taerin-boss-text">
                  <b>{boss.name}</b>
                  <em>
                    HP {boss.maxHp} · 공격 {boss.damage} · 처치 {boss.kills}회
                  </em>
                  <small>
                    {boss.weapon ? `${boss.weapon.emoji} ${boss.weapon.name}` : "무기"} ·{" "}
                    {boss.armor ? `${boss.armor.emoji} ${boss.armor.name}` : "방어구"}
                  </small>
                </div>
                <button
                  type="button"
                  className="taerin-boss-go"
                  onClick={() => onGo(boss.no)}
                  disabled={down}
                  aria-label={`${boss.no}번 보스에게 이동`}
                >
                  {down ? `${boss.readyIn}초` : "이동"}
                </button>
              </li>
            );
          })}
        </ul>
        <button type="button" className="taerin-sheet-close" onClick={onClose}>
          닫기
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ *\
 * 드롭 결과 — 무기 / 방어구 / 꽝
\* ------------------------------------------------------------------ */

export interface DropCardInfo {
  bossNo: number;
  bossName: string;
  outcome: "weapon" | "armor" | "none";
  gear: DungeonGear | null;
  message: string;
}

export function TaerinDropCard({
  info,
  onClose,
  onOpenBag,
  onAgain,
}: {
  info: DropCardInfo | null;
  onClose: () => void;
  onOpenBag: () => void;
  onAgain: () => void;
}) {
  if (!info) return null;
  const none = info.outcome === "none" || !info.gear;
  return (
    <div className="taerin-craft-backdrop is-dungeon-drop" role="presentation" onClick={onClose}>
      <div
        className={`taerin-drop-card${none ? " is-none" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label="던전 드롭 결과"
        data-drop={info.outcome}
        onClick={(event) => event.stopPropagation()}
      >
        <span className="taerin-drop-boss">
          {info.bossNo}번 · {info.bossName} 처치!
        </span>
        {none ? (
          <>
            <span className="taerin-drop-art is-none" aria-hidden="true">
              💨
            </span>
            <b className="taerin-drop-name">꽝…</b>
            <p className="taerin-drop-message">{info.message}</p>
          </>
        ) : (
          <>
            <span
              className="taerin-drop-art"
              aria-hidden="true"
              style={{ background: `radial-gradient(circle at 50% 45%, ${info.gear!.glow}, transparent 68%)` }}
            >
              {info.gear!.emoji}
            </span>
            <b className="taerin-drop-name" style={{ color: info.gear!.color }}>
              {info.gear!.name}
            </b>
            <em className="taerin-drop-kind">
              {info.gear!.kind === "weapon" ? `무기 · 공격 +${info.gear!.power}` : `방어구 · 방어 +${info.gear!.power}`} ·{" "}
              {info.gear!.grade}
            </em>
            <p className="taerin-drop-message">{info.gear!.desc}</p>
          </>
        )}
        <div className="taerin-drop-actions">
          <button type="button" className="is-ghost" onClick={onClose}>
            계속 싸우기
          </button>
          {!none ? (
            <button type="button" className="is-main" onClick={onOpenBag}>
              🎒 보관함 · 합성
            </button>
          ) : (
            <button type="button" className="is-main" onClick={onAgain}>
              🔁 다시 도전
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ *\
 * 던전 보관함 + 중복 합성
\* ------------------------------------------------------------------ */

const OUTCOME_TEXT: Record<MergeOutcome, string> = {
  success: "성공",
  "fail-keep": "실패 · 유지",
  "fail-drop": "실패 · 하락",
  destroy: "파괴",
  maxed: "최고 단계",
  "no-material": "재료 부족",
};

export function TaerinDungeonBag({
  open,
  inventory,
  onClose,
  onChange,
  onToast,
  onMergeResult,
}: {
  open: boolean;
  inventory: DungeonInventory;
  onClose: () => void;
  onChange: (next: DungeonInventory) => void;
  onToast: (text: string) => void;
  /** 합성 결과를 마을 기록(`taerinRoomLog`)에도 남기게 합니다. */
  onMergeResult?: (result: MergeResult) => void;
}) {
  const [tab, setTab] = useState<"merge" | "bag">("merge");
  const [picked, setPicked] = useState<string | null>(null);
  const [last, setLast] = useState<MergeResult | null>(null);
  const stacks = useMemo(() => stacksOf(inventory), [inventory]);
  const selected = picked ? itemById(inventory, picked) : null;
  const selectedGear = selected ? gearById(selected.baseId) ?? null : null;
  const material = selected ? mergeMaterial(inventory, selected.uid) : null;
  const odds = selected ? mergeOdds(selected.level) : mergeOdds(0);

  if (!open) return null;

  const select = (item: DungeonItem) => {
    setPicked(item.uid);
    setLast(null);
  };

  const runMerge = () => {
    if (!selected) {
      onToast("먼저 강화할 장비를 골라 주세요");
      return;
    }
    const result = mergeItem(inventory, selected.uid);
    setLast(result);
    onMergeResult?.(result);
    if (result.outcome === "success" || result.outcome === "fail-keep" || result.outcome === "fail-drop") {
      onChange(result.inventory);
    } else if (result.outcome === "destroy") {
      onChange(result.inventory);
      setPicked(null);
    }
    onToast(result.message);
  };

  const equip = (item: DungeonItem) => {
    onChange({
      ...inventory,
      equippedWeapon: item.kind === "weapon" ? item.uid : inventory.equippedWeapon,
      equippedArmor: item.kind === "armor" ? item.uid : inventory.equippedArmor,
    });
    onToast(`🧷 ${gearTitle(item.baseId, item.level)} 장착 — 던전에서 더 세집니다`);
  };

  return (
    <div className="taerin-craft-backdrop" role="presentation" onClick={onClose}>
      <div
        className="taerin-craft-sheet taerin-dungeon-bag"
        role="dialog"
        aria-modal="true"
        aria-label="던전 보관함"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="taerin-dungeon-head">
          <h2>🎒 던전 보관함</h2>
          <button type="button" onClick={onClose} aria-label="닫기">
            ✕
          </button>
        </div>
        <div className="taerin-dungeon-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "merge"}
            className={tab === "merge" ? "is-on" : ""}
            onClick={() => setTab("merge")}
          >
            ⚒️ 중복 합성
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "bag"}
            className={tab === "bag" ? "is-on" : ""}
            onClick={() => setTab("bag")}
          >
            🎒 장비 {inventory.items.length}
          </button>
        </div>

        <div className="taerin-dungeon-body">
          {tab === "merge" ? (
            <>
              <p className="taerin-dungeon-note">
                같은 무기·같은 단계 1개를 재료로 <b>+{DUNGEON_MAX_LEVEL}</b>까지 올립니다. 단계가 높을수록 성공은 줄고,
                <b> 실패(유지·하락)</b>·<b>파괴(소실)</b>는 커져요.
              </p>
              {stacks.length === 0 ? (
                <p className="taerin-dungeon-empty">아직 던전 장비가 없어요 — 보스를 잡아 보세요!</p>
              ) : (
                <ul className="taerin-dungeon-stacks">
                  {stacks.map((row) => (
                    <li key={`${row.baseId}:${row.level}`}>
                      <button
                        type="button"
                        className={`taerin-gear-row${selected?.baseId === row.baseId && selected?.level === row.level ? " is-on" : ""}`}
                        onClick={() => select(row.items[0])}
                        data-gear={row.baseId}
                        data-level={row.level}
                      >
                        <span className="taerin-gear-emoji" style={{ color: row.gear?.color }} aria-hidden="true">
                          {row.gear?.emoji ?? "❔"}
                        </span>
                        <span className="taerin-gear-text">
                          <b>{gearTitle(row.baseId, row.level)}</b>
                          <em>
                            {row.kind === "weapon"
                              ? `공격 +${(row.gear?.power ?? 0) + row.level}`
                              : `방어 +${(row.gear?.power ?? 0) + Math.floor(row.level / 2)}`}{" "}
                            · {row.gear?.grade}
                          </em>
                        </span>
                        <span className={`taerin-gear-count${row.count > 1 ? " is-many" : ""}`}>×{row.count}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {selected && selectedGear ? (
                <div className="taerin-merge-panel" data-target={selected.baseId} data-level={selected.level}>
                  <div className="taerin-merge-target">
                    <span style={{ color: selectedGear.color }} aria-hidden="true">
                      {selectedGear.emoji}
                    </span>
                    <b>{gearTitle(selected.baseId, selected.level)}</b>
                    <em>
                      {selected.level} / {DUNGEON_MAX_LEVEL}
                    </em>
                  </div>
                  <div className="taerin-merge-bar is-level">
                    <i style={{ width: `${Math.round((selected.level / DUNGEON_MAX_LEVEL) * 100)}%` }} />
                  </div>
                  <div className="taerin-merge-odds">
                    <div className="is-success">
                      <span>성공</span>
                      <i style={{ width: `${odds.success * 100}%` }} />
                      <em>{oddsText(odds.success)}</em>
                    </div>
                    <div className="is-fail">
                      <span>실패</span>
                      <i style={{ width: `${odds.fail * 100}%` }} />
                      <em>{oddsText(odds.fail)}</em>
                    </div>
                    <div className="is-destroy">
                      <span>파괴</span>
                      <i style={{ width: `${odds.destroy * 100}%` }} />
                      <em>{oddsText(odds.destroy)}</em>
                    </div>
                  </div>
                  <p className="taerin-merge-material">
                    재료 — 같은 {selectedGear.name} {selected.level > 0 ? `+${selected.level} ` : ""}
                    <b>{(material?.count ?? 0)}개</b> 보유
                  </p>
                  <button
                    type="button"
                    className="taerin-merge-run"
                    onClick={runMerge}
                    disabled={!material || material.count < 1 || selected.level >= DUNGEON_MAX_LEVEL}
                  >
                    {selected.level >= DUNGEON_MAX_LEVEL ? "최고 단계" : "⚒️ 합성하기"}
                  </button>
                  {last ? (
                    <p className={`taerin-merge-result is-${last.outcome}`} role="status">
                      {last.message}
                      {last.outcome.startsWith("fail") || last.outcome === "destroy" ? (
                        <small> · {OUTCOME_TEXT[last.outcome]}</small>
                      ) : null}
                    </p>
                  ) : null}
                </div>
              ) : (
                <p className="taerin-dungeon-empty">목록에서 강화할 장비를 골라 주세요.</p>
              )}
            </>
          ) : (
            <>
              <p className="taerin-dungeon-note">
                장착한 무기·방어구는 <b>던전 안에서</b> 공격·방어에 그대로 더해집니다. 처음 얻은 장비는 자동으로 장착돼요.
              </p>
              {inventory.items.length === 0 ? (
                <p className="taerin-dungeon-empty">아직 장비가 없어요 — 보스를 잡아 보세요!</p>
              ) : (
                <ul className="taerin-dungeon-items">
                  {inventory.items
                    .slice()
                    .sort((a, b) => (gearById(b.baseId)?.tier ?? 0) - (gearById(a.baseId)?.tier ?? 0) || b.level - a.level)
                    .map((item) => {
                      const gear = gearById(item.baseId);
                      const on =
                        (item.kind === "weapon" && inventory.equippedWeapon === item.uid) ||
                        (item.kind === "armor" && inventory.equippedArmor === item.uid);
                      return (
                        <li key={item.uid}>
                          <span className="taerin-gear-emoji" style={{ color: gear?.color }} aria-hidden="true">
                            {gear?.emoji ?? "❔"}
                          </span>
                          <span className="taerin-gear-text">
                            <b>{gearTitle(item.baseId, item.level)}</b>
                            <em>
                              {item.kind === "weapon"
                                ? `공격 +${(gear?.power ?? 0) + item.level}`
                                : `방어 +${(gear?.power ?? 0) + Math.floor(item.level / 2)}`}{" "}
                              · {gear?.grade}
                            </em>
                          </span>
                          <button
                            type="button"
                            className={`taerin-gear-equip${on ? " is-on" : ""}`}
                            onClick={() => equip(item)}
                            disabled={on}
                          >
                            {on ? "장착 중" : "장착"}
                          </button>
                        </li>
                      );
                    })}
                </ul>
              )}
            </>
          )}
        </div>
        <button type="button" className="taerin-sheet-close" onClick={onClose}>
          닫기
        </button>
      </div>
    </div>
  );
}
