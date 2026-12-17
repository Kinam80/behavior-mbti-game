/**
 * 🪬 v3.17.0 — **유물 도감 · 보유 효과 · 전투 보너스** 한 화면.
 *
 * 2026-12-18 권기남 님 요청(`#21338`):
 *  4. "보유/획득 유물 목록과 합산 스탯을 가방/캐릭터 창에서 한눈에"
 *  5. "가방/장비 창에서 보유 효과 합계를 확인"
 *
 * 쓰는 곳 — 같은 컴포넌트를 두 창이 함께 씁니다(창마다 숫자가 갈라지지 않게):
 *  - 🏰 던전 장비창(`TaerinDungeonBag`)의 `🪬 유물` 탭
 *  - 🔨 공방 `가방` 창(`TaerinCraftSheet`)의 `🪬 유물` 탭
 *
 * 값은 기기 저장(`localStorage`)에서 직접 읽습니다 — 던전 보관함·유물 보관함과 같은 출처입니다.
 */

import { useMemo } from "react";
import { COMBAT, fullHealSeconds, regenText } from "../lib/taerinCombat";
import { collectionBonuses, collectionRows, collectionText, type CollectionBonus } from "../lib/taerinCollection";
import { readInventory, type DungeonInventory } from "../lib/taerinDungeon";
import { loadoutBonus, loadoutLines, critChanceOf, type LoadoutBonus } from "../lib/taerinLoadout";
import {
  RELICS,
  RELIC_GRADES,
  ownedRelics,
  readRelics,
  relicBonusText,
  relicProgress,
  relicStatText,
  type RelicDef,
  type RelicInventory,
} from "../lib/taerinRelic";
import { gearById, gearTitle } from "../lib/taerinDungeon";

export interface TaerinRelicPanelProps {
  /** 던전 보관함을 이미 들고 있는 창이면 넘겨줍니다(안 넘기면 기기에서 읽습니다) */
  inventory?: DungeonInventory;
  /** 유물 보관함(안 넘기면 기기에서 읽습니다) */
  relics?: RelicInventory;
  /** 이 값이 바뀌면 다시 읽습니다(처치·합성 직후 갱신) */
  rev?: number;
  /** `도감` 탭을 처음부터 펼칠지 */
  showBook?: boolean;
}

/** 보유 효과 합계 카드 — 네 출처(장비·세트·유물·보유)를 한 줄씩 */
function BonusCard({ bonus, collection }: { bonus: LoadoutBonus; collection: CollectionBonus }) {
  const crit = critChanceOf(bonus);
  return (
    <section className="taerin-bonus-card" aria-label="전투 보너스 합계">
      <header>
        <b>⚔️ 사냥터 · 던전 전투 보너스</b>
        <em>마을에서는 이 힘이 꺼져 있어요(평화)</em>
      </header>
      <ul className="taerin-bonus-lines">
        {loadoutLines(bonus).map((row) => (
          <li key={row.key} data-bonus={row.key}>
            <span>{row.label}</span>
            <b>{row.text}</b>
          </li>
        ))}
      </ul>
      <div className="taerin-bonus-total">
        <span>합계</span>
        <b>
          공격 +{bonus.attack} · 방어 +{bonus.guard} · HP +{bonus.hp}
        </b>
      </div>
      <p className="taerin-bonus-note">
        💥 치명타 <b>{Math.round(crit * 100)}%</b> (기본 {Math.round(COMBAT.critChance * 100)}% + 보너스{" "}
        {bonus.crit}%p, 최대 {Math.round(0.5 * 100)}%)
        <br />
        💚 회복 <b>{regenText(bonus.regen / 100)}</b> — HP가 커져도 가득 차는 시간은 같아요
        <br />
        🏅 보유 효과 — 장비 <b>{collection.kinds}종</b>({collection.items}개)을 모아 {collectionText(collection)}
        {collection.capped.attack || collection.capped.crit ? " · 상한 도달" : ""}
      </p>
    </section>
  );
}

function RelicCard({ relic, count }: { relic: RelicDef; count: number }) {
  return (
    <li className={`taerin-relic-card is-${relic.grade}`} data-relic={relic.id} style={{ borderColor: relic.color }}>
      <span className="taerin-relic-emoji" aria-hidden="true">
        {relic.emoji}
      </span>
      <span className="taerin-relic-text">
        <b style={{ color: relic.color }}>{relic.name}</b>
        <em>
          {relic.grade} · {relic.theme}
        </em>
        <small>{relicStatText(relic)}</small>
      </span>
      {count > 1 ? <span className="taerin-relic-count">×{count}</span> : null}
    </li>
  );
}

export function TaerinRelicPanel({ inventory, relics, rev = 0, showBook = false }: TaerinRelicPanelProps) {
  /* 기기 저장에서 읽습니다 — 넘겨받은 값이 있으면 그것을 우선합니다. */
  const bag = useMemo(() => inventory ?? readInventory(), [inventory, rev]);
  const box = useMemo(() => relics ?? readRelics(), [relics, rev]);
  const owned = useMemo(() => ownedRelics(box), [box]);
  const progress = useMemo(() => relicProgress(box), [box]);
  const bonus = useMemo(() => loadoutBonus(bag, box), [bag, box]);
  const collection = useMemo(() => collectionBonuses(bag), [bag]);
  const collectionList = useMemo(() => collectionRows(bag), [bag]);
  const ownedIds = useMemo(() => new Set(owned.map((row) => row.relic.id)), [owned]);

  return (
    <div className="taerin-relic-panel" data-relic-kinds={progress.kinds} data-relic-total={box.total}>
      <BonusCard bonus={bonus} collection={collection} />

      <section className="taerin-relic-summary" aria-label="유물 보유 현황">
        <header>
          <b>🪬 유물 {progress.kinds}/{progress.all}</b>
          <em>보유 {box.total}개 · {relicBonusText(bonus.parts.relic)}</em>
        </header>
        <div className="taerin-relic-bar" aria-hidden="true">
          <i style={{ width: `${Math.round(progress.ratio * 100)}%` }} />
        </div>
        <p className="taerin-bonus-note">
          유물은 <b>가지고 있기만 하면</b> 효과가 켜져요(장착 없음). 일반 사냥터 몬스터도 떨어뜨리고, 6마리 연속
          꽝이면 다음 처치는 반드시 나옵니다.
        </p>
      </section>

      {owned.length === 0 ? (
        <p className="taerin-dungeon-empty">아직 유물이 없어요 — 사냥터에서 몬스터를 잡아 보세요!</p>
      ) : (
        <ul className="taerin-relic-list" aria-label="보유 유물">
          {owned.map((row) => (
            <RelicCard key={row.relic.id} relic={row.relic} count={row.count} />
          ))}
        </ul>
      )}

      <section className="taerin-collection" aria-label="보유 효과">
        <header>
          <b>🏅 보유 효과 {collection.kinds}종</b>
          <em>{collectionText(collection)}</em>
        </header>
        <p className="taerin-bonus-note">
          입지 않은 옛 장비도 <b>가지고만 있으면</b> 소량씩 힘을 보태요(같은 장비는 1회). 장비를 합성 재료로 써서
          잃으면 그만큼 줄어듭니다.
        </p>
        {collectionList.length > 0 ? (
          <ul className="taerin-collection-list">
            {collectionList.slice(0, 12).map((row) => {
              const gear = gearById(row.baseId);
              return (
                <li key={row.baseId} data-gear={row.baseId}>
                  <span aria-hidden="true">{gear?.emoji ?? "❔"}</span>
                  <b>{gear ? gearTitle(row.baseId) : row.baseId}</b>
                  <em>
                    {row.tier}등급 · 공+{row.attack} 방+{row.guard} HP+{row.hp} 치명+{row.crit}%p
                  </em>
                </li>
              );
            })}
            {collectionList.length > 12 ? (
              <li className="is-more">… 외 {collectionList.length - 12}종</li>
            ) : null}
          </ul>
        ) : (
          <p className="taerin-dungeon-empty">장비를 모으면 여기에 보유 효과가 쌓여요.</p>
        )}
      </section>

      <details className="taerin-relic-book" open={showBook}>
        <summary>📖 유물 도감 — {progress.all}종</summary>
        <div className="taerin-relic-book-body">
          {RELIC_GRADES.map((grade) => (
            <div key={grade} className="taerin-relic-grade">
              <b>{grade}</b>
              <ul>
                {RELICS.filter((relic) => relic.grade === grade).map((relic) => (
                  <li
                    key={relic.id}
                    className={ownedIds.has(relic.id) ? "is-owned" : "is-locked"}
                    title={`${relic.name} — ${relicStatText(relic)}`}
                  >
                    <span aria-hidden="true">{ownedIds.has(relic.id) ? relic.emoji : "❔"}</span>
                    <em>{ownedIds.has(relic.id) ? relic.name : "???"}</em>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="taerin-bonus-note">
          회복 +x%/초 = 1초에 최대 HP의 x%를 더 회복. 지금 가득까지 {fullHealSeconds(0)}초(기본).
        </p>
      </details>
    </div>
  );
}
