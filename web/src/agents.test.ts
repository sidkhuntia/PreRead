import { describe, expect, it } from "vitest";
import { normalizeKey, parseAgentsPayload, resolveAbility, resolveAgent, shortDescription, stripRichText } from "./agents";

describe("agents catalog enrichment", () => {
  it("normalizes punctuation in agent and ability names", () => {
    expect(normalizeKey("KAY/O")).toBe("kayo");
    expect(normalizeKey("kay-o")).toBe("kayo");
    expect(normalizeKey("FRAG/ment")).toBe("fragment");
    expect(normalizeKey("frag-ment")).toBe("fragment");
    expect(normalizeKey("Viper's Pit")).toBe("viperspit");
  });

  it("strips Riot rich-text markup from ability descriptions", () => {
    const raw = "EQUIP a destructible <whitebold>Stealth Drone</>. FIRE to <debuff>suppress</> enemies. Second sentence.";
    expect(stripRichText(raw)).toBe("EQUIP a destructible Stealth Drone. FIRE to suppress enemies. Second sentence.");
    expect(shortDescription(raw)).toBe("EQUIP a destructible Stealth Drone.");
  });

  it("parses valorant-api payload and resolves abilities with punctuation differences", () => {
    const catalog = parseAgentsPayload({
      data: [
        {
          displayName: "KAY/O",
          displayIcon: "https://media.valorant-api.com/agents/kayo/displayicon.png",
          role: { displayName: "Initiator", displayIcon: "https://media.valorant-api.com/roles/initiator.png" },
          abilities: [
            {
              slot: "Grenade",
              displayName: "FRAG/ment",
              displayIcon: "https://media.valorant-api.com/abilities/frag.png",
              description: "EQUIP an explosive fragment. FIRE to throw.",
            },
          ],
        },
      ],
    });
    const agent = resolveAgent(catalog, "kay-o");
    expect(agent.name).toBe("KAY/O");
    expect(agent.role).toBe("Initiator");
    expect(agent.icon).toContain("displayicon.png");

    const ability = resolveAbility(catalog, "kayo", "frag-ment");
    expect(ability?.name).toBe("FRAG/ment");
    expect(ability?.description).toBe("EQUIP an explosive fragment.");
  });

  it("provides offline role fallback when catalog is empty", () => {
    const viper = resolveAgent({}, "Viper");
    expect(viper.role).toBe("Controller");
    expect(viper.icon).toBeNull();
    const cypher = resolveAgent({}, "Cypher");
    expect(cypher.role).toBe("Sentinel");
  });
});
