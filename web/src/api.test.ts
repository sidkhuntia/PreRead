import { describe, expect, it, vi } from "vitest";
import { fromApi, loadInterpret, loadMirror, loadPlacements, loadRadar, loadTeams, loadWindows } from "./api";

describe("fromApi", () => {
  it("maps an API placement to the UI shape with counts and readable clocks", () => {
    const base = {
      id: 1, ability: "toxic-screen", agent: "viper", side: "attack", x: 5288, y: 4160, mx: 40, my: 60, casts: 9, games: 3,
      rounds: 9, buyPhase: false, landing: "aim only", teamRounds: 20, leagueRate: 0.1,
      rounds_refs: [{ series: "s", game: "g0001", round: 4, clockMs: 61000 }, { series: "s", game: "g0001", round: 5, clockMs: -500 }],
    } as const;
    const p = fromApi({ ...base, rounds_refs: [...base.rounds_refs] });
    const laterCheck = {
      cohort: "peer" as const, benchmark: 0.25, benchmarkRounds: 80,
      laterInterval: [0.1, 0.6] as [number, number], earlierSample: { hits: 4, rounds: 10, games: 2 },
    };
    const benchmark = { hits: 2, rounds: 8, rate: 0.3, smoothed: true };
    const mapped = fromApi({ ...base, rounds_refs: [], laterCheck,
      sequence: { label: "Smoke then wall", hits: 3, rounds: 4, site: 1, benchmark } });
    expect(mapped.laterCheck).toEqual(laterCheck);
    expect(mapped.sequence?.benchmark).toEqual(benchmark);
    expect(p.laterCheck).toBeNull();
    expect(p.label).toBe("viper toxic screen");
    expect(p.gx).toBe(5288);
    expect(p.gy).toBe(4160);
    expect(fromApi({ ...base, rounds_refs: [...base.rounds_refs], agentName: "Viper", abilityName: "Toxic Screen" }).label).toBe("Viper Toxic Screen");
    expect(p.teamHits).toBe(9);
    expect(p.teamTrials).toBe(20);
    expect(p.roundRefs.map((r) => r.clock)).toEqual(["1:01", "Buy phase"]);
  });
});

describe("demo mode without the API", () => {
  it("falls back to labelled synthetic data for every view when the API is unreachable", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new Error("offline")));
    const scout = await loadPlacements("demo", "lotus", "attack");
    expect(scout.synthetic).toBe(true);
    expect(scout.placements.length).toBeGreaterThan(0);
    const win = await loadInterpret("lotus");
    expect(win.synthetic).toBe(true);
    expect(win.evidence?.length).toBeGreaterThan(0);
    const wins = await loadWindows("demo", "lotus");
    const radar = await loadRadar("demo", "lotus", "attack", wins[0].id, wins[1].id);
    expect(radar.synthetic).toBe(true);
    expect(new Set(radar.items.map((i) => i.status))).toEqual(new Set(["new", "dropped", "kept"]));
    expect((await loadMirror())[0].lowRate).toBe(false);
    expect((await loadTeams("lotus"))[0].name).toContain("Rivals Demo");
    vi.unstubAllGlobals();
  });
});

describe("optional evidence fields", () => {
  const base = {
    id: 1, ability: "haunt", agent: "fade", side: "attack", x: 1, y: 2, mx: 40, my: 60, casts: 9, games: 3,
    rounds: 9, buyPhase: false, landing: "aim only", teamRounds: 20, leagueRate: 0.1,
    rounds_refs: [{ series: "s", game: "g0001", round: 4, clockMs: 61000 }],
  } as const;
  const make = (extra: Record<string, unknown>) => fromApi({ ...base, rounds_refs: [...base.rounds_refs], ...extra } as never);

  it("keeps earlier sample size separate from games with a hit and the full-history rate", () => {
    const p = make({ earlier: { rounds: 5, teamRounds: 12, games: 2, sampleGames: 4, strictestRate: 0.22 }, unobservedRounds: 6 });
    expect(p.earlierSample).toEqual({ hits: 5, rounds: 12, games: 4 });
    expect(p.earlierBenchmark).toBe(0.22);
    expect(p.unobservedRounds).toBe(6);
    expect(make({}).earlierSample).toBeNull();
  });

  it("leaves the new fields empty when an older snapshot lacks them", () => {
    const p = make({});
    expect(p.peerRate).toBeNull();
    expect(p.eligibleRate).toBeNull();
    expect(p.heldOut).toBeNull();
    expect(p.sequence).toBeNull();
  });

  it("maps peerRate, eligibleRate, heldOut and sequence with round refs", () => {
    const p = make({
      peerRate: 0.12, eligibleRate: 0.5, heldOut: { hits: 3, rounds: 8, games: 1 },
      sequence: { label: "Haunt then A", hits: 5, rounds: 6, site: 3, teamRate: 0.83, validated: true,
        roundRefs: [{ series: "s", game: "g0002", round: 7, clockMs: -4000 }] },
    });
    expect(p.peerRate).toBe(0.12);
    expect(p.eligibleRate).toBe(0.5);
    expect(p.heldOut).toEqual({ hits: 3, rounds: 8, games: 1 });
    expect(p.sequence).toMatchObject({ label: "Haunt then A", hits: 5, rounds: 6, site: 3, teamRate: 0.83, validated: true });
    expect(p.sequence?.roundRefs[0]).toMatchObject({ gameId: "g0002", round: 7, clock: "Buy phase" });
  });

  it("accepts snake_case rounds_refs on the sequence and an array of sequences (best wins)", () => {
    const p = make({
      sequence: [
        { label: "weak", hits: 1, rounds: 5, site: 1, teamRate: 0.2, validated: false, rounds_refs: [] },
        { label: "strong", hits: 4, rounds: 5, site: 2, teamRate: 0.8, validated: true, rounds_refs: [{ series: "s", game: "g1", round: 2, clockMs: 5000 }] },
      ],
    });
    expect(p.sequence?.label).toBe("strong");
    expect(p.sequence?.roundRefs).toHaveLength(1);
  });

  it("drops impossible values instead of showing them", () => {
    const p = make({
      peerRate: 4, eligibleRate: -1, heldOut: { hits: 9, rounds: 3, games: 1 },
      sequence: { label: "bad", hits: 7, rounds: 3, site: 1, teamRate: 2, validated: true },
    });
    expect(p.peerRate).toBeNull();
    expect(p.eligibleRate).toBeNull();
    expect(p.heldOut).toBeNull();
    expect(p.sequence).toBeNull();
    expect(make({ sequence: { label: "x", hits: 1, rounds: 4, site: 1, teamRate: 7 } }).sequence?.teamRate).toBeNull();
  });
});


describe("backend verdicts and null rates pass through unchanged", () => {
  const base = {
    id: 1, ability: "haunt", agent: "fade", side: "attack", x: 1, y: 2, mx: 40, my: 60, casts: 9, games: 3,
    rounds: 9, buyPhase: false, landing: "aim only", teamRounds: 20, leagueRate: 0.1,
    rounds_refs: [{ series: "s", game: "g0001", round: 4, clockMs: 61000 }],
  } as const;
  const make = (extra: Record<string, unknown>) => fromApi({ ...base, rounds_refs: [...base.rounds_refs], ...extra } as never);
  const chain = { label: "A then B", hits: 5, rounds: 6, site: 3, teamRate: 0.3, members: [1, 4] };

  it("keeps a null league rate null instead of turning it into zero", () => {
    expect(make({ leagueRate: null }).leagueRate).toBeNull();
    expect(make({}).leagueRate).toBe(0.1);
  });

  it("repeated is true, false or null, and anything else is not checked", () => {
    expect(make({ repeated: true }).repeated).toBe(true);
    expect(make({ repeated: false }).repeated).toBe(false);
    expect(make({ repeated: null }).repeated).toBeNull();
    expect(make({}).repeated).toBeNull();
    expect(make({ repeated: "yes" }).repeated).toBeNull();
  });

  it("a chain verdict of null stays null and is never read as true or false", () => {
    expect(make({ sequence: { ...chain, validated: true } }).sequence?.validated).toBe(true);
    expect(make({ sequence: { ...chain, validated: false } }).sequence?.validated).toBe(false);
    expect(make({ sequence: { ...chain, validated: null } }).sequence?.validated).toBeNull();
    expect(make({ sequence: chain }).sequence?.validated).toBeNull();
  });

  it("keeps the chain's later support, members and adjusted p", () => {
    const s = make({ sequence: { ...chain, validated: false, adjustedP: 0.03, later: { hits: 1, rounds: 4, games: 1 } } }).sequence;
    expect(s?.later).toEqual({ hits: 1, rounds: 4, games: 1 });
    expect(s?.members).toEqual([1, 4]);
    expect(s?.adjustedP).toBe(0.03);
    const bare = make({ sequence: { ...chain, validated: null, later: null } }).sequence;
    expect(bare?.later).toBeNull();
    expect(bare?.adjustedP).toBeNull();
  });

  it("prefers a chain that held, then one not checked, then one that did not hold", () => {
    const p = make({
      sequence: [
        { ...chain, label: "failed", hits: 6, rounds: 6, validated: false },
        { ...chain, label: "unchecked", hits: 5, rounds: 6, validated: null },
        { ...chain, label: "held", hits: 3, rounds: 6, validated: true },
      ],
    });
    expect(p.sequence?.label).toBe("held");
  });

  it("keeps the rounds behind each baseline, with a missing one as null", () => {
    const p = make({ peerRate: null, baselineRounds: { league: 640, eligible: 410, peer: null } });
    expect(p.baselineRounds).toEqual({ league: 640, eligible: 410, peer: null });
    expect(make({}).baselineRounds).toBeNull();
    expect(make({ baselineRounds: { league: -3 } }).baselineRounds).toEqual({ league: null, eligible: null, peer: null });
  });
});
