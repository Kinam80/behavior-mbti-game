import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SURVIVAL_ITEMS, resolveItems } from "../data/survival/items";
import { SURVIVAL_MAPS } from "../data/survival/maps";
import {
  SURVIVAL_ITEM_COUNT,
  SURVIVAL_MAX_TEXT,
  analyseSessionLocally,
  buildSurvivalResult,
  createSurvivalSession,
  mergeRecentIds,
  type SurvivalSession,
} from "../engine/survival";
import { copyText } from "../lib/clipboard";
import { loadDrawn, saveDrawn } from "../lib/drawHistory";
import { buildInviteUrl } from "../lib/invite";
import { saveResultCard } from "../lib/resultCard";
import { requestSurvivalAnalysis } from "../lib/survivalApi";
import { trackFunnel } from "../lib/taerinFunnel";
import type {
  SurvivalAnalysis,
  SurvivalItem,
  SurvivalMap,
  SurvivalMapId,
  SurvivalResult,
  SurvivalRound,
} from "../types/survival";

/**
 * 🎒 서바이벌 행동 MBTI — 화면 흐름 전체.
 *
 * 지역 고르기 → 물건 3개 고르기 → 위기 3개(서술형) → 종합 분석 → 결과 리포트.
 * 1·2라운드에서는 AI를 부르지 않고 바로 다음 위기로 넘어갑니다. 3라운드를 마치면
 * 세 답변과 물건 사용을 한 번에 모아 `POST /api/mbti-survival/evaluate-session`
 * 으로 종합 채점하고, 실패하면 브라우저 규칙 분석으로 결과를 냅니다.
 */

type Phase = "map" | "items" | "play" | "analyzing" | "result";

interface SurvivalFlowProps {
  onExit: () => void;
}

const ROUND_LABEL = ["첫 번째", "두 번째", "세 번째"];

export function SurvivalFlow({ onExit }: SurvivalFlowProps) {
  const [phase, setPhase] = useState<Phase>("map");
  const [mapId, setMapId] = useState<SurvivalMapId | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [session, setSession] = useState<SurvivalSession | null>(null);
  const [roundIndex, setRoundIndex] = useState(0);
  const [usedIds, setUsedIds] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [analysis, setAnalysis] = useState<SurvivalAnalysis | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  /** 아이가 버튼을 두 번 눌러도 한 번만 제출되게 막는 잠금 */
  const submittingRef = useRef(false);

  useEffect(() => {
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [phase, roundIndex]);

  useEffect(
    () => () => {
      abortRef.current?.abort();
    },
    [],
  );

  const selectedItems = useMemo(() => resolveItems(selectedIds), [selectedIds]);
  const situation = session?.situations[roundIndex] ?? null;
  const tappedItems = useMemo(() => resolveItems(usedIds), [usedIds]);
  const result = useMemo<SurvivalResult | null>(
    () => (session && analysis && phase === "result" ? buildSurvivalResult(session.rounds, analysis) : null),
    [phase, session, analysis],
  );

  /* ---------------------------------------------------------------- 지역 */
  const chooseMap = useCallback((map: SurvivalMap) => {
    setMapId(map.id);
    setSelectedIds([]);
    setSession(null);
    setRoundIndex(0);
    setUsedIds([]);
    setText("");
    setAnalysis(null);
    setPhase("items");
  }, []);

  const chooseRandomMap = useCallback(() => {
    const map = SURVIVAL_MAPS[Math.floor(Math.random() * SURVIVAL_MAPS.length)];
    chooseMap(map);
  }, [chooseMap]);

  /* ---------------------------------------------------------------- 물건 */
  const toggleItem = useCallback((item: SurvivalItem) => {
    setSelectedIds((current) => {
      if (current.includes(item.id)) return current.filter((id) => id !== item.id);
      if (current.length >= SURVIVAL_ITEM_COUNT) return current;
      return [...current, item.id];
    });
  }, []);

  const startRun = useCallback(() => {
    if (!mapId || selectedItems.length !== SURVIVAL_ITEM_COUNT) return;
    const key = `survival:${mapId}`;
    const record = loadDrawn(key);
    const next = createSurvivalSession(mapId, selectedIds, { recentIds: record.ids });
    const drawn = next.situations.map((item) => item.id);
    saveDrawn(key, { ids: mergeRecentIds(record.ids, drawn), last: drawn });
    setSession(next);
    setRoundIndex(0);
    setUsedIds([]);
    setText("");
    setAnalysis(null);
    submittingRef.current = false;
    trackFunnel("test_start", { mode: "survival" });
    setPhase("play");
  }, [mapId, selectedIds, selectedItems.length]);

  /* ---------------------------------------------------------------- 라운드 */
  const toggleUsed = useCallback((item: SurvivalItem) => {
    setUsedIds((current) =>
      current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id],
    );
  }, []);

  const addHint = useCallback((hint: string) => {
    setText((current) => (current.trim() ? `${current.trim()} ${hint}` : hint).slice(0, SURVIVAL_MAX_TEXT));
  }, []);

  /**
   * 라운드 제출 — 1·2라운드는 곧바로 다음 위기로, 3라운드는 세 답을 모아
   * 한 번만 종합 채점합니다. (중간 AI 호출·중간 칭찬 화면 없음)
   */
  const submit = useCallback(async () => {
    if (!session || !situation || submittingRef.current) return;
    const trimmed = text.trim();
    if (!trimmed || tappedItems.length === 0) return;

    submittingRef.current = true;
    const entry: SurvivalRound = { situation, usedItems: tappedItems, freeText: trimmed };
    const rounds = [...session.rounds, entry];
    setSession({ ...session, rounds });
    setUsedIds([]);
    setText("");

    if (rounds.length < session.situations.length) {
      setRoundIndex(rounds.length);
      submittingRef.current = false;
      return;
    }

    setPhase("analyzing");
    const local = analyseSessionLocally(rounds, session.items);
    setAnalysis(local);

    const controller = new AbortController();
    abortRef.current = controller;
    const remote = await requestSurvivalAnalysis(
      {
        mapName: session.map.name,
        selectedItems: session.items,
        rounds: rounds.map((item, index) => ({
          round: index + 1,
          situation: item.situation.text,
          usedItems: item.usedItems,
          freeText: item.freeText,
        })),
      },
      local,
      { signal: controller.signal },
    );
    abortRef.current = null;
    setAnalysis(remote);
    setPhase("result");
    trackFunnel("test_complete", { mode: "survival" });
    submittingRef.current = false;
  }, [session, situation, tappedItems, text]);

  const replay = useCallback(() => {
    setPhase("map");
    setMapId(null);
    setSelectedIds([]);
    setSession(null);
    setRoundIndex(0);
    setUsedIds([]);
    setText("");
    setAnalysis(null);
    submittingRef.current = false;
  }, []);

  /* ---------------------------------------------------------------- 화면 */
  const total = session?.situations.length ?? 3;

  return (
    <div className={`app-shell survival-shell survival-shell--${mapId ?? "none"}`}>
      <div className="survival">
        <header className="survival-top">
          {/* v3.9.8 — 나가기는 화면 맨 위 공통 `← 마을로` 하나로 통일했습니다.
              (예전의 `← 처음으로` 단추는 그 위에 겹쳐 보여 지웠습니다.) */}
          <span className="survival-chip">🎒 서바이벌 행동 MBTI</span>
          <span className="survival-made">물건 3개 · 서술형</span>
        </header>

        <ol className="survival-steps" aria-label="진행 단계">
          <li className={phase === "map" ? "is-now" : "is-done"}>
            <span>1</span> 지역
          </li>
          <li className={phase === "items" ? "is-now" : phase === "map" ? "" : "is-done"}>
            <span>2</span> 물건 3개
          </li>
          <li className={phase === "play" || phase === "analyzing" || phase === "result" ? "is-now" : ""}>
            <span>3</span> 위기 넘기기
          </li>
        </ol>

        {phase === "map" ? <MapStep onPick={chooseMap} onRandom={chooseRandomMap} /> : null}

        {phase === "items" && mapId ? (
          <ItemsStep
            mapId={mapId}
            selectedIds={selectedIds}
            onToggle={toggleItem}
            onBack={() => setPhase("map")}
            onStart={startRun}
          />
        ) : null}

        {phase === "play" && session && situation ? (
          <PlayStep
            session={session}
            roundIndex={roundIndex}
            total={total}
            situationText={situation.text}
            hints={situation.hints}
            tapped={tappedItems}
            text={text}
            onToggleUsed={toggleUsed}
            onText={setText}
            onHint={addHint}
            onSubmit={submit}
          />
        ) : null}

        {phase === "analyzing" ? <AnalyzingStep /> : null}

        {phase === "result" && result ? (
          <ResultStep result={result} mapId={mapId ?? "amazon"} onReplay={replay} onExit={onExit} />
        ) : null}
      </div>
    </div>
  );
}

/* ==================================================================== *
 * 1단계 — 지역
 * ==================================================================== */
function MapStep({ onPick, onRandom }: { onPick: (map: SurvivalMap) => void; onRandom: () => void }) {
  return (
    <section className="survival-panel" aria-label="지역 고르기">
      <h1 className="survival-title">
        어디로 <span className="survival-highlight">모험</span>을 떠날까요?
      </h1>
      <p className="survival-lede">
        지역을 고르면 위기 상황 3개가 기다려요.
        <br />
        가방에는 물건을 딱 <strong>3개</strong>만 넣을 수 있어요!
      </p>

      <div className="survival-maps">
        {SURVIVAL_MAPS.map((map) => (
          <button
            key={map.id}
            type="button"
            className={`survival-map survival-map--${map.id}`}
            onClick={() => onPick(map)}
          >
            <span className="survival-map-emoji" aria-hidden="true">
              {map.emoji}
            </span>
            <span className="survival-map-body">
              <span className="survival-map-name">{map.name}</span>
              <span className="survival-map-tag">{map.tagline}</span>
              <span className="survival-map-preview">{map.preview}</span>
            </span>
            <span className="survival-map-go" aria-hidden="true">
              →
            </span>
          </button>
        ))}
      </div>

      <button className="survival-random" type="button" onClick={onRandom}>
        🎲 어디로 갈지 모르겠다면? 랜덤 지역으로 떠나기
      </button>
    </section>
  );
}

/* ==================================================================== *
 * 2단계 — 물건 3개
 * ==================================================================== */
function ItemsStep({
  mapId,
  selectedIds,
  onToggle,
  onBack,
  onStart,
}: {
  mapId: SurvivalMapId;
  selectedIds: string[];
  onToggle: (item: SurvivalItem) => void;
  onBack: () => void;
  onStart: () => void;
}) {
  const map = SURVIVAL_MAPS.find((item) => item.id === mapId);
  const count = selectedIds.length;
  const ready = count === SURVIVAL_ITEM_COUNT;

  return (
    <section className="survival-panel" aria-label="물건 고르기">
      <div className="survival-headline">
        <span className="survival-map-emoji survival-map-emoji--sm" aria-hidden="true">
          {map?.emoji}
        </span>
        <div>
          <h1 className="survival-title survival-title--sm">{map?.name}에 갈 가방을 챙겨요</h1>
          <p className="survival-sub">{map?.vibe}</p>
        </div>
      </div>

      <p className="survival-lede">
        이 가방에는 <strong>물건 3개</strong>만 들어가요.
        <br />
        어떤 물건을 고르든 정답은 없어요. 쓰기 좋아 보이는 걸 골라요!
      </p>

      <div className="survival-counter" role="status" aria-live="polite">
        <span className={`survival-counter-num${ready ? " is-ready" : ""}`}>{count}</span>
        <span className="survival-counter-total">/ {SURVIVAL_ITEM_COUNT} 개 담음</span>
      </div>

      <div className="survival-items">
        {SURVIVAL_ITEMS.map((item) => {
          const picked = selectedIds.includes(item.id);
          const disabled = !picked && count >= SURVIVAL_ITEM_COUNT;
          return (
            <button
              key={item.id}
              type="button"
              className={`survival-item${picked ? " is-picked" : ""}`}
              aria-pressed={picked}
              disabled={disabled}
              onClick={() => onToggle(item)}
            >
              <span className="survival-item-emoji" aria-hidden="true">
                {item.emoji}
              </span>
              <span className="survival-item-name">{item.name}</span>
              <span className="survival-item-note">{item.note}</span>
              {picked ? (
                <span className="survival-item-check" aria-hidden="true">
                  ✓
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="survival-actions">
        <button className="survival-ghost" type="button" onClick={onBack}>
          ← 지역 다시 고르기
        </button>
        <button className="survival-cta" type="button" disabled={!ready} onClick={onStart}>
          {ready ? `${map?.name}로 출발! →` : "물건 3개를 골라 주세요"}
        </button>
      </div>
    </section>
  );
}

/* ==================================================================== *
 * 3단계 — 위기 3개 (서술형, 라운드 사이에 끊김 없이)
 * ==================================================================== */
function PlayStep({
  session,
  roundIndex,
  total,
  situationText,
  hints,
  tapped,
  text,
  onToggleUsed,
  onText,
  onHint,
  onSubmit,
}: {
  session: SurvivalSession;
  roundIndex: number;
  total: number;
  situationText: string;
  hints: [string, string];
  tapped: SurvivalItem[];
  text: string;
  onToggleUsed: (item: SurvivalItem) => void;
  onText: (value: string) => void;
  onHint: (hint: string) => void;
  onSubmit: () => void;
}) {
  const isLast = roundIndex + 1 >= total;
  const canSubmit = tapped.length > 0 && text.trim().length >= 2;

  return (
    <section className="survival-panel" aria-label={`${roundIndex + 1}번째 위기`}>
      <div className="survival-progress">
        <span className="survival-progress-map">
          {session.map.emoji} {session.map.name}
        </span>
        <span className="survival-progress-dots" aria-label={`${roundIndex + 1} / ${total}`}>
          {Array.from({ length: total }).map((_, index) => (
            <span
              key={index}
              aria-hidden="true"
              className={`survival-dot${index < roundIndex ? " is-done" : ""}${
                index === roundIndex ? " is-now" : ""
              }`}
            />
          ))}
        </span>
        <span className="survival-progress-count">
          {roundIndex + 1} / {total}
        </span>
      </div>

      <div className="survival-crisis">
        <span className="survival-crisis-tag">{ROUND_LABEL[roundIndex] ?? "새로운"} 위기!</span>
        <p className="survival-crisis-text">{situationText}</p>
      </div>

      <div className="survival-block">
        <h2 className="survival-block-title">
          <span aria-hidden="true">🎒</span> 가방 속 물건에서 골라요 <em>1개 이상</em>
        </h2>
        <div className="survival-bag">
          {session.items.map((item) => {
            const picked = tapped.some((used) => used.id === item.id);
            return (
              <button
                key={item.id}
                type="button"
                className={`survival-bag-item${picked ? " is-picked" : ""}`}
                aria-pressed={picked}
                onClick={() => onToggleUsed(item)}
              >
                <span aria-hidden="true">{item.emoji}</span>
                <span>{item.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="survival-block">
        <label className="survival-block-title" htmlFor="survival-answer">
          <span aria-hidden="true">💭</span> 이 물건으로 어떻게 해결할까요?
        </label>
        <textarea
          id="survival-answer"
          className="survival-textarea"
          value={text}
          maxLength={SURVIVAL_MAX_TEXT}
          rows={4}
          placeholder="예: 손거울로 햇빛을 반사해서 악어 눈을 부시게 했어요."
          onChange={(event) => onText(event.target.value.slice(0, SURVIVAL_MAX_TEXT))}
        />
        <div className="survival-textmeta">
          <span>
            {text.trim().length} / {SURVIVAL_MAX_TEXT}자
          </span>
          <span>짧아도 괜찮아요!</span>
        </div>

        <div className="survival-hints">
          <span className="survival-hints-label">막히면 눌러 봐요</span>
          {hints.map((hint) => (
            <button key={hint} type="button" className="survival-hint" onClick={() => onHint(hint)}>
              💡 {hint}
            </button>
          ))}
        </div>
      </div>

      <button className="survival-cta survival-cta--big" type="button" disabled={!canSubmit} onClick={onSubmit}>
        {tapped.length === 0
          ? "쓸 물건을 먼저 톡 눌러요"
          : text.trim().length < 2
            ? "내 생각을 적어 주세요"
            : isLast
              ? "3가지 답으로 결과 보기 ✨"
              : "다음 위기로 →"}
      </button>

      {!isLast ? (
        <p className="survival-next-note">답을 적으면 바로 다음 위기로 넘어가요. 3개를 다 쓰면 한 번에 분석해요.</p>
      ) : null}
    </section>
  );
}

/* ==================================================================== *
 * 4단계 — 종합 분석 중
 * ==================================================================== */
function AnalyzingStep() {
  return (
    <section className="survival-panel survival-analyzing" aria-live="polite">
      <div className="survival-spinner" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
      <h1 className="survival-title survival-title--sm">3가지 위기 대처를 모아 종합 분석하고 있어요…</h1>
      <p className="survival-lede">
        세 라운드에 적은 답과 고른 물건을 한 번에 읽고 있어요.
        <br />
        잠시만 기다려 주세요.
      </p>
      <ul className="survival-analyzing-list">
        <li>1·2·3라운드 답변 읽기</li>
        <li>네 가지 성향의 행동 근거 찾기</li>
        <li>아쉬운 점·보완할 점 정리하기</li>
      </ul>
    </section>
  );
}

/* ==================================================================== *
 * 5단계 — 결과
 * ==================================================================== */
function ResultStep({
  result,
  mapId,
  onReplay,
  onExit,
}: {
  result: SurvivalResult;
  mapId: SurvivalMapId;
  onReplay: () => void;
  onExit: () => void;
}) {
  const map = SURVIVAL_MAPS.find((item) => item.id === mapId);
  const profile = result.profile;
  const analysis = result.analysis;
  const [shareToast, setShareToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    };
  }, []);
  const flashShare = (message: string) => {
    setShareToast(message);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setShareToast(null), 2200);
  };
  const shareText = `내 서바이벌 행동 MBTI는 ${profile.nickname}! (${profile.code}) — 너는 어떤 동물이야?`;
  /* 🔗 v3.18.4 — 맨 주소 대신 결과 초대 링크(`?r=survival:코드&utm_source=share`).
     코드가 결과 표 밖이면 옛 `#/survival` 주소로 물러섭니다. */
  const shareUrl =
    buildInviteUrl(
      "survival",
      profile.code,
      typeof window === "undefined" ? undefined : window.location.origin,
      typeof window === "undefined" ? undefined : window.location.pathname,
    ) ??
    `${
      typeof window === "undefined" ? "https://mbti.hancum.com/" : `${window.location.origin}${window.location.pathname}`
    }#/survival`;
  const handleCopyShare = async () => {
    if (await copyText(`${shareText}\n${shareUrl}`)) {
      trackFunnel("result_share", { mode: "survival" });
      flashShare("결과와 링크를 복사했어요");
    }
  };
  const handleNativeShare = async () => {
    if (typeof navigator === "undefined" || typeof navigator.share !== "function") return;
    try {
      await navigator.share({ title: `서바이벌 행동 MBTI · ${profile.nickname}`, text: shareText, url: shareUrl });
      trackFunnel("result_share", { mode: "survival" });
    } catch {
      /* 사용자가 공유를 취소한 경우입니다. */
    }
  };
  const handleSaveCard = async () => {
    const saved = await saveResultCard({
      badge: `🎒 ${map?.name ?? "서바이벌"} 탐험 완료!`,
      emoji: profile.emoji,
      title: profile.nickname,
      code: `${profile.code} · ${map?.name ?? ""}`.trim(),
      lines: [profile.style, analysis.summary].filter(Boolean),
      accent: "#ffb35c",
      accent2: "#4be1c0",
      fileName: `survival-${profile.code}`,
    });
    flashShare(saved.ok ? "결과 카드를 저장했어요" : "이 브라우저에서는 카드 저장을 못 했어요");
    if (saved.ok) trackFunnel("result_card_save", { mode: "survival" });
  };

  return (
    <section className={`survival-panel survival-result survival-result--${mapId}`} aria-label="결과">
      <p className="survival-result-eyebrow">{map?.name} 탐험 완료!</p>

      <div className="survival-result-hero">
        <span className="survival-result-emoji" aria-hidden="true">
          {profile.emoji}
        </span>
        <p className="survival-result-mbti">{profile.code}</p>
        <h1 className="survival-result-name">{profile.nickname}</h1>
        <p className="survival-result-summary">{analysis.summary}</p>
        <p className="survival-result-style">“{profile.style}”</p>
      </div>

      <div className="survival-card">
        <h2 className="survival-card-title">내 성향 네 가지</h2>
        <p className="survival-card-sub">세 번의 위기에서 실제로 쓴 말과 물건을 근거로 봤어요.</p>
        <ul className="survival-axes">
          {result.breakdown.map((axis) => {
            const plusWins = axis.letter === axis.plusLetter;
            return (
              <li key={axis.key} className="survival-axis">
                <div className="survival-axis-top">
                  <span className="survival-axis-letter">{axis.letter}</span>
                  <span className="survival-axis-kid">{axis.kidLine}</span>
                </div>
                <div
                  className={`survival-axis-bar${plusWins ? "" : " is-right"}`}
                  role="img"
                  aria-label={`${axis.plusLabel} ${axis.plusPercent}%, ${axis.minusLabel} ${100 - axis.plusPercent}%`}
                >
                  <span className="survival-axis-fill" style={{ width: `${axis.strength}%` }} />
                </div>
                <div className="survival-axis-ends">
                  <span>{axis.plusLabel}</span>
                  <span>{axis.minusLabel}</span>
                </div>
                <p className="survival-axis-evidence">{analysis.axisEvidence[axis.key]}</p>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="survival-card">
        <h2 className="survival-card-title">아쉬운 점 · 보완할 점 · 바라는 점</h2>
        <ul className="survival-feedback">
          <li className="survival-feedback-row">
            <span className="survival-feedback-label survival-feedback-label--weak">아쉬운 점</span>
            <p className="survival-feedback-text">{analysis.weaknesses}</p>
          </li>
          <li className="survival-feedback-row">
            <span className="survival-feedback-label survival-feedback-label--next">보완할 점</span>
            <p className="survival-feedback-text">{analysis.improvements}</p>
          </li>
          <li className="survival-feedback-row">
            <span className="survival-feedback-label survival-feedback-label--hope">바라는 점</span>
            <p className="survival-feedback-text">{analysis.expectations}</p>
          </li>
        </ul>
      </div>

      <div className="survival-card">
        <h2 className="survival-card-title">물건 활용 분석</h2>
        <p className="survival-card-sub">{analysis.itemReview}</p>
        <ol className="survival-rounds">
          {result.highlights.map((highlight, index) => (
            <li key={`${highlight.situation}-${index}`} className="survival-round">
              <p className="survival-round-situation">
                {index + 1}. {highlight.situation}
              </p>
              <div className="survival-round-items">
                {highlight.items.length ? (
                  highlight.items.map((item) => (
                    <span key={item.id} className="survival-round-item">
                      {item.emoji} {item.name}
                    </span>
                  ))
                ) : (
                  <span className="survival-round-item survival-round-item--none">맨손으로 해결!</span>
                )}
              </div>
              <p className="survival-round-text">“{highlight.text}”</p>
            </li>
          ))}
        </ol>
      </div>

      <div className="survival-signature">
        <span className="survival-signature-badge">🎒 3라운드 서술형</span>
        <p>서바이벌 행동 MBTI · 물건 3개로 위기를 넘겨라!</p>
      </div>

      {/* 🔗 v3.18.0 — 친구에게 결과 공유하기 + 결과 카드 저장 */}
      <div className="survival-card survival-share">
        <h2 className="survival-card-title">친구에게 내 결과 공유하기</h2>
        <p className="survival-card-sub">{shareText}</p>
        <div className="survival-actions survival-share-actions">
          <button className="survival-cta" type="button" onClick={() => void handleCopyShare()}>
            결과 공유하기 (링크 복사)
          </button>
          {typeof navigator !== "undefined" && typeof navigator.share === "function" ? (
            <button className="survival-ghost" type="button" onClick={() => void handleNativeShare()}>
              공유 창 열기
            </button>
          ) : null}
          <button className="survival-ghost" type="button" onClick={() => void handleSaveCard()}>
            📥 결과 카드 저장
          </button>
        </div>
        {shareToast ? (
          <div className="toast" role="status" aria-live="polite">
            {shareToast}
          </div>
        ) : null}
      </div>

      <div className="survival-actions">
        <button className="survival-ghost" type="button" onClick={onExit}>
          다른 테스트 보기
        </button>
        <button className="survival-cta" type="button" onClick={onReplay}>
          다른 지역에서 또 도전! 🎒
        </button>
      </div>

      <p className="survival-note">이 결과는 재미로 보는 성향 놀이예요. 오늘의 선택을 이야기해 주세요.</p>
    </section>
  );
}
