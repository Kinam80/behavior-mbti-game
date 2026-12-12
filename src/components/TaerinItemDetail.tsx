/**
 * 🔎 아이템 상세 — **[획득 경로] 와 하위 재료 역추적 트리**.
 *
 * 공방·가방·도감·내 집/친구 집 가구를 눌렀을 때 같은 창을 씁니다.
 *   벽걸이 TV → 판자 → 원목 → 🌲 속삭임의 숲 · 큰 참나무
 * 잎(채집·사냥)마다 `[📍 길 안내]` 가 붙어 3D 필드의 그 자리로 데려갑니다.
 */

import { useMemo, useState } from "react";
import {
  describePath,
  guideTargetFor,
  itemById,
  missingLeaves,
  pathEmoji,
  recipeByOut,
  traceTree,
  type CraftItem,
  type CraftMaster,
  type CraftPath,
  type GuideTarget,
  type TraceNode,
} from "../lib/taerinCraft";

export interface TaerinItemDetailProps {
  itemId: string;
  master: CraftMaster;
  counts?: Record<string, number>;
  qty?: number;
  onClose: () => void;
  onGuide?: (target: GuideTarget) => void;
  /** 공방에서 바로 만들 수 있으면 이 버튼을 보여 줍니다 */
  onBuild?: (recipeId: string, station: "process" | "build") => void;
  building?: boolean;
}

function PathRow({
  path,
  itemName,
  onGuide,
}: {
  path: CraftPath;
  itemName: string;
  onGuide?: (target: GuideTarget) => void;
}) {
  const target = guideTargetFor(path, itemName);
  return (
    <li className={`taerin-path-row is-${path.kind}`}>
      <span className="taerin-path-emoji" aria-hidden="true">
        {pathEmoji(path)}
      </span>
      <span className="taerin-path-text">
        <b>{path.kind === "gather" ? "채집" : path.kind === "hunt" ? "사냥" : path.kind === "craft" ? "제작" : path.kind === "shop" ? "상점" : "기본"}</b>
        <em>{describePath(path)}</em>
      </span>
      {target && onGuide ? (
        <button
          type="button"
          className="taerin-path-go"
          onClick={() => onGuide(target)}
          aria-label={`${target.label} 로 길 안내`}
        >
          📍 길 안내
        </button>
      ) : null}
    </li>
  );
}

/** 역추적 트리 — 레시피가 있으면 펼치고, 잎에서 채집/사냥 자리를 보여 줍니다. */
function TraceBranch({
  node,
  counts,
  itemNameOf,
  onGuide,
  depth = 0,
}: {
  node: TraceNode;
  counts: Record<string, number>;
  itemNameOf: (id: string) => string;
  onGuide?: (target: GuideTarget) => void;
  depth?: number;
}) {
  const have = counts[node.item] ?? 0;
  const short = have < node.qty;
  const leaves = node.children.length === 0;
  return (
    <li className={`taerin-trace-node${short ? " is-short" : ""}`} style={{ ["--depth" as string]: depth }}>
      <div className="taerin-trace-line">
        <span className="taerin-trace-emoji" aria-hidden="true">
          {node.emoji}
        </span>
        <b>{node.name}</b>
        <span className="taerin-trace-need">
          {node.qty}개 필요 · 가진 것 {have}개
        </span>
      </div>
      {leaves ? (
        <ul className="taerin-trace-paths">
          {node.paths.length === 0 ? (
            <li className="taerin-path-row is-none">
              <span className="taerin-path-emoji" aria-hidden="true">
                🎁
              </span>
              <span className="taerin-path-text">
                <em>기본으로 가지고 있어요</em>
              </span>
            </li>
          ) : (
            node.paths.map((path, index) => (
              <PathRow
                key={`${node.item}-${index}`}
                path={path}
                itemName={itemNameOf(node.item)}
                onGuide={onGuide}
              />
            ))
          )}
        </ul>
      ) : (
        <ul className="taerin-trace-children">
          {node.children.map((child, index) => (
            <TraceBranch
              key={`${child.item}-${index}`}
              node={child}
              counts={counts}
              itemNameOf={itemNameOf}
              onGuide={onGuide}
              depth={depth + 1}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

export function TaerinItemDetail({
  itemId,
  master,
  counts = {},
  qty,
  onClose,
  onGuide,
  onBuild,
  building = false,
}: TaerinItemDetailProps) {
  const item: CraftItem | undefined = itemById(master, itemId);
  const recipe = recipeByOut(master, itemId);
  const [showTrace, setShowTrace] = useState(true);
  const tree = useMemo(() => traceTree(master, itemId, 3), [master, itemId]);
  const leaves = useMemo(() => missingLeaves(tree, counts), [tree, counts]);
  const nameOf = (id: string) => itemById(master, id)?.name ?? id;

  return (
    <div className="taerin-detail" role="dialog" aria-label={`${item?.name ?? itemId} 자세히`}>
      <header className="taerin-detail-head">
        <span className="taerin-detail-emoji" aria-hidden="true">
          {item?.emoji ?? "❔"}
        </span>
        <div>
          <h3>{item?.name ?? itemId}</h3>
          <p>
            {item?.kind_name ?? "아이템"}
            {qty !== undefined ? ` · 가방에 ${qty}개` : ""}
          </p>
        </div>
        <button type="button" className="taerin-sheet-close" onClick={onClose} aria-label="닫기">
          ✕
        </button>
      </header>
      {item?.desc ? <p className="taerin-detail-desc">{item.desc}</p> : null}

      <section className="taerin-detail-block">
        <h4>획득 경로</h4>
        <ul className="taerin-path-list">
          {item && item.paths.length > 0 ? (
            item.paths.map((path, index) => (
              <PathRow key={index} path={path} itemName={item.name} onGuide={onGuide} />
            ))
          ) : (
            <li className="taerin-path-row is-none">
              <span className="taerin-path-emoji" aria-hidden="true">
                ❔
              </span>
              <span className="taerin-path-text">
                <em>아직 얻는 길이 없어요</em>
              </span>
            </li>
          )}
        </ul>
      </section>

      {recipe ? (
        <section className="taerin-detail-block">
          <h4>
            만드는 재료 <span className="taerin-detail-tag">{recipe.station === "process" ? "1차 가공" : "공방 제작"} 🔨</span>
          </h4>
          <ul className="taerin-cost-list">
            {recipe.cost.map((cost) => {
              const have = counts[cost.item] ?? 0;
              const short = have < cost.qty;
              return (
                <li key={cost.item} className={short ? "is-short" : "is-ok"}>
                  <span aria-hidden="true">{cost.emoji}</span>
                  <b>{cost.name}</b>
                  <em>
                    {have} / {cost.qty}
                  </em>
                </li>
              );
            })}
          </ul>
          {leaves.length > 0 ? (
            <p className="taerin-detail-hint">
              🧭 모자란 재료: {leaves.map((leaf) => `${leaf.emoji} ${leaf.name}`).join(", ")}
            </p>
          ) : null}
          {onBuild ? (
            <button
              type="button"
              className="taerin-detail-build"
              disabled={building || leaves.length > 0}
              onClick={() => onBuild(recipe.id, recipe.station)}
            >
              {leaves.length > 0 ? "재료가 모자라요" : building ? "만드는 중…" : `🔨 ${recipe.out_name} 만들기`}
            </button>
          ) : null}
        </section>
      ) : null}

      <section className="taerin-detail-block">
        <button
          type="button"
          className="taerin-detail-toggle"
          onClick={() => setShowTrace((value) => !value)}
          aria-expanded={showTrace}
        >
          🧭 하위 재료 역추적 {showTrace ? "접기" : "펼치기"}
        </button>
        {showTrace ? (
          <ul className="taerin-trace">
            <TraceBranch node={tree} counts={counts} itemNameOf={nameOf} onGuide={onGuide} />
          </ul>
        ) : null}
      </section>
    </div>
  );
}

export default TaerinItemDetail;
