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

import { TaerinExit } from "./TaerinExit";
import { setEditorSession } from "../lib/taerinEditor";
import { fetchCloset } from "../lib/taerinHearts";
import { readVrmEnabled, saveVrmEnabled } from "../lib/taerinVrm";
import { broadcastVrmLook } from "../lib/taerinVrmLook";
import { TaerinGearPreview } from "./TaerinGearPreview";
import { fetchWallet, type Identity } from "../lib/taerinEconomy";
import { fetchHearts } from "../lib/taerinHearts";
import {
  FALLBACK_GEAR,
  equipGear,
  fetchDefenseState,
  type DefenseState,
} from "../lib/taerinDefense";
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
  changeAvatarKey,
  clearStoredAvatar,
  defaultAvatar,
  deleteAvatarFromServer,
  fetchRecoveryQuestion,
  hasAdminPart,
  isAdminUnlocked,
  loadAvatarFromServer,
  loadStoredAvatar,
  randomAvatar,
  recallAdminKeySession,
  recallAvatarKey,
  recallAvatarName,
  rememberAdminKeySession,
  rememberAvatarAccount,
  resetKeyWithRecovery,
  saveAvatarToServer,
  saveRecovery,
  sanitizeAvatar,
  setAdminConsole,
  setAdminUnlocked,
  storeAvatar,
  unlockAdminKey,
  withGender,
} from "../lib/taerinAvatar";

type StatusTone = "ok" | "warn" | "error";

/** 🎨 v3.9.1 — 두 파츠가 같은지(미리보기 중인지 판단). 순서에 기대지 않게 칸 이름으로 비교합니다. */
function sameParts(a: AvatarParts, b: AvatarParts): boolean {
  const keys = Object.keys(a) as (keyof AvatarParts)[];
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
}

interface Status {
  tone: StatusTone;
  text: string;
}

/** 성별 칸을 뺀 나머지 — 모두의 옷장 상자에 들어가는 칸들 */
const COMMON_SECTIONS = AVATAR_SECTIONS.filter((section) => section.slot !== "gender");
/** 태린 전용 파츠가 있는 칸 — 전용 옷장 상자에 들어갑니다(옷·소품). */
const TAERIN_SECTIONS = AVATAR_SECTIONS.filter((section) =>
  AVATAR_OPTIONS[section.slot].some((option) => option.admin),
);

export function TaerinAvatarScreen() {
  /** 확정 저장된 아바타 — 기기(localStorage)·서버와 같은 값입니다. */
  const [config, setConfig] = useState<AvatarConfig>(() => loadStoredAvatar());
  /**
   * 🎨 v3.9.1 — **임시 미리보기(draft)**.
   * 탭을 옮겨 다니며 머리·얼굴·옷·소품·배경을 눌러 조합할 때는 여기만 바뀌고,
   * [✅ 적용하기] 를 눌렀을 때만 `config`(기기·서버)로 확정됩니다.
   */
  const [draft, setDraft] = useState<AvatarParts>(() => loadStoredAvatar().parts);
  /** ✅ 적용 완료 토스트 — 잠깐 떴다 사라집니다. */
  const [toast, setToast] = useState("");
  const [unlocked, setUnlocked] = useState<boolean>(() => isAdminUnlocked());
  /** 서버가 "이 아바타는 태린 전용"이라고 확인해 준 상태 — 접속 키를 다시 넣지 않아도 저장됩니다. */
  const [adminOwned, setAdminOwned] = useState(false);
  /** 이 기기에 저장된 "지금 내 아바타" 닉네임 */
  const [identity, setIdentity] = useState<string>(() => recallAvatarName());
  const [name, setName] = useState<string>(() => recallAvatarName());
  const [passKey, setPassKey] = useState<string>(() => recallAvatarKey());
  const [adminKey, setAdminKey] = useState<string>(() => recallAdminKeySession());
  const [adminInput, setAdminInput] = useState("");
  /** 다른 아바타로 바꾸는 중 — 닉네임·접속 키를 새로 넣고 전환합니다. */
  const [switching, setSwitching] = useState(false);
  /** 🔑 계정/로그인 카드 — 평소엔 한 줄로 접어 두고, 누르면 펼칩니다(v3.8.0). */
  const [accountOpen, setAccountOpen] = useState(false);
  /* 🔑 v3.9.2 — 접속 키 변경 · ❓ 비밀번호 찾기 · 복구 질문 설정 */
  const [keyOpen, setKeyOpen] = useState(false);
  const [keyNow, setKeyNow] = useState("");
  const [keyNew, setKeyNew] = useState("");
  const [keyNew2, setKeyNew2] = useState("");
  const [keyBusy, setKeyBusy] = useState(false);
  const [keyNotice, setKeyNotice] = useState<string | null>(null);
  const [findOpen, setFindOpen] = useState(false);
  const [findName, setFindName] = useState("");
  const [findQuestion, setFindQuestion] = useState("");
  const [findAnswer, setFindAnswer] = useState("");
  const [findNewKey, setFindNewKey] = useState("");
  const [findAgree, setFindAgree] = useState(false);
  const [findBusy, setFindBusy] = useState(false);
  const [findNotice, setFindNotice] = useState<string | null>(null);
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [recoveryQ, setRecoveryQ] = useState("");
  const [recoveryA, setRecoveryA] = useState("");
  const [recoveryAgree, setRecoveryAgree] = useState(false);
  const [recoverySaved, setRecoverySaved] = useState("");
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [recoveryNotice, setRecoveryNotice] = useState<string | null>(null);
  /** 옷장 두 상자 중 지금 열어 본 상자 */
  const [activeBox, setActiveBox] = useState<"common" | "taerin">("common");
  /* v3.7.0 — 카테고리 탭: 고른 칸만 보여 주고, 미리보기는 위에 붙여 둡니다. */
  const [avCategory, setAvCategory] = useState<"hair" | "face" | "outfit" | "item" | "bg">("outfit");
  /** 🛒 상점에서 산 코디 — 옷장·가방에 있으면 그 파츠가 열립니다. */
  const [ownedCosmetics, setOwnedCosmetics] = useState<Set<string>>(new Set());
  const [vrmOn, setVrmOn] = useState<boolean>(() => readVrmEnabled());
  /* ⚔️ v3.7.0 — 일반 의상 ↔ 무기·갑옷 */
  const [mode, setMode] = useState<"look" | "gear">("look");
  const [defense, setDefense] = useState<DefenseState | null>(null);
  const [equipBusy, setEquipBusy] = useState("");
  /** ⭐ 별 · ★ 검은별 · 💗 하트 · ⭐ 친구 별 */
  const [money, setMoney] = useState({ stars: 0, dark: 0, hearts: 0, friend: 0 });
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

  useEffect(() => {
    if (!identity) {
      setOwnedCosmetics(new Set());
      return;
    }
    let alive = true;
    fetchCloset({ nickname: identity, key: recallAvatarKey() })
      .then((state) => {
        if (!alive) return;
        const keys = new Set<string>();
        for (const item of [...state.closet, ...state.bag]) {
          keys.add(`${item.part}:${String(item.value ?? "").split("|")[0]}`);
        }
        setOwnedCosmetics(keys);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [identity]);

  useEffect(() => {
    if (!identity) return;
    const friend: Identity = { nickname: identity, key: recallAvatarKey() };
    let alive = true;
    void fetchWallet(friend)
      .then((wallet) => {
        if (alive) setMoney((current) => ({ ...current, stars: wallet.stars }));
      })
      .catch(() => undefined);
    void fetchHearts(friend)
      .then((wallet) => {
        if (alive) setMoney((current) => ({ ...current, hearts: wallet.hearts, friend: wallet.friendship_stars }));
      })
      .catch(() => undefined);
    void fetchDefenseState(friend)
      .then((state) => {
        if (alive) {
          setDefense(state);
          setMoney((current) => ({ ...current, dark: state.dark_stars }));
        }
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [identity]);

  /** 지금 화면에 입혀 보는 조합(저장 전 포함) */
  const parts = draft;
  /** 저장된 모습과 다른가 = 미리보기 중 */
  const dirty = useMemo(() => !sameParts(draft, config.parts), [draft, config.parts]);
  const gradient = BACKGROUND_GRADIENTS[parts.background] ?? BACKGROUND_GRADIENTS.sky;
  const darkStage = (DARK_BACKGROUNDS as readonly string[]).includes(parts.background);
  const gender = parts.gender === "boy" ? "boy" : "girl";
  const adminBadge = useMemo(() => hasAdminPart(parts), [parts]);
  const previewName = identity || name.trim() || "나";

  /**
   * 전용 옷장 열림 상태를 한 번에 맞춘다(이 기기에도 남김).
   * 2026-12-12 — 관리실·통계 열쇠(`canManage`)와 옷장 열쇠(`wardrobe`)를 따로 받습니다.
   * 그래서 `관리자` 계정이 자기 키로 들어오면 📊·🛡️는 열리지만, 태린 전용 옷장은 그대로 잠깁니다.
   */
  const applyAdminState = useCallback((value: boolean, canManage?: boolean) => {
    setUnlocked(value);
    setAdminOwned(value);
    setAdminUnlocked(value);
    setAdminConsole(Boolean(canManage ?? value) || value);
    if (!value) {
      setAdminKey("");
      rememberAdminKeySession("");
    }
  }, []);

  /**
   * 🎨 v3.9.1 — 파츠를 누르면 **먼저 미리보기(draft)** 만 바꿉니다.
   * 예전에는 누르는 즉시 기기에 저장돼서, 조합을 바꿔 보는 재미가 없었고 마을 모습도 바로 바뀌었습니다.
   */
  const update = useCallback((slot: AvatarSlot, value: string) => {
    setDraft((current) => ({ ...current, [slot]: value }));
  }, []);

  /** 성별을 고르면 어울리는 기본 머리·옷까지 함께 (이미 고른 파츠는 그대로) */
  const chooseGender = useCallback((value: "girl" | "boy") => {
    setDraft((current) => withGender(current, value));
  }, []);

  /** ✨ 특별 세트 — 옷·소품·배경을 한 번에 (머리·얼굴은 그대로) */
  const applySet = useCallback((setId: string) => {
    const set = AVATAR_OUTFIT_SETS.find((item) => item.id === setId);
    if (!set) return;
    setDraft((current) => applyOutfitSet(current, set));
    setStatus({ tone: "ok", text: `${set.emoji} ${set.label} 세트를 입어 봤어! 마음에 들면 [✅ 적용하기]를 눌러 줘.` });
  }, []);

  const handleRandom = useCallback(() => {
    const next = randomAvatar(unlocked);
    setDraft(next.parts);
    setStatus({ tone: "ok", text: "🎲 새로 골라 봤어! 마음에 들면 [✅ 적용하기], 아니면 또 눌러 봐." });
  }, [unlocked]);

  const handleReset = useCallback(() => {
    const next = defaultAvatar();
    setDraft(next.parts);
    setStatus({ tone: "ok", text: "처음 모습으로 돌아왔어. 저장하려면 [✅ 적용하기]를 눌러 줘." });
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
      rememberAdminKeySession(value);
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
    if (hasAdminPart(draft) && !adminKey && !adminOwned) {
      setStatus({ tone: "warn", text: "태린 전용 파츠는 접속 키를 한 번 넣어야 저장돼요." });
      return;
    }
    /* 🔑 v3.9.2 — 복구 질문을 함께 적었으면 경고 동의 체크가 있어야 저장합니다. */
    const withRecovery = Boolean(recoveryQ.trim() && recoveryA.trim());
    if (withRecovery && !recoveryAgree) {
      setStatus({
        tone: "warn",
        text: "복구 질문도 함께 저장하려면 경고를 읽고 '위 내용을 읽었으며 동의합니다'를 체크해 주세요.",
      });
      return;
    }
    setBusy("save");
    /* 🎨 v3.9.1 — 지금 보이는 조합(draft)을 저장합니다. 계정을 새로 만들면서 꾸민 모습이 사라지지 않게. */
    const next: AvatarConfig = { version: 1, parts: draft };
    storeAvatar(next);
    setConfig(next);
    broadcastVrmLook(next.parts);
    try {
      const result = await saveAvatarToServer({
        nickname,
        key,
        config: next,
        adminKey,
        recoveryQuestion: withRecovery ? recoveryQ.trim() : "",
        recoveryAnswer: withRecovery ? recoveryA.trim() : "",
        recoveryAgree: withRecovery ? recoveryAgree : false,
      });
      rememberAvatarAccount(result.nickname, key);
      setName(result.nickname);
      setIdentity(result.nickname);
      setSwitching(false);
      if (result.recovery_question) setRecoverySaved(result.recovery_question);
      if (result.is_admin) applyAdminState(result.wardrobe ?? result.is_admin, result.is_admin);
      /* 🎨 `편집자` + 전용 키 — 이 기기에서 편집기를 엽니다(다른 계정은 그대로 꺼짐). */
      setEditorSession(Boolean(result.is_editor));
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
  }, [adminKey, adminOwned, applyAdminState, draft, name, passKey, recoveryA, recoveryAgree, recoveryQ]);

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
      setDraft(next.parts);
      rememberAvatarAccount(result.nickname, key);
      setName(result.nickname);
      setIdentity(result.nickname);
      setSwitching(false);
      // 불러온 아바타에 맞춰 전용 옷장도 함께 — 태린이가 아니면 잠깁니다.
      applyAdminState(result.wardrobe ?? result.is_admin, result.is_admin);
      setEditorSession(Boolean(result.is_editor));
      setStatus({
        tone: "ok",
        text: result.is_editor
          ? `'${result.nickname}' 편집자로 들어왔어요 — 오른쪽 위 🎨 편집으로 화면·3D 배치를 다듬어 보세요.`
          : `'${result.nickname}' 아바타를 불러왔어요.`,
      });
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
      setDraft(fresh.parts);
      broadcastVrmLook(fresh.parts);
      setName("");
      setPassKey("");
      setIdentity("");
      setSwitching(false);
      applyAdminState(false);
      setEditorSession(false);
      setAdminInput("");
      setBusy(null);
      setStatus({ tone: "ok", text: note });
    }
  }, [applyAdminState, identity]);

  /* ---------------- 🔑 v3.9.2 — 접속 키 변경 · 비밀번호 찾기 · 복구 질문 ---------------- */

  /** 🔑 접속 키 변경 — 지금 키를 확인한 뒤 새 키로 바꿉니다(로그인 상태에서). */
  const handleKeyChange = useCallback(async () => {
    const nickname = identity || recallAvatarName();
    if (!nickname) {
      setKeyNotice("먼저 아바타를 저장하거나 불러와 주세요.");
      return;
    }
    if (keyNow.trim().length < AVATAR_KEY_MIN) {
      setKeyNotice("지금 쓰는 접속 키을 넣어 주세요.");
      return;
    }
    if (keyNew.trim().length < AVATAR_KEY_MIN) {
      setKeyNotice(`새 접속 키는 ${AVATAR_KEY_MIN}자부터예요.`);
      return;
    }
    if (keyNew.trim() !== keyNew2.trim()) {
      setKeyNotice("새 접속 키가 서로 달라요 — 다시 확인해 주세요.");
      return;
    }
    setKeyBusy(true);
    setKeyNotice(null);
    try {
      const result = await changeAvatarKey({ nickname, key: keyNow.trim(), newKey: keyNew.trim() });
      rememberAvatarAccount(nickname, keyNew.trim());
      setPassKey(keyNew.trim());
      setKeyNow("");
      setKeyNew("");
      setKeyNew2("");
      setKeyOpen(false);
      setStatus({ tone: "ok", text: result.message || "접속 키를 바꿨어요 — 다음부터 새 키로 들어오세요." });
    } catch (error) {
      setKeyNotice(error instanceof AvatarError ? error.message : "접속 키를 바꾸지 못했어요.");
    } finally {
      setKeyBusy(false);
    }
  }, [identity, keyNew, keyNew2, keyNow]);

  /** ❓ 비밀번호 찾기 1단계 — 그 닉네임의 복구 질문을 받아 옵니다. */
  const handleFindQuestion = useCallback(async () => {
    const nickname = findName.trim();
    if (!nickname) {
      setFindNotice("닉네임을 넣어 주세요.");
      return;
    }
    setFindBusy(true);
    setFindNotice(null);
    try {
      const result = await fetchRecoveryQuestion(nickname);
      setFindQuestion(result.question);
      setFindNotice(
        result.has_recovery ? null : "이 계정에는 복구 질문이 없어요 — 관리실에 접속 키 초기화(1111)를 부탁해 주세요.",
      );
    } catch (error) {
      setFindQuestion("");
      setFindNotice(error instanceof AvatarError ? error.message : "복구 질문을 불러오지 못했어요.");
    } finally {
      setFindBusy(false);
    }
  }, [findName]);

  /** ❓ 비밀번호 찾기 2단계 — 답을 맞히면 새 접속 키를 바로 정합니다. */
  const handleRecoveryReset = useCallback(async () => {
    const nickname = findName.trim();
    if (!nickname || !findAnswer.trim()) {
      setFindNotice("닉네임과 복구 질문의 답을 넣어 주세요.");
      return;
    }
    if (findNewKey.trim().length < AVATAR_KEY_MIN) {
      setFindNotice(`새 접속 키는 ${AVATAR_KEY_MIN}자부터예요.`);
      return;
    }
    if (!findAgree) {
      setFindNotice("아래 경고를 읽고 '동의합니다'를 체크해 주세요.");
      return;
    }
    setFindBusy(true);
    setFindNotice(null);
    try {
      const result = await resetKeyWithRecovery({
        nickname,
        answer: findAnswer.trim(),
        newKey: findNewKey.trim(),
        agree: true,
      });
      rememberAvatarAccount(result.nickname, findNewKey.trim());
      setName(result.nickname);
      setIdentity(result.nickname);
      setPassKey(findNewKey.trim());
      setFindOpen(false);
      setFindAnswer("");
      setFindNewKey("");
      setFindAgree(false);
      setStatus({
        tone: "ok",
        text: result.message || "새 접속 키를 정했어요 — 이제 그 키로 들어오세요.",
      });
    } catch (error) {
      setFindNotice(error instanceof AvatarError ? error.message : "새 접속 키를 정하지 못했어요.");
    } finally {
      setFindBusy(false);
    }
  }, [findAgree, findAnswer, findName, findNewKey]);

  /** 🔑 복구 질문·답 저장 — 경고를 읽었다는 체크가 꼭 있어야 저장됩니다. */
  const handleRecoverySave = useCallback(async () => {
    const nickname = identity || recallAvatarName();
    const key = recallAvatarKey();
    if (!nickname) {
      setRecoveryNotice("먼저 아바타를 저장하거나 불러와 주세요.");
      return;
    }
    if (!recoveryQ.trim() || !recoveryA.trim()) {
      setRecoveryNotice("복구 질문과 답을 모두 넣어 주세요.");
      return;
    }
    if (!recoveryAgree) {
      setRecoveryNotice("경고를 읽고 '위 내용을 읽었으며 동의합니다'를 체크해 주세요.");
      return;
    }
    setRecoveryBusy(true);
    setRecoveryNotice(null);
    try {
      const result = await saveRecovery({
        nickname,
        key,
        question: recoveryQ.trim(),
        answer: recoveryA.trim(),
        agree: true,
      });
      setRecoverySaved(result.recovery_question);
      setRecoveryA("");
      setRecoveryOpen(false);
      setStatus({ tone: "ok", text: result.message || "복구 질문을 저장했어요." });
    } catch (error) {
      setRecoveryNotice(error instanceof AvatarError ? error.message : "복구 질문을 저장하지 못했어요.");
    } finally {
      setRecoveryBusy(false);
    }
  }, [identity, recoveryA, recoveryAgree, recoveryQ]);

  /* ---------------- 🎨 v3.9.1 — 미리보기 → [✅ 적용하기] 확정 저장 ---------------- */

  /**
   * [✅ 적용하기] — 지금까지 조합한 **전체 설정(머리+얼굴+옷+소품+배경)** 을 확정합니다.
   * 1) 기기(localStorage)에 저장하고, 떠 있는 모든 VRM(마을·내 집·미리보기)에 즉시 입힙니다.
   * 2) 닉네임·접속 키가 있으면 서버에도 저장합니다(다른 기기에서 불러오기).
   * 3) "적용했어요" 토스트를 띄웁니다.
   */
  const handleApply = useCallback(async () => {
    if (!dirty) {
      setStatus({ tone: "ok", text: "지금 보이는 그대로 저장돼 있어요. 바꾼 게 있으면 먼저 골라 봐." });
      return;
    }
    if (hasAdminPart(draft) && !adminKey && !adminOwned) {
      setStatus({ tone: "warn", text: "태린 전용 파츠는 접속 키를 한 번 넣어야 저장돼요." });
      return;
    }
    const next: AvatarConfig = { version: 1, parts: draft };
    storeAvatar(next);
    setConfig(next);
    broadcastVrmLook(next.parts);
    setToast("✅ 적용했어요! 마을과 내 집에도 이 모습으로 나가요.");
    window.setTimeout(() => setToast(""), 2600);

    const nickname = (identity || name).trim();
    const key = (passKey || recallAvatarKey()).trim();
    if (!nickname || key.length < AVATAR_KEY_MIN) {
      setStatus({
        tone: "ok",
        text: "이 기기에 적용했어요. 닉네임과 접속 키를 넣고 [💾 저장]하면 다른 기기에서도 불러올 수 있어요.",
      });
      return;
    }
    setBusy("save");
    try {
      const result = await saveAvatarToServer({ nickname, key, config: next, adminKey });
      rememberAvatarAccount(result.nickname, key);
      setName(result.nickname);
      setIdentity(result.nickname);
      if (result.is_admin) applyAdminState(result.wardrobe ?? result.is_admin, result.is_admin);
      setEditorSession(Boolean(result.is_editor));
      setStatus({ tone: "ok", text: `✅ 적용하고 저장했어요 — 다른 기기에서도 '${result.nickname}'으로 이 모습이 나와요.` });
    } catch (error) {
      const message = error instanceof AvatarError ? error.message : "";
      setStatus({
        tone: "warn",
        text: `기기에는 적용했어요. 서버 저장은 잠시 뒤 다시 해 볼까요?${message ? ` (${message})` : ""}`,
      });
    } finally {
      setBusy(null);
    }
  }, [adminKey, adminOwned, applyAdminState, dirty, draft, identity, name, passKey]);

  /** [↩️ 되돌리기] — 미리보기로 바꾼 것을 **마지막으로 적용한 모습**으로 되돌립니다. */
  const handleRevert = useCallback(() => {
    setDraft(config.parts);
    setStatus({ tone: "ok", text: "↩️ 되돌렸어요 — 마지막으로 적용한 모습이에요." });
  }, [config.parts]);

  /* ---------------- 상자 안의 파츠 칩 ---------------- */
  const renderChips = (slot: AvatarSlot, options: AvatarOption[]) => (
    <div className="taerin-av-chips" role="group" aria-label={AVATAR_SECTIONS.find((s) => s.slot === slot)?.title}>
      {options.map((option) => {
        const locked =
          (Boolean(option.admin) && !unlocked) ||
          (Boolean(option.shop) && !ownedCosmetics.has(`${slot}:${option.id}`));
        const selected = parts[slot] === option.id;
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
                  text: option.shop
                    ? "🛒 상점에서 사면 열려요 — 내 집 옷장에서 갈아입을 수 있어요."
                    : "태린 전용 소품이에요. 태린 전용 옷장에 접속 키를 넣으면 열려요.",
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
          <TaerinExit />
          <p className="eyebrow">태린이의 비밀 놀이터</p>
          <h1 className="taerin-title">내 아바타</h1>
          <p className="taerin-lede">옷·머리·소품을 골라 나만의 캐릭터를 만들어 보자.</p>
        </header>

        {/* 💰 v3.7.0 — 내 보유 재화 4종 상시 표시 */}
        <div className="taerin-av-money" role="group" aria-label="내 보유 재화" data-edit-id="av-money">
          <span>⭐ 별 <b>{money.stars}</b></span>
          <span>★ 검은별 <b>{money.dark}</b></span>
          <span>💗 하트 <b>{money.hearts}</b></span>
          <span>💠 우정별 <b>{money.friend}</b></span>
        </div>

        <div className="taerin-av-mode" role="tablist" aria-label="아바타 화면 종류" data-edit-id="av-mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "look"}
            className={mode === "look" ? "is-on" : ""}
            onClick={() => setMode("look")}
          >
            👕 일반 의상
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "gear"}
            className={mode === "gear" ? "is-on" : ""}
            onClick={() => setMode("gear")}
          >
            ⚔️ 무기·갑옷
          </button>
        </div>

        {/* 1) 🔑 계정 — 평소엔 컴팩트한 한 줄, 누르면 카드가 펼쳐집니다(v3.8.0) */}
        <div className={`taerin-av-account-wrap${accountOpen ? " is-open" : ""}`} data-edit-id="av-account">
          <button
            type="button"
            className="taerin-av-account-toggle"
            aria-expanded={accountOpen}
            aria-controls="taerin-av-account-card"
            onClick={() => setAccountOpen((open) => !open)}
          >
            <span className="taerin-av-account-toggle-text">
              🔑 지금 내 아바타: <b>{identity || "아직 없어요"}</b> · 계정/변경
            </span>
            <span className="taerin-av-account-caret" aria-hidden="true">
              {accountOpen ? "▴" : "▾"}
            </span>
          </button>
        <section
          className="taerin-av-panel taerin-av-account"
          id="taerin-av-account-card"
          aria-label="내 아바타 저장·불러오기·변경·삭제"
          hidden={!accountOpen}
        >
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

          {/* 🔑 v3.9.2 — 접속 키 변경 · 복구 질문 · 비밀번호 찾기 */}
          <div className="taerin-av-account-tools" role="group" aria-label="계정 보호">
            <button
              type="button"
              className="taerin-av-tool"
              aria-expanded={keyOpen}
              data-edit-id="av-key-change"
              onClick={() => {
                setKeyOpen((open) => !open);
                setFindOpen(false);
                setKeyNotice(null);
              }}
              disabled={!identity}
            >
              🔑 접속 키 변경
            </button>
            <button
              type="button"
              className="taerin-av-tool"
              aria-expanded={recoveryOpen}
              onClick={() => {
                setRecoveryOpen((open) => !open);
                setFindOpen(false);
                setRecoveryNotice(null);
              }}
              disabled={!identity}
            >
              🧩 복구 질문 {recoverySaved ? "✓" : "설정"}
            </button>
            <button
              type="button"
              className="taerin-av-tool is-find"
              aria-expanded={findOpen}
              data-edit-id="av-find-key"
              onClick={() => {
                setFindOpen((open) => !open);
                setKeyOpen(false);
                setRecoveryOpen(false);
                setFindName((current) => current || identity || "");
                setFindNotice(null);
              }}
            >
              ❓ 비밀번호 찾기
            </button>
          </div>

          {recoverySaved ? (
            <p className="taerin-av-recovery-saved">🔑 복구 질문: <b>{recoverySaved}</b></p>
          ) : null}

          {keyOpen ? (
            <section className="taerin-av-keybox" aria-label="접속 키 변경">
              <p className="taerin-av-keybox-hint">
                지금 쓰는 키를 한 번 더 넣고, 새 키를 정해 주세요. 바꾸면 이 기기도 새 키로 기억합니다.
              </p>
              <label className="taerin-av-field is-compact">
                <span>지금 접속 키</span>
                <input
                  type="password"
                  value={keyNow}
                  maxLength={32}
                  autoComplete="current-password"
                  placeholder="지금 쓰는 키"
                  onChange={(event) => setKeyNow(event.target.value)}
                />
              </label>
              <label className="taerin-av-field is-compact">
                <span>새 접속 키</span>
                <input
                  type="password"
                  value={keyNew}
                  maxLength={32}
                  autoComplete="new-password"
                  placeholder={`${AVATAR_KEY_MIN}자 이상`}
                  onChange={(event) => setKeyNew(event.target.value)}
                />
              </label>
              <label className="taerin-av-field is-compact">
                <span>새 접속 키 확인</span>
                <input
                  type="password"
                  value={keyNew2}
                  maxLength={32}
                  autoComplete="new-password"
                  placeholder="한 번 더"
                  onChange={(event) => setKeyNew2(event.target.value)}
                />
              </label>
              <div className="taerin-av-actions">
                <button
                  type="button"
                  className="btn btn--primary"
                  data-edit-id="av-key-change-go"
                  onClick={() => void handleKeyChange()}
                  disabled={keyBusy}
                >
                  {keyBusy ? "바꾸는 중…" : "🔑 접속 키 바꾸기"}
                </button>
              </div>
              {keyNotice ? (
                <p className="taerin-av-keybox-note" role="status">{keyNotice}</p>
              ) : null}
            </section>
          ) : null}

          {recoveryOpen ? (
            <section className="taerin-av-keybox" aria-label="복구 질문 설정">
              <p className="taerin-av-keybox-hint">
                나중에 접속 키를 잊어도 <b>복구 질문의 답</b>으로 새 키를 정할 수 있게 해 둡니다.
              </p>
              <label className="taerin-av-field is-compact">
                <span>복구 질문</span>
                <input
                  type="text"
                  value={recoveryQ}
                  maxLength={80}
                  placeholder="예: 내가 가장 좋아하는 색은?"
                  onChange={(event) => setRecoveryQ(event.target.value)}
                />
              </label>
              <label className="taerin-av-field is-compact">
                <span>복구 답(힌트)</span>
                <input
                  type="text"
                  value={recoveryA}
                  maxLength={60}
                  placeholder="나만 아는 답"
                  onChange={(event) => setRecoveryA(event.target.value)}
                />
              </label>
              <p className="taerin-av-warn">
                ⚠️ 접속 키와 복구 질문·답까지 잊어버리면 영영 계정을 찾을 수 없으니 꼭 기억해 두세요.
              </p>
              <label className="taerin-av-agree">
                <input
                  type="checkbox"
                  checked={recoveryAgree}
                  data-edit-id="av-recovery-agree"
                  onChange={(event) => setRecoveryAgree(event.target.checked)}
                />
                <span>☑️ 위 내용을 읽었으며 동의합니다</span>
              </label>
              <div className="taerin-av-actions">
                <button
                  type="button"
                  className="btn btn--primary"
                  data-edit-id="av-recovery-save"
                  onClick={() => void handleRecoverySave()}
                  disabled={recoveryBusy}
                >
                  {recoveryBusy ? "저장 중…" : "🧩 복구 질문 저장"}
                </button>
              </div>
              {recoveryNotice ? (
                <p className="taerin-av-keybox-note" role="status">{recoveryNotice}</p>
              ) : null}
            </section>
          ) : null}

          {findOpen ? (
            <section className="taerin-av-keybox is-find" aria-label="비밀번호 찾기">
              <p className="taerin-av-keybox-hint">
                닉네임을 넣고 <b>질문 보기</b>를 누른 뒤, 복구 질문의 답을 맞히면 새 접속 키를 바로 정할 수 있어요.
              </p>
              <div className="taerin-av-find-row">
                <label className="taerin-av-field is-compact">
                  <span>닉네임</span>
                  <input
                    type="text"
                    value={findName}
                    maxLength={12}
                    placeholder="예: 태린"
                    onChange={(event) => {
                      setFindName(event.target.value);
                      setFindQuestion("");
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="btn btn--ghost"
                  data-edit-id="av-find-question"
                  onClick={() => void handleFindQuestion()}
                  disabled={findBusy}
                >
                  ❓ 질문 보기
                </button>
              </div>
              {findQuestion ? (
                <p className="taerin-av-find-question">
                  복구 질문: <b>{findQuestion}</b>
                </p>
              ) : null}
              <label className="taerin-av-field is-compact">
                <span>복구 질문의 답</span>
                <input
                  type="text"
                  value={findAnswer}
                  maxLength={60}
                  placeholder="답을 넣어 주세요"
                  onChange={(event) => setFindAnswer(event.target.value)}
                />
              </label>
              <label className="taerin-av-field is-compact">
                <span>새 접속 키</span>
                <input
                  type="password"
                  value={findNewKey}
                  maxLength={32}
                  autoComplete="new-password"
                  placeholder={`${AVATAR_KEY_MIN}자 이상`}
                  onChange={(event) => setFindNewKey(event.target.value)}
                />
              </label>
              <p className="taerin-av-warn">
                ⚠️ 접속 키와 복구 질문·답까지 잊어버리면 영영 계정을 찾을 수 없으니 꼭 기억해 두세요.
              </p>
              <label className="taerin-av-agree">
                <input
                  type="checkbox"
                  checked={findAgree}
                  data-edit-id="av-find-agree"
                  onChange={(event) => setFindAgree(event.target.checked)}
                />
                <span>☑️ 위 내용을 읽었으며 동의합니다</span>
              </label>
              <div className="taerin-av-actions">
                <button
                  type="button"
                  className="btn btn--primary"
                  data-edit-id="av-find-go"
                  onClick={() => void handleRecoveryReset()}
                  disabled={findBusy}
                >
                  {findBusy ? "확인 중…" : "❓ 새 접속 키 정하기"}
                </button>
              </div>
              {findNotice ? (
                <p className="taerin-av-keybox-note" role="status">{findNotice}</p>
              ) : null}
            </section>
          ) : null}
        </section>
        </div>

        {status ? (
          <p className={`taerin-av-status is-${status.tone}`} role="status">
            {status.text}
          </p>
        ) : null}

        {/* 2) 미리보기 + 성별 — 👕 일반 의상일 때만(무기·갑옷 탭은 화면을 통째로 바꿉니다) */}
        {mode === "look" ? (
        <section className="taerin-av-hero" aria-label="아바타 미리보기와 성별">
          <div
            data-edit-id="av-preview"
            className={`taerin-av-preview taerin-av-preview--compact${darkStage ? " is-dark" : ""}${vrmOn ? " is-vrm" : ""}`}
            style={{
              background: `linear-gradient(180deg, ${gradient[0]} 0%, ${gradient[1]} 100%)`,
            }}
          >
            {/* 🎨 v3.9.1 — 배경(별빛·벚꽃·오로라 …)은 VRM 이 켜져 있어도 **뒤에 그대로** 깔립니다.
                캔버스를 투명하게 두어 [배경] 탭을 누르면 즉시 바뀝니다. */}
            <AvatarBackdrop background={parts.background} className="taerin-av-backdrop" />
            {vrmOn ? (
              /* 🧍 VRM 이 켜져 있으면 2D 그림 대신 **실제 VRM 3D 캐릭터 한 사람**만 보입니다.
                 🐞 v3.8.1 — `key` 로 캔버스를 새로 만들지 않습니다. 파츠를 골라도 이 캔버스와 VRM 이 그대로 살아 있습니다. */
              <TaerinGearPreview
                parts={parts}
                vrm
                equipment={
                  defense?.equipment ?? {
                    weapon: null,
                    armor: null,
                    bonus: { atk: 0, guard: 0, dark: 0, contribution: 0 },
                  }
                }
              />
            ) : (
              <TaerinAvatarArt parts={parts} className="taerin-av-figure" label="내 아바타" />
            )}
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
            <div className="taerin-av-actions taerin-av-actions--mini" data-edit-id="av-actions">
              <button type="button" className="btn btn--ghost" data-edit-id="av-random" onClick={handleRandom}>
                🎲 랜덤
              </button>
              <button type="button" className="btn btn--ghost" data-edit-id="av-reset" onClick={handleReset}>
                ↩️ 처음으로
              </button>
              <button
                type="button"
                className="btn btn--ghost"
                data-edit-id="av-vrm"
                aria-pressed={vrmOn}
                onClick={() => {
                  const next = !vrmOn;
                  setVrmOn(next);
                  saveVrmEnabled(next);
                  setStatus({
                    tone: "ok",
                    text: next
                      ? "🧍 VRM 고퀄 아바타를 켰어요 — 마을에서 1~2초 뒤 바뀝니다(로딩 중엔 지금 모습)."
                      : "🙂 로폴리 아바타로 보여 줄게요 — 가볍고 빠릅니다.",
                  });
                }}
              >
                🧍 VRM {vrmOn ? "켜짐" : "꺼짐"}
              </button>
              <a className="btn" href="#/taerin" data-edit-id="av-map">
                지도로 →
              </a>
            </div>
          </div>
        </section>
        ) : null}

        {/* 🎨 v3.9.1 — 미리보기 → [✅ 적용하기] 확정 저장 줄. 옷장 칩을 내려가며 골라도 화면에 붙어 있습니다. */}
        {mode === "look" ? (
          <div className={`taerin-av-savebar${dirty ? " is-dirty" : ""}`} data-edit-id="av-savebar">
            <p className="taerin-av-savebar-note" aria-live="polite">
              {dirty ? (
                <>
                  <b>🎨 미리보기 중</b> — [✅ 적용하기]를 누르면 저장됩니다
                </>
              ) : (
                <>저장된 모습이에요 · 고르면 여기서 바로 입어 볼 수 있어요</>
              )}
            </p>
            <div className="taerin-av-savebar-actions">
              <button
                type="button"
                className="btn taerin-av-apply"
                onClick={handleApply}
                disabled={busy !== null}
              >
                {busy === "save" ? "저장 중…" : "✅ 적용하기"}
              </button>
              <button
                type="button"
                className="btn btn--ghost taerin-av-revert"
                onClick={handleRevert}
                disabled={!dirty || busy !== null}
              >
                ↩️ 되돌리기
              </button>
            </div>
          </div>
        ) : null}

        {/* ⚔️ 무기·갑옷 — 화면을 통째로 바꿉니다(일반 의상 미리보기·성별·랜덤은 숨김) */}
        {mode === "gear" ? (
          <section className="taerin-av-panel taerin-av-gear" aria-label="무기와 갑옷">
            <TaerinGearPreview
              parts={parts}
              vrm={vrmOn}
              equipment={
                defense?.equipment ?? {
                  weapon: null,
                  armor: null,
                  bonus: { atk: 0, guard: 0, dark: 0, contribution: 0 },
                }
              }
              weaponLook={defense?.equipment.weapon === "weapon-thunder-blade" ? "thunder" : defense?.equipment.weapon === "weapon-steel-greatsword" ? "greatsword" : "sword"}
              armorLook={defense?.equipment.armor === "armor-starlight-cape" ? "cape" : defense?.equipment.armor === "armor-guardian-plate" ? "plate" : ""}
            />
            <p className="taerin-av-gear-note">
              지금 착용 — ⚔️ {FALLBACK_GEAR.find((gear) => gear.id === defense?.equipment.weapon)?.name ?? "기본 검"}
              {" · "}
              🛡️ {FALLBACK_GEAR.find((gear) => gear.id === defense?.equipment.armor)?.name ?? "기본 옷"}
            </p>
            <div className="taerin-av-gear-list">
              {(["weapon", "armor"] as const).map((slot) => (
                <div key={slot}>
                  <h3>{slot === "weapon" ? "⚔️ 무기" : "🛡️ 갑옷"}</h3>
                  <ul>
                    {FALLBACK_GEAR.filter((gear) => gear.slot === slot).map((gear) => {
                      const owned = (defense?.owned[gear.id]?.qty ?? 0) > 0;
                      const using = defense?.equipment[slot] === gear.id;
                      return (
                        <li key={gear.id} className={using ? "is-on" : ""}>
                          <span aria-hidden="true">{gear.emoji}</span>
                          <b>{gear.name}</b>
                          <em>{slot === "weapon" ? `⚔️ +${gear.atk}` : `🛡️ +${gear.guard}`}</em>
                          <button
                            type="button"
                            className="btn btn--ghost"
                            disabled={!owned || using || equipBusy === gear.id}
                            onClick={() => {
                              if (!identity) return;
                              setEquipBusy(gear.id);
                              void equipGear({ nickname: identity, key: recallAvatarKey() }, slot, gear.id)
                                .then((result) => {
                                  if (result.equipment) {
                                    setDefense((current) => (current ? { ...current, equipment: result.equipment } : current));
                                  }
                                  setStatus({ tone: "ok", text: result.message || `${gear.name}을(를) 착용했어요` });
                                })
                                .catch((caught) => {
                                  setStatus({ tone: "error", text: caught instanceof Error ? caught.message : "착용하지 못했어요" });
                                })
                                .finally(() => setEquipBusy(""));
                            }}
                          >
                            {using ? "착용 중" : owned ? "착용" : "교환소에서"}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
            <p className="taerin-av-gear-note">검은별 무기·갑옷은 🛒 마을 상점의 ★ 교환소에서 바꿔요.</p>
          </section>
        ) : null}

        {/* 3) 옷장 2상자 — 상자 이름이 둘 다 바로 보이고, 눌러서 열어 봅니다 */}
        <div className="taerin-av-boxes" ref={boxesRef} hidden={mode === "gear"} data-edit-id="av-boxes">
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
              <div className="taerin-av-cats" role="tablist" aria-label="꾸미기 카테고리">
                {(
                  [
                    { id: "hair", label: "머리", emoji: "💇", slots: ["hair", "hairColor"] },
                    { id: "face", label: "얼굴", emoji: "😊", slots: ["eyes", "mouth", "skin"] },
                    { id: "outfit", label: "옷", emoji: "👕", slots: ["outfit", "outfitColor"] },
                    { id: "item", label: "소품", emoji: "🎀", slots: ["accessory", "back", "hand"] },
                    { id: "bg", label: "배경", emoji: "🌈", slots: ["background"] },
                  ] as const
                ).map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    role="tab"
                    aria-selected={avCategory === entry.id}
                    className={avCategory === entry.id ? "is-on" : ""}
                    onClick={() => setAvCategory(entry.id)}
                  >
                    <span aria-hidden="true">{entry.emoji}</span> {entry.label}
                  </button>
                ))}
              </div>

              {COMMON_SECTIONS.map((section) => {
                const slots =
                  avCategory === "hair"
                    ? ["hair", "hairColor"]
                    : avCategory === "face"
                      ? ["eyes", "mouth", "skin"]
                      : avCategory === "outfit"
                        ? ["outfit", "outfitColor"]
                        : avCategory === "item"
                          ? ["accessory", "back", "hand"]
                          : ["background"];
                const active = slots.includes(section.slot);
                const options = AVATAR_OPTIONS[section.slot].filter((option) => !option.admin);
                // 태린 전용 파츠만 있는 칸(날개·손 소품)은 모두의 옷장에서 숨깁니다 — '없음' 하나뿐이라
                if (!options.length || (options.length === 1 && options[0].id === "none")) return null;
                return (
                  <div className="taerin-av-row" key={section.slot} hidden={!active}>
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

      {toast ? (
        <div className="taerin-av-toast" role="status" aria-live="polite">
          {toast}
        </div>
      ) : null}
    </div>
  );
}

export default TaerinAvatarScreen;
