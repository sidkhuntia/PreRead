import type { AgentCatalog } from "../agents";
import type { GameDetail, GameSummary, PlayerGameStat, RoundSummary } from "../replay";
import { AgentPortrait } from "./AgentAvatar";
import { BADGE_TIPS, LimitBadge } from "./InfoTip";

export interface GameStatsPanelProps {
  games: GameSummary[];
  gamesLoading: boolean;
  selectedGameId: string | null;
  detail: GameDetail | null;
  detailLoading: boolean;
  activeRoundNo: number;
  synthetic: boolean;
  catalog: AgentCatalog;
  onSelectGame: (game: GameSummary) => void;
  onSelectRound: (roundNo: number) => void;
}

function shortDate(iso: string): string {
  if (!iso) return "";
  return iso.slice(0, 10);
}

function outcomeGlyph(r: RoundSummary): { symbol: string; title: string } {
  if (r.outcome === "defuse") return { symbol: "DEF", title: "Spike defused" };
  if (r.outcome === "detonation") return { symbol: "DET", title: "Spike detonated" };
  if (r.outcome === "time") return { symbol: "TIME", title: "Time expired" };
  return { symbol: r.planted ? "ELM*" : "ELM", title: r.planted ? "Elimination (spike planted)" : "Elimination" };
}

export function GameStatsPanel({
  games,
  gamesLoading,
  selectedGameId,
  detail,
  detailLoading,
  activeRoundNo,
  synthetic,
  catalog,
  onSelectGame,
  onSelectRound,
}: GameStatsPanelProps) {
  return (
    <div className="stats-stack">
      {/* Round strip for the currently selected game */}
      {detail && (
        <section className="round-strip-card" aria-label="Round timeline strip">
          <div className="panel-head">
            <div className="round-strip-title">
              <h2>Rounds ({detail.rounds.length})</h2>
              <span className="round-strip-matchup">
                {detail.summary.teams.map((t, i) => (
                  <span key={t.id} className={t.won ? "team-won" : "team-lost"}>
                    {i > 0 ? " vs " : ""}
                    {t.name} <strong>{t.score}</strong>
                  </span>
                ))}
              </span>
            </div>
            <div className="round-strip-meta">
              {detail.summary.event && <span className="timing-tag">{detail.summary.event}</span>}
              {detail.summary.startedAt && <span className="panel-count">{shortDate(detail.summary.startedAt)}</span>}
              {(synthetic || detail.synthetic) && (
                <LimitBadge label="Synthetic demo data" tip={BADGE_TIPS.synthetic} tone="warn" />
              )}
            </div>
          </div>

          <div className="round-strip" role="list" aria-label="Select a round to review">
            {detail.rounds.map((r) => {
              const glyph = outcomeGlyph(r);
              const isActive = r.roundNo === activeRoundNo;
              const sideCls = r.winnerSide === "attack" ? "win-attack" : r.winnerSide === "defense" ? "win-defense" : "";
              return (
                <div key={r.roundNo} className="round-pill-slot" role="listitem">
                  {r.roundNo === 13 && <span className="half-divider" title="Halftime (sides swap)">H2</span>}
                  {r.roundNo === 25 && <span className="half-divider" title="Overtime">OT</span>}
                  <button
                    type="button"
                    className={`round-pill ${sideCls} ${isActive ? "active" : ""}`}
                    onClick={() => onSelectRound(r.roundNo)}
                    aria-pressed={isActive}
                    title={`Round ${r.roundNo}: ${r.winnerSide ? `${r.winnerSide} win` : "unknown"}, ${glyph.title}, ${r.kills} kills, ${r.casts} casts`}
                  >
                    <span className="round-pill-num">R{r.roundNo}</span>
                    <span className="round-pill-glyph">{glyph.symbol}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Lower two-column split: Game Browser + 10-player Match Scoreboard */}
      <div className="stats-lower-grid">
        <section className="game-browser-card" aria-label="Match browser">
          <div className="panel-head">
            <h2>Matches</h2>
            <span className="panel-count">{games.length} found</span>
          </div>

          {gamesLoading && <p className="empty-list">Loading matches...</p>}
          {!gamesLoading && games.length === 0 && (
            <p className="empty-list">No matches found for this map and team filter.</p>
          )}
          {!gamesLoading && games.length > 0 && (
            <ul className="game-list">
              {games.map((g) => {
                const isSel = g.gameId === selectedGameId;
                const [t1, t2] = g.teams;
                return (
                  <li key={g.gameId}>
                    <button
                      type="button"
                      className={`game-row ${isSel ? "selected" : ""}`}
                      onClick={() => onSelectGame(g)}
                      aria-pressed={isSel}
                    >
                      <div className="game-row-teams">
                        <span className={`game-team ${t1?.won ? "won" : ""}`}>
                          <span className="game-team-name">{t1?.name ?? "Team 1"}</span>
                          <strong>{t1?.score ?? 0}</strong>
                        </span>
                        <span className="game-vs">:</span>
                        <span className={`game-team ${t2?.won ? "won" : ""}`}>
                          <strong>{t2?.score ?? 0}</strong>
                          <span className="game-team-name">{t2?.name ?? "Team 2"}</span>
                        </span>
                      </div>
                      <div className="game-row-meta">
                        <span>{g.event || g.map}</span>
                        <span>
                          {g.rounds}r{g.startedAt ? ` · ${shortDate(g.startedAt)}` : ""}
                          {g.lowRate ? " · 1 Hz" : ""}
                        </span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="scoreboard-card" aria-label="Match scoreboard">
          <div className="panel-head">
            <h2>Match scoreboard</h2>
            {detail && <span className="panel-count">{detail.players.length} players</span>}
          </div>

          {detailLoading && <p className="empty-list">Loading scoreboard...</p>}
          {!detailLoading && !detail && (
            <p className="empty-list">Select a match to inspect the 10-player scoreboard.</p>
          )}
          {!detailLoading && detail && (
            <div className="scoreboard-tables">
              {detail.summary.teams.map((team) => {
                const roster = detail.players.filter((p) => p.teamId === team.id);
                return (
                  <TeamScoreboardTable
                    key={team.id}
                    teamName={team.name}
                    score={team.score}
                    won={team.won}
                    players={roster}
                    catalog={catalog}
                  />
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function TeamScoreboardTable({
  teamName,
  score,
  won,
  players,
  catalog,
}: {
  teamName: string;
  score: number;
  won: boolean;
  players: PlayerGameStat[];
  catalog: AgentCatalog;
}) {
  return (
    <div className="scoreboard-team-block">
      <div className="scoreboard-team-head">
        <h3>{teamName}</h3>
        <span className={`scoreboard-score ${won ? "won" : ""}`}>
          {score} {won ? "Win" : "Loss"}
        </span>
      </div>
      <div className="scoreboard-scroll">
        <table className="scoreboard-table">
          <thead>
            <tr>
              <th>Player</th>
              <th className="num">K</th>
              <th className="num">D</th>
              <th className="num">A</th>
              <th className="num">ADR</th>
              <th className="num">HS%</th>
              <th className="num">FK</th>
              <th className="num">Casts</th>
            </tr>
          </thead>
          <tbody>
            {players.map((p) => (
              <tr key={p.playerId}>
                <td>
                  <div className="sb-player-cell">
                    <AgentPortrait catalog={catalog} agentName={p.agentName || p.agent} size="xs" />
                    <div className="sb-player-text">
                      <strong>{p.name}</strong>
                      <span>{p.agentName}</span>
                    </div>
                  </div>
                </td>
                <td className="num">{p.kills}</td>
                <td className="num">{p.deaths}</td>
                <td className="num">{p.assists ?? "-"}</td>
                <td className="num">{p.adr.toFixed(1)}</td>
                <td className="num">{p.hsPct != null ? `${p.hsPct.toFixed(0)}%` : "-"}</td>
                <td className="num">{p.firstKills}</td>
                <td className="num">{p.casts}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
