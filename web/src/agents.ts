import { useEffect, useState } from "react";

export type AgentRole = "Controller" | "Sentinel" | "Initiator" | "Duelist" | "Unknown";

export interface AbilityMeta {
  key: string;
  name: string;
  slot: string;
  icon: string | null;
  description: string;
}

export interface AgentMeta {
  key: string;
  name: string;
  icon: string | null;
  role: AgentRole;
  roleIcon: string | null;
  color: string;
  abilities: Record<string, AbilityMeta>;
}

export type AgentCatalog = Record<string, AgentMeta>;

const AGENTS_ENDPOINT = "https://valorant-api.com/v1/agents?isPlayableCharacter=true";
const STORAGE_KEY = "preread:valorant-agents:v1";

export const ROLE_COLORS: Record<AgentRole, string> = {
  Controller: "#2ED598",
  Sentinel: "#F2B544",
  Initiator: "#2CC8E8",
  Duelist: "#FF4655",
  Unknown: "#9AA6B8",
};

/** Offline role fallback so markers stay role-colored even before or without network access. */
const FALLBACK_ROLES: Record<string, AgentRole> = {
  astra: "Controller",
  brimstone: "Controller",
  clove: "Controller",
  harbor: "Controller",
  miks: "Controller",
  omen: "Controller",
  viper: "Controller",
  chamber: "Sentinel",
  cypher: "Sentinel",
  deadlock: "Sentinel",
  killjoy: "Sentinel",
  sage: "Sentinel",
  veto: "Sentinel",
  vyse: "Sentinel",
  breach: "Initiator",
  fade: "Initiator",
  gekko: "Initiator",
  kayo: "Initiator",
  skye: "Initiator",
  sova: "Initiator",
  tejo: "Initiator",
  hush: "Duelist",
  iso: "Duelist",
  jett: "Duelist",
  neon: "Duelist",
  phoenix: "Duelist",
  raze: "Duelist",
  reyna: "Duelist",
  waylay: "Duelist",
  yoru: "Duelist",
};

export function normalizeKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function stripRichText(text: string): string {
  return text.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
}

export function shortDescription(text: string, maxChars = 150): string {
  const clean = stripRichText(text);
  if (!clean) return "";
  const firstSentence = clean.split(/(?<=[.!?])\s+/)[0] ?? clean;
  if (firstSentence.length <= maxChars) return firstSentence;
  return `${firstSentence.slice(0, maxChars - 3).trimEnd()}...`;
}

interface RawAbility {
  slot?: string;
  displayName?: string;
  description?: string;
  displayIcon?: string | null;
}

interface RawAgent {
  displayName?: string;
  displayIcon?: string | null;
  role?: { displayName?: string; displayIcon?: string | null } | null;
  abilities?: RawAbility[];
}

function toRole(name?: string | null): AgentRole {
  if (name === "Controller" || name === "Sentinel" || name === "Initiator" || name === "Duelist") {
    return name;
  }
  return "Unknown";
}

export function parseAgentsPayload(payload: { data?: RawAgent[] }): AgentCatalog {
  const catalog: AgentCatalog = {};
  for (const raw of payload.data ?? []) {
    if (!raw.displayName) continue;
    const key = normalizeKey(raw.displayName);
    const role = toRole(raw.role?.displayName);
    const abilities: Record<string, AbilityMeta> = {};
    for (const ab of raw.abilities ?? []) {
      if (!ab.displayName) continue;
      const abKey = normalizeKey(ab.displayName);
      abilities[abKey] = {
        key: abKey,
        name: ab.displayName,
        slot: ab.slot ?? "",
        icon: ab.displayIcon ?? null,
        description: shortDescription(ab.description ?? ""),
      };
    }
    catalog[key] = {
      key,
      name: raw.displayName,
      icon: raw.displayIcon ?? null,
      role,
      roleIcon: raw.role?.displayIcon ?? null,
      color: ROLE_COLORS[role],
      abilities,
    };
  }
  return catalog;
}

let memoryCatalog: AgentCatalog | null = null;
let inflight: Promise<AgentCatalog> | null = null;

function readCachedCatalog(): AgentCatalog | null {
  try {
    const raw = typeof sessionStorage !== "undefined" ? sessionStorage.getItem(STORAGE_KEY) : null;
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AgentCatalog;
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

export async function loadAgentCatalog(): Promise<AgentCatalog> {
  if (memoryCatalog) return memoryCatalog;
  const cached = readCachedCatalog();
  if (cached) {
    memoryCatalog = cached;
    return cached;
  }
  if (!inflight) {
    inflight = fetch(AGENTS_ENDPOINT)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        const parsed = json ? parseAgentsPayload(json) : {};
        memoryCatalog = parsed;
        try {
          if (typeof sessionStorage !== "undefined" && Object.keys(parsed).length > 0) {
            sessionStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
          }
        } catch {
          // Ignore storage quota or private-mode errors.
        }
        return parsed;
      })
      .catch(() => {
        memoryCatalog = {};
        return {};
      });
  }
  return inflight;
}

export function useAgentCatalog(): AgentCatalog {
  const [catalog, setCatalog] = useState<AgentCatalog>(() => import.meta.env.VITE_DEMO === "1" ? {} : memoryCatalog ?? readCachedCatalog() ?? {});
  useEffect(() => {
    // The public demo uses its own schematic and initials, including when offline.
    if (import.meta.env.VITE_DEMO === "1") return;
    let active = true;
    loadAgentCatalog().then((loaded) => {
      if (active && Object.keys(loaded).length > 0) setCatalog(loaded);
    });
    return () => {
      active = false;
    };
  }, []);
  return catalog;
}

export function resolveAgent(catalog: AgentCatalog, agentName: string): AgentMeta {
  const key = normalizeKey(agentName);
  const found = catalog[key];
  if (found) return found;
  const role = FALLBACK_ROLES[key] ?? "Unknown";
  return {
    key,
    name: agentName,
    icon: null,
    role,
    roleIcon: null,
    color: ROLE_COLORS[role],
    abilities: {},
  };
}

export function resolveAbility(
  catalog: AgentCatalog,
  agentName: string,
  abilityName: string,
): AbilityMeta | null {
  const agent = resolveAgent(catalog, agentName);
  const abKey = normalizeKey(abilityName);
  if (agent.abilities[abKey]) return agent.abilities[abKey];
  // Partial fallback for abilities with punctuation or abbreviated names.
  for (const meta of Object.values(agent.abilities)) {
    if (meta.key.includes(abKey) || abKey.includes(meta.key)) return meta;
  }
  return null;
}
