import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { chainOf } from "./brief";
import {
  CHAIN_ASSOCIATION_NOTE, COMPARISON_SCOPE, NO_DESTINATION_NOTE, benchmarkPhrase, chainBenchmarkLine, chainLimitedLine, chainReviewQuestion, comparisonGroups,
  comparisonScope, copyText, earlierDefinitionLine, everyoneLine, explainer, groupCount, hitsOf, keptDoingLine, laterBenchmarkOf, laterLine,
  laterOf, laterRangeLine, laterRangeOf, laterVerdictLine, primaryComparison, refsLine, scoutingNote, smallSampleNote, standoutLine,
} from "./briefNote";
import { BriefTab } from "./components/BriefTab";
import { AuditTab } from "./components/AuditTab";
import { ChainSummary, FindingEvidence } from "./components/FindingEvidence";
import { FindingStory } from "./components/FindingStory";
import { demoOpponentPlacements, type LaterCheck, type Placement, type RoundRef, type SequenceEvidence } from "./data";

const ref = (gameId: string, round: number): RoundRef => ({ game: gameId, gameLabel: `Game ${gameId.slice(1)}`, gameId, seriesId: "sid-private", round, clock: "0:06", clockMs: 6000 });

/** The recorded Lotus example's later check: the highest earlier benchmark is 20% from 220 comparable-team rounds. */
const check = (over: Partial<LaterCheck> = {}): LaterCheck => ({
  benchmark: 0.2, cohort: "peer", benchmarkRounds: 220, laterInterval: [0.299, 0.701], earlierSample: { hits: 32, rounds: 56, games: 5 }, ...over,
});

/** Synthetic stand-in shaped like the recorded Lotus example: 42 of 76, 149 of 3,201, 10 of 20 in 2 later games. */
function wall(over: Partial<Placement> = {}): Placement {
  return {
    id: 1, label: "Viper Toxic Screen", agent: "Viper", ability: "Toxic Screen", agentSlug: "viper", abilitySlug: "toxic-screen",
    side: "Attack", x: 45, y: 57, aim: [0.85, -0.45, 0.04], casts: 60, games: 7, rounds: 42, buyPhase: false, landing: "aim only",
    teamHits: 42, teamTrials: 76, leagueRate: 0.03, eligibleRate: 149 / 3201, peerRate: 0,
    baselineRounds: { league: 9000, eligible: 3201, peer: 33 }, interval: [0.44, 0.65], distinctive: true, leadSeconds: null, visibleFrom: null,
    heldOut: { hits: 10, rounds: 20, games: 2 }, repeated: true, place: "B main wall", roundRefs: [ref("g1", 1), ref("g2", 2)], ...over,
  };
}

const seq = (over: Partial<SequenceEvidence> = {}): SequenceEvidence => ({
  label: "Dark Cover then Toxic Screen", hits: 10, rounds: 12, site: 2, teamRate: 0.4, validated: true, adjustedP: 0.01,
  later: { hits: 3, rounds: 4, games: 1 }, members: [1, 2], roundRefs: [], ...over,
});
const benchmark = { rate: 5 / 18, hits: 4, rounds: 16, smoothed: true };

const dash = String.fromCharCode(8212);
const base = { teamName: "Cloud9 GC", map: "lotus", side: "Attack" as const };

describe("scouting note", () => {
  it("writes the worked example from the displayed evidence", () => {
    const note = scoutingNote({ ...base, placement: wall({ laterCheck: check(), roundRefs: [] }), synthetic: false });
    expect(note).toBe(
      "Cloud9 GC, Lotus, attack. Review Viper's repeated Toxic Screen wall setup from the same position and aim (near B main wall). " +
        "Over its full history it appeared in 42 of 76 rounds across 7 games. " +
        "Other teams playing Viper used it in 149 of 3,201 rounds. This full-history comparison is descriptive. " +
        "Later check: the setup is defined from earlier team games and counted again in Cloud9 GC's last 2 games, where it appeared in 10 of 20 rounds (95% range 29.9% to 70.1%). " +
        "The lower 95% bound is above the highest other-team rate: 20% for comparable teams in the same competitions (44 of 220 rounds), so it cleared the comparison again. " +
        "Other-team rates use all available games, including later dates. " +
        "Only 2 later games, so treat this as limited evidence. " +
        "The data shows aim only. No link to a particular attack destination was established.",
    );
  });

  it("keeps the full-history comparison apart from the later benchmark, and names both groups", () => {
    const note = scoutingNote({ ...base, placement: wall({ laterCheck: check({ cohort: "eligible", benchmark: 149 / 3201, benchmarkRounds: 3201 }) }) });
    expect(note).toContain("Other teams playing Viper used it in 149 of 3,201 rounds. This full-history comparison is descriptive.");
    expect(note).toContain("the highest other-team rate: 4.7% for other teams that had this agent (149 of 3,201 rounds)");
    expect(scoutingNote({ ...base, placement: wall({ laterCheck: check({ cohort: "league", benchmark: 0.03, benchmarkRounds: 9000 }) }) }))
      .toContain("3% for all other teams, any agent (270 of 9,000 rounds)");
  });

  it("says the low end was not above the benchmark when the setup did not clear it", () => {
    const note = scoutingNote({ ...base, placement: wall({ repeated: false, laterCheck: check({ benchmark: 0.5, benchmarkRounds: 100, cohort: "peer" }) }) });
    expect(note).toContain("The lower 95% bound is not above the highest other-team rate: 50% for comparable teams in the same competitions (50 of 100 rounds), so it did not clear the comparison again.");
  });

  it("contains only aggregate text: no coordinates, ids, round lists, links or em dashes", () => {
    const p = wall({ gx: 4877, gy: -48 });
    const note = scoutingNote({ ...base, placement: p, synthetic: false });
    expect(note).not.toContain(dash);
    expect(note).not.toMatch(/https?:|www\.|4877|-48|\bg1\b|sid-private|0\.85/);
    expect(note).not.toContain("\n");
  });

  it("labels synthetic data, from the flag or the team name", () => {
    expect(scoutingNote({ ...base, placement: wall(), synthetic: true }).startsWith("Synthetic demo data, not real match results. Cloud9 GC")).toBe(true);
    expect(scoutingNote({ ...base, teamName: "Cloud9 Demo (synthetic)", placement: wall() })).toContain("Synthetic demo data");
    expect(scoutingNote({ ...base, placement: wall() })).not.toContain("Synthetic");
  });

  it("says a comparison or later check is missing instead of writing zero", () => {
    const none = scoutingNote({ ...base, placement: wall({ leagueRate: null, eligibleRate: null, peerRate: null, baselineRounds: null, heldOut: null, repeated: null }) });
    expect(none).toContain("No comparison with other teams was available.");
    expect(none).toContain("Later games could not be checked for this setup.");
    expect(none).not.toMatch(/\b0 of\b|\b0%/);
  });

  it("separates cleared, did not clear and too thin to check", () => {
    expect(scoutingNote({ ...base, placement: wall({ repeated: false }) })).toContain("It did not clear the comparison again.");
    expect(scoutingNote({ ...base, placement: wall({ repeated: null }) })).toContain("We could not verify it against other teams.");
    expect(scoutingNote({ ...base, placement: wall({ heldOut: { hits: 12, rounds: 24, games: 3 } }) })).not.toContain("limited evidence");
  });

  it("flags a small comparison group and keeps the claim modest", () => {
    const note = scoutingNote({ ...base, placement: wall({ eligibleRate: 0, baselineRounds: { league: 9000, eligible: 33, peer: 33 } }) });
    expect(note).toContain("Other teams playing Viper used it in 0 of 33 rounds. This full-history comparison is descriptive. That group is small (33 rounds), so a low rate does not prove nobody else does this.");
  });

  it("leaves the destination out on defence and explains the chain on attack", () => {
    const def = scoutingNote({ ...base, side: "Defense", placement: wall({ side: "Defense" }) });
    expect(def).toContain("Cloud9 GC, Lotus, defense.");
    expect(def).not.toMatch(/destination|planted|spike/);
    const p = wall({ sequence: seq() });
    const chain = chainOf(p)!;
    const withChain = scoutingNote({ ...base, placement: p, chain, siteLabel: "Site B" });
    expect(withChain).toContain("After Dark Cover then Toxic Screen, the spike was planted on Site B in 10 of 12 planted rounds across all games.");
    expect(withChain).toContain("In later games, 3 of 4 planted rounds with the chain went to Site B. That passed the chain check on later games, a one-sided binomial test that is separate from the setup's 95% bound.");
    expect(withChain).not.toContain("No link to a particular attack destination");
    const failed = chainOf(wall({ sequence: seq({ validated: false }) }))!;
    expect(scoutingNote({ ...base, placement: wall(), chain: failed, siteLabel: "Site B" })).toContain("did not pass the chain check on later games");
    const thin = chainOf(wall({ sequence: seq({ validated: null, later: null }) }))!;
    expect(scoutingNote({ ...base, placement: wall(), chain: thin, siteLabel: "Site B" })).toContain("too few planted rounds to run the chain check");
  });

  it("gives a chain's smoothed non-chain benchmark, the later counts and the limited-game caveat, without causal wording", () => {
    const p = wall({ sequence: seq({ benchmark }) });
    const note = scoutingNote({ ...base, placement: p, chain: chainOf(p)!, siteLabel: "Site B" });
    expect(note).toContain("In later games, 3 of 4 planted rounds with the chain went to Site B, against 27.8% for planted rounds without the chain on earlier games (smoothed from 4 of 16).");
    expect(note).toContain("Only 1 later game, so treat this as limited evidence. " + CHAIN_ASSOCIATION_NOTE);
    expect(note).not.toMatch(/\bcaus(e|es|ed|ing)\b(?! or a forecast)|because|leads to|results in|makes them/i);
    const many = wall({ sequence: seq({ benchmark, later: { hits: 6, rounds: 8, games: 3 } }) });
    expect(scoutingNote({ ...base, placement: many, chain: chainOf(many)!, siteLabel: "Site B" })).not.toContain("Only 3 later games");
  });

  it("stays compatible with chains that carry no benchmark", () => {
    const p = wall({ sequence: seq() });
    const note = scoutingNote({ ...base, placement: p, chain: chainOf(p)!, siteLabel: "Site B" });
    expect(note).toContain("3 of 4 planted rounds with the chain went to Site B.");
    expect(note).not.toContain("against");
    expect(chainBenchmarkLine(chainOf(p)!, "Site B")).toBeNull();
  });

  it("cites a few supporting rounds by game label and round number, with no ids or links", () => {
    const refs = [ref("g1", 3), ref("g1", 9), ref("g2", 4), ref("g2", 11), ref("g3", 7), ref("g3", 8), ref("g3", 20)];
    const note = scoutingNote({ ...base, placement: wall({ roundRefs: refs }) });
    const line = note.match(/Example rounds \(5 of 7\): [^.]+\./)?.[0] ?? "";
    expect(line).toMatch(/^Example rounds \(5 of 7\): (Game \d R\d+(, R\d+)*(; )?)+\.$/);
    expect(note).not.toMatch(/sid-private|\bg\d\b|https?:/);
    const chain = seq({ roundRefs: [ref("c1", 5), ref("c1", 12), ref("c2", 8)] });
    const withChain = scoutingNote({ ...base, placement: wall({ sequence: chain }), chain: chainOf(wall({ sequence: chain }))!, siteLabel: "Site B" });
    expect(withChain).toMatch(/Chain rounds \(3 of 3\): (Game \d R5, R12; Game \d R8|Game \d R8; Game \d R5, R12)\./);
  });

  it("omits the references when there are none, and never invents them", () => {
    expect(scoutingNote({ ...base, placement: wall({ roundRefs: [] }) })).not.toContain("Example rounds");
    expect(refsLine("Example rounds", [])).toBeNull();
    expect(refsLine("Example rounds", undefined)).toBeNull();
    expect(refsLine("Example rounds", [ref("g1", 2), ref("g1", 2)], 5)).toBe("Example rounds (1 of 1): Game 1 R2.");
  });

  it("stays compatible with data that has no later check block, and says what is missing", () => {
    const legacy = scoutingNote({ ...base, placement: wall({ laterCheck: undefined, earlierBenchmark: 0.2 }) });
    expect(legacy).toContain("so it cleared the comparison again.");
    expect(legacy).toContain("the highest other-team rate: 20% for the other-team group with the highest rate");
    expect(legacy).not.toContain("95% range");
    const bare = scoutingNote({ ...base, placement: wall({ laterCheck: undefined, earlierBenchmark: undefined }) });
    expect(bare).toContain("It cleared the comparison again.");
    expect(bare).not.toMatch(/benchmark/);
    const none = scoutingNote({ ...base, placement: wall({ repeated: null, laterCheck: check({ benchmark: null, cohort: null, benchmarkRounds: null }) }) });
    expect(none).toContain("We could not verify it against other teams.");
    expect(none).not.toMatch(/benchmark|\b0%/);
  });

  it("calls the broadest group broad when it is the only comparison", () => {
    const p = wall({ eligibleRate: null, peerRate: null, leagueRate: 0.05, baselineRounds: { league: 700, eligible: null, peer: null } });
    expect(scoutingNote({ ...base, placement: p })).toContain("All other teams, whatever their agents, used it in 35 of 700 rounds. This full-history comparison is descriptive. That group is every other team on this map and side, not only teams with this agent.");
  });

  it("states the limits that apply: estimated landings and low-rate positions", () => {
    expect(scoutingNote({ ...base, placement: wall({ landing: "estimated" }) })).toContain("Where it landed is an estimate.");
    expect(scoutingNote({ ...base, placement: wall({ lowRate: true }) })).toContain("once per second");
  });
});

describe("finding copy", () => {
  it("leads with counts, then the comparison, then later games", () => {
    const p = wall();
    expect(keptDoingLine(p)).toBe("Same spot, same aim in 42 of 76 attack rounds (55%), across 7 games.");
    expect(everyoneLine(p)).toBe("Other teams with Viper: 149 of 3,201 rounds (4.7%).");
    expect(laterLine(p)).toBe("10 of 20 rounds in the last 2 games.");
    expect(standoutLine(p)).toBe("About 12 times as often as other teams with Viper.");
  });

  it("never turns a missing value into zero", () => {
    const p = wall({ eligibleRate: null, leagueRate: null, peerRate: null, baselineRounds: null, heldOut: null });
    expect(everyoneLine(p)).toBe("No other-team comparison was available.");
    expect(standoutLine(p)).toBeNull();
    expect(laterOf(p).available).toBe(false);
    expect(laterOf(p).rate).toBeNull();
    expect(laterLine(p)).toContain("could not be checked");
    expect(primaryComparison(p).rate).toBeNull();
  });

  it("falls back to the strictest group when other teams with this agent could not be built", () => {
    const p = wall({ eligibleRate: null, leagueRate: 0.06, peerRate: 0.1, baselineRounds: { league: 700, eligible: null, peer: 220 } });
    expect(primaryComparison(p)).toMatchObject({ key: "peer", label: "Comparable teams, same competitions", rate: 0.1, rounds: 220, hits: 22 });
  });

  it("does not invent a count from a rounded rate", () => {
    expect(hitsOf(149 / 3201, 3201)).toBe(149);
    expect(hitsOf(0.05, 330)).toBeNull();
    expect(hitsOf(0, 33)).toBe(0);
    expect(hitsOf(null, 33)).toBeNull();
    const [league] = comparisonGroups(wall({ leagueRate: 0.0465, baselineRounds: { league: 3201, eligible: 3201, peer: 33 } }));
    expect(groupCount(league)).toBe("4.7% of 3,201 rounds");
  });

  it("flags the small same-competition sample without calling it proof", () => {
    const peer = comparisonGroups(wall()).find((g) => g.key === "peer")!;
    expect(groupCount(peer)).toBe("0 of 33 rounds (0%)");
    expect(smallSampleNote(peer)).toBe("Small sample: 33 rounds. A low rate here does not prove nobody else does this.");
    expect(smallSampleNote(comparisonGroups(wall()).find((g) => g.key === "eligible")!)).toBeNull();
    expect(smallSampleNote({ rounds: null, small: false })).toBeNull();
  });

  it("explains the wall in plain English and says the data does not show the finished wall", () => {
    const e = explainer(wall());
    expect(e.plain).toBe("Viper's Toxic Screen puts up a long wall of gas that blocks vision.");
    expect(e.limit).toContain("The dot is where the player stood and the line is where they aimed.");
    expect(e.limit).toContain("does not show where the finished wall ended up");
    expect(explainer(wall({ landing: "estimated" })).limit).toContain("estimate");
    expect(explainer(wall({ abilitySlug: "unknown-thing", ability: "Mystery" })).plain).toBe("Viper's Mystery.");
  });

  it("uses no em dashes anywhere in the copy", () => {
    const p = wall();
    for (const t of [keptDoingLine(p), everyoneLine(p), laterLine(p), NO_DESTINATION_NOTE, explainer(p).plain, explainer(p).limit]) expect(t).not.toContain(dash);
  });
});

describe("copyText", () => {
  it("copies on success", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    expect(await copyText("note", { writeText })).toBe("copied");
    expect(writeText).toHaveBeenCalledWith("note");
  });

  it("reports failure when the clipboard is missing or refuses, so selectable text can be shown", async () => {
    expect(await copyText("note", undefined)).toBe("failed");
    expect(await copyText("note", { writeText: vi.fn().mockRejectedValue(new Error("denied")) })).toBe("failed");
    expect(await copyText("note", { writeText: () => new Promise<void>(() => {}) }, 10)).toBe("failed");
  });
});

const tabProps = {
  teamName: "Cloud9 GC", map: "lotus", catalog: {}, mapMeta: null, sites: [], lowRate: false, onOpenRound: () => {}, onExplore: () => {},
};

describe("Brief and Audit render", () => {
  const items = [wall()];

  it("the Brief answers the three questions, offers both actions and no longer links to the site-hit view", () => {
    const html = renderToStaticMarkup(<BriefTab {...tabProps} side="Attack" items={items} />);
    expect(html).toContain("What did Cloud9 GC keep doing?");
    expect(html).toContain("Does everyone do that?");
    expect(html).toContain("Did it happen again?");
    expect(html).toContain("Copy scouting note");
    expect(html).toContain("View supporting rounds");
    expect(html).toContain("42 of 76 attack rounds");
    expect(html).toContain("149 of 3,201 rounds");
    expect(html).toContain("10 of 20 rounds in the last 2 games");
    expect(html).toContain("What you are looking at");
    expect(html).toContain("No link to a particular plant site was established");
    expect(html).not.toMatch(/Before site hits|before site hits|10 to 20 seconds/);
    expect(html).toContain("All placements");
  });

  it("the round list is collapsed until asked for", () => {
    const html = renderToStaticMarkup(<BriefTab {...tabProps} side="Attack" items={items} />);
    expect(html).not.toContain("Rounds to watch");
    expect(html).not.toContain("Rounds to review");
    expect(html).toContain('aria-expanded="false"');
  });

  it("an empty Brief gives a next step and no site-hit link", () => {
    const html = renderToStaticMarkup(<BriefTab {...tabProps} side="Attack" items={[]} />);
    expect(html).toContain("Browse every placement");
    expect(html).not.toMatch(/site hits/i);
  });

  it("the Audit opens with the Cloud9 question and uses the same story and actions", () => {
    const html = renderToStaticMarkup(<AuditTab {...tabProps} side="Attack" items={items} />);
    expect(html).toContain("If Cloud9 GC were scouting itself, what would stand out?");
    expect(html).toContain("Copy scouting note");
    expect(html).toContain("View supporting rounds");
    expect(html).toContain("About 12 times as often as other teams with Viper.");
    expect(html).toContain("Cleared the comparison again");
  });

  it("defence omits the attack-destination question everywhere", () => {
    const def = [wall({ side: "Defense" })];
    for (const html of [
      renderToStaticMarkup(<BriefTab {...tabProps} side="Defense" items={def} />),
      renderToStaticMarkup(<AuditTab {...tabProps} side="Defense" items={def} />),
    ]) {
      expect(html).not.toContain("Where did the attack end?");
      expect(html).not.toMatch(/plant site|chains of casts/i);
      expect(html).toContain("Copy scouting note");
    }
  });

  it("shows a missing comparison and later check as unavailable, not as zero", () => {
    const thin = [wall({ eligibleRate: null, leagueRate: 0.1, peerRate: null, baselineRounds: { league: 500, eligible: null, peer: null }, heldOut: null, repeated: null })];
    const html = renderToStaticMarkup(<BriefTab {...tabProps} side="Attack" items={thin} />);
    expect(html).toContain("Could not check");
    expect(html).toContain("Later games could not be checked");
  });

  it("an attack finding with a chain describes it under one question and the once-only note is skipped", () => {
    const html = renderToStaticMarkup(<BriefTab {...tabProps} teamName="Rivals" side="Attack" items={[wall({ sequence: seq() })]} />);
    expect(html).toContain("Where did the attack end?");
    expect(html).toContain("Passed the chain check on later games.");
    expect(html).not.toContain(NO_DESTINATION_NOTE);
    const demo = renderToStaticMarkup(<BriefTab {...tabProps} teamName="Rivals" side="Attack" items={demoOpponentPlacements.filter((p) => p.side === "Attack")} />);
    expect(demo).not.toMatch(/Before site hits|10 to 20 seconds/i);
  });
});

describe("evidence panel", () => {
  it("keeps all three comparison groups with counts and flags the small sample", () => {
    const html = renderToStaticMarkup(<FindingEvidence p={wall()} />);
    expect(html).toContain("All other teams, any agent:");
    expect(html).toContain("Other teams that had this agent: 149 of 3,201 rounds (4.7%)");
    expect(html).toContain("Comparable teams in the same competitions: 0 of 33 rounds (0%)");
    expect(html).toContain("Small sample: 33 rounds");
  });

  it("states a missing group as unavailable, never as 0%", () => {
    const html = renderToStaticMarkup(<FindingEvidence p={wall({ peerRate: null, baselineRounds: { league: 9000, eligible: 3201, peer: null } })} />);
    expect(html).toContain("Comparable teams in the same competitions: no comparison available.");
  });
});

describe("later check", () => {
  it("separates the full-history comparison from the later lower bound against the earlier benchmark", () => {
    const p = wall({ laterCheck: check() });
    expect(everyoneLine(p)).toBe("Other teams with Viper: 149 of 3,201 rounds (4.7%).");
    expect(comparisonScope("eligible")).toMatch(/^Full history, so it describes what teams did and is not a test\./);
    expect(laterRangeLine(p)).toBe("95% range for the later rate: 29.9% to 70.1%.");
    expect(laterVerdictLine(p)).toBe("The lower 95% bound of the later rate is above the highest other-team rate: 20% for comparable teams in the same competitions (44 of 220 rounds).");
    expect(laterBenchmarkOf(p)).toEqual({ rate: 0.2, cohort: "peer", rounds: 220, hits: 44, small: false });
    expect(laterVerdictLine(wall({ repeated: false, laterCheck: check({ benchmark: 0.5, benchmarkRounds: 100 }) }))).toContain("is not above the highest other-team rate: 50%");
  });

  it("states the benchmark's group and flags a small one", () => {
    expect(benchmarkPhrase(laterBenchmarkOf(wall({ laterCheck: check({ cohort: "eligible", benchmark: 0.1, benchmarkRounds: 80 }) }))))
      .toBe("10% for other teams that had this agent (8 of 80 rounds)");
    expect(laterBenchmarkOf(wall({ laterCheck: check({ benchmarkRounds: 33 }) })).small).toBe(true);
    expect(laterBenchmarkOf(wall({ laterCheck: check({ benchmarkRounds: null }) }))).toMatchObject({ rounds: null, hits: null, small: false });
  });

  it("never turns a missing benchmark, range or later count into a result", () => {
    const noBench = wall({ repeated: null, laterCheck: check({ benchmark: null, cohort: null, benchmarkRounds: null }) });
    expect(laterBenchmarkOf(noBench).rate).toBeNull();
    expect(laterVerdictLine(noBench)).toBe("No other-team rate was available, so the later rate has nothing to be compared with.");
    expect(laterVerdictLine(wall({ heldOut: null, repeated: null, laterCheck: check() }))).toBeNull();
    expect(laterRangeLine(wall())).toBeNull();
    expect(laterVerdictLine(wall({ laterCheck: undefined }))).toBe("The other-team rate was not included in this data.");
  });

  it("rejects malformed values instead of showing them", () => {
    expect(laterRangeOf(wall({ laterCheck: check({ laterInterval: [0.7, 0.3] }) }))).toBeNull();
    expect(laterRangeOf(wall({ laterCheck: check({ laterInterval: [-1, 2] }) }))).toBeNull();
    expect(laterRangeOf(wall({ laterCheck: check({ laterInterval: null }) }))).toBeNull();
    expect(laterBenchmarkOf(wall({ laterCheck: check({ benchmark: 3 }) })).rate).toBeNull();
    expect(laterBenchmarkOf(wall({ laterCheck: check({ benchmark: Number.NaN }) })).rate).toBeNull();
  });

  it("explains that the later check uses the earlier definition and a comparison that includes later rounds", () => {
    const text = earlierDefinitionLine(wall({ laterCheck: check() }))!;
    expect(text).toContain("defines the setup from earlier team games (32 of 56 rounds in 5 games)");
    expect(text).toContain("can differ slightly from the full-history setup");
    expect(text).toContain("all available games, including later dates");
    expect(earlierDefinitionLine(wall({ heldOut: null, laterCheck: null, earlierSample: null }))).toBeNull();
    expect(earlierDefinitionLine(wall({ laterCheck: undefined, earlierSample: { hits: 5, rounds: 9, games: 2 } }))).toContain("(5 of 9 rounds in 2 games)");
    expect(COMPARISON_SCOPE).toContain("full history");
  });

  it("labels the broad group as broad and the same-agent group as same-agent", () => {
    expect(comparisonScope("league")).toContain("broadest group");
    expect(comparisonScope("peer")).toContain("same competitions");
    expect(comparisonScope(null)).toBe("Without a comparison, we cannot say how unusual this is.");
  });

  it("uses no em dashes in any later check copy", () => {
    const p = wall({ laterCheck: check(), sequence: seq({ benchmark }) });
    const chain = chainOf(p)!;
    for (const t of [laterRangeLine(p), laterVerdictLine(p), earlierDefinitionLine(p), COMPARISON_SCOPE, comparisonScope("league"), chainBenchmarkLine(chain, "Site B"), CHAIN_ASSOCIATION_NOTE]) {
      expect(t ?? "").not.toContain(dash);
    }
    expect(scoutingNote({ ...base, placement: p, chain, siteLabel: "Site B" })).not.toContain(dash);
  });

  it("describes the chain benchmark as the earlier, smoothed non-chain rate with its sample, and not as a cause", () => {
    const chain = chainOf(wall({ sequence: seq({ benchmark }) }))!;
    expect(chainBenchmarkLine(chain, "Site B")).toBe("Compared with: planted rounds without this chain went to Site B in 4 of 16 earlier planted rounds, smoothed to 27.8%.");
    expect(chainBenchmarkLine(chainOf(wall({ sequence: seq({ benchmark: { ...benchmark, smoothed: false, rate: 0.25 } }) }))!, "Site B")).toContain("(25%)");
    expect(chainBenchmarkLine(chainOf(wall({ sequence: seq({ benchmark: { ...benchmark, rate: null } }) }))!, "Site B")).toBeNull();
    expect(chainLimitedLine(chain)).toBe("Only 1 later game, so treat this as limited evidence.");
    expect(chainLimitedLine(chainOf(wall({ sequence: seq({ later: null }) }))!)).toBeNull();
    expect(chainLimitedLine(chainOf(wall({ sequence: seq({ later: { hits: 5, rounds: 8, games: 3 } }) }))!)).toBeNull();
  });
});

describe("later check on screen", () => {
  const html = (p: Placement, mirror = false) => renderToStaticMarkup(<FindingStory p={p} teamName="Cloud9 GC" mirror={mirror} />);

  it("shows the benchmark, its group, the later range and the limited-game caveat beside the verdict", () => {
    const out = html(wall({ laterCheck: check() }));
    expect(out).toContain("Cleared the comparison again");
    expect(out).toContain("95% range for the later rate: 29.9% to 70.1%.");
    expect(out).toContain("the highest other-team rate: 20% for comparable teams in the same competitions (44 of 220 rounds)");
    expect(out).toContain("Only 2 later games, so treat this as limited evidence.");
    expect(out).toContain("10 of 20 rounds in the last 2 games");
  });

  it("labels the full-history comparison as descriptive and says which teams it counts", () => {
    const out = html(wall());
    expect(out).toContain("Full history, so it describes what teams did and is not a test.");
    expect(out).toContain("only they could make the same play");
    const broad = html(wall({ eligibleRate: null, peerRate: null, leagueRate: 0.05, baselineRounds: { league: 700, eligible: null, peer: null } }));
    expect(broad).toContain("every other team on this map and side");
  });

  it("is backwards compatible: no later check block still renders, with nothing invented", () => {
    const out = html(wall());
    expect(out).toContain("Cleared the comparison again");
    expect(out).toContain("The other-team rate was not included in this data.");
    expect(out).not.toContain("95% range");
    const none = html(wall({ heldOut: null, repeated: null }));
    expect(none).toContain("Later games could not be checked");
    expect(none).not.toContain("benchmark");
  });

  it("shows the earlier definition and the chain benchmark in the evidence panel", () => {
    const evidence = renderToStaticMarkup(<FindingEvidence p={wall({ laterCheck: check() })} />);
    expect(evidence).toContain("defines the setup from earlier team games (32 of 56 rounds in 5 games)");
    expect(evidence).toContain("counted over their full history in this data");
    expect(COMPARISON_SCOPE).toContain("counted over their full history in this data");
    const p = wall({ sequence: seq({ benchmark }) });
    const summary = renderToStaticMarkup(<ChainSummary chain={chainOf(p)!} site="Site B" />);
    expect(summary).toContain("smoothed to 27.8%");
    expect(summary).toContain("Only 1 later game, so treat this as limited evidence.");
    expect(summary).toContain(CHAIN_ASSOCIATION_NOTE);
    expect(summary).toContain("Passed the chain check on later games.");
  });

  it("the synthetic Rivals walkthrough carries a real benchmark and cohort on every checked setup", () => {
    const toxic = demoOpponentPlacements[0];
    const out = html(toxic);
    expect(out).toContain("20% for comparable teams in the same competitions (44 of 220 rounds)");
    expect(out).toContain("Only 1 later game");
    const chain = renderToStaticMarkup(<ChainSummary chain={chainOf(toxic)!} site="Site B" />);
    expect(chain).toContain("2 of 14 earlier planted rounds, smoothed to 18.8%");
  });
});

describe("replay action, comparator wording and chain question", () => {
  it("puts the first replay between the title and the story in the Brief and the Audit", () => {
    for (const html of [
      renderToStaticMarkup(<BriefTab {...tabProps} side="Attack" items={[wall()]} />),
      renderToStaticMarkup(<AuditTab {...tabProps} side="Attack" items={[wall()]} />),
    ]) {
      const title = html.indexOf("finding-select");
      const start = html.indexOf("Start with one round");
      const story = html.indexOf('class="story');
      expect(title).toBeGreaterThan(-1);
      expect(start).toBeGreaterThan(title);
      expect(story).toBeGreaterThan(start);
    }
  });

  it("never calls the comparison rate an earlier benchmark, and says the other-team rate includes later dates", () => {
    const p = wall({ laterCheck: check(), sequence: seq({ benchmark }) });
    const chain = chainOf(p)!;
    const texts = [
      scoutingNote({ ...base, placement: p, chain, siteLabel: "Site B" }),
      laterVerdictLine(p)!,
      earlierDefinitionLine(p)!,
      renderToStaticMarkup(<FindingStory p={p} teamName="Cloud9 GC" />),
      renderToStaticMarkup(<FindingEvidence p={p} />),
    ];
    for (const t of texts) expect(t).not.toMatch(/earlier benchmark|Benchmark for/i);
    expect(texts[0]).toContain("The lower 95% bound is above the highest other-team rate: 20% for comparable teams");
    expect(texts[0]).toContain("Other-team rates use all available games, including later dates.");
    expect(texts[2]).toContain("defines the setup from earlier team games");
    expect(texts[2]).toContain("all available games, including later dates");
  });

  it("tells the lower 95% bound apart from the chain binomial check", () => {
    const p = wall({ laterCheck: check(), sequence: seq({ benchmark }) });
    const chain = chainOf(p)!;
    const summary = renderToStaticMarkup(<ChainSummary chain={chain} site="Site B" />);
    expect(summary).toContain("one-sided binomial test");
    expect(summary).toContain("not the lower 95% bound used for setups");
    expect(laterVerdictLine(p)).toContain("lower 95% bound");
    expect(laterVerdictLine(p)).not.toMatch(/binomial|chain check/);
    expect(scoutingNote({ ...base, placement: p, chain, siteLabel: "Site B" })).toContain("separate from the setup's 95% bound");
  });

  it("gives a chain review question in the chain card and the copied note, without a forecast", () => {
    const p = wall({ sequence: seq() });
    const chain = chainOf(p)!;
    const q = chainReviewQuestion(chain, "Site B");
    expect(q).toContain("Dark Cover then Toxic Screen");
    expect(q).toContain("Site B");
    expect(q).not.toMatch(/predict|will |expect|because/i);
    expect(renderToStaticMarkup(<ChainSummary chain={chain} site="Site B" />)).toContain(q);
    expect(scoutingNote({ ...base, placement: p, chain, siteLabel: "Site B" })).toContain(`Chain question: ${q}`);
    expect(scoutingNote({ ...base, placement: wall(), chain: null })).not.toContain("Chain question");
    expect(q).not.toContain(dash);
  });
});
