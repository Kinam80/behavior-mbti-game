import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SURVIVAL_ITEMS, resolveItems } from "../data/survival/items";
import { SURVIVAL_MAPS } from "../data/survival/maps";
import {
  SURVIVAL_ITEM_COUNT,
  SURVIVAL_MAX_TEXT,
  buildSurvivalResult,
  createSurvivalSession,
  localEvaluate,
  mergeRecentIds,
  type SurvivalSession,
} from "../engine/survival";
import { loadDrawn, saveDrawn } from "../lib/drawHistory";
import { requestSurvivalEvaluation } from "../lib/survivalApi";
import type {
  SurvivalEvaluation,
  SurvivalItem,
  SurvivalMap,
  SurvivalMapId,
  SurvivalResult,
  SurvivalRound,
} from "../types/survival";

/**
 * 🎒 태린's 서바이벌 MBTI — 화면 흐름 전체.
 *
 * 지역 고르기 → 물건 3개 고르기 → 위기 3개(서술형) → 결과 리포트.
 * 기존 정밀·어린이·MZ 테스트의 상태와 분리되어 있어 서로 영향을 주지 않습니다.
 */

type Phase = "map" | "items" | "play" | "result";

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
  const [pending, setPending] = useState(false);
  const [evaluation, setEvaluation] = useState<SurvivalEvaluation | null>(null);
  const abortRef = useRef<AbortController | null>(null);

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
  const round = session?.rounds[roundIndex] ?? null;
  const situation = session?.situations[roundIndex] ?? null;
  const tappedItems = useMemo(() => resolveItems(usedIds), [usedIds]);
  const result = useMemo<SurvivalResult | null>(
    () => (session && phase === "result" ? buildSurvivalResult(session.rounds) : null),
    [phase, session],
  );

  /* ---------------------------------------------------------------- 지역 */
  const chooseMap = useCallback((map: SurvivalMap) => {
    setMapId(map.id);
    setSelectedIds([]);
    setSession(null);
    setRoundIndex(0);
    setUsedIds([]);
    setText("");
    setEvaluation(null);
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
    setEvaluation(null);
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

  const submit = useCallback(async () => {
    if (!session || !situation || pending) return;
    const trimmed = text.trim();
    if (!trimmed || tappedItems.length === 0) return;
    setPending(true);
    const local = localEvaluate({ freeText: trimmed, selectedItems: session.items, usedItems: tappedItems });

    const controller = new AbortController();
    abortRef.current = controller;
    const remote = await requestSurvivalEvaluation(
      {
        mapName: session.map.name,
        situation: situation.text,
        selectedItems: session.items.map((item) => item.name),
        freeText: trimmed,
        round: roundIndex + 1,
      },
      { signal: controller.signal },
    );

    const finalEvaluation: SurvivalEvaluation = remote
      ? {
          ...remote,
          reason: remote.reason || local.reason,
          usedItems: remote.usedItems.length ? remote.usedItems : local.usedItems,
        }
      : local;

    const entry: SurvivalRound = {
      situation,
      usedItems: tappedItems,
      freeText: trimmed,
      evaluation: finalEvaluation,
    };
    setSession((current) => (current ? { ...current, rounds: [...current.rounds, entry] } : current));
    setEvaluation(finalEvaluation);
    setPending(false);
    abortRef.current = null;
  }, [pending, roundIndex, session, situation, tappedItems, text]);

  const nextRound = useCallback(() => {
    if (!session) return;
    setEvaluation(null);
    setUsedIds([]);
    setText("");
    if (roundIndex + 1 >= session.situations.length) {
      setPhase("result");
      return;
    }
    setRoundIndex((current) => current + 1);
  }, [roundIndex, session]);

  const replay = useCallback(() => {
    setPhase("map");
    setMapId(null);
    setSelectedIds([]);
    setSession(null);
    setRoundIndex(0);
    setUsedIds([]);
    setText("");
    setEvaluation(null);
  }, []);

  /* ---------------------------------------------------------------- 화면 */
  const total = session?.situations.length ?? 3;

  return (
    <div className={`app-shell survival-shell survival-shell--${mapId ?? "none"}`}>
      <div className="survival">
        <header className="survival-top">
          <button className="survival-back" type="button" onClick={onExit}>
            ← 처음으로
          </button>
          <span className="survival-chip">🎒 태린's 서바이벌 MBTI</span>
          <span className="survival-made" aria-label="태린이 만든 게임">
            Made by 태린
          </span>
        </header>

        <ol className="survival-steps" aria-label="진행 단계">
          <li className={phase === "map" ? "is-now" : "is-done"}>
            <span>1</span> 지역
          </li>
          <li className={phase === "items" ? "is-now" : phase === "map" ? "" : "is-done"}>
            <span>2</span> 물건 3개
          </li>
          <li className={phase === "play" || phase === "result" ? "is-now" : ""}>
            <span>3</span> 위기 넘기기
          </li>
        </ol>

        {phase === "map" ? (
          <MapStep onPick={chooseMap} onRandom={chooseRandomMap} />
        ) : null}

        {phase === "items" && mapId ? <ItemsStep
          mapId={mapId}
          selectedIds={selectedIds}
          onToggle={toggleItem}
          onBack={() => setPhase("map")}
          onStart={startRun}
        /> : null}

        {phase === "play" && session && situation ? (
          <PlayStep
            session={session}
            roundIndex={roundIndex}
            total={total}
            situationText={situation.text}
            hints={situation.hints}
            tapped={tappedItems}
            text={text}
            pending={pending}
            evaluation={evaluation}
            onToggleUsed={toggleUsed}
            onText={setText}
            onHint={addHint}
            onSubmit={submit}
            onNext={nextRound}
            done={Boolean(round)}
            isLast={roundIndex + 1 >= total}
          />
        ) : null}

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
 * 3단계 — 위기 3개 (서술형)
 * ==================================================================== */
function PlayStep({
  session,
  roundIndex,
  total,
  situationText,
  hints,
  tapped,
  text,
  pending,
  evaluation,
  onToggleUsed,
  onText,
  onHint,
  onSubmit,
  onNext,
  done,
  isLast,
}: {
  session: SurvivalSession;
  roundIndex: number;
  total: number;
  situationText: string;
  hints: [string, string];
  tapped: SurvivalItem[];
  text: string;
  pending: boolean;
  evaluation: SurvivalEvaluation | null;
  onToggleUsed: (item: SurvivalItem) => void;
  onText: (value: string) => void;
  onHint: (hint: string) => void;
  onSubmit: () => void;
  onNext: () => void;
  done: boolean;
  isLast: boolean;
}) {
  const canSubmit = tapped.length > 0 && text.trim().length >= 2 && !pending && !done;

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
                disabled={done || pending}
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
          disabled={done || pending}
          onChange={(event) => onText(event.target.value.slice(0, SURVIVAL_MAX_TEXT))}
        />
        <div className="survival-textmeta">
          <span>{text.trim().length} / {SURVIVAL_MAX_TEXT}자</span>
          <span>짧아도 괜찮아요!</span>
        </div>

        {!done ? (
          <div className="survival-hints">
            <span className="survival-hints-label">막히면 눌러 봐요</span>
            {hints.map((hint) => (
              <button key={hint} type="button" className="survival-hint" onClick={() => onHint(hint)}>
                💡 {hint}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {evaluation ? (
        <div className="survival-praise" role="status" aria-live="polite">
          <div className="survival-praise-head">
            <span aria-hidden="true">🌟</span> AI 선생님의 칭찬
          </div>
          <p className="survival-praise-text">{evaluation.reason}</p>
          {tapped.length ? (
            <div className="survival-praise-items">
              {tapped.map((item) => (
                <span key={item.id} className="survival-praise-item">
                  {item.emoji} {item.name}
                </span>
              ))}
            </div>
          ) : null}
          <button className="survival-cta" type="button" onClick={onNext}>
            {isLast ? "결과 보러 가기 🎉" : "다음 위기로 →"}
          </button>
        </div>
      ) : (
        <button className="survival-cta survival-cta--big" type="button" disabled={!canSubmit} onClick={onSubmit}>
          {pending ? "AI 선생님이 읽고 있어요…" : tapped.length === 0 ? "쓸 물건을 먼저 톡 눌러요" : text.trim().length < 2 ? "내 생각을 적어 주세요" : "내 생각 보여주기 ✨"}
        </button>
      )}
    </section>
  );
}

/* ==================================================================== *
 * 4단계 — 결과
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

  return (
    <section className={`survival-panel survival-result survival-result--${mapId}`} aria-label="결과">
      <p className="survival-result-eyebrow">{map?.name} 탐험 완료!</p>

      <div className="survival-result-hero">
        <span className="survival-result-emoji" aria-hidden="true">
          {profile.emoji}
        </span>
        <p className="survival-result-mbti">{profile.code}</p>
        <h1 className="survival-result-name">{profile.nickname}</h1>
        <p className="survival-result-praise">{profile.praise}</p>
        <p className="survival-result-style">“{profile.style}”</p>
      </div>

      <div className="survival-card">
        <h2 className="survival-card-title">내 성향 네 가지</h2>
        <ul className="survival-axes">
          {result.breakdown.map((axis) => {
            const plusWins = axis.letter === axis.plusLetter;
            const plusShare = plusWins ? axis.plusPercent : 100 - axis.plusPercent;
            return (
              <li key={axis.key} className="survival-axis">
                <div className="survival-axis-top">
                  <span className="survival-axis-letter">{axis.letter}</span>
                  <span className="survival-axis-kid">{axis.kidLine}</span>
                </div>
                <div
                  className={`survival-axis-bar${plusWins ? "" : " is-right"}`}
                  role="img"
                  aria-label={`${axis.plusLabel} ${plusShare}%, ${axis.minusLabel} ${100 - plusShare}%`}
                >
                  <span className="survival-axis-fill" style={{ width: `${axis.plusPercent}%` }} />
                </div>
                <div className="survival-axis-ends">
                  <span>{axis.plusLabel}</span>
                  <span>{axis.minusLabel}</span>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="survival-card">
        <h2 className="survival-card-title">내가 잘하는 것</h2>
        <ul className="survival-strengths">
          {profile.strengths.map((strength) => (
            <li key={strength}>
              <span aria-hidden="true">⭐</span> {strength}
            </li>
          ))}
        </ul>
        <p className="survival-cheer">
          <span aria-hidden="true">🌱</span> {profile.cheer}
        </p>
      </div>

      <div className="survival-card">
        <h2 className="survival-card-title">내가 쓴 물건 활용 분석</h2>
        <p className="survival-card-sub">
          같은 물건이라도 태린이의 방법은 하나뿐이에요. 3번의 위기를 어떻게 넘겼는지 봐요!
        </p>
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
              <p className="survival-round-praise">{highlight.praise}</p>
            </li>
          ))}
        </ol>
      </div>

      <div className="survival-signature">
        <span className="survival-signature-badge">🎒 Made by 태린</span>
        <p>태린이가 기획한 서바이벌 MBTI · 물건 3개로 위기를 넘겨라!</p>
      </div>

      <div className="survival-actions">
        <button className="survival-ghost" type="button" onClick={onExit}>
          다른 테스트 보기
        </button>
        <button className="survival-cta" type="button" onClick={onReplay}>
          다른 지역에서 또 도전! 🎒
        </button>
      </div>

      <p className="survival-note">
        이 결과는 재미로 보는 성향 놀이예요. 태린이의 오늘 선택을 칭찬해 주세요.
      </p>
    </section>
  );
}
