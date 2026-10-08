"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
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
  season: { name: string; endsAt: string; daysRemaining: number };
}

const FILTERS: Array<{ id: Filter; label: string; icon: typeof Globe2 }> = [
  { id: "global", label: "Global Ranked", icon: Globe2 },
  { id: "friends", label: "Friends", icon: Users },
  { id: "regional", label: "Regional", icon: Star },
  { id: "all-time", label: "All-Time Best", icon: Flame },
];

const PODIUM_STYLES = [
  {
    key: "gold",
    title: "Gold",
    rankNumber: 1,
    medal: Crown,
    className: "podium-card--gold",
    badge: "Gold #1",
  },
  {
    key: "silver",
    title: "Silver",
    rankNumber: 2,
    medal: Medal,
    className: "podium-card--silver",
    badge: "Silver #2",
  },
  {
    key: "bronze",
    title: "Bronze",
    rankNumber: 3,
    medal: Award,
    className: "podium-card--bronze",
    badge: "Bronze #3",
  },
];

function PieceGlyph({ piece }: { piece: string }) {
  return (
    <span className={`piece-glyph ${piece === "O" ? "piece-glyph--o" : "piece-glyph--x"}`} aria-label={`Favorite piece ${piece}`}>
      {piece === "O" ? "O" : "+"}
    </span>
  );
}

function EmptyState({ filter, onReset }: { filter: Filter; onReset: () => void }) {
  return (
    <div className="lb-empty">
      <span className="lb-empty__icon"><Users size={26} /></span>
      <h3>{filter === "friends" ? "No friends on the board yet" : "The garden is still growing"}</h3>
      <p>
        {filter === "friends"
          ? "Add friends or sign in with Google to compare your Elo with your garden crew."
          : "Finish a match to claim your spot on the leaderboard."}
      </p>
      {filter === "friends" && (
        <button type="button" className="cta-btn cta-btn--primary" onClick={onReset}>
          Browse Global Ranked
        </button>
      )}
    </div>
  );
}

function RowSkeleton() {
  return (
    <tr className="lb-row lb-row--skeleton" aria-hidden="true">
      <td><span className="sk sk--sm" /></td>
      <td>
        <div className="lb-player-cell">
          <span className="sk sk--avatar" />
          <span className="sk sk--md" />
        </div>
      </td>
      <td><span className="sk sk--sm" /></td>
      <td><span className="sk sk--sm" /></td>
      <td className="lb-col-extra"><span className="sk sk--sm" /></td>
      <td className="lb-col-extra"><span className="sk sk--sm" /></td>
    </tr>
  );
}

export default function LeaderboardPage() {
  const { player, openSignIn } = usePlayer();
  const [filter, setFilter] = useState<Filter>("global");
  const [mode, setMode] = useState<Mode>("1v1");
  const [season, setSeason] = useState("season-1");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [me, setMe] = useState<Entry | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [daysRemaining, setDaysRemaining] = useState(14);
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
        if (data.season?.daysRemaining !== undefined) setDaysRemaining(data.season.daysRemaining);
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

  const selectFilter = (next: Filter) => {
    if (next === filter) return;
    setFilter(next);
  };

  const loadMore = () => {
    if (loading || loadingMore || page >= totalPages) return;
    void fetchPage(page + 1, false);
  };

  const topThree = entries.slice(0, 3);
  const currentElo = me?.elo ?? player?.elo ?? 1000;
  const progress = nextRankProgress(currentElo);
  const displayMe = me ?? (player ? {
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
  } : null);

  return (
    <main className="site-page leaderboard-page garden-sky">
      <div className="menu-aurora" aria-hidden="true">
        <span className="menu-blob menu-blob--one" />
        <span className="menu-blob menu-blob--two" />
        <span className="menu-blob menu-blob--three" />
        <span className="menu-pollen menu-pollen--one" />
        <span className="menu-pollen menu-pollen--two" />
      </div>
      <SiteHeader active="leaderboard" />

      <div className="lb-shell">
        <header className="lb-hero">
          <div>
            <span className="eyebrow eyebrow--purple">Hall of gardeners</span>
            <h1>Global Leaderboard</h1>
            <p className="lb-season-line">
              <span className="live-dot" aria-hidden="true" />
              {season === "season-1" ? "Season 1: Garden Bloom" : "Season 1"} • {daysRemaining} days remaining
            </p>
          </div>
          <div className="lb-hero__badge site-glass-soft" aria-hidden="true">
            <Trophy size={20} />
            <div>
              <strong>Season 1</strong>
              <span>Garden Bloom</span>
            </div>
          </div>
        </header>

        <section className="lb-controls site-glass" aria-label="Leaderboard filters">
          <div className="lb-filters" role="group" aria-label="Leaderboard filter">
            {FILTERS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={filter === item.id ? "is-active" : ""}
                  aria-pressed={filter === item.id}
                  onClick={() => selectFilter(item.id)}
                >
                  <Icon size={15} aria-hidden="true" />
                  {item.label}
                </button>
              );
            })}
          </div>
          <div className="lb-selects">
            <label className="lb-select">
              <Trophy size={15} aria-hidden="true" />
              <select aria-label="Season" value={season} onChange={(event) => setSeason(event.target.value)}>
                <option value="season-1">Season 1: Garden Bloom</option>
              </select>
            </label>
            <label className="lb-select">
              <Sparkles size={15} aria-hidden="true" />
              <select aria-label="Mode" value={mode} onChange={(event) => setMode(event.target.value as Mode)}>
                <option value="1v1">1v1 Online</option>
                <option value="vs-computer">Vs Computer</option>
              </select>
            </label>
          </div>
        </section>

        <div className="lb-grid">
          <div className="lb-left">
            {displayMe && (
              <div className="lb-me-card site-glass lb-me-card--mobile" aria-label="Your rank">
                <div className="lb-me-card__rank">
                  <small>Your rank</small>
                  <strong>{displayMe.rank > 0 ? `#${displayMe.rank}` : "—"}</strong>
                </div>
                <TriadAvatar username={displayMe.username} image={displayMe.image} size="md" />
                <div className="lb-me-card__who">
                  <strong>{displayMe.username} <em className="you-tag">You</em></strong>
                  <small>{displayMe.rankLabel} • {displayMe.winRate}% WR</small>
                </div>
                <div className="lb-me-card__elo">
                  <strong>{formatNumber(displayMe.elo)}</strong>
                  <small>Elo</small>
                </div>
              </div>
            )}

            <section className="lb-podium" aria-label="Top three players">
              <div className="lb-podium__head">
                <h2><Crown size={18} /> Top of the garden</h2>
                <span>{filter === "friends" ? "Your friends" : filter === "regional" ? "Your region" : "Season 1 leaders"}</span>
              </div>

              {loading && topThree.length === 0 ? (
                <div className="podium-skeletons" aria-hidden="true">
                  <span className="podium-skeleton podium-skeleton--gold" />
                  <span className="podium-skeleton" />
                  <span className="podium-skeleton" />
                </div>
              ) : topThree.length === 0 ? (
                <div className="podium-empty site-glass">
                  <p>Top three gardeners will appear here once players finish ranked matches.</p>
                </div>
              ) : (
                <ol className="podium-list">
                  {PODIUM_STYLES.map((style, index) => {
                    const entry = topThree[index];
                    if (!entry) return null;
                    const Icon = style.medal;
                    return (
                      <motion.li
                        key={entry.id}
                        className={`podium-card site-glass ${style.className}${entry.isYou ? " is-you" : ""}`}
                        initial={{ opacity: 0, x: -14 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: index * 0.07, duration: 0.35 }}
                        whileHover={{ y: -4, scale: 1.01 }}
                      >
                        <span className="podium-medal" aria-hidden="true">
                          <Icon size={19} />
                        </span>
                        <span className="podium-badge">{style.badge}</span>
                        <TriadAvatar username={entry.username} image={entry.image} size="lg" />
                        <div className="podium-card__info">
                          <strong className="podium-card__name">
                            {entry.username}
                            {entry.isYou && <em className="you-tag">You</em>}
                          </strong>
                          <span className="podium-card__meta">
                            <b>{formatNumber(entry.elo)}</b> Elo
                          </span>
                          <span className="podium-card__meta podium-card__meta--soft">
                            {entry.winRate}% WR • {entry.matches} matches
                          </span>
                        </div>
                        <span className="podium-card__rank">#{entry.rank}</span>
                      </motion.li>
                    );
                  })}
                </ol>
              )}
            </section>
          </div>

          <section className="lb-table-card site-glass" aria-label="Player rankings">
            <div className="lb-table-head">
              <div>
                <span className="eyebrow eyebrow--purple">
                  {mode === "vs-computer" ? "AI training ranks" : "Live standings"}
                </span>
                <h2>Ranked gardeners</h2>
              </div>
              <span className="lb-table-count">
                {loading ? "Refreshing…" : `${entries.length} of ${total} players`}
              </span>
            </div>

            {error && entries.length === 0 ? (
              <div className="lb-error" role="alert">
                <p>{error}</p>
                <button type="button" className="cta-btn cta-btn--primary" onClick={() => void fetchPage(1, true)}>
                  <RefreshCw size={15} /> Try again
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
                        <th scope="col" className="lb-col-extra">Matches Played</th>
                        <th scope="col" className="lb-col-extra">Favorite Piece</th>
                      </tr>
                    </thead>
                    <tbody>
                      {loading && entries.length === 0
                        ? Array.from({ length: 6 }).map((_, index) => <RowSkeleton key={index} />)
                        : entries.map((entry) => (
                            <tr key={entry.id} className={`lb-row${entry.isYou ? " is-you" : ""}`}>
                              <td className="lb-rank-cell">
                                <span className={`lb-rank lb-rank--${Math.min(entry.rank, 4)}`}>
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
                                    <small>Lv. {entry.level} • {entry.rankLabel}</small>
                                  </div>
                                </div>
                              </td>
                              <td className="lb-elo-cell">{formatNumber(entry.elo)}</td>
                              <td>
                                <span className={`lb-wr${entry.winRate >= 70 ? " lb-wr--hot" : ""}`}>{entry.winRate}%</span>
                              </td>
                              <td className="lb-col-extra">{entry.matches}</td>
                              <td className="lb-col-extra">
                                <PieceGlyph piece={entry.favoritePiece} />
                              </td>
                            </tr>
                          ))}
                    </tbody>
                  </table>
                </div>

                <div className="lb-table-foot">
                  <span className="lb-table-note">
                    {filter === "global"
                      ? "Ranked by Elo in 1v1 Online matches."
                      : filter === "friends"
                        ? "Only friends who accepted your invite are shown."
                        : filter === "regional"
                          ? `Gardeners in ${displayMe?.region ?? "your region"}.`
                          : "Ranked by peak Elo reached this season."}
                  </span>
                  {page < totalPages ? (
                    <button
                      type="button"
                      className="lb-more-btn"
                      onClick={loadMore}
                      disabled={loadingMore}
                      aria-busy={loadingMore}
                    >
                      {loadingMore ? "Growing more rows…" : "Load more players"} <ArrowRight size={14} />
                    </button>
                  ) : (
                    <span className="lb-end-tag">End of the garden path</span>
                  )}
                </div>
              </>
            )}
          </section>
        </div>

        <motion.section
          className="lb-progress site-glass"
          aria-label="Your rank progression"
          whileHover={{ y: -2 }}
          transition={{ type: "spring", stiffness: 300, damping: 25 }}
        >
          <div className="lb-progress__main">
            <div className="lb-progress__head">
              <span className="eyebrow eyebrow--gold">Your climb</span>
              {displayMe && (
                <span className="lb-progress__player">
                  {displayMe.username} {displayMe.rank > 0 ? `• #${displayMe.rank}` : ""} • {formatNumber(currentElo)} Elo
                </span>
              )}
            </div>
            <div className="lb-ranks">
              <span className="lb-rank-chip lb-rank-chip--current">
                <Trophy size={15} /> {progress.currentLabel}
              </span>
              <span className="lb-rank-arrow" aria-hidden="true">→</span>
              <span className="lb-rank-chip lb-rank-chip--next">
                <Sparkles size={15} /> {progress.nextLabel ?? "Peak rank reached"}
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
              <i style={{ left: `${Math.max(4, Math.round(progress.fraction * 100))}%` }} aria-hidden="true" />
            </div>
            <p className="lb-progress__caption">
              {progress.nextLabel
                ? `${formatNumber(progress.elo)} / ${formatNumber(progress.threshold)} Elo to rank up`
                : `${formatNumber(progress.elo)} Elo — top of the garden!`}
            </p>
          </div>
          <div className="lb-reward">
            <span className="lb-reward__icon" aria-hidden="true"><Sparkles size={20} /></span>
            <div>
              <small>Season 1 reward</small>
              <strong>Unlock &ldquo;Golden Blossom&rdquo; Board at {formatNumber(progress.threshold)} Elo</strong>
              <span>{progress.remaining > 0 ? `${formatNumber(progress.remaining)} Elo to go` : "Reward unlocked"}</span>
            </div>
            {!player || player.isGuest ? (
              <button type="button" className="lb-signin-link" onClick={() => openSignIn("header")}>
                Sign in to save
              </button>
            ) : (
              <span className="lb-reward__badge"><Sparkles size={13} /> Platinum tier</span>
            )}
          </div>
        </motion.section>

        <footer className="menu-footer">
          <span>Season 1: Garden Bloom • Elo updates after every ranked online match</span>
          <span className="menu-footer__links">
            <a href="/play">Play ranked</a>
            <a href="/rules">Strategy guide</a>
          </span>
        </footer>
      </div>
    </main>
  );
}
