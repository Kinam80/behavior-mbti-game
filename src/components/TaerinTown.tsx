/**
 * 지도 위에서 살아 움직이는 것들 — 아이들(장식), 고양이·강아지·어른(터치 반응),
 * 아주 가끔 지나가는 코끼리·고릴라·산타(터치 반응).
 *
 * 움직임은 `transform` 애니메이션만 씁니다. 클릭되는 것은 동물·산타·어른뿐이고,
 * 나머지(아이들·차·꽃)는 aria-hidden 장식입니다.
 */

import { useMemo, useState } from "react";
import type { TownController, TownVoice } from "../lib/useTaerinTown";
import { loadStoredAvatar, recallAvatarName } from "../lib/taerinAvatar";
import { TaerinAvatarArt } from "./TaerinAvatarArt";

/* ---------------- 그림 ---------------- */

/** 🐈 주황 고양이 — 옆모습, 꼬리는 살랑살랑 */
export function CatArt() {
  return (
    <svg viewBox="0 0 44 26" role="presentation" focusable="false">
      <path
        className="taerin-tail"
        d="M9 14C4.6 12.4 2.6 8.4 5 4.6"
        stroke="#f0a15f"
        strokeWidth="2.6"
        fill="none"
        strokeLinecap="round"
      />
      <ellipse cx="23" cy="15.6" rx="12.6" ry="6.6" fill="#f7b877" />
      <circle cx="34" cy="11.4" r="6.2" fill="#f9c690" />
      <path d="M30.4 6.2 31.8 1.6 34.6 5Z" fill="#f7b877" />
      <path d="M36.6 5.8 39.4 2.2 40 6.8Z" fill="#f7b877" />
      <circle cx="35.8" cy="10.6" r="0.95" fill="#4a4159" />
      <circle cx="32.2" cy="10.6" r="0.95" fill="#4a4159" />
      <path d="M37 12.4c.9.2 1.5.8 1.7 1.4" stroke="#d98a4e" strokeWidth="1" fill="none" />
      <rect x="13" y="20.4" width="2.6" height="5" rx="1.3" fill="#e79a58" />
      <rect x="19" y="20.4" width="2.6" height="5" rx="1.3" fill="#e79a58" />
      <rect x="26" y="20.4" width="2.6" height="5" rx="1.3" fill="#e79a58" />
      <rect x="31" y="20.4" width="2.6" height="5" rx="1.3" fill="#e79a58" />
    </svg>
  );
}

/** 🐕 갈색 강아지 — 귀가 축 처진 옆모습 */
export function DogArt() {
  return (
    <svg viewBox="0 0 46 28" role="presentation" focusable="false">
      <path
        className="taerin-tail"
        d="M10 12C6 9.6 4.4 5.6 6.4 2.6"
        stroke="#b8834f"
        strokeWidth="2.8"
        fill="none"
        strokeLinecap="round"
      />
      <ellipse cx="24" cy="16.4" rx="12.4" ry="6.4" fill="#d7a06a" />
      <circle cx="35" cy="12.2" r="6.4" fill="#e0ae78" />
      <path d="M31 8.4c-2.6-.8-4.4 1-4.2 3.6.2 2.6 2 4 3.6 3.4Z" fill="#b8834f" />
      <circle cx="37" cy="11.2" r="1" fill="#4a4159" />
      <ellipse cx="41" cy="15" rx="2.2" ry="1.7" fill="#4a4159" />
      <path d="M38.4 17.6c.8.6 1 1.2.9 1.8" stroke="#a9743f" strokeWidth="1" fill="none" />
      <rect x="14" y="21.2" width="2.8" height="5.2" rx="1.4" fill="#c08a53" />
      <rect x="20" y="21.2" width="2.8" height="5.2" rx="1.4" fill="#c08a53" />
      <rect x="27" y="21.2" width="2.8" height="5.2" rx="1.4" fill="#c08a53" />
      <rect x="32" y="21.2" width="2.8" height="5.2" rx="1.4" fill="#c08a53" />
    </svg>
  );
}

/** 🧍 어른 — 아이들보다 큰 옷차림 */
export function AdultArt() {
  return (
    <svg viewBox="0 0 26 40" role="presentation" focusable="false">
      <circle cx="13" cy="6.6" r="5.2" fill="#ffd9c2" stroke="#e8b79a" strokeWidth="0.8" />
      <path d="M7.6 6.2c0-3 2.4-5 5.4-5s5.4 2 5.4 5c-1.8-1.4-3.4-2-5.4-2s-3.6.6-5.4 2Z" fill="#5a4f45" />
      <path d="M7 13.4c1.8-1.5 4-2.2 6-2.2s4.2.7 6 2.2l1.4 12.4H5.6L7 13.4Z" fill="#6f7fb8" />
      <path d="M13 12.4v11" stroke="#5a659a" strokeWidth="1" />
      <rect x="8.6" y="25.4" width="3.6" height="11" rx="1.8" fill="#4c536e" />
      <rect x="13.8" y="25.4" width="3.6" height="11" rx="1.8" fill="#4c536e" />
      <ellipse cx="13" cy="37.6" rx="6" ry="1.6" fill="#3f4560" />
    </svg>
  );
}

/** 🎅 산타 — 선물 자루를 든 채 지나갑니다 */
export function SantaArt() {
  return (
    <svg viewBox="0 0 52 46" role="presentation" focusable="false">
      <path d="M8 18c-2 6-2 14 2 18 2 2 5 1 5-2V20Z" fill="#b8484a" />
      <path d="M40 26c4 0 6 3 6 6s-2 6-6 6Z" fill="#8f3b3d" />
      <path d="M6 40h40l-2 4H8Z" fill="#c94f52" />
      <path d="M18 12h20l4 28H14Z" fill="#e05a5e" />
      <path d="M14 40h32l-1 3H15Z" fill="#ffffff" />
      <path d="M18 12h20l1 4H17Z" fill="#ffffff" />
      <circle cx="28" cy="10" r="9" fill="#ffd9c2" />
      <path d="M19 10c0-5 4-8 9-8s9 3 9 8Z" fill="#ffffff" />
      <path d="M20 6c3-4 12-4 16 0 1 1 0 3-2 2-3-2-9-2-12 0-2 1-3-1-2-2Z" fill="#e05a5e" />
      <circle cx="37" cy="2.6" r="2.6" fill="#ffffff" />
      <circle cx="24.4" cy="9.4" r="1.2" fill="#4a4159" />
      <circle cx="31.6" cy="9.4" r="1.2" fill="#4a4159" />
      <path d="M24 14c1.4 2.6 6.6 2.6 8 0Z" fill="#ffffff" />
      <rect x="0" y="24" width="10" height="14" rx="3" fill="#7fb98a" />
      <path d="M0 24h10v3H0Z" fill="#6aa875" />
    </svg>
  );
}

/** 🐘 아주 가끔 지나가는 코끼리 — 일부러 크게 */
function ElephantArt() {
  return (
    <svg viewBox="0 0 150 104" role="presentation" focusable="false">
      <ellipse cx="70" cy="58" rx="45" ry="34" fill="#b9c4d8" />
      <ellipse cx="74" cy="50" rx="30" ry="22" fill="#c6d1e2" opacity="0.8" />
      <circle cx="116" cy="46" r="25" fill="#c6d1e2" />
      <path d="M106 30c-11-5-20 1-22 12 9 8 21 6 24-3Z" fill="#a8b5cb" />
      <path d="M133 54c7 11 7 25 1 32-4 5-11 2-10-5 1-7 4-12 3-18" fill="#c6d1e2" />
      <circle cx="126" cy="41" r="2.6" fill="#4f4a63" />
      <circle cx="124" cy="39.4" r="0.9" fill="#ffffff" opacity="0.9" />
      <path d="M138 60c4 2 6 5 6 8" stroke="#a8b5cb" strokeWidth="2" fill="none" />
      <rect x="34" y="84" width="15" height="18" rx="7" fill="#a8b5cb" />
      <rect x="60" y="86" width="15" height="17" rx="7" fill="#b9c4d8" />
      <rect x="86" y="84" width="15" height="18" rx="7" fill="#a8b5cb" />
      <path d="M22 58c-6 2-9 7-8 12 1 4 5 5 8 2" fill="#b9c4d8" />
    </svg>
  );
}

/** 🦍 아주 가끔 지나가는 고릴라 */
function GorillaArt() {
  return (
    <svg viewBox="0 0 120 116" role="presentation" focusable="false">
      <ellipse cx="58" cy="70" rx="34" ry="30" fill="#6c6478" />
      <ellipse cx="58" cy="76" rx="23" ry="20" fill="#847b92" />
      <circle cx="58" cy="34" r="21" fill="#5d566a" />
      <ellipse cx="58" cy="40" rx="14" ry="12" fill="#a395a8" />
      <circle cx="50" cy="30" r="2.6" fill="#2f2a3a" />
      <circle cx="66" cy="30" r="2.6" fill="#2f2a3a" />
      <path d="M52 42c3 3 9 3 12 0" stroke="#4a4356" strokeWidth="2" fill="none" strokeLinecap="round" />
      <path d="M24 56c-6 10-6 24 2 32 5 5 10 1 8-6-2-8-1-16 3-22Z" fill="#6c6478" />
      <path d="M96 56c6 10 6 24-2 32-5 5-10 1-8-6 2-8 1-16-3-22Z" fill="#6c6478" />
      <rect x="38" y="96" width="14" height="16" rx="6" fill="#5d566a" />
      <rect x="64" y="96" width="14" height="16" rx="6" fill="#5d566a" />
    </svg>
  );
}

/** 물보라 변장(소품만 바뀝니다) */
export type MulboraCostume = "none" | "detective" | "astronaut" | "cat" | "santa" | "rain";

export const COSTUME_LINES: Record<Exclude<MulboraCostume, "none">, string> = {
  detective: "단서를 찾는 중이야.",
  astronaut: "지구는 오늘도 예쁘네.",
  cat: "야옹. …사실 나야.",
  santa: "선물은 아직 준비 중!",
  rain: "비 안 오는데 장화 신었어. 멋있잖아.",
};

/** 🩵 물보라 — 하늘색 ㅁ 몸통에 눈 두 개 (변장하면 소품이 붙습니다) */
export function MulboraArt({ costume = "none" }: { costume?: MulboraCostume }) {
  return (
    <svg viewBox="0 0 48 56" role="presentation" focusable="false">
      {/* 장화·우비는 몸 뒤에 그립니다 */}
      {costume === "rain" ? (
        <>
          <path d="M10 34h28l4 16H6Z" fill="#ffd166" />
          <rect x="12" y="46" width="9" height="8" rx="3" fill="#e8a93c" />
          <rect x="27" y="46" width="9" height="8" rx="3" fill="#e8a93c" />
          <path d="M16 8c-4 0-6 3-6 7v6h5V9Z" fill="#ffd166" />
        </>
      ) : null}
      {costume === "detective" ? (
        <path d="M9 30h30l-2 22H11Z" fill="#c9a06a" opacity="0.95" />
      ) : null}

      <rect
        x="6"
        y="7"
        width="36"
        height="34"
        rx="11"
        fill="#cdeeff"
        stroke="#7cc7f0"
        strokeWidth="3.4"
      />
      <rect x="12" y="13" width="24" height="22" rx="7" fill="#e8f8ff" opacity="0.85" />
      <circle cx="19" cy="23" r="2.6" fill="#3f4a63" />
      <circle cx="29" cy="23" r="2.6" fill="#3f4a63" />
      <circle cx="19.8" cy="22.2" r="0.85" fill="#ffffff" />
      <circle cx="29.8" cy="22.2" r="0.85" fill="#ffffff" />
      <ellipse cx="13.6" cy="27.4" rx="2.3" ry="1.3" fill="#ffb3c8" opacity="0.85" />
      <ellipse cx="34.4" cy="27.4" rx="2.3" ry="1.3" fill="#ffb3c8" opacity="0.85" />
      <path d="M21.4 28.4c1.6 1.6 3.6 1.6 5.2 0" stroke="#5a7590" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      <rect x="12" y="40" width="6" height="4" rx="2" fill="#7cc7f0" />
      <rect x="30" y="40" width="6" height="4" rx="2" fill="#7cc7f0" />

      {/* 변장 소품 */}
      {costume === "detective" ? (
        <>
          <path d="M8 8h32l-3-5H11Z" fill="#8c6a45" />
          <rect x="7" y="6" width="34" height="4" rx="2" fill="#7a5b3c" />
          <path d="M11 30h10l-1 10H12Z" fill="#b9865a" />
          <circle cx="40" cy="38" r="5" fill="none" stroke="#6b5c8f" strokeWidth="2" />
          <path d="M44 42l4 4" stroke="#6b5c8f" strokeWidth="2" strokeLinecap="round" />
        </>
      ) : null}
      {costume === "astronaut" ? (
        <>
          <circle cx="24" cy="24" r="22" fill="#dff2ff" opacity="0.55" />
          <circle cx="24" cy="24" r="22" fill="none" stroke="#9fd8f5" strokeWidth="2.4" />
          <path d="M12 12c4-6 20-6 24 0" stroke="#ffffff" strokeWidth="3" fill="none" opacity="0.8" />
          <rect x="38" y="18" width="6" height="10" rx="3" fill="#9fd8f5" />
        </>
      ) : null}
      {costume === "cat" ? (
        <>
          <path d="M11 9l-2-8 7 4Z" fill="#7cc7f0" />
          <path d="M37 9l2-8-7 4Z" fill="#7cc7f0" />
          <path d="M12 8l-1-4 3 2Z" fill="#ffb3c8" />
          <path d="M36 8l1-4-3 2Z" fill="#ffb3c8" />
        </>
      ) : null}
      {costume === "santa" ? (
        <>
          <path d="M8 9c1-6 10-9 16-6 5 2 5 7 3 9Z" fill="#e05a5e" />
          <rect x="7" y="7" width="34" height="5" rx="2.5" fill="#ffffff" />
          <circle cx="30" cy="1.8" r="3.2" fill="#ffffff" />
        </>
      ) : null}
      {costume === "rain" ? (
        <path d="M10 9c2-5 8-7 14-7s12 2 14 7Z" fill="#ffd166" />
      ) : null}
    </svg>
  );
}

/* ---------------- 조각 ---------------- */

interface CritterProps {
  id: string;
  voice: TownVoice;
  label: string;
  variant: string;
  town: TownController;
  children: React.ReactNode;
}

/** 세로 길을 걷는, 만질 수 있는 동물·어른 */
function Critter({ id, voice, label, variant, town, children }: CritterProps) {
  const bubble = town.bubble(id);
  return (
    <span className={`taerin-critter ${variant}`}>
      <button
        type="button"
        className={[
          "taerin-tap",
          town.startled(id) ? "is-startled" : "",
          town.sparkling(id) ? "is-sparkle" : "",
        ]
          .filter(Boolean)
          .join(" ")}
        onClick={() => town.tap(id, voice)}
        aria-label={label}
      >
        {children}
        {bubble ? <span className="taerin-bubble">{bubble}</span> : null}
      </button>
    </span>
  );
}

interface GuestProps {
  id: string;
  voice: TownVoice;
  label: string;
  variant: string;
  town: TownController;
  children: React.ReactNode;
}

/** 가로 길을 가로지르는 큰 손님 */
function Guest({ id, voice, label, variant, town, children }: GuestProps) {
  const bubble = town.bubble(id);
  return (
    <span
      className={`taerin-guest ${variant}`}
      onAnimationIteration={voice === "santa" ? town.resetSanta : undefined}
    >
      <button
        type="button"
        className={[
          "taerin-tap taerin-tap--guest",
          town.startled(id) ? "is-startled" : "",
          town.sparkling(id) ? "is-sparkle" : "",
        ]
          .filter(Boolean)
          .join(" ")}
        onClick={() => town.tap(id, voice)}
        aria-label={label}
      >
        {children}
        {bubble ? <span className="taerin-bubble">{bubble}</span> : null}
      </button>
    </span>
  );
}

const WALKERS = ["a", "b", "c"] as const;

/** 🧑‍🎨 내가 만든 아바타 — 길 위를 같이 걷고, 누르면 꾸미기 화면으로 갑니다. */
function PlayerWalker({ star = false }: { star?: boolean }) {
  const config = useMemo(() => loadStoredAvatar(), []);
  const name = useMemo(() => recallAvatarName().trim(), []);
  return (
    <span className="taerin-player">
      <a
        className="taerin-player-inner"
        href="#/taerin-avatar"
        aria-label={name ? `${name} 아바타 — 꾸미러 가기` : "내 아바타 — 꾸미러 가기"}
        title="내 아바타 꾸미기"
      >
        {star ? (
          <span className="taerin-player-star" title="독서실의 우주 대스타" aria-label="독서실의 우주 대스타">
            ⭐
          </span>
        ) : null}
        <span className="taerin-player-tag">{name || "나"}</span>
        <span className="taerin-player-figure">
          <TaerinAvatarArt parts={config.parts} decorative className="taerin-player-art" />
        </span>
      </a>
    </span>
  );
}

export function TaerinTown({ town, star = false }: { town: TownController; star?: boolean }) {
  return (
    <div className="taerin-town" aria-label="움직이는 동네">
      {/* 장식 아이들 — 만질 수 없습니다 */}
      {WALKERS.map((key) => (
        <span className={`taerin-walker taerin-walker--${key}`} aria-hidden="true" key={key}>
          <span className="taerin-walker-figure">
            <span className="taerin-walker-head" />
            <span className="taerin-walker-body" />
            <span className="taerin-walker-legs">
              <i />
              <i />
            </span>
          </span>
        </span>
      ))}

      {/* 내가 꾸민 아바타 — 지도 위를 함께 걷습니다 */}
      <PlayerWalker star={star} />

      <Critter id="cat" voice="cat" label="고양이 — 두 번 쓰다듬으면 야옹" variant="taerin-critter--cat" town={town}>
        <CatArt />
      </Critter>
      <Critter id="dog" voice="dog" label="강아지 — 두 번 쓰다듬으면 멍멍" variant="taerin-critter--dog" town={town}>
        <DogArt />
      </Critter>
      <Critter id="adult" voice="adult" label="어른 — 세 번 부르면 대답해요" variant="taerin-critter--adult" town={town}>
        <AdultArt />
      </Critter>

      <Guest id="elephant" voice="elephant" label="코끼리" variant="taerin-guest--elephant" town={town}>
        <ElephantArt />
      </Guest>
      <Guest id="gorilla" voice="gorilla" label="고릴라" variant="taerin-guest--gorilla" town={town}>
        <GorillaArt />
      </Guest>
      <Guest id="santa" voice="santa" label="산타 할아버지 — 만지면 선물 점수" variant="taerin-guest--santa" town={town}>
        <SantaArt />
      </Guest>

      {/* 소리 상태를 화면에도 아주 작게 알려 줍니다 */}
    </div>
  );
}

/** 🩵 지도 구석에 서 있는 물보라 — 가끔 변장하고 있고, 말을 걸면 한마디 합니다 */
export function TaerinMulbora({ town }: { town: TownController }) {
  const bubble = town.bubble("mulbora");
  const [costume] = useState<MulboraCostume>(() => {
    if (Math.random() >= 0.3) return "none";
    const pool: MulboraCostume[] = ["detective", "astronaut", "cat", "santa", "rain"];
    return pool[Math.floor(Math.random() * pool.length)] ?? "none";
  });

  const handleTap = () => {
    if (costume === "none") {
      town.tap("mulbora", "mulbora");
      return;
    }
    town.tap("mulbora", "mulbora", COSTUME_LINES[costume]);
  };

  return (
    <span className="taerin-mulbora">
      <button
        type="button"
        className={["taerin-tap taerin-tap--mulbora", town.startled("mulbora") ? "is-startled" : ""]
          .filter(Boolean)
          .join(" ")}
        onClick={handleTap}
        aria-label={
          costume === "none" ? "물보라 — 말을 걸어 보세요" : "수상한 캐릭터 — 말을 걸어 보세요"
        }
      >
        <MulboraArt costume={costume} />
        {bubble ? <span className="taerin-bubble">{bubble}</span> : null}
      </button>
    </span>
  );
}
