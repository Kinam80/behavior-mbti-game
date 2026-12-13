/**
 * 🛡️ 마을 방어 창 — `v3.2.0` 3단계.
 *
 * 탭 세 개
 * 탭 네 개 (`v3.3.0`)
 * 1. `방어선` — 🚓 경찰 초소 · 🥷 특공대 · 🔫 방어 포탑을 0→3단계로 강화(별⭐ + 2단계 재료).
 * 2. `소굴 토벌` — 하루 한 번. **혼자 가기(경찰 AI 동행, 12시간 보호막)** 또는
 *    **친구·접속자와 함께(24시간 보호막)**. 끝나면 고르지 않고 **자동으로 보호막 발동**.
 * 3. `🦸 히어로` — 동네 주민 5명을 영입하고, 습격 중에 **각성**시킵니다(쿨타임·공헌).
 * 4. `★ 교환소 & 변신` — 검은별(★)로 10분 변신 물약·무기·갑옷·희귀 가구를 바꾸고,
 *    산 무기·갑옷을 **바로 장착/해제**(3D 아바타 손·몸통에 즉시 반영).
 *
 * 규칙: 화면은 "무엇을 할지"만 보냅니다. 보상·잔액은 서버가 정합니다.
 */

import { useEffect, useMemo, useState } from "react";
import {
  FALLBACK_GEAR,
  FALLBACK_SHOP,
  FALLBACK_TRANSFORMS,
  clearLair,
  equipGear,
  ensureLine,
  exchangeShopItem,
  formatDuration,
  gearById,
  lairRewardText,
  upgradeDefense,
  useTransformPotion,
  type DefenseLine,
  type DefenseState,
  type Equipment,
  type Gear,
  type ShopEntry,
  type TransformForm,
} from "../lib/taerinDefense";
import { EconomyError, type Identity } from "../lib/taerinEconomy";
import {
  cooldownText,
  heroById,
  requirementText,
  summonBlockText,
  type Hero,
  type HeroEntry,
  type HeroesState,
} from "../lib/taerinHeroes";

export type DefenseTab = "line" | "lair" | "hero" | "shop";

export interface TaerinDefensePanelProps {
  open: boolean;
  onClose: () => void;
  state: DefenseState;
  identity: Identity | null;
  onRefresh: () => void;
  onToast: (message: string) => void;
  /** 장비가 바뀌면 3D 아바타에 바로 반영합니다 */
  onEquipped?: (equipment: Equipment) => void;
  /** 변신이 시작/끝나면 3D 아바타에 바로 반영합니다 */
  onTransform?: (form: TransformForm | null) => void;
  /**
   * 소굴 토벌 — 주면 **3D 전투를 먼저** 치르고(경찰 AI·방어선이 함께 공격),
   * 끝난 뒤 화면 쪽이 `lair-clear` 를 보냅니다. 없으면 예전처럼 바로 정리합니다.
   */
  onLairBattle?: (mode: "party" | "solo") => void;
  /** 🦸 히어로 도감·영입·각성 상태 (서버 `/api/taerin/heroes`) */
  heroes?: HeroesState | null;
  /** 지금 습격 중인지 — 각성 버튼을 열지 정합니다 */
  waveActive?: boolean;
  /** 히어로 영입 — 서버가 값·조건을 확인합니다 */
  onHeroUnlock?: (hero: Hero) => Promise<void>;
  /** 히어로 각성 — 서버가 쿨타임·중복을 확인합니다 */
  onHeroSummon?: (hero: Hero) => Promise<void>;
  /** 위기 자동 각성 설정 */
  autoAwaken?: boolean;
  onToggleAutoAwaken?: (on: boolean) => void;
  initialTab?: DefenseTab;
  /** 🛒 v3.7.0 — 교환소는 `🛒 마을 상점`으로 옮겼습니다. 이 버튼으로 바로 갑니다. */
  onOpenMarket?: () => void;
}

const TABS: { id: DefenseTab; label: string; emoji: string }[] = [
  { id: "line", label: "방어선", emoji: "🛡️" },
  { id: "lair", label: "소굴 토벌", emoji: "🕳️" },
  { id: "hero", label: "히어로", emoji: "🦸" },
];

const LAIR_MODES: { id: "party" | "solo"; name: string; emoji: string; hours: number; desc: string }[] = [
  {
    id: "solo",
    name: "혼자 가기",
    emoji: "🚓",
    hours: 12,
    desc: "경찰 AI가 함께 싸워요 · 끝나면 12시간 평화 보호막",
  },
  {
    id: "party",
    name: "친구·접속자와 함께",
    emoji: "👥",
    hours: 24,
    desc: "지금 접속한 친구와 같이 · 끝나면 24시간 평화 보호막",
  },
];

function LevelDots({ level, max = 3 }: { level: number; max?: number }) {
  return (
    <span className="taerin-defense-dots" aria-label={`${level}단계 / ${max}단계`}>
      {Array.from({ length: max }, (_, index) => (
        <i key={index} className={index < level ? "is-on" : ""} />
      ))}
    </span>
  );
}

function CostRow({ line }: { line: DefenseLine }) {
  if (line.maxed || !line.next) return <p className="taerin-defense-maxed">✨ 3단계 완성 — 더 올릴 수 없어요</p>;
  const next = line.next;
  return (
    <p className="taerin-defense-cost">
      <span className="taerin-defense-star">⭐ {next.cost_stars}</span>
      {next.cost_items.map((cost) => (
        <span key={cost.item} className="taerin-defense-chip">
          <span aria-hidden="true">{cost.emoji}</span> {cost.name} {cost.qty}
        </span>
      ))}
    </p>
  );
}

export function TaerinDefensePanel({
  open,
  onClose,
  state,
  identity,
  onRefresh,
  onToast,
  onEquipped,
  onTransform,
  onLairBattle,
  heroes = null,
  waveActive = false,
  onHeroUnlock,
  onHeroSummon,
  autoAwaken = true,
  onToggleAutoAwaken,
  initialTab = "line",
  onOpenMarket,
}: TaerinDefensePanelProps) {
  const [tab, setTab] = useState<DefenseTab>(initialTab);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (open) setTab(initialTab === "shop" || initialTab === "line" || initialTab === "lair" || initialTab === "hero" ? initialTab : "line");
  }, [open, initialTab]);

  const owned = state.owned ?? {};
  const shop = FALLBACK_SHOP;
  const transforms = useMemo(() => FALLBACK_TRANSFORMS, []);
  const gearList = useMemo(() => FALLBACK_GEAR, []);

  if (!open) return null;

  const run = async (key: string, action: () => Promise<void>) => {
    if (!identity) {
      onToast("먼저 내 아바타를 만들어 주세요");
      return;
    }
    if (busy) return;
    setBusy(key);
    try {
      await action();
    } catch (error) {
      onToast(error instanceof EconomyError ? error.message : "잠시 문제가 생겼어요. 다시 해 볼까요?");
    } finally {
      setBusy(null);
    }
  };

  const upgrade = (line: DefenseLine) =>
    run(`upgrade:${line.id}`, async () => {
      const result = await upgradeDefense(identity!, line.id);
      onToast(result.message);
      onRefresh();
    });

  const lair = (mode: "party" | "solo") => {
    if (onLairBattle) {
      // 3D 소굴 전투 → 끝나면 화면 쪽이 보호막·보상을 확정합니다.
      if (!identity) {
        onToast("먼저 내 아바타를 만들어 주세요");
        return;
      }
      onLairBattle(mode);
      return;
    }
    return run(`lair:${mode}`, async () => {
      const result = await clearLair(identity!, mode);
      onToast(result.message);
      onRefresh();
    });
  };

  const exchange = (entry: ShopEntry) =>
    run(`exchange:${entry.id}`, async () => {
      const result = await exchangeShopItem(identity!, entry.id);
      onToast(result.message);
      onRefresh();
    });

  const equip = (slot: "weapon" | "armor", itemId: string) =>
    run(`equip:${slot}:${itemId}`, async () => {
      const result = await equipGear(identity!, slot, itemId);
      onToast(itemId ? `${gearById(itemId)?.name ?? "장비"} 장착!` : "장비를 벗었어요");
      onEquipped?.(result.equipment);
      onRefresh();
    });

  const usePotion = (form: TransformForm) =>
    run(`potion:${form.id}`, async () => {
      const result = await useTransformPotion(identity!, form.id);
      onToast(result.message);
      onTransform?.(result.transform.form ?? null);
      onRefresh();
    });

  const unlockHeroCard = (hero: Hero) =>
    run(`hero-unlock:${hero.id}`, async () => {
      if (!onHeroUnlock) return;
      await onHeroUnlock(hero);
    });

  const summonHeroCard = (hero: Hero) =>
    run(`hero-summon:${hero.id}`, async () => {
      if (!onHeroSummon) return;
      await onHeroSummon(hero);
    });

  const ownedGear = (slot: "weapon" | "armor"): Gear[] =>
    gearList.filter((entry) => entry.slot === slot && (owned[entry.id]?.qty ?? 0) > 0);

  const potionCount = (formId: string) => owned[formId]?.qty ?? 0;

  const shield = state.shield;

  return (
    /*
     * 바깥을 눌러 닫기는 **pointerdown** 으로 받습니다.
     * onClick 으로 받으면, 배지를 누른 그 클릭의 mouseup 이 새로 열린 바깥 판에 떨어져
     * 창이 열리자마자 닫히는 사고가 납니다(실측: Playwright 클릭에서 재현).
     */
    <div
      className="taerin-craft-backdrop"
      role="presentation"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="taerin-craft-sheet taerin-defense-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="마을 방어"
      >
        <header className="taerin-craft-head">
          <div>
            <h2>🛡️ 마을 방어</h2>
            <p>
              10분마다 몬스터가 몰려와요 · 검은별 <b>★ {state.dark_stars}</b>
              {shield.active ? ` · 🕊️ 평화 ${formatDuration(shield.remaining_sec)}` : ""}
            </p>
          </div>
          <div className="taerin-defense-head-actions">
            {onOpenMarket ? (
              <button type="button" className="taerin-defense-market" onClick={onOpenMarket}>
                🛒 상점·교환소
              </button>
            ) : null}
            <button type="button" className="taerin-sheet-close" onClick={onClose} aria-label="닫기">
              닫기
            </button>
          </div>
        </header>

        <div className="taerin-craft-tabs" role="tablist" aria-label="마을 방어 탭">
          {TABS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              role="tab"
              aria-selected={tab === entry.id}
              className={`taerin-craft-tab${tab === entry.id ? " is-on" : ""}`}
              onClick={() => setTab(entry.id)}
            >
              <span aria-hidden="true">{entry.emoji}</span>
              {entry.label}
            </button>
          ))}
        </div>

        <div className="taerin-craft-body">
          {tab === "line" ? (
            <section aria-label="방어선 강화">
              <p className="taerin-craft-note">
                방어선을 세우면 웨이브를 자동으로 막아요. <b>방어선도 없고 직접 잡은 몬스터도 없으면 보상이 0</b>
                이에요 — 기본 마을 경비만으로는 검은별이 나오지 않아요.
              </p>
              <ul className="taerin-defense-lines">
                {state.defenses.map((raw) => {
                  const line = ensureLine(raw, raw.current ?? 0);
                  return (
                  <li key={line.id} className={`taerin-defense-line is-lv-${line.current}`}>
                    <div className="taerin-defense-line-head">
                      <span className="taerin-defense-emoji" aria-hidden="true">
                        {line.emoji}
                      </span>
                      <div>
                        <b>{line.name}</b>
                        <em>{line.now.name}</em>
                      </div>
                      <LevelDots level={line.current} />
                    </div>
                    <p className="taerin-defense-desc">{line.now.desc}</p>
                    {line.next ? (
                      <p className="taerin-defense-next">
                        다음 → <b>{line.next.name}</b> · 공격 {line.next.atk} · 사거리 {line.next.range}m ·{" "}
                        {line.next.rate}초마다
                      </p>
                    ) : null}
                    <CostRow line={line} />
                    <button
                      type="button"
                      className="taerin-defense-action"
                      disabled={line.maxed || busy === `upgrade:${line.id}`}
                      onClick={() => void upgrade(line)}
                    >
                      {line.maxed ? "3단계 완성" : busy === `upgrade:${line.id}` ? "강화 중…" : "⬆️ 강화하기"}
                    </button>
                  </li>
                  );
                })}
              </ul>
              <p className="taerin-defense-materials">
                🧪 희귀 재료:{" "}
                {state.materials.length === 0
                  ? "아직 없어요 — 소굴 토벌에서 얻어요"
                  : state.materials.map((entry) => `${entry.emoji} ${entry.name} ${entry.qty}`).join(" · ")}
              </p>
            </section>
          ) : null}

          {tab === "lair" ? (
            <section aria-label="소굴 토벌">
              <p className="taerin-craft-note">
                🕳️ 소굴 우두머리를 잡으면 마을이 평화로워져요. <b>하루 한 번</b>이고, 끝나면 고르지 않고{" "}
                <b>자동으로 보호막</b>이 켜져요.
              </p>
              {state.lair.cleared_today ? (
                <p className="taerin-defense-cleared">
                  ✅ 오늘은 이미 소굴을 정리했어요
                  {shield.active ? ` · 🕊️ 보호막 ${formatDuration(shield.remaining_sec)} 남음` : ""}
                  <br />
                  내일 다시 올 수 있어요.
                </p>
              ) : null}
              <ul className="taerin-defense-lair">
                {LAIR_MODES.map((mode) => (
                  <li key={mode.id} className={`taerin-defense-lair-card is-${mode.id}`}>
                    <div className="taerin-defense-lair-head">
                      <span aria-hidden="true">{mode.emoji}</span>
                      <b>{mode.name}</b>
                      <em>🕊️ {mode.hours}시간</em>
                    </div>
                    <p>{mode.desc}</p>
                    <p className="taerin-defense-reward">
                      {lairRewardText(
                        state.lair.rewards[mode.id]?.dark ?? (mode.id === "party" ? 6 : 4),
                        state.lair.rewards[mode.id]?.items ?? {},
                        mode.hours,
                      )}
                    </p>
                    <button
                      type="button"
                      className="taerin-defense-action is-lair"
                      disabled={state.lair.cleared_today || busy === `lair:${mode.id}`}
                      onClick={() => void lair(mode.id)}
                    >
                      {state.lair.cleared_today
                        ? "오늘은 완료"
                        : busy === `lair:${mode.id}`
                          ? "싸우는 중…"
                          : mode.id === "solo"
                            ? "🚓 혼자 가기 (경찰 AI 동행)"
                            : "👥 친구와 함께 가기"}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {tab === "hero" ? (
            <section aria-label="동네 주민 히어로">
              <p className="taerin-craft-note">
                🦸 마을 이웃 5명이 습격 때 달려 나와 저마다 다른 필살기를 펼쳐요.{" "}
                <b>별(⭐)·검은별(★)</b>로 영입하고, 습격 중에 <b>각성</b>시키면 그 웨이브 보상에 공헌이 더해져요.
              </p>
              <p className="taerin-hero-balance">
                ⭐ 별 <b>{heroes?.stars ?? 0}</b> · ★ 검은별 <b>{heroes?.dark_stars ?? 0}</b> · 🛡️ 방어선{" "}
                <b>{heroes?.defense_levels ?? 0}단계</b> · 🦸 영입{" "}
                <b>
                  {heroes?.unlocked ?? 0}/{heroes?.total ?? 5}
                </b>
              </p>
              <div className="taerin-hero-wave-row">
                {waveActive ? (
                  <p className="taerin-hero-wave">⚔️ 지금 습격 중 — 준비된 히어로를 각성시켜요!</p>
                ) : (
                  <p className="taerin-hero-wave is-calm">🛡️ 다음 습격에 각성할 수 있어요</p>
                )}
                {onToggleAutoAwaken ? (
                  <button
                    type="button"
                    className={`taerin-hero-auto${autoAwaken ? " is-on" : ""}`}
                    aria-pressed={autoAwaken}
                    onClick={() => onToggleAutoAwaken(!autoAwaken)}
                    title="몬스터가 코앞까지 오면 준비된 히어로를 자동으로 각성시킵니다"
                  >
                    <span aria-hidden="true">{autoAwaken ? "⚡" : "○"}</span> 위기 자동 각성 {autoAwaken ? "켜짐" : "꺼짐"}
                  </button>
                ) : null}
              </div>
              <ul className="taerin-hero-list">
                {(heroes?.heroes ?? []).map((entry: HeroEntry) => {
                  const base = heroById(entry.id);
                  const skill = entry.skill ?? base?.skill;
                  const canSummon = entry.capable && waveActive;
                  return (
                    <li
                      key={entry.id}
                      className={`taerin-hero-card${entry.unlocked ? " is-unlocked" : ""}${canSummon ? " is-ready" : ""}`}
                      style={{ ["--hero-accent" as string]: base?.accent ?? "#ffd166", ["--hero-color" as string]: base?.color ?? "#4a5a8c" }}
                    >
                      <div className="taerin-hero-card-head">
                        <span className="taerin-hero-face" aria-hidden="true">
                          {entry.emoji}
                        </span>
                        <div className="taerin-hero-title">
                          <b>{entry.name}</b>
                          <em>
                            {entry.building_emoji} {entry.building} · {entry.title}
                          </em>
                        </div>
                        {entry.unlocked ? (
                          <span className="taerin-hero-badge">영입 완료</span>
                        ) : entry.can_unlock ? (
                          <span className="taerin-hero-badge is-can">영입 가능</span>
                        ) : (
                          <span className="taerin-hero-badge is-locked">조건 필요</span>
                        )}
                      </div>
                      <p className="taerin-hero-desc">{entry.desc}</p>
                      {skill ? (
                        <p className="taerin-hero-skill">
                          <span aria-hidden="true">{skill.emoji}</span> <b>{skill.name}</b> · 피해 {skill.damage} · 반경{" "}
                          {skill.radius}m · 공헌 +{skill.contribution}
                        </p>
                      ) : null}
                      <p className="taerin-hero-quote">“{entry.quote}”</p>
                      {!entry.unlocked ? (
                        <ul className="taerin-hero-req" aria-label="영입 조건">
                          {entry.progress
                            .filter((row) => row.need > 0)
                            .map((row) => (
                              <li key={row.key} className={row.met ? "is-met" : ""}>
                                {requirementText(row)}
                                <em>
                                  {row.have}/{row.need}
                                </em>
                              </li>
                            ))}
                        </ul>
                      ) : (
                        <p className="taerin-hero-stat">
                          각성 <b>{entry.summons}</b>회
                          {entry.cooldown_sec > 0 ? ` · 준비 중 ${cooldownText(entry.cooldown_sec)}` : " · 준비 완료"}
                          {entry.wave_used ? " · 이번 습격 나감" : ""}
                        </p>
                      )}
                      {!entry.unlocked ? (
                        <button
                          type="button"
                          className="taerin-defense-action is-hero"
                          disabled={!entry.can_unlock || busy === `hero-unlock:${entry.id}`}
                          onClick={() => void unlockHeroCard(entry)}
                        >
                          {busy === `hero-unlock:${entry.id}`
                            ? "영입 중…"
                            : entry.can_unlock
                              ? "🦸 영입하기"
                              : "조건을 채워 주세요"}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="taerin-defense-action is-hero"
                          disabled={!canSummon || busy === `hero-summon:${entry.id}`}
                          onClick={() => void summonHeroCard(entry)}
                        >
                          {busy === `hero-summon:${entry.id}`
                            ? "각성 중…"
                            : canSummon
                              ? `⚡ 각성! (${skill?.emoji ?? "✨"} ${skill?.name ?? "필살기"})`
                              : summonBlockText(entry, waveActive)}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          {tab === "shop" ? (
            <section aria-label="검은별 교환소">
              <p className="taerin-craft-note">
                ★ 검은별 <b>{state.dark_stars}</b> — 웨이브 방어와 소굴 토벌로만 모아요.
              </p>

              <h3 className="taerin-defense-sub">🧍 내 장비</h3>
              <ul className="taerin-defense-equip">
                {(["weapon", "armor"] as const).map((slot) => {
                  const equippedId = state.equipment[slot];
                  const equipped = gearById(equippedId ?? null);
                  const mine = ownedGear(slot);
                  return (
                    <li key={slot}>
                      <div className="taerin-defense-equip-head">
                        <b>{slot === "weapon" ? "🗡️ 무기" : "🛡️ 갑옷"}</b>
                        <em>{equipped ? `${equipped.emoji} ${equipped.name}` : "기본"}</em>
                      </div>
                      <div className="taerin-defense-equip-list">
                        {mine.length === 0 ? (
                          <span className="taerin-defense-empty">교환소에서 바꾸면 여기에 나와요</span>
                        ) : (
                          mine.map((gear) => (
                            <button
                              key={gear.id}
                              type="button"
                              className={`taerin-defense-gear${equippedId === gear.id ? " is-on" : ""}`}
                              disabled={busy === `equip:${slot}:${gear.id}`}
                              onClick={() => void equip(slot, equippedId === gear.id ? "" : gear.id)}
                            >
                              <span aria-hidden="true">{gear.emoji}</span> {gear.name}
                              <em>{equippedId === gear.id ? "장착 중 · 눌러서 벗기" : "장착"}</em>
                            </button>
                          ))
                        )}
                      </div>
                      {equipped ? (
                        <p className="taerin-defense-gear-bonus">
                          {equipped.atk > 0 ? `공격 +${equipped.atk} · ` : ""}
                          {equipped.guard > 0 ? `방어 +${equipped.guard} · ` : ""}
                          {equipped.contribution > 0 ? `웨이브 공헌 +${equipped.contribution} · ` : ""}
                          {equipped.dark > 0 ? `검은별 +${equipped.dark}` : ""}
                        </p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>

              <h3 className="taerin-defense-sub">🧪 10분 변신</h3>
              <ul className="taerin-defense-shop">
                {transforms.map((form) => {
                  const count = potionCount(form.id);
                  const active = state.transform.id === form.id && state.transform.active;
                  return (
                    <li key={form.id}>
                      <span className="taerin-defense-shop-emoji" aria-hidden="true">
                        {form.emoji}
                      </span>
                      <div>
                        <b>{form.name} 물약</b>
                        <em>{form.desc} · 10분</em>
                      </div>
                      {count > 0 ? (
                        <button
                          type="button"
                          className="taerin-defense-buy is-use"
                          disabled={busy === `potion:${form.id}`}
                          onClick={() => void usePotion(form)}
                        >
                          {active ? "연장하기" : `쓰기 (${count})`}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="taerin-defense-buy"
                          disabled={busy === `exchange:potion:${form.id}`}
                          onClick={() => void exchange({ id: `potion:${form.id}`, kind: "potion", name: `${form.name} 물약`, emoji: form.emoji, price: form.price, desc: form.desc })}
                        >
                          ★ {form.price}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>

              <h3 className="taerin-defense-sub">⚔️ 무기 · 갑옷</h3>
              <ul className="taerin-defense-shop">
                {gearList.map((gear) => {
                  const mine = (owned[gear.id]?.qty ?? 0) > 0;
                  const equipped = state.equipment[gear.slot] === gear.id;
                  return (
                    <li key={gear.id}>
                      <span className="taerin-defense-shop-emoji" aria-hidden="true">
                        {gear.emoji}
                      </span>
                      <div>
                        <b>{gear.name}</b>
                        <em>
                          {gear.slot === "weapon" ? `공격 +${gear.atk}` : `방어 +${gear.guard}`}
                          {gear.contribution > 0 ? ` · 공헌 +${gear.contribution}` : ""}
                          {gear.dark > 0 ? ` · ★ +${gear.dark}` : ""}
                        </em>
                      </div>
                      <button
                        type="button"
                        className={`taerin-defense-buy${equipped ? " is-use" : ""}`}
                        disabled={busy === `equip:${gear.slot}:${gear.id}` || busy === `exchange:gear:${gear.id}`}
                        onClick={() => {
                          if (!mine) {
                            void exchange({ id: `gear:${gear.id}`, kind: gear.slot, gear: gear.id, name: gear.name, emoji: gear.emoji, price: gear.price, desc: gear.desc });
                            return;
                          }
                          void equip(gear.slot, equipped ? "" : gear.id);
                        }}
                      >
                        {!mine ? `★ ${gear.price}` : equipped ? "벗기" : "장착"}
                      </button>
                    </li>
                  );
                })}
              </ul>

              <h3 className="taerin-defense-sub">🏠 희귀 집 가구</h3>
              <ul className="taerin-defense-shop">
                {shop.sections
                  .find((section) => section.id === "furniture")
                  ?.items.map((entry) => {
                    const mine = (owned[entry.item ?? ""]?.qty ?? 0) > 0;
                    return (
                      <li key={entry.id}>
                        <span className="taerin-defense-shop-emoji" aria-hidden="true">
                          {entry.emoji}
                        </span>
                        <div>
                          <b>{entry.name}</b>
                          <em>{entry.desc}</em>
                        </div>
                        <button
                          type="button"
                          className="taerin-defense-buy"
                          disabled={mine || busy === `exchange:${entry.id}`}
                          onClick={() => void exchange(entry)}
                        >
                          {mine ? "보유" : `★ ${entry.price}`}
                        </button>
                      </li>
                    );
                  })}
              </ul>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
