"""Compare native-resolution stage captures with decoded reference frames."""

import argparse
import csv
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("movie", type=Path)
parser.add_argument("directory", type=Path)
parser.add_argument("--motion", action="store_true", help="Compare pixel changes between successive samples")
args = parser.parse_args()
movie, directory = args.movie, args.directory
samples = sorted(json.loads((directory / "samples.json").read_text()))
if not samples or len(samples) != len({sample[0] for sample in samples}):
    raise ValueError("Expected unique, nonempty reference frame numbers")

# Preserve decoded frame numbers even for variable-rate recordings. Select
# contiguous ranges together to keep the filter small for long transitions.
ranges = []
for frame, *_ in samples:
    if ranges and frame == ranges[-1][1] + 1:
        ranges[-1][1] = frame
    else:
        ranges.append([frame, frame])
    if not (directory / f"{frame}.png").is_file():
        raise FileNotFoundError(f"Missing capture for frame {frame}")
# FFmpeg limits expression depth. Pair adjacent terms so a sparse list
# of hundreds of holds does not become a single left-deep addition.
terms = [f"between(n,{first},{last})" for first, last in ranges]
while len(terms) > 1:
    terms = [f"({'+'.join(terms[i:i+2])})" for i in range(0, len(terms), 2)]
selection = terms[0]
command = [
    "ffmpeg", "-v", "error", "-i", str(movie), "-map", "0:v:0",
    "-vf", f"select='{selection}'", "-fps_mode", "passthrough",
    "-frames:v", str(len(samples)), "-f", "rawvideo", "-pix_fmt", "rgb24", "-",
]
metadata = subprocess.check_output([
    "ffprobe", "-v", "error", "-select_streams", "v:0",
    "-show_entries", "stream=width,height", "-of", "json", str(movie),
])
video = json.loads(metadata)["streams"][0]
width, height = video["width"], video["height"]
writer = csv.writer(sys.stdout)
fields = ["frame", "slide", "build", "progress", "mean_abs_rgb", "changed_pixels", "max_channel_error"]
motion_fields = [
    "reference_motion", "capture_motion", "shared_motion",
    "reference_change", "capture_change", "motion_error",
    "peak_motion_error", "peak_x", "peak_y",
]
writer.writerow(fields + (motion_fields if args.motion else []))
tile_size = 6
previous = None
with subprocess.Popen(command, stdout=subprocess.PIPE) as decoder:
    for sample in samples:
        frame = sample[0]
        raw = decoder.stdout.read(width * height * 3)
        if len(raw) != width * height * 3:
            raise ValueError(f"Missing reference frame {frame}")
        reference = np.frombuffer(raw, np.uint8).reshape(height, width, 3)
        with Image.open(directory / f"{frame}.png") as image:
            if image.size != (width, height):
                raise ValueError(f"Unexpected capture size {image.size} at frame {frame}")
            rgb = image.convert("RGB")
            capture = np.asarray(rgb, np.int16)
        delta = np.abs(capture - reference)
        row = [*sample, delta.mean(), np.any(delta, axis=2).sum(), delta.max()]
        if args.motion:
            # Compare signed changes over small regions too. A slow fade can
            # stay below the threshold on every refresh. Average both sources
            # identically so static differences cancel between samples.
            movie_tiles = np.asarray(Image.fromarray(reference).reduce(tile_size), np.int16)
            stage_tiles = np.asarray(rgb.reduce(tile_size), np.int16)
            if previous is None:
                row.extend([""] * len(motion_fields))
            else:
                before, prior_capture, before_tiles, prior_tiles = previous
                expected = np.any(np.abs(reference - before) > 60, axis=2)
                actual = np.any(np.abs(capture - prior_capture) > 60, axis=2)
                row.extend([expected.sum(), actual.sum(), (expected & actual).sum()])
                movie_change = movie_tiles - before_tiles
                stage_change = stage_tiles - prior_tiles
                # A small missing object can disappear in a whole-slide mean.
                errors = np.abs(movie_change - stage_change).mean(axis=2)
                y, x = np.unravel_index(errors.argmax(), errors.shape)
                peak = errors[y, x]
                row.extend([np.abs(movie_change).mean(), np.abs(stage_change).mean(), errors.mean(),
                            peak, x * tile_size if peak else "", y * tile_size if peak else ""])
            previous = reference.astype(np.int16), capture, movie_tiles, stage_tiles
        writer.writerow(row)
    if decoder.wait():
        raise subprocess.CalledProcessError(decoder.returncode, command)
