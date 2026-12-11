import { resolveAgent, type AgentCatalog } from "../agents";
import { aimRayEndpoint } from "../aim";
import { resolvePoint, type MapMeta } from "../maps";
import type { InterpolatedPlayer, InterpolatedSnapshot, ReplayCastEvent } from "../replay";

const ATTACK_COLOR = "#FF4655";
const DEFENSE_COLOR = "#2CC8E8";
const HIGHLIGHT_COLOR = "#F2B544";
const DEFUSE_COLOR = "#2ED598";

export interface ReplayLayersProps {
  snapshot: InterpolatedSnapshot;
  mapMeta: MapMeta | null;
  catalog: AgentCatalog;
  reducedMotion: boolean;
  selectedPlayerId: string | null;
  highlightedCastRef?: ReplayCastEvent | null;
  onSelectPlayer: (player: InterpolatedPlayer) => void;
  onHoverPlayer: (player: InterpolatedPlayer | null) => void;
}

export function ReplayLayers({
  snapshot,
  mapMeta,
  catalog,
  reducedMotion,
  selectedPlayerId,
  highlightedCastRef,
  onSelectPlayer,
  onHoverPlayer,
}: ReplayLayersProps) {
  const deadPlayers = snapshot.players.filter((p) => !p.alive);
  const alivePlayers = snapshot.players.filter((p) => p.alive);

  const highlightPt = highlightedCastRef
    ? resolvePoint(mapMeta, highlightedCastRef.mx, highlightedCastRef.my, highlightedCastRef.x, highlightedCastRef.y)
    : null;

  const spikePt =
    snapshot.spike.status === "planted" ||
    snapshot.spike.status === "defused" ||
    snapshot.spike.status === "exploded"
      ? resolvePoint(mapMeta, snapshot.spike.mx, snapshot.spike.my, snapshot.spike.x, snapshot.spike.y)
      : null;

  return (
    <g className="replay-layers">
      <defs>
        {alivePlayers.map((p) => {
          const pt = resolvePoint(mapMeta, p.mx, p.my, p.x, p.y);
          return (
            <clipPath key={`clip-${p.id}`} id={`replay-clip-${p.id}`}>
              <circle cx={pt.mx} cy={pt.my} r={2.25} />
            </clipPath>
          );
        })}
      </defs>

      {/* Persistent subtle crosshair for deep-linked scouted cast spot */}
      {highlightPt && (
        <g className="replay-scout-anchor" pointerEvents="none">
          <circle
            cx={highlightPt.mx}
            cy={highlightPt.my}
            r={4.2}
            fill="none"
            stroke={HIGHLIGHT_COLOR}
            strokeWidth={0.45}
            strokeDasharray="1.4 1.1"
            opacity={0.75}
          />
          <line x1={highlightPt.mx - 1.6} y1={highlightPt.my} x2={highlightPt.mx + 1.6} y2={highlightPt.my} stroke={HIGHLIGHT_COLOR} strokeWidth={0.35} opacity={0.8} />
          <line x1={highlightPt.mx} y1={highlightPt.my - 1.6} x2={highlightPt.mx} y2={highlightPt.my + 1.6} stroke={HIGHLIGHT_COLOR} strokeWidth={0.35} opacity={0.8} />
        </g>
      )}

      {/* Brief kill tracer lines */}
      {snapshot.activeKills.map(({ event, progress }, idx) => {
        const kPt = resolvePoint(mapMeta, event.kmx, event.kmy, event.kx, event.ky);
        const vPt = resolvePoint(mapMeta, event.vmx, event.vmy, event.vx, event.vy);
        const opacity = Math.max(0.15, 1 - progress);
        return (
          <g key={`kill-${event.tMs}-${idx}`} pointerEvents="none" opacity={opacity}>
            <line
              x1={kPt.mx}
              y1={kPt.my}
              x2={vPt.mx}
              y2={vPt.my}
              stroke={ATTACK_COLOR}
              strokeWidth={0.65}
              strokeDasharray="1.8 1.0"
              strokeLinecap="round"
            />
            <circle cx={vPt.mx} cy={vPt.my} r={1.2 + (reducedMotion ? 0 : progress * 1.4)} fill="none" stroke={ATTACK_COLOR} strokeWidth={0.45} />
          </g>
        );
      })}

      {/* Pulsing ability casts + 3D-to-2D aim rays */}
      {snapshot.activeCasts.map(({ event, progress, highlighted }, idx) => {
        const pt = resolvePoint(mapMeta, event.mx, event.my, event.x, event.y);
        const agentMeta = resolveAgent(catalog, event.agent);
        const color = highlighted ? HIGHLIGHT_COLOR : agentMeta.color;
        const opacity = Math.max(0.2, 1 - progress * 0.85);
        const pulseR = reducedMotion ? 3.8 : 2.6 + progress * 4.4;
        const ray = aimRayEndpoint(pt.mx, pt.my, event.aim, highlighted ? 16 : 11);
        return (
          <g key={`cast-${event.tMs}-${event.playerId}-${idx}`} pointerEvents="none" opacity={opacity}>
            {ray && (
              <>
                <line
                  x1={pt.mx}
                  y1={pt.my}
                  x2={ray.x2}
                  y2={ray.y2}
                  stroke={color}
                  strokeWidth={highlighted ? 0.9 : 0.6}
                  strokeLinecap="round"
                />
                <circle cx={ray.x2} cy={ray.y2} r={highlighted ? 0.85 : 0.6} fill={color} />
              </>
            )}
            <circle
              cx={pt.mx}
              cy={pt.my}
              r={pulseR}
              fill="none"
              stroke={color}
              strokeWidth={highlighted ? 0.8 : 0.5}
            />
            {highlighted && (
              <g>
                <rect
                  x={Math.min(72, Math.max(2, pt.mx - 12))}
                  y={Math.max(2, pt.my - 8.2)}
                  width={24}
                  height={4.2}
                  rx={1}
                  fill="rgba(13, 17, 23, 0.92)"
                  stroke={HIGHLIGHT_COLOR}
                  strokeWidth={0.35}
                />
                <text
                  x={Math.min(84, Math.max(14, pt.mx))}
                  y={Math.max(4.9, pt.my - 5.3)}
                  textAnchor="middle"
                  fill={HIGHLIGHT_COLOR}
                  fontSize="2.2"
                  fontWeight="700"
                >
                  {event.abilityName.slice(0, 14)}
                </text>
              </g>
            )}
          </g>
        );
      })}

      {/* Planted / Defused / Exploded spike marker */}
      {spikePt && (
        <g className="replay-spike-marker" pointerEvents="none">
          {snapshot.spike.status === "planted" && (
            <>
              <circle
                cx={spikePt.mx}
                cy={spikePt.my}
                r={reducedMotion ? 3.5 : 3.8}
                fill="none"
                stroke={snapshot.spike.defusingBy ? DEFENSE_COLOR : HIGHLIGHT_COLOR}
                strokeWidth={0.55}
                className={reducedMotion ? undefined : "replay-spike-pulse"}
              />
              <polygon
                points={`${spikePt.mx},${spikePt.my - 2.1} ${spikePt.mx + 2.1},${spikePt.my} ${spikePt.mx},${spikePt.my + 2.1} ${spikePt.mx - 2.1},${spikePt.my}`}
                fill={HIGHLIGHT_COLOR}
                stroke="#0B0F15"
                strokeWidth={0.35}
              />
            </>
          )}
          {snapshot.spike.status === "defused" && (
            <polygon
              points={`${spikePt.mx},${spikePt.my - 2.2} ${spikePt.mx + 2.2},${spikePt.my} ${spikePt.mx},${spikePt.my + 2.2} ${spikePt.mx - 2.2},${spikePt.my}`}
              fill={DEFUSE_COLOR}
              stroke="#0B0F15"
              strokeWidth={0.35}
            />
          )}
          {snapshot.spike.status === "exploded" && (
            <>
              <circle cx={spikePt.mx} cy={spikePt.my} r={5.5} fill="rgba(255, 70, 85, 0.25)" stroke={ATTACK_COLOR} strokeWidth={0.7} />
              <circle cx={spikePt.mx} cy={spikePt.my} r={2.2} fill={ATTACK_COLOR} />
            </>
          )}
        </g>
      )}

      {/* Eliminated player death X markers (underneath alive markers) */}
      {deadPlayers.map((p) => {
        const pt = resolvePoint(mapMeta, p.mx, p.my, p.x, p.y);
        const sideColor = p.side === "attack" ? ATTACK_COLOR : DEFENSE_COLOR;
        return (
          <g
            key={`dead-${p.id}`}
            className="replay-dead-marker"
            opacity={0.55}
            onMouseEnter={() => onHoverPlayer(p)}
            onMouseLeave={() => onHoverPlayer(null)}
          >
            <circle cx={pt.mx} cy={pt.my} r={1.85} fill="#0D1117" stroke={sideColor} strokeWidth={0.35} />
            <line x1={pt.mx - 1.1} y1={pt.my - 1.1} x2={pt.mx + 1.1} y2={pt.my + 1.1} stroke={sideColor} strokeWidth={0.5} strokeLinecap="round" />
            <line x1={pt.mx + 1.1} y1={pt.my - 1.1} x2={pt.mx - 1.1} y2={pt.my + 1.1} stroke={sideColor} strokeWidth={0.5} strokeLinecap="round" />
          </g>
        );
      })}

      {/* Alive 10-player markers */}
      {alivePlayers.map((p) => {
        const pt = resolvePoint(mapMeta, p.mx, p.my, p.x, p.y);
        const sideColor = p.side === "attack" ? ATTACK_COLOR : DEFENSE_COLOR;
        const agentMeta = resolveAgent(catalog, p.agentName || p.agent);
        const isSelected = selectedPlayerId === p.id;
        const hpFrac = Math.max(0, Math.min(1, p.hp / 100));
        const hpRadius = 2.85;
        const circ = 2 * Math.PI * hpRadius;
        const hpColor = p.hp <= 25 ? "#FF4655" : p.hp <= 55 ? "#F2B544" : "#2ED598";
        const initials = (p.agentName || p.name || "?").slice(0, 2).toUpperCase();

        return (
          <g
            key={`player-${p.id}`}
            className={`replay-player-marker ${isSelected ? "selected" : ""}`}
            onClick={() => onSelectPlayer(p)}
            onMouseEnter={() => onHoverPlayer(p)}
            onMouseLeave={() => onHoverPlayer(null)}
            tabIndex={0}
            role="button"
            aria-label={`${p.name} (${p.agentName}), ${p.side}, ${p.hp} HP`}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onSelectPlayer(p)}
          >
            {isSelected && (
              <circle cx={pt.mx} cy={pt.my} r={4.4} fill="none" stroke="#ECEFF4" strokeWidth={0.45} strokeDasharray="1.2 0.8" />
            )}
            {p.damagedRecently && (
              <circle cx={pt.mx} cy={pt.my} r={4.0} fill="rgba(255, 70, 85, 0.25)" stroke={ATTACK_COLOR} strokeWidth={0.55} />
            )}

            {/* Base disc + team ring */}
            <circle cx={pt.mx} cy={pt.my} r={2.5} fill="#0D1117" stroke={sideColor} strokeWidth={0.65} />

            {/* HP ring arc */}
            <circle
              cx={pt.mx}
              cy={pt.my}
              r={hpRadius}
              fill="none"
              stroke={hpColor}
              strokeWidth={0.45}
              strokeDasharray={`${(circ * hpFrac).toFixed(2)} ${circ.toFixed(2)}`}
              transform={`rotate(-90 ${pt.mx} ${pt.my})`}
              opacity={0.9}
            />

            {/* Agent portrait or 2-letter fallback */}
            {agentMeta.icon ? (
              <image
                href={agentMeta.icon}
                x={pt.mx - 2.25}
                y={pt.my - 2.25}
                width={4.5}
                height={4.5}
                clipPath={`url(#replay-clip-${p.id})`}
                preserveAspectRatio="xMidYMid slice"
              />
            ) : (
              <text
                x={pt.mx}
                y={pt.my + 0.85}
                textAnchor="middle"
                fill="#ECEFF4"
                fontSize="2.1"
                fontWeight="700"
              >
                {initials}
              </text>
            )}

            {/* Spike carrier badge */}
            {p.hasSpike && (
              <polygon
                points={`${pt.mx + 2.4},${pt.my - 3.3} ${pt.mx + 3.5},${pt.my - 2.2} ${pt.mx + 2.4},${pt.my - 1.1} ${pt.mx + 1.3},${pt.my - 2.2}`}
                fill={HIGHLIGHT_COLOR}
                stroke="#0B0F15"
                strokeWidth={0.3}
              />
            )}
          </g>
        );
      })}
    </g>
  );
}
