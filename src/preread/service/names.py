"""Plain display names for abilities and agents, and a canonical agent per ability."""
from __future__ import annotations

import pandas as pd

_SMALL = {"of", "the", "and"}


def display_name(slug: str) -> str:
    """'viper's-pit' -> "Viper's Pit", 'toxic-screen' -> 'Toxic Screen'."""
    words = [w for w in str(slug).replace("_", "-").split("-") if w]
    out = []
    for i, w in enumerate(words):
        out.append(w if (w in _SMALL and i) else w[:1].upper() + w[1:])
    return " ".join(out)


def canonical_agents(casts: pd.DataFrame) -> dict[str, str]:
    """Most common agent per ability. A few casts carry the wrong agent from player attribution."""
    counts = casts.groupby(["ability", "agent"]).size().reset_index(name="n")
    best = counts.sort_values("n", ascending=False).drop_duplicates("ability")
    return dict(zip(best["ability"], best["agent"], strict=False))
