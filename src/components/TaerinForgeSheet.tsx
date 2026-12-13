/**
 * ⚒️ 태린이 마을 — 제련소(장비 제작·강화) 패널 (v3.6.0).
 *
 * 형님 지시: *"`🔨 공동 작업실` 안에 `⚒️ 제련소` — 무기·방어구 제작 + 강화 통합."*
 * 그래서 이 패널은 **공동 작업실의 '⚒️ 제련소' 탭**과 길가 **⚒️ 강화소** 건물에서 같이 열립니다.
 *
 * - 내가 가진 무기·방어구 4종과 지금 단계(+0~+10)·능력치
 * - 다음 강화에 드는 재료·별, 성공 확률(3단계까지 안전)
 * - 강화하면 무기 = 공격↑, 방어구 = 방어↑(받는 피해↓) — 실제 전투에 바로 반영
 */

import { useCallback, useEffect, useState } from "react";
import type { Identity } from "../lib/taerinEconomy";
import {
  EnhanceError,
  chanceText,
  costText,
  enhanceItem,
  fetchEnhanceState,
  levelText,
  type EnhanceItem,
  type EnhanceState,
} from "../lib/taerinEnhance";

export interface TaerinForgeSheetProps {
  identity: Identity | null;
  onToast?: (message: string) => void;
  /** 공동 작업실 탭 안에 넣을 때 — 창 테두리 없이 */
  embedded?: boolean;
  onState?: (state: EnhanceState | null) => void;
  /** ⭐ v3.7.0 — 제련소에서 검은별 교환소로 바로 가기 */
  onOpenExchange?: () => void;
}

export function TaerinForgeSheet({ identity, onToast, embedded = false, onState, onOpenExchange }: TaerinForgeSheetProps) {
  const [state, setState] = useState<EnhanceState | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [lastMessage, setLastMessage] = useState("");

  const load = useCallback(async () => {
    if (!identity) {
      setState(null);
      return;
    }
    try {
      const next = await fetchEnhanceState(identity);
      setState(next);
      setError("");
      onState?.(next);
    } catch (caught) {
      setError(caught instanceof EnhanceError ? caught.message : "제련소를 열지 못했어요.");
    }
  }, [identity, onState]);

  useEffect(() => {
    void load();
  }, [load]);

  const forge = async (item: EnhanceItem) => {
    if (!identity || busy) return;
    setBusy(item.id);
    setLastMessage("");
    try {
      const result = await enhanceItem(item.id, identity);
      setState(result.state);
      onState?.(result.state);
      setError("");
      setLastMessage(result.message);
      onToast?.(result.message);
    } catch (caught) {
      const message = caught instanceof EnhanceError ? caught.message : "강화하지 못했어요.";
      setError(message);
    } finally {
      setBusy("");
    }
  };

  const body = (
    <div className={`taerin-forge${embedded ? " is-embedded" : ""}`}>
      <p className="taerin-forge-lede">
        ⚒️ <b>무기</b>를 강화하면 한 방이 세지고, <b>방어구</b>를 강화하면 받는 피해가 줄어요.
        3단계까지는 실패가 없고, 그 뒤로는 확률 강화예요(실패해도 단계는 그대로).
      </p>
      {!identity ? (
        <p className="taerin-forge-empty">아바타를 먼저 만들면 내 장비를 강화할 수 있어요.</p>
      ) : !state ? (
        <p className="taerin-forge-empty">{error || "제련소를 데우는 중…"}</p>
      ) : (
        <>
          {onOpenExchange ? (
            <button type="button" className="taerin-forge-exchange" onClick={onOpenExchange}>
              ⭐ 교환소 — 검은별로 변신 물약·무기·갑옷 바꾸기 →
            </button>
          ) : null}
          <div className="taerin-forge-sum">
            <span>
              ⚔️ 강화 공격 <b>+{state.attack_bonus}</b>
            </span>
            <span>
              🛡️ 강화 방어 <b>+{state.guard_bonus}</b>
            </span>
          </div>
          <ul className="taerin-forge-list">
            {state.items.map((item) => {
              const owned = item.owned;
              return (
                <li key={item.id} className={`taerin-forge-item${owned ? "" : " is-locked"}${item.maxed ? " is-max" : ""}`}>
                  <div className="taerin-forge-head">
                    <span className="taerin-forge-emoji" aria-hidden="true">
                      {item.emoji}
                    </span>
                    <div className="taerin-forge-title">
                      <b>{item.name}</b>
                      <em>{item.slot === "weapon" ? "무기 · 공격" : "방어구 · 방어"}</em>
                    </div>
                    <span className={`taerin-forge-level${item.level >= 3 ? " is-hi" : ""}`}>{levelText(item)}</span>
                  </div>
                  <div className="taerin-forge-stats">
                    <span>
                      기본 {item.slot === "weapon" ? `⚔️ ${item.base.atk}` : `🛡️ ${item.base.guard}`}
                    </span>
                    <span>
                      강화 {item.slot === "weapon" ? `⚔️ +${item.bonus.atk}` : `🛡️ +${item.bonus.guard}`}
                    </span>
                    <span className="taerin-forge-chance">{chanceText(item)}</span>
                  </div>
                  <div className="taerin-forge-cost">
                    <span>{costText(item)}</span>
                  </div>
                  <button
                    type="button"
                    className="btn btn--primary taperin-forge-btn"
                    disabled={!owned || item.maxed || Boolean(busy)}
                    onClick={() => void forge(item)}
                  >
                    {!owned
                      ? "교환소에서 먼저 바꿔요"
                      : item.maxed
                        ? "최고 단계 +10"
                        : busy === item.id
                          ? "달구는 중…"
                          : `⚒️ +${item.level + 1} 강화`}
                  </button>
                </li>
              );
            })}
          </ul>
          {lastMessage ? (
            <p className="taerin-forge-msg is-good" role="status">
              {lastMessage}
            </p>
          ) : null}
          {error ? (
            <p className="taerin-forge-msg is-error" role="status">
              {error}
            </p>
          ) : null}
        </>
      )}
    </div>
  );

  if (embedded) return body;
  return (
    <section className="taerin-forge-card" aria-label="제련소">
      <header className="taerin-forge-card-head">
        <h3>⚒️ 제련소</h3>
        <button type="button" onClick={() => void load()} aria-label="제련소 새로고침">
          ↻
        </button>
      </header>
      {body}
    </section>
  );
}
