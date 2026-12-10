/**
 * 🏠 마이홈 — 길 위의 내 집 안. 벽지·바닥·가구를 바꾸고, 내 BGM을 틀어 둡니다.
 *
 * 구조
 * - 위쪽은 벽(벽지), 아래쪽은 바닥(바닥재)이고, 바닥은 **6칸 × 3칸** 자리로 나뉩니다.
 * - 방 가운데에는 내 아바타가 서 있습니다.
 * - 아래 탭에서 🛋️ 가구 / 🎨 벽지 / 🪵 바닥 / 🎵 음악을 고릅니다.
 * - 가구는 가방에서 골라 방의 빈 자리를 누르면 놓이고, 놓인 가구를 누르면 옮기거나 치울 수 있습니다.
 *   (기본 가구인 침대·책상·의자·주크박스는 옮기기만 됩니다)
 * - 바꾸면 잠시 뒤 자동 저장되고, 실패하면 알려 줍니다.
 * - 친구 집은 `#/taerin-home?who=닉네임` 으로 구경만 할 수 있습니다.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  EconomyError,
  fetchHome,
  fetchMailCount,
  getCachedWallet,
  saveHome,
  setCachedWallet,
  myIdentity,
  type HomeState,
  type Identity,
  type Wallet,
} from "../lib/taerinEconomy";
import { useWallet } from "../lib/useWallet";
import { floorSkin, furnitureScale, wallpaperSkin } from "../lib/taerinHomeData";
import { useBgm } from "../lib/taerinBgm";
import { playTownSound } from "../lib/taerinTownAudio";
import { TaerinAvatarArt } from "./TaerinAvatarArt";
import { loadStoredAvatar } from "../lib/taerinAvatar";
import { TaerinAttendanceSheet } from "./TaerinAttendanceSheet";
import { TaerinMailbox } from "./TaerinMailbox";
import { TaerinShop } from "./TaerinShop";

const GRID_COLS = 6;
const GRID_ROWS = 3;

type Tab = "furniture" | "wallpaper" | "floor" | "music";

const TABS: { id: Tab; label: string; emoji: string }[] = [
  { id: "furniture", label: "가구", emoji: "🛋️" },
  { id: "wallpaper", label: "벽지", emoji: "🎨" },
  { id: "floor", label: "바닥", emoji: "🪵" },
  { id: "music", label: "음악", emoji: "🎵" },
];

function readWho(): string {
  if (typeof window === "undefined") return "";
  const hash = window.location.hash || "";
  const query = hash.split("?")[1] ?? "";
  const params = new URLSearchParams(query);
  return (params.get("who") ?? "").trim();
}

export function TaerinHome() {
  const identity = useMemo<Identity | null>(() => myIdentity(), []);
  const { wallet, refresh } = useWallet();
  const avatar = useMemo(() => loadStoredAvatar(), []);
  const bgm = useBgm();

  const [who, setWho] = useState<string>(() => readWho());
  const [home, setHome] = useState<HomeState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("furniture");
  const [carry, setCarry] = useState<string | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [shopOpen, setShopOpen] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);
  const [mailOpen, setMailOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [autoplayTried, setAutoplayTried] = useState(false);
  const alive = useRef(true);

  const owner = who || identity?.nickname || "";
  const isMine = Boolean(identity && owner && identity.nickname === owner);
  const visitor = Boolean(identity && owner && identity.nickname !== owner);

  useEffect(() => {
    alive.current = true;
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    const onHash = () => setWho(readWho());
    window.addEventListener("hashchange", onHash);
    return () => {
      alive.current = false;
      window.removeEventListener("hashchange", onHash);
    };
  }, []);

  const load = useCallback(async () => {
    if (!owner) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const next = await fetchHome(owner);
      if (!alive.current) return;
      setHome(next);
      setDirty(false);
    } catch (caught) {
      if (!alive.current) return;
      setError(caught instanceof EconomyError ? caught.message : "내 집을 불러오지 못했어요");
    } finally {
      if (alive.current) setLoading(false);
    }
  }, [owner]);

  useEffect(() => {
    void load();
  }, [load]);

  /* 집에서도 📮 새 편지 배지가 보이도록 한 번 받아 둡니다(편지를 닫을 때 다시). */
  useEffect(() => {
    if (!identity) return;
    let alive = true;
    fetchMailCount(identity)
      .then((count) => {
        if (alive) setUnread(count.unread);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [identity, mailOpen]);

  /* 처음 들어오면 저장된 BGM을 조용히 틀어 봅니다(막히면 버튼으로). */
  useEffect(() => {
    if (!home || autoplayTried) return;
    setAutoplayTried(true);
    const track = home.inventory?.find((item) => item.id === home.bgm);
    if (track?.file) void bgm.play(track.file);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [home, autoplayTried]);

  const persist = async (next: HomeState) => {
    if (!identity || !isMine) return;
    setSaving(true);
    try {
      await saveHome(identity, {
        wallpaper: next.wallpaper,
        floor: next.floor,
        bgm: next.bgm,
        furniture: next.furniture,
      });
      if (!alive.current) return;
      setDirty(false);
      setSavedAt(new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" }));
      setError(null);
    } catch (caught) {
      if (!alive.current) return;
      setError(caught instanceof EconomyError ? caught.message : "저장하지 못했어요");
    } finally {
      if (alive.current) setSaving(false);
    }
  };

  /* 바꾸면 잠시 뒤 자동 저장 */
  useEffect(() => {
    if (!dirty || !identity || !isMine || !home) return;
    const timer = window.setTimeout(() => {
      void persist(home);
    }, 900);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty, home, identity, isMine]);

  const update = (patch: Partial<HomeState>) => {
    if (!home || !isMine) return;
    setHome({ ...home, ...patch });
    setDirty(true);
  };

  const inventory = home?.inventory ?? [];
  const furnitureOwned = useMemo(
    () => inventory.filter((item) => item.slot === "furniture"),
    [inventory],
  );
  /** 가방에 없는(선물로 건넨) 가구는 방에 그리지 않습니다. */
  const ownedIds = useMemo(() => new Set(inventory.map((item) => item.id)), [inventory]);
  const placedIds = useMemo(
    () => new Set((home?.furniture ?? []).map((entry) => entry.item)),
    [home],
  );
  const wallpapers = useMemo(
    () => inventory.filter((item) => item.slot === "wallpaper"),
    [inventory],
  );
  const floors = useMemo(() => inventory.filter((item) => item.slot === "floor"), [inventory]);
  const tracks = useMemo(() => inventory.filter((item) => item.slot === "music"), [inventory]);
  const currentTrack = tracks.find((item) => item.id === home?.bgm) ?? tracks[0];
  const gridCols = home?.grid?.cols ?? GRID_COLS;
  const gridRows = home?.grid?.rows ?? GRID_ROWS;

  const cellOccupant = (x: number, y: number) =>
    (home?.furniture ?? []).findIndex((entry) => entry.x === x && entry.y === y);

  const placeAt = (x: number, y: number) => {
    if (!home || !carry || !isMine) return;
    const current = cellOccupant(x, y);
    if (current >= 0) {
      setError("그 자리에는 이미 가구가 있어요. 다른 자리를 눌러 주세요");
      return;
    }
    const moving = picked !== null ? picked : home.furniture.findIndex((entry) => entry.item === carry);
    const next = home.furniture.filter((_, index) => index !== moving);
    next.push({ item: carry, x, y });
    setHome({ ...home, furniture: next });
    setCarry(null);
    setPicked(null);
    setDirty(true);
    setError(null);
    playTownSound("sparkle");
  };

  const pickFurniture = (itemId: string) => {
    if (!isMine) return;
    setCarry(itemId);
    const placed = (home?.furniture ?? []).findIndex((entry) => entry.item === itemId);
    setPicked(placed >= 0 ? placed : null);
    playTownSound("sparkle");
  };

  const removePlaced = () => {
    if (!home || picked === null || !isMine) return;
    const entry = home.furniture[picked];
    const item = furnitureOwned.find((owned) => owned.id === entry?.item);
    if (item?.basic) {
      setError("기본 가구는 치울 수 없어요. 자리만 옮길 수 있어요");
      return;
    }
    setHome({ ...home, furniture: home.furniture.filter((_, index) => index !== picked) });
    setPicked(null);
    setDirty(true);
    playTownSound("sparkle");
  };

  const chooseTrack = (trackId: string, file?: string) => {
    if (!home) return;
    if (isMine) update({ bgm: trackId });
    if (file) void bgm.play(file);
  };

  const goMine = () => {
    if (typeof window !== "undefined") window.location.hash = "#/taerin-home";
    setWho("");
  };

  const needAvatar = () => {
    if (typeof window !== "undefined") window.location.hash = "#/taerin-avatar";
  };

  const starChip = (
    <button
      type="button"
      className="taerin-home-star"
      onClick={() => setWalletOpen(true)}
      aria-label={`내 별 ${wallet?.stars ?? 0}개 · 출석부 열기`}
    >
      ⭐ <b>{wallet?.stars ?? 0}</b>
    </button>
  );

  if (!identity && !owner) {
    return (
      <div className="taerin-home-page">
        <header className="taerin-home-top">
          <a className="taerin-home-back" href="#/taerin">
            ← 마을로
          </a>
          <h1>🏠 내 집</h1>
        </header>
        <div className="taerin-home-empty">
          <p>집에 들어가려면 먼저 내 아바타를 만들어 주세요.</p>
          <p>아바타 이름과 접속 키가 내 집·별·편지의 주인이 돼요.</p>
          <button type="button" className="btn btn--primary" onClick={needAvatar}>
            🧑‍🎨 아바타 만들기
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="taerin-home-page">
      <header className="taerin-home-top">
        <a className="taerin-home-back" href="#/taerin">
          ← 마을로
        </a>
        <h1>
          🏠 {isMine ? "내 집" : visitor ? `${owner}의 집` : "내 집"}
        </h1>
        <div className="taerin-home-top-right">
          {starChip}
          <button
            type="button"
            className="taerin-home-mail"
            onClick={() => setMailOpen(true)}
            aria-label={`우체통${unread ? ` · 새 편지 ${unread}통` : ""}`}
          >
            📮
            {unread ? <b>{unread}</b> : null}
          </button>
        </div>
      </header>

      {visitor ? (
        <p className="taerin-home-visit">
          👀 친구의 집에 놀러왔어요 — 구경만 할 수 있어요.{" "}
          <button type="button" onClick={goMine}>
            내 집으로
          </button>
        </p>
      ) : null}

      {loading ? (
        <div className="taerin-home-empty">
          <p>내 집 문을 여는 중…</p>
        </div>
      ) : error && !home ? (
        <div className="taerin-home-empty">
          <p>{error}</p>
          <button type="button" className="btn" onClick={() => void load()}>
            다시 열기
          </button>
        </div>
      ) : home ? (
        <>
          <div
            className={`taerin-home-stage${carry ? " is-carrying" : ""}`}
            data-wallpaper={wallpaperSkin(home.wallpaper).id}
            data-floor={floorSkin(home.floor).id}
          >
            <div className="taerin-home-wall" aria-hidden="true">
              <span className="taerin-home-window">
                <span>🌙</span>
              </span>
              <span className="taerin-home-garland" />
              <span className="taerin-home-nameplate">🏠 {owner}의 집</span>
            </div>

            <div
              className="taerin-home-grid"
              style={{
                gridTemplateColumns: `repeat(${gridCols}, 1fr)`,
                gridTemplateRows: `repeat(${gridRows}, 1fr)`,
              }}
              role="group"
              aria-label="방 안 가구 자리"
            >
              {Array.from({ length: gridCols * gridRows }).map((_, index) => {
                const x = index % gridCols;
                const y = Math.floor(index / gridCols);
                const occupant = cellOccupant(x, y);
                const entry = occupant >= 0 ? home.furniture[occupant] : null;
                const item =
                  entry && ownedIds.has(entry.item)
                    ? furnitureOwned.find((owned) => owned.id === entry.item)
                    : null;
                if (entry && item) {
                  const scale = furnitureScale(item.id);
                  const isJukebox = item.id === "jukebox-basic";
                  return (
                    <button
                      key={`${x}-${y}`}
                      type="button"
                      className={`taerin-home-slot is-filled is-${scale}${
                        picked === occupant ? " is-picked" : ""
                      }${isJukebox && bgm.playing ? " is-playing" : ""}`}
                      onClick={() => {
                        if (!isMine) {
                          if (isJukebox) setTab("music");
                          return;
                        }
                        setPicked(picked === occupant ? null : occupant);
                        setCarry(null);
                        playTownSound("sparkle");
                      }}
                      aria-label={`${item.name}${isJukebox ? " — 누르면 음악" : ""}`}
                    >
                      <span className="taerin-home-furniture" aria-hidden="true">
                        {item.emoji}
                      </span>
                      <em>{item.name}</em>
                    </button>
                  );
                }
                return (
                  <button
                    key={`${x}-${y}`}
                    type="button"
                    className={`taerin-home-slot${carry ? " is-target" : ""}`}
                    onClick={() => placeAt(x, y)}
                    aria-label={carry ? `이 자리에 놓기 (${x + 1}열 ${y + 1}줄)` : "빈 자리"}
                  >
                    {carry ? <span aria-hidden="true">＋</span> : null}
                  </button>
                );
              })}
            </div>

            <div className="taerin-home-avatar" aria-hidden="true">
              <TaerinAvatarArt parts={avatar.parts} className="taerin-home-avatar-art" label="내 아바타" />
            </div>

            {carry ? (
              <p className="taerin-home-carry" role="status">
                {furnitureOwned.find((item) => item.id === carry)?.emoji}{" "}
                {furnitureOwned.find((item) => item.id === carry)?.name} — 놓을 자리를 눌러요
              </p>
            ) : null}
          </div>

          <div className="taerin-home-now">
            <span>
              🎵 {currentTrack ? `${currentTrack.emoji} ${currentTrack.name}` : "음악 없음"}
            </span>
            {currentTrack?.file ? (
              <button
                type="button"
                className="taerin-home-play"
                onClick={() => {
                  const file = currentTrack.file;
                  if (!file) return;
                  if (bgm.playing === file) bgm.pause();
                  else void bgm.play(file);
                }}
                aria-label={bgm.playing === currentTrack.file ? "음악 멈추기" : "음악 틀기"}
              >
                {bgm.playing === currentTrack.file ? "⏸ 멈춤" : "▶️ 틀기"}
              </button>
            ) : null}
            {isMine ? (
              <button type="button" className="taerin-home-shop-btn" onClick={() => setShopOpen(true)}>
                🛒 상점
              </button>
            ) : null}
          </div>

          {picked !== null ? (
            <div className="taerin-home-picked" role="group" aria-label="고른 가구">
              <span>
                {furnitureScale(home.furniture[picked]?.item ?? "") === "wide" ? "🛋️" : "🪑"}{" "}
                {furnitureOwned.find((item) => item.id === home.furniture[picked]?.item)?.name ?? "가구"}
              </span>
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => {
                  const id = home.furniture[picked]?.item;
                  setPicked(null);
                  if (id) pickFurniture(id);
                }}
              >
                ↔️ 옮기기
              </button>
              <button type="button" className="btn btn--ghost" onClick={removePlaced}>
                🧺 치우기
              </button>
            </div>
          ) : null}

          <nav className="taerin-home-tabs" aria-label="집 꾸미기 종류">
            {TABS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className={tab === entry.id ? "is-on" : ""}
                aria-pressed={tab === entry.id}
                onClick={() => {
                  setTab(entry.id);
                  setCarry(null);
                  setPicked(null);
                }}
              >
                <span aria-hidden="true">{entry.emoji}</span> {entry.label}
              </button>
            ))}
          </nav>

          <section
            className="taerin-home-drawer"
            aria-label={`${TABS.find((entry) => entry.id === tab)?.label ?? ""} 목록`}
          >
            {tab === "furniture" ? (
              furnitureOwned.length === 0 ? (
                <p className="taerin-home-hint">가구가 없어요. 상점에서 별로 사 보세요.</p>
              ) : (
                <ul className="taerin-home-items">
                  {furnitureOwned.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        className={`${carry === item.id ? "is-on" : ""}${placedIds.has(item.id) ? " is-placed" : ""}`}
                        onClick={() => pickFurniture(item.id)}
                        disabled={!isMine}
                      >
                        <span aria-hidden="true">{item.emoji}</span>
                        <b>{item.name}</b>
                        <em>{placedIds.has(item.id) ? "방에 있음" : item.price ? `⭐ ${item.price}` : "기본"}</em>
                      </button>
                    </li>
                  ))}
                </ul>
              )
            ) : null}

            {tab === "wallpaper" ? (
              <ul className="taerin-home-items is-surface">
                {wallpapers.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={home.wallpaper === item.id ? "is-on" : ""}
                      onClick={() => {
                        update({ wallpaper: item.id });
                        playTownSound("sparkle");
                      }}
                      disabled={!isMine}
                    >
                      <span aria-hidden="true">{item.emoji}</span>
                      <b>{item.name}</b>
                      <em>{home.wallpaper === item.id ? "지금 벽지" : item.price ? `⭐ ${item.price}` : "기본"}</em>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}

            {tab === "floor" ? (
              <ul className="taerin-home-items is-surface">
                {floors.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={home.floor === item.id ? "is-on" : ""}
                      onClick={() => {
                        update({ floor: item.id });
                        playTownSound("sparkle");
                      }}
                      disabled={!isMine}
                    >
                      <span aria-hidden="true">{item.emoji}</span>
                      <b>{item.name}</b>
                      <em>{home.floor === item.id ? "지금 바닥" : item.price ? `⭐ ${item.price}` : "기본"}</em>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}

            {tab === "music" ? (
              <ul className="taerin-home-items is-music">
                {tracks.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={`${home.bgm === item.id ? "is-on" : ""}${
                        bgm.playing && bgm.playing === item.file ? " is-playing" : ""
                      }`}
                      onClick={() => chooseTrack(item.id, item.file)}
                      disabled={!isMine && !item.file}
                    >
                      <span aria-hidden="true">
                        {bgm.playing && bgm.playing === item.file ? "⏸" : "▶️"}
                      </span>
                      <b>{item.name}</b>
                      <em>{item.price ? `⭐ ${item.price}` : "기본"}</em>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}

            {isMine ? (
              <p className="taerin-home-save" role="status">
                {saving ? "저장 중…" : dirty ? "바꾼 내용을 저장하고 있어요" : savedAt ? `${savedAt} 저장됨` : "자동 저장돼요"}
              </p>
            ) : (
              <p className="taerin-home-save">친구 집은 구경만 할 수 있어요</p>
            )}
            {error && home ? (
              <p className="taerin-home-error" role="status">
                {error}
              </p>
            ) : null}
          </section>
        </>
      ) : null}

      {shopOpen && identity ? (
        <TaerinShop
          open={shopOpen}
          onClose={() => {
            setShopOpen(false);
            void load();
          }}
          identity={identity}
          wallet={wallet}
          onWallet={setCachedWallet}
          onNeedAvatar={needAvatar}
          onBought={(itemId) => {
            setTab((current) => {
              const item = inventory.find((entry) => entry.id === itemId);
              if (!item) return current;
              if (item.slot === "furniture") return "furniture";
              if (item.slot === "wallpaper") return "wallpaper";
              if (item.slot === "floor") return "floor";
              return "music";
            });
          }}
        />
      ) : null}

      <TaerinAttendanceSheet
        open={walletOpen}
        onClose={() => setWalletOpen(false)}
        identity={identity}
        wallet={wallet ?? getCachedWallet()}
        onWallet={(next: Wallet) => {
          setCachedWallet(next);
          void refresh();
        }}
        onNeedAvatar={needAvatar}
        onOpenHome={() => setWalletOpen(false)}
      />

      <TaerinMailbox
        open={mailOpen}
        onClose={() => {
          setMailOpen(false);
          void refresh();
        }}
        identity={identity}
        wallet={wallet}
        onWallet={setCachedWallet}
        onUnread={setUnread}
        onNeedAvatar={needAvatar}
      />
    </div>
  );
}
