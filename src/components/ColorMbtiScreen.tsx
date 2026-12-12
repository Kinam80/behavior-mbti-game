import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { claimBuildingStar } from "../lib/taerinEconomy";
import { trackDailyAction } from "../lib/taerinDailyMbti";
import {
  COLOR_RESULT_NOTE,
  buildColorCode,
  buildColorRounds,
  colorNickname,
  type ColorLetter,
  type ColorTile,
} from "../data/colorMbti";
import { MBTI_PROFILES } from "../data/mbtiProfiles";

/**
 * 🎨 색깔 MBTI — 좋아하는 색을 네 번 고르면 네 글자가 나오는 놀이.
 *
 * 인트로 → 4라운드(20색 4×5 그리드) → 결과. 고른 색의 묶음 글자를 모아 MBTI를 만들고,
 * 결과는 16유형 프로필(`MBTI_PROFILES`)의 다정한 설명을 그대로 씁니다.
 * 서버 저장은 없고, 모든 계산은 브라우저 안에서 끝납니다.
 */

type Phase = "intro" | "play" | "result";

/** 색을 고른 뒤 다음 라운드로 넘어가기까지의 시간 */
const PICK_MS = 300;

export function ColorMbtiScreen() {
  const rounds = useMemo(() => buildColorRounds(), []);
  const [phase, setPhase] = useState<Phase>("intro");
  const [roundIndex, setRoundIndex] = useState(0);
  const [letters, setLetters] = useState<ColorLetter[]>([]);
  const [colors, setColors] = useState<string[]>([]);
  const [pickedColor, setPickedColor] = useState<string | null>(null);

  const timerRef = useRef<number | null>(null);
  /** 아이가 색을 두 번 빠르게 눌러도 한 번만 세게 하는 잠금 */
  const lockedRef = useRef(false);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  /* 🎨 색깔 마을에 처음 들어오면 별 1개 */
  useEffect(() => {
    void claimBuildingStar("color");
  }, []);

  // 라운드가 바뀌면 위에서부터 보이게 합니다.
  useEffect(() => {
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [phase, roundIndex]);

  const startGame = useCallback(() => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    lockedRef.current = false;
    setLetters([]);
    setColors([]);
    setPickedColor(null);
    setRoundIndex(0);
    setPhase("play");
  }, []);

  const backToIntro = useCallback(() => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    lockedRef.current = false;
    setLetters([]);
    setColors([]);
    setPickedColor(null);
    setRoundIndex(0);
    setPhase("intro");
  }, []);

  const handlePick = useCallback(
    (tile: ColorTile) => {
      if (phase !== "play" || lockedRef.current) return;
      lockedRef.current = true;
      setPickedColor(tile.color);

      const nextLetters = [...letters, tile.letter];
      const nextColors = [...colors, tile.color];
      const isLast = roundIndex === rounds.length - 1;

      timerRef.current = window.setTimeout(() => {
        setLetters(nextLetters);
        setColors(nextColors);
        setPickedColor(null);
        lockedRef.current = false;
        if (isLast) {
          setPhase("result");
          // 📺 오늘의 1일 행동 MBTI — 색깔 마을에서 한 판 놀면 '공부·놀이' 1회.
          void trackDailyAction("study", 1);
        } else setRoundIndex(roundIndex + 1);
      }, PICK_MS);
    },
    [colors, letters, phase, roundIndex, rounds.length],
  );

  /* ------------------------------------------------------------- 인트로 */
  if (phase === "intro") {
    return (
      <div className="app-shell color-shell">
        <div className="color-inner">
          <a className="color-home" href="#/taerin">
            <span aria-hidden="true">←</span> 지도로
          </a>

          <section className="color-intro">
            <p className="eyebrow">🎨 색깔 마을</p>
            <h1 className="color-title">색깔 MBTI</h1>
            <p className="color-lede">
              좋아하는 색을 하나씩 골라 봐.
              <br />
              네 글자가 나와!
            </p>

            <ul className="color-intro-steps" aria-label="노는 방법">
              <li>
                <span className="color-step-no">1</span>네 번 고르면 끝나요
              </li>
              <li>
                <span className="color-step-no">2</span>천천히, 마음 가는 색으로
              </li>
              <li>
                <span className="color-step-no">3</span>정답은 없어요
              </li>
            </ul>

            <button className="btn btn--primary btn--full color-start" type="button" onClick={startGame}>
              시작
              <span className="btn-sub">약 30초 · 4라운드</span>
            </button>
          </section>
        </div>
      </div>
    );
  }

  /* -------------------------------------------------------------- 결과 */
  if (phase === "result") {
    const code = buildColorCode(letters);
    const profile = MBTI_PROFILES[code];
    const lines = (profile?.summary ?? "").split("\n").filter(Boolean);

    return (
      <div className="app-shell color-shell">
        <div className="color-inner color-inner--result">
          <p className="eyebrow">색깔 MBTI 결과</p>

          <section className="color-result" aria-label="색깔 MBTI 결과">
            <div className="color-result-swatches" aria-hidden="true">
              {colors.map((color, index) => (
                <span key={`${color}-${index}`} style={{ backgroundColor: color }} />
              ))}
            </div>

            <p className="color-result-name">{colorNickname(letters)}</p>
            <p className="color-result-code">{code}</p>
            <h1 className="color-result-title">{profile?.title ?? "나만의 색"}</h1>

            <ul className="color-result-lines">
              {lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>

            <p className="color-result-note">{COLOR_RESULT_NOTE}</p>
          </section>

          <div className="color-result-actions">
            <button className="btn btn--primary btn--full" type="button" onClick={startGame}>
              다시 하기
            </button>
            <a className="btn btn--ghost btn--full" href="#/taerin">
              지도로
            </a>
          </div>
        </div>
      </div>
    );
  }

  /* -------------------------------------------------------------- 놀이 */
  const round = rounds[roundIndex];
  const isFirstRound = roundIndex === 0 && letters.length === 0;

  return (
    <div className="app-shell color-shell">
      <div className="color-inner">
        <header className="color-play-head">
          {isFirstRound ? (
            <button className="color-home" type="button" onClick={backToIntro}>
              <span aria-hidden="true">←</span> 처음으로
            </button>
          ) : (
            <a className="color-home" href="#/taerin">
              <span aria-hidden="true">←</span> 지도로
            </a>
          )}

          <ol className="color-dots" aria-label={`${roundIndex + 1} / ${rounds.length} 라운드`}>
            {rounds.map((item, index) => (
              <li
                key={item.id}
                className={`color-dot${index < roundIndex ? " is-done" : ""}${
                  index === roundIndex ? " is-current" : ""
                }`}
                aria-current={index === roundIndex ? "step" : undefined}
              />
            ))}
          </ol>
        </header>

        <section className="color-play" aria-label={`${roundIndex + 1}라운드`}>
          <p className="color-round-label">{roundIndex + 1}라운드</p>
          <h1 className="color-question">끌리는 색을 하나 골라 봐</h1>
          <p className="color-hint">정답은 없어. 첫눈에 마음이 간 색을 톡 눌러 봐!</p>

          <ul className="color-grid" aria-label="색 고르기">
            {round.tiles.map((tile, index) => {
              const isPicked = pickedColor === tile.color;
              return (
                <li key={`${tile.color}-${index}`}>
                  <button
                    className={`color-tile${isPicked ? " is-picked" : ""}${
                      pickedColor && !isPicked ? " is-dim" : ""
                    }`}
                    type="button"
                    style={{ backgroundColor: tile.color }}
                    onClick={() => handlePick(tile)}
                    aria-label={`색 ${index + 1}`}
                  />
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}
