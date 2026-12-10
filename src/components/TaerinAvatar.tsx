/**
 * 🧑‍🎨 내 아바타 꾸미기 — 지도 위에서 걸어다니는 내 캐릭터 만들기.
 *
 * - 로그인 없이 **닉네임 + 자기만의 접속 키**로 저장하고, 다른 기기에서 그 키로 불러옵니다.
 * - 위에서부터 **지금 내 아바타 · 이름·접속 키 → 컴팩트 미리보기 + 성별 → 옷장 2상자** 순서라
 *   스크롤을 거의 하지 않고 꾸미기 상자까지 보입니다.
 *   1. 👕 모두의 옷장 · 꾸미기 상자 — 누구나 쓰는 머리·옷·얼굴·소품
 *   2. 👑 태린 전용 옷장 · 소품 상자 — `태린` + 접속 키로 들어오면 열립니다. 다른 사람에게는
 *      잠긴 채로 보이고 착용할 수 없습니다(키는 서버에서만 확인 — 이 코드에는 값이 없습니다).
 * - 아바타를 **지우거나 다른 아바타로 바꾸는** 버튼이 맨 위 카드에 있습니다.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AvatarBackdrop, TaerinAvatarArt } from "./TaerinAvatarArt";
import {
  AVATAR_KEY_MIN,
  AVATAR_OPTIONS,
  AVATAR_OUTFIT_SETS,
  AVATAR_SECTIONS,
  DARK_BACKGROUNDS,
  AvatarError,
  BACKGROUND_GRADIENTS,
  GENDER_PRESETS,
  type AvatarConfig,
  type AvatarOption,
  type AvatarParts,
  type AvatarSlot,
  applyOutfitSet,
  clearStoredAvatar,
  defaultAvatar,
  deleteAvatarFromServer,
  hasAdminPart,
  isAdminUnlocked,
  loadAvatarFromServer,
  loadStoredAvatar,
  randomAvatar,
  recallAvatarKey,
  recallAvatarName,
  rememberAvatarAccount,
  saveAvatarToServer,
  sanitizeAvatar,
  setAdminUnlocked,
  storeAvatar,
  unlockAdminKey,
  withGender,
} from "../lib/taerinAvatar";

type StatusTone = "ok" | "warn" | "error";

interface Status {
  tone: StatusTone;
  text: string;
}

const ADMIN_KEY_SESSION = "taerin:avatar:admin-key";

function readAdminKeySession(): string {
  try {
    return window.sessionStorage.getItem(ADMIN_KEY_SESSION) ?? "";
  } catch {
    return "";
  }
}

function writeAdminKeySession(value: string): void {
  try {
    if (value) window.sessionStorage.setItem(ADMIN_KEY_SESSION, value);
    else window.sessionStorage.removeItem(ADMIN_KEY_SESSION);
  } catch {
    /* 세션 저장을 못 해도 이번 화면에서는 열려 있습니다 */
  }
}

/** 성별 칸을 뺀 나머지 — 모두의 옷장 상자에 들어가는 칸들 */
const COMMON_SECTIONS = AVATAR_SECTIONS.filter((section) => section.slot !== "gender");
/** 태린 전용 파츠가 있는 칸 — 전용 옷장 상자에 들어갑니다(옷·소품). */
const TAERIN_SECTIONS = AVATAR_SECTIONS.filter((section) =>
  AVATAR_OPTIONS[section.slot].some((option) => option.admin),
);

export function TaerinAvatarScreen() {
  const [config, setConfig] = useState<AvatarConfig>(() => loadStoredAvatar());
  const [unlocked, setUnlocked] = useState<boolean>(() => isAdminUnlocked());
  /** 서버가 "이 아바타는 태린 전용"이라고 확인해 준 상태 — 접속 키를 다시 넣지 않아도 저장됩니다. */
  const [adminOwned, setAdminOwned] = useState(false);
  /** 이 기기에 저장된 "지금 내 아바타" 닉네임 */
  const [identity, setIdentity] = useState<string>(() => recallAvatarName());
  const [name, setName] = useState<string>(() => recallAvatarName());
  const [passKey, setPassKey] = useState<string>(() => recallAvatarKey());
  const [adminKey, setAdminKey] = useState<string>(() => readAdminKeySession());
  const [adminInput, setAdminInput] = useState("");
  /** 다른 아바타로 바꾸는 중 — 닉네임·접속 키를 새로 넣고 전환합니다. */
  const [switching, setSwitching] = useState(false);
  /** 옷장 두 상자 중 지금 열어 본 상자 */
  const [activeBox, setActiveBox] = useState<"common" | "taerin">("common");
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState<"save" | "load" | "unlock" | "delete" | null>(null);
  /** 상자를 누르면 그 상자가 화면에 보이도록 살짝 내려 줍니다(눌러도 무반응처럼 보이지 않게). */
  const boxesRef = useRef<HTMLDivElement | null>(null);
  const firstBox = useRef(true);

  useEffect(() => {
    if (firstBox.current) {
      firstBox.current = false;
      return;
    }
    const box = boxesRef.current;
    if (!box) return;
    window.setTimeout(() => {
      if (typeof box.scrollIntoView === "function") {
        box.scrollIntoView({ block: "start", behavior: "smooth" });
      }
    }, 30);
  }, [activeBox]);

  const gradient = BACKGROUND_GRADIENTS[config.parts.background] ?? BACKGROUND_GRADIENTS.sky;
  const darkStage = (DARK_BACKGROUNDS as readonly string[]).includes(config.parts.background);
  const gender = config.parts.gender === "boy" ? "boy" : "girl";
  const adminBadge = useMemo(() => hasAdminPart(config.parts), [config.parts]);
  const previewName = identity || name.trim() || "나";

  /** 전용 옷장 열림 상태를 한 번에 맞춘다(이 기기에도 남김) */
  const applyAdminState = useCallback((value: boolean) => {
    setUnlocked(value);
    setAdminOwned(value);
    setAdminUnlocked(value);
    if (!value) {
      setAdminKey("");
      writeAdminKeySession("");
    }
  }, []);

  const update = useCallback((slot: AvatarSlot, value: string) => {
    setConfig((current) => {
      const next: AvatarConfig = { version: 1, parts: { ...current.parts, [slot]: value } };
      storeAvatar(next);
      return next;
    });
  }, []);

  /** 성별을 고르면 어울리는 기본 머리·옷까지 함께 (이미 고른 파츠는 그대로) */
  const chooseGender = useCallback((value: "girl" | "boy") => {
    setConfig((current) => {
      const parts: AvatarParts = withGender(current.parts, value);
      const next: AvatarConfig = { version: 1, parts };
      storeAvatar(next);
      return next;
    });
  }, []);

  /** ✨ 특별 세트 — 옷·소품·배경을 한 번에 (머리·얼굴은 그대로) */
  const applySet = useCallback((setId: string) => {
    const set = AVATAR_OUTFIT_SETS.find((item) => item.id === setId);
    if (!set) return;
    setConfig((current) => {
      const next: AvatarConfig = { version: 1, parts: applyOutfitSet(current.parts, set) };
      storeAvatar(next);
      return next;
    });
    setStatus({ tone: "ok", text: `${set.emoji} ${set.label} 세트를 입어 봤어! 마음에 들면 [💾 저장]을 눌러 줘.` });
  }, []);

  const handleRandom = useCallback(() => {
    const next = randomAvatar(unlocked);
    storeAvatar(next);
    setConfig(next);
    setStatus({ tone: "ok", text: "🎲 새로 골라 봤어! 마음에 안 들면 또 눌러 봐." });
  }, [unlocked]);

  const handleReset = useCallback(() => {
    const next = defaultAvatar();
    storeAvatar(next);
    setConfig(next);
    setStatus({ tone: "ok", text: "처음 모습으로 돌아왔어." });
  }, []);

  const handleUnlock = useCallback(async () => {
    const value = adminInput.trim();
    if (!value) {
      setStatus({ tone: "warn", text: "태린이 접속 키를 넣어 주세요." });
      return;
    }
    setBusy("unlock");
    try {
      const ok = await unlockAdminKey(value);
      if (!ok) {
        setStatus({ tone: "error", text: "접속 키가 맞지 않아요. 다시 확인해 주세요." });
        return;
      }
      setUnlocked(true);
      setAdminUnlocked(true);
      setAdminKey(value);
      writeAdminKeySession(value);
      setAdminInput("");
      setStatus({ tone: "ok", text: "👑 태린 전용 옷과 소품을 열었어요!" });
    } finally {
      setBusy(null);
    }
  }, [adminInput]);

  const handleSave = useCallback(async () => {
    const nickname = name.trim();
    const key = passKey.trim();
    if (!nickname) {
      setStatus({ tone: "warn", text: "닉네임을 넣어 주세요." });
      return;
    }
    if (key.length < AVATAR_KEY_MIN) {
      setStatus({
        tone: "warn",
        text: `접속 키는 ${AVATAR_KEY_MIN}자부터예요. 나만 아는 걸로 정해 봐.`,
      });
      return;
    }
    if (hasAdminPart(config.parts) && !adminKey && !adminOwned) {
      setStatus({ tone: "warn", text: "태린 전용 파츠는 접속 키를 한 번 넣어야 저장돼요." });
      return;
    }
    setBusy("save");
    try {
      const result = await saveAvatarToServer({ nickname, key, config, adminKey });
      rememberAvatarAccount(result.nickname, key);
      setName(result.nickname);
      setIdentity(result.nickname);
      setSwitching(false);
      if (result.is_admin) applyAdminState(true);
      setStatus({
        tone: "ok",
        text: result.created
          ? `저장했어요! 이제 다른 기기에서도 '${result.nickname}' + 내 접속 키로 불러올 수 있어요.`
          : "저장했어요. 이전에 저장한 아바타를 새 모습으로 바꿨어요.",
      });
    } catch (error) {
      const message = error instanceof AvatarError ? error.message : "저장하지 못했어요.";
      setStatus({ tone: "error", text: message });
    } finally {
      setBusy(null);
    }
  }, [adminKey, adminOwned, applyAdminState, config, name, passKey]);

  const handleLoad = useCallback(async () => {
    const nickname = name.trim();
    const key = passKey.trim();
    if (!nickname || key.length < AVATAR_KEY_MIN) {
      setStatus({ tone: "warn", text: "닉네임과 접속 키를 넣어 주세요." });
      return;
    }
    setBusy("load");
    try {
      const result = await loadAvatarFromServer({ nickname, key });
      const next = sanitizeAvatar(result.avatar, result.is_admin);
      storeAvatar(next);
      setConfig(next);
      rememberAvatarAccount(result.nickname, key);
      setName(result.nickname);
      setIdentity(result.nickname);
      setSwitching(false);
      // 불러온 아바타에 맞춰 전용 옷장도 함께 — 태린이가 아니면 잠깁니다.
      applyAdminState(result.is_admin);
      setStatus({ tone: "ok", text: `'${result.nickname}' 아바타를 불러왔어요.` });
    } catch (error) {
      const message = error instanceof AvatarError ? error.message : "불러오지 못했어요.";
      setStatus({ tone: "error", text: message });
    } finally {
      setBusy(null);
    }
  }, [applyAdminState, name, passKey]);

  /** 🔄 다른 아바타로 변경 — 새 닉네임·접속 키를 넣고 전환합니다. */
  const startSwitch = useCallback(() => {
    setSwitching(true);
    setName("");
    setPassKey("");
    setAdminInput("");
    setStatus({
      tone: "ok",
      text: "바꿀 아바타의 닉네임과 접속 키를 넣고 [📥 불러오기] 하면 그 아바타로 바뀌어요. 새로 만들 거면 [💾 저장]!",
    });
  }, []);

  const cancelSwitch = useCallback(() => {
    setSwitching(false);
    setName(recallAvatarName());
    setPassKey(recallAvatarKey());
    setStatus(null);
  }, []);

  /** 🗑️ 아바타 삭제 — 확인 창을 거쳐 서버와 이 기기에서 함께 지웁니다. */
  const handleDelete = useCallback(async () => {
    const nickname = identity || recallAvatarName();
    if (!nickname) {
      setStatus({ tone: "warn", text: "지울 아바타가 없어요. 아래에 닉네임과 접속 키를 넣고 저장해 봐." });
      return;
    }
    const ask =
      typeof window.confirm === "function"
        ? window.confirm(
            `'${nickname}' 아바타를 지울까요?\n서버에 저장된 아바타와 이 기기의 아바타가 함께 사라져요.`,
          )
        : true;
    if (!ask) return;

    setBusy("delete");
    let note = "아바타를 지웠어요. 새로 만들려면 닉네임과 접속 키를 넣고 [💾 저장]해 주세요.";
    try {
      const result = await deleteAvatarFromServer({ nickname, key: recallAvatarKey() });
      if (!result.deleted) {
        note = "이 기기의 아바타를 지웠어요. 서버에는 저장된 아바타가 없었어요.";
      }
    } catch (error) {
      const message = error instanceof AvatarError ? error.message : "";
      note =
        "이 기기의 아바타는 지웠어요. 서버 기록은 그대로일 수 있어요" +
        (message ? ` (${message})` : ".");
    } finally {
      clearStoredAvatar();
      const fresh = defaultAvatar();
      setConfig(fresh);
      setName("");
      setPassKey("");
      setIdentity("");
      setSwitching(false);
      applyAdminState(false);
      setAdminInput("");
      setBusy(null);
      setStatus({ tone: "ok", text: note });
    }
  }, [applyAdminState, identity]);

  /* ---------------- 상자 안의 파츠 칩 ---------------- */
  const renderChips = (slot: AvatarSlot, options: AvatarOption[]) => (
    <div className="taerin-av-chips" role="group" aria-label={AVATAR_SECTIONS.find((s) => s.slot === slot)?.title}>
      {options.map((option) => {
        const locked = Boolean(option.admin) && !unlocked;
        const selected = config.parts[slot] === option.id;
        return (
          <button
            type="button"
            key={option.id}
            className={[
              "taerin-av-chip",
              selected ? "is-selected" : "",
              option.color ? "is-color" : "",
              locked ? "is-locked" : "",
              option.admin ? "is-admin" : "",
            ]
              .filter(Boolean)
              .join(" ")}
            aria-pressed={selected}
            title={option.label}
            onClick={() => {
              if (locked) {
                setStatus({
                  tone: "warn",
                  text: "태린 전용 소품이에요. 태린 전용 옷장에 접속 키를 넣으면 열려요.",
                });
                return;
              }
              update(slot, option.id);
            }}
          >
            {option.color ? (
              <span className="taerin-av-swatch" style={{ background: option.color }} aria-hidden="true" />
            ) : null}
            <span className="taerin-av-chip-label">{option.label}</span>
            {locked ? (
              <span className="taerin-av-lock" aria-hidden="true">
                🔒
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="app-shell taerin-shell">
      <div className="taerin-inner taerin-avatar-inner">
        <header className="taerin-head">
          <a className="taerin-home" href="#/taerin">
            <span aria-hidden="true">←</span> 지도로
          </a>
          <p className="eyebrow">태린이의 비밀 놀이터</p>
          <h1 className="taerin-title">내 아바타</h1>
          <p className="taerin-lede">옷·머리·소품을 골라 나만의 캐릭터를 만들어 보자.</p>
        </header>

        {/* 1) 지금 내 아바타 · 이름과 접속 키 — 맨 위에서 바로 저장·불러오기·변경·삭제 */}
        <section className="taerin-av-panel taerin-av-account" aria-label="내 아바타 저장·불러오기·변경·삭제">
          <div className="taerin-av-who">
            <span className="taerin-av-who-label">지금 내 아바타</span>
            {identity ? (
              <span className="taerin-av-who-name">
                {identity}
                {unlocked ? " 👑" : ""}
              </span>
            ) : (
              <span className="taerin-av-who-name is-empty">아직 없어요</span>
            )}
            <div className="taerin-av-who-actions">
              <button
                type="button"
                className="btn btn--ghost"
                onClick={startSwitch}
                disabled={busy !== null || switching}
              >
                🔄 다른 아바타로 변경
              </button>
              <button
                type="button"
                className="btn btn--ghost is-danger"
                onClick={handleDelete}
                disabled={busy !== null || !identity}
              >
                {busy === "delete" ? "지우는 중…" : "🗑️ 아바타 삭제"}
              </button>
            </div>
          </div>

          <div className="taerin-av-row-head">
            <span className="taerin-av-row-title">
              {switching ? "🔄 바꿀 아바타 · 새 아바타" : "📝 내 이름 · 접속 키"}
            </span>
            <span className="taerin-av-row-hint">
              {switching
                ? "닉네임과 접속 키를 넣고 불러오면 그 아바타로 바뀝니다"
                : "로그인 없이, 이 키로 다른 기기에서도 불러와요"}
            </span>
          </div>
          <div className="taerin-av-account-fields">
            <label className="taerin-av-field is-compact">
              <span>닉네임</span>
              <input
                type="text"
                value={name}
                maxLength={12}
                placeholder="예: 태린"
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <label className="taerin-av-field is-compact">
              <span>내 접속 키</span>
              <input
                type="password"
                value={passKey}
                maxLength={32}
                placeholder={`${AVATAR_KEY_MIN}자 이상`}
                autoComplete="new-password"
                onChange={(event) => setPassKey(event.target.value)}
              />
            </label>
          </div>
          <div className="taerin-av-actions">
            <button type="button" className="btn" onClick={handleSave} disabled={busy !== null}>
              {busy === "save" ? "저장 중…" : "💾 저장"}
            </button>
            <button type="button" className="btn btn--ghost" onClick={handleLoad} disabled={busy !== null}>
              {busy === "load" ? "불러오는 중…" : "📥 불러오기"}
            </button>
            {switching ? (
              <button type="button" className="btn btn--ghost" onClick={cancelSwitch} disabled={busy !== null}>
                취소
              </button>
            ) : null}
          </div>
        </section>

        {status ? (
          <p className={`taerin-av-status is-${status.tone}`} role="status">
            {status.text}
          </p>
        ) : null}

        {/* 2) 미리보기 + 성별 — 작게 줄여 옷장 바로 위에 */}
        <section className="taerin-av-hero" aria-label="아바타 미리보기와 성별">
          <div
            className={`taerin-av-preview taerin-av-preview--compact${darkStage ? " is-dark" : ""}`}
            style={{
              background: `linear-gradient(180deg, ${gradient[0]} 0%, ${gradient[1]} 100%)`,
            }}
          >
            <AvatarBackdrop background={config.parts.background} className="taerin-av-backdrop" />
            <TaerinAvatarArt parts={config.parts} className="taerin-av-figure" label="내 아바타" />
            <span className="taerin-av-name">
              {previewName}
              <span className="taerin-av-gender-tag">
                {gender === "boy" ? "👦 남자" : "👧 여자"}
              </span>
              {adminBadge ? <span aria-label="태린 전용 파츠 사용 중"> 👑</span> : null}
            </span>
          </div>
          <div className="taerin-av-side">
            <div className="taerin-av-gender-choice taerin-av-gender-choice--mini" role="group" aria-label="성별">
              {(["girl", "boy"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  className={`taerin-av-gender-btn is-mini${gender === value ? " is-selected" : ""}`}
                  aria-pressed={gender === value}
                  onClick={() => chooseGender(value)}
                >
                  <span className="taerin-av-gender-emoji" aria-hidden="true">
                    {value === "girl" ? "👧" : "👦"}
                  </span>
                  <b>{GENDER_PRESETS[value].label}</b>
                </button>
              ))}
            </div>
            <div className="taerin-av-actions taerin-av-actions--mini">
              <button type="button" className="btn btn--ghost" onClick={handleRandom}>
                🎲 랜덤
              </button>
              <button type="button" className="btn btn--ghost" onClick={handleReset}>
                ↩️ 처음으로
              </button>
              <a className="btn" href="#/taerin">
                지도로 →
              </a>
            </div>
          </div>
        </section>

        {/* 3) 옷장 2상자 — 상자 이름이 둘 다 바로 보이고, 눌러서 열어 봅니다 */}
        <div className="taerin-av-boxes" ref={boxesRef}>
          <div className="taerin-av-tabs" role="tablist" aria-label="옷장 두 상자">
            <button
              type="button"
              role="tab"
              aria-selected={activeBox === "common"}
              className={`taerin-av-tab${activeBox === "common" ? " is-selected" : ""}`}
              onClick={() => setActiveBox("common")}
            >
              <b>👕 모두의 옷장</b>
              <em>꾸미기 상자</em>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeBox === "taerin"}
              className={`taerin-av-tab taerin-av-tab--taerin${activeBox === "taerin" ? " is-selected" : ""}${unlocked ? " is-open" : ""}`}
              onClick={() => setActiveBox("taerin")}
            >
              <b>👑 태린 전용 옷장</b>
              <em>{unlocked ? "소품 상자 · 열림" : "소품 상자 · 🔒 잠김"}</em>
            </button>
          </div>

          {/* 상자 1 · 모두의 옷장 — 누구나 쓰는 기본 파츠 */}
          {activeBox === "common" ? (
            <section
              className="taerin-av-panel taerin-av-box taerin-av-box--common"
              aria-label="모두의 옷장 · 꾸미기 상자"
            >
              <h2 className="taerin-av-box-title">👕 모두의 옷장 · 꾸미기 상자</h2>
              <p className="taerin-av-box-note">누구나 쓸 수 있는 머리·옷·얼굴·소품이에요.</p>
              {COMMON_SECTIONS.map((section) => {
                const options = AVATAR_OPTIONS[section.slot].filter((option) => !option.admin);
                // 태린 전용 파츠만 있는 칸(날개·손 소품)은 모두의 옷장에서 숨깁니다 — '없음' 하나뿐이라
                if (!options.length || (options.length === 1 && options[0].id === "none")) return null;
                return (
                  <div className="taerin-av-row" key={section.slot}>
                    <div className="taerin-av-row-head">
                      <span className="taerin-av-row-title">{section.title}</span>
                      {section.hint ? <span className="taerin-av-row-hint">{section.hint}</span> : null}
                    </div>
                    {renderChips(section.slot, options)}
                  </div>
                );
              })}
            </section>
          ) : (
            /* 상자 2 · 태린 전용 옷장 — 태린 + 접속 키로 열립니다 */
            <section
              className={`taerin-av-panel taerin-av-box taerin-av-box--taerin${unlocked ? " is-open" : ""}`}
              aria-label="태린 전용 옷장 · 소품 상자"
            >
              <h2 className="taerin-av-box-title">
                👑 태린 전용 옷장 · 소품 상자
                {unlocked ? <span className="taerin-av-box-open">태린 전용 열림</span> : null}
              </h2>
              {unlocked ? (
                <p className="taerin-av-box-note">
                  공주 드레스 · 아이돌 · 마법소녀 · 개량 한복, 보석 티아라 · 고양이 귀 · 날개 · 요술봉이 열렸어!
                  위의 ✨ 세트를 누르면 한 번에 입혀 볼 수 있어.
                  {adminOwned && !adminKey ? " 이 기기에서는 접속 키를 다시 넣지 않아도 저장돼." : ""}
                </p>
              ) : (
                <>
                  <p className="taerin-av-box-note">
                    태린 전용 옷장 — 지금은 잠겨 있어요. 태린 접속 키를 넣으면 열려요.
                  </p>
                  <div className="taerin-av-unlock">
                    <input
                      type="password"
                      value={adminInput}
                      maxLength={32}
                      placeholder="태린 접속 키"
                      aria-label="태린 접속 키"
                      onChange={(event) => setAdminInput(event.target.value)}
                    />
                    <button type="button" className="btn" onClick={handleUnlock} disabled={busy !== null}>
                      {busy === "unlock" ? "확인 중…" : "열기"}
                    </button>
                  </div>
                </>
              )}
              {unlocked ? (
                <div className="taerin-av-sets" aria-label="특별 세트 한 번에 입기">
                  <div className="taerin-av-row-head">
                    <span className="taerin-av-row-title">✨ 한 번에 입어 보기</span>
                    <span className="taerin-av-row-hint">옷·소품·배경이 함께 바뀌어요</span>
                  </div>
                  <div className="taerin-av-set-row">
                    {AVATAR_OUTFIT_SETS.map((set) => (
                      <button
                        type="button"
                        key={set.id}
                        className="taerin-av-set"
                        title={`${set.label} 세트`}
                        onClick={() => applySet(set.id)}
                      >
                        <em aria-hidden="true">{set.emoji}</em>
                        <b>{set.label}</b>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
              {TAERIN_SECTIONS.map((section) => {
                const options = AVATAR_OPTIONS[section.slot].filter((option) => option.admin);
                if (!options.length) return null;
                return (
                  <div className="taerin-av-row" key={section.slot}>
                    <div className="taerin-av-row-head">
                      <span className="taerin-av-row-title">{section.title}</span>
                      <span className="taerin-av-row-hint">태린 전용</span>
                    </div>
                    {renderChips(section.slot, options)}
                  </div>
                );
              })}
            </section>
          )}
        </div>

        <p className="taerin-foot">태린이 만들고, 아빠가 같이 다듬었어요 🌷</p>
      </div>
    </div>
  );
}

export default TaerinAvatarScreen;
