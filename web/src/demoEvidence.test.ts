import { describe, expect, it } from "vitest";
import { demoCloud9Placements, demoInterpret, demoOpponentPlacements, demoPlacements, demoPlacementsFor, demoRadar, type Placement } from "./data";
import { auditRows } from "./brief";
import dataSource from "./data.ts?raw";
import roundsSource from "./demoRounds.ts?raw";
import {
  DEMO_EXAMPLE_ROUND,
  DEMO_GAME_ID,
  DEMO_REPLAY_MAX_MS,
  DEMO_REPLAY_MIN_MS,
  DEMO_ROUND_COUNT,
  DEMO_SERIES_ID,
  demoGameDetailFor,
  demoGames,
  demoReplayProblem,
  getDemoReplay,
  isDemoId,
} from "./demoReplay";
import { DEMO_C9_ID, DEMO_RIVALS_ID, DEMO_SITES, chainRounds, demoRoundOf, demoRounds, demoRoundsOfGame } from "./demoRounds";
import { clockLabel } from "./format";
import type { ReplayCastEvent, ReplayKillEvent, ReplaySpikeEvent, RoundReplay } from "./replay";

it("opens the synthetic Mirror on a repeated wall with no site claim", () => {
  const rows = auditRows(demoPlacementsFor("demo", "attack"));
  expect(rows.map(r => [r.placement.abilitySlug, r.repetition.check, r.chain])).toEqual([
    ["toxic-screen", "held", null], ["haunt", "not-held", null],
  ]);
});

it("backs each synthetic later count with unique rounds from the final game", () => {
  for (const p of demoPlacements) {
    if (!p.heldOut) continue;
    const refs = p.roundRefs.filter(r => r.gameId === "demo-lotus-3");
    expect(new Set(refs.map(r => r.round)).size, p.label).toBe(p.heldOut.hits);
    expect(p.teamTrials).toBe(p.heldOut.rounds * 3);
  }
});

it("links sequence examples only to rounds shared by every member", () => {
  for (const { sequence } of demoPlacements) {
    if (!sequence) continue;
    expect(sequence.roundRefs).toHaveLength(sequence.rounds);
    expect(sequence.roundRefs.filter(r => r.gameId === "demo-lotus-3")).toHaveLength(sequence.later!.rounds);
    for (const id of sequence.members) {
      const member = demoPlacements.find(p => p.id === id)!;
      for (const ref of sequence.roundRefs) {
        expect(member.roundRefs.some(r => r.gameId === ref.gameId && r.round === ref.round)).toBe(true);
      }
    }
  }
});

/** 95% Wilson range, recomputed here so the demo's stored range is checked and not trusted. */
const wilson = (h: number, n: number): [number, number] => {
  const z = 1.96, p = h / n, d = 1 + z * z / n;
  const c = (p + z * z / (2 * n)) / d, w = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
  return [c - w, c + w];
};

it("gives every synthetic setup with later rounds a later check that agrees with its stored verdict", () => {
  for (const p of demoPlacements) {
    if (!p.heldOut) {
      expect(p.laterCheck, p.label).toBeNull();
      continue;
    }
    const lc = p.laterCheck!;
    expect(lc, p.label).toBeTruthy();
    const rates = [p.leagueRate, p.eligibleRate, p.peerRate].filter((r): r is number => typeof r === "number");
    expect(lc.benchmark, p.label).toBe(Math.max(...rates));
    expect(lc.cohort, p.label).not.toBeNull();
    const [low, high] = wilson(p.heldOut.hits, p.heldOut.rounds);
    expect(lc.laterInterval![0]).toBeCloseTo(low, 10);
    expect(lc.laterInterval![1]).toBeCloseTo(high, 10);
    expect(p.repeated, p.label).toBe(low > lc.benchmark!);
    expect(lc.earlierSample).toEqual(p.earlierSample);
    expect(lc.benchmarkRounds, p.label).toBe(p.baselineRounds![lc.cohort!]);
  }
});

it("backs each synthetic chain benchmark with the smoothed earlier rate of its raw counts", () => {
  for (const { sequence } of demoPlacements) {
    if (!sequence) continue;
    const b = sequence.benchmark!;
    expect(b.smoothed).toBe(true);
    expect(b.rate).toBeCloseTo((b.hits + 1) / (b.rounds + 2), 12);
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// The round model. Everything below recomputes the answer from the replay events, an independent path from the model's
// own fields, so a count that drifts from the rounds it cites fails here.
// ---------------------------------------------------------------------------------------------------------------------

const games = [1, 2, 3].map((n) => `demo-lotus-${n}`);
const allReplays = games.flatMap((gameId) => Array.from({ length: 22 }, (_, i) => getDemoReplay(i + 1, gameId)!));
const replayOf = (gameId: string, round: number) => allReplays.find((r) => r.gameId === gameId && r.roundNo === round)!;
const castsOf = (rep: RoundReplay) => rep.events.filter((e): e is ReplayCastEvent => e.type === "cast");
const killsOf = (rep: RoundReplay) => rep.events.filter((e): e is ReplayKillEvent => e.type === "kill");
const plantOf = (rep: RoundReplay) => rep.events.find((e): e is ReplaySpikeEvent => e.type === "plant");
const siteIdOf = (e: ReplaySpikeEvent): number => Number(Object.entries(DEMO_SITES).find(([, s]) => s.x === e.x && s.y === e.y)?.[0] ?? 0);
const teamOf = (p: Placement) => (demoOpponentPlacements.includes(p) ? DEMO_RIVALS_ID : DEMO_C9_ID);
const gameNoOf = (gameId: string) => Number(gameId.slice(-1));
const key = (gameId: string | undefined, round: number) => `${gameId}#${round}`;

/** Planted rounds of one team's attack where every member was cast, in order, before the plant, read from replay events. */
function chainRoundsFromReplays(members: number[], team: string): RoundReplay[] {
  const specs = members.map((id) => demoPlacements.find((p) => p.id === id)!);
  return allReplays.filter((rep) => {
    const plant = plantOf(rep);
    if (!plant || rep.attackerId !== team) return false;
    let last = -Infinity;
    for (const s of specs) {
      const cast = castsOf(rep).find((c) => c.teamId === team && c.ability === s.abilitySlug && c.agent === s.agentSlug);
      if (!cast || cast.tMs <= last || cast.tMs >= plant.tMs) return false;
      last = cast.tMs;
    }
    return true;
  });
}

/** One-sided binomial tail and hypergeometric tail, recomputed here with exact combinatorics. */
const comb = (n: number, k: number): number => { let c = 1; for (let i = 1; i <= k; i++) c = c * (n - k + i) / i; return c; };
const binomTail = (h: number, n: number, p: number): number => Array.from({ length: n - h + 1 }, (_, i) => h + i).reduce((s, i) => s + comb(n, i) * p ** i * (1 - p) ** (n - i), 0);
const hyperTail = (h: number, n: number, bigK: number, bigN: number): number =>
  Array.from({ length: Math.min(n, bigK) - h + 1 }, (_, i) => h + i).reduce((s, i) => s + comb(bigK, i) * comb(bigN - bigK, n - i), 0) / comb(bigN, n);

describe("the round model", () => {
  it("has three games of 22 rounds with fixed halves, in order", () => {
    expect(demoRounds).toHaveLength(66);
    for (const n of [1, 2, 3]) {
      const rounds = demoRoundsOfGame(n);
      expect(rounds.map((r) => r.roundNo)).toEqual(Array.from({ length: 22 }, (_, i) => i + 1));
      for (const r of rounds) {
        expect(r.gameId).toBe(`demo-lotus-${n}`);
        expect(r.seriesId).toBe(`demo-series-${n}`);
        expect(r.attackerId).toBe(r.roundNo <= 12 ? DEMO_C9_ID : DEMO_RIVALS_ID);
        expect(r.defenderId).toBe(r.roundNo <= 12 ? DEMO_RIVALS_ID : DEMO_C9_ID);
        expect([r.attackerId, r.defenderId]).toContain(r.winnerId);
        expect(r.winnerSide).toBe(r.winnerId === r.attackerId ? "attack" : "defense");
      }
    }
    expect(demoGames).toHaveLength(3);
    for (const g of demoGames) expect(g.rounds).toBe(22);
  });

  it("makes every game score the tally of its round winners, and every game 22 rounds", () => {
    const expected: Record<string, [number, number]> = { "demo-lotus-1": [13, 9], "demo-lotus-2": [9, 13], "demo-lotus-3": [13, 9] };
    for (const g of demoGames) {
      const [c9, opp] = g.teams.map((t) => t.score);
      expect([c9, opp], g.gameId).toEqual(expected[g.gameId]);
      expect(c9 + opp, g.gameId).toBe(22);
      const detail = demoGameDetailFor(g.gameId)!;
      expect(detail.rounds.filter((r) => r.winnerId === DEMO_C9_ID)).toHaveLength(c9);
      expect(detail.rounds.filter((r) => r.winnerId === DEMO_RIVALS_ID)).toHaveLength(opp);
      expect(g.teams.map((t) => t.won)).toEqual([c9 > opp, opp > c9]);
      expect(g.teams.filter((t) => t.won)).toHaveLength(1);
    }
  });

  it("counts the score before a round by team, not by side, across the half", () => {
    for (const g of games) {
      const detail = demoGameDetailFor(g)!;
      for (const rep of allReplays.filter((r) => r.gameId === g)) {
        const before = detail.rounds.slice(0, rep.roundNo - 1);
        expect(rep.scoreBefore, `${g} round ${rep.roundNo}`).toEqual({
          attacker: before.filter((r) => r.winnerId === rep.attackerId).length,
          defender: before.filter((r) => r.winnerId === rep.defenderId).length,
        });
        expect(rep.scoreBefore.attacker + rep.scoreBefore.defender).toBe(rep.roundNo - 1);
      }
    }
    // Round 13 swaps sides: Cloud9 is the defender with its first-half wins, not the attacker with them.
    const r13 = replayOf("demo-lotus-1", 13);
    expect(r13.attackerId).toBe(DEMO_RIVALS_ID);
    expect(r13.scoreBefore).toEqual({ attacker: 5, defender: 7 });
  });

  it("keeps the plant, defuse and outcome flags in step with the replay events of every round", () => {
    for (const g of games) {
      const detail = demoGameDetailFor(g)!;
      for (const sum of detail.rounds) {
        const rep = replayOf(g, sum.roundNo);
        const label = `${g} round ${sum.roundNo}`;
        const plants = rep.events.filter((e) => e.type === "plant");
        const complete = rep.events.filter((e) => e.type === "defuse_complete");
        const model = demoRoundOf(g, sum.roundNo)!;
        expect(plants, label).toHaveLength(sum.planted ? 1 : 0);
        expect(complete, label).toHaveLength(sum.defused ? 1 : 0);
        expect(rep.events.filter((e) => e.type === "defuse_start"), label).toHaveLength(sum.defused ? 1 : 0);
        expect(sum.defused, label).toBe(sum.outcome === "defuse");
        if (sum.defused) {
          expect(sum.planted, label).toBe(true);
          expect(sum.winnerSide, label).toBe("defense");
        }
        // A defense win after a plant can only be a defuse; an attack win is never one.
        if (sum.planted && sum.winnerSide === "defense") expect(sum.outcome, label).toBe("defuse");
        if (sum.winnerSide === "attack") expect(sum.outcome, label).toBe("elimination");
        expect(sum.kills, label).toBe(killsOf(rep).length);
        expect(sum.casts, label).toBe(castsOf(rep).length);
        expect(sum.durationMs, label).toBe(model.endMs);
        expect(sum.durationMs, label).toBeLessThanOrEqual(DEMO_REPLAY_MAX_MS);
        expect(rep.winnerId, label).toBe(sum.winnerId);
        expect(rep.attackerId, label).toBe(sum.attackerId);
        const plant = plantOf(rep);
        if (plant) {
          expect(siteIdOf(plant), label).toBe(model.site);
          expect(plant.teamId, label).toBe(sum.attackerId);
          for (const e of rep.events) if (e.tMs > plant.tMs && e.type === "plant") throw new Error("two plants");
          expect(Math.max(...castsOf(rep).map((c) => c.tMs)), label).toBeLessThan(plant.tMs);
        } else {
          expect(model.site, label).toBeNull();
        }
      }
    }
  });

  it("plays each round out: the loser is wiped or the defuse lands, and the dead never act", () => {
    for (const rep of allReplays) {
      const label = `${rep.gameId} round ${rep.roundNo}`;
      const kills = killsOf(rep);
      const died = new Map(kills.map((k) => [k.victimId, k.tMs]));
      expect(died.size, label).toBe(kills.length);
      const winnerSide = rep.winnerId === rep.attackerId ? "attack" : "defense";
      const defenderDeaths = kills.filter((k) => k.victimTeamId === rep.defenderId).length;
      const attackerDeaths = kills.filter((k) => k.victimTeamId === rep.attackerId).length;
      if (winnerSide === "attack") expect(defenderDeaths, label).toBe(5);
      else if (plantOf(rep)) expect(rep.events.some((e) => e.type === "defuse_complete"), label).toBe(true);
      else expect(attackerDeaths, label).toBe(5);
      if (winnerSide === "attack") expect(attackerDeaths, label).toBeLessThan(5);
      for (const k of kills) {
        expect(k.killerTeamId, label).not.toBe(k.victimTeamId);
        expect(died.get(k.killerId) ?? Infinity, label).toBeGreaterThan(k.tMs);
      }
      for (const c of castsOf(rep)) expect(died.get(c.playerId) ?? Infinity, label).toBeGreaterThan(c.tMs);
      const plant = plantOf(rep);
      if (plant) expect(died.get(plant.playerId) ?? Infinity, label).toBeGreaterThan(plant.tMs);
      const defuse = rep.events.find((e) => e.type === "defuse_complete");
      if (defuse) {
        const start = rep.events.find((e) => e.type === "defuse_start")!;
        expect(start.tMs).toBeGreaterThan(plant!.tMs);
        expect(defuse.tMs - start.tMs).toBe(7000);
        expect(died.get((defuse as ReplaySpikeEvent).playerId), label).toBeUndefined();
        expect(Math.max(...kills.map((k) => k.tMs)), label).toBeLessThan(start.tMs);
      }
      // Frame alive flags are exactly what the kill events say.
      for (const f of rep.frames) {
        for (const p of f.players) expect(p.alive, `${label} ${p.id} @${f.tMs}`).toBe((died.get(p.id) ?? Infinity) > f.tMs);
      }
      // A spike carrier is on the attack, holds it only before the plant, and the plant site has the planter.
      for (const f of rep.frames) {
        const carriers = f.players.filter((p) => p.hasSpike);
        for (const c of carriers) expect(rep.players.find((m) => m.id === c.id)!.side, label).toBe("attack");
        if (plant && f.tMs >= plant.tMs) expect(carriers, label).toHaveLength(0);
        const planter = f.players.find((p) => p.id === plant?.playerId);
        if (plant && planter && f.tMs >= plant.tMs) expect([planter.x, planter.y], label).toEqual([plant.x, plant.y]);
      }
    }
  });

  it("fixes Rivals Game 3 round 16: a plant on A that ends in an elimination, in the chain's rounds but not on its site", () => {
    const sum = demoGameDetailFor("demo-lotus-3")!.rounds[15];
    expect(sum).toMatchObject({ roundNo: 16, attackerId: DEMO_RIVALS_ID, winnerId: DEMO_RIVALS_ID, planted: true, defused: false, outcome: "elimination" });
    const rep = replayOf("demo-lotus-3", 16);
    expect(siteIdOf(plantOf(rep)!)).toBe(3);
    expect(killsOf(rep).filter((k) => k.victimTeamId === DEMO_C9_ID)).toHaveLength(5);
    const chain = demoOpponentPlacements[0].sequence!;
    expect(chain.roundRefs.some((r) => r.gameId === "demo-lotus-3" && r.round === 16)).toBe(true);
    expect(demoRoundOf("demo-lotus-3", 16)!.site).not.toBe(chain.site);
  });
});

describe("placements cite exactly the rounds where they were cast", () => {
  it("has a cast event in every cited round and none in any other round, for every placement and all 66 rounds", () => {
    for (const p of demoPlacements) {
      const team = teamOf(p);
      const cited = new Set(p.roundRefs.map((r) => key(r.gameId, r.round)));
      expect(cited.size, p.label).toBe(p.roundRefs.length);
      for (const rep of allReplays) {
        const casts = castsOf(rep).filter((c) => c.teamId === team && c.ability === p.abilitySlug && c.agent === p.agentSlug);
        const label = `${p.label} (${team}) ${rep.gameId} round ${rep.roundNo}`;
        expect(casts.length > 0, label).toBe(cited.has(key(rep.gameId, rep.roundNo)));
        expect(casts.length, label).toBeLessThanOrEqual(1);
        for (const c of casts) {
          // The cast is on the placement's side, by a player of that agent, from the placement's spot, at the cited clock.
          expect(rep.attackerId === team ? "Attack" : "Defense", label).toBe(p.side);
          expect(rep.players.find((m) => m.id === c.playerId)).toMatchObject({ teamId: team, agent: p.agentSlug });
          expect([c.x, c.y, c.mx, c.my], label).toEqual([p.gx, p.gy, p.x, p.y]);
          const ref = p.roundRefs.find((r) => r.gameId === rep.gameId && r.round === rep.roundNo)!;
          expect(ref.clockMs, label).toBe(c.tMs);
          expect(ref.clock, label).toBe(clockLabel(c.tMs));
          expect(ref.seriesId, label).toBe(rep.seriesId);
        }
      }
    }
  });

  it("keeps Fade's Haunt inside its nine cited Cloud9 attack rounds", () => {
    const haunt = demoCloud9Placements.find((p) => p.abilitySlug === "haunt")!;
    const cited = haunt.roundRefs.map((r) => [r.gameId, r.round]);
    expect(cited).toEqual([
      ["demo-lotus-1", 2], ["demo-lotus-1", 5], ["demo-lotus-1", 8], ["demo-lotus-1", 11],
      ["demo-lotus-2", 3], ["demo-lotus-2", 6], ["demo-lotus-2", 9], ["demo-lotus-2", 12], ["demo-lotus-3", 1],
    ]);
    const anyFade = allReplays.flatMap((rep) => castsOf(rep).filter((c) => c.agent === "fade" || c.ability === "haunt").map((c) => key(rep.gameId, rep.roundNo)));
    expect(anyFade.sort()).toEqual(cited.map(([g, r]) => key(g as string, r as number)).sort());
    // Round 3 of the first game is the walkthrough round and has no Haunt; neither does any Rivals-attack round.
    expect(castsOf(replayOf("demo-lotus-1", 3)).map((c) => c.ability)).not.toContain("haunt");
    for (const rep of allReplays.filter((r) => r.attackerId === DEMO_RIVALS_ID)) expect(castsOf(rep).map((c) => c.ability), `${rep.gameId} ${rep.roundNo}`).not.toContain("haunt");
  });

  it("derives counts and team rounds from the rounds, including the two Mirror headline numbers", () => {
    for (const p of demoPlacements) {
      const team = teamOf(p);
      const played = allReplays.filter((r) => (p.side === "Attack" ? r.attackerId : r.defenderId) === team).length;
      expect(p.teamTrials, p.label).toBe(played);
      expect(p.casts, p.label).toBe(p.roundRefs.length);
      expect(p.rounds, p.label).toBe(p.roundRefs.length);
      expect(p.teamHits, p.label).toBe(p.roundRefs.length);
      expect(p.games, p.label).toBe(new Set(p.roundRefs.map((r) => r.gameId)).size);
      expect(p.interval, p.label).toEqual(wilson(p.teamHits, p.teamTrials));
      for (const ref of p.roundRefs) expect(ref.game).toBe(`Game ${gameNoOf(ref.gameId!)}`);
      if (p.heldOut) {
        const playedLater = allReplays.filter((r) => r.gameId === "demo-lotus-3" && (p.side === "Attack" ? r.attackerId : r.defenderId) === team).length;
        expect(p.heldOut.rounds, p.label).toBe(playedLater);
        expect(p.earlierSample, p.label).toEqual({ hits: p.roundRefs.filter((r) => r.gameId !== "demo-lotus-3").length, rounds: p.teamTrials - playedLater, games: 2 });
      }
    }
    const viper = demoCloud9Placements.find((p) => p.abilitySlug === "toxic-screen")!;
    expect([viper.teamHits, viper.teamTrials, viper.heldOut]).toEqual([18, 36, { hits: 6, rounds: 12, games: 1 }]);
    const fade = demoCloud9Placements.find((p) => p.abilitySlug === "haunt")!;
    expect([fade.teamHits, fade.teamTrials, fade.heldOut]).toEqual([9, 36, { hits: 1, rounds: 12, games: 1 }]);
    const rivalsToxic = demoOpponentPlacements[0];
    expect([rivalsToxic.teamHits, rivalsToxic.teamTrials, rivalsToxic.heldOut]).toEqual([12, 30, { hits: 6, rounds: 10, games: 1 }]);
  });

  it("only leaves the later check unrun for setups that were flagged so", () => {
    const unchecked = demoPlacements.filter((p) => !p.heldOut).map((p) => p.label + p.side);
    expect(unchecked).toEqual(["Viper Snake BiteDefense", "Omen Dark CoverAttack", "Viper Snake BiteDefense"]);
    for (const p of demoPlacements.filter((x) => !x.heldOut)) expect([p.repeated, p.laterCheck, p.earlierSample]).toEqual([null, null, null]);
  });

  it("ties the opening example to a round that exists and shows what it says", () => {
    expect(DEMO_EXAMPLE_ROUND).toBe(3);
    expect(demoReplayProblem(DEMO_SERIES_ID, DEMO_GAME_ID, DEMO_EXAMPLE_ROUND)).toBeNull();
    const rep = replayOf(DEMO_GAME_ID, DEMO_EXAMPLE_ROUND);
    const viper = demoCloud9Placements.find((p) => p.abilitySlug === "toxic-screen")!;
    expect(rep.attackerId).toBe(DEMO_C9_ID);
    expect(viper.roundRefs).toContainEqual(expect.objectContaining({ gameId: DEMO_GAME_ID, round: 3, clockMs: 6000, clock: "0:06" }));
    expect(castsOf(rep).map((c) => c.ability)).toEqual(["toxic-screen"]);
    expect(rep.scoreBefore).toEqual({ attacker: 2, defender: 0 });
    expect(siteIdOf(plantOf(rep)!)).toBe(2);
    expect(rep.winnerId).toBe(DEMO_C9_ID);
  });
});

describe("cast chains are read from the rounds", () => {
  const chained = demoPlacements.filter((p) => p.sequence);
  const chains = [...new Map(chained.map((p) => [p.sequence!.label, p.sequence!])).values()];

  it("has the two Rivals chains, attached to their members, and none in the Mirror", () => {
    expect(chains.map((c) => [c.label, c.members, c.site])).toEqual([
      ["Dark Cover then Toxic Screen", [5, 1], 2],
      ["Toxic Screen then Recon Bolt", [1, 4], 2],
    ]);
    expect(chained.map((p) => p.id).sort((a, b) => a - b)).toEqual([1, 4, 5]);
    expect(demoCloud9Placements.some((p) => p.sequence)).toBe(false);
    for (const c of chains) {
      expect(c.label).toBe(c.members.map((id) => demoPlacements.find((p) => p.id === id)!.ability).join(" then "));
    }
    // Each placement carries one chain: Toxic Screen the first, Recon Bolt the second, Dark Cover the first.
    expect(Object.fromEntries(chained.map((p) => [p.id, p.sequence!.label]))).toEqual({
      1: "Dark Cover then Toxic Screen", 4: "Toxic Screen then Recon Bolt", 5: "Dark Cover then Toxic Screen",
    });
    for (const p of chained) expect(p.sequence!.members).toContain(p.id);
  });

  it("counts a chain only where its members were cast in order before the plant, and checks every round of the chain", () => {
    for (const c of chains) {
      const found = chainRoundsFromReplays(c.members, DEMO_RIVALS_ID);
      expect(c.roundRefs.map((r) => key(r.gameId, r.round)), c.label).toEqual(found.map((r) => key(r.gameId, r.roundNo)));
      expect(c.rounds, c.label).toBe(found.length);
      for (const rep of found) {
        const casts = c.members.map((id) => castsOf(rep).find((x) => x.ability === demoPlacements.find((p) => p.id === id)!.abilitySlug && x.teamId === DEMO_RIVALS_ID)!);
        expect(casts.map((x) => x.tMs), `${c.label} ${rep.gameId} ${rep.roundNo}`).toEqual([...casts.map((x) => x.tMs)].sort((a, b) => a - b));
        expect(casts[casts.length - 1].tMs).toBeLessThan(plantOf(rep)!.tMs);
      }
      const clock = demoPlacements.find((p) => p.id === c.members[c.members.length - 1])!.roundRefs[0].clockMs;
      for (const r of c.roundRefs) expect(r.clockMs, c.label).toBe(clock);
      for (const id of c.members) {
        const member = demoPlacements.find((p) => p.id === id)!;
        for (const r of c.roundRefs) expect(member.roundRefs.some((m) => m.gameId === r.gameId && m.round === r.round), `${c.label} member ${id}`).toBe(true);
        expect(member.roundRefs.length).toBeGreaterThanOrEqual(c.rounds);
      }
    }
  });

  it("derives sites, hits, the team's plant share and the later split from the plant events", () => {
    const planted = allReplays.filter((r) => r.attackerId === DEMO_RIVALS_ID && plantOf(r));
    expect(planted).toHaveLength(30);
    for (const c of chains) {
      const found = chainRoundsFromReplays(c.members, DEMO_RIVALS_ID);
      const onSite = (r: RoundReplay) => siteIdOf(plantOf(r)!) === c.site;
      expect(c.hits, c.label).toBe(found.filter(onSite).length);
      expect(c.teamRate, c.label).toBeCloseTo(planted.filter(onSite).length / planted.length, 12);
      const later = found.filter((r) => r.gameId === "demo-lotus-3");
      expect(c.later, c.label).toEqual({ hits: later.filter(onSite).length, rounds: later.length, games: 1 });
      expect(c.roundRefs.filter((r) => r.gameId === "demo-lotus-3")).toHaveLength(c.later!.rounds);
      // The chain's rounds never include a plant on another site counted as a hit, and each ref is a planted round.
      for (const ref of c.roundRefs) expect(plantOf(replayOf(ref.gameId!, ref.round)), `${c.label} ${ref.gameId} ${ref.round}`).toBeDefined();
    }
    const [first, second] = chains;
    expect([first.hits, first.rounds, first.later]).toEqual([10, 12, { hits: 5, rounds: 6, games: 1 }]);
    expect([second.hits, second.rounds, second.later]).toEqual([7, 9, { hits: 2, rounds: 3, games: 1 }]);
    expect(first.teamRate).toBeCloseTo(0.4, 12);
    expect(second.teamRate).toBeCloseTo(0.4, 12);
  });

  it("tests the later games against the earlier planted rounds without the chain, and the verdicts follow", () => {
    for (const c of chains) {
      const found = chainRoundsFromReplays(c.members, DEMO_RIVALS_ID);
      const foundKeys = new Set(found.map((r) => key(r.gameId, r.roundNo)));
      const rest = allReplays.filter((r) => r.attackerId === DEMO_RIVALS_ID && plantOf(r) && r.gameId !== "demo-lotus-3" && !foundKeys.has(key(r.gameId, r.roundNo)));
      const restHits = rest.filter((r) => siteIdOf(plantOf(r)!) === c.site).length;
      expect(c.benchmark, c.label).toEqual({ rate: (restHits + 1) / (rest.length + 2), hits: restHits, rounds: rest.length, smoothed: true });
      const p0 = c.benchmark!.rate!;
      const l = c.later!;
      expect(l.rounds).toBeGreaterThanOrEqual(3);
      expect(c.validated, c.label).toBe(binomTail(l.hits, l.rounds, p0) <= 0.05 && l.hits / l.rounds > p0);
      // The earlier games alone make it a candidate worth validating: enough hits, a lift, and a small unadjusted exact p-value.
      const earlier = found.filter((r) => r.gameId !== "demo-lotus-3");
      const earlierHits = earlier.filter((r) => siteIdOf(plantOf(r)!) === c.site).length;
      const earlierPlanted = allReplays.filter((r) => r.attackerId === DEMO_RIVALS_ID && plantOf(r) && r.gameId !== "demo-lotus-3");
      const earlierSite = earlierPlanted.filter((r) => siteIdOf(plantOf(r)!) === c.site).length;
      expect(earlierHits).toBeGreaterThanOrEqual(3);
      expect(earlierHits / earlier.length - restHits / rest.length).toBeGreaterThanOrEqual(0.15);
      const exact = hyperTail(earlierHits, earlier.length, earlierSite, earlierPlanted.length);
      expect(exact, c.label).toBeLessThanOrEqual(0.05);
      expect(c.adjustedP, c.label).toBeNull();
    }
    expect(chains.map((c) => c.validated)).toEqual([true, false]);
  });

  it("does not count a chain in the wrong order, after the plant, with a missing member, or in an unplanted round", () => {
    const [coverThenToxic] = chains;
    const right = chainRounds([5, 1]);
    expect(right).toHaveLength(coverThenToxic.rounds);
    // Wrong order: Toxic Screen is cast after Dark Cover, never before it.
    expect(chainRounds([1, 5])).toEqual([]);
    expect(chainRounds([4, 1])).toEqual([]);
    expect(chainRounds([1, 4, 5])).toEqual([]);
    // The Cloud9 members are on the other team, so a Rivals chain does not match Cloud9's attack rounds.
    expect(chainRounds([13, 12]).every((r) => r.attackerId === DEMO_C9_ID)).toBe(true);
    expect(chainRounds([12, 13])).toEqual([]);
    const sample = right[0];
    expect(chainRounds([5, 1], [{ ...sample, plantMs: 5000 }])).toEqual([]); // plant before Toxic Screen
    expect(chainRounds([5, 1], [{ ...sample, plantMs: 6000 }])).toEqual([]); // plant at the same moment is not "before"
    expect(chainRounds([5, 1], [{ ...sample, planted: false, plantMs: null, site: null }])).toEqual([]);
    expect(chainRounds([5, 1], [{ ...sample, casts: sample.casts.filter((c) => c.placementId !== 5) }])).toEqual([]);
    expect(chainRounds([5, 1], [{ ...sample, casts: sample.casts.map((c) => (c.placementId === 5 ? { ...c, tMs: 7000 } : c)) }])).toEqual([]);
    expect(chainRounds([5, 1], [sample])).toHaveLength(1);
    // Rounds with Toxic Screen alone are in the habit, not the chain.
    const toxicOnly = demoRounds.filter((r) => r.attackerId === DEMO_C9_ID && r.casts.some((c) => c.placementId === 12));
    expect(toxicOnly.length).toBeGreaterThan(0);
    expect(chainRounds([5, 1], toxicOnly)).toEqual([]);
  });

  it("keeps the failed chain's reviewed rounds separate from the passed chain", () => {
    const [passed, failed] = chains;
    expect(passed.validated).toBe(true);
    expect(failed.validated).toBe(false);
    expect(failed.later!.rounds).toBeLessThan(passed.later!.rounds);
    expect(new Set(failed.roundRefs.map((r) => key(r.gameId, r.round))).size).toBe(failed.rounds);
    const inPassed = new Set(passed.roundRefs.map((r) => key(r.gameId, r.round)));
    // Every Toxic Screen then Recon Bolt round also has Dark Cover, so its rounds sit inside the passed chain's.
    for (const r of failed.roundRefs) expect(inPassed.has(key(r.gameId, r.round))).toBe(true);
  });
});

describe("every other screen reads the same rounds", () => {
  it("backs the scoreboard with the replay events of its game", () => {
    for (const g of games) {
      const detail = demoGameDetailFor(g)!;
      const reps = allReplays.filter((r) => r.gameId === g);
      expect(detail.players).toHaveLength(10);
      for (const p of detail.players) {
        expect(p.kills, `${g} ${p.name}`).toBe(reps.flatMap(killsOf).filter((k) => k.killerId === p.playerId).length);
        expect(p.deaths, `${g} ${p.name}`).toBe(reps.flatMap(killsOf).filter((k) => k.victimId === p.playerId).length);
        expect(p.casts, `${g} ${p.name}`).toBe(reps.flatMap(castsOf).filter((c) => c.playerId === p.playerId).length);
        expect(p.firstKills, `${g} ${p.name}`).toBe(reps.filter((r) => killsOf(r)[0]?.killerId === p.playerId).length);
      }
      expect(detail.players.reduce((s, p) => s + p.kills, 0)).toBe(detail.players.reduce((s, p) => s + p.deaths, 0));
      expect(detail.players.reduce((s, p) => s + p.firstKills, 0)).toBe(22);
      expect(detail.players.reduce((s, p) => s + p.kills, 0)).toBe(detail.rounds.reduce((s, r) => s + r.kills, 0));
      expect(detail.players.reduce((s, p) => s + p.casts, 0)).toBe(detail.rounds.reduce((s, r) => s + r.casts, 0));
      expect(detail.summary.teams.map((t) => t.score)).toEqual([
        detail.rounds.filter((r) => r.winnerId === DEMO_C9_ID).length, detail.rounds.filter((r) => r.winnerId === DEMO_RIVALS_ID).length,
      ]);
    }
  });

  it("lines up the pre-site window and the radar with the Rivals placements", () => {
    const byAbility = (slug: string) => demoOpponentPlacements.find((p) => p.abilitySlug === slug)!;
    for (const e of demoInterpret.evidence ?? []) {
      const p = byAbility(e.ability);
      expect(e.team, e.ability).toEqual({ teamRounds: p.teamTrials, teamWith: p.teamHits, teamRate: p.teamHits / p.teamTrials, interval: p.interval, thin: false, games: p.games });
    }
    expect((demoInterpret.sites ?? []).map(({ site, x, y, mx, my }) => [site, x, y, mx, my])).toEqual(
      ([1, 2, 3] as const).map((s) => [s, DEMO_SITES[s].x, DEMO_SITES[s].y, DEMO_SITES[s].mx, DEMO_SITES[s].my]),
    );
    for (const item of demoRadar.items.filter((i) => i.cur.rounds > 0)) expect(item.cur.rounds, item.ability).toBe(byAbility(item.ability).rounds);
  });

  it("has the round model free of imports, so data and replay can both use it without a cycle", () => {
    const src = roundsSource;
    expect(src.match(/^\s*(import|export)\b[^;]*\bfrom\s+["'][^"']+["']/gm) ?? []).toEqual([]);
    expect(src).not.toMatch(/require\(|import\(/);
    expect(dataSource).not.toMatch(/from "\.\/demoReplay"/);
  });

  it("keeps the replay module's public names", () => {
    expect([DEMO_SERIES_ID, DEMO_GAME_ID, DEMO_C9_ID, DEMO_RIVALS_ID, DEMO_ROUND_COUNT, DEMO_REPLAY_MIN_MS, DEMO_REPLAY_MAX_MS, DEMO_EXAMPLE_ROUND]).toEqual([
      "demo-series-1", "demo-lotus-1", "demo", "demo-opp", 22, -8000, 38000, 3,
    ]);
    expect(isDemoId("demo-lotus-2")).toBe(true);
    expect(isDemoId("2877137")).toBe(false);
    expect(demoGames.map((g) => g.gameId)).toEqual(["demo-lotus-3", "demo-lotus-2", "demo-lotus-1"]);
  });
});
