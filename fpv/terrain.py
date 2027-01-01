"""Build 12 km terrain patches and optional diagnostics from Mapzen Skadi HGT files."""

import argparse
import array
import base64
import gzip
from html import escape
import json
import math
import sys
from pathlib import Path

SIZE = 3601
VOID = -32768
STEP = 62.5


def read_hgt(filename, size=SIZE):
    """Read signed big-endian heights. Bound decompression before allocating."""
    if size < 2 or size > SIZE:
        raise ValueError("Invalid HGT grid size")
    expected = 2 * size * size
    path = Path(filename)
    with gzip.open(path, "rb") if path.suffix == ".gz" else path.open("rb") as stream:
        raw = stream.read(expected + 1)
    if len(raw) != expected:
        raise ValueError(f"{path.name}: expected {expected} uncompressed bytes")
    heights = array.array("h")
    heights.frombytes(raw)
    if sys.byteorder == "little":
        heights.byteswap()
    return heights


def tile_name(lat, lon):
    return f"{'S' if lat < 0 else 'N'}{abs(lat):02}{'W' if lon < 0 else 'E'}{abs(lon):03}.hgt"


def sampler(filename, lat, lon, size=SIZE):
    """Each whole-degree boundary belongs to the tile immediately north/east."""
    paths = Path(filename)
    home = math.floor(lat), math.floor(lon)
    cache = {}

    def sample(y, x):
        key = south, west = math.floor(y), math.floor(x)
        if key not in cache:
            name = tile_name(*key)
            path = paths if key == home else paths.with_name(name)
            if key != home and not path.exists():
                path = path.with_suffix(".hgt.gz")
            cache[key] = read_hgt(path, size)
        row = round((south + 1 - y) * (size - 1))
        col = round((x - west) * (size - 1))
        value = cache[key][row * size + col]
        return None if value == VOID else value

    return sample


def patch(name, filename, lat, lon, *, radius=96, step=STEP, size=SIZE):
    sample = sampler(filename, lat, lon, size)
    dy, dx = step / 111320, step / (111320 * math.cos(math.radians(lat)))
    if abs(lat) + radius * dy >= 90 or abs(lon) + radius * dx >= 180:
        raise ValueError("Patch crosses pole or antimeridian")
    heights, missing = array.array("h"), []
    extent = range(-radius, radius + 1)
    for y in extent:
        for x in extent:
            height = sample(lat - y * dy, lon + x * dx)
            if height is None:
                missing.append(len(heights))
                height = VOID
            heights.append(height)
    if sys.byteorder != "little":
        heights.byteswap()
    return {
        "name": name,
        "lat": lat,
        "lon": lon,
        "side": radius * 2 + 1,
        "step": step,
        "unit": "m",
        "source": "Mapzen Skadi HGT",
        "northFirst": True,
        "bounds": {
            "west": lon - radius * dx,
            "east": lon + radius * dx,
            "north": lat + radius * dy,
            "south": lat - radius * dy,
        },
        "missing": missing,
        "noData": VOID,
        "samples": base64.b64encode(heights).decode(),
    }


def diagnostics(grid, interval=10, jump=100, simplified=None):
    """Linear edge interpolation, omitting cells with missing corners."""
    if not (interval >= 1 and jump > 0):
        raise ValueError("Invalid interval")
    values = [v for row in grid for v in row if v is not None]
    if not values:
        raise ValueError("No height samples")
    low, high = min(values), max(values)
    layers = [[z, min(z + interval, high)] for z in range(low, high, interval)]
    lines, steps, worst = [], [], None
    for y, row in enumerate(grid):
        for x, z in enumerate(row):
            if z is None:
                continue
            if simplified is not None and (v := simplified[y][x]) is not None:
                delta = abs(v - z)
                if worst is None or delta > worst["error"]:
                    worst = {"x": x, "y": y, "error": delta}
            for i, j in ((x + 1, y), (x, y + 1)):
                if (
                    j < len(grid)
                    and i < len(row)
                    and (v := grid[j][i]) is not None
                    and abs(v - z) >= jump
                ):
                    steps.append([[x, y], [i, j], v - z])
            if x + 1 >= len(row) or y + 1 >= len(grid):
                continue
            corners = [
                (x, y, z),
                (x + 1, y, row[x + 1]),
                (x + 1, y + 1, grid[y + 1][x + 1]),
                (x, y + 1, grid[y + 1][x]),
            ]
            zs = [p[2] for p in corners]
            if None in zs:
                continue
            for level in range(
                (min(zs) // interval + 1) * interval, max(zs) + 1, interval
            ):
                hits = []
                for (a, b, c), (d, e, f) in zip(corners, corners[1:] + corners[:1]):
                    if min(c, f) < level <= max(c, f):
                        k = (level - c) / (f - c)
                        hits.append([a + k * (d - a), b + k * (e - b)])
                if len(hits) == 4 and ((sum(zs) / 4 >= level) != (z >= level)):
                    hits = hits[1:] + hits[:1]
                for a, b in zip(hits[::2], hits[1::2]):
                    if a != b:
                        lines.append([level, a, b])
    return dict(
        width=len(grid[0]),
        height=len(grid),
        layers=layers,
        contours=lines,
        steps=steps,
        maximum=worst,
    )


def survey(tile, interval, jump):
    samples = array.array("h")
    samples.frombytes(base64.b64decode(tile["samples"]))
    if sys.byteorder != "little":
        samples.byteswap()
    n = tile["side"]
    grid = [
        [None if h == VOID else h for h in samples[i : i + n]]
        for i in range(0, len(samples), n)
    ]
    simplified = [
        [grid[2 * (y // 2)][2 * (x // 2)] for x in range(n)] for y in range(n)
    ]
    return {
        "name": tile["name"],
        "step": tile["step"],
        "approximation": "2x2 NW",
        **diagnostics(grid, interval, jump, simplified),
    }


def survey_svg(report):
    """Overlay threshold violations in red, retaining exact sample positions."""
    head = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 {report["width"] + 1} {report["height"] + 1}">'
    lines = [head, f"<title>{escape(report.get('name', ''))}</title>"]
    for key, color, stroke in (
        ("contours", "#458288", 0.05),
        ("steps", "#d03924", 0.3),
    ):
        lines.append(
            f'<g id="{key}" stroke="{color}" stroke-width="{stroke}" stroke-linecap="round">'
        )
        for entry in report[key]:
            value, (x, y), (u, v) = (
                entry if key == "contours" else (entry[-1], *entry[:2])
            )
            lines.append(
                f'<path d="M{x:.4f} {y:.4f}L{u:.4f} {v:.4f}"><title>({x:g},{y:g}) → ({u:g},{v:g}) · {value:g} m</title></path>'
            )
        lines.append("</g>")
    lines.append("</svg>")
    return "\n".join(lines)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("yosemite")
    parser.add_argument("lauterbrunnen")
    parser.add_argument(
        "--survey",
        type=Path,
        help="Optional JSON and SVG maps of contours, layers and steep edges",
    )
    parser.add_argument("--interval", type=int, default=10)
    parser.add_argument("--jump", type=int, default=100)
    opts = parser.parse_args()
    result = [
        patch("Йосемити", opts.yosemite, 37.744, -119.589),
        patch("Лаутербруннен", opts.lauterbrunnen, 46.57, 7.907),
    ]
    if opts.survey:
        reports = [survey(t, opts.interval, opts.jump) for t in result]
        opts.survey.write_text(
            json.dumps(reports, ensure_ascii=False), encoding="utf-8"
        )
        for index, report in enumerate(reports):
            path = opts.survey.with_suffix(f".{index}.svg")
            path.write_text(survey_svg(report), encoding="utf-8")
    Path(__file__).with_name("data").joinpath("terrain.json").write_text(
        json.dumps(result, ensure_ascii=False)
    )
