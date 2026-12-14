/**
 * 🎣 3D 호수 낚시터 (v3.7.0) — 실전 손맛 낚시.
 *
 * 찌 던지기 → 입질(1.15초) → 낚아채기 → 릴 긴장 게이지 → 물고기 도감·별 보상.
 * 3D 장면(`taerinLake3D`)과 규칙(`taerinFishing`)을 잇는 화면입니다.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { TaerinExit } from "./TaerinExit";
import { TaerinVersionBadge } from "./TaerinVersionBadge";
import { readVrmEnabled } from "../lib/taerinVrm";
import { createLake, type Lake3D } from "../lib/taerinLake3D";
import {
  FISH,
  catchReward,
  cast as castState,
  newFishing,
  strike as strikeState,
  tick as tickState,
  type FishingState,
} from "../lib/taerinFishing";
import { loadStoredAvatar } from "../lib/taerinAvatar";
import { myIdentity } from "../lib/taerinEconomy";
import { catchFish, fetchFishBook, type FishBook } from "../lib/taerinHearts";
import { playTownSound } from "../lib/taerinTownAudio";

const TICK_MS = 50;

export function TaerinLake() {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const apiRef = useRef<Lake3D | null>(null);
  const stateRef = useRef<FishingState>(newFishing());
  const pullingRef = useRef(false);
  /** 🎣 v3.9.5 — 물고기를 낚아 올린 직후의 누름을 "다시 던지기"로 오해하지 않게 */
  const landedAt = useRef(0);
  const lastPhase = useRef(stateRef.current.phase);
  const landedFor = useRef(0);
  const [view, setView] = useState<FishingState>(stateRef.current);
  const [bookOpen, setBookOpen] = useState(false);
  const [book, setBook] = useState<FishBook | null>(null);
  const [catchInfo, setCatchInfo] = useState<{ name: string; emoji: string; kg: number; stars: number; message: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** 🎣 v3.9.5 — 입질 순간 찌 위에 뜨는 `!` (찌의 화면 좌표) */
  const [bang, setBang] = useState<{ x: number; y: number; key: number } | null>(null);
  const identity = useRef(myIdentity()).current;
  const avatar = useRef(loadStoredAvatar().parts).current;

  const loadBook = useCallback(async () => {
    if (!identity) return;
    try {
      setBook(await fetchFishBook(identity));
    } catch {
      /* 도감은 서버가 쉬어도 화면은 그대로 */
    }
  }, [identity?.nickname]);

  useEffect(() => {
    void loadBook();
  }, [loadBook]);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    let api: Lake3D;
    try {
      api = createLake({ canvas, avatar, vrm: readVrmEnabled() });
    } catch {
      setNotice("3D 호수를 열지 못했어요 — 새로고침해 주세요");
      return;
    }
    apiRef.current = api;
    const onResize = () => api.resize(wrap.clientWidth, wrap.clientHeight);
    onResize();
    const observer = new ResizeObserver(onResize);
    observer.observe(wrap);

    (window as unknown as { __taerinLake?: () => unknown }).__taerinLake = () => ({
      ...api.state(),
      ...stateRef.current,
      book: book?.total ?? 0,
      /** 🎣 v3.9.5 — 검사용: 입질 `!` 가 뜬 자리(찌의 화면 좌표) */
      bang: api.bobberScreen(),
    });

    const timer = window.setInterval(() => {
      const now = performance.now();
      const next = tickState(stateRef.current, now, TICK_MS / 1000, pullingRef.current);
      stateRef.current = next;
      setView(next);

      if (next.phase !== lastPhase.current) {
        lastPhase.current = next.phase;
        if (next.phase === "bite") {
          api.bite();
          playTownSound("sparkle");
          /* 🎣 v3.9.5 — 찌가 있는 자리에 느낌표 `!` 를 띄웁니다(물결 링과 함께).
             찌가 화면 밖으로 살짝 나갔을 때도 `!` 는 화면 안쪽에 머물게 자리를 다듬습니다. */
          const spot = api.bobberScreen();
          const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
          setBang({
            x: clamp(spot.x, 26, window.innerWidth - 26),
            y: clamp(spot.y, 96, window.innerHeight - 108),
            key: Date.now(),
          });
        } else if (next.phase === "landed" && next.caught) {
          setBang(null);
          landedAt.current = performance.now();
          api.land(next.caught);
          playTownSound("sparkle");
          void onLanded(next);
        } else if (next.phase === "missed") {
          setBang(null);
          api.reset();
          playTownSound("sparkle");
        } else if (next.phase === "reeling" || next.phase === "casting" || next.phase === "waiting") {
          setBang(null);
        }
      } else if (next.phase === "reeling") {
        api.setReel(pullingRef.current, next.tension, next.progress);
      }
    }, TICK_MS);

    return () => {
      window.clearInterval(timer);
      observer.disconnect();
      api.dispose();
      apiRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onLanded = async (state: FishingState) => {
    const fish = state.caught;
    if (!fish) return;
    const reward = catchReward(fish);
    setCatchInfo({ name: fish.name, emoji: fish.emoji, kg: state.sizeKg, stars: reward.stars, message: "" });
    if (!identity) {
      setNotice("별·도감은 아바타를 만들면 저장돼요");
      return;
    }
    if (landedFor.current === state.castCount) return;
    landedFor.current = state.castCount;
    try {
      const result = await catchFish(identity, fish.id, state.sizeKg);
      setCatchInfo((current) => (current ? { ...current, stars: result.stars_awarded, message: result.message } : current));
      setNotice(result.message);
      void loadBook();
    } catch {
      setNotice("별은 서버가 잠시 쉬어서 못 받았어요 — 도감은 다음에 다시 해요");
    }
  };

  const doCast = () => {
    const next = castState(stateRef.current, performance.now());
    stateRef.current = next;
    setView(next);
    setCatchInfo(null);
    setBang(null);
    setNotice(null);
    landedFor.current = 0;
    apiRef.current?.cast((Math.random() * 2 - 1) * 7);
    playTownSound("sparkle");
  };

  const doStrike = () => {
    const next = strikeState(stateRef.current, performance.now());
    stateRef.current = next;
    setView(next);
    if (next.phase === "reeling") {
      setBang(null);
      playTownSound("sparkle");
    }
  };

  const startPull = () => {
    pullingRef.current = true;
  };
  const stopPull = () => {
    pullingRef.current = false;
  };

  const phase = view.phase;
  const actionLabel =
    phase === "bite"
      ? "‼️ 낚아채기!"
      : phase === "reeling"
        ? "🎣 릴 감기 — 누르고 있기"
        : phase === "casting"
          ? "찌가 날아가는 중…"
          : phase === "waiting"
            ? "입질을 기다리는 중…"
            : "🎣 찌 던지기";

  const caughtIds = new Set(Object.keys(book?.fish ?? {}));

  return (
    <div className="taerin-lake" ref={wrapRef} data-phase={phase}>
      <canvas className="taerin-lake-canvas" ref={canvasRef} />

      <header className="taerin-lake-top" data-edit-id="lake-top">
        <TaerinExit label="← 마을로" />
        <div className="taerin-lake-title">
          <b>🎣 호수 낚시터</b>
          <em>찌 던지기 · 입질 · 릴 손맛</em>
        </div>
        <div className="taerin-lake-top-right" data-edit-id="lake-book">
          <TaerinVersionBadge className="is-menu" />
          <button type="button" className="taerin-lake-book-btn" onClick={() => setBookOpen(true)}>
            📖 도감 {book?.total ?? 0}
          </button>
        </div>
      </header>

      {notice ? (
        <p className="taerin-lake-notice" role="status">
          {notice}
        </p>
      ) : null}

      {/* 🎣 v3.9.5 — 입질 순간: 찌 위에 느낌표 `!` + 화면 어디를 눌러도 낚아채집니다. */}
      {phase === "bite" ? (
        <>
          <button
            type="button"
            className="taerin-lake-tap"
            aria-label="입질 — 낚아채기"
            onClick={doStrike}
          />
          {bang ? (
            <span
              key={bang.key}
              className="taerin-lake-bang"
              style={{ left: `${bang.x}px`, top: `${bang.y}px` }}
              aria-hidden="true"
            >
              !
            </span>
          ) : null}
        </>
      ) : null}

      {(phase === "bite" || phase === "reeling" || catchInfo) && (
        <div className="taerin-lake-meters" aria-label="낚시 게이지" data-edit-id="lake-meters">
          {phase === "bite" ? (
            <div className="taerin-lake-bite">
              <span>입질!</span>
              <em>1.15초 안에 낚아채요</em>
            </div>
          ) : null}
          {phase === "reeling" ? (
            <>
              <div className="taerin-lake-gauge is-tension">
                <span>줄 긴장</span>
                <i style={{ width: `${Math.round(view.tension * 100)}%` }} />
                <em>{view.tension > 0.82 ? "⚠️ 놓아요!" : view.tension < 0.2 ? "감아요!" : ""}</em>
              </div>
              <div className="taerin-lake-gauge is-progress">
                <span>끌어올리기</span>
                <i style={{ width: `${Math.round(view.progress * 100)}%` }} />
                <em>{Math.round(view.progress * 100)}%</em>
              </div>
            </>
          ) : null}
          {catchInfo ? (
            <div className="taerin-lake-catch" role="status">
              <span aria-hidden="true">{catchInfo.emoji}</span>
              <div>
                <b>{catchInfo.name}</b>
                <em>
                  {catchInfo.kg}kg · ⭐ {catchInfo.stars}개
                </em>
                {catchInfo.message ? <small>{catchInfo.message}</small> : null}
              </div>
            </div>
          ) : null}
        </div>
      )}

      <button
        type="button"
        className={`taerin-lake-action is-${phase}`}
        onClick={() => {
          if (phase === "bite") doStrike();
          else if (phase === "reeling") return;
          // 🎣 v3.9.5 — 릴을 잡고 있다가 낚아 올린 손을 떼면 click 이 한 번 더 옵니다.
          // 그때 기대고 있던 "찌 던지기"가 바로 나가 잡은 물고기 카드를 지우지 않게 막습니다.
          else if (phase === "landed" && performance.now() - landedAt.current < 900) return;
          else doCast();
        }}
        onPointerDown={() => {
          if (stateRef.current.phase === "reeling") startPull();
        }}
        onPointerUp={stopPull}
        onPointerLeave={stopPull}
        onPointerCancel={stopPull}
        disabled={phase === "casting" || phase === "waiting"}
      >
        {actionLabel}
      </button>

      <p className="taerin-lake-hint" data-edit-id="lake-hint">
        {view.message}
      </p>

      {bookOpen ? (
        <div
          className="taerin-world-sheet-wrap"
          role="dialog"
          aria-modal="true"
          aria-label="물고기 도감"
          onClick={(event) => {
            if (event.target === event.currentTarget) setBookOpen(false);
          }}
        >
          <div className="taerin-world-sheet taerin-lake-book">
            <header className="taerin-world-sheet-head">
              <h2>📖 물고기 도감 {book ? `${Object.keys(book.fish).length}/${FISH.length}` : ""}</h2>
              <button type="button" onClick={() => setBookOpen(false)} aria-label="도감 닫기">
                ✕
              </button>
            </header>
            <ul className="taerin-lake-book-grid">
              {FISH.map((fish) => {
                const entry = book?.fish[fish.id];
                return (
                  <li key={fish.id} className={entry ? "is-caught" : ""}>
                    <span aria-hidden="true">{entry ? fish.emoji : "❔"}</span>
                    <b>{entry ? fish.name : "아직 못 봄"}</b>
                    <em>
                      {fish.rarity === "legend" ? "전설" : fish.rarity === "rare" ? "희귀" : "흔함"}
                      {entry ? ` · ${entry.count}마리 · 최고 ${entry.best_kg}kg` : ""}
                    </em>
                  </li>
                );
              })}
            </ul>
            <p className="taerin-lake-book-note">
              {identity
                ? `잡은 물고기 ${book?.total ?? 0}마리 · 하루 5마리까지 별로 바뀌어요`
                : "아바타를 만들면 잡은 물고기와 별이 저장돼요"}
            </p>
            {caughtIds.size === FISH.length ? <p className="taerin-lake-book-note">🏆 도감 완성! 호수의 주인!</p> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default TaerinLake;
