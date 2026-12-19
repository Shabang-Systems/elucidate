import { child, first, num } from "./xml";

// Point indices can be sparse and XML order need not be category order.
function points(source: Element | undefined) {
  const values = new Map<number,string>();
  for (const pt of source?.getElementsByTagNameNS("*","pt") ?? []) {
    const value = child(pt,"v")?.textContent;
    if (value) values.set(num(pt,"idx"),value);
  }
  return values;
}

function indexed(source: Element | undefined, name: string) {
  const byIndex = new Map<number,Element>();
  for (const entry of source?.children ?? []) {
    if (entry.localName === name) byIndex.set(num(child(entry,"idx"),"val"),entry);
  }
  return byIndex;
}

export function chartSeries(plot: Element, blanks = "gap") {
  return Array.from(plot.children).filter(el => el.localName === "ser").map((series, i) => {
    const index = num(child(series,"idx"),"val",i);
    const order = num(child(series,"order"),"val",i);
    const name = first(child(series,"tx"),"v")?.textContent ?? "";
    const xValues = child(series,"xVal");
    const categories = points(child(series,"cat") ?? xValues);
    const sizes = points(child(series,"bubbleSize"));
    const values = points(child(series,"val") ?? child(series,"yVal"));
    const count = num(first(child(series,"cat"),"ptCount"),"val",num(first(child(series,"val"),"ptCount"),"val"));
    if (blanks === "zero" && (plot.localName === "lineChart" || plot.localName === "areaChart")) {
      // Do not allocate arbitrarily many blank cells from a declared cache size.
      const end = Math.min(32000, Math.max(count,categories.size,values.size));
      for (let idx=0;idx<end;idx++) if (!values.has(idx)) values.set(idx,"0");
    }
    const styles = indexed(series,"dPt");
    const labels = child(series,"dLbls") ?? child(plot,"dLbls");
    const overrides = indexed(labels,"dLbl");
    const data = Array.from(values, ([idx, raw]) => ({
      idx, value:Number(raw), x:xValues ? Number(categories.get(idx)) : idx+1,
      bubble:Number(sizes.get(idx) ?? 0), category:categories.get(idx) ?? String(idx+1),
      style:styles.get(idx), label:overrides.get(idx),
    })).filter(pt => Number.isFinite(pt.value) && Number.isFinite(pt.x) && Number.isFinite(pt.bubble)).sort((a,b) => a.idx-b.idx);
    return { series, index, order, name, labels, data, categories, count };
  }).sort((a,b) => a.order-b.order);
}

export function chartOption(node: Element | undefined, key: string, fallback = false) {
  const option = child(node,key);
  return option ? !["0","false","off"].includes(option.getAttribute("val") ?? "") : fallback;
}
