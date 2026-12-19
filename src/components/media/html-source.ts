// Apply the script and network policy before parsing
// any authored CSS, including styles from a hand-edited Org source block.
export const sandboxHead = `<!doctype html>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<style>html,body{margin:0;height:100%;overflow:hidden}body{font-family:Arial,sans-serif}</style>`;

// Projection already interpolates each pose. A CSS transition would
// animate a second time between samples, even when jumping to a frame.
export const playbackHead = sandboxHead + "<style>*{transition:none!important}</style>";

export const htmlSource = new WeakMap<HTMLIFrameElement, string>();
