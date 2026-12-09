import { useCallback, useEffect, useState } from "react";
import { ColorMemoryGame } from "./ColorMemoryGame";
import { ColorSpeedRoom } from "./ColorSpeedRoom";
import {
  RoomError,
  createRoom,
  joinRoom,
  recallNickname,
  rememberNickname,
  type Seat,
} from "../lib/taerinRooms";

/**
 * 🛋️ 휴게실 — 혼자 놀기와 같이 놀기를 한 화면에서 고릅니다.
 *
 * - 왼쪽(1인용): 🎨 색깔 기억 — 서버 없이 브라우저에서 끝나는 놀이
 * - 오른쪽(같이 놀기): 🎨 색깔 스피드 — 방을 만들거나 코드로 들어가 친구와 겨루기
 */

type View = "home" | "memory" | "setup" | "room";

const COUNT_CHOICES = [2, 3, 4, 5] as const;
const MIN_PLAYERS = 2;
const MAX_PLAYERS = 10;

export function TaerinLounge() {
  const [view, setView] = useState<View>("home");
  const [nickname, setNickname] = useState<string>(() => recallNickname());
  const [count, setCount] = useState<number>(4);
  const [customOpen, setCustomOpen] = useState(false);
  const [customValue, setCustomValue] = useState("6");
  const [codeInput, setCodeInput] = useState("");
  const [seat, setSeat] = useState<Seat | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [view]);

  const cleanName = nickname.trim();

  const guardName = useCallback((): boolean => {
    if (cleanName.length > 0) return true;
    setError("이름을 먼저 적어 줘!");
    return false;
  }, [cleanName]);

  const create = useCallback(async () => {
    if (!guardName() || busy) return;
    setBusy(true);
    setError(null);
    try {
      rememberNickname(cleanName);
      const next = await createRoom("color-speed", cleanName, count);
      setSeat(next);
      setView("room");
    } catch (caught) {
      setError(caught instanceof RoomError ? caught.message : "방을 만들지 못했어요.");
    } finally {
      setBusy(false);
    }
  }, [busy, cleanName, count, guardName]);

  const join = useCallback(async () => {
    if (!guardName() || busy) return;
    const code = codeInput.trim().toUpperCase();
    if (code.length !== 4) {
      setError("방 코드는 네 글자야.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      rememberNickname(cleanName);
      const next = await joinRoom(code, cleanName);
      setSeat(next);
      setView("room");
    } catch (caught) {
      setError(caught instanceof RoomError ? caught.message : "방에 들어가지 못했어요.");
    } finally {
      setBusy(false);
    }
  }, [busy, cleanName, codeInput, guardName]);

  const backHome = useCallback(() => {
    setSeat(null);
    setView("home");
    setError(null);
  }, []);

  return (
    <div className="app-shell lounge-shell">
      <div className="lounge-inner">
        <header className="lounge-head">
          <a className="lounge-home" href="#/taerin">
            <span aria-hidden="true">←</span> 지도로
          </a>
          <h1 className="lounge-title">🛋️ 휴게실</h1>
          <p className="lounge-lede">
            혼자 조용히 놀아도 되고,
            <br />
            친구랑 같이 놀아도 돼.
          </p>
        </header>

        {view === "home" ? (
          <div className="lounge-grid">
            <section className="lounge-section lounge-section--solo" aria-labelledby="solo-title">
              <p className="lounge-section-title" id="solo-title">
                🙂 1인용
              </p>
              <button
                type="button"
                className="lounge-card lounge-card--memory"
                onClick={() => setView("memory")}
              >
                <span className="lounge-card-emoji" aria-hidden="true">
                  🎨
                </span>
                <span className="lounge-card-name">색깔 기억</span>
                <span className="lounge-card-desc">불이 켜진 순서를 따라 눌러요</span>
                <span className="lounge-card-cta">혼자 하기 →</span>
              </button>
            </section>

            <section className="lounge-section lounge-section--multi" aria-labelledby="multi-title">
              <p className="lounge-section-title" id="multi-title">
                👫 같이 놀기
              </p>
              <button
                type="button"
                className="lounge-card lounge-card--speed"
                onClick={() => setView("setup")}
              >
                <span className="lounge-card-emoji" aria-hidden="true">
                  🎨
                </span>
                <span className="lounge-card-name">색깔 스피드</span>
                <span className="lounge-card-desc">방 코드로 친구와 겨루는 색 놀이</span>
                <span className="lounge-card-cta">친구 부르기 →</span>
              </button>
            </section>
          </div>
        ) : null}

        {view === "memory" ? <ColorMemoryGame onExit={() => setView("home")} /> : null}

        {view === "setup" ? (
          <div className="lounge-panel setup">
            <div className="lounge-panel-head">
              <button type="button" className="lounge-back" onClick={() => setView("home")}>
                ← 휴게실
              </button>
              <span className="lounge-badge">같이 놀기</span>
            </div>

            <h2 className="setup-title">🎨 색깔 스피드</h2>
            <p className="setup-lede">
              같은 색을 먼저 누르는 사람이 이기는 놀이야.
              <br />
              5라운드로 겨루고, 8초 안에 골라야 해.
            </p>

            <label className="setup-field">
              <span className="setup-label">내 이름</span>
              <input
                className="setup-input"
                value={nickname}
                onChange={(event) => setNickname(event.target.value.slice(0, 12))}
                placeholder="이름"
                maxLength={12}
                autoComplete="nickname"
              />
            </label>

            <div className="setup-field">
              <span className="setup-label">몇 명이서?</span>
              <div className="setup-counts">
                {COUNT_CHOICES.map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={count === value && !customOpen ? "setup-count is-on" : "setup-count"}
                    onClick={() => {
                      setCustomOpen(false);
                      setCount(value);
                    }}
                  >
                    {value}
                  </button>
                ))}
                <button
                  type="button"
                  className={customOpen ? "setup-count setup-count--more is-on" : "setup-count setup-count--more"}
                  onClick={() => setCustomOpen(true)}
                >
                  직접 입력
                </button>
              </div>
              {customOpen ? (
                <div className="setup-custom">
                  <input
                    className="setup-input setup-input--count"
                    value={customValue}
                    inputMode="numeric"
                    onChange={(event) => {
                      const digits = event.target.value.replace(/\D/g, "").slice(0, 2);
                      setCustomValue(digits);
                      const parsed = Number(digits);
                      if (parsed >= 6 && parsed <= MAX_PLAYERS) setCount(parsed);
                    }}
                    aria-label="인원 직접 입력"
                  />
                  <span className="setup-custom-note">6~10명</span>
                </div>
              ) : null}
              <span className="setup-hint">
                {MIN_PLAYERS}~{MAX_PLAYERS}명 · 지금은 {count}명
              </span>
            </div>

            <button
              type="button"
              className="btn btn--primary lounge-primary"
              onClick={create}
              disabled={busy}
            >
              {busy ? "만드는 중…" : "방 만들기"}
            </button>

            <div className="setup-divider">
              <span>또는</span>
            </div>

            <div className="setup-join">
              <label className="setup-field">
                <span className="setup-label">친구가 알려 준 방 코드</span>
                <input
                  className="setup-input setup-input--code"
                  value={codeInput}
                  onChange={(event) =>
                    setCodeInput(event.target.value.replace(/[^0-9a-zA-Z]/g, "").toUpperCase().slice(0, 4))
                  }
                  placeholder="ABCD"
                  inputMode="text"
                  autoCapitalize="characters"
                  autoComplete="off"
                  maxLength={4}
                  aria-label="방 코드 네 글자"
                />
              </label>
              <button type="button" className="btn lounge-primary" onClick={join} disabled={busy}>
                들어가기
              </button>
            </div>

            {error ? (
              <p className="lounge-error" role="status">
                {error}
              </p>
            ) : null}
          </div>
        ) : null}

        {view === "room" && seat ? (
          <ColorSpeedRoom
            seat={seat}
            onExit={backHome}
            onSeatChange={(next) => setSeat(next)}
          />
        ) : null}

        <p className="lounge-foot">친구와 함께 놀 때는 서로 기다려 주기 🤍</p>
      </div>
    </div>
  );
}
