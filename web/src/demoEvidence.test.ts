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
