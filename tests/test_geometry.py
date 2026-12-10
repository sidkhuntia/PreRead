import numpy as np

from preread.service.geometry import build_shape
from preread.service.names import canonical_agents, display_name


def test_pins_land_inside_outline():
    rng = np.random.default_rng(0)
    # an L-shaped walkable area in game cm
    a = rng.uniform([0, 0], [4000, 1000], size=(4000, 2))
    b = rng.uniform([0, 0], [1000, 4000], size=(4000, 2))
    pts = np.vstack([a, b])
    shape = build_shape(pts[:, 0], pts[:, 1])
    step = shape.cell * shape.scale
    rows, cols = shape.cells.shape
    inside = 0
    for x, y in pts[::20]:
        mx, my = shape.project(x, y)
        c = min(max(int((mx - shape.off_x) / step), 0), cols - 1)
        r = min(max(int((my - (100 - shape.off_y - rows * step)) / step), 0), rows - 1)
        inside += bool(shape.cells[r, c])
    assert inside / len(pts[::20]) > 0.97
    assert 0 <= shape.project(0, 0)[0] <= 100
    # screen up is game +x: larger x gives a smaller my
    assert shape.project(3500, 500)[1] < shape.project(500, 500)[1]
    # screen right is game +y
    assert shape.project(500, 3500)[0] > shape.project(500, 500)[0]
    assert shape.path().startswith("M")


def test_empty_positions_do_not_crash():
    assert build_shape(np.array([]), np.array([])).path() == ""


def test_display_names():
    assert display_name("toxic-screen") == "Toxic Screen"
    assert display_name("viper's-pit") == "Viper's Pit"
    assert display_name("tour-de-force") == "Tour De Force"


def test_canonical_agent_is_the_common_one():
    import pandas as pd
    df = pd.DataFrame({"ability": ["x"] * 3, "agent": ["viper", "viper", "omen"]})
    assert canonical_agents(df) == {"x": "viper"}


def test_far_off_positions_do_not_shrink_the_map():
    rng = np.random.default_rng(1)
    pts = rng.uniform([0, 0], [4000, 3000], size=(6000, 2))
    junk = np.array([[50000.0, -50000.0]] * 80)  # about 1.3 percent of positions
    shape = build_shape(*np.vstack([pts, junk]).T)
    assert shape.cell < 100  # the grid is sized to the real area, not stretched to the junk
    assert shape.cells.sum() > 0.5 * shape.cells.size
