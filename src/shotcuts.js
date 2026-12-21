// "mod" resolves to Command on macOS and Control on Windows.
export const SHORTCUTS = /** @type {const} */ ({
  views: {
    player: {
      next: ["arrowright", "arrowdown", " ", "enter", "pagedown"],
      previous: ["arrowleft", "arrowup", "backspace", "pageup"],
      blackout: ["b", "."], exit: ["escape"], restart: ["home"], branch: ["tab"],
    },
    files: { create: "mod+n", window: "mod+shift+n", open: "mod+o", export: "mod+alt+e" },
    editor: {
      present: ["mod+enter", "f5"], templates: "tab",
      animation: "shift+tab", toggleMinimap: "mod+shift+m",
      toggleTree: "mod+shift+u",
      nudge: ["left", "right", "up", "down", "shift+left", "shift+right", "shift+up", "shift+down"],
      deleteSelection: ["delete", "backspace"],
      cut: "mod+x", copy: "mod+c", paste: "mod+v",
      group: "mod+g", ungroup: "mod+shift+g", leaveGroup: "escape",
      joinPaths: "mod+j",
      undo: "mod+z",
      redo: ["mod+shift+z", "ctrl+y"],
      slide: "s", frame: "f",
      rectangle: "r", circle: "c",
      pen: "p", bend: "u", sketch: "b", line: "l",
      text: "t", math: "m", html: "e", svg: "g", image: "i", pdf: "d",
      cancelPlacement: "escape", parentFrame: "escape",
      select: "v", resize: "k",
      pan: "h",
      temporaryPan: "space",
      zoomIn: ["mod+equal", "mod+shift+equal", "mod+add"],
      zoomOut: ["mod+minus", "mod+subtract"],
      resetView: "mod+0",
    },
  },
  components: {
    recent: { previous: "ArrowUp", next: "ArrowDown" },
    tutorial: { previous: "arrowleft", next: "arrowright", close: "escape", accept: "enter" },
    templates: { previous: "ArrowUp", next: "ArrowDown", accept: "Enter" },
    widget: { close: "escape", remove: ["delete", "backspace"] },
    edge: { close: "escape", unlink: ["delete", "backspace"] },
    animation: {
      visibility: "i", handle: "a", measure: "m", emphasis: "e", connect: "c", bend: "u", select: "v", resize: "k", pan: "h",
      previous: "left", next: "right", insert: "shift+right", play: "space", trigger: "enter", leave: "escape",
    },
    bottom: { previous: "ArrowUp", next: "ArrowDown", close: "Escape" },
    properties: {},
    textFormat: {
      bold: "mod+b", italic: "mod+i", underline: "mod+u", strikethrough: "mod+shift+x",
      left: "mod+shift+l", center: "mod+shift+e", right: "mod+shift+r",
    },
    objectMenu: { previous: "ArrowUp", next: "ArrowDown", close: "Escape" },
    numberField: { fine: "shiftKey" },
    textBox: { unfocus: "Escape", indent: "]", outdent: "[", nextItem: "Enter", continuation: "shiftKey" },
    minimap: { close: "escape" },
    canvas: {
      panHorizontal: "shiftKey",
      panVertical: "altKey",
      cancelPath: "escape",
      finishPath: "enter",
      constrainLine: "shiftKey", constrainRectangle: "shiftKey",
      constrainMove: "shiftKey",
      toggleSelection: "shiftKey",
      resizeFromCenter: "altKey",
      duplicate: "altKey",
      pullAnchor: "altKey", separateTangent: "altKey", splitWaypoint: "altKey",
      bypassDragSnap: "shiftKey",
      bypassSnap: "altKey",
    },
    undoTree: {
      previous: "up",
      next: "down",
      parent: "left",
      child: "right",
      close: "escape",
    },
  },
});

/** @param {string} binding */
export function shortcutLabel(binding) {
  const mac = navigator.platform.startsWith("Mac");
  return binding.toUpperCase()
    .replace("MOD+", mac ? "⌘" : "Ctrl+")
    .replace("SHIFT+", mac ? "⇧" : "Shift+")
    .replace("DELETE", "⌫");
}
