/**
 * 🛒 마을 상점 (v3.7.0) — **모든 구매 기능 한 곳**.
 *
 * 2026-12-13 지시: "마을 상점 = 검은별 교환소 · 일반 별 상점 · 우정별 상점을 한곳에.
 * 공동 작업실 = 제작·강화(제련소·방어선)만."
 *
 * 탭
 * - ⭐ 별 상점 : 코디(옷·모자·안경·날개·가방)·가구·벽지·바닥·음악
 * - 💗 우정 상점 : 하트 10개 → ⭐ 친구 별, 커플 코디 1+1·우정 가구
 * - ★ 교환소 : 검은별로 변신 물약·무기·갑옷·희귀 가구 (마을 방어에서 옮겨 온 코너)
 */

import { useCallback, useEffect, useState } from "react";
import { TaerinShop } from "./TaerinShop";
import type { Identity, Wallet } from "../lib/taerinEconomy";
import {
  FALLBACK_SHOP,
  exchangeShopItem,
  fetchDefenseState,
  type DefenseState,
  type ShopEntry,
} from "../lib/taerinDefense";
import type { HeartWallet } from "../lib/taerinHearts";
import { playTownSound } from "../lib/taerinTownAudio";

export interface TaerinMarketProps {
  open: boolean;
  onClose: () => void;
  identity: Identity | null;
  wallet: Wallet | null;
  onWallet: (wallet: Wallet) => void;
  onNeedAvatar: () => void;
  onBought?: (itemId: string) => void;
  onHearts?: (wallet: HeartWallet) => void;
  onEquipped?: (equipment: DefenseState["equipment"]) => void;
  onToast: (message: string) => void;
  initialTab?: MarketTab;
}

export type MarketTab = "star" | "friend" | "exchange";

export function TaerinMarket({
  open,
  onClose,
  identity,
  wallet,
  onWallet,
  onNeedAvatar,
  onBought,
  onHearts,
  onEquipped,
  onToast: _onToast,
  initialTab = "star",
}: TaerinMarketProps) {
  const [tab, setTab] = useState<MarketTab>(initialTab);
  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);
  const [defense, setDefense] = useState<DefenseState | null>(null);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const loadDefense = useCallback(async () => {
    if (!identity) return;
    try {
      setDefense(await fetchDefenseState(identity));
    } catch {
      /* 교환소는 서버가 잠시 쉬어도 별 상점은 그대로 */
    }
  }, [identity?.nickname]);

  useEffect(() => {
    if (!open || tab !== "exchange") return;
    void loadDefense();
  }, [open, tab, loadDefense]);

  if (!open) return null;

  const stars = defense?.dark_stars ?? 0;
  const owned = defense?.owned ?? {};

  const exchange = async (entry: ShopEntry) => {
    if (!identity) {
      onNeedAvatar();
      return;
    }
    if (busy) return;
    setBusy(entry.id);
    setError(null);
    try {
      const result = await exchangeShopItem(identity, entry.id);
      setNotice(result.message);
      playTownSound("sparkle");
      await loadDefense();
      if (result && (entry.kind === "weapon" || entry.kind === "armor")) {
        const fresh = await fetchDefenseState(identity).catch(() => null);
        if (fresh) onEquipped?.(fresh.equipment);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "교환하지 못했어요");
    } finally {
      setBusy("");
    }
  };

  return (
    <div
      className="taerin-world-sheet-wrap"
      role="dialog"
      aria-modal="true"
      aria-label="마을 상점"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="taerin-world-sheet taerin-market">
        <header className="taerin-world-sheet-head">
          <h2>🛒 마을 상점</h2>
          <button type="button" onClick={onClose} aria-label="상점 닫기">
            ✕
          </button>
        </header>

        <nav className="taerin-market-tabs" role="tablist" aria-label="상점 종류">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "star"}
            className={tab === "star" ? "is-on" : ""}
            onClick={() => setTab("star")}
          >
            ⭐ 별 상점
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "friend"}
            className={tab === "friend" ? "is-on" : ""}
            onClick={() => setTab("friend")}
          >
            💗 우정 상점
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "exchange"}
            className={tab === "exchange" ? "is-on" : ""}
            onClick={() => setTab("exchange")}
          >
            ★ 교환소
          </button>
        </nav>

        <div className="taerin-market-body">
          {!identity ? (
            <div className="taerin-wallet-empty">
              <p>상점은 아바타를 만든 닉네임으로 이용해요.</p>
              <button type="button" className="btn btn--primary" onClick={onNeedAvatar}>
                🧑‍🎨 아바타 만들기
              </button>
            </div>
          ) : tab === "exchange" ? (
            <section className="taerin-market-exchange" aria-label="검은별 교환소">
              <div className="taerin-market-exchange-top">
                <span>★ 검은별 <b>{stars}</b></span>
                <em>웨이브 방어·소굴 토벌로 모아요</em>
              </div>
              {notice ? <p className="taerin-shop-notice" role="status">{notice}</p> : null}
              {error ? <p className="taerin-mail-error" role="status">{error}</p> : null}
              {FALLBACK_SHOP.sections.map((section) => (
                <div key={section.id} className="taerin-market-section">
                  <h3>
                    {section.emoji} {section.name}
                  </h3>
                  <ul className="taerin-market-exchange-list">
                    {section.items.map((entry) => {
                      const have = Boolean(owned[entry.id]);
                      const short = !have && stars < entry.price;
                      return (
                        <li key={entry.id}>
                          <span className="taerin-market-emoji" aria-hidden="true">{entry.emoji}</span>
                          <div>
                            <b>{entry.name}</b>
                            <em>{entry.desc}</em>
                            {entry.kind === "weapon" || entry.kind === "armor" ? (
                              <small>
                                {entry.kind === "weapon" ? "⚔️" : "🛡️"} +{entry.kind === "weapon" ? entry.atk : entry.guard}
                              </small>
                            ) : null}
                          </div>
                          <button
                            type="button"
                            className="btn btn--primary"
                            onClick={() => void exchange(entry)}
                            disabled={have || short || busy === entry.id}
                          >
                            {have ? "✅ 있어요" : short ? `★ ${entry.price - stars} 부족` : busy === entry.id ? "…" : `★ ${entry.price} 교환`}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </section>
          ) : (
            <TaerinShop
              open
              embedded
              initialTab={tab === "friend" ? "friendship" : "style"}
              onClose={onClose}
              identity={identity}
              wallet={wallet}
              onWallet={onWallet}
              onNeedAvatar={onNeedAvatar}
              onBought={onBought}
              onHearts={onHearts}
            />
          )}
        </div>
      </div>
    </div>
  );
}
