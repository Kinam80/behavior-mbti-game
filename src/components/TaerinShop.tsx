/**
 * 🛒 별 상점 — 건물마다 다른 아이템을 별로 삽니다.
 *
 * - 학교 매점 · 독서실 문구점 · 휴게실 상점 · 색깔 마을 화방 · 집 꾸미기 가게
 * - 모든 아이템을 공짜로 주지 않습니다. 별(2~5개)을 모아야 하나씩 삽니다.
 * - 이미 가진 것은 다시 사지 않습니다(별을 쓰지 않음).
 */

import { useCallback, useEffect, useState } from "react";
import {
  EconomyError,
  announceReward,
  buyItem,
  fetchShop,
  type Identity,
  type ShopCatalog,
  type Wallet,
} from "../lib/taerinEconomy";
import { playTownSound } from "../lib/taerinTownAudio";

export interface TaerinShopProps {
  open: boolean;
  onClose: () => void;
  identity: Identity | null;
  wallet: Wallet | null;
  onWallet: (wallet: Wallet) => void;
  onNeedAvatar: () => void;
  /** 산 물건을 바로 놓아 볼 수 있게 알려 줍니다 */
  onBought?: (itemId: string) => void;
}

export function TaerinShop({
  open,
  onClose,
  identity,
  wallet,
  onWallet,
  onNeedAvatar,
  onBought,
}: TaerinShopProps) {
  const [catalog, setCatalog] = useState<ShopCatalog | null>(null);
  const [tab, setTab] = useState("school");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const next = await fetchShop();
      setCatalog(next);
    } catch (caught) {
      setError(caught instanceof EconomyError ? caught.message : "상점을 열지 못했어요");
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    setNotice(null);
    setError(null);
    void load();
  }, [open, load]);

  if (!open) return null;

  const owned = new Set((wallet?.inventory ?? []).map((item) => item.id));
  const stars = wallet?.stars ?? 0;
  const counter = catalog?.counters.find((entry) => entry.id === tab) ?? catalog?.counters[0];

  const buy = async (itemId: string) => {
    if (!identity || busy) return;
    setBusy(itemId);
    setError(null);
    try {
      const result = await buyItem(identity, itemId);
      if (result.wallet) onWallet({ ...(wallet as Wallet), ...result.wallet });
      if (result.bought && result.item) {
        playTownSound("sparkle");
        announceReward({
          emoji: result.item.emoji,
          title: `${result.item.name}을(를) 샀어요!`,
          label: result.item.slot === "music" ? "내 집에서 곡을 골라요" : "마이홈에서 꺼내 놓아요",
        });
        setNotice(`${result.item.emoji} ${result.item.name} — 별 ${result.item.price}개 사용`);
        onBought?.(result.item.id);
      }
    } catch (caught) {
      setError(caught instanceof EconomyError ? caught.message : "사지 못했어요");
    } finally {
      setBusy("");
    }
  };

  return (
    <div
      className="taerin-world-sheet-wrap"
      role="dialog"
      aria-modal="true"
      aria-label="별 상점"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="taerin-world-sheet taerin-shop">
        <header className="taerin-world-sheet-head">
          <h2>🛒 별 상점</h2>
          <button type="button" onClick={onClose} aria-label="상점 닫기">
            ✕
          </button>
        </header>

        {!identity ? (
          <div className="taerin-wallet-empty">
            <p>
              상점은 <b>아바타를 만든 닉네임</b>으로 별을 모아 이용해요.
            </p>
            <button type="button" className="btn btn--primary" onClick={onNeedAvatar}>
              🧑‍🎨 아바타 만들기
            </button>
          </div>
        ) : (
          <>
            <div className="taerin-shop-top">
              <span className="taerin-shop-stars" aria-label={`가진 별 ${stars}개`}>
                ⭐ <b>{stars}</b>
              </span>
              <span className="taerin-shop-home">
                출석·건물 첫 이용·업적으로 모아요
              </span>
            </div>

            <div className="taerin-shop-tabs" role="tablist" aria-label="상점 진열대">
              {(catalog?.counters ?? []).map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  role="tab"
                  aria-selected={counter?.id === entry.id}
                  className={counter?.id === entry.id ? "is-on" : ""}
                  onClick={() => setTab(entry.id)}
                >
                  <span aria-hidden="true">{entry.emoji}</span> {entry.name}
                </button>
              ))}
            </div>

            {notice ? (
              <p className="taerin-shop-notice" role="status">
                {notice}
              </p>
            ) : null}
            {error ? (
              <p className="taerin-mail-error" role="status">
                {error}
              </p>
            ) : null}

            {counter ? (
              <>
                <p className="taerin-shop-hint">
                  {counter.emoji} {counter.hint}
                </p>
                <ul className="taerin-shop-grid">
                  {counter.items.map((item) => {
                    const have = owned.has(item.id);
                    const short = !have && stars < item.price;
                    return (
                      <li key={item.id} className={`taerin-shop-item${have ? " is-owned" : ""}`}>
                        <span className="taerin-shop-emoji" aria-hidden="true">
                          {item.emoji}
                        </span>
                        <b>{item.name}</b>
                        <em>{item.desc}</em>
                        <span className="taerin-shop-price">⭐ {item.price}</span>
                        <button
                          type="button"
                          className="btn btn--primary taerin-shop-buy"
                          onClick={() => void buy(item.id)}
                          disabled={have || short || busy === item.id}
                        >
                          {have
                            ? "✅ 있어요"
                            : short
                              ? `별 ${item.price - stars}개 부족`
                              : busy === item.id
                                ? "사는 중…"
                                : "사기"}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : (
              <p className="taerin-mail-empty">상점을 가져오는 중…</p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
