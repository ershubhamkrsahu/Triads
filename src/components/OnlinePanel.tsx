"use client";

import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, Copy, DoorOpen, Radio, Swords, UserPlus } from "lucide-react";
import type { useOnlineRoom } from "@/hooks/useOnlineRoom";
import { useAudio } from "@/providers/AudioProvider";
import { HOVER_LIFT, SPRING_TACTILE, TAP_PRESS } from "@/lib/motion";

type Props = {
  online: ReturnType<typeof useOnlineRoom>;
};

/**
 * Online controls for the /play HUD. Every state comes from the real room
 * store — lobby, waiting room, matched room — with tactile paper buttons.
 */
export default function OnlinePanel({ online }: Props) {
  const [joinInput, setJoinInput] = useState("");
  const { snapshot, busy, error, connection, copied } = online;
  const { playChime } = useAudio();
  const reduced = useReducedMotion();

  const press = reduced ? undefined : TAP_PRESS;
  const lift = reduced ? undefined : HOVER_LIFT;
  const spring = reduced ? { duration: 0 } : SPRING_TACTILE;

  const connectionLabel =
    connection === "live"
      ? "Live"
      : connection === "reconnecting"
        ? "Reconnecting"
        : connection === "connecting"
          ? "Connected"
          : "Idle";

  if (snapshot && snapshot.matched) {
    return (
      <div className="online-bar-wrap" role="region" aria-label="Online room">
        <div className="online-bar-pill">
          <span className={`conn-badge conn-badge--${connection}`}>{connectionLabel}</span>
          <strong className="room-code--pill tnum">{snapshot.code}</strong>
          <span className="online-bar-sep" aria-hidden="true" />
          <motion.button
            type="button"
            className="online-bar-btn"
            aria-label="Copy invite link"
            onClick={() => {
              playChime("pop");
              void online.copyInvite();
            }}
            whileHover={lift}
            whileTap={press}
            transition={spring}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={copied ? "copied" : "copy"}
                className="inline-flex items-center gap-1"
                initial={reduced ? { opacity: 0 } : { y: 6, opacity: 0 }}
                animate={reduced ? { opacity: 1 } : { y: 0, opacity: 1 }}
                exit={reduced ? { opacity: 0 } : { y: -6, opacity: 0 }}
                transition={{ duration: 0.14 }}
              >
                {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
                <span>{copied ? "Copied" : "Copy"}</span>
              </motion.span>
            </AnimatePresence>
          </motion.button>
          {(snapshot.state.winner || snapshot.state.draw) && (
            <motion.button
              type="button"
              className="online-bar-btn online-bar-btn--primary"
              onClick={() => void online.voteRematch()}
              whileHover={lift}
              whileTap={press}
              transition={spring}
            >
              {online.seat !== null && snapshot.rematchVotes.includes(online.seat)
                ? "Waiting…"
                : "Rematch"}
            </motion.button>
          )}
          <button
            type="button"
            className="online-bar-btn online-bar-btn--leave"
            aria-label="Leave room"
            onClick={() => void online.leave()}
          >
            Leave
          </button>
        </div>
        {error && (
          <p className="online-error" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <section className="online-panel hud-card" aria-label="Play online">
      <div className="online-panel__head">
        <span className="online-panel__title">
          <Radio size={14} aria-hidden="true" /> Play online
        </span>
        {snapshot ? (
          <button type="button" className="link-button" onClick={() => void online.cancelMatch()}>
            Cancel
          </button>
        ) : (
          <span className={`conn-badge conn-badge--${connection}`}>{connectionLabel}</span>
        )}
      </div>

      {!snapshot && (
        <div className="online-panel__setup">
          <input
            id="triad-name"
            className="text-input"
            aria-label="Your name"
            value={online.identity.name}
            maxLength={18}
            placeholder="Your display name"
            onChange={(e) => online.setName(e.target.value)}
          />

          <motion.button
            type="button"
            className="online-btn online-btn--primary online-primary"
            onClick={() => void online.findMatch()}
            disabled={busy || !online.identity.id}
            whileHover={lift}
            whileTap={press}
            transition={spring}
          >
            <Swords size={15} aria-hidden="true" />
            {busy ? "Finding…" : "Quick Match"}
          </motion.button>
          {busy && (
            <button type="button" className="link-button" onClick={() => void online.cancelMatch()}>
              Cancel search
            </button>
          )}

          <div className="online-divider" aria-hidden="true">
            <span>or with a friend</span>
          </div>

          <div className="online-pair">
            <motion.button
              type="button"
              className="online-btn site-invite-btn"
              onClick={() => void online.createRoomAndInvite()}
              disabled={busy || !online.identity.id}
              whileHover={lift}
              whileTap={press}
              transition={spring}
            >
              <UserPlus size={15} aria-hidden="true" /> Invite friend
            </motion.button>
            <motion.button
              type="button"
              className="online-btn"
              onClick={() => void online.createRoom()}
              disabled={busy || !online.identity.id}
              whileHover={lift}
              whileTap={press}
              transition={spring}
            >
              <DoorOpen size={15} aria-hidden="true" /> Create private room
            </motion.button>
          </div>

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
            <button type="submit" className="online-btn" disabled={busy || joinInput.length < 4}>
              Join
            </button>
          </form>
        </div>
      )}

      {snapshot && !snapshot.matched && (
        <div className="room-waiting">
          <div className="room-code tnum">{snapshot.code.split("").join(" ")}</div>
          <p className="room-hint">Share this code or invite link. Friend joins as O.</p>
          <motion.button
            type="button"
            className="online-btn online-btn--primary"
            onClick={() => {
              playChime("pop");
              void online.copyInvite();
            }}
            whileHover={lift}
            whileTap={press}
            transition={spring}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={copied ? "copied-lg" : "copy-lg"}
                className="inline-flex items-center gap-1.5"
                initial={reduced ? { opacity: 0 } : { y: 6, opacity: 0 }}
                animate={reduced ? { opacity: 1 } : { y: 0, opacity: 1 }}
                exit={reduced ? { opacity: 0 } : { y: -6, opacity: 0 }}
                transition={{ duration: 0.14 }}
              >
                {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                <span>{copied ? "Link copied!" : "Copy invite link"}</span>
              </motion.span>
            </AnimatePresence>
          </motion.button>
          <div className="waiting-dots" aria-live="polite">
            Waiting for opponent<span>.</span>
            <span>.</span>
            <span>.</span>
          </div>
        </div>
      )}

      {error && (
        <p className="online-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
