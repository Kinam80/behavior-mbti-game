import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AboutPage } from "./components/AboutPage";
import { ContactPage } from "./components/ContactPage";
import { GameScreen } from "./components/GameScreen";
import { Landing } from "./components/Landing";
import { ColorMbtiScreen } from "./components/ColorMbtiScreen";
import { MiniGameScreen } from "./components/MiniGameScreen";
import { ModeGameScreen } from "./components/ModeGameScreen";
import { ModeResultScreen } from "./components/ModeResultScreen";
import { SurvivalFlow } from "./components/SurvivalFlow";
import { TaerinAvatarScreen } from "./components/TaerinAvatar";
import { TaerinField } from "./components/TaerinField";
import { TaerinHome } from "./components/TaerinHome";
import { TaerinExit } from "./components/TaerinExit";
import { TaerinChannelBar } from "./components/TaerinChannelBadge";
import { TaerinStarToast } from "./components/TaerinStarToast";
import { TaerinPartyKeeper } from "./components/TaerinPartyKeeper";
import { TaerinLounge } from "./components/TaerinLounge";
import { TaerinSchool } from "./components/TaerinSchool";
import { TaerinStudy } from "./components/TaerinStudy";
import { VillageScene } from "./components/VillageScene";
import { recallAvatarName } from "./lib/taerinAvatar";
import { PrivacyPage } from "./components/PrivacyPage";
import { ResultScreen } from "./components/ResultScreen";
import { SiteFooter, SiteHeader } from "./components/SiteChrome";
import { buildMiniGameProfile } from "./engine/minigame";
import {
  answerModeChoice,
  buildModeResult,
  createModeSession,
  currentModeScenario,
  type ModeSession,
} from "./engine/modeTest";
import {
  answerChoice,
  buildResult,
  continueToDeep,
  createSession,
  currentScenario,
  startLiteFromHero,
  type SessionState,
  type StartMode,
} from "./engine/session";
import { drawQuiz } from "./engine/draw";
import { REWARDED_ATTEMPTS_REWARD } from "./lib/adManager";
import { ROUTE_DESCRIPTIONS, ROUTE_TITLES, isWorldEntry, useRoute } from "./lib/router";
import { useTaerinPresence } from "./lib/taerinPresence";
import { trackFunnel } from "./lib/taerinFunnel";
import {
  dismissInvite,
  inviteDisplay,
  inviteKey,
  isInviteDismissed,
  readInviteFromLocation,
  type InviteDisplay,
} from "./lib/invite";
import { loadStoredAvatar } from "./lib/taerinAvatar";
import { preloadVrm, readVrmEnabled } from "./lib/taerinVrm";
import { TaerinEditorBar } from "./components/TaerinEditorBar";
import { readChallengeFromLocation, type SharedChallenge } from "./lib/share";
import {
  consumeAttempt,
  grantAttempts,
  loadProgress,
  recordRun,
  unlockDeepInsight as persistInsightUnlock,
} from "./lib/storage";
import type { MiniGameProgress, MiniGameSummary } from "./types/minigame";
import type { ChoiceOption, ScenarioNode } from "./types/game";
import type { ModeChoice, ModeKey } from "./types/modeTest";

/** 선택 직후 마이크로 피드백이 머무는 시간 */
const FEEDBACK_MS = 700;

interface MiniRun {
  id: number;
  seed: number;
  shield: boolean;
}

export default function App() {
  const route = useRoute();
  /**
   * 🏘️ v3.18.0 — 첫 화면(`#/`)은 가벼운 **2D 테스트 입구**를 먼저 엽니다.
   * 3D 마을(`태린이 지도`)은 `#/taerin` · `#/world` · `?view=world` · 초대 링크(`?room=ABCD`)로
   * 원할 때만 들어갑니다. 주소가 2D로 돌아오면(나가기) 화면을 다시 그리기 위한 값입니다.
   */
  const [entryNonce, setEntryNonce] = useState(0);
  void entryNonce;
  const worldEntry = isWorldEntry(route);
  /* 📊 접속 현황 — 어느 화면이든 35초마다 조용히 한 번 알립니다(관리자 통계의 원천) */
  useTaerinPresence(worldEntry && route === "home" ? "world" : route);
  /* 🧍 v3.9.0 — 마을에 들어가기 전에 VRM(12~14MB)을 미리 받아 둡니다.
   * 그러면 입장 첫 프레임부터 VRM 이 서고, 구형 인형이 잠깐 보이지 않습니다.
   * ⚠️ v3.18.0 — 2D 첫 화면에서는 3D·VRM 을 미리 받지 않습니다(가벼운 입구를 지키기). */
  useEffect(() => {
    if (!worldEntry) return;
    if (!readVrmEnabled()) return;
    const stored = loadStoredAvatar();
    void preloadVrm(stored?.parts?.gender === "boy" ? "boy" : "girl");
  }, [worldEntry]);
  const [session, setSession] = useState<SessionState | null>(() => {
    /* ⚡ v3.18.4 — `#/light` · `#/deep` 로 들어오면 별도 시작 화면 없이 그 테스트를 바로 엽니다.
       (예전에는 라우터 별칭이 없어 home 허브로 빠졌습니다) */
    if (route === "light") return createSession("lite");
    if (route === "deep") return createSession("deep");
    return null;
  });
  const [feedback, setFeedback] = useState<string | null>(null);
  const [picked, setPicked] = useState<ChoiceOption | null>(null);
  const [locked, setLocked] = useState(false);
  const [view, setView] = useState<"quiz" | "mini">("quiz");
  const [progress, setProgress] = useState<MiniGameProgress>(() => loadProgress());
  const [challenge] = useState<SharedChallenge | null>(() => readChallengeFromLocation());
  /**
   * 🔗 v3.18.4 — 친구가 보낸 결과 초대 링크(`?r=모드:유형`)를 한 번 읽어 둡니다.
   * 위조·모양 어긋남·없음이면 null(아무 일도 일어나지 않음). 도전장(`?c=`)이 있으면 양보합니다.
   */
  const [invite] = useState(() => readInviteFromLocation());
  const [inviteDismissed, setInviteDismissed] = useState(() =>
    invite ? isInviteDismissed(inviteKey(invite)) : false,
  );
  const [shieldArmed, setShieldArmed] = useState(false);
  const [miniRun, setMiniRun] = useState<MiniRun | null>(null);

  /** 🎒 서바이벌 행동 MBTI */
  const [survivalOpen, setSurvivalOpen] = useState(false);

  /**
   * ⚡ v3.18.3 — 첫 화면 히어로에 **바로 노출하는** '가벼운 행동 MBTI(라이트)' 질문 1번을 포함한
   * 이번 판 8문항. 첫 화면을 열 때 한 번 뽑고, 6종 테스트 중 하나를 시작하거나 화면을 옮기면 비웁니다.
   */
  const [heroSequence, setHeroSequence] = useState<ScenarioNode[] | null>(null);

  /** 어린이(kids)·MZ(mz) 테스트 세션 */
  const [modeSession, setModeSession] = useState<ModeSession | null>(null);
  const [modeFeedback, setModeFeedback] = useState<string | null>(null);
  const [modePicked, setModePicked] = useState<ModeChoice | null>(null);
  const [modeLocked, setModeLocked] = useState(false);

  const timerRef = useRef<number | null>(null);
  const modeTimerRef = useRef<number | null>(null);
  const runCounter = useRef(0);
  /** 📈 v3.18.1 — 퍼널 완료(`test_complete`)를 한 판에 한 번만 보내기 위한 기억 */
  const lastQuizResultRef = useRef<SessionState | null>(null);
  const lastModeResultRef = useRef<ModeSession | null>(null);

  /**
   * 📈 v3.18.1 — 방문자 행동 퍼널.
   * - `hub_view` : 2D 첫 화면(테스트 허브)을 보는 동안 세션(탭)당 한 번
   * - `world_enter` : 3D 마을이 화면에 뜰 때마다(입장)
   */
  const hubVisible =
    !worldEntry &&
    !survivalOpen &&
    !session &&
    !modeSession &&
    (route === "home" || route === "kids" || route === "mz" || route === "survival");
  const villageVisible = worldEntry && !survivalOpen && !session && !modeSession;
  useEffect(() => {
    if (!hubVisible) return;
    trackFunnel("hub_view", { once: true });
  }, [hubVisible]);

  /**
   * ⚡ v3.18.3 — 2D 첫 화면(허브)이 보일 때마다 '가벼운 행동 MBTI' 8문항을 한 번 뽑아 둡니다.
   * 그중 첫 문항(`heroSequence[0]`)을 첫 화면에 질문 1번으로 바로 보여 주고, 보기를 고르면
   * 같은 8문항 그대로 질문 2번부터 이어집니다. (그리기 전에 실행해 첫 화면이 밀리지 않게 합니다)
   */
  useLayoutEffect(() => {
    if (!hubVisible) return;
    setHeroSequence((current) => current ?? drawQuiz("lite"));
  }, [hubVisible]);
  useEffect(() => {
    if (!villageVisible) return;
    trackFunnel("world_enter");
  }, [villageVisible]);

  /**
   * ⚡ v3.18.4 — `#/light` · `#/deep` 로 바로 시작한 판은 한 판에 한 번 `test_start` 를 남깁니다.
   * (처음 열 때 만든 세션과 '다시 해 보기'로 새로 만든 세션 모두 한 번씩)
   */
  const autoStartTrackedRef = useRef<SessionState | null>(null);
  useEffect(() => {
    if (route !== "light" && route !== "deep") return;
    if (!session || autoStartTrackedRef.current === session) return;
    autoStartTrackedRef.current = session;
    trackFunnel("test_start", { mode: route });
  }, [route, session]);

  /** 행동·심층 테스트를 끝까지 풀면(결과 화면) `test_complete` */
  useEffect(() => {
    if (session && session.phase === "result" && lastQuizResultRef.current !== session) {
      lastQuizResultRef.current = session;
      trackFunnel("test_complete", { mode: session.mode === "lite" ? "light" : "deep" });
    }
  }, [session]);

  /** 어린이·MZ 테스트를 끝까지 풀면 `test_complete` */
  useEffect(() => {
    if (modeSession && modeSession.phase === "result" && lastModeResultRef.current !== modeSession) {
      lastModeResultRef.current = modeSession;
      trackFunnel("test_complete", { mode: modeSession.mode });
    }
  }, [modeSession]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      if (modeTimerRef.current !== null) window.clearTimeout(modeTimerRef.current);
    };
  }, []);

  // 화면(해시 경로)이 바뀌면 제목·설명 메타태그와 스크롤 위치를 맞춥니다.
  useEffect(() => {
    document.title = ROUTE_TITLES[route];
    const description = ROUTE_DESCRIPTIONS[route];
    document.querySelector('meta[name="description"]')?.setAttribute("content", description);
    document.querySelector('meta[property="og:description"]')?.setAttribute("content", description);
    document.querySelector('meta[name="twitter:description"]')?.setAttribute("content", description);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [route]);

  // 새 상황·새 화면(질문 → 결과 → 챌린지)으로 넘어갈 때도 맨 위부터 보이게 합니다.
  useEffect(() => {
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [view, session]);

  const handleStart = useCallback((mode: StartMode) => {
    setFeedback(null);
    setPicked(null);
    setLocked(false);
    setView("quiz");
    setMiniRun(null);
    setModeSession(null);
    setHeroSequence(null);
    trackFunnel("test_start", { mode: mode === "lite" ? "light" : "deep" });
    setSession(createSession(mode));
  }, []);

  /**
   * ⚡ v3.18.3 — 첫 화면 히어로의 질문 1번 보기를 골랐을 때.
   * 별도 시작 화면 없이, 그 문항 그대로 답한 채 **질문 2번(진행률 2 / 8)** 으로 바로 들어갑니다.
   * `test_start(light)` 는 이 순간 정확히 한 번만 보냅니다.
   */
  const handleHeroChoose = useCallback(
    (choiceId: string) => {
      if (!heroSequence) return;
      const next = startLiteFromHero(heroSequence, choiceId);
      if (!next) return;
      setFeedback(null);
      setPicked(null);
      setLocked(false);
      setView("quiz");
      setMiniRun(null);
      setModeSession(null);
      trackFunnel("test_start", { mode: "light" });
      setHeroSequence(null);
      setSession(next);
    },
    [heroSequence],
  );

  /* ---------------- 어린이·MZ 테스트 ---------------- */

  const handleStartMode = useCallback((mode: ModeKey) => {
    setFeedback(null);
    setPicked(null);
    setLocked(false);
    setView("quiz");
    setMiniRun(null);
    setSession(null);
    setModeFeedback(null);
    setModePicked(null);
    setModeLocked(false);
    setHeroSequence(null);
    trackFunnel("test_start", { mode });
    setModeSession(createModeSession(mode));
  }, []);

  const handleModeChoose = useCallback(
    (choice: ModeChoice) => {
      if (!modeSession || modeLocked) return;
      const next = answerModeChoice(modeSession, choice.id);
      setModeFeedback(choice.microFeedback);
      setModePicked(choice);
      setModeLocked(true);
      if (modeTimerRef.current !== null) window.clearTimeout(modeTimerRef.current);
      modeTimerRef.current = window.setTimeout(() => {
        setModeSession(next);
        setModeFeedback(null);
        setModePicked(null);
        setModeLocked(false);
      }, FEEDBACK_MS);
    },
    [modeLocked, modeSession],
  );

  const handleModeRestart = useCallback(() => {
    setModeFeedback(null);
    setModePicked(null);
    setModeLocked(false);
    const restartMode = modeSession?.mode;
    setModeSession((current) => (current ? createModeSession(current.mode) : current));
    if (restartMode) trackFunnel("test_start", { mode: restartMode });
  }, [modeSession]);

  const handleChoose = useCallback(
    (choice: ChoiceOption) => {
      if (!session || locked) return;
      const next = answerChoice(session, choice.id);
      setFeedback(choice.microFeedback);
      setPicked(choice);
      setLocked(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        setSession(next);
        setFeedback(null);
        setPicked(null);
        setLocked(false);
      }, FEEDBACK_MS);
    },
    [locked, session],
  );

  const handleContinue = useCallback(() => {
    setFeedback(null);
    setPicked(null);
    trackFunnel("test_start", { mode: "deep" });
    setSession((current) => (current ? continueToDeep(current) : current));
  }, []);

  const handleRestart = useCallback(() => {
    setFeedback(null);
    setPicked(null);
    setLocked(false);
    setView("quiz");
    setMiniRun(null);
    setHeroSequence(null);
    /* ⚡ v3.18.4 — `#/light` · `#/deep` 로 들어온 판은 '처음부터' 도 같은 테스트로 다시 시작 */
    if (route === "light") {
      setSession(createSession("lite"));
      return;
    }
    if (route === "deep") {
      setSession(createSession("deep"));
      return;
    }
    setSession(null);
  }, [route]);

  /* ---------------- 🔗 v3.18.4 친구 결과 초대 배너 ---------------- */

  /** 친구가 보낸 결과 초대 — 도전장(`?c=`)이 있으면 도전장을 먼저 보여 주고, 닫은 날은 숨깁니다. */
  const inviteBanner: InviteDisplay | null =
    invite && !inviteDismissed && !challenge ? inviteDisplay(invite) : null;

  /** [나도 해보기 →] — 클릭한 순간에만 그 모드 시작(자동 시작 금지) */
  const handleInviteStart = useCallback(() => {
    if (!invite) return;
    setInviteDismissed(true);
    switch (invite.mode) {
      case "light":
        handleStart("lite");
        break;
      case "deep":
        handleStart("deep");
        break;
      case "kids":
      case "mz":
        handleStartMode(invite.mode);
        break;
      case "survival":
        setHeroSequence(null);
        setSurvivalOpen(true);
        break;
      case "color":
        setHeroSequence(null);
        window.location.hash = "#/taerin-color?start=1";
        break;
      default:
        break;
    }
  }, [handleStart, handleStartMode, invite]);

  /** ✕ — 오늘 하루 이 초대 배너를 숨깁니다(기기 localStorage 에 익명으로 날짜만). */
  const handleInviteDismiss = useCallback(() => {
    setInviteDismissed(true);
    if (invite) dismissInvite(inviteKey(invite));
  }, [invite]);

  /* ---------------- 미니게임 ---------------- */

  const startMiniGame = useCallback(() => {
    const { progress: next, allowed } = consumeAttempt();
    setProgress(next);
    if (!allowed) return;
    runCounter.current += 1;
    setMiniRun({
      id: runCounter.current,
      seed: Date.now() + runCounter.current,
      shield: shieldArmed,
    });
    setShieldArmed(false);
    setView("mini");
  }, [shieldArmed]);

  const handleMiniFinish = useCallback((summary: MiniGameSummary) => {
    setProgress(recordRun(summary));
  }, []);

  const handleArmShield = useCallback(() => {
    setShieldArmed(true);
  }, []);

  const handleGrantAttempts = useCallback(() => {
    setProgress(grantAttempts(REWARDED_ATTEMPTS_REWARD));
  }, []);

  const handleUnlockInsight = useCallback(() => {
    setProgress(persistInsightUnlock());
  }, []);

  const handleBackToResult = useCallback(() => {
    setView("quiz");
  }, []);

  /**
   * 🚪 v3.18.0 — 어디서든 한 번에 **2D 첫 화면**(테스트 입구)으로 돌아갑니다.
   * 3D 마을의 `← 나가기`도, 테스트 중 `← 처음으로`도 같은 곳으로 돌아옵니다.
   *  - `#/taerin` → `#/` (해시 이동, 브라우저 뒤로 가기와 함께 자연스럽게)
   *  - `?room=ABCD` · `?view=world` (검색창 쿼리로 3D에 들어온 경우) → 쿼리를 지우고 다시 그립니다
   * 2026-12-13 사용자 피드백: "테스트·mG 를 하다가 나가려면 새로고침을 해야 한다".
   */
  const handleExitToVillage = useCallback(() => {
    setSession(null);
    setModeSession(null);
    setSurvivalOpen(false);
    setHeroSequence(null);
    setMiniRun(null);
    setView("quiz");
    setFeedback(null);
    setPicked(null);
    setLocked(false);
    setModePicked(null);
    setModeLocked(false);
    setModeFeedback(null);
    const { pathname, hash, search } = window.location;
    if (search) {
      window.history.replaceState(null, "", `${pathname || "/"}#/`);
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    } else if (hash && hash !== "#/") {
      window.location.hash = "#/";
    }
    setEntryNonce((value) => value + 1);
  }, []);

  const renderContent = () => {
    if (route === "about") return <AboutPage />;
    if (route === "privacy") return <PrivacyPage />;
    if (route === "contact") return <ContactPage />;

    if (route === "taerin-color") return <ColorMbtiScreen />;

    /** 🛋️ 휴게실 — 혼자 하는 색깔 기억 · 친구와 하는 색깔 스피드 */
    if (route === "taerin-lounge") return <TaerinLounge />;

    /** 🏫 학교 — 4교시 12문항 시험(명찰·교시·제한 시간) */
    if (route === "taerin-school") return <TaerinSchool />;

    /** 🧑‍🎨 내 아바타 꾸미기 — 파츠·접속 키 저장 */
    if (route === "taerin-avatar") return <TaerinAvatarScreen />;

    /** 📚 독서실 — 1인용 계단식 난이도 연습 */
    if (route === "taerin-study") return <TaerinStudy />;

    /** 🏠 마이홈 — 내 집 꾸미기 · BGM · 별 상점 */
    if (route === "taerin-home") return <TaerinHome />;

    /** 🏞️ v3.11.0 — 마을과 분리된 두 방.
     *   ⚔️ 사냥터 방(하나로 이어진 야외 필드 · 존 1→2→3→보스)
     *   🌾 채집·낚시 방(채집 필드 + 강가 다인원 낚시터) */
    if (route === "taerin-hunt") return <TaerinField room="hunt" />;
    if (route === "taerin-gather") return <TaerinField room="gather" />;
    /** 🏰 v3.12.0 — 파티 던전: 1~10번 보스 · 드롭 · +50 합성 */
    if (route === "taerin-dungeon") return <TaerinField room="dungeon" />;

    /** 🏘️ v3.18.0 — 3D 태린이 지도는 **`#/taerin` · `#/world` · `?view=world` · 초대 링크(`?room=`)** 로
     *  들어왔을 때만 엽니다. 기본 첫 화면(`#/`)은 아래 2D 테스트 입구가 먼저 보입니다.
     *  (WebGL 을 못 쓰는 기기에서는 기존 2D 지도로 조용히 내려갑니다) */
    if (worldEntry && !survivalOpen && !session && !modeSession) {
      return (
        <VillageScene
          home={route === "home"}
          onExitWorld={handleExitToVillage}
          onStart={handleStart}
          onStartMode={handleStartMode}
          onStartSurvival={() => {
            setHeroSequence(null);
            setSurvivalOpen(true);
          }}
          classicList={
            <Landing
              onStart={handleStart}
              onStartMode={handleStartMode}
              onStartSurvival={() => setSurvivalOpen(true)}
              challenge={challenge}
            />
          }
        />
      );
    }

    if (survivalOpen) {
      return <SurvivalFlow onExit={() => setSurvivalOpen(false)} />;
    }

    if (modeSession) {
      if (modeSession.phase === "result") {
        return (
          <ModeResultScreen result={buildModeResult(modeSession)} onRestart={handleModeRestart} />
        );
      }
      const modeScenario = currentModeScenario(modeSession);
      if (!modeScenario) return null;
      return (
        <ModeGameScreen
          session={modeSession}
          scenario={modeScenario}
          feedback={modeFeedback}
          pickedId={modePicked?.id ?? null}
          locked={modeLocked}
          onChoose={handleModeChoose}
        />
      );
    }

    if (!session) {
      return (
        <Landing
          onStart={handleStart}
          onStartMode={handleStartMode}
          onStartSurvival={() => {
            setHeroSequence(null);
            setSurvivalOpen(true);
          }}
          heroQuestion={heroSequence?.[0] ?? null}
          onHeroChoose={handleHeroChoose}
          highlight={route === "kids" || route === "mz" ? route : null}
          survivalHighlight={route === "survival"}
          challenge={challenge}
          invite={inviteBanner}
          onInviteStart={handleInviteStart}
          onInviteDismiss={handleInviteDismiss}
        />
      );
    }

    if (session.phase === "result" && view === "mini" && miniRun) {
      return (
        <MiniGameScreen
          key={miniRun.id}
          profile={buildMiniGameProfile(buildResult(session))}
          seed={miniRun.seed}
          shield={miniRun.shield}
          challenge={challenge}
          remainingAttempts={progress.remainingAttempts}
          onFinish={handleMiniFinish}
          onPlayAgain={startMiniGame}
          onBack={handleBackToResult}
        />
      );
    }

    if (session.phase === "result") {
      return (
        <ResultScreen
          result={buildResult(session)}
          session={session}
          progress={progress}
          challenge={challenge}
          shieldArmed={shieldArmed}
          onStartMiniGame={startMiniGame}
          onArmShield={handleArmShield}
          onGrantAttempts={handleGrantAttempts}
          onUnlockInsight={handleUnlockInsight}
          onContinue={handleContinue}
          onRestart={handleRestart}
        />
      );
    }

    const scenario = currentScenario(session);
    if (!scenario) return null;

    return (
      <GameScreen
        session={session}
        scenario={scenario}
        feedback={feedback}
        lastChoice={picked}
        pickedChoiceId={picked?.id ?? null}
        locked={locked}
        onChoose={handleChoose}
      />
    );
  };

  /*
   * 🧭 화면 크롬(사이트 머리글·바닥글)을 감출지 — 마을 안 화면은 3D·몰입 화면이라
   * 뒤에 깔린 머리글 링크가 위쪽 단추들과 겹쳐 보이던 문제(2026-12-13)를 이렇게 없앱니다.
   */
  const inVillageView = worldEntry && !survivalOpen && !session && !modeSession;
  const inTestFlow = Boolean(survivalOpen || session || modeSession);
  const immersive = route.startsWith("taerin") || inVillageView || inTestFlow;
  /**
   * 화면마다 자기 '나가기'가 없는 흐름(행동 MBTI·kids·mz·서바이벌·mG)에 앱이 단추를 얹습니다.
   * 마을·필드·내 집·휴게실·학교·독서실·옷장은 각 화면이 같은 단추를 이미 갖고 있습니다.
   */
  const appExit = inTestFlow;

  /**
   * 🌐 v3.9.9 — 마을 밖(건물·사냥터·낚시터)에서도 **채널 번호가 풀리지 않게** 자리를 지킵니다.
   * 여기 한 곳에서만 heartbeat 를 보내므로 화면마다 따로 만들 필요가 없습니다.
   * (내 집은 개인 공간이라 뺍니다 — 들어가면 자리를 비우고, 나오면 기억한 번호로 돌아갑니다.)
   */
  const channelPlace =
    route === "taerin-hunt"
      ? "hunt"
      : route === "taerin-gather"
        ? "gather"
        : route === "taerin-school"
          ? "school"
          : route === "taerin-study"
            ? "study"
            : route === "taerin-lounge" || route === "taerin-color"
              ? "lounge"
              : "";
  const channelNickname = channelPlace ? recallAvatarName() : "";
  /** 🤝 v3.17.3 — 파티 유지 keeper: 마을·집·필드·던전·건물 어디서든 파티가 끊기지 않게 */
  const partyKeeperActive = inVillageView || route.startsWith("taerin");

  return (
    <div className={`site${immersive ? " site--taerin" : ""}`}>
      {/* ⭐ 어느 화면에서든 별·선물을 얻으면 같은 축하 팝업이 뜹니다 */}
      <TaerinStarToast />
      <TaerinPartyKeeper active={partyKeeperActive} routeKey={route} />
      {appExit ? (
        <TaerinExit floating onClick={handleExitToVillage} label="← 처음으로" title="테스트에서 나가 처음 화면으로" />
      ) : null}
      {channelPlace && channelNickname ? (
        <TaerinChannelBar
          place={channelPlace}
          nickname={channelNickname}
          avatar={loadStoredAvatar()?.parts ?? null}
        />
      ) : null}
      {immersive ? null : <SiteHeader route={route} />}
      <div className="site-main">{renderContent()}</div>
      {/* 🎨 편집자(`편집자` + 전용 키)에게만 보이는 편집 토글 — 다른 화면에는 그려지지 않습니다 */}
      {route.startsWith("taerin") || inVillageView ? <TaerinEditorBar /> : null}
      {immersive ? null : <SiteFooter />}
    </div>
  );
}
