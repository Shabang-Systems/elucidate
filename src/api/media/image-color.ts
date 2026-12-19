import type { ObjectStyle } from "../style";

// Mix toward luminance before applying contrast and brightness. A single
// sRGB matrix keeps alpha intact and clips channels only at the end.
export function imageColorMatrix(style?: Pick<ObjectStyle, "brightness" | "contrast" | "grayscale">) {
  if (!style?.brightness && !style?.contrast && !style?.grayscale) return;
  const percent = (n = 0) => Math.max(-1, Math.min(1, n / 100));
  const gray = Math.max(0, percent(style.grayscale));
  const contrast = percent(style.contrast);
  // At maximum contrast the ramp is a step between adjacent 8-bit levels.
  const slope = contrast <= 0 ? 1 + contrast : 1 / Math.max(1 / 512, 1 - contrast);
  const bias = (1 - slope + percent(style.brightness) * (1 + slope)) / 2;
  const keep = (1 - gray) * slope;
  const [r, g, b] = [.2126, .7152, .0722].map(weight => weight * gray * slope);
  return [
    r + keep, g, b, 0, bias,
    r, g + keep, b, 0, bias,
    r, g, b + keep, 0, bias,
    0, 0, 0, 1, 0,
  ];
}
