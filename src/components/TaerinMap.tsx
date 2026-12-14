import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { TaerinCrossing } from "./TaerinTraffic";
import { TaerinMulbora, TaerinTown } from "./TaerinTown";
import { TaerinLeagueBoard } from "./TaerinLeague";
import { LeagueBadges } from "./TaerinBadges";
import { useTaerinTown } from "../lib/useTaerinTown";
import { useTaerinBoards, type SchoolPlate } from "../lib/taerinBoards";
import { recallAvatarName } from "../lib/taerinAvatar";
import { recallStudyNickname } from "../lib/taerinStudy";

/**
 * 🗺️ 태린이 지도 — 태린 양이 그린 도안대로, 화면 가운데를 세로로 지나는 길 하나에
 * 마을 카드가 **좌우 두 칸을 꽉 채워** 위로 올라가는 지도.
 *
 * - 왼쪽 = 1인용(혼자 놀기), 오른쪽 = 같이 놀기(멀티). 카드마다 어느 쪽 놀이인지 배지로 적습니다.
 * - 두 칸이 모두 찹니다. 아직 놀이가 없는 칸은 ☁️ 예정 구름으로 채웁니다.
 * - 맨 위 = 나라 · 세계 · 지구 · 우주로 열린 하늘 (길이 위로 자랄 방향)
 * - 아래에서 위로 갈수록 새로 만든 놀이입니다. 맨 아래 두 칸이 지금 놀 수 있는 놀이.
 *
 * 상태 표기
 * - 지금 놀 수 있는 놀이: `이번에 연 놀이` + 바로 들어가는 카드(휴게실 · 학교 · 독서실)
 * - 아직 아무것도 없는 자리: ☁️ 예정 구름(점선) + "아직 길이 나고 있어요" 토스트
 * - 학교 카드의 ‘오늘의 명찰’과 독서실 카드의 ‘명예의 명판’은 서버 기록이 있을 때만 이름이 붙는다.
 */

interface TaerinMapProps {
  /** 서술형 언덕 — 기존 서바이벌 흐름 열기 */
  onStartSurvival: () => void;
}

interface RoadRowProps {
  /** 왼쪽(1인용) 칸 — 비어 있으면 예정 구름 */
  left: ReactNode;
  /** 오른쪽(같이 놀기) 칸 — 비어 있으면 예정 구름 */
  right: ReactNode;
}

/** 길 한 층 — 가운데 길(lane)을 두고 좌우 두 칸이 모두 찹니다. */
function RoadRow({ left, right }: RoadRowProps) {
  return (
    <li className="taerin-row">
      <span className="taerin-lane" aria-hidden="true" />
      <div className="taerin-cell taerin-cell--left">{left}</div>
      <div className="taerin-cell taerin-cell--right">{right}</div>
      {/* 건물 사이 빈 틈에 피어난 꽃·풀 — 클릭은 통과시킵니다 */}
      <Sprite name="flower" className="taerin-sprig taerin-sprig--left" />
      <Sprite name="grass" className="taerin-sprig taerin-sprig--right" />
    </li>
  );
}

/* ---------------- 길가 장식(나무·꽃·풀·돌) ----------------
 * 외부 이미지 없이 인라인 SVG 심볼 몇 개를 재사용합니다. 크기는 CSS로만 정합니다.
 * 모두 aria-hidden · pointer-events:none 이라 카드 클릭을 방해하지 않습니다.
 */
const SPRITES = ["tree", "flower", "tulip", "grass", "stone"];

function GardenDefs() {
  return (
    <svg className="taerin-defs" aria-hidden="true" focusable="false">
      <defs>
        <symbol id="taerin-tree" viewBox="0 0 24 32">
          <rect x="11" y="19" width="2.4" height="11" rx="1.2" fill="#b99a7a" />
          <circle cx="12" cy="12" r="8.2" fill="#a8dcb0" />
          <circle cx="7.2" cy="15.4" r="5.6" fill="#bde8c3" />
          <circle cx="16.8" cy="15.4" r="5.6" fill="#93d3a0" />
          <circle cx="12" cy="9" r="5" fill="#c6edcb" opacity="0.7" />
        </symbol>
        <symbol id="taerin-flower" viewBox="0 0 16 20">
          <path d="M8 12.5v7" stroke="#84c994" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="8" cy="2.8" r="2.5" fill="#ffc9d8" />
          <circle cx="12" cy="5.9" r="2.5" fill="#ffd6e2" />
          <circle cx="10.5" cy="10.3" r="2.5" fill="#ffc9d8" />
          <circle cx="5.5" cy="10.3" r="2.5" fill="#ffd6e2" />
          <circle cx="4" cy="5.9" r="2.5" fill="#ffc9d8" />
          <circle cx="8" cy="7" r="2" fill="#ffe08a" />
        </symbol>
        <symbol id="taerin-tulip" viewBox="0 0 14 22">
          <path d="M7 12v9" stroke="#84c994" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M7 15c-3 0-4.6-1.6-4.6-3.4C2.4 9 4 6 7 4c3 2 4.6 5 4.6 7.6C11.6 13.4 10 15 7 15Z" fill="#ffb3c8" />
          <path d="M7 4c-1.4 2-1.8 5-1.8 11h3.6C8.8 9 8.4 6 7 4Z" fill="#ff9fbb" opacity="0.6" />
        </symbol>
        <symbol id="taerin-grass" viewBox="0 0 18 12">
          <path
            d="M2 12c1-4 2.2-6.2 4-8.2M7.5 12c0-4 .8-7 2-9M12.5 12c0-3 1-5.4 3.2-7.4"
            stroke="#8ccf99"
            strokeWidth="1.5"
            fill="none"
            strokeLinecap="round"
          />
        </symbol>
        <symbol id="taerin-stone" viewBox="0 0 16 10">
          <ellipse cx="8" cy="6.6" rx="6.4" ry="3.2" fill="#dedbea" />
          <ellipse cx="6.4" cy="5.6" rx="2.8" ry="1.5" fill="#ece9f4" />
        </symbol>
      </defs>
    </svg>
  );
}

interface SpriteProps {
  name: (typeof SPRITES)[number];
  className?: string;
}

function Sprite({ name, className }: SpriteProps) {
  return (
    <svg className={`taerin-sprite ${className ?? ""}`} aria-hidden="true" focusable="false">
      <use href={`#taerin-${name}`} />
    </svg>
  );
}

interface CloudCardProps {
  note: string;
  onPress: () => void;
}

/** 아직 길이 나지 않은 자리 — 빈 점선 카드 */
function CloudCard({ note, onPress }: CloudCardProps) {
  return (
    <button
      className="taerin-card taerin-card--cloud"
      type="button"
      onClick={onPress}
      aria-label={`예정 구름 · ${note}`}
    >
      <span className="taerin-card-emoji" aria-hidden="true">
        ☁️
      </span>
      <span className="taerin-card-name">예정 구름</span>
      <span className="taerin-card-desc">{note}</span>
    </button>
  );
}

export function TaerinMap({ onStartSurvival }: TaerinMapProps) {
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);
  const town = useTaerinTown();
  const boards = useTaerinBoards();

  useEffect(() => {
    return () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  const soon = useCallback(() => showToast("아직 길이 나고 있어요 ☁️"), [showToast]);

  const schoolPlates: SchoolPlate[] = boards.school.plates;
  const studyFirst = boards.study.plates.first;
  const studyStar = boards.study.plates.star;
  const league = boards.league;
  // 🏅 '독서실의 우주 대스타'라면 내 캐릭터 머리 위에 별이 뜹니다.
  const myNames = [recallAvatarName().trim(), recallStudyNickname().trim()].filter(Boolean);
  const starNickname = boards.study.plates.star.nickname;
  const iAmStar = Boolean(starNickname && myNames.includes(starNickname));
  const badgeFor = (nickname: string | null | undefined) =>
    nickname ? league.badges[nickname] ?? null : null;

  const cloudSoon = <CloudCard note="아직 길이 나지 않았어요" onPress={soon} />;
  const cloudIdea = <CloudCard note="새 아이디어를 기다려요" onPress={soon} />;
  const cloudFriend = <CloudCard note="친구랑 놀 자리를 준비 중" onPress={soon} />;

  return (
    <div className="app-shell taerin-shell">
      <div className="taerin-inner">
        <header className="taerin-head">
          <a className="taerin-home" href="#/">
            <span aria-hidden="true">←</span> 홈으로
          </a>
          <p className="eyebrow">태린이의 비밀 놀이터</p>
          <h1 className="taerin-title">태린이 지도</h1>
          <p className="taerin-lede">
            가운데 길을 따라 걸어 봐.
            <br />
            놀이가 늘어날 때마다 길도 위로 자라.
          </p>

          {/* 동네 점수(나중에 계급·리그로 이어질 점수)와 소리 버튼 */}
          <div className="taerin-pockets">
            <span className="taerin-points" aria-live="polite">
              <span aria-hidden="true">⭐</span> {town.score}
            </span>
            <a className="taerin-avatar-link" href="#/taerin-avatar">
              <span aria-hidden="true">🧑‍🎨</span> 내 아바타
            </a>
            <button
              type="button"
              className="taerin-sound"
              onClick={town.toggleMuted}
              aria-pressed={!town.muted}
              aria-label={town.muted ? "소리 켜기" : "소리 끄기"}
            >
              {town.muted ? "🔇" : "🔊"}
            </button>
          </div>
        </header>

        {/* 👑 이번 주 왕관 리그 — 독서실 점수로 매기는 주간 순위 */}
        <TaerinLeagueBoard league={league} compact />

        <div className="taerin-board">
          <GardenDefs />

          {/* 맨 위 — 앞으로 자랄 방향(나라 → 세계 → 지구 → 우주) */}
          <div className="taerin-sky">
            <span className="taerin-star taerin-star--1" aria-hidden="true" />
            <span className="taerin-star taerin-star--2" aria-hidden="true" />
            <span className="taerin-star taerin-star--3" aria-hidden="true" />
            <span className="taerin-star taerin-star--4" aria-hidden="true" />
            <span className="taerin-moon" aria-hidden="true" />
            <span className="taerin-sky-cloud taerin-sky-cloud--one" aria-hidden="true" />
            <span className="taerin-sky-cloud taerin-sky-cloud--two" aria-hidden="true" />

            <span className="taerin-lane taerin-lane--sky" aria-hidden="true" />

            <ol className="taerin-zones" aria-label="앞으로 길이 자랄 곳">
              <li className="taerin-zone taerin-zone--space">🌌 우주</li>
              <li className="taerin-zone taerin-zone--earth">🌍 지구</li>
              <li className="taerin-zone taerin-zone--world">🗺️ 세계</li>
              <li className="taerin-zone taerin-zone--land">🏡 나라</li>
            </ol>

            <p className="taerin-sky-note">길은 위로 계속 자라요</p>
          </div>

          {/* 어느 칸이 어느 놀이인지 — 카드의 배지와 같은 색 */}
          <div className="taerin-sides">
            <span className="taerin-side taerin-side--solo">🙂 1인용</span>
            <span className="taerin-side taerin-side--multi">👫 같이 놀기</span>
          </div>

          {/* 위에서 아래로: 새로 지을 자리 → 지금 놀 수 있는 자리 */}
          <div className="taerin-road-wrap">
            <ol className="taerin-road">
            <RoadRow left={cloudFriend} right={cloudIdea} />

            <RoadRow
              left={cloudSoon}
              right={
                <a className="taerin-card taerin-card--school is-now" href="#/taerin-school">
                  <span className="taerin-card-tag">같이 놀기 · 이번에 연 놀이</span>
                  <span className="taerin-card-emoji" aria-hidden="true">
                    🏫
                  </span>
                  <span className="taerin-card-name">학교</span>
                  <span className="taerin-card-desc">4교시 12문항 시험으로 겨루는 교실</span>

                  {/* 간판에 최근 시험 1·2·3등 명찰 — 기록이 없으면 빈 자리로 둡니다 */}
                  <span className="taerin-school-board" aria-hidden="true">
                    <span className="taerin-school-board-title">🏫 오늘의 명찰</span>
                    <span className="taerin-school-plates">
                      {[1, 2, 3].map((rank) => {
                        const plate = schoolPlates.find((entry) => entry.rank === rank);
                        return (
                          <span
                            key={rank}
                            className={plate?.nickname ? "taerin-school-plate is-filled" : "taerin-school-plate"}
                            title={plate?.nameplate ?? undefined}
                          >
                            <em>{rank}등</em>
                            <b>{plate?.nickname ?? "—"}</b>
                          </span>
                        );
                      })}
                    </span>
                  </span>

                  <span className="taerin-card-cta">교실 가기 →</span>
                </a>
              }
            />

            <RoadRow
              left={
                <a className="taerin-card taerin-card--study is-now" href="#/taerin-study">
                  <span className="taerin-card-tag">1인용 · 이번에 연 놀이</span>
                  <span className="taerin-card-emoji" aria-hidden="true">
                    📚
                  </span>
                  <span className="taerin-card-name">독서실</span>
                  <span className="taerin-card-desc">혼자 문제를 풀어 기록을 세워요</span>

                  {/* 입구에 걸린 칭호 명판 — 기록이 있을 때만 이름이 붙습니다 */}
                  <span className="taerin-study-board" aria-hidden="true">
                    <span className="taerin-study-board-title">🏅 명예의 명판</span>
                    <span className="taerin-study-plates">
                      <span className={studyFirst?.nickname ? "taerin-study-plate is-filled" : "taerin-study-plate"}>
                        {studyFirst?.plate ?? "독서실의 1인자"}
                        <b>{studyFirst?.nickname ?? "아직 없음"}</b>
                        <LeagueBadges badge={badgeFor(studyFirst?.nickname)} compact />
                      </span>
                      <span className={studyStar?.nickname ? "taerin-study-plate is-filled" : "taerin-study-plate"}>
                        <span className="taerin-plate-star" aria-hidden="true">
                          ⭐
                        </span>
                        {studyStar?.plate ?? "독서실의 우주 대스타"}
                        <b>{studyStar?.nickname ?? "아직 없음"}</b>
                        <LeagueBadges badge={badgeFor(studyStar?.nickname)} compact />
                      </span>
                    </span>
                  </span>

                  <span className="taerin-card-cta">들어가기 →</span>
                </a>
              }
              right={
                <a className="taerin-card taerin-card--lounge is-now" href="#/taerin-lounge">
                  <span className="taerin-card-tag">같이 놀기 · 이번에 연 놀이</span>
                  <span className="taerin-card-emoji" aria-hidden="true">
                    🛋️
                  </span>
                  <span className="taerin-card-name">휴게실</span>
                  <span className="taerin-card-desc">친구랑 방 코드로 모여 노는 자리</span>

                  {/* 인원 고르기 — 휴게실 안에서 실제로 고릅니다 */}
                  <span className="taerin-lounge-preview" aria-hidden="true">
                    <span className="taerin-lounge-label">몇 명이서?</span>
                    <span className="taerin-lounge-chips">
                      {["2", "3", "4", "5"].map((count) => (
                        <span key={count} className="taerin-lounge-chip">
                          {count}
                        </span>
                      ))}
                    </span>
                    <span className="taerin-lounge-more">5명 넘으면 직접 입력</span>
                  </span>

                  <span className="taerin-card-cta">들어가기 →</span>
                </a>
              }
            />

            {/* 세로 길과 만나는 동네 횡단보도 — 차·신호등은 장식 */}
            <TaerinCrossing />

            <RoadRow
              left={
                <button className="taerin-card taerin-card--hill" type="button" onClick={onStartSurvival}>
                  <span className="taerin-card-tag">1인용 · 서술형</span>
                  <span className="taerin-card-emoji" aria-hidden="true">
                    🏔️
                  </span>
                  <span className="taerin-card-name">서바이벌 행동 MBTI</span>
                  <span className="taerin-card-desc">물건 3개로 위기를 넘어가요</span>
                  <span className="taerin-card-cta">올라가기 →</span>
                </button>
              }
              right={
                <a className="taerin-card taerin-card--color is-now" href="#/taerin-color">
                  <span className="taerin-card-tag">1인용 · 이번에 만든 놀이</span>
                  <span className="taerin-card-emoji" aria-hidden="true">
                    🎨
                  </span>
                  <span className="taerin-card-name">색깔 마을</span>
                  <span className="taerin-card-desc">좋아하는 색으로 내 네 글자를 찾아요</span>
                  <span className="taerin-card-cta">들어가기 →</span>
                </a>
              }
            />
          </ol>
            <TaerinTown town={town} star={iAmStar} />
          </div>

          <TaerinMulbora town={town} />

          <div className="taerin-ground" aria-hidden="true">
            <Sprite name="tree" className="taerin-ground-tree taerin-ground-tree--left" />
            <Sprite name="tree" className="taerin-ground-tree taerin-ground-tree--right" />
            <Sprite name="tulip" className="taerin-ground-tulip taerin-ground-tulip--a" />
            <Sprite name="flower" className="taerin-ground-flower taerin-ground-flower--a" />
            <Sprite name="flower" className="taerin-ground-flower taerin-ground-flower--b" />
            <Sprite name="grass" className="taerin-ground-grass taerin-ground-grass--a" />
            <Sprite name="grass" className="taerin-ground-grass taerin-ground-grass--b" />
            <Sprite name="stone" className="taerin-ground-stone" />
            <span className="taerin-ground-bush" />
            <span className="taerin-ground-bush taerin-ground-bush--two" />
          </div>
        </div>

        <p className="taerin-foot">태린이 만들고, 아빠가 같이 다듬었어요 🌷</p>
      </div>

      {toast ? (
        <div className="taerin-toast" role="status">
          {toast}
        </div>
      ) : null}
    </div>
  );
}
