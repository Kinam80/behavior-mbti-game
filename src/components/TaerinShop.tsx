/**
 * 🛒 별 상점 — 건물마다 다른 아이템을 별로 삽니다.
 *
 * - 학교 매점 · 독서실 문구점 · 휴게실 상점 · 색깔 마을 화방 · 집 꾸미기 가게 · 🧑‍🎨 코디 상점
 * - 모든 아이템을 공짜로 주지 않습니다. 별(2~5개)을 모아야 하나씩 삽니다.
 * - 이미 가진 것은 다시 사지 않습니다(별을 쓰지 않음).
 * - 💞 v3.7.0 — **⭐ 친구 별 전용 코너**가 함께 있습니다. 하트 10개를 합쳐 만든 친구 별로
 *   커플 코디(1+1: 1개는 나, 1개는 친구)와 우정 가구를 삽니다. 친구 별은 일반 별과 다릅니다.
 */

import { useCallback, useEffect, useState } from "react";
import {
  EconomyError,
  announceReward,
  buyItem,
  fetchShop,
  type EconomyItem,
  type Identity,
  type ShopCatalog,
  type ShopCounter,
  type Wallet,
} from "../lib/taerinEconomy";
import {
  HeartsError,
  buyFriendshipItem,
  fetchFriendshipShop,
  fetchHearts,
  type HeartWallet,
} from "../lib/taerinHearts";
import { fetchFriends, myFriendIdentity } from "../lib/taerinFriends";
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
  /** v3.7.0 — 친구 별·하트가 바뀌면 알려 줍니다(마을 메뉴 배지) */
  onHearts?: (wallet: HeartWallet) => void;
  /** 🛒 마을 상점 안에 넣을 때 — 바깥 어두운 판·닫기 단추 없이 내용만 */
  embedded?: boolean;
  initialTab?: string;
}

const FRIEND_HEARTS_TAB = "friendship";

export function TaerinShop({
  open,
  onClose,
  identity,
  wallet,
  onWallet,
  onNeedAvatar,
  onBought,
  onHearts,
  embedded = false,
  initialTab = "school",
}: TaerinShopProps) {
  const [catalog, setCatalog] = useState<ShopCatalog | null>(null);
  const [friendship, setFriendship] = useState<ShopCounter | null>(null);
  const [hearts, setHearts] = useState<HeartWallet | null>(null);
  const [friendNames, setFriendNames] = useState<string[]>([]);
  const [friendTo, setFriendTo] = useState("");
  const [tab, setTab] = useState(initialTab);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const next = await fetchShop();
      setCatalog(next);
      const friendShop = await fetchFriendshipShop().catch(() => null);
      const counter = friendShop?.counters?.[0];
      setFriendship(counter ? { ...counter } : null);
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
    setTab(initialTab);
    void load();
  }, [open, load, initialTab]);

  useEffect(() => {
    if (!open || !identity) return;
    void fetchHearts(identity)
      .then((next) => {
        setHearts(next);
        onHearts?.(next);
      })
      .catch(() => undefined);
    const friend = myFriendIdentity();
    if (friend) {
      void fetchFriends(friend)
        .then((state) => {
          const names = state.friends.map((entry) => entry.nickname);
          setFriendNames(names);
          setFriendTo((current) => current || names[0] || "");
        })
        .catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, identity?.nickname]);

  if (!open) return null;

  const owned = new Set((wallet?.inventory ?? []).map((item) => item.id));
  const stars = wallet?.stars ?? 0;
  const friendStars = hearts?.friendship_stars ?? 0;
  const counters: ShopCounter[] = [...(catalog?.counters ?? []), ...(friendship ? [friendship] : [])];
  const counter = counters.find((entry) => entry.id === tab) ?? counters[0];
  const isFriendCounter = counter?.id === FRIEND_HEARTS_TAB;

  const buy = async (item: EconomyItem) => {
    if (!identity || busy) return;
    setBusy(item.id);
    setError(null);
    try {
      if (item.currency === "friendship") {
        const result = await buyFriendshipItem(identity, item.id, item.pair ? friendTo : "");
        if (result.wallet) {
          setHearts(result.wallet);
          onHearts?.(result.wallet);
        }
        if (result.bought && result.item) {
          playTownSound("sparkle");
          announceReward({
            emoji: result.item.emoji,
            title: `${result.item.name}을(를) 샀어요!`,
            label: result.gifted_to ? `${result.gifted_to} 님에게도 하나 보냈어요` : "내 집 옷장에서 갈아입어요",
          });
          setNotice(result.message || `${result.item.emoji} ${result.item.name} — ⭐ 친구 별 ${result.item.price}개 사용`);
          if (result.item.slot !== "furniture") onBought?.(result.item.id);
        }
        return;
      }
      const result = await buyItem(identity, item.id);
      if (result.wallet) onWallet({ ...(wallet as Wallet), ...result.wallet });
      if (result.bought && result.item) {
        playTownSound("sparkle");
        announceReward({
          emoji: result.item.emoji,
          title: `${result.item.name}을(를) 샀어요!`,
          label:
            result.item.slot === "music"
              ? "내 집에서 곡을 골라요"
              : result.item.slot === "cosmetic"
                ? "내 집 옷장에 넣고 갈아입어요"
                : "마이홈에서 꺼내 놓아요",
        });
        setNotice(`${result.item.emoji} ${result.item.name} — 별 ${result.item.price}개 사용`);
        if (result.item.slot !== "cosmetic") onBought?.(result.item.id);
      }
    } catch (caught) {
      setError(
        caught instanceof EconomyError || caught instanceof HeartsError
          ? caught.message
          : "사지 못했어요",
      );
    } finally {
      setBusy("");
    }
  };

  return (
    <div
      className={embedded ? "taerin-shop-embedded" : "taerin-world-sheet-wrap"}
      role={embedded ? "region" : "dialog"}
      aria-modal={embedded ? undefined : true}
      aria-label="별 상점"
      onClick={
        embedded
          ? undefined
          : (event) => {
              if (event.target === event.currentTarget) onClose();
            }
      }
    >
      <div className={embedded ? "taerin-shop taerin-shop--embedded" : "taerin-world-sheet taerin-shop"}>
        {embedded ? null : (
          <header className="taerin-world-sheet-head">
            <h2>🛒 별 상점</h2>
            <button type="button" onClick={onClose} aria-label="상점 닫기">
              ✕
            </button>
          </header>
        )}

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
              <span className="taerin-shop-stars is-friend" aria-label={`가진 친구 별 ${friendStars}개`}>
                ⭐ 친구 별 <b>{friendStars}</b>
              </span>
              <span className="taerin-shop-home">출석·건물·업적 + 💗 하트 10개</span>
            </div>

            <div className="taerin-shop-tabs" role="tablist" aria-label="상점 진열대">
              {counters.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  role="tab"
                  aria-selected={counter?.id === entry.id}
                  className={`${counter?.id === entry.id ? "is-on" : ""}${entry.id === FRIEND_HEARTS_TAB ? " is-friend" : ""}`}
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

            {isFriendCounter ? (
              <div className="taerin-shop-couple">
                <span>💞 1+1 커플 아이템은 함께 입을 친구를 골라 주세요</span>
                {friendNames.length ? (
                  <select
                    value={friendTo}
                    onChange={(event) => setFriendTo(event.target.value)}
                    aria-label="함께 입을 친구"
                  >
                    <option value="">나만 (1개)</option>
                    {friendNames.map((name) => (
                      <option key={name} value={name}>
                        {name} 님에게도 하나
                      </option>
                    ))}
                  </select>
                ) : (
                  <em>친구를 먼저 등록하면 1+1로 하나 더 보낼 수 있어요</em>
                )}
                <span className="taerin-shop-hearts">
                  💗 {hearts?.hearts ?? 0}/10 · 10개면 ⭐ 친구 별 1개
                </span>
              </div>
            ) : null}

            {counter ? (
              <>
                <p className="taerin-shop-hint">
                  {counter.emoji} {counter.hint}
                </p>
                <ul className="taerin-shop-grid">
                  {counter.items.map((item) => {
                    const have = owned.has(item.id);
                    const price = item.price;
                    const short = !have && (item.currency === "friendship" ? friendStars < price : stars < price);
                    return (
                      <li
                        key={item.id}
                        className={`taerin-shop-item${have ? " is-owned" : ""}${item.slot === "cosmetic" ? " is-cosmetic" : ""}`}
                      >
                        <span className="taerin-shop-emoji" aria-hidden="true">
                          {item.emoji}
                        </span>
                        <b>{item.name}</b>
                        <em>{item.desc}</em>
                        {item.pair ? <span className="taerin-shop-pair">1+1</span> : null}
                        <span className="taerin-shop-price">
                          {item.currency === "friendship" ? "⭐ 친구 별" : "⭐"} {price}
                        </span>
                        <button
                          type="button"
                          className="btn btn--primary taerin-shop-buy"
                          onClick={() => void buy(item)}
                          disabled={have || short || busy === item.id}
                        >
                          {have
                            ? "✅ 있어요"
                            : short
                              ? `${item.currency === "friendship" ? "친구 별" : "별"} ${price - (item.currency === "friendship" ? friendStars : stars)}개 부족`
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
