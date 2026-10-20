"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Award,
  Crown,
  Flame,
  Globe2,
  Medal,
  RefreshCw,
  Sparkles,
  Star,
  Trophy,
  Users,
} from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import TriadAvatar from "@/components/TriadAvatar";
import { usePlayer } from "@/hooks/usePlayer";
import { formatNumber, nextRankProgress } from "@/lib/ranks";
import { EASE_OUT_EXPO } from "@/lib/motion";

type Filter = "global" | "friends" | "regional" | "all-time";
type Mode = "1v1" | "vs-computer";

interface Entry {
  rank: number;
  id: string;
  username: string;
  image: string | null;
  level: number;
  elo: number;
  peakElo: number;
  winRate: number;
  matches: number;
  wins: number;
  losses: number;
  draws: number;
  favoritePiece: string;
  region: string;
  rankTier: string;
  rankLabel: string;
  isYou: boolean;
}

interface BoardResponse {
  entries: Entry[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  me: Entry | null;
}

const FILTERS: Array<{ id: Filter; label: string; short: string; icon: typeof Globe2 }> = [
  { id: "global", label: "Global Ranked", short: "Global", icon: Globe2 },
  { id: "friends", label: "Friends", short: "Friends", icon: Users },
  { id: "regional", label: "Regional", short: "Region", icon: Star },
  { id: "all-time", label: "All-Time Best", short: "All-time", icon: Flame },
];

const PODIUM_META = [
  { className: "podium--gold", icon: Crown, label: "Gold" },
  { className: "podium--silver", icon: Medal, label: "Silver" },
  { className: "podium--bronze", icon: Award, label: "Bronze" },
] as const;

function EmptyState({ filter, onReset }: { filter: Filter; onReset: () => void }) {
  return (
    <div className="lb-empty">
      <span className="lb-empty__icon" aria-hidden="true">
        <Users size={24} />
      </span>
      <h3>{filter === "friends" ? "No friends on the board yet" : "No finished matches yet"}</h3>
      <p>
        {filter === "friends"
          ? "Friends you add will appear here beside you. Until then, the global board is the place to be."
          : "Finish a match to put your name on the board."}
      </p>
      {filter === "friends" && (
        <button type="button" className="lb-btn lb-btn--primary" onClick={onReset}>
          Browse Global Ranked
        </button>
      )}
    </div>
  );
}

function RowSkeleton() {
  return (
    <tr className="lb-row lb-row--skeleton" aria-hidden="true">
      <td><span className="lb-sk lb-sk--sm" /></td>
      <td>
        <div className="lb-player-cell">
          <span className="lb-sk lb-sk--avatar" />
          <span className="lb-sk lb-sk--md" />
        </div>
      </td>
      <td><span className="lb-sk lb-sk--sm" /></td>
      <td><span className="lb-sk lb-sk--sm" /></td>
      <td className="lb-col-extra"><span className="lb-sk lb-sk--sm" /></td>
      <td className="lb-col-extra"><span className="lb-sk lb-sk--sm" /></td>
    </tr>
  );
}

export default function LeaderboardPage() {
  const { player, openSignIn } = usePlayer();
  const reduced = useReducedMotion();
  const [filter, setFilter] = useState<Filter>("global");
  const [mode, setMode] = useState<Mode>("1v1");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [me, setMe] = useState<Entry | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seqRef = useRef(0);

  const fetchPage = useCallback(
    async (targetPage: number, replace: boolean) => {
      const seq = ++seqRef.current;
      if (replace) {
        setLoading(true);
        setError(null);
      } else {
        setLoadingMore(true);
      }
      try {
        const params = new URLSearchParams({
          filter,
          mode,
          page: String(targetPage),
          pageSize: "8",
        });
        const response = await fetch(`/api/leaderboard?${params.toString()}`, { cache: "no-store" });
        if (!response.ok) throw new Error("Leaderboard request failed");
        const data = (await response.json()) as BoardResponse;
        if (seq !== seqRef.current) return;
        setEntries((previous) => (replace ? data.entries : [...previous, ...data.entries]));
        setMe(data.me);
        setTotal(data.total);
        setPage(data.page);
        setTotalPages(data.totalPages);
        setError(null);
      } catch {
        if (seq !== seqRef.current) return;
        setError("Could not load the leaderboard. Please try again.");
      } finally {
        if (seq === seqRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [filter, mode]
  );

  useEffect(() => {
    queueMicrotask(() => {
      setEntries([]);
      setPage(1);
      setTotalPages(1);
      void fetchPage(1, true);
    });
  }, [fetchPage, player?.id]);

  const loadMore = () => {
    if (loading || loadingMore || page >= totalPages) return;
    void fetchPage(page + 1, false);
  };

  const topThree = entries.slice(0, 3);
  const currentElo = me?.elo ?? player?.elo ?? 1000;
  const progress = nextRankProgress(currentElo);
  const displayMe: Entry | null =
    me ??
    (player
      ? {
          rank: 0,
          id: player.id,
          username: player.username,
          image: player.image,
          level: player.level,
          elo: player.elo,
          peakElo: player.peakElo,
          winRate: player.winRate,
          matches: player.wins + player.losses + player.draws,
          wins: player.wins,
          losses: player.losses,
          draws: player.draws,
          favoritePiece: player.favoritePiece,
          region: player.region,
          rankTier: player.rankTier,
          rankLabel: player.rankLabel,
          isYou: true,
        }
      : null);
  const hasOwnRow = entries.some((entry) => entry.isYou);
  const pinnedRow = displayMe && !hasOwnRow && entries.length > 0 ? displayMe : null;
  const activeFilter = FILTERS.find((item) => item.id === filter) ?? FILTERS[0];

  const enter = (delay: number) =>
    reduced
      ? { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.15, ease: "easeOut" as const, delay: 0 } }
      : { initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.5, ease: EASE_OUT_EXPO, delay } };

  const tableNote =
    filter === "global"
      ? mode === "vs-computer"
        ? "Ranked by AI wins and XP earned against the Garden AI."
        : "Ranked by Elo from 1v1 Online matches."
      : filter === "friends"
        ? "Players who accepted your friend invite."
        : filter === "regional"
          ? `Gardeners in ${displayMe?.region ?? "your region"}.`
          : "Ranked by the highest Elo each player has reached.";

  return (
    <main className="site-page leaderboard-page">
      <SiteHeader />

      <div className="lb-shell">
        <motion.header className="lb-hero" {...enter(0.05)}>
          <div>
            <span className="eyebrow">Garden rankings</span>
            <h1>Leaderboard</h1>
            <p>Real Elo from real finished matches. Win games to climb — every row is a player from the database.</p>
          </div>
          <div className="lb-hero__stat" aria-live="polite">
            <strong className="tnum">{loading ? "…" : total}</strong>
            <span>{activeFilter.short === "Global" ? "players ranked" : `${activeFilter.short} players`}</span>
          </div>
        </motion.header>

        <motion.section className="lb-controls" aria-label="Leaderboard filters" {...enter(0.1)}>
          <div className="lb-filters" role="group" aria-label="Leaderboard filter">
            {FILTERS.map((item) => {
              const Icon = item.icon;
              const selected = filter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`lb-filter${selected ? " is-active" : ""}`}
                  aria-pressed={selected}
                  onClick={() => setFilter(item.id)}
                >
                  <Icon size={15} aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
          <label className="lb-select">
            <Sparkles size={15} aria-hidden="true" />
            <select
              aria-label="Mode"
              value={mode}
              onChange={(event) => setMode(event.target.value as Mode)}
            >
              <option value="1v1">1v1 Online</option>
              <option value="vs-computer">Vs Computer</option>
            </select>
          </label>
        </motion.section>

        <div className="lb-grid">
          <motion.section className="lb-table-card" aria-label="Player rankings" {...enter(0.15)}>
            <div className="lb-table-head">
              <div>
                <span className="eyebrow">
                  {mode === "vs-computer"
                    ? "AI training ranks"
                    : filter === "friends"
                      ? "Your crew"
                      : filter === "regional"
                        ? "Your region"
                        : filter === "all-time"
                          ? "Peak Elo"
                          : "Live standings"}
                </span>
                <h2>Top gardeners</h2>
              </div>
              <span className="lb-table-count tnum">
                {loading ? "Refreshing…" : `${entries.length} of ${total} players`}
              </span>
            </div>

            {error && entries.length === 0 ? (
              <div className="lb-error" role="alert">
                <p>{error}</p>
                <button type="button" className="lb-btn lb-btn--primary" onClick={() => void fetchPage(1, true)}>
                  <RefreshCw size={15} aria-hidden="true" /> Try again
                </button>
              </div>
            ) : !loading && entries.length === 0 ? (
              <EmptyState filter={filter} onReset={() => setFilter("global")} />
            ) : (
              <>
                <div className="lb-table-scroll">
                  <table className="lb-table">
                    <thead>
                      <tr>
                        <th scope="col">Rank</th>
                        <th scope="col">Player</th>
                        <th scope="col">Elo</th>
                        <th scope="col">Win Rate</th>
                        <th scope="col" className="lb-col-extra">Matches</th>
                        <th scope="col" className="lb-col-extra">Piece</th>
                      </tr>
                    </thead>
                    <tbody>
                      {loading && entries.length === 0
                        ? Array.from({ length: 6 }).map((_, index) => <RowSkeleton key={index} />)
                        : entries.map((entry) => (
                            <tr key={entry.id} className={`lb-row${entry.isYou ? " is-you" : ""}`}>
                              <td className="lb-rank-cell">
                                <span className={`lb-rank lb-rank--${Math.min(entry.rank, 4)} tnum`}>
                                  {entry.rank <= 3 ? <Medal size={13} aria-hidden="true" /> : null}
                                  #{entry.rank}
                                </span>
                              </td>
                              <td>
                                <div className="lb-player-cell">
                                  <TriadAvatar username={entry.username} image={entry.image} size="sm" />
                                  <div className="lb-player-cell__text">
                                    <strong>
                                      {entry.username}
                                      {entry.isYou && <em className="you-tag">You</em>}
                                    </strong>
                                    <small>
                                      Lv. {entry.level} · {entry.rankLabel}
                                    </small>
                                  </div>
                                </div>
                              </td>
                              <td className="lb-elo-cell tnum">{formatNumber(entry.elo)}</td>
                              <td>
                                <span className={`lb-wr tnum${entry.winRate >= 70 ? " is-hot" : ""}`}>
                                  {entry.winRate}%
                                </span>
                              </td>
                              <td className="lb-col-extra tnum">{entry.matches}</td>
                              <td className="lb-col-extra">
                                <span
                                  className={`lb-piece lb-piece--${entry.favoritePiece === "O" ? "o" : "x"}`}
                                  aria-label={`Favorite piece ${entry.favoritePiece}`}
                                >
                                  {entry.favoritePiece === "O" ? "O" : "+"}
                                </span>
                              </td>
                            </tr>
                          ))}
                    </tbody>
                  </table>
                </div>

                {pinnedRow && (
                  <div className="lb-pin is-you" aria-label="Your rank">
                    <span className="lb-pin__label">Your rank</span>
                    <span className="lb-rank-cell">
                      <span className={`lb-rank lb-rank--${Math.min(pinnedRow.rank, 4)} tnum`}>
                        {pinnedRow.rank > 0 ? `#${pinnedRow.rank}` : "—"}
                      </span>
                    </span>
                    <div className="lb-player-cell">
                      <TriadAvatar username={pinnedRow.username} image={pinnedRow.image} size="sm" />
                      <div className="lb-player-cell__text">
                        <strong>
                          {pinnedRow.username}
                          <em className="you-tag">You</em>
                        </strong>
                        <small>
                          Lv. {pinnedRow.level} · {pinnedRow.rankLabel}
                        </small>
                      </div>
                    </div>
                    <span className="lb-elo-cell tnum">{formatNumber(pinnedRow.elo)}</span>
                    <span className="lb-wr tnum lb-pin__wr">{pinnedRow.winRate}%</span>
                  </div>
                )}

                <div className="lb-table-foot">
                  <span className="lb-table-note">{tableNote}</span>
                  {page < totalPages ? (
                    <button
                      type="button"
                      className="lb-more-btn"
                      onClick={loadMore}
                      disabled={loadingMore}
                      aria-busy={loadingMore}
                    >
                      {loadingMore ? "Growing more rows…" : "Load more players"}
                      <ArrowRight size={14} aria-hidden="true" />
                    </button>
                  ) : (
                    <span className="lb-end-tag">End of the garden path</span>
                  )}
                </div>
              </>
            )}
          </motion.section>

          <div className="lb-side">
            <motion.section className="lb-podium" aria-label="Top three players" {...enter(0.2)}>
              <div className="lb-podium__head">
                <h2>
                  <Crown size={17} aria-hidden="true" /> Top of the garden
                </h2>
                <span>{mode === "vs-computer" ? "AI training" : "Elo leaders"}</span>
              </div>
              {loading && topThree.length === 0 ? (
                <div className="lb-podium__skeletons" aria-hidden="true">
                  <span /><span /><span />
                </div>
              ) : topThree.length === 0 ? (
                <p className="lb-podium__empty">The top three will appear once ranked matches are played.</p>
              ) : (
                <ol className="lb-podium__list">
                  {topThree.map((entry, index) => {
                    const meta = PODIUM_META[index] ?? PODIUM_META[2];
                    const Icon = meta.icon;
                    return (
                      <motion.li
                        key={entry.id}
                        className={`lb-podium-row ${meta.className}${entry.isYou ? " is-you" : ""}`}
                        initial={reduced ? { opacity: 0 } : { opacity: 0, y: 10 }}
                        animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
                        transition={
                          reduced
                            ? { duration: 0.15 }
                            : { duration: 0.45, ease: EASE_OUT_EXPO, delay: 0.05 * index }
                        }
                      >
                        <span className="lb-podium-row__medal" aria-hidden="true">
                          <Icon size={16} />
                        </span>
                        <span className="lb-podium-row__rank tnum">#{entry.rank}</span>
                        <TriadAvatar username={entry.username} image={entry.image} size="sm" />
                        <span className="lb-podium-row__name">
                          <strong>
                            {entry.username}
                            {entry.isYou && <em className="you-tag">You</em>}
                          </strong>
                          <small>{entry.winRate}% win rate</small>
                        </span>
                        <span className="lb-podium-row__elo tnum">{formatNumber(entry.elo)}</span>
                      </motion.li>
                    );
                  })}
                </ol>
              )}
            </motion.section>

            <motion.section className="lb-progress" aria-label="Your rank progression" {...enter(0.25)}>
              <div className="lb-progress__head">
                <span className="eyebrow">
                  <Trophy size={13} aria-hidden="true" /> Your climb
                </span>
                {displayMe && (
                  <span className="lb-progress__player tnum">
                    {displayMe.username}
                    {displayMe.rank > 0 ? ` · #${displayMe.rank}` : ""} · {formatNumber(currentElo)} Elo
                  </span>
                )}
              </div>
              <div className="lb-ranks">
                <span className="lb-rank-chip lb-rank-chip--current">{progress.currentLabel}</span>
                <span className="lb-rank-arrow" aria-hidden="true">
                  →
                </span>
                <span className="lb-rank-chip lb-rank-chip--next">
                  {progress.nextLabel ?? "Peak rank reached"}
                </span>
              </div>
              <div
                className="lb-progress-bar"
                role="progressbar"
                aria-label="Elo progress to next rank"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progress.fraction * 100)}
              >
                <span style={{ width: `${Math.max(4, Math.round(progress.fraction * 100))}%` }} />
              </div>
              <p className="lb-progress__caption tnum">
                {progress.nextLabel
                  ? `${formatNumber(progress.elo)} / ${formatNumber(progress.threshold)} Elo to rank up`
                  : `${formatNumber(progress.elo)} Elo — top of the garden!`}
              </p>

              <div className="lb-reward">
                <span className="lb-reward__icon" aria-hidden="true">
                  <Sparkles size={18} />
                </span>
                <div className="lb-reward__copy">
                  <small>Rank reward</small>
                  <strong>
                    {progress.nextLabel
                      ? `Unlock “Golden Blossom” Board at ${formatNumber(progress.threshold)} Elo`
                      : "Top tier reached — Master of the garden"}
                  </strong>
                  <span>
                    {progress.nextLabel
                      ? `${formatNumber(progress.remaining)} Elo to go`
                      : "Every reward unlocked"}
                  </span>
                </div>
                {!player || player.isGuest ? (
                  <button type="button" className="lb-signin-link" onClick={() => openSignIn("header")}>
                    Sign in to save
                  </button>
                ) : (
                  <span className="lb-reward__badge">
                    <Sparkles size={12} aria-hidden="true" /> {progress.tier}
                  </span>
                )}
              </div>
            </motion.section>
          </div>
        </div>
      </div>
    </main>
  );
}
