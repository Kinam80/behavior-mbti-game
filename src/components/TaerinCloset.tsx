/**
 * 👗 내 집 옷장 (v3.7.0).
 *
 * - 상점에서 산 코디 아이템을 **가방 ↔ 옷장**으로 옮기고, 옷장에서 **바로 갈아입습니다**.
 * - 입으면 아바타(내 집 3D·마을 3D)가 그 자리에서 바뀝니다 — 새로고침 없이 미리 보며 꾸미기.
 * - 서버: `/api/taerin/hearts/closet`. 닉네임 + 접속 키는 아바타와 같습니다.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import type { AvatarParts, AvatarSlot } from "../lib/taerinAvatar";
import { loadStoredAvatar, saveAvatarToServer, storeAvatar } from "../lib/taerinAvatar";
import {
  CLOSET_FILTERS,
  applyCosmetic,
  loadClosetCache,
  storeClosetCache,
} from "../lib/taerinCloset";
import {
  HeartsError,
  fetchCloset,
  moveClosetItem,
  wearClosetItem,
  type ClosetState,
} from "../lib/taerinHearts";
import type { Identity } from "../lib/taerinEconomy";
import { playTownSound } from "../lib/taerinTownAudio";

export interface TaerinClosetProps {
  identity: Identity | null;
  parts: AvatarParts;
  onParts: (parts: AvatarParts) => void;
  onNeedAvatar: () => void;
  onChanged?: (state: ClosetState) => void;
}

export function TaerinCloset({ identity, parts, onParts, onNeedAvatar, onChanged }: TaerinClosetProps) {
  const [state, setState] = useState<ClosetState | null>(() => loadClosetCache());
  const [filter, setFilter] = useState<string>("all");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const apply = useCallback((next: ClosetState) => {
    setState(next);
    storeClosetCache(next);
    onChanged?.(next);
  }, [onChanged]);

  useEffect(() => {
    if (!identity) return;
    let alive = true;
    void fetchCloset(identity)
      .then((next) => {
        if (alive) apply(next);
      })
      .catch((caught) => {
        if (alive) setError(caught instanceof HeartsError ? caught.message : "옷장을 열지 못했어요");
      });
    return () => {
      alive = false;
    };
  }, [identity?.nickname, apply]);

  const wear = useCallback(
    async (itemId: string) => {
      if (!identity || busy) return;
      setBusy(itemId);
      setError(null);
      try {
        const result = await wearClosetItem(identity, itemId);
        const nextParts = applyCosmetic(parts, result);
        storeAvatar({ version: 1, parts: nextParts });
        onParts(nextParts);
        void saveAvatarToServer({
          nickname: identity.nickname,
          key: identity.key,
          config: { version: 1, parts: nextParts },
        }).catch(() => undefined);
        playTownSound("sparkle");
        setNotice(result.message);
      } catch (caught) {
        setError(caught instanceof HeartsError ? caught.message : "입지 못했어요");
      } finally {
        setBusy("");
      }
    },
    [busy, identity, onParts, parts],
  );

  const move = useCallback(
    async (itemId: string, to: "closet" | "bag") => {
      if (!identity || busy) return;
      setBusy(itemId);
      setError(null);
      try {
        const next = await moveClosetItem(identity, itemId, to);
        apply(next);
        setNotice(to === "closet" ? "👗 옷장에 넣었어요" : "🎒 가방에 넣었어요");
      } catch (caught) {
        setError(caught instanceof HeartsError ? caught.message : "옮기지 못했어요");
      } finally {
        setBusy("");
      }
    },
    [apply, busy, identity],
  );

  const filtered = useMemo(() => {
    const list = state?.closet ?? [];
    if (filter === "all") return list;
    return list.filter((item) => item.part === filter);
  }, [state?.closet, filter]);

  if (!identity) {
    return (
      <div className="taerin-closet-empty">
        <p>옷장은 아바타를 만든 닉네임으로 열려요.</p>
        <button type="button" className="btn btn--primary" onClick={onNeedAvatar}>
          🧑‍🎨 아바타 만들기
        </button>
      </div>
    );
  }

  return (
    <div className="taerin-closet" aria-label="내 집 옷장">
      <div className="taerin-closet-head">
        <span>👗 옷장 {state?.closet.length ?? 0}벌 · 🎒 가방 {state?.bag.length ?? 0}</span>
        <em>옷장에서 누르면 바로 입어요 — 3D 방에서 그 자리에 바뀝니다</em>
      </div>

      <div className="taerin-closet-tabs" role="tablist" aria-label="옷 종류">
        {CLOSET_FILTERS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            aria-selected={filter === entry.id}
            className={filter === entry.id ? "is-on" : ""}
            onClick={() => setFilter(entry.id)}
          >
            {entry.label}
          </button>
        ))}
      </div>

      {notice ? (
        <p className="taerin-closet-notice" role="status">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p className="taerin-closet-error" role="status">
          {error}
        </p>
      ) : null}

      {filtered.length ? (
        <ul className="taerin-closet-grid">
          {filtered.map((item) => (
            <li key={item.id} className="taerin-closet-item">
              <span className="taerin-closet-emoji" aria-hidden="true">
                {item.emoji}
              </span>
              <b>{item.name}</b>
              <em>{item.desc}</em>
              <div className="taerin-closet-actions">
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => void wear(item.id)}
                  disabled={busy === item.id}
                >
                  {busy === item.id ? "…" : "입기"}
                </button>
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => void move(item.id, "bag")}
                  disabled={busy === item.id}
                >
                  🎒 가방으로
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="taerin-closet-empty-text">
          옷장이 비었어요 — 🛒 상점의 <b>🧑‍🎨 코디 상점</b>에서 옷·모자·안경·날개·가방을 사서 넣어 보세요.
        </p>
      )}

      {(state?.bag.length ?? 0) > 0 ? (
        <div className="taerin-closet-bag">
          <h4>🎒 가방 속 코디 — 옷장에 넣으면 집에서 갈아입을 수 있어요</h4>
          <ul className="taerin-closet-bag-list">
            {(state?.bag ?? []).map((item) => (
              <li key={item.id}>
                <span aria-hidden="true">{item.emoji}</span>
                <b>{item.name}</b>
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => void move(item.id, "closet")}
                  disabled={busy === item.id}
                >
                  👗 옷장에 넣기
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

/** 옷장에서 입은 코디가 그대로 보이는지 — 검사·테스트가 읽는 작은 도우미 */
export function currentAvatarParts(): AvatarParts {
  return loadStoredAvatar().parts;
}

export type { AvatarSlot };
