"""Map outline rebuilt from player positions, and the projection from game cm to the 0..100 map box.

No Riot art. We bin every position seen on a map into a coarse grid and draw the occupied cells.
Orientation follows the game's own minimap convention: screen right is game +y, screen up is game +x.
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np

GRID = 64          # cells along the longer side
MIN_COUNT = 3      # positions needed for a cell to count as walkable
PAD = 4.0          # blank margin inside the 0..100 box


@dataclass(frozen=True)
class MapShape:
    umin: float    # screen-right axis (game y), cm
    vmin: float    # screen-up axis (game x), cm
    cell: float    # cm per grid cell
    scale: float   # box units per cm
    off_x: float   # box offset so the shape is centred
    off_y: float
    cells: np.ndarray  # bool [rows (screen down), cols (screen right)]

    def project(self, x: float, y: float) -> tuple[float, float]:
        """Game (x, y) in cm to (mx, my) in the 0..100 box, my growing downward."""
        u, v = y, x
        mx = self.off_x + (u - self.umin) * self.scale
        my = 100 - (self.off_y + (v - self.vmin) * self.scale)
        return float(np.clip(mx, 0, 100)), float(np.clip(my, 0, 100))

    def path(self) -> str:
        """SVG path of occupied cells, merged into horizontal runs, in 0..100 box units."""
        step = self.cell * self.scale
        parts: list[str] = []
        rows, cols = self.cells.shape
        for r in range(rows):
            c = 0
            while c < cols:
                if not self.cells[r, c]:
                    c += 1
                    continue
                start = c
                while c < cols and self.cells[r, c]:
                    c += 1
                x0 = self.off_x + start * step
                y0 = 100 - self.off_y - (rows - r) * step
                w = (c - start) * step + 0.08  # tiny overlap so rows fuse into one shape
                parts.append(f"M{x0:.2f} {y0:.2f}h{w:.2f}v{step + 0.08:.2f}h-{w:.2f}z")
        return "".join(parts)


def build_shape(xs: np.ndarray, ys: np.ndarray, grid: int = GRID, min_count: int = MIN_COUNT) -> MapShape:
    """Outline from raw positions (game x, y in cm)."""
    xs = np.asarray(xs, dtype=float)
    ys = np.asarray(ys, dtype=float)
    ok = np.isfinite(xs) & np.isfinite(ys)
    u, v = ys[ok], xs[ok]
    if u.size:
        # kills and damages carry far-off sentinel positions; drop what lies well outside the bulk
        keep = np.ones(u.size, dtype=bool)
        for a in (u, v):
            lo, hi = np.percentile(a, [5, 95])
            pad = 0.35 * (hi - lo)
            keep &= (a >= lo - pad) & (a <= hi + pad)
        u, v = u[keep], v[keep]
    if u.size == 0:
        return MapShape(0, 0, 1, 1, PAD, PAD, np.zeros((1, 1), dtype=bool))
    umin, umax = np.percentile(u, [0.1, 99.9])
    vmin, vmax = np.percentile(v, [0.1, 99.9])
    span = max(umax - umin, vmax - vmin, 1.0)
    cell = span / grid
    ncols = int(np.ceil((umax - umin) / cell)) + 1
    nrows = int(np.ceil((vmax - vmin) / cell)) + 1
    ci = np.clip(((u - umin) / cell).astype(int), 0, ncols - 1)
    ri = np.clip(((v - vmin) / cell).astype(int), 0, nrows - 1)
    counts = np.zeros((nrows, ncols), dtype=int)
    np.add.at(counts, (ri, ci), 1)
    walk = counts >= min_count
    # close one-cell holes so the outline reads as rooms, not dust
    padded = np.pad(walk, 1)
    grown = np.zeros_like(walk)
    for dr in (-1, 0, 1):
        for dc in (-1, 0, 1):
            grown |= padded[1 + dr: 1 + dr + nrows, 1 + dc: 1 + dc + ncols]
    closed = np.pad(grown, 1, constant_values=True)
    shrunk = np.ones_like(walk)
    for dr in (-1, 0, 1):
        for dc in (-1, 0, 1):
            shrunk &= closed[1 + dr: 1 + dr + nrows, 1 + dc: 1 + dc + ncols]
    walk = shrunk | walk
    cells = walk[::-1]  # row 0 is the top of the screen
    scale = (100 - 2 * PAD) / (max(nrows, ncols) * cell)
    off_x = (100 - ncols * cell * scale) / 2
    off_y = (100 - nrows * cell * scale) / 2
    return MapShape(float(umin), float(vmin), float(cell), float(scale), float(off_x), float(off_y), cells)
