import { PDFArray, PDFDict, PDFName, type PDFDocument, type PDFObjectCopier } from "../../vendor/export/pdf-lib.mjs";

function members(dict: PDFDict, field: string) {
  const array = dict.lookup(PDFName.of(field));
  return array instanceof PDFArray ? array.asArray() : [];
}

function layerDefaults(layers: PDFDict) {
  const groups = members(layers, "OCGs");
  const settings = layers.lookup(PDFName.of("D"));
  if (!(settings instanceof PDFDict)) throw new Error("invalid_pdf");
  const on = new Set(members(settings, "ON"));
  const off = settings.lookup(PDFName.of("BaseState")) === PDFName.of("OFF")
    ? groups.filter(group => !on.has(group)) : members(settings, "OFF");
  return { groups, settings, off };
}

export function copyCatalogEntry(doc: PDFDocument, source: PDFDocument, copier: PDFObjectCopier, name: "OCProperties" | "OutputIntents") {
  const key = PDFName.of(name);
  const value = source.catalog.get(key);
  if (!value) return;
  const existing = doc.catalog.lookup(key);
  const layers = source.catalog.lookup(key);
  if (name !== "OCProperties" || !(existing instanceof PDFDict) || !(layers instanceof PDFDict)) {
    doc.catalog.set(key, copier.copy(value));
    return;
  }

  // Merged documents have one default configuration. Normalize each
  // source's base visibility before combining its independent groups.
  const a = layerDefaults(existing), b = layerDefaults(copier.copy(layers) as PDFDict);
  existing.set(PDFName.of("OCGs"), doc.context.obj([...a.groups, ...b.groups]));
  a.settings.set(PDFName.of("BaseState"), PDFName.of("ON"));
  a.settings.set(PDFName.of("OFF"), doc.context.obj([...a.off, ...b.off]));
  a.settings.set(PDFName.of("ON"), doc.context.obj([]));
  for (const field of ["Order", "AS", "RBGroups", "Locked"]) {
    const entries = [...members(a.settings, field), ...members(b.settings, field)];
    if (entries.length) a.settings.set(PDFName.of(field), doc.context.obj(entries));
  }
}
