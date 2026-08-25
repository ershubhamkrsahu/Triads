"use client";

import { useState } from "react";
import type { useOnlineRoom } from "@/hooks/useOnlineRoom";

type Props = {
  online: ReturnType<typeof useOnlineRoom>;
};

export default function OnlinePanel({ online }: Props) {
  const [joinInput, setJoinInput] = useState("");
  const { snapshot, busy, error, connection, copied } = online;

  return (
    <div className="panel online-panel">
      <div className="panel__head">
        <span>Play online</span>
        <span className={`conn-badge conn-badge--${connection}`}>
          {connection === "live" ? "Live" : connection === "reconnecting" ? "Reconnecting" : connection === "connecting" ? "Waiting" : "Offline"}
        </span>
      </div>

      {!snapshot && (
        <>
          <label className="field-label" htmlFor="triad-name">
            Your name
          </label>
          <input
            id="triad-name"
            className="text-input"
            value={online.identity.name}
            maxLength={18}
            placeholder="Your name"
            onChange={(e) => online.setName(e.target.value)}
          />

          <button
            type="button"
            className="control-button control-button--accent online-primary"
            onClick={() => void online.findMatch()}
            disabled={busy || !online.identity.id}
          >
            {busy ? "Finding…" : "Quick match"}
          </button>
          {busy && (
            <button type="button" className="link-button" onClick={() => void online.cancelMatch()}>
              Cancel search
            </button>
          )}

          <div className="divider"><span>or play with a friend</span></div>

          <button
            type="button"
            className="control-button"
            onClick={() => void online.createRoom()}
            disabled={busy || !online.identity.id}
          >
            Create private room
          </button>

          <form
            className="join-form"
            onSubmit={(e) => {
              e.preventDefault();
              void online.joinCode(joinInput);
            }}
          >
            <input
              className="text-input text-input--code"
              value={joinInput}
              maxLength={6}
              placeholder="ROOM CODE"
              aria-label="Room code"
              onChange={(e) => setJoinInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
            />
            <button type="submit" className="control-button" disabled={busy || joinInput.length < 4}>
              Join
            </button>
          </form>
        </>
      )}

      {snapshot && !snapshot.matched && (
        <div className="room-waiting">
          <span className="room-label">Room code</span>
          <div className="room-code">{snapshot.code.split("").join(" ")}</div>
          <p className="room-hint">Share this code or the invite link. Your friend joins as Player O.</p>
          <button type="button" className="control-button control-button--accent" onClick={() => void online.copyInvite()}>
            {copied ? "Link copied!" : "Copy invite link"}
          </button>
          <div className="waiting-dots" aria-live="polite">
            Waiting for opponent<span>.</span><span>.</span><span>.</span>
          </div>
          <button type="button" className="link-button" onClick={() => void online.cancelMatch()}>
            Cancel room
          </button>
        </div>
      )}

      {snapshot && snapshot.matched && (
        <div className="room-connected">
          <div className="room-code-row">
            <span className="room-label">Room</span>
            <strong className="room-code--small">{snapshot.code}</strong>
          </div>
          <button type="button" className="control-button" onClick={() => void online.copyInvite()}>
            {copied ? "Link copied!" : "Copy invite link"}
          </button>
          {(snapshot.state.winner || snapshot.state.draw) && (
            <button
              type="button"
              className="control-button control-button--accent"
              onClick={() => void online.voteRematch()}
            >
              {online.seat !== null && snapshot.rematchVotes.includes(online.seat)
                ? "Waiting for opponent…"
                : "Vote rematch"}
            </button>
          )}
          <button type="button" className="link-button link-button--danger" onClick={() => void online.leave()}>
            Leave room
          </button>
        </div>
      )}

      {error && (
        <p className="online-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
