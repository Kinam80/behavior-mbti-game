/**
 * 💬 태린이 마을 — 채팅 3채널 선택기와 기록 (v3.6.0).
 *
 * - `전체`   마을에 접속한 모든 사람에게 (글로벌)
 * - `파티`   같은 방/친구 집 사람에게만
 * - `귓속말` 닉네임을 지정한 1:1 (직접 입력하거나 접속자/친구에서 고르기)
 *
 * 채팅 기록은 채널 배지와 함께 보여 주고, 내 말은 오른쪽에 붙입니다.
 */

import { useState } from "react";
import {
  CHANNEL_BADGE,
  CHANNEL_LABEL,
  type ChatChannel,
  type WorldChatMessage,
} from "../lib/taerinWorldChat";

export interface TaerinChatChannelsProps {
  channel: ChatChannel;
  onChannel: (channel: ChatChannel) => void;
  target: string;
  onTarget: (target: string) => void;
  targets: { nickname: string; where: string; friend: boolean }[];
  messages: WorldChatMessage[];
  me: string;
  partyReady: boolean;
  partyPlace: string;
  busy?: boolean;
}

const CHANNELS: ChatChannel[] = ["world", "party", "whisper"];

export function TaerinChatChannels({
  channel,
  onChannel,
  target,
  onTarget,
  targets,
  messages,
  me,
  partyReady,
  partyPlace,
  busy = false,
}: TaerinChatChannelsProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const recent = messages.slice(-6);
  return (
    <div className="taerin-chat-channels">
      <div className="taerin-chat-tabs" role="tablist" aria-label="채팅 채널">
        {CHANNELS.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={channel === id}
            className={`taerin-chat-tab is-${id}${channel === id ? " is-on" : ""}`}
            onClick={() => onChannel(id)}
            disabled={id === "party" && !partyReady}
            title={
              id === "party" && !partyReady
                ? "파티 대화는 같은 방/친구 집에 있을 때 할 수 있어요"
                : id === "whisper"
                  ? "닉네임을 지정해 1:1로 말해요"
                  : "마을에 접속한 모든 사람에게"
            }
          >
            {id === "world" ? "🌍" : id === "party" ? "🎉" : "🤫"} {CHANNEL_LABEL[id]}
          </button>
        ))}
        {channel === "party" ? (
          <span className="taerin-chat-place" aria-label="파티 장소">
            {partyPlace === "home" ? "🏠 친구 집" : "💌 같은 방"}
          </span>
        ) : null}
        {channel === "whisper" ? (
          <span className="taerin-chat-whisper-to">
            <button
              type="button"
              className={`taerin-chat-target${target ? " is-set" : ""}`}
              onClick={() => setPickerOpen((open) => !open)}
              aria-expanded={pickerOpen}
              title="귓속말 상대 고르기"
            >
              → {target || "상대 고르기"}
            </button>
            {pickerOpen ? (
              <span className="taerin-chat-targets" role="listbox" aria-label="귓속말 상대">
                {targets.length ? (
                  targets.slice(0, 12).map((person) => (
                    <button
                      key={person.nickname}
                      type="button"
                      role="option"
                      aria-selected={person.nickname === target}
                      className={person.friend ? "is-friend" : ""}
                      onClick={() => {
                        onTarget(person.nickname);
                        setPickerOpen(false);
                      }}
                    >
                      {person.friend ? "⭐ " : ""}
                      {person.nickname}
                      <em>{person.where}</em>
                    </button>
                  ))
                ) : (
                  <span className="taerin-chat-targets-empty">지금 접속 중인 사람이 없어요</span>
                )}
              </span>
            ) : null}
          </span>
        ) : null}
      </div>

      {recent.length ? (
        <ul className="taerin-world-chat-log is-multi" aria-label="최근 대화">
          {recent.map((row) => (
            <li
              key={row.id}
              className={`is-${row.channel}${row.from === me ? " is-mine" : ""}`}
              title={row.channel === "whisper" ? `${row.from} → ${row.to}` : undefined}
            >
              <span className="taerin-chat-badge">{CHANNEL_BADGE[row.channel]}</span>
              <b>{row.from === me ? "나" : row.from}</b>
              {row.channel === "whisper" ? (
                <em className="taerin-chat-arrow">{row.from === me ? `→ ${row.to}` : "→ 나"}</em>
              ) : null}
              <span className="taerin-chat-text">{row.text}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="taerin-chat-empty" aria-live="polite">
          {channel === "whisper"
            ? "귓속말 상대를 골라 한마디 해 보세요."
            : channel === "party"
              ? "같은 방 친구들과 이야기해 보세요."
              : "마을 사람들에게 첫인사를 건네 보세요."}
        </p>
      )}

      {busy ? <span className="taerin-chat-busy" aria-live="polite">보내는 중…</span> : null}
    </div>
  );
}
