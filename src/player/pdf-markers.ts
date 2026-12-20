import { markerType } from "../api/list";
import paper from "../api/media/pdf-geometry";
import type { Run } from "../api/morph/fragments";
import { glyphContours } from "../api/morph/glyph";
import { textTracking, type Typography } from "../api/style";

// Local marker fonts cannot travel as PDF text. Cache the unpainted outline
// per document so every row can reuse it at its own position and opacity.
export class PdfMarkers {
  private readonly paths = new Map<string, string>();

  path(run: Run, body: Typography) {
    const { font, face, fontWeight, fontWidth, size } = markerType(body);
    const key = JSON.stringify([font, face, fontWeight, fontWidth, size, textTracking(body), run.marker, run.baseline, run.text]);
    const cached = this.paths.get(key);
    if (cached !== undefined) return cached;
    const outlines = glyphContours({ ...run, x: 0, y: 0 }, body, 384);
    const d = outlines.map(({ points }) => {
      const path = new paper.Path("M" + points.map(p => p.x + "," + p.y).join("L") + "Z");
      path.simplify(size / 256);
      return path.pathData;
    }).join("");
    this.paths.set(key, d);
    return d;
  }
}
