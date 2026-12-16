export function colorChannels(hex: string, grayHue = 0) {
  const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const [r, g, b] = rgb.map(n => n / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const lightness = (max + min) / 2;
  let hue = grayHue;
  if (delta) {
    const sector = max === r ? (g - b) / delta : max === g ? 2 + (b - r) / delta : 4 + (r - g) / delta;
    hue = (sector * 60 + 360) % 360;
  }
  return {
    rgb,
    hsv: [hue, max ? 100 * delta / max : 0, max * 100],
    hsl: [hue, delta ? 100 * delta / (1 - Math.abs(2 * lightness - 1)) : 0, lightness * 100],
  };
}

export function colorHex(model: "rgb" | "hsv" | "hsl", values: number[]) {
  let rgb = values;
  if (model !== "rgb") {
    const [hue, saturation, level] = values;
    const fraction = level / 100;
    const chroma = (model === "hsv" ? fraction : 1 - Math.abs(2 * fraction - 1)) * saturation / 100;
    const max = model === "hsv" ? fraction : fraction + chroma / 2;
    rgb = [5, 3, 1].map(offset => {
      const k = (offset + hue / 60) % 6;
      return 255 * (max - chroma * Math.max(0, Math.min(k, 4 - k, 1)));
    });
  }
  return "#" + rgb.map(n => Math.round(n).toString(16).padStart(2, "0")).join("").toUpperCase();
}
