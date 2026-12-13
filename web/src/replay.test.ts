import { describe, expect, it, vi } from "vitest";
import { groupRoundsByGame } from "./aim";
import { fromApi, loadGameDetail, loadGames, loadReplay } from "./api";
import { DEMO_GAME_ID, DEMO_SERIES_ID, getDemoReplay } from "./demoReplay";
import {
  computeSeekForCast,
  findBracketingFrames,
  formatReplayClock,
  interpolateRoundAt,
  type RoundReplay,
} from "./replay";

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
    expect(getDemoReplay(3).synthetic).toBe(true);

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
