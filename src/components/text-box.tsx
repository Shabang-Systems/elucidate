import { GradientPaint } from "./gradient";
import { visualLines } from "../api/list";
import { pageField } from "../api/page-number";
import { displayGlyphs, glyphSpans, pdfBaseline } from "../api/media/pdf-glyphs";
import { fontStack, resolvedFont, sourceGlyphs, useDocumentFonts } from "../api/media/document-fonts";
import { useCel } from "./cels/use-cel";
import { toggleParagraph } from "../api/cels/author";
import { revealRuns } from "../api/cels/text-steps";
import { selectGroups } from "../api/groups";
import { ListMarkers } from "./list-markers";
import { displayText } from "../api/references";
import { SHORTCUTS } from "../shotcuts.js";
import { useId, useLayoutEffect, useRef, useState } from "react";
import type { Box, Reveal } from "../api/scene";
import { layoutRuns, measureTextHeight, naturalTextSize, runFont, textLayout, textPaint, textStyle } from "./text-metrics";
import { defaultType, type ObjectStyle } from "../api/style";
import { useTextEdit } from "./use-text-edit";
import { useAppSelector } from "../api/store";
import { STRINGS } from "../assets/strings.js";

type TextBoxProps = { pdf?: string; pdfPage?: number; pdfIndex?: number; ghost?: boolean; paragraphs?: number[]; reveal?: Reveal; appearance: ObjectStyle; id: string; box: Box; text: string; interactive?: boolean };

// A subset already contains the original weight and slant. Only synthesize
// the axes that an edit could add to the imported face.
const synthesis = { regular: "weight style", bold: "style", italic: "weight", boldItalic: "none" } as const;

export default function TextBox({ pdf, pdfPage, pdfIndex, ghost, paragraphs, reveal, appearance, id, box, text, interactive }: TextBoxProps) {
  const editing = useAppSelector(state => !ghost && state.slides.viewport.selection.editing === id);
  const fieldSource = useAppSelector(state => {
    const item = editing && state.slides.objects[id];
    return item && item.content.kind === "text" && item.content.text.includes(pageField) ? item : undefined;
  });
  if (fieldSource?.content.kind === "text") {
    text = fieldSource.content.text;
    appearance = fieldSource.style ?? appearance;
  }
  const paused = useAppSelector(state => !!state.slides.storageIssue);
  const visible = useAppSelector(state => editing ? text : displayText(text, state.slides));
  // A keyframe can hold a word or letter halfway through a fade. Keep
  // sampled ink out of the editable text and its saved formatting.
  if (!editing && reveal?.textSteps) {
    const progress = reveal.exiting ? 1 - reveal.progress : reveal.progress;
    const change = reveal.rows ? { paragraphs:reveal.rows[1] } : { show:!reveal.exiting };
    const runs = revealRuns(visible, appearance, reveal.rows?.[0] ?? paragraphs, change, reveal.textSteps, progress);
    if (reveal.rows) paragraphs = undefined; // The runs already include each row’s alpha.
    appearance = { ...appearance, typography:{ ...(appearance.typography ?? defaultType), runs } };
  }
  const type = appearance.typography ?? defaultType;
  const fonts = useDocumentFonts();
  const source = { pdf, pdfIndex, pdfPage };
  const run = sourceGlyphs(source);
  const resolved = resolvedFont(source, type.font);
  const sameFont = run && (type.font === run.font || resolved === `pdf:${pdf}#${run.font}`);
  const embedded = sameFont && run.family;
  const glyphs = !editing && sameFont && type.face === run.face && type.fontWidth === undefined && type.fontWeight === undefined &&
    type.kerning !== false && !type.letterSpacing && !type.underline && !type.strikethrough && type.casing === "normal" &&
    type.align === "left" && type.vertical === "top" && (!type.bullet || type.bullet === "none") ? displayGlyphs(run, visible) : undefined;
  const paint = useId().replace(/:/g, "");
  const ink = glyphs?.ink && glyphs.ink.fill === appearance.fill ? glyphs.ink : undefined;
  const spans = glyphs && glyphSpans(glyphs.paths, type.runs);
  const field = useRef<HTMLDivElement>(null);
  const autoSize = useAppSelector(state => {
    const item = state.slides.objects[id];
    return !item?.frame && item?.content.kind === "text" && item.content.autoSize;
  });
  const caret = useRef(0);
  const bullet = type.bullet !== "none" && type.bullet;
  const controlZoom = useAppSelector(state => {
    if (!interactive || ghost || editing || !bullet || !state.studio.enabled || state.studio.tool !== "visibility" || state.slides.viewport.hovered !== id || state.slides.viewport.editingPath) return false;
    const groups = selectGroups(state);
    return !groups.unit.has(id) && (!groups.scope || groups.inside.has(id)) && state.slides.viewport.zoom;
  });
  const grid = useRef<HTMLDivElement>(null);
  const [anchors, setAnchors] = useState<[number, number][]>([]);
  const { change } = useCel();
  const [draft, setDraft] = useState(text);
  // The drawing surface can extend past the frame. Never feed the measured
  // line height back into selection bounds, alignment or document geometry.
  const [measured, setMeasured] = useState(0);
  const [baselineShift, setBaselineShift] = useState(0);
  const alignBaseline = !!embedded && !run?.vertical && !spans && type.vertical === "top";
  useLayoutEffect(() => {
    if (!alignBaseline) return;
    // The PDF specifies a baseline. CSS positions a line box, whose ascent
    // depends on the embedded font and on the browser's rounding.
    const line = visible.split("\n", 1)[0];
    const { baseline } = naturalTextSize(line, { ...type, font: resolved }, true);
    setBaselineShift(type.size * pdfBaseline - (baseline ?? 0));
  }, [alignBaseline, visible, type, resolved, fonts]);
  // PDF text operators describe one baseline. Preserve explicit newlines after edits.
  const textHeight = (value: string, typography: typeof type) => pdf
    ? value.split("\n").length * typography.size * typography.lineHeight / 100
    : measureTextHeight(value, box.width, typography);
  const edit = useTextEdit(id, text, field, editing, type, appearance, !!autoSize, caret, (value, typography) => {
    setDraft(value);
    setMeasured(textHeight(value, typography));
  });

  useLayoutEffect(() => {
    const measure = () => setMeasured(textHeight(field.current?.textContent ?? visible, type));
    measure();
    // A cold layout can start loading the face while measuring fallback ink.
    // Recheck the current draft without updating an old slide or selection.
    if (pdf || document.fonts.status !== "loading") return;
    let current = true;
    void document.fonts.ready.then(() => {
      if (current) measure();
    });
    return () => { current = false; };
  }, [visible, pdf, box.width, editing, type, fonts]);

  useLayoutEffect(() => {
    const input = field.current;
    if (input) input.scrollTop = 0;
  }, [box.height, measured]);

  useLayoutEffect(() => {
    if (!controlZoom || !grid.current) return;
    const markers = grid.current.querySelectorAll<HTMLElement>("[data-markers] > [data-marker]");
    setAnchors(Array.from(markers, m => [m.offsetLeft, m.offsetTop + m.offsetHeight / 2]));
  }, [controlZoom, visible, type, measured, box.width, box.height]);

  const space = Math.max(0, box.height - measured);
  const style = {
    ...textLayout(type),
    ...(embedded && {
      fontFamily: fontStack(resolved, embedded),
      fontSynthesis: synthesis[run.face],
      letterSpacing: type.letterSpacing == null ? "normal" : type.letterSpacing + "px",
    }),
    ...(run?.vertical && { writingMode: "vertical-rl" as const, textOrientation: "upright" as const }),
    ...(pdf && { whiteSpace: "pre" as const, overflowWrap: "normal" as const, overflow: "visible" }),
    textDecorationLine: "none",
    gridArea: "1 / 1",
    ...textPaint(appearance),
    paddingTop: type.vertical === "bottom" ? space : type.vertical === "middle" ? space / 2 : 0,
  };

  return <>
    {glyphs && spans && <g pointerEvents="none" aria-hidden="true" transform={`scale(${type.size})`} opacity={paragraphs?.[0]}>
      {ink && <GradientPaint box={ink} id={paint} start={ink.fill} gradient={ink.gradient} />}
      {spans.map(({ paths, paint: marks }, index) => {
        const gradient = ink && (!marks?.fill || marks.gradientOpacity !== undefined);
        const stroke = marks?.strokeWidth ?? appearance.strokeWidth;
        const clip = paint + "-letters-" + index;
        const outlines = paths.map(({ d, x, y }, i) => <path key={i} d={d} transform={`translate(${x} ${y})`} />);
        return <g key={index}>
          {gradient && <>
            <clipPath id={clip} transform={glyphs.transform}>{outlines}</clipPath>
            <rect x={-1} y={-1} width={ink.width} height={ink.height} fill={`url(#${paint})`}
              opacity={marks?.gradientOpacity} clipPath={`url(#${clip})`} />
          </>}
          {(!gradient || stroke > 0) && <g transform={glyphs.transform}
            fill={gradient ? "none" : marks?.fill ?? appearance.fill}
            stroke={marks?.stroke ?? appearance.stroke} strokeWidth={stroke/type.size}>
            {outlines}
          </g>}
        </g>;
      })}
    </g>}
    <foreignObject overflow={pdf ? "visible" : undefined} opacity={spans ? 0 : undefined} x={box.x} y={box.y + (alignBaseline ? baselineShift : 0)} width={box.width} height={Math.max(box.height, measured)} className={`${textStyle} text-text-box`}>
      <div ref={grid} className="grid size-full grid-cols-1 grid-rows-1">
        {bullet && <ListMarkers appearance={appearance} paragraphs={paragraphs} text={editing ? draft : visible} bullet={bullet} style={style} />}
        {editing && !draft && (
          <div aria-hidden="true" style={{ ...style, color: "var(--color-text-placeholder)", WebkitTextStroke: "none" }} className="pointer-events-none select-none" data-placeholder="">
            {STRINGS.editor.text}
          </div>
        )}
        {editing ? (
          <div key="editing" contentEditable={!paused} role="textbox" aria-multiline="true" data-object={id}
            {...edit} style={style} ref={field} aria-label={STRINGS.editor.textBox} spellCheck={false}
            className="pointer-events-auto size-full overflow-hidden bg-transparent p-0 wrap-anywhere whitespace-pre-wrap outline-none select-text"
            onPointerDownCapture={event => {
              if (event[SHORTCUTS.components.canvas.duplicate]) event.preventDefault();
              else event.stopPropagation();
            }}
          />
        ) : (
          <div key="display" style={style} data-object={id}
            className={`size-full cursor-text bg-transparent overflow-hidden wrap-anywhere whitespace-pre-wrap select-none ${interactive ? "pointer-events-auto" : ""}`}
            onPointerDown={({ clientX, clientY, currentTarget }) => {
              // Measure the visible line before the gesture starts. Only a tap mounts the editor.
              const position = document.caretPositionFromPoint?.(clientX, clientY);
              const range = position ? null : document.caretRangeFromPoint?.(clientX, clientY);
              const node = position?.offsetNode ?? range?.startContainer;
              caret.current = text.length;
              if (node && currentTarget.contains(node)) {
                // Paragraph opacity spans give each line a local offset.
                const prefix = document.createRange();
                prefix.setStart(currentTarget, 0);
                prefix.setEnd(node, position?.offset ?? range?.startOffset ?? 0);
                caret.current = prefix.toString().length;
              }
            }}>
            {visible ? layoutRuns(visible, type).map(part => {
              const value = visible.slice(part.start, part.end);
              const row = paragraphs?.length ? visible.slice(0, part.start).split("\n").length - 1 : 0;
              const font = runFont(type, part);
              if (!paragraphs?.length) return <span key={part.start} style={{ ...font, color: part.fill }}>{visualLines(value)}</span>;
              const { background, textDecorationLine, ...face } = font;
              return <span key={part.start} style={face}>
                {value.split("\n").map((line, index) =>
                  <span key={index} style={{ ...textPaint({ ...appearance, ...part }, paragraphs[row + index]), background, textDecorationLine }}>
                    {index > 0 && "\n"}{visualLines(line)}
                  </span>)}
              </span>;
            }) : null}
          </div>
        )}
      </div>
    </foreignObject>
    {controlZoom && anchors.map(([x, y], i) => <g key={i} data-cel-control=""
      transform={`translate(${x} ${y}) scale(${1/controlZoom}) translate(-10 0)`}>
      <circle r={3.3} className={`stroke-tool-active ${paragraphs?.[i] === 0 ? "fill-tray" : "fill-tool-active"}`} />
      <circle data-bullet-show={i} r={8} fill="transparent" className="cursor-pointer" pointerEvents="all"
        aria-label={STRINGS.animation.paragraph + " " + (i + 1)}
        onPointerDown={e => {
          e.stopPropagation();
          if (!e.button) change(id, { paragraphs: toggleParagraph(paragraphs, anchors.length, i) });
        }} />
    </g>)}
  </>;
}
