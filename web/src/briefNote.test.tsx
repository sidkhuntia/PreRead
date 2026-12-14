import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { chainOf } from "./brief";
import {
  NO_DESTINATION_NOTE, comparisonGroups, copyText, everyoneLine, explainer, groupCount, hitsOf, keptDoingLine, laterLine, laterOf,
  primaryComparison, scoutingNote, smallSampleNote, standoutLine,
} from "./briefNote";
import { BriefTab } from "./components/BriefTab";
import { AuditTab } from "./components/AuditTab";
import { FindingEvidence } from "./components/FindingEvidence";
import { demoOpponentPlacements, type Placement, type RoundRef, type SequenceEvidence } from "./data";

const ref = (gameId: string, round: number): RoundRef => ({ game: gameId, gameId, seriesId: "s", round, clock: "0:06", clockMs: 6000 });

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

const dash = String.fromCharCode(8212);
const base = { teamName: "Cloud9 GC", map: "lotus", side: "Attack" as const };

describe("scouting note", () => {
  it("writes the worked example from the displayed evidence", () => {
    const note = scoutingNote({ ...base, placement: wall(), synthetic: false });
    expect(note).toBe(
      "Cloud9 GC, Lotus, attack. Review Viper's repeated Toxic Screen wall setup from the same position and aim (near B main wall). " +
        "It appeared in 42 of 76 rounds across 7 games. Other teams playing Viper used it in 149 of 3,201 rounds. " +
        "It appeared in 10 of 20 rounds in Cloud9 GC's last 2 games. It cleared the comparison again. Only 2 later games, so treat this as limited evidence. " +
        "The data shows aim only. No link to a particular attack destination was established.",
    );
  });

  it("contains only aggregate text: no coordinates, ids, round lists, links or em dashes", () => {
    const p = wall({ gx: 4877, gy: -48 });
    const note = scoutingNote({ ...base, placement: p, synthetic: false });
    expect(note).not.toContain(dash);
    expect(note).not.toMatch(/https?:|www\.|4877|-48|\bg1\b|round 1\b|0\.85/);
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
    expect(note).toContain("Other teams playing Viper used it in 0 of 33 rounds. That group is small (33 rounds), so a low rate does not prove nobody else does this.");
  });

  it("leaves the destination out on defence and explains the chain on attack", () => {
    const def = scoutingNote({ ...base, side: "Defense", placement: wall({ side: "Defense" }) });
    expect(def).toContain("Cloud9 GC, Lotus, defense.");
    expect(def).not.toMatch(/destination|planted|spike/);
    const p = wall({ sequence: seq() });
    const chain = chainOf(p)!;
    const withChain = scoutingNote({ ...base, placement: p, chain, siteLabel: "Site B" });
    expect(withChain).toContain("After Dark Cover then Toxic Screen, the spike was planted on Site B in 10 of 12 planted rounds. That cleared the comparison again on later games.");
    expect(withChain).not.toContain("No link to a particular attack destination");
    const failed = chainOf(wall({ sequence: seq({ validated: false }) }))!;
    expect(scoutingNote({ ...base, placement: wall(), chain: failed, siteLabel: "Site B" })).toContain("did not clear the comparison again on later games");
    const thin = chainOf(wall({ sequence: seq({ validated: null, later: null }) }))!;
    expect(scoutingNote({ ...base, placement: wall(), chain: thin, siteLabel: "Site B" })).toContain("too few planted rounds to check");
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
    expect(primaryComparison(p)).toMatchObject({ key: "peer", label: "Comparable teams", rate: 0.1, rounds: 220, hits: 22 });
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
    expect(html).toContain("Cleared the comparison again on later games.");
    expect(html).not.toContain(NO_DESTINATION_NOTE);
    const demo = renderToStaticMarkup(<BriefTab {...tabProps} teamName="Rivals" side="Attack" items={demoOpponentPlacements.filter((p) => p.side === "Attack")} />);
    expect(demo).not.toMatch(/Before site hits|10 to 20 seconds/i);
  });
});

describe("evidence panel", () => {
  it("keeps all three comparison groups with counts and flags the small sample", () => {
    const html = renderToStaticMarkup(<FindingEvidence p={wall()} />);
    expect(html).toContain("All other teams:");
    expect(html).toContain("Other teams that had this agent: 149 of 3,201 rounds (4.7%)");
    expect(html).toContain("Comparable teams in the same competitions: 0 of 33 rounds (0%)");
    expect(html).toContain("Small sample: 33 rounds");
  });

  it("states a missing group as unavailable, never as 0%", () => {
    const html = renderToStaticMarkup(<FindingEvidence p={wall({ peerRate: null, baselineRounds: { league: 9000, eligible: 3201, peer: null } })} />);
    expect(html).toContain("Comparable teams in the same competitions: no comparison available.");
  });
});
