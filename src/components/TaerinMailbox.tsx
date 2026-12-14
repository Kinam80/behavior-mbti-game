/**
 * 📮 우체통 — 받은 편지 읽기 · 선물 받기 · 새 편지 쓰기.
 *
 * - 보낸 사람: 편지를 보낸 **아바타 이름**. 답장은 그 이름에게 그대로 보냅니다.
 * - 선물: 내 가방에 있는 아이템 하나를 동봉할 수 있습니다. 보내는 순간 내 가방에서 빠지고,
 *   받는 사람이 '선물 받기'를 눌러야 그 사람 가방에 들어갑니다.
 * - 아직 읽지 않은 편지 수는 상단 바의 📮 배지로 보입니다.
 * - v3.9.9 — 받은 편지에서 **바로 답장**(보낸 사람에게 쓰기 화면)과 **지우기**를 할 수 있습니다.
 *   아직 받지 않은 선물이 담긴 편지를 지우면 선물은 보낸 사람 가방으로 돌아갑니다.
 */

import { useCallback, useEffect, useState } from "react";
import {
  EconomyError,
  announceReward,
  claimMail,
  deleteMail,
  fetchInbox,
  sendMail,
  type EconomyItem,
  type Identity,
  type MailLetter,
  type Wallet,
} from "../lib/taerinEconomy";
import { playTownSound } from "../lib/taerinTownAudio";

export interface TaerinMailboxProps {
  open: boolean;
  onClose: () => void;
  identity: Identity | null;
  wallet: Wallet | null;
  onWallet: (wallet: Wallet) => void;
  onUnread: (count: number) => void;
  onNeedAvatar: () => void;
}

const TITLE_MAX = 30;
const BODY_MAX = 400;

function whenLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hour = String(date.getHours()).padStart(2, "0");
  const minute = String(date.getMinutes()).padStart(2, "0");
  return `${month}월 ${day}일 ${hour}:${minute}`;
}

function giftChoices(wallet: Wallet | null): EconomyItem[] {
  if (!wallet) return [];
  return wallet.inventory.filter((item) => !item.basic && item.price > 0);
}

export function TaerinMailbox({
  open,
  onClose,
  identity,
  wallet,
  onWallet,
  onUnread,
  onNeedAvatar,
}: TaerinMailboxProps) {
  const [tab, setTab] = useState<"inbox" | "write">("inbox");
  const [letters, setLetters] = useState<MailLetter[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [opened, setOpened] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [to, setTo] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [giftId, setGiftId] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  /** 지우기 확인 중인 편지 id (한 번 더 누르면 정말 지웁니다) */
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);

  const load = useCallback(async () => {
    if (!identity) return;
    setLoading(true);
    setError(null);
    try {
      const inbox = await fetchInbox(identity, true);
      setLetters(inbox.letters);
      onUnread(inbox.unread);
    } catch (caught) {
      setError(caught instanceof EconomyError ? caught.message : "편지를 불러오지 못했어요");
    } finally {
      setLoading(false);
    }
  }, [identity, onUnread]);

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
    void load();
    // 열 때마다 새로 받아 옵니다(새 편지 배지도 함께 맞춥니다).
  }, [open, load]);

  if (!open) return null;

  const gifts = giftChoices(wallet);

  const claim = async (letter: MailLetter) => {
    if (!identity || busy) return;
    setBusy(true);
    try {
      const result = await claimMail(identity, letter.id);
      if (result.claimed && result.item) {
        playTownSound("sparkle");
        announceReward({
          emoji: "🎁",
          title: `${result.item.emoji} ${result.item.name} 선물을 받았어요!`,
          label: "내 집에서 꺼내 놓을 수 있어요",
        });
      }
      if (result.wallet) onWallet(result.wallet);
      await load();
    } catch (caught) {
      setError(caught instanceof EconomyError ? caught.message : "선물을 받지 못했어요");
    } finally {
      setBusy(false);
    }
  };

  /** 🏠 편지를 보낸 사람 집으로 놀러 가기 */
  const goVisit = (nickname: string) => {
    const name = nickname.trim();
    if (!name) return;
    onClose();
    if (typeof window !== "undefined") {
      window.location.hash = `#/taerin-home?who=${encodeURIComponent(name)}`;
    }
  };

  /** ✉️ 답장 — 보낸 사람에게 바로 쓰기 화면으로 (v3.9.9) */
  const reply = (letter: MailLetter) => {
    setTo(letter.sender);
    setTitle(`RE: ${letter.title}`.slice(0, TITLE_MAX));
    setBody("");
    setGiftId("");
    setError(null);
    setNotice(`✉️ ${letter.sender} 님에게 답장을 써요`);
    setTab("write");
  };

  /** 🗑️ 지우기 — 한 번 누르면 확인, 한 번 더 누르면 지웁니다 (v3.9.9) */
  const remove = async (letter: MailLetter) => {
    if (!identity || busy) return;
    if (confirmDelete !== letter.id) {
      setConfirmDelete(letter.id);
      setNotice(`🗑️ ${letter.sender} 님의 편지를 지울까요? 한 번 더 누르면 지워져요`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await deleteMail(identity, letter.id);
      setConfirmDelete(null);
      setOpened(null);
      setNotice(
        result.returned_item
          ? `🗑️ 편지를 지웠어요 — 선물 ${result.returned_item.emoji} ${result.returned_item.name}은 보낸 사람에게 돌아갔어요`
          : "🗑️ 편지를 지웠어요",
      );
      await load();
    } catch (caught) {
      setError(caught instanceof EconomyError ? caught.message : "편지를 지우지 못했어요");
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    if (!identity || busy) return;
    if (!to.trim()) {
      setError("받는 사람 이름을 적어 주세요");
      return;
    }
    if (!title.trim() && !body.trim()) {
      setError("편지 내용을 적어 주세요");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await sendMail(identity, {
        to: to.trim(),
        title: title.trim() || "안녕!",
        body: body.trim(),
        itemId: giftId || undefined,
      });
      playTownSound("sparkle");
      setNotice(`💌 ${to.trim()}에게 편지를 보냈어요`);
      setTitle("");
      setBody("");
      setGiftId("");
      setTo("");
      setTab("inbox");
      await load();
    } catch (caught) {
      setError(caught instanceof EconomyError ? caught.message : "편지를 보내지 못했어요");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="taerin-world-sheet-wrap"
      role="dialog"
      aria-modal="true"
      aria-label="우체통"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="taerin-world-sheet taerin-mail">
        <header className="taerin-world-sheet-head">
          <h2>📮 우체통</h2>
          <button type="button" onClick={onClose} aria-label="우체통 닫기">
            ✕
          </button>
        </header>

        {!identity ? (
          <div className="taerin-wallet-empty">
            <p>
              편지는 <b>아바타를 만든 닉네임</b>끼리 주고받아요. 먼저 내 아바타를 만들어 주세요.
            </p>
            <button type="button" className="btn btn--primary" onClick={onNeedAvatar}>
              🧑‍🎨 아바타 만들기
            </button>
          </div>
        ) : (
          <>
            <div className="taerin-mail-tabs" role="tablist" aria-label="우체통 메뉴">
              <button
                type="button"
                role="tab"
                aria-selected={tab === "inbox"}
                className={tab === "inbox" ? "is-on" : ""}
                onClick={() => {
                  setTab("inbox");
                  setNotice(null);
                }}
              >
                받은 편지
                {letters.filter((letter) => !letter.read).length > 0 ? (
                  <span className="taerin-mail-dot" aria-label="새 편지" />
                ) : null}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "write"}
                className={tab === "write" ? "is-on" : ""}
                onClick={() => {
                  setTab("write");
                  setNotice(null);
                }}
              >
                ✏️ 편지 쓰기
              </button>
            </div>

            {notice ? (
              <p className="taerin-mail-notice" role="status">
                {notice}
              </p>
            ) : null}
            {error ? (
              <p className="taerin-mail-error" role="status">
                {error}
              </p>
            ) : null}

            {tab === "inbox" ? (
              loading && letters.length === 0 ? (
                <p className="taerin-mail-empty">편지를 가져오는 중…</p>
              ) : letters.length === 0 ? (
                <div className="taerin-mail-empty">
                  <p>아직 온 편지가 없어요.</p>
                  <p>친구에게 첫 편지를 써 볼까요?</p>
                  <button type="button" className="btn" onClick={() => setTab("write")}>
                    ✏️ 편지 쓰기
                  </button>
                </div>
              ) : (
                <ul className="taerin-mail-list">
                  {letters.map((letter) => {
                    const isOpen = opened === letter.id;
                    return (
                      <li key={letter.id} className={`taerin-mail-letter${letter.read ? "" : " is-new"}`}>
                        <button
                          type="button"
                          className="taerin-mail-letter-head"
                          onClick={() => {
                            setOpened(isOpen ? null : letter.id);
                            setConfirmDelete(null);
                          }}
                          aria-expanded={isOpen}
                        >
                          <span className="taerin-mail-from">💌 {letter.sender}</span>
                          <b>{letter.title}</b>
                          <em>{whenLabel(letter.created_at)}</em>
                          {letter.item ? (
                            <span className="taerin-mail-gift-chip">
                              🎁 {letter.item.emoji} {letter.item.name}
                              {letter.claimed ? " (받음)" : ""}
                            </span>
                          ) : null}
                        </button>
                        {isOpen ? (
                          <div className="taerin-mail-letter-body">
                            <p>{letter.body || "(내용 없이 선물만 보냈어요)"}</p>
                            <div className="taerin-mail-letter-actions">
                              <button
                                type="button"
                                className="btn btn--primary taerin-mail-reply"
                                onClick={() => reply(letter)}
                              >
                                ✉️ 답장하기
                              </button>
                              <button
                                type="button"
                                className="btn btn--ghost taerin-mail-visit"
                                onClick={() => goVisit(letter.sender)}
                              >
                                🏠 {letter.sender}의 집 놀러 가기
                              </button>
                              {letter.item && !letter.claimed ? (
                                <button
                                  type="button"
                                  className="btn btn--primary"
                                  onClick={() => void claim(letter)}
                                  disabled={busy}
                                >
                                  🎁 선물 받기
                                </button>
                              ) : null}
                              <button
                                type="button"
                                className={`btn btn--ghost taerin-mail-delete${confirmDelete === letter.id ? " is-confirm" : ""}`}
                                onClick={() => void remove(letter)}
                                disabled={busy}
                                aria-label={`${letter.sender} 님의 편지 지우기${confirmDelete === letter.id ? " — 한 번 더 누르면 지워져요" : ""}`}
                              >
                                {confirmDelete === letter.id ? "🗑️ 정말 지울까요?" : "🗑️ 지우기"}
                              </button>
                            </div>
                          </div>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )
            ) : (
              <div className="taerin-mail-write">
                <p className="taerin-wallet-lede">
                  아바타를 만든 친구 이름에게 보낼 수 있어요. 내가 가진 아이템 하나를 선물로
                  동봉할 수 있습니다.
                </p>
                <label className="taerin-mail-field">
                  <span>받는 사람 (아바타 이름)</span>
                  <input
                    value={to}
                    onChange={(event) => setTo(event.target.value)}
                    maxLength={12}
                    placeholder="예: 태린"
                    inputMode="text"
                  />
                </label>
                <label className="taerin-mail-field">
                  <span>제목</span>
                  <input
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    maxLength={TITLE_MAX}
                    placeholder="예: 우리 집에 놀러 와!"
                  />
                </label>
                <label className="taerin-mail-field">
                  <span>내용</span>
                  <textarea
                    value={body}
                    onChange={(event) => setBody(event.target.value)}
                    maxLength={BODY_MAX}
                    rows={4}
                    placeholder="하고 싶은 말을 적어 보세요"
                  />
                  <em className="taerin-mail-count">
                    {body.length}/{BODY_MAX}
                  </em>
                </label>
                <label className="taerin-mail-field">
                  <span>🎁 선물 동봉 (선택)</span>
                  <select value={giftId} onChange={(event) => setGiftId(event.target.value)}>
                    <option value="">선물 없이 보내기</option>
                    {gifts.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.emoji} {item.name}
                      </option>
                    ))}
                  </select>
                </label>
                {gifts.length === 0 ? (
                  <p className="taerin-mail-hint">
                    선물할 아이템이 없어요. 상점에서 별로 사거나, 마이홈 가방을 확인해 보세요.
                  </p>
                ) : null}
                <button
                  type="button"
                  className="btn btn--primary taerin-mail-send"
                  onClick={() => void submit()}
                  disabled={busy}
                >
                  {busy ? "보내는 중…" : "💌 편지 보내기"}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
