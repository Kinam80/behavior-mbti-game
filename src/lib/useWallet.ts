/**
 * ⭐ 내 별 지갑을 화면에서 같이 보는 작은 훅.
 *
 * - 아바타(닉네임 + 접속 키)가 없으면 서버를 부르지 않고 `identity: null` 로 둡니다.
 * - 지갑은 모듈 한 곳(`taerinEconomy`)에 캐시되어, 출석·구매·선물 뒤에 자동으로 새로 고칩니다.
 */

import { useCallback, useEffect, useState } from "react";
import {
  EconomyError,
  fetchWallet,
  getCachedWallet,
  myIdentity,
  subscribeWallet,
  type Identity,
  type Wallet,
} from "./taerinEconomy";

export interface WalletState {
  identity: Identity | null;
  wallet: Wallet | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<Wallet | null>;
}

export function useWallet(): WalletState {
  const [identity] = useState<Identity | null>(() => myIdentity());
  const [wallet, setWallet] = useState<Wallet | null>(() => getCachedWallet());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => subscribeWallet(setWallet), []);

  const refresh = useCallback(async () => {
    if (!identity) return null;
    setLoading(true);
    try {
      const next = await fetchWallet(identity);
      setError(null);
      return next;
    } catch (caught) {
      setError(caught instanceof EconomyError ? caught.message : "별 지갑을 불러오지 못했어요");
      return null;
    } finally {
      setLoading(false);
    }
  }, [identity]);

  useEffect(() => {
    if (!identity) return;
    if (wallet && wallet.nickname === identity.nickname) return;
    void refresh();
    // 아바타를 새로 만들고 돌아온 경우에도 지갑을 새로 받습니다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identity]);

  return { identity, wallet, loading, error, refresh };
}
