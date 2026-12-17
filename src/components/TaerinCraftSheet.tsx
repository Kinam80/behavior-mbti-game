/**
 * 🔨 공동 작업실(공방) — 마을 길가 건물 안의 제작 창.
 *
 * - `1차 가공` 탭: 원목 → 판자, 철광석 → 철괴 …
 * - `가구·전자제품` 탭: 만든 가공품으로 벽걸이 TV·게임 콘솔·별빛 소파 …
 *   만든 가구는 **내 집 가방**으로 바로 들어가 3D 내 집에서 놓을 수 있습니다.
 * - `간식` 탭: 먹으면 하루 한 번 별 1개.
 * - `가방`·`도감` 탭: 가진 것과 전 아이템을 보고, 각 아이템의 **[획득 경로]**·역추적 트리를 봅니다.
 */

import { useEffect, useMemo, useState } from "react";
import { EconomyError, type Identity } from "../lib/taerinEconomy";
import {
  eatSnack,
  makeRecipe,
  missingFor,
  type BagEntry,
  type CraftMaster,
  type CraftRecipe,
  type CraftState,
  type GuideTarget,
} from "../lib/taerinCraft";
import { TaerinItemDetail } from "./TaerinItemDetail";
import { TaerinForgeSheet } from "./TaerinForgeSheet";
import { TaerinRelicPanel } from "./TaerinRelicPanel";

export type CraftTab =
  | "process"
  | "build"
  | "outfit"
  | "gear"
  | "forge"
  | "snack"
  | "bag"
  | "book"
  /** 🆕 v3.17.0 — 유물 도감 · 보유 효과 · 전투 보너스 */
  | "relic";

export interface TaerinCraftSheetProps {
  open: boolean;
  onClose: () => void;
  master: CraftMaster;
  state: CraftState | null;
  identity: Identity | null;
  onRefresh: () => void;
  onToast: (message: string) => void;
  onGuide: (target: GuideTarget) => void;
  initialTab?: CraftTab;
  initialItem?: string | null;
  /** 🏰 v3.7.0 → v3.15.0 — 제작·강화는 여기 한 곳, **방어 타워 강화**도 여기서 바로 */
  onOpenDefense?: () => void;
}

const TABS: { id: CraftTab; label: string; emoji: string }[] = [
  { id: "process", label: "1차 가공", emoji: "⚙️" },
  { id: "build", label: "가구·전자", emoji: "🛋️" },
  /* v3.9.2 — 만든 것이 종류에 맞는 보관함으로 바로 들어갑니다(가방에서 옮길 필요 없음) */
  { id: "outfit", label: "옷·소품", emoji: "👗" },
  { id: "gear", label: "무기·갑옷", emoji: "⚔️" },
  // ⚒️ v3.6.0 — 제작과 강화를 한 곳에서: 공동 작업실 안의 '제련소' 탭
  { id: "forge", label: "⚒️ 제련소", emoji: "" },
  { id: "snack", label: "간식", emoji: "🍬" },
  { id: "bag", label: "가방", emoji: "🎒" },
  { id: "book", label: "도감", emoji: "📖" },
  /* 🆕 v3.17.0 — 사냥터·던전 유물과 보유 효과 합계를 가방 창에서 한눈에 */
  { id: "relic", label: "유물", emoji: "🪬" },
];

function CostChips({
  recipe,
  counts,
}: {
  recipe: CraftRecipe;
  counts: Record<string, number>;
}) {
  const missing = missingFor(recipe, counts);
  return (
    <ul className="taerin-recipe-cost">
      {recipe.cost.map((cost) => {
        const have = counts[cost.item] ?? 0;
        const short = Boolean(missing[cost.item]);
        return (
          <li key={cost.item} className={short ? "is-short" : "is-ok"} title={`${cost.name} ${have}/${cost.qty}`}>
            <span aria-hidden="true">{cost.emoji}</span>
            <b>{have}</b>
            <em>/{cost.qty}</em>
          </li>
        );
      })}
    </ul>
  );
}

export function TaerinCraftSheet({
  open,
  onClose,
  master,
  state,
  identity,
  onRefresh,
  onToast,
  onGuide,
  initialTab = "process",
  initialItem = null,
  onOpenDefense,
}: TaerinCraftSheetProps) {
  const [tab, setTab] = useState<CraftTab>(initialTab);
  const [selected, setSelected] = useState<string | null>(initialItem);
  const [making, setMaking] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setSelected(initialItem);
    }
  }, [open, initialTab, initialItem]);

  const counts = state?.counts ?? {};
  const bag = state?.inventory ?? [];
  const processRecipes = useMemo(
    () => master.recipes.filter((recipe) => recipe.station === "process"),
    [master],
  );
  const buildRecipes = useMemo(
    () => master.recipes.filter((recipe) => recipe.station === "build" && recipe.out_kind === "furniture"),
    [master],
  );
  const snackRecipes = useMemo(
    () => master.recipes.filter((recipe) => recipe.station === "build" && recipe.out_kind === "snack"),
    [master],
  );
  /** v3.9.2 — 옷·소품 / 무기·갑옷도 같은 '만들기' 흐름을 씁니다(보관함만 다름). */
  const outfitRecipes = useMemo(
    () => master.recipes.filter((recipe) => recipe.station === "build" && recipe.out_kind === "outfit"),
    [master],
  );
  const gearRecipes = useMemo(
    () =>
      master.recipes.filter(
        (recipe) =>
          recipe.station === "build" && (recipe.out_kind === "weapon" || recipe.out_kind === "armor"),
      ),
    [master],
  );

  if (!open) return null;

  const build = async (recipe: CraftRecipe) => {
    if (!identity) {
      onToast("먼저 내 아바타를 만들어 주세요");
      return;
    }
    if (Object.keys(missingFor(recipe, counts)).length > 0) {
      onToast("재료가 모자라요 — 역추적에서 채집 위치를 확인해 보세요");
      return;
    }
    setMaking(recipe.id);
    try {
      const result = await makeRecipe(identity, recipe.id, recipe.station);
      /* 🏠 v3.9.2 — **어느 보관함으로 바로 들어갔는지**를 완료 안내에 그대로 보여 줍니다. */
      const storage = result.made.storage;
      const where = storage?.message ?? (result.made.goes_to_home ? "내 집 가방에 넣었어요" : "");
      onToast(`${result.made.emoji} ${result.made.name} 완성!${where ? ` ${where}` : ""}`);
      onRefresh();
    } catch (error) {
      onToast(error instanceof EconomyError ? error.message : "만들지 못했어요. 잠시 뒤 다시 해 봐요");
    } finally {
      setMaking(null);
    }
  };

  const eat = async (entry: BagEntry) => {
    if (!identity) return;
    try {
      const result = await eatSnack(identity, entry.id);
      onToast(
        result.stars_awarded > 0
          ? `${entry.emoji} ${entry.name} 냠냠! ⭐ 별 ${result.stars_awarded}개를 받았어요`
          : `${entry.emoji} ${entry.name} 냠냠! 오늘 간식 별은 이미 받았어요`,
      );
      onRefresh();
    } catch (error) {
      onToast(error instanceof EconomyError ? error.message : "먹지 못했어요");
    }
  };

  const recipeRow = (recipe: CraftRecipe) => {
    const missing = missingFor(recipe, counts);
    const short = Object.keys(missing).length > 0;
    return (
      <li key={recipe.id} className={`taerin-recipe${short ? " is-short" : ""}`}>
        <button type="button" className="taerin-recipe-main" onClick={() => setSelected(recipe.out)}>
          <span className="taerin-recipe-emoji" aria-hidden="true">
            {recipe.out_emoji}
          </span>
          <span className="taerin-recipe-name">
            <b>{recipe.out_name}</b>
            <CostChips recipe={recipe} counts={counts} />
          </span>
        </button>
        <button
          type="button"
          className="taerin-recipe-go"
          disabled={short || making === recipe.id}
          onClick={() => void build(recipe)}
        >
          {making === recipe.id ? "…" : short ? "재료 부족" : "만들기"}
        </button>
      </li>
    );
  };

  const bookGroups: { kind: string; label: string; items: typeof master.items }[] = [
    { kind: "tool", label: "🧰 도구", items: master.items.filter((item) => item.kind === "tool") },
    { kind: "material", label: "🌿 원재료", items: master.items.filter((item) => item.kind === "material") },
    { kind: "part", label: "⚔️ 사냥 부품", items: master.items.filter((item) => item.kind === "part") },
    { kind: "processed", label: "⚙️ 가공품", items: master.items.filter((item) => item.kind === "processed") },
    { kind: "furniture", label: "🛋️ 가구·전자제품", items: master.items.filter((item) => item.kind === "furniture") },
    { kind: "outfit", label: "👗 옷·소품", items: master.items.filter((item) => item.kind === "outfit") },
    { kind: "weapon", label: "⚔️ 무기·갑옷", items: master.items.filter((item) => item.kind === "weapon" || item.kind === "armor") },
    { kind: "snack", label: "🍬 간식", items: master.items.filter((item) => item.kind === "snack") },
    { kind: "decor", label: "🎨 꾸미기·상점", items: master.items.filter((item) => item.kind === "decor") },
  ];

  return (
    <div className="taerin-craft-backdrop" role="presentation" onClick={onClose}>
      <div
        className="taerin-craft-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="🔨 공동 작업실"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="taerin-craft-head">
          <div>
            <h2>🔨 공동 작업실</h2>
            <p>
              채집한 재료로 가구·전자제품·간식을 만들어요
              {state ? ` · ⭐ ${state.stars}` : ""}
            </p>
          </div>
          <div className="taerin-craft-head-actions">
            {onOpenDefense ? (
              <button
                type="button"
                className="taerin-craft-defense"
                onClick={onOpenDefense}
                aria-label="방어 타워 강화 — 1~5단계"
              >
                🏰 방어 타워 강화
              </button>
            ) : null}
            <button type="button" className="taerin-sheet-close" onClick={onClose} aria-label="닫기">
              ✕
            </button>
          </div>
        </header>

        {selected ? (
          <div className="taerin-craft-detail-wrap">
            <TaerinItemDetail
              itemId={selected}
              master={master}
              counts={counts}
              qty={bag.find((entry) => entry.id === selected)?.qty}
              onClose={() => setSelected(null)}
              onGuide={onGuide}
              onBuild={(recipeId, station) => {
                const recipe = master.recipes.find((entry) => entry.id === recipeId);
                if (recipe) void build({ ...recipe, station });
              }}
              building={Boolean(making)}
            />
          </div>
        ) : (
          <>
            <nav className="taerin-craft-tabs" aria-label="공방 탭">
              {TABS.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  className={`taerin-craft-tab${tab === entry.id ? " is-on" : ""}`}
                  onClick={() => setTab(entry.id)}
                  aria-pressed={tab === entry.id}
                >
                  <span aria-hidden="true">{entry.emoji}</span> {entry.label}
                </button>
              ))}
            </nav>

            <div className="taerin-craft-body">
              {tab === "process" ? (
                <>
                  <p className="taerin-craft-note">원재료를 다듬어 가구 재료로 바꿔요.</p>
                  <ul className="taerin-recipe-list">{processRecipes.map(recipeRow)}</ul>
                </>
              ) : null}

              {tab === "build" ? (
                <>
                  <p className="taerin-craft-note">
                    완성한 가구는 <b>내 집 가구 보관함</b>으로 바로 들어가요 — 가방에서 옮길 필요 없이
                    집에서 바로 놓을 수 있어요.
                  </p>
                  <ul className="taerin-recipe-list">{buildRecipes.map(recipeRow)}</ul>
                </>
              ) : null}

              {tab === "outfit" ? (
                <>
                  <p className="taerin-craft-note">
                    완성한 옷·소품은 <b>내 집 옷장</b>에 바로 걸려요 — 옷장에서 한 번에 입을 수 있어요.
                  </p>
                  <ul className="taerin-recipe-list">{outfitRecipes.map(recipeRow)}</ul>
                </>
              ) : null}

              {tab === "gear" ? (
                <>
                  <p className="taerin-craft-note">
                    완성한 무기·갑옷은 <b>무기·갑옷 장비칸</b>으로 바로 들어가요 — 자리가 비어 있으면
                    그대로 착용합니다.
                  </p>
                  <ul className="taerin-recipe-list">{gearRecipes.map(recipeRow)}</ul>
                </>
              ) : null}

              {tab === "forge" ? (
                <TaerinForgeSheet identity={identity} embedded onToast={onToast} />
              ) : null}

              {tab === "relic" ? <TaerinRelicPanel rev={bag.length} /> : null}

              {tab === "snack" ? (
                <>
                  <p className="taerin-craft-note">간식을 먹으면 하루 한 번 ⭐ 별 1개를 받아요.</p>
                  <ul className="taerin-recipe-list">{snackRecipes.map(recipeRow)}</ul>
                </>
              ) : null}

              {tab === "bag" ? (
                bag.length === 0 ? (
                  <p className="taerin-craft-empty">
                    가방이 비었어요. 마을 외곽에서 🌳 나무·⛏️ 광맥을 캐 보세요!
                  </p>
                ) : (
                  <ul className="taerin-bag-list">
                    {bag.map((entry) => (
                      <li key={entry.id} className={`taerin-bag-row is-${entry.kind}`}>
                        <button type="button" className="taerin-bag-main" onClick={() => setSelected(entry.id)}>
                          <span aria-hidden="true">{entry.emoji}</span>
                          <b>{entry.name}</b>
                          <em>×{entry.qty}</em>
                        </button>
                        {entry.kind === "snack" ? (
                          <button type="button" className="taerin-bag-eat" onClick={() => void eat(entry)}>
                            먹기
                          </button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )
              ) : null}

              {tab === "book" ? (
                <div className="taerin-book">
                  {bookGroups.map((group) =>
                    group.items.length === 0 ? null : (
                      <section key={group.kind} className="taerin-book-group">
                        <h4>{group.label}</h4>
                        <ul className="taerin-book-grid">
                          {group.items.map((item) => (
                            <li key={item.id}>
                              <button type="button" onClick={() => setSelected(item.id)} title={item.name}>
                                <span aria-hidden="true">{item.emoji}</span>
                                <b>{item.name}</b>
                                <em>{(counts[item.id] ?? 0) > 0 ? `×${counts[item.id]}` : ""}</em>
                              </button>
                            </li>
                          ))}
                        </ul>
                      </section>
                    ),
                  )}
                </div>
              ) : null}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default TaerinCraftSheet;
