import base64
import gzip
import struct
import sys
import tempfile
import unittest
from pathlib import Path
from xml.etree import ElementTree

sys.path.insert(0, str(Path(__file__).parents[1] / "fpv"))
from terrain import VOID, diagnostics, patch, read_hgt, sampler, survey_svg


class Terrain(unittest.TestCase):
    def test_signed_and_borders(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "N00E000.hgt.gz"
            p.write_bytes(
                gzip.compress(struct.pack(">9h", 20, 21, 22, 10, -12, 12, 0, VOID, 2))
            )
            q = Path(d) / "N00E001.hgt"
            q.write_bytes(struct.pack(">9h", 22, 23, 24, 12, 13, 14, 2, 3, 4))
            h = sampler(p, 0.5, 0.5, 3)
            self.assertEqual(h(0.5, 0.5), -12)
            self.assertIsNone(h(0, 0.5))
            self.assertEqual([h(0.5, v) for v in (0.5, 1, 1.5)], [-12, 12, 13])
            tile = patch("Slope", q, 0.5, 1, radius=1, size=3, step=0.49 * 111320)
            self.assertEqual(
                struct.unpack("<9h", base64.b64decode(tile["samples"])),
                (21, 22, 23, -12, 12, 13, VOID, 2, 3),
            )
            self.assertEqual(tile["missing"], [6])
            self.assertEqual(patch("a", p, 0.5, 0.5, radius=1, size=3)["step"], 62.5)
            q.write_bytes(b"x" * 16)
            with self.assertRaises(ValueError):
                read_hgt(q, 3)

    def test_svg(self):
        report = diagnostics([[0, 0, 0], [0, 500, 0], [0, 0, 0]])
        chart = ElementTree.fromstring(survey_svg({**report, "name": "A & B"}))
        self.assertEqual(len(chart.find(".//*[@id='steps']")), 4)
        self.assertIn("500 m", chart.find(".//*[@id='steps']")[0][0].text)

    def test_slope(self):
        grid = [[0, 25, 50]] * 2
        r = diagnostics(grid, 10, 20, [[0, 25, 50], [0, 25, 41]])
        self.assertEqual(len(r["layers"]), 5)
        self.assertEqual(
            [round(c[1][0], 2) for c in r["contours"]], [0.4, 0.8, 1.2, 1.6, 2]
        )
        self.assertEqual(r["maximum"], dict(x=2, y=1, error=9))
        self.assertEqual(
            len(diagnostics([[0, 0, 0], [0, 500, 0], [0, 0, 0]])["steps"]), 4
        )


if __name__ == "__main__":
    unittest.main()
