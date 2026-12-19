"""Exercise the visual comparison CLI with a lossless reference movie."""

import csv
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from PIL import Image


class MotionComparison(unittest.TestCase):
    def test_slow_fades_and_static_differences(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            # Odd dimensions also exercise the partial tiles on two edges.
            for frame, level in enumerate([100, 110, 120, 130, 130]):
                Image.new("RGB", (17, 13), (level,) * 3).save(root / f"{frame}.png")
            movie = root / "reference.mkv"
            subprocess.run([
                "ffmpeg", "-v", "error", "-i", str(root / "%d.png"),
                "-c:v", "ffv1", "-pix_fmt", "bgr0", str(movie),
            ], check=True)
            samples = []
            for frame, level in enumerate([100, 110, 100, 100, 100]):
                Image.new("RGB", (17, 13), (level,) * 3).save(root / f"{frame}.png")
                samples.append([frame, 1, 1, frame / 4])
            (root / "samples.json").write_text(json.dumps(samples))
            command = [sys.executable, str(Path(__file__).with_name("compare.py")), "--motion", str(movie), directory]
            result = subprocess.check_output(command, text=True)
            rows = list(csv.DictReader(result.splitlines()))
            self.assertEqual(rows[0]["motion_error"], "")
            self.assertTrue(all(row["reference_motion"] == "0" for row in rows[1:]))
            self.assertEqual([float(row["reference_change"]) for row in rows[1:]], [10, 10, 10, 0])
            self.assertEqual([float(row["capture_change"]) for row in rows[1:]], [10, 10, 0, 0])
            self.assertEqual([float(row["motion_error"]) for row in rows[1:]], [0, 20, 10, 0])
            self.assertEqual(float(rows[-1]["mean_abs_rgb"]), 30)
            self.assertEqual(rows[-1]["peak_x"], "")
            # A missed reveal in only the partial tile at bottom right.
            image = Image.open(root / "4.png")
            image.paste((200, 200, 200), (12, 12, 17, 13))
            image.save(root / "4.png")
            result = subprocess.check_output(command, text=True)
            last = list(csv.DictReader(result.splitlines()))[-1]
            self.assertEqual((last["peak_x"], last["peak_y"]), ("12", "12"))
            self.assertEqual(float(last["peak_motion_error"]), 100)
            self.assertAlmostEqual(float(last["motion_error"]), 100 / 9)


if __name__ == "__main__":
    unittest.main()
