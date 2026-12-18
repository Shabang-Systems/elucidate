// Canvas filters can accept the SVG URL yet ignore its color matrix.
// Apply PDF.js's luminosity coefficients and transfer table to a copy.
export function maskPixels(source, x, y, width, height, subtype, transfer) {
  const pixels = source.getContext("2d").getImageData(x, y, width, height);
  const data = pixels.data;
  for (let i = 0; i < data.length; i += 4) {
    const alpha = subtype === "Luminosity"
      ? Math.round(.3 * data[i] + .59 * data[i + 1] + .11 * data[i + 2])
      : data[i + 3];
    data[i + 3] = transfer ? transfer[alpha] : alpha;
  }
  return pixels;
}
