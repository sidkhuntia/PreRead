import { useState } from "react";
import { resolveAbility, resolveAgent, type AgentCatalog } from "../agents";
import { InfoTip } from "./InfoTip";

export function AgentPortrait({
  catalog,
  agentName,
  size = "md",
}: {
  catalog: AgentCatalog;
  agentName: string;
  size?: "xs" | "sm" | "md" | "lg";
}) {
  const [failed, setFailed] = useState(false);
  const meta = resolveAgent(catalog, agentName);
  const initial = (meta.name || agentName || "?").slice(0, 2).toUpperCase();

  return (
    <span
      className={`agent-avatar avatar-${size}`}
      style={{ borderColor: meta.color, backgroundColor: `${meta.color}1F` }}
      title={`${meta.name}${meta.role !== "Unknown" ? ` (${meta.role})` : ""}`}
    >
      {meta.icon && !failed ? (
        <img
          src={meta.icon}
          alt={meta.name}
          decoding="async"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="agent-fallback" style={{ color: meta.color }}>
          {initial}
        </span>
      )}
    </span>
  );
}

export function AbilityChip({
  catalog,
  agentName,
  abilityName,
  showText = false,
  interactive = true,
}: {
  catalog: AgentCatalog;
  agentName: string;
  abilityName: string;
  showText?: boolean;
  interactive?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const agent = resolveAgent(catalog, agentName);
  const ability = resolveAbility(catalog, agentName, abilityName);

  const iconEl = (
    <span
      className={`ability-icon ${showText ? "with-text" : ""}`}
      style={{ borderColor: `${agent.color}55` }}
    >
      {ability?.icon && !failed ? (
        <img
          src={ability.icon}
          alt=""
          aria-hidden="true"
          decoding="async"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="ability-glyph" style={{ color: agent.color }} aria-hidden="true">
          {(abilityName || "?").slice(0, 1).toUpperCase()}
        </span>
      )}
      {showText && <span className="ability-chip-name">{ability?.name ?? abilityName}</span>}
    </span>
  );

  if (interactive && ability?.description) {
    return (
      <InfoTip tip={`${agent.name} (${agent.role}): ${ability.description}`} align="left">
        {iconEl}
      </InfoTip>
    );
  }
  return iconEl;
}

export function RolePill({ catalog, agentName }: { catalog: AgentCatalog; agentName: string }) {
  const meta = resolveAgent(catalog, agentName);
  if (meta.role === "Unknown") return null;
  return (
    <span className="role-pill" style={{ color: meta.color, borderColor: `${meta.color}44` }}>
      {meta.roleIcon && (
        <img src={meta.roleIcon} alt="" aria-hidden="true" className="role-icon-img" />
      )}
      <span>{meta.role}</span>
    </span>
  );
}
