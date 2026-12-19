import { child, first, num } from "./xml";

// Point indices can be sparse and XML order need not be category order.
function points(source: Element | undefined, date1904?:boolean) {
  const values = new Map<number,string>();
  for (const pt of source?.getElementsByTagNameNS("*","pt") ?? []) {
    const value = child(pt,"v")?.textContent;
    if (value) values.set(num(pt,"idx"),value);
  }
  const format = first(source,"formatCode")?.textContent?.toLowerCase();
  if (date1904 !== undefined && format && /^m{1,2}\/d{1,2}\/(yy|yyyy)$/.test(format)) {
    for (const [idx,raw] of values) {
      const days = Math.floor(Number(raw));
      if (!Number.isFinite(days) || days<0 || days>2958465) continue;
      // Excel's 1900 calendar includes a fictitious leap day at serial 60.
      const leap = !date1904 && days===60;
      const epoch = date1904 ? Date.UTC(1904,0,1) : Date.UTC(1899,11,days<60 ? 31 : 30);
      const date = new Date(epoch+days*86400000);
      const parts = [leap ? 2 : date.getUTCMonth()+1,leap ? 29 : date.getUTCDate(),date.getUTCFullYear()];
      values.set(idx,format.split("/").map((token,i)=>String(parts[i]).padStart(token.length,"0")
        .slice(i===2 ? -token.length : 0)).join("/"));
    }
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

export function chartSeries(plot: Element, blanks = "gap", date1904 = false) {
  return Array.from(plot.children).filter(el => el.localName === "ser").map((series, i) => {
    const index = num(child(series,"idx"),"val",i);
    const order = num(child(series,"order"),"val",i);
    const name = first(child(series,"tx"),"v")?.textContent ?? "";
    const xValues = child(series,"xVal");
    const categories = xValues ? points(xValues) : points(child(series,"cat"),date1904);
    const sizes = points(child(series,"bubbleSize"));
    const values = points(child(series,"val") ?? child(series,"yVal"));
    const count = num(first(child(series,"cat"),"ptCount"),"val",num(first(child(series,"val"),"ptCount"),"val"));
    if (blanks === "zero" && (plot.localName === "lineChart" || plot.localName.startsWith("area") || plot.localName === "radarChart")) {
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
