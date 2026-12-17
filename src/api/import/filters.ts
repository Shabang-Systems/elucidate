// PowerPoint names the starting edge of the moving wipe. Elucidate clips
// from the same fixed edge for both increasing and decreasing visibility.
export function appearanceFilters(entering: boolean): Record<string, string> {
  return entering ? {
    fade: "fade", wipe: "wipe(left)", wipeRight: "wipe(right)", wipeTop: "wipe(up)", wipeBottom: "wipe(down)",
  } : {
    fade: "fade", wipe: "wipe(right)", wipeRight: "wipe(left)", wipeTop: "wipe(down)", wipeBottom: "wipe(up)",
  };
}
