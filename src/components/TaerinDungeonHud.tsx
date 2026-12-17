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
  mergeMaterial,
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
  const [tab, setTab] = useState<"bag" | "merge" | "relic">("bag");
  const [slot, setSlot] = useState<GearSlot>("weapon");
  const [picked, setPicked] = useState<string | null>(null);
  const [last, setLast] = useState<MergeResult | null>(null);
  const stacks = useMemo(() => stacksOf(inventory, tab === "merge" ? undefined : slot), [inventory, slot, tab]);
  const allStacks = useMemo(() => stacksOf(inventory), [inventory]);
  const sets = useMemo(() => setProgress(inventory), [inventory]);
  const everySet = useMemo(() => allSets(inventory), [inventory]);
  const selected = picked ? itemById(inventory, picked) : null;
  const selectedGear = selected ? gearById(selected.baseId) ?? null : null;
  const material = selected ? mergeMaterial(inventory, selected.uid) : null;
  const odds = selected ? mergeOdds(selected.level) : mergeOdds(0);
  const worn = GEAR_SLOTS.filter((entry) => inventory.equipped?.[entry]).length;

  if (!open) return null;

  const equip = (item: DungeonItem) => {
    const target = itemSlot(item);
    onChange({ ...inventory, equipped: { ...inventory.equipped, [target]: item.uid } });
    onToast(`🧷 ${SLOT_META[target].label} — ${gearTitle(item.baseId, item.level)} 장착`);
  };

  const runMerge = () => {
    if (!selected) {
      onToast("먼저 강화할 장비를 골라 주세요");
      return;
    }
    const result = mergeItem(inventory, selected.uid);
    setLast(result);
    onMergeResult?.(result);
    if (result.outcome !== "no-material" && result.outcome !== "maxed") {
      onChange(result.inventory);
      if (result.outcome === "destroy") setPicked(null);
    }
    onToast(result.message);
  };

  return (
    <div className="taerin-craft-backdrop" role="presentation" onClick={onClose}>
      <div
        className="taerin-craft-sheet taerin-dungeon-bag"
        role="dialog"
        aria-modal="true"
        aria-label="던전 보관함"
        data-worn={worn}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="taerin-dungeon-head">
          <h2>🎒 던전 장비 · 9부위</h2>
          <button type="button" onClick={onClose} aria-label="닫기">
            ✕
          </button>
        </div>

        {/* 👑 세트 진행 — 2/9 · 5/9 · 9/9 (착용한 세트가 있을 때) */}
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
                  {row.next ? <span className="is-next">{row.next.need}부위에 {row.next.text.split("—")[1]?.trim() ?? "효과"}</span> : null}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="taerin-dungeon-note">
            9부위를 모으면 <b>세트 효과</b>가 켜져요. 최상위 <b>[신화 전장 세트]</b> 9/9 는 파티원 전원 공격력 ×2!
          </p>
        )}

        {/* 🆕 v3.17.0 — **전체 세트 도감** — 수호자·심연·심연 파편·균열·성운·종말·신화의 구성과 효과 */}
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
            상위 등급(11~14등급 방어구·장신구, 12~20등급 무기)에는 각자의 세트가 있습니다 — 무기를 무엇으로 들어도
            그 등급 세트가 이어집니다. 세트 효과는 <b>착용</b>한 부위만 세요.
          </p>
        </details>

        {/* 9부위 장착 칸 */}
        <div className="taerin-slot-grid" role="group" aria-label="9부위 장착">
          {GEAR_SLOTS.map((entry) => (
            <SlotChip
              key={entry}
              slot={entry}
              inventory={inventory}
              active={slot === entry}
              onClick={() => {
                setSlot(entry);
                setTab("bag");
                setPicked(null);
              }}
            />
          ))}
        </div>

        <div className="taerin-dungeon-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "bag"}
            className={tab === "bag" ? "is-on" : ""}
            onClick={() => setTab("bag")}
          >
            🎒 {SLOT_META[slot].label} {inventory.items.filter((item) => itemSlot(item) === slot).length}
          </button>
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
            aria-selected={tab === "relic"}
            className={tab === "relic" ? "is-on" : ""}
            onClick={() => setTab("relic")}
          >
            🪬 유물 · 보유 효과
          </button>
        </div>

        <div className="taerin-dungeon-body">
          {tab === "relic" ? null : tab === "bag" ? (
            <>
              <p className="taerin-dungeon-note">
                <b>{SLOT_META[slot].label}</b> 칸이에요. 장착한 9부위의 <b>기본 스탯 + 강화</b>가 사냥터·던전 HUD와 실제
                피해에 그대로 더해집니다. 처음 얻은 장비는 그 부위가 비어 있으면 자동으로 착용돼요.
              </p>
              {stacks.length === 0 ? (
                <p className="taerin-dungeon-empty">
                  {SLOT_META[slot].label} 장비가 없어요 — 보스를 잡아 보세요!
                </p>
              ) : (
                <ul className="taerin-dungeon-items">
                  {stacks.map((row) => {
                    const item = row.items[0];
                    const itemSlotName = itemSlot(item);
                    const on = inventory.equipped?.[itemSlotName] === item.uid && Boolean(item.uid);
                    const gear = row.gear;
                    return (
                      <li key={`${row.baseId}:${row.level}`} data-gear={row.baseId} data-level={row.level}>
                        <span className="taerin-gear-emoji" style={{ color: gear?.color }} aria-hidden="true">
                          {gear?.emoji ?? "❔"}
                        </span>
                        <span className="taerin-gear-text">
                          <b>{gearTitle(row.baseId, row.level)}</b>
                          <em>
                            {statText(item)} · {gear?.grade}
                            {gear?.setName ? ` · ${gear.setName}` : ""}
                          </em>
                        </span>
                        {row.count > 1 ? <span className="taerin-gear-count is-many">×{row.count}</span> : null}
                        <span className="taerin-gear-actions">
                          <button
                            type="button"
                            className="taerin-gear-merge"
                            onClick={() => {
                              setTab("merge");
                              setPicked(item.uid);
                              setLast(null);
                            }}
                            aria-label="합성"
                          >
                            ⚒️
                          </button>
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
                  })}
                </ul>
              )}
            </>
          ) : (
            <>
              <p className="taerin-dungeon-note">
                같은 장비·같은 단계 1개를 재료로 <b>+{DUNGEON_MAX_LEVEL}</b>까지 올립니다. 단계가 높을수록 성공은 줄고,
                <b> 실패(유지·하락)</b>·<b>파괴(소실)</b>는 커져요.
              </p>
              {allStacks.length === 0 ? (
                <p className="taerin-dungeon-empty">아직 던전 장비가 없어요 — 보스를 잡아 보세요!</p>
              ) : (
                <ul className="taerin-dungeon-stacks">
                  {allStacks.map((row) => (
                    <li key={`${row.baseId}:${row.level}`}>
                      <button
                        type="button"
                        className={`taerin-gear-row${
                          selected?.baseId === row.baseId && selected?.level === row.level ? " is-on" : ""
                        }`}
                        onClick={() => {
                          setPicked(row.items[0].uid);
                          setLast(null);
                        }}
                        data-gear={row.baseId}
                        data-level={row.level}
                      >
                        <span className="taerin-gear-emoji" style={{ color: row.gear?.color }} aria-hidden="true">
                          {row.gear?.emoji ?? "❔"}
                        </span>
                        <span className="taerin-gear-text">
                          <b>{gearTitle(row.baseId, row.level)}</b>
                          <em>
                            {SLOT_META[row.slot].label} · {statText(row.items[0])} · {row.gear?.grade}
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
                    <small className="taerin-merge-stats">
                      {SLOT_META[selectedGear.slot].label} · {statText(selected)}
                    </small>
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
                    <b>{material?.count ?? 0}개</b> 보유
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
          )}
          {tab === "relic" ? (
            <TaerinRelicPanel inventory={inventory} rev={inventory.items.length + inventory.items.reduce((sum, item) => sum + item.level, 0)} />
          ) : null}
        </div>
        <button type="button" className="taerin-sheet-close" onClick={onClose}>
          닫기
        </button>
      </div>
    </div>
  );
}
