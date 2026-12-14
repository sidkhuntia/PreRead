import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { chainOf } from "./brief";
import { AuditTab } from "./components/AuditTab";
import { BriefTab } from "./components/BriefTab";
import { RoundLists, RoundReview, StartHere, reviewQuestion, roundSets, roundsShown } from "./components/RoundReview";
import type { Placement, RoundRef, SequenceEvidence } from "./data";

/** Synthetic refs only. Setup rounds are in games s1..s3, chain rounds in games c1..c2, so the two lists never overlap. */
const ref = (gameId: string, round: number, clockMs = 6000): RoundRef => ({
  game: gameId, gameLabel: `Game ${gameId}`, gameId, seriesId: "s", round, clock: "0:06", clockMs,
});
const setupRefs = [ref("s1", 3), ref("s1", 9), ref("s2", 4), ref("s2", 11), ref("s3", 7)];
const chainRefs = [ref("c1", 5), ref("c1", 12), ref("c2", 8), ref("c2", 14)];

function placement(over: Partial<Placement> = {}): Placement {
  return {
    id: 1, label: "Viper Toxic Screen", agent: "Viper", ability: "Toxic Screen", agentSlug: "viper", abilitySlug: "toxic-screen",
    side: "Attack", x: 45, y: 57, aim: [0.85, -0.45, 0.04], casts: 20, games: 3, rounds: 5, buyPhase: false, landing: "aim only",
    teamHits: 5, teamTrials: 20, leagueRate: 0.03, eligibleRate: 0.04, peerRate: 0.05,
    baselineRounds: { league: 900, eligible: 300, peer: 120 }, interval: [0.1, 0.45], distinctive: true, leadSeconds: null, visibleFrom: null,
    heldOut: { hits: 2, rounds: 6, games: 2 }, repeated: true, place: "B main wall", roundRefs: setupRefs, ...over,
  };
}

const seq = (over: Partial<SequenceEvidence> = {}): SequenceEvidence => ({
  label: "Dark Cover then Toxic Screen", hits: 3, rounds: 4, site: 2, teamRate: 0.4, validated: true, adjustedP: 0.01,
  later: { hits: 1, rounds: 2, games: 1 }, members: [1], roundRefs: chainRefs, ...over,
});

const chainFor = (over: Partial<SequenceEvidence> = {}) => chainOf(placement({ sequence: seq(over) }));
const noop = () => undefined;
const tabProps = {
  teamName: "Cloud9 Demo (synthetic)", map: "lotus", catalog: {}, mapMeta: null, sites: [], lowRate: false, onOpenRound: noop, onExplore: noop,
};

describe("round sets", () => {
  it("keeps the setup rounds and the chain rounds as two separate lists of their own refs", () => {
    const sets = roundSets(placement(), chainFor());
    expect(sets.map((s) => s.id)).toEqual(["setup", "chain"]);
    expect(sets[0].refs).toBe(setupRefs);
    expect(sets[1].refs).toBe(chainRefs);
    const setupGames = new Set(sets[0].refs.map((r) => r.gameId));
    const chainGames = new Set(sets[1].refs.map((r) => r.gameId));
    expect([...chainGames].some((g) => setupGames.has(g))).toBe(false);
  });

  it("keeps the chain's rounds when the later check failed, and says so", () => {
    for (const validated of [false, null, true]) {
      const sets = roundSets(placement(), chainFor({ validated }));
      expect(sets.map((s) => s.id)).toEqual(["setup", "chain"]);
      expect(sets[1].refs).toBe(chainRefs);
    }
    const failed = roundSets(placement(), chainFor({ validated: false }))[1];
    expect(failed.intro).toContain("did not clear the comparison again");
    const held = roundSets(placement(), chainFor({ validated: true }))[1];
    expect(held.intro).not.toContain("did not clear");
  });

  it("never invents a list: no chain or a chain with no refs gives the setup list only", () => {
    expect(roundSets(placement(), null).map((s) => s.id)).toEqual(["setup"]);
    expect(roundSets(placement(), chainFor({ roundRefs: [] })).map((s) => s.id)).toEqual(["setup"]);
    expect(roundSets(placement({ roundRefs: [] }), chainFor()).map((s) => s.id)).toEqual(["chain"]);
    expect(roundSets(placement({ roundRefs: [] }), null)).toEqual([]);
  });
});

describe("See every round", () => {
  it("shows a short pick first and every ref of that one list once expanded", () => {
    expect(roundsShown(setupRefs, false)).toHaveLength(3);
    expect(roundsShown(setupRefs, true)).toEqual(setupRefs);
    expect(roundsShown(chainRefs, true)).toEqual(chainRefs);
  });

  it("is offered only when the list has more rounds than the pick, and routes to All placements for the setup list only", () => {
    const withMore = renderToStaticMarkup(<RoundReview refs={setupRefs} placement={placement()} onOpenRound={noop} onSeeAll={noop} />);
    expect(withMore).toContain("See every round");
    expect(withMore).toContain("3 of 5 rounds.");
    expect(withMore).toContain("Open in All placements");
    const short = renderToStaticMarkup(<RoundReview refs={setupRefs.slice(0, 3)} placement={placement()} onOpenRound={noop} onSeeAll={noop} />);
    expect(short).not.toContain("See every round");
    expect(short).not.toContain("Open in All placements");

    const both = renderToStaticMarkup(<RoundLists sets={roundSets(placement(), chainFor())} placement={placement()} onOpenRound={noop} onSeeAll={noop} />);
    expect(both.match(/See every round/g)).toHaveLength(2);
    expect(both.match(/Open in All placements/g)).toHaveLength(1);
  });
});

describe("round lists render", () => {
  const html = renderToStaticMarkup(<RoundLists sets={roundSets(placement(), chainFor({ validated: false }))} placement={placement()} onOpenRound={noop} />);
  const [setupHtml, chainHtml] = html.split("Planted rounds with this chain");

  it("labels each list and keeps their rounds apart", () => {
    expect(html).toContain("Rounds with this setup");
    expect(chainHtml).toBeDefined();
    expect(setupHtml).toMatch(/Game s1, round 3/);
    expect(setupHtml).not.toMatch(/Game c\d/);
    expect(chainHtml).toMatch(/Game c1, round 5/);
    expect(chainHtml).not.toMatch(/Game s\d/);
  });

  it("uses only the ref's own fields: no plant outcome, site or sample label", () => {
    expect(html).not.toMatch(/sample|planted on|site [AB0-9]|spike/i);
  });
});

describe("one round and one question", () => {
  it("shows one supporting round straight away, drawn from the setup's own refs, with one review question", () => {
    const html = renderToStaticMarkup(<StartHere refs={setupRefs} placement={placement()} onOpenRound={noop} />);
    expect(html.match(/round-pick-main/g)).toHaveLength(1);
    expect(html).toMatch(/Game s\d, round \d+/);
    expect(html).not.toMatch(/Game c\d/);
    expect(html.match(/review-question/g)).toHaveLength(1);
    expect(html.replace(/&#x27;/g, "'")).toContain(reviewQuestion(placement()));
    expect(reviewQuestion(placement())).toBe("Is Viper's Toxic Screen thrown from the same spot and aimed the same way as the pin on the map?");
  });

  it("is absent when the setup has no refs", () => {
    expect(renderToStaticMarkup(<StartHere refs={[]} placement={placement()} onOpenRound={noop} />)).toBe("");
  });

  it("says a before-the-round setup is that, not a cast time", () => {
    const html = renderToStaticMarkup(<StartHere refs={[ref("s1", 1, -1000)]} placement={placement({ buyPhase: true })} onOpenRound={noop} />);
    expect(html).toContain("Set up before the round starts");
  });
});

describe("tabs use them", () => {
  const items = [placement({ sequence: seq({ validated: false }) })];

  it("the Brief shows the direct round up front and both lists once opened, with accurate scope wording", () => {
    const html = renderToStaticMarkup(<BriefTab {...tabProps} side="Attack" items={items} />);
    expect(html).toContain("Start with one round");
    expect(html).toContain("Question to ask:");
    expect(html).toContain("across the available competitions and seasons");
    expect(html).not.toContain("rest of the league");
    expect(html).not.toContain("Planted rounds with this chain");
    expect(html).not.toContain("Rounds with this setup");
  });

  it("the Audit shows the same direct round and question", () => {
    const html = renderToStaticMarkup(<AuditTab {...tabProps} side="Attack" items={items} />);
    expect(html).toContain("Start with one round");
    expect(html).toContain("Question to ask:");
    expect(html).toContain("View supporting rounds");
  });

  it("defence has a setup list only", () => {
    const def = placement({ side: "Defense", sequence: seq() });
    const html = renderToStaticMarkup(<BriefTab {...tabProps} side="Defense" items={[def]} />);
    expect(html).toContain("Start with one round");
    expect(html).not.toContain("Planted rounds");
  });
});
