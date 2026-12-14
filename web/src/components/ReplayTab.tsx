import { useEffect, useMemo, useRef, useState } from "react";
import type { AgentCatalog } from "../agents";
import { loadGameDetail, loadGames, loadReplay, replaysAvailable } from "../api";
import { DEMO_EXAMPLE_ROUND, demoGames, isDemoId } from "../demoReplay";
import { resolveMap, type MapCatalog } from "../maps";
import type { GameDetail, GameSummary, ReplayTarget, RoundReplay } from "../replay";
import type { MapSiteMarker } from "./MapView";
import { GameStatsPanel } from "./GameStatsPanel";
import { SnapshotNotice } from "./SnapshotNotice";
import { ReplayPlayer } from "./ReplayPlayer";
import { ReplayLinkProblem, type ReplayRoute } from "./ReplayLinkProblem";

export interface ReplayTabProps {
  map: string;
  team: string;
  mapCatalog: MapCatalog;
  catalog: AgentCatalog;
  sites?: MapSiteMarker[];
  target: ReplayTarget | null;
  onTargetChange: (next: ReplayTarget) => void;
  /** Why the replay named in the link cannot be opened. While set, no game is chosen for the person. */
  linkProblem?: string | null;
  /** Leaves the replay view for the Brief, from the unavailable state. */
  onLeave?: () => void;
  /** Names where onLeave goes, so the Audit does not say "Brief". */
  leaveLabel?: string;
}

export function ReplayTab({
  map,
  team,
  mapCatalog,
  catalog,
  sites,
  target,
  onTargetChange,
  linkProblem = null,
  onLeave,
  leaveLabel,
}: ReplayTabProps) {
  const [games, setGames] = useState<GameSummary[]>([]);
  const [gamesLoading, setGamesLoading] = useState(true);
  const [gamesSynthetic, setGamesSynthetic] = useState(false);

  const [detail, setDetail] = useState<GameDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [replay, setReplay] = useState<RoundReplay | null>(null);
  const [replayLoading, setReplayLoading] = useState(false);
  const [unavailableMessage, setUnavailableMessage] = useState<string | null>(null);
  const [gamesError, setGamesError] = useState<unknown>(null);
  const [detailError, setDetailError] = useState<unknown>(null);
  const [replayError, setReplayError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  /** False in the judges' build: the snapshot has scoreboards and round results but no replay frames to request. */
  const replays = replaysAvailable();
  const blocked = Boolean(linkProblem);
  const blockedRef = useRef(blocked);
  blockedRef.current = blocked;

  // Load filtered games whenever map or team changes
  useEffect(() => {
    let active = true;
    setGamesLoading(true);
    setGamesError(null);
    loadGames({ map, team: team && team !== "demo" ? team : undefined, limit: 40 }).then((res) => {
      if (!active) return;
      setGames(res.games);
      setGamesSynthetic(res.synthetic);
      setGamesLoading(false);

      // If no target is set yet, or the current target is not in the newly filtered list (and has no highlight deep link),
      // auto-select the newest matching game at Round 1.
      // A link that could not be opened is never repaired by picking a game for the person, and a linked target stays put.
      if (res.games.length > 0 && !blockedRef.current) {
        const hasMatch = target && res.games.some((g) => g.gameId === target.gameId);
        const isDeepLinked = Boolean(target?.linked || target?.highlightAbility || target?.seekMs != null);
        if (!target || (!hasMatch && !isDeepLinked)) {
          const first = res.games[0];
          onTargetChange({
            seriesId: first.seriesId,
            gameId: first.gameId,
            roundNo: 1,
            seekMs: null,
          });
        }
      }
    }).catch((e) => {
      if (!active) return;
      setGames([]);
      setGamesError(e);
      setGamesLoading(false);
    });
    return () => {
      active = false;
    };
    // Intentionally scoped to map/team changes; target changes are handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, team, attempt]);

  const activeGameId = blocked ? null : (target?.gameId ?? games[0]?.gameId ?? null);
  const activeSeriesId = blocked
    ? null
    : (target?.seriesId ??
      games.find((g) => g.gameId === activeGameId)?.seriesId ??
      detail?.summary.seriesId ??
      null);
  const activeRoundNo = target?.roundNo ?? 1;

  // Load GameDetail whenever activeGameId changes
  useEffect(() => {
    if (!activeGameId) {
      setDetail(null);
      return;
    }
    let active = true;
    setDetailLoading(true);
    setDetailError(null);
    loadGameDetail(activeGameId)
      .then((res) => {
        if (!active) return;
        setDetail(res.detail);
        setDetailLoading(false);
      })
      .catch((e) => {
        if (!active) return;
        setDetail(null);
        setDetailError(e);
        setDetailLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeGameId, attempt]);

  // Load RoundReplay whenever (activeSeriesId, activeGameId, activeRoundNo) changes
  useEffect(() => {
    if (!replays || !activeSeriesId || !activeGameId) {
      setReplay(null);
      setReplayLoading(false);
      return;
    }
    let active = true;
    setReplayLoading(true);
    setReplayError(null);
    setUnavailableMessage(null);
    loadReplay(activeSeriesId, activeGameId, activeRoundNo)
      .then((res) => {
        if (!active) return;
        setReplay(res.replay);
        setUnavailableMessage(res.unavailableMessage ?? null);
        setReplayLoading(false);
      })
      .catch((e) => {
        if (!active) return;
        setReplay(null);
        setReplayError(e);
        setReplayLoading(false);
      });
    return () => {
      active = false;
    };
  }, [replays, activeSeriesId, activeGameId, activeRoundNo, attempt]);

  const teamNames = useMemo(() => {
    const out: Record<string, string> = {};
    for (const t of detail?.summary.teams ?? []) out[t.id] = t.name;
    for (const g of games) {
      if (g.gameId === activeGameId) {
        for (const t of g.teams) out[t.id] = t.name;
      }
    }
    return out;
  }, [detail, games, activeGameId]);

  const replayMapName = replay?.map || detail?.summary.map || map;
  const replayMapMeta = useMemo(() => resolveMap(mapCatalog, replayMapName), [mapCatalog, replayMapName]);
  const replaySites = replayMapName === map ? sites : undefined;

  const highlight = useMemo(() => {
    if (!target?.highlightAbility) return null;
    return {
      ability: target.highlightAbility,
      agent: target.highlightAgent ?? null,
      castMs: target.highlightCastMs ?? null,
    };
  }, [target?.highlightAbility, target?.highlightAgent, target?.highlightCastMs]);

  if (linkProblem) {
    // An explicit route to something that exists: the synthetic example when the games are synthetic, else the newest match.
    const first = games[0];
    const example: ReplayRoute | null = first
      ? isDemoId(first.gameId)
        ? {
            label: `Open the synthetic example (Game 1, round ${DEMO_EXAMPLE_ROUND})`,
            onChoose: () => {
              const g = demoGames.find((x) => x.gameId === "demo-lotus-1") ?? first;
              onTargetChange({ seriesId: g.seriesId, gameId: g.gameId, roundNo: DEMO_EXAMPLE_ROUND, seekMs: null });
            },
          }
        : {
            label: `Open the newest match, round 1`,
            onChoose: () => onTargetChange({ seriesId: first.seriesId, gameId: first.gameId, roundNo: 1, seekMs: null }),
          }
      : null;
    return <ReplayLinkProblem reason={linkProblem} example={example} loadingExample={gamesLoading} onLeave={onLeave ?? (() => undefined)} leaveLabel={leaveLabel} />;
  }

  const failure = gamesError ?? replayError ?? detailError;
  if (failure) return <SnapshotNotice error={failure} onRetry={() => setAttempt((n) => n + 1)} />;

  return (
    <div className="tab-body replay-tab-body">
      {replays ? (
        <ReplayPlayer
          replay={replay}
          loading={replayLoading}
          unavailableMessage={unavailableMessage}
          mapMeta={replayMapMeta}
          catalog={catalog}
          sites={replaySites}
          teamNames={teamNames}
          initialSeekMs={target?.seekMs ?? null}
          highlight={highlight}
          onTimeCommit={(tMs) => {
            if (!activeSeriesId || !activeGameId) return;
            onTargetChange({
              seriesId: activeSeriesId,
              gameId: activeGameId,
              roundNo: activeRoundNo,
              seekMs: tMs,
              highlightAbility: target?.highlightAbility ?? null,
              highlightAgent: target?.highlightAgent ?? null,
              highlightCastMs: target?.highlightCastMs ?? null,
            });
          }}
        />
      ) : (
        <p className="quiet replay-absent" role="note">
          Match stats: scoreboards and round results for each game.
        </p>
      )}

      <GameStatsPanel
        games={games}
        gamesLoading={gamesLoading}
        selectedGameId={activeGameId}
        detail={detail}
        detailLoading={detailLoading}
        activeRoundNo={activeRoundNo}
        synthetic={gamesSynthetic}
        catalog={catalog}
        onSelectGame={(g) =>
          onTargetChange({
            seriesId: g.seriesId,
            gameId: g.gameId,
            roundNo: 1,
            seekMs: null,
          })
        }
        onSelectRound={(roundNo) => {
          if (!activeSeriesId || !activeGameId) return;
          onTargetChange({
            seriesId: activeSeriesId,
            gameId: activeGameId,
            roundNo,
            seekMs: null,
          });
        }}
      />
    </div>
  );
}
