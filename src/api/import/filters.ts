// PowerPoint names the starting edge of the moving wipe. Elucidate clips
// from the same fixed edge for both increasing and decreasing visibility.
export function appearanceFilters(entering: boolean): Record<string, string> {
  const blinds = { blindsHorizontal: "blinds(horizontal)", blindsVertical: "blinds(vertical)" };
  return entering ? {
    ...blinds,
    fade: "fade", wipe: "wipe(left)", wipeRight: "wipe(right)", wipeTop: "wipe(up)", wipeBottom: "wipe(down)",
  } : {
    ...blinds,
    fade: "fade", wipe: "wipe(right)", wipeRight: "wipe(left)", wipeTop: "wipe(down)", wipeBottom: "wipe(up)",
  };
}
