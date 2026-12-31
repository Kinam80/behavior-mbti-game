import { TaerinExit } from "./TaerinExit";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { copyText } from "../lib/clipboard";
import { buildInviteUrl } from "../lib/invite";
import { saveResultCard } from "../lib/resultCard";
import { claimBuildingStar } from "../lib/taerinEconomy";
import { trackDailyAction } from "../lib/taerinDailyMbti";
import { trackFunnel } from "../lib/taerinFunnel";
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

/**
 * 🎨 v3.18.0 — 2D 첫 화면의 색깔 MBTI 카드는 `#/taerin-color?start=1` 로 들어와
 * 인트로를 건너뛰고 **바로 1라운드(1번 문제)** 를 엽니다. 직접 주소로 들어오면 인트로 그대로.
 */
function startsImmediately(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const query = window.location.hash.split("?")[1] ?? window.location.search.replace(/^\?/, "");
    return new URLSearchParams(query).get("start") === "1";
  } catch {
    return false;
  }
}

export function ColorMbtiScreen() {
  const rounds = useMemo(() => buildColorRounds(), []);
  const [phase, setPhase] = useState<Phase>(() => (startsImmediately() ? "play" : "intro"));
  const [roundIndex, setRoundIndex] = useState(0);
  const [letters, setLetters] = useState<ColorLetter[]>([]);
  const [colors, setColors] = useState<string[]>([]);
  const [pickedColor, setPickedColor] = useState<string | null>(null);
  const [shareToast, setShareToast] = useState<string | null>(null);

  const timerRef = useRef<number | null>(null);
  const shareToastRef = useRef<number | null>(null);
  /** 아이가 색을 두 번 빠르게 눌러도 한 번만 세게 하는 잠금 */
  const lockedRef = useRef(false);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      if (shareToastRef.current !== null) window.clearTimeout(shareToastRef.current);
    };
  }, []);

  /* 🎨 색깔 마을에 처음 들어오면 별 1개 */
  useEffect(() => {
    void claimBuildingStar("color");
  }, []);

  /** 📈 v3.18.1 — 방문자 퍼널: 색깔 테스트 시작(1라운드) · 완료(결과 화면) */
  const completedRef = useRef(false);
  useEffect(() => {
    if (phase === "play" && roundIndex === 0 && letters.length === 0 && colors.length === 0) {
      trackFunnel("test_start", { mode: "color" });
    }
    if (phase === "result" && !completedRef.current) {
      completedRef.current = true;
      trackFunnel("test_complete", { mode: "color" });
    }
    if (phase !== "result") completedRef.current = false;
  }, [phase, roundIndex, letters.length, colors.length]);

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
          <TaerinExit label="← 처음으로" href="#/" title="테스트 처음 화면으로 돌아가기" />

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
    const nickname = colorNickname(letters);
    const shareText = `내 색깔 MBTI는 ${nickname}! (${code} · ${profile?.title ?? ""}) — 너는 무슨 색이야?`;
    /* 🔗 v3.18.4 — 맨 주소 대신 결과 초대 링크(`?r=color:코드&utm_source=share`).
       코드가 결과 표 밖이면(있을 수 없지만) 옛 `#/taerin-color` 주소로 물러섭니다. */
    const shareUrl =
      buildInviteUrl(
        "color",
        code,
        typeof window === "undefined" ? undefined : window.location.origin,
        typeof window === "undefined" ? undefined : window.location.pathname,
      ) ??
      `${
        typeof window === "undefined" ? "https://mbti.hancum.com/" : `${window.location.origin}${window.location.pathname}`
      }#/taerin-color`;

    const flashShare = (message: string) => {
      setShareToast(message);
      if (shareToastRef.current !== null) window.clearTimeout(shareToastRef.current);
      shareToastRef.current = window.setTimeout(() => setShareToast(null), 2200);
    };

    const handleCopyShare = async () => {
      if (await copyText(`${shareText}\n${shareUrl}`)) {
        trackFunnel("result_share", { mode: "color" });
        flashShare("결과와 링크를 복사했어요");
      }
    };

    const handleNativeShare = async () => {
      if (typeof navigator === "undefined" || typeof navigator.share !== "function") return;
      try {
        await navigator.share({ title: `색깔 MBTI · ${nickname}`, text: shareText, url: shareUrl });
        trackFunnel("result_share", { mode: "color" });
      } catch {
        /* 사용자가 공유를 취소한 경우입니다. */
      }
    };

    const handleSaveCard = async () => {
      const saved = await saveResultCard({
        badge: "🎨 색깔 MBTI 결과",
        emoji: "🎨",
        title: nickname,
        code,
        lines: [profile?.title ?? "", ...lines.slice(0, 2)].filter(Boolean),
        accent: colors[0] ?? "#ff94c4",
        accent2: colors[1] ?? "#4be1c0",
        fileName: `color-${code}`,
      });
      flashShare(saved.ok ? "결과 카드를 저장했어요" : "이 브라우저에서는 카드 저장을 못 했어요");
      if (saved.ok) trackFunnel("result_card_save", { mode: "color" });
    };

    return (
      <div className="app-shell color-shell">
        <div className="color-inner color-inner--result">
          <TaerinExit label="← 처음으로" href="#/" title="테스트 처음 화면으로 돌아가기" />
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

          {/* 🔗 v3.18.0 — 친구에게 결과 공유하기 + 결과 카드 저장 */}
          <section className="share-block color-share-block" aria-label="친구에게 결과 공유하기">
            <p className="share-preview">{shareText}</p>
            <div className="share-actions">
              <button className="btn btn--primary" type="button" onClick={() => void handleCopyShare()}>
                결과 공유하기 (링크 복사)
              </button>
              {typeof navigator !== "undefined" && typeof navigator.share === "function" ? (
                <button className="btn" type="button" onClick={() => void handleNativeShare()}>
                  공유 창 열기
                </button>
              ) : null}
              <button className="btn" type="button" onClick={() => void handleSaveCard()}>
                📥 결과 카드 저장
              </button>
            </div>
            {shareToast ? (
              <div className="toast" role="status" aria-live="polite">
                {shareToast}
              </div>
            ) : null}
          </section>

          <div className="color-result-actions">
            <button className="btn btn--primary btn--full" type="button" onClick={startGame}>
              다시 하기
            </button>
            <a className="btn btn--ghost btn--full" href="#/">
              다른 테스트 보기
            </a>
            <a className="btn btn--ghost btn--full" href="#/taerin">
              🏘️ 3D 지도로 놀러가기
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
          {/* 🚪 진행 중에도 언제든 나가기(v3.5.0) — 첫 라운드에는 '처음으로'도 함께 */}
          <span className="color-play-exits">
            <TaerinExit label="← 처음으로" href="#/" title="테스트 처음 화면으로 돌아가기" />
            {isFirstRound ? (
              <button className="color-home" type="button" onClick={backToIntro}>
                <span aria-hidden="true">←</span> 처음으로
              </button>
            ) : null}
          </span>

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
