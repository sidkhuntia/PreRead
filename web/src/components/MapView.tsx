import type { ReactNode } from "react";

/** The shared map: outline rebuilt from player positions, with whatever markers the tab draws on top. */
export function MapView({ outline, note, children }: { outline: string | null; note: string; children: ReactNode }) {
  return (
    <section className="map" aria-label="Map">
      <svg viewBox="0 0 100 100" role="img" aria-label="Map outline with numbered markers">
        {outline ? <path className="outline" d={outline} /> : <path className="outline" d="M10 20 L45 8 L90 22 L92 70 L60 92 L18 80 Z" />}
        {children}
      </svg>
      <p className="note">{outline ? "Outline rebuilt from where players stood, shot and died on this map. " : "Placeholder outline. "}{note}</p>
    </section>
  );
}
