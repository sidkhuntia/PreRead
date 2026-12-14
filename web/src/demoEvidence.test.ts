import { expect, it } from "vitest";
import { demoPlacements, demoPlacementsFor } from "./data";
import { auditRows } from "./brief";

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
