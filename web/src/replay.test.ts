import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { groupRoundsByGame } from "./aim";
import { fromApi, loadGameDetail, loadGames, loadReplay } from "./api";
import { ReplayLinkProblem } from "./components/ReplayLinkProblem";
import { DEMO_GAME_ID, DEMO_ROUND_COUNT, DEMO_SERIES_ID, demoGameDetailFor, demoReplayProblem, getDemoReplay } from "./demoReplay";
import {
  computeSeekForCast,
  findBracketingFrames,
  formatReplayClock,
  interpolateRoundAt,
  parseReplayLink,
  replayTargetForRound,
  type RoundReplay,
} from "./replay";
import { buildViewSearch } from "./selection";

function makeReplay(): RoundReplay {
  return {
    seriesId: "s1",
    gameId: "g1",
    map: "lotus",
    roundNo: 1,
    lowRate: false,
    freezeStartMs: -5000,
    durationMs: 20000,
    attackerId: "T1",
    defenderId: "T2",
    winnerId: "T1",
    scoreBefore: { attacker: 0, defender: 0 },
    players: [
      { id: "P1", name: "Alice", teamId: "T1", side: "attack", agent: "viper", agentName: "Viper" },
      { id: "P2", name: "Bob", teamId: "T2", side: "defense", agent: "omen", agentName: "Omen" },
    ],
    frames: [
      {
        tMs: -5000,
        players: [
          { id: "P1", x: 0, y: 0, mx: 10, my: 10, alive: true, hp: 100, armor: 50, weapon: "Vandal", hasSpike: true, ult: 2, abilities: [] },
          { id: "P2", x: 1000, y: 1000, mx: 90, my: 90, alive: true, hp: 100, armor: 50, weapon: "Phantom", hasSpike: false, ult: 3, abilities: [] },
        ],
      },
      {
        tMs: 0,
        players: [
          { id: "P1", x: 100, y: 200, mx: 20, my: 30, alive: true, hp: 100, armor: 50, weapon: "Vandal", hasSpike: true, ult: 2, abilities: [] },
          { id: "P2", x: 900, y: 800, mx: 80, my: 70, alive: true, hp: 100, armor: 50, weapon: "Phantom", hasSpike: false, ult: 3, abilities: [] },
        ],
      },
      {
        tMs: 10000,
        players: [
          { id: "P1", x: 500, y: 600, mx: 60, my: 70, alive: true, hp: 80, armor: 20, weapon: "Vandal", hasSpike: false, ult: 3, abilities: [] },
          { id: "P2", x: 500, y: 500, mx: 50, my: 50, alive: false, hp: 0, armor: 0, weapon: "Phantom", hasSpike: false, ult: 3, abilities: [] },
        ],
      },
      {
        tMs: 20000,
        players: [
          { id: "P1", x: 700, y: 700, mx: 70, my: 80, alive: true, hp: 80, armor: 20, weapon: "Vandal", hasSpike: false, ult: 3, abilities: [] },
          { id: "P2", x: 0, y: 0, mx: 0, my: 0, alive: false, hp: 0, armor: 0, weapon: "Phantom", hasSpike: false, ult: 3, abilities: [] },
        ],
      },
    ],
    events: [
      {
        type: "cast",
        tMs: 3000,
        playerId: "P1",
        teamId: "T1",
        agent: "viper",
        ability: "toxic-screen",
        abilityName: "Toxic Screen",
        x: 220,
        y: 320,
        mx: 32,
        my: 42,
        aim: [1, 0, 0],
      },
      {
        type: "kill",
        tMs: 9000,
        killerId: "P1",
        victimId: "P2",
        killerTeamId: "T1",
        victimTeamId: "T2",
        weapon: "Vandal",
        kx: 460,
        ky: 560,
        kmx: 56,
        kmy: 66,
        vx: 510,
        vy: 520,
        vmx: 51,
        vmy: 52,
      },
      {
        type: "plant",
        tMs: 10000,
        playerId: "P1",
        teamId: "T1",
        x: 500,
        y: 600,
        mx: 60,
        my: 70,
      },
      {
        type: "defuse_start",
        tMs: 13000,
        playerId: "P2",
        teamId: "T2",
        x: 500,
        y: 600,
        mx: 60,
        my: 70,
      },
      {
        type: "explode",
        tMs: 19000,
        playerId: "P1",
        teamId: "T1",
        x: 500,
        y: 600,
        mx: 60,
        my: 70,
      },
    ],
  };
}

describe("replay interpolation engine", () => {
  it("finds bracketing frames via binary search and clamps boundaries", () => {
    const r = makeReplay();
    expect(findBracketingFrames(r.frames, -9999)[0]?.tMs).toBe(-5000);
    expect(findBracketingFrames(r.frames, 99999)[1]?.tMs).toBe(20000);
    const [a, b] = findBracketingFrames(r.frames, 5000);
    expect([a?.tMs, b?.tMs]).toEqual([0, 10000]);
  });

  it("linearly interpolates alive players and freezes dead players at death coordinate", () => {
    const r = makeReplay();
    const mid = interpolateRoundAt(r, 5000);
    const p1Mid = mid.players.find((p) => p.id === "P1")!;
    expect(p1Mid.x).toBeCloseTo(300);
    expect(p1Mid.y).toBeCloseTo(400);
    expect(p1Mid.mx).toBeCloseTo(40);
    expect(p1Mid.my).toBeCloseTo(50);
    expect(p1Mid.alive).toBe(true);
    expect(mid.aliveCounts).toEqual({ attack: 1, defense: 1 });

    // After P2 dies at 9000ms, P2 stays frozen at kill victim position (510, 520) even if later frames move
    const afterDeath = interpolateRoundAt(r, 15000);
    const p2Dead = afterDeath.players.find((p) => p.id === "P2")!;
    expect(p2Dead.alive).toBe(false);
    expect(p2Dead.hp).toBe(0);
    expect(p2Dead.x).toBe(510);
    expect(p2Dead.y).toBe(520);
    expect(afterDeath.aliveCounts).toEqual({ attack: 1, defense: 0 });
  });

  it("activates cast pulse windows, highlight matching, kill tracers, and spike state transitions", () => {
    const r = makeReplay();

    const duringCast = interpolateRoundAt(r, 3500, { ability: "toxic-screen", agent: "viper", castMs: 3000 });
    expect(duringCast.activeCasts).toHaveLength(1);
    expect(duringCast.activeCasts[0].highlighted).toBe(true);
    expect(duringCast.spike.status).toBe("carried");
    expect(duringCast.spike.carrierId).toBe("P1");

    const afterCast = interpolateRoundAt(r, 6000);
    expect(afterCast.activeCasts).toHaveLength(0);

    const duringKill = interpolateRoundAt(r, 9500);
    expect(duringKill.activeKills).toHaveLength(1);
    expect(duringKill.activeKills[0].event.victimId).toBe("P2");

    const planted = interpolateRoundAt(r, 11000);
    expect(planted.spike.status).toBe("planted");
    expect(planted.spike.defusingBy).toBeNull();

    const defusing = interpolateRoundAt(r, 14000);
    expect(defusing.spike.status).toBe("planted");
    expect(defusing.spike.defusingBy).toBe("P2");

    const exploded = interpolateRoundAt(r, 19500);
    expect(exploded.spike.status).toBe("exploded");
  });

  it("computes lead-in seek targets without clamping buy-phase casts to zero", () => {
    expect(computeSeekForCast(12000)).toBe(10000);
    expect(computeSeekForCast(1000)).toBe(0);
    expect(computeSeekForCast(-3500, -10000)).toBe(-5500);
    expect(computeSeekForCast(-9500, -10000)).toBe(-10000);
    expect(formatReplayClock(-3500)).toBe("Buy -0:04");
    expect(formatReplayClock(61000)).toBe("1:01");
  });
});

describe("roundRefs deep-link preservation and offline replay loaders", () => {
  it("preserves seriesId, gameId, gameLabel, and clockMs through fromApi and groupRoundsByGame", () => {
    const p = fromApi({
      id: 1,
      ability: "toxic-screen",
      agent: "viper",
      abilityName: "Toxic Screen",
      agentName: "Viper",
      side: "attack",
      x: 4877,
      y: -48,
      mx: 45,
      my: 57,
      casts: 2,
      games: 1,
      rounds: 2,
      buyPhase: false,
      landing: "aim only",
      teamRounds: 12,
      leagueRate: 0.1,
      rounds_refs: [
        { series: "2877137", game: "game-abcd-1234", round: 9, clockMs: 41000 },
        { series: "2877137", game: "game-abcd-1234", round: 3, clockMs: -4000 },
      ],
    });
    expect(p.abilitySlug).toBe("toxic-screen");
    expect(p.agentSlug).toBe("viper");
    const grouped = groupRoundsByGame(p.roundRefs);
    expect(grouped).toHaveLength(1);
    expect(grouped[0].gameId).toBe("game-abcd-1234");
    expect(grouped[0].seriesId).toBe("2877137");
    expect(grouped[0].rounds.map((r) => [r.round, r.clockMs])).toEqual([
      [3, -4000],
      [9, 41000],
    ]);
  });

  it("returns labelled synthetic demo data when offline and preserves structured 404 when feed is absent", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new Error("offline")));
    const gRes = await loadGames({ map: "lotus" });
    expect(gRes.synthetic).toBe(true);
    expect(gRes.games.map((g) => g.gameId)).toContain(DEMO_GAME_ID);
    expect(gRes.games).toHaveLength(3);

    const dRes = await loadGameDetail(DEMO_GAME_ID);
    expect(dRes.synthetic).toBe(true);
    expect(dRes.detail?.players).toHaveLength(10);

    const rRes = await loadReplay(DEMO_SERIES_ID, DEMO_GAME_ID, 3);
    expect(rRes.synthetic).toBe(true);
    expect(rRes.replay?.players).toHaveLength(10);
    expect(getDemoReplay(3)?.synthetic).toBe(true);

    // Structured 404 from live API should NOT fall back to synthetic
    vi.stubGlobal("fetch", () =>
      Promise.resolve(
        new Response(JSON.stringify({ detail: { code: "feed_missing", message: "No local feed" } }), {
          status: 404,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );
    const missing = await loadReplay("2877137", "real-game-1", 1);
    expect(missing.synthetic).toBe(false);
    expect(missing.replay).toBeNull();
    expect(missing.unavailableCode).toBe("feed_missing");
    vi.unstubAllGlobals();
  });
});

describe("synthetic replay game and round are one pair", () => {
  it("serves exact synthetic pairs and nothing else, with no clamping or substitution", () => {
    expect(demoReplayProblem("demo-series-2", "demo-lotus-2", 22)).toBeNull();
    expect(getDemoReplay(22, "demo-lotus-2")?.gameId).toBe("demo-lotus-2");
    expect(getDemoReplay(1, "demo-lotus-3")?.seriesId).toBe("demo-series-3");
    for (const round of [0, 23, -1, 2.5, Number.NaN]) {
      expect(getDemoReplay(round, DEMO_GAME_ID)).toBeNull();
      expect(demoReplayProblem(DEMO_SERIES_ID, DEMO_GAME_ID, round)).toMatch(/rounds 1 to 22/);
    }
    expect(getDemoReplay(3, "demo-lotus-9")).toBeNull();
    expect(demoGameDetailFor("demo-lotus-9")).toBeNull();
    expect(demoGameDetailFor("2877137")).toBeNull();
    expect(demoGameDetailFor("demo-lotus-2")?.summary.gameId).toBe("demo-lotus-2");
    expect(demoReplayProblem("demo-series-1", "demo-lotus-2", 3)).toMatch(/does not belong/);
    expect(demoReplayProblem("2877137", "real-game", 3)).toMatch(/only has the synthetic example games/);
  });
});

describe("parseReplayLink", () => {
  const ok = (search: string, opts = {}) => {
    const link = parseReplayLink(search, opts);
    if (link.kind !== "ok") throw new Error(`expected ok, got ${link.kind}: ${link.kind === "invalid" ? link.reason : ""}`);
    return link.target;
  };
  const bad = (search: string, opts = {}) => {
    const link = parseReplayLink(search, opts);
    if (link.kind !== "invalid") throw new Error(`expected invalid, got ${link.kind}`);
    return link;
  };

  it("keeps a valid synthetic link and marks it as linked", () => {
    expect(ok("?tab=replay&series=demo-series-2&game=demo-lotus-2&round=22&t=-8000")).toEqual({
      seriesId: "demo-series-2", gameId: "demo-lotus-2", roundNo: 22, seekMs: -8000, linked: true,
    });
    expect(ok("?series=demo-series-1&game=demo-lotus-1").roundNo).toBe(1);
  });

  it("keeps a valid live link, including ids no demo knows", () => {
    expect(ok("?series=2877137&game=game-abcd-1234&round=9&t=41000")).toMatchObject({ seriesId: "2877137", gameId: "game-abcd-1234", roundNo: 9, seekMs: 41000 });
  });

  it("round-trips what the view writes", () => {
    const search = buildViewSearch({
      mode: "scout", tab: "replay", map: "lotus", side: "Attack", team: "",
      replay: { seriesId: "demo-series-3", gameId: "demo-lotus-3", roundNo: 12, seekMs: 6000 },
    });
    expect(ok(`?${search}`)).toMatchObject({ seriesId: "demo-series-3", gameId: "demo-lotus-3", roundNo: 12, seekMs: 6000 });
  });

  it("keeps the scouted cast highlight through a link, with identity only", () => {
    const target = replayTargetForRound(
      { seriesId: "demo-series-1", gameId: "demo-lotus-1", round: 4, clockMs: 6000 },
      { ability: "Cloud Burst", agent: "brimstone" },
    )!;
    const search = buildViewSearch({ mode: "scout", tab: "replay", map: "lotus", side: "Attack", team: "t1", replay: target });
    expect([...new URLSearchParams(search).keys()].sort()).toEqual(["ability", "agent", "cast", "game", "map", "mode", "round", "series", "side", "t", "tab", "team"]);
    expect(ok(`?${search}`)).toMatchObject({ highlightAbility: "cloud-burst", highlightAgent: "brimstone", highlightCastMs: 6000, seekMs: 4000, linked: true });
  });

  it("ignores a malformed highlight but still opens the replay", () => {
    const t = ok("?series=demo-series-1&game=demo-lotus-1&round=2&ability=%3Cscript%3E&agent=x&cast=9");
    expect(t).toMatchObject({ roundNo: 2 });
    expect(t.highlightAbility).toBeUndefined();
    const half = ok("?series=demo-series-1&game=demo-lotus-1&ability=smoke&agent=A%20B!&cast=1.5");
    expect(half).toMatchObject({ highlightAbility: "smoke", highlightAgent: null, highlightCastMs: null });
  });

  it("seeks a chain-end round to its clock without marking an agent or ability", () => {
    const target = replayTargetForRound(
      { seriesId: "s", gameId: "g", round: 7, clockMs: 12000, chainEnd: true },
      { ability: "smoke", agent: "omen" },
    )!;
    expect(target).toMatchObject({ seekMs: 10000, highlightAbility: null, highlightAgent: null, highlightCastMs: null });
    const search = buildViewSearch({ mode: "scout", tab: "replay", map: "lotus", side: "Attack", team: "", replay: target });
    expect(search).not.toMatch(/ability|agent|cast/);
    expect(replayTargetForRound({ round: 7 }, { ability: "smoke" })).toBeNull();
  });

  it("names the way out of an unopenable link", () => {
    const html = renderToStaticMarkup(
      createElement(ReplayLinkProblem, { reason: "x", example: null, loadingExample: false, onLeave: () => undefined, leaveLabel: "Back to the Audit" }),
    );
    expect(html).toContain("Back to the Audit");
  });

  it("is an ordinary visit when the link names no replay", () => {
    expect(parseReplayLink("").kind).toBe("none");
    expect(parseReplayLink("?mode=mirror&tab=replay&map=lotus").kind).toBe("none");
    expect(parseReplayLink("?series=&game=").kind).toBe("none");
  });

  it("rejects malformed rounds instead of repairing them", () => {
    for (const round of ["abc", "0", "-3", "2.5", "1e1", "", " ", "999999999", "23"]) {
      const link = bad(`?series=demo-series-1&game=demo-lotus-1&round=${round}`);
      expect(link.reason.length).toBeGreaterThan(0);
      expect(link.raw.game).toBe("demo-lotus-1");
    }
  });

  it("rejects a round that exists in no synthetic game rather than clamping it to 22", () => {
    expect(bad("?series=demo-series-1&game=demo-lotus-1&round=23").reason).toMatch(/rounds 1 to 22/);
    expect(bad("?series=demo-series-1&game=demo-lotus-1&round=99999").reason).toMatch(/rounds 1 to 22/);
    expect(DEMO_ROUND_COUNT).toBe(22);
  });

  it("rejects a game that is not paired with its series, and unknown or half-given games", () => {
    expect(bad("?series=demo-series-1&game=demo-lotus-2&round=3").reason).toMatch(/does not belong/);
    expect(bad("?series=demo-series-1&game=demo-lotus-9&round=3").reason).toMatch(/not one of the synthetic/);
    expect(bad("?series=2877137&game=demo-lotus-1&round=3").reason).toMatch(/does not belong/);
    expect(bad("?series=demo-series-1&game=2877137&round=3").reason).toMatch(/only has the synthetic example games/);
    expect(bad("?series=demo-series-1&round=3").reason).toMatch(/not both/);
    expect(bad("?game=demo-lotus-1&round=3").reason).toMatch(/not both/);
    expect(bad("?round=3").reason).toMatch(/not which game/);
  });

  it("rejects malformed or out-of-range times", () => {
    expect(bad("?series=demo-series-1&game=demo-lotus-1&round=3&t=soon").reason).toMatch(/not a time/);
    expect(bad("?series=demo-series-1&game=demo-lotus-1&round=3&t=Infinity").reason).toMatch(/not a time/);
    expect(bad("?series=demo-series-1&game=demo-lotus-1&round=3&t=99000").reason).toMatch(/outside it/);
    expect(bad("?series=2877137&game=g1&round=3&t=NaN").reason).toMatch(/not a time/);
  });

  it("keeps what was asked for so the unavailable state can show it", () => {
    expect(bad("?series=demo-series-1&game=demo-lotus-1&round=0&t=5").raw).toEqual({ series: "demo-series-1", game: "demo-lotus-1", round: "0", t: "5" });
  });

  it("in the demo build, ids that are not synthetic are unavailable", () => {
    expect(bad("?series=2877137&game=g1&round=3", { demoOnly: true }).reason).toMatch(/only has the synthetic example games/);
    expect(ok("?series=demo-series-1&game=demo-lotus-1&round=3", { demoOnly: true }).roundNo).toBe(3);
  });

  it("in the judges' build, leaves the synthetic pair check to the snapshot error", () => {
    expect(ok("?series=demo-series-1&game=demo-lotus-9&round=40", { judge: true }).roundNo).toBe(40);
    expect(bad("?series=demo-series-1&game=g1&round=abc", { judge: true }).reason).toMatch(/not a round number/);
  });
});

describe("replay loaders never swap or clamp", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("reports an impossible synthetic pair as unavailable instead of opening another game or round", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new Error("offline")));
    const badRound = await loadReplay("demo-series-1", "demo-lotus-1", 23);
    expect(badRound.replay).toBeNull();
    expect(badRound.unavailableCode).toBe("demo_replay_invalid");
    expect(badRound.unavailableMessage).toMatch(/rounds 1 to 22/);
    const mismatched = await loadReplay("demo-series-1", "demo-lotus-2", 3);
    expect(mismatched.replay).toBeNull();
    expect(mismatched.unavailableMessage).toMatch(/does not belong/);
    const unknown = await loadReplay("demo-series-1", "demo-lotus-9", 3);
    expect(unknown.replay).toBeNull();
    const good = await loadReplay("demo-series-2", "demo-lotus-2", 22);
    expect(good.replay?.roundNo).toBe(22);
    expect(good.replay?.gameId).toBe("demo-lotus-2");
  });

  it("does not show a synthetic game for a real id when no service answers", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new Error("offline")));
    const res = await loadReplay("2877137", "real-game-1", 3);
    expect(res.replay).toBeNull();
    expect(res.synthetic).toBe(false);
    expect(res.unavailableCode).toBe("replay_unreachable");
    expect((await loadGameDetail("real-game-1")).detail).toBeNull();
    expect((await loadGameDetail("demo-lotus-9")).detail).toBeNull();
    expect((await loadGameDetail("demo-lotus-2")).detail?.summary.gameId).toBe("demo-lotus-2");
  });

  it("in the demo build a real id is unavailable, not replaced by a synthetic round", async () => {
    vi.stubEnv("VITE_DEMO", "1");
    const res = await loadReplay("2877137", "real-game-1", 3);
    expect(res.replay).toBeNull();
    expect(res.unavailableCode).toBe("demo_replay_invalid");
  });

  it("keeps the judges' build refusing synthetic ids with a snapshot error", async () => {
    vi.stubEnv("VITE_JUDGE", "1");
    await expect(loadReplay("demo-series-1", "demo-lotus-1", 3)).rejects.toMatchObject({ failure: "demo-id" });
  });

  it("keeps serving a real replay from a live service", async () => {
    const live = { seriesId: "2877137", gameId: "g1", map: "lotus", roundNo: 9, frames: [], players: [], events: [] };
    vi.stubGlobal("fetch", () => Promise.resolve(new Response(JSON.stringify(live), { status: 200 })));
    const res = await loadReplay("2877137", "g1", 9);
    expect(res.synthetic).toBe(false);
    expect(res.replay?.roundNo).toBe(9);
  });
});

describe("unavailable replay link state", () => {
  const render = (example: { label: string; onChoose: () => void } | null, loading = false) =>
    renderToStaticMarkup(createElement(ReplayLinkProblem, { reason: 'The round "0" is not allowed.', example, loadingExample: loading, onLeave: () => undefined }));

  it("says what was wrong and offers an explicit route back to a valid example", () => {
    const html = render({ label: "Open the synthetic example (Game 1, round 3)", onChoose: () => undefined });
    expect(html).toContain('role="alert"');
    expect(html).toContain("This replay link can&#x27;t be opened");
    expect(html).toContain("The round &quot;0&quot; is not allowed.");
    expect(html).toContain("Nothing was opened in its place");
    expect(html).toContain(">Open the synthetic example (Game 1, round 3)</button>");
    expect(html).toContain(">Back to the Brief</button>");
  });

  it("still offers the way out when there is no example to open", () => {
    const html = render(null);
    expect(html).not.toContain("btn-primary");
    expect(html).toContain("No matches are available to open instead.");
    expect(html).toContain(">Back to the Brief</button>");
    expect(render(null, true)).toContain("Loading the match list...");
  });
});
