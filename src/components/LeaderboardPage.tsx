"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Crown,
  Flame,
  Globe2,
  RefreshCw,
  Sparkles,
  Star,
  Users,
} from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import TriadAvatar from "@/components/TriadAvatar";
import {
  IconPlusToken,
  IconRingToken,
  LeaderboardEmptyCrest,
} from "@/components/icons/TriadIcons";
import { usePlayer } from "@/hooks/usePlayer";
import { formatNumber, nextRankProgress } from "@/lib/ranks";
import { EASE_OUT_EXPO } from "@/lib/motion";

type Filter = "global" | "friends" | "regional" | "all-time";
type Scope = "global" | "friends" | "regional";
type Timeframe = "season" | "all-time";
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

const SCOPES: Array<{ id: Scope; label: string; icon: typeof Globe2 }> = [
  { id: "global", label: "Global", icon: Globe2 },
  { id: "friends", label: "Friends", icon: Users },
  { id: "regional", label: "Regional", icon: Star },
];

function EmptyState({ filter, onReset }: { filter: Filter; onReset: () => void }) {
  return (
    <div className="lb-empty">
      <LeaderboardEmptyCrest className="lb-empty__crest" />
      <h3>{filter === "friends" ? "No friends ranked yet" : "No ranked matches yet"}</h3>
      <p>
        {filter === "friends"
          ? "Friends you add will appear here beside you."
          : "Finish a match in the garden to claim your spot on the stoneware board."}
      </p>
      {filter === "friends" ? (
        <button type="button" className="lb-btn lb-btn--primary" onClick={onReset}>
          View Global Standings
        </button>
      ) : (
        <Link href="/play" className="lb-btn lb-btn--primary">
          Play a Match <ArrowRight size={14} aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

function RowSkeleton() {
  return (
    <tr className="lb-row lb-row--skeleton" aria-hidden="true">
      <td>
        <span className="lb-sk lb-sk--sm" />
      </td>
      <td>
        <div className="lb-player-cell">
          <span className="lb-sk lb-sk--avatar" />
          <span className="lb-sk lb-sk--md" />
        </div>
      </td>
      <td>
        <span className="lb-sk lb-sk--sm" />
      </td>
      <td>
        <span className="lb-sk lb-sk--sm" />
      </td>
      <td className="lb-col-extra">
        <span className="lb-sk lb-sk--sm" />
      </td>
      <td className="lb-col-extra">
        <span className="lb-sk lb-sk--sm" />
      </td>
    </tr>
  );
}

export default function LeaderboardPage() {
  const { player, openSignIn } = usePlayer();
  const reduced = useReducedMotion();
  const [scope, setScope] = useState<Scope>("global");
  const [timeframe, setTimeframe] = useState<Timeframe>("season");
  const [mode, setMode] = useState<Mode>("1v1");
  const filter: Filter = timeframe === "all-time" ? "all-time" : scope;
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
          pageSize: "10",
        });
        const response = await fetch(`/api/leaderboard?${params.toString()}`, {
          cache: "no-store",
        });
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

  const enter = (delay: number) =>
    reduced
      ? {
          initial: { opacity: 0 },
          animate: { opacity: 1 },
          transition: { duration: 0.15, ease: "easeOut" as const, delay: 0 },
        }
      : {
          initial: { opacity: 0, y: 12 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.45, ease: EASE_OUT_EXPO, delay },
        };

  return (
    <main className="site-page leaderboard-page">
      <SiteHeader />

      <div className="lb-shell">
        <motion.header className="lb-header" {...enter(0.04)}>
          <div className="lb-header__title">
            <span className="eyebrow">Standings</span>
            <h1>Leaderboard</h1>
          </div>

          <div className="lb-controls" aria-label="Leaderboard filters">
            <div className="lb-filters" role="group" aria-label="Scope">
              {SCOPES.map((item) => {
                const Icon = item.icon;
                const selected = timeframe === "season" && scope === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`lb-filter${selected ? " is-active" : ""}`}
                    aria-pressed={selected}
                    onClick={() => {
                      setScope(item.id);
                      setTimeframe("season");
                    }}
                  >
                    <Icon size={14} aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="lb-filters-pair">
              <button
                type="button"
                className={`lb-filter lb-filter--peak${timeframe === "all-time" ? " is-active" : ""}`}
                aria-pressed={timeframe === "all-time"}
                onClick={() =>
                  setTimeframe((prev) => (prev === "all-time" ? "season" : "all-time"))
                }
              >
                <Flame size={14} aria-hidden="true" />
                <span>All-Time Peak</span>
              </button>
              <label className="lb-select">
                <Sparkles size={14} aria-hidden="true" />
                <select
                  aria-label="Mode"
                  value={mode}
                  onChange={(event) => setMode(event.target.value as Mode)}
                >
                  <option value="1v1">1v1 Online</option>
                  <option value="vs-computer">Vs Computer</option>
                </select>
              </label>
            </div>
          </div>
        </motion.header>

        {/* Single sleek inline stat bar replacing bloated SaaS KPI cards */}
        <motion.div className="lb-inline-bar" aria-live="polite" {...enter(0.08)}>
          <span className="lb-inline-stat">
            <span>Ranked</span>
            <strong>{loading ? "…" : formatNumber(total)}</strong>
          </span>
          <span className="lb-inline-sep" aria-hidden="true" />
          <span className="lb-inline-stat">
            <span>Your Elo</span>
            <strong>{formatNumber(currentElo)}</strong>
          </span>
          {displayMe && (
            <>
              <span className="lb-inline-sep" aria-hidden="true" />
              <span className="lb-inline-stat">
                <span>Peak</span>
                <strong>{formatNumber(displayMe.peakElo)}</strong>
              </span>
              <span className="lb-inline-sep" aria-hidden="true" />
              <span className="lb-inline-stat">
                <span>Tier</span>
                <strong>{progress.currentLabel}</strong>
              </span>
            </>
          )}
          <div className="lb-inline-climb">
            <div
              className="lb-progress-bar lb-progress-bar--slim"
              role="progressbar"
              aria-label="Elo progress to next rank"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progress.fraction * 100)}
            >
              <span style={{ width: `${Math.max(4, Math.round(progress.fraction * 100))}%` }} />
            </div>
            <span className="lb-progress__caption tnum">
              {progress.nextLabel
                ? `${formatNumber(progress.floor)}–${formatNumber(progress.threshold)} · ${formatNumber(progress.remaining)} Elo to ${progress.nextLabel}`
                : "Peak rank reached"}
            </span>
          </div>
          {(!player || player.isGuest) && (
            <button type="button" className="lb-signin-link" onClick={() => openSignIn("header")}>
              Sign in to save
            </button>
          )}
        </motion.div>

        <div className="lb-grid lb-grid--single">
          <motion.section
            className="lb-stoneware-sheet"
            aria-label="Player rankings"
            {...enter(0.12)}
          >
            {error && entries.length === 0 ? (
              <div className="lb-error" role="alert">
                <p>{error}</p>
                <button
                  type="button"
                  className="lb-btn lb-btn--primary"
                  onClick={() => void fetchPage(1, true)}
                >
                  <RefreshCw size={15} aria-hidden="true" /> Try again
                </button>
              </div>
            ) : !loading && entries.length === 0 ? (
              <EmptyState
                filter={filter}
                onReset={() => {
                  setScope("global");
                  setTimeframe("season");
                }}
              />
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
                        <th scope="col" className="lb-col-extra">
                          Matches
                        </th>
                        <th scope="col" className="lb-col-extra">
                          Piece
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {loading && entries.length === 0
                        ? Array.from({ length: 6 }).map((_, index) => <RowSkeleton key={index} />)
                        : entries.map((entry) => (
                            <tr key={entry.id} className={`lb-row${entry.isYou ? " is-you" : ""}`}>
                              <td className="lb-rank-cell">
                                <span className={`lb-rank lb-rank--${Math.min(entry.rank, 4)} tnum`}>
                                  {entry.rank <= 3 ? <Crown size={13} aria-hidden="true" /> : null}
                                  #{entry.rank}
                                </span>
                              </td>
                              <td>
                                <div className="lb-player-cell">
                                  <TriadAvatar
                                    username={entry.username}
                                    image={entry.image}
                                    size="sm"
                                  />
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
                                <span className="lb-wr-sub tnum">{entry.matches}G</span>
                              </td>
                              <td className="lb-col-extra tnum">{entry.matches}</td>
                              <td className="lb-col-extra">
                                <span
                                  className={`lb-piece lb-piece--${entry.favoritePiece === "O" ? "o" : "x"}`}
                                  title={`Favorite piece: ${entry.favoritePiece === "O" ? "O" : "X"}`}
                                  aria-label={`Favorite piece ${entry.favoritePiece}`}
                                >
                                  {entry.favoritePiece === "O" ? (
                                    <IconRingToken />
                                  ) : (
                                    <IconPlusToken />
                                  )}
                                </span>
                              </td>
                            </tr>
                          ))}
                    </tbody>
                  </table>
                </div>

                {pinnedRow && (
                  <div className="lb-pin is-you" aria-label="Your rank">
                    <span className="lb-pin__label">You</span>
                    <span className="lb-rank-cell">
                      <span className={`lb-rank lb-rank--${pinnedRow.rank > 0 ? Math.min(pinnedRow.rank, 4) : 4} tnum`}>
                        {pinnedRow.rank > 0 ? `#${pinnedRow.rank}` : "Unranked"}
                      </span>
                    </span>
                    <div className="lb-player-cell">
                      <TriadAvatar
                        username={pinnedRow.username}
                        image={pinnedRow.image}
                        size="sm"
                      />
                      <div className="lb-player-cell__text">
                        <strong>{pinnedRow.username}</strong>
                        <small>
                          Lv. {pinnedRow.level} · {pinnedRow.rankLabel}
                        </small>
                      </div>
                    </div>
                    <div className="lb-pin__stats">
                      <span className="lb-pin__stat">
                        <small>Elo</small>
                        <strong className="tnum">{formatNumber(pinnedRow.elo)}</strong>
                      </span>
                      <span className="lb-pin__stat">
                        <small>Win</small>
                        <strong className="tnum">{pinnedRow.winRate}%</strong>
                      </span>
                      <span className="lb-pin__stat lb-pin__stat--matches">
                        <small>Games</small>
                        <strong className="tnum">{pinnedRow.matches}</strong>
                      </span>
                    </div>
                  </div>
                )}

                <div className="lb-table-foot">
                  <span className="lb-table-count tnum">
                    {loading ? "Refreshing…" : `${entries.length} of ${total} players`}
                  </span>
                  {page < totalPages ? (
                    <button
                      type="button"
                      className="lb-more-btn"
                      onClick={loadMore}
                      disabled={loadingMore}
                      aria-busy={loadingMore}
                    >
                      {loadingMore ? "Loading…" : "Load more"}
                      <ArrowRight size={14} aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </>
            )}
          </motion.section>
        </div>
      </div>
    </main>
  );
}
