/**
 * 🏰 v3.14.0 — **파티 던전 방**의 화면 조각들.
 *
 *  - `TaerinBossList`  : 1~20번 보스 목록(HP·공격·드롭·처치 횟수) + 그 방으로 이동
 *  - `TaerinDropCard`  : 보스를 잡은 뒤 **무기 / 방어구·장신구 / 꽝** 결과 모달
 *  - `TaerinDungeonBag`: **9부위 장비창**(무기·상의·하의·장갑·신발·반지·팔찌·목걸이·귀걸이)
 *    + 세트 진행(2/9 · 5/9 · 9/9) + 중복 합성(+1~+50 · 성공·실패·파괴 확률)
 *
 * 3D·전투는 `TaerinField`(room="dungeon")가 맡고, 이 파일은 그 위에 얹히는 창만 그립니다.
 */

import { useMemo, useState } from "react";
import {
  DUNGEON_MAX_LEVEL,
  GEAR_SLOTS,
  SLOT_META,
  allSets,
  dungeonPower,
  gearById,
  gearStats,
  gearTitle,
  itemById,
  itemSlot,
  mergeItem,
  mergeOdds,
  oddsText,
  setProgress,
  setStageLines,
  stacksOf,
  statText,
  type DungeonGear,
  type DungeonInventory,
  type DungeonItem,
  type GearSlot,
  type MergeOutcome,
  type StackRow,
  type MergeResult,
} from "../lib/taerinDungeon";
import { TaerinRelicPanel } from "./TaerinRelicPanel";

/* ------------------------------------------------------------------ *\
 * 1~20번 보스 목록
\* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ *
 * ⚔️ v3.15.1 — 9부위 장비 한눈에 (내 캐릭터 · 내 아바타 화면이 함께 씁니다)
 *
 * 2026-12-17 사용자 제보(사진 `6878`): "내 캐릭터" 아래에 **옛 마을 장비**(강철 대검·번개 검·
 * 수호자 갑옷·별빛 망토, ★ 교환소 안내)가 남아 있었습니다. v3.15.0 에서 마을 장비는 없어졌으니
 * 이제는 **사냥터·파티 던전에서 얻은 9부위 장비**만 보여 줍니다(읽기 전용, 바꾸는 곳은 던전 보관함).
 * ------------------------------------------------------------------ */

export function TaerinGearSummary({ inventory }: { inventory: DungeonInventory }) {
  const sets = useMemo(() => setProgress(inventory), [inventory]);
  const power = useMemo(() => dungeonPower(inventory), [inventory]);
  const rows = useMemo(
    () =>
      GEAR_SLOTS.map((slot) => {
        const item = itemById(inventory, inventory.equipped?.[slot] ?? null);
        const gear = item ? gearById(item.baseId) : null;
        return { slot, item, gear, stats: item ? gearStats(gear, item.level) : null };
      }),
    [inventory],
  );

  return (
    <section className="taerin-gear-summary" aria-label="사냥터·던전 장비 9부위">
      <div className="taerin-gear-total">
        <b>⚔️ 장비 9부위</b>
        <em>
          {power.worn}/9 착용 · 공격 +{power.attack} · 방어 +{power.guard}
          {power.hpBonus > 0 ? ` · HP +${power.hpBonus}` : ""}
          {power.setAttack || power.setGuard ? " (세트 포함)" : ""}
        </em>
      </div>

      <div className="taerin-slot-grid" role="group" aria-label="9부위 장착">
        {rows.map(({ slot, item, gear, stats }) => (
          <div
            key={slot}
            className={`taerin-slot-chip is-static${item ? " has-gear" : ""}`}
            data-slot={slot}
            data-gear={gear?.id ?? ""}
            aria-label={`${SLOT_META[slot].label} ${item ? gearTitle(item.baseId, item.level) : "미장착"}`}
          >
            <span className="taerin-slot-emoji" style={{ color: gear?.color ?? undefined }} aria-hidden="true">
              {gear?.emoji ?? SLOT_META[slot].emoji}
            </span>
            <span className="taerin-slot-text">
              <b>{SLOT_META[slot].short}</b>
              <em>
                {item
                  ? `${item.level > 0 ? `+${item.level} ` : ""}${
                      stats && stats.attack > 0 ? `공${stats.attack}` : ""
                    }${stats && stats.attack > 0 && stats.guard > 0 ? "/" : ""}${
                      stats && stats.guard > 0 ? `방${stats.guard}` : ""
                    }`
                  : "미장착"}
              </em>
            </span>
          </div>
        ))}
      </div>

      {sets.length > 0 ? (
        <div className="taerin-set-strip">
          {sets.map((row) => (
            <div
              key={row.id}
              className={`taerin-set-row${row.id === "mythic_warlord" && row.worn >= row.total ? " is-full" : ""}`}
              data-set={row.id}
              data-worn={row.worn}
            >
              <div className="taerin-set-head">
                <b style={{ color: row.color }}>
                  {row.emoji} {row.name}
                </b>
                <em>
                  {row.worn}/{row.total}
                </em>
              </div>
              <div className="taerin-set-bar">
                <i style={{ width: `${(row.worn / row.total) * 100}%`, background: row.color }} />
              </div>
              <p className="taerin-set-stages">
                {row.active.map((stage) => (
                  <span key={stage.need} className="is-on">
                    {stage.text}
                  </span>
                ))}
                {row.next ? (
                  <span className="is-next">
                    {row.next.need}부위에 {row.next.text.split("—")[1]?.trim() ?? "효과"}
                  </span>
                ) : null}
              </p>
            </div>
          ))}
        </div>
      ) : null}

      <p className="taerin-gear-note">
        {power.worn === 0
          ? "아직 장비가 없어요 — 🏹 사냥터 방·파티 던전에서 보스를 잡으면 9부위 장비가 나와요."
          : "9부위를 모으면 세트 효과가 켜져요. 최상위 [신화 전장 세트] 9/9 는 파티원 전원 공격력 ×2!"}
      </p>
      <p className="taerin-gear-note">
        바꾸는 곳은 🏰 파티 던전 방의 <b>🎒 던전 보관함</b> 이에요. 마을에서는 장비를 쓰지 않아요.
      </p>
    </section>
  );
}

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
  /** 드롭 요약 한 줄(무기 · 대표 방어구 외 N종) */
  summary?: string;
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
  const total = bosses.length;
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
          <h2>🏰 파티 던전 · 보스 {total}</h2>
          <button type="button" onClick={onClose} aria-label="닫기">
            ✕
          </button>
        </div>
        <p className="taerin-dungeon-note">
          1번이 가장 약하고 {total}번이 가장 강해요. 처치한 보스는 <b>{cleared}/{total}</b> — 잡은 자리에서 다시 도전할 수
          있어요.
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
                    {boss.summary ??
                      `${boss.weapon ? `${boss.weapon.emoji} ${boss.weapon.name}` : "무기"} · ${
                        boss.armor ? `${boss.armor.emoji} ${boss.armor.name}` : "방어구"
                      }`}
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
 * 드롭 결과 — 무기 / 방어구·장신구 / 꽝
\* ------------------------------------------------------------------ */

export interface DropCardInfo {
  bossNo: number;
  bossName: string;
  outcome: "weapon" | "armor" | "none";
  gear: DungeonGear | null;
  message: string;
}

/** 드롭 카드의 스탯 한 줄 — `공격 +70` / `방어 +40 · HP +480` */
function gearStatLine(gear: DungeonGear): string {
  const stats = gearStats(gear, 0);
  const parts: string[] = [];
  if (stats.attack > 0) parts.push(`공격 +${stats.attack}`);
  if (stats.guard > 0) parts.push(`방어 +${stats.guard}`);
  if (stats.hpBonus > 0) parts.push(`HP +${stats.hpBonus}`);
  return parts.join(" · ");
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
  const meta = info.gear ? SLOT_META[info.gear.slot] : null;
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
              {meta?.group} · {meta?.label} · {gearStatLine(info.gear!)}
            </em>
            <p className="taerin-drop-message">{info.gear!.desc}</p>
            {info.gear!.setName ? (
              <em className="taerin-drop-set" style={{ color: info.gear!.glow }}>
                {info.gear!.setName} 파츠
              </em>
            ) : null}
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
 * 던전 보관함 — 9부위 · 세트 · 중복 합성
\* ------------------------------------------------------------------ */

const OUTCOME_TEXT: Record<MergeOutcome, string> = {  success: "성공",
  "fail-keep": "실패 · 유지",
  "fail-drop": "실패 · 하락",
  destroy: "파괴",
  maxed: "최고 단계",
  "no-material": "재료 부족",
};

/** 부위 한 칸 — 지금 장착한 장비 */
function SlotChip({
  slot,
  inventory,
  active,
  onClick,
}: {
  slot: GearSlot;
  inventory: DungeonInventory;
  active: boolean;
  onClick: () => void;
}) {
  const meta = SLOT_META[slot];
  const uid = inventory.equipped?.[slot] ?? null;
  const item = itemById(inventory, uid);
  const gear = item ? gearById(item.baseId) : null;
  const stats = item ? gearStats(gear, item.level) : null;
  return (
    <button
      type="button"
      className={`taerin-slot-chip${active ? " is-on" : ""}${item ? " has-gear" : ""}`}
      onClick={onClick}
      data-slot={slot}
      data-gear={gear?.id ?? ""}
      aria-label={`${meta.label} ${item ? gearTitle(item.baseId, item.level) : "비어 있음"}`}
    >
      <span className="taerin-slot-emoji" style={{ color: gear?.color ?? undefined }} aria-hidden="true">
        {gear?.emoji ?? meta.emoji}
      </span>
      <span className="taerin-slot-text">
        <b>{meta.short}</b>
        <em>
          {item
            ? `${item.level > 0 ? `+${item.level} ` : ""}${stats && stats.attack > 0 ? `공${stats.attack}` : ""}${
                stats && stats.attack > 0 && stats.guard > 0 ? "/" : ""
              }${stats && stats.guard > 0 ? `방${stats.guard}` : ""}`
            : "비어 있음"}
        </em>
      </span>
    </button>
  );
}

/**
 * 🎒 v3.17.1 — 던전 장비창 **탭 재정비**(2026-12-18 제보 사진 `6953`·`6954` + 사용자 확정).
 *
 * 예전에는 세트 4장이 창 절반을 차지하고 `전체 세트 보기` 를 펼치면 아래가 잘렸습니다.
 * 이제 상단 탭 3장으로 나눠 **한 번에 한 화면**만 보여 줍니다:
 *  - `🎒 9부위 장비`(기본) : 부위 칸 → 그 부위 보유 목록 → **그 자리에서** [장착]·[⬆️ 강화]
 *  - `🎯 세트 효과`        : 활성 세트 + 전체 세트 도감(7종)
 *  - `🪬 유물 · 보유 효과`  : 유물 도감과 네 출처 보너스 합계
 *
 * 강화(합성)는 같은 장비가 2개 이상이면 목록에서 바로 누릅니다 — 합성 창을 따로 찾아다니지 않습니다.
 * 이미 위 등급을 가지고 있으면 아래 등급은 접어 두어(보유 효과로만 적용) 착용 목록을 깔끔하게 유지합니다.
 */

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
  const [tab, setTab] = useState<"gear" | "sets" | "relic">("gear");
  const [slot, setSlot] = useState<GearSlot>("weapon");
  const [last, setLast] = useState<MergeResult | null>(null);
  const stacks = useMemo(() => stacksOf(inventory, slot), [inventory, slot]);
  const power = useMemo(() => dungeonPower(inventory), [inventory]);
  const sets = useMemo(() => setProgress(inventory), [inventory]);
  const everySet = useMemo(() => allSets(inventory), [inventory]);
  const worn = GEAR_SLOTS.filter((entry) => inventory.equipped?.[entry]).length;

  if (!open) return null;

  const equip = (item: DungeonItem) => {
    const target = itemSlot(item);
    onChange({ ...inventory, equipped: { ...inventory.equipped, [target]: item.uid } });
    onToast(`🧷 ${SLOT_META[target].label} — ${gearTitle(item.baseId, item.level)} 장착`);
  };

  /** ⬆️ 그 자리에서 강화(합성) — 장착 중인 하나를 대상으로 삼아 착용 장비가 직접 강화됩니다. */
  const runMerge = (row: StackRow) => {
    const equippedUid = inventory.equipped?.[row.slot] ?? null;
    const target = row.items.find((item) => item.uid === equippedUid) ?? row.items[0];
    if (!target) return;
    const result = mergeItem(inventory, target.uid);
    setLast(result);
    onMergeResult?.(result);
    if (result.outcome !== "no-material" && result.outcome !== "maxed") {
      onChange(result.inventory);
    }
    onToast(result.message);
  };

  /** 착용 중인 것을 맨 위로 — 나머지는 등급·강화 순(`stacksOf` 정렬) 그대로 */
  const equippedUid = inventory.equipped?.[slot] ?? null;
  const ordered = [...stacks].sort((a, b) => {
    const ae = a.items.some((item) => item.uid === equippedUid) ? 0 : 1;
    const be = b.items.some((item) => item.uid === equippedUid) ? 0 : 1;
    return ae - be;
  });
  /* 🧹 v3.17.1 — 이 부위에서 가장 높은 등급이 있으면 그 아래 등급은 접어 둡니다(보유 효과로만 적용).
     단, **지금 착용 중인 것**은 세트를 위해 일부러 낮은 등급을 낀 경우일 수 있으므로 늘 펼칩니다. */
  const bestTier = ordered.reduce((top, row) => Math.max(top, row.gear?.tier ?? 0), 0);
  const topRows = ordered.filter((row) => (row.gear?.tier ?? 0) >= bestTier || row.items.some((item) => item.uid === equippedUid));
  const lowRows = ordered.filter((row) => !topRows.includes(row));

  const renderRow = (row: StackRow) => {
    const item = row.items[0];
    const on = inventory.equipped?.[row.slot] === item.uid;
    const canMerge = row.count >= 2 && row.level < DUNGEON_MAX_LEVEL;
    const odds = mergeOdds(row.level);
    return (
      <li key={`${row.baseId}:${row.level}`} data-gear={row.baseId} data-level={row.level}>
        <span className="taerin-gear-emoji" style={{ color: row.gear?.color }} aria-hidden="true">
          {row.gear?.emoji ?? "❔"}
        </span>
        <span className="taerin-gear-text">
          <b>{gearTitle(row.baseId, row.level)}</b>
          <em>
            {statText(item)} · {row.gear?.grade}
            {row.gear?.setName ? ` · ${row.gear.setName}` : ""}
          </em>
        </span>
        {row.count > 1 ? <span className="taerin-gear-count is-many">×{row.count}</span> : null}
        <span className="taerin-gear-actions">
          {canMerge ? (
            <button
              type="button"
              className="taerin-gear-merge"
              onClick={() => runMerge(row)}
              aria-label={`${gearTitle(row.baseId, row.level)} 강화(합성) — 성공 ${oddsText(odds.success)} · 실패 ${oddsText(odds.fail)} · 파괴 ${oddsText(odds.destroy)}`}
              title={`같은 장비 ×${row.count} — 성공 ${oddsText(odds.success)} · 실패 ${oddsText(odds.fail)} · 파괴 ${oddsText(odds.destroy)}`}
            >
              ⬆️
            </button>
          ) : null}
          <button
            type="button"
            className={`taerin-gear-equip${on ? " is-on" : ""}`}
            onClick={() => equip(item)}
            disabled={on}
          >
            {on ? "장착 중" : "장착"}
          </button>
        </span>
      </li>
    );
  };

  return (
    <div className="taerin-craft-backdrop" role="presentation" onClick={onClose}>
      <div
        className="taerin-craft-sheet taerin-dungeon-bag"
        role="dialog"
        aria-modal="true"
        aria-label="던전 보관함"
        data-worn={worn}
        data-bag-tab={tab}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="taerin-dungeon-head">
          <h2>🎒 던전 장비 · 9부위</h2>
          <button type="button" onClick={onClose} aria-label="닫기">
            ✕
          </button>
        </div>

        {/* 🆕 v3.17.1 — 상단 탭 3장: 한 번에 한 화면(세트·유물은 각자 탭에서) */}
        <div className="taerin-dungeon-tabs" role="tablist" aria-label="던전 장비창 탭">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "gear"}
            className={tab === "gear" ? "is-on" : ""}
            onClick={() => setTab("gear")}
          >
            🎒 9부위 장비
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "sets"}
            className={tab === "sets" ? "is-on" : ""}
            onClick={() => setTab("sets")}
          >
            🎯 세트 효과
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "relic"}
            className={tab === "relic" ? "is-on" : ""}
            onClick={() => setTab("relic")}
          >
            🪬 유물 · 보유 효과
          </button>
        </div>

        <div className="taerin-dungeon-body">
          {tab === "gear" ? (
            <>
              <p className="taerin-dungeon-note" data-power-line>
                착용 <b>{power.worn}/9</b> · 공격 +{power.attack} · 방어 +{power.guard}
                {power.hpBonus > 0 ? ` · HP +${power.hpBonus}` : ""}
                {power.setAttack || power.setGuard ? " (세트 포함)" : ""}
              </p>

              {/* 9부위 장착 칸 — 누르면 그 부위 보유 목록이 바로 아래에 */}
              <div className="taerin-slot-grid" role="group" aria-label="9부위 장착">
                {GEAR_SLOTS.map((entry) => (
                  <SlotChip
                    key={entry}
                    slot={entry}
                    inventory={inventory}
                    active={slot === entry}
                    onClick={() => setSlot(entry)}
                  />
                ))}
              </div>

              <p className="taerin-dungeon-note">
                <b>{SLOT_META[slot].label}</b> 보유 목록이에요. 같은 장비가 2개 이상이면 <b>⚒️ 중복 합성</b>으로
                다음 등급(+{DUNGEON_MAX_LEVEL}까지) — <b>[⬆️]</b> 를 눌러 그 자리에서 바로 강화됩니다
                (성공·실패·파괴 확률은 버튼을 길게 눌러 확인).
              </p>

              {ordered.length === 0 ? (
                <p className="taerin-dungeon-empty">
                  {SLOT_META[slot].label} 장비가 없어요 — 보스를 잡아 보세요!
                </p>
              ) : (
                <>
                  <ul className="taerin-dungeon-items">{topRows.map(renderRow)}</ul>
                  {lowRows.length > 0 ? (
                    <details className="taerin-gear-low" data-low={lowRows.length}>
                      <summary>
                        ⬇️ 낮은 등급 {lowRows.length}종 — 보유 효과로만 적용(정리됨)
                      </summary>
                      <ul className="taerin-dungeon-items">{lowRows.map(renderRow)}</ul>
                    </details>
                  ) : null}
                  {last ? (
                    <p className={`taerin-merge-result is-${last.outcome}`} role="status">
                      {last.message}
                      {last.outcome.startsWith("fail") || last.outcome === "destroy" ? (
                        <small> · {OUTCOME_TEXT[last.outcome]}</small>
                      ) : null}
                    </p>
                  ) : null}
                </>
              )}
            </>
          ) : tab === "sets" ? (
            <>
              {/* 👑 세트 진행 — 활성 세트만 카드로(예전 절반을 차지하던 자리 → 탭 안으로) */}
              {sets.length > 0 ? (
                <div className="taerin-set-strip" data-set-count={sets[0]?.worn ?? 0}>
                  {sets.map((row) => (
                    <div
                      key={row.id}
                      className={`taerin-set-row${row.id === "mythic_warlord" && row.worn >= row.total ? " is-full" : ""}`}
                      data-set={row.id}
                      data-worn={row.worn}
                    >
                      <div className="taerin-set-head">
                        <b style={{ color: row.color }}>
                          {row.emoji} {row.name}
                        </b>
                        <em>
                          {row.worn}/{row.total}
                        </em>
                      </div>
                      <div className="taerin-set-bar">
                        <i style={{ width: `${(row.worn / row.total) * 100}%`, background: row.color }} />
                      </div>
                      <p className="taerin-set-stages">
                        {row.active.map((stage) => (
                          <span key={stage.need} className="is-on">
                            {stage.text}
                          </span>
                        ))}
                        {row.next ? (
                          <span className="is-next">
                            {row.next.need}부위에 {row.next.text.split("—")[1]?.trim() ?? "효과"}
                          </span>
                        ) : null}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="taerin-dungeon-note">
                  아직 착용한 세트가 없어요. 9부위를 같은 세트로 모으면 효과가 켜집니다 — 아래 도감에서 구성을
                  확인하세요.
                </p>
              )}

              {/* 🆕 v3.17.0 — **전체 세트 도감** — 수호자·심연·심연 파편·균열·성운·종말·신화 */}
              <details className="taerin-set-book" data-set-book={everySet.length}>
                <summary>📚 전체 세트 보기 — {everySet.length}종</summary>
                <ul className="taerin-set-book-list">
                  {everySet.map((row) => (
                    <li key={row.id} data-set={row.id} className={row.worn > 0 ? "is-worn" : ""}>
                      <div className="taerin-set-book-head">
                        <b style={{ color: row.color }}>
                          {row.emoji} {row.name}
                        </b>
                        <em>
                          {row.worn}/{row.total}
                        </em>
                      </div>
                      <p>{setStageLines(row.id).join(" · ")}</p>
                    </li>
                  ))}
                </ul>
                <p className="taerin-bonus-note">
                  상위 등급(11~14등급 방어구·장신구, 12~20등급 무기)에는 각자의 세트가 있습니다 — 무기를 무엇으로
                  들어도 그 등급 세트가 이어집니다. 세트 효과는 <b>착용</b>한 부위만 세요.
                </p>
              </details>
              <p className="taerin-dungeon-note" style={{ marginTop: 8 }}>
                최상위 <b>[신화 전장 세트]</b> 9/9 는 파티원 전원 공격력 ×2!
              </p>
            </>
          ) : (
            <TaerinRelicPanel inventory={inventory} rev={inventory.items.length + inventory.items.reduce((sum, item) => sum + item.level, 0)} />
          )}
        </div>
        <button type="button" className="taerin-sheet-close" onClick={onClose}>
          닫기
        </button>
      </div>
    </div>
  );
}
