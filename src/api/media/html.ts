import DOMPurify from "dompurify";

// Parse in inert template contents. A discarded fetchable element must never
// acquire a browsing context, even briefly, while its attributes are inspected.
export function sanitizeHtml(source: string) {
  const template = document.createElement("template");
  template.innerHTML = source;
  const clean = DOMPurify.sanitize(template.content, {
    RETURN_DOM_FRAGMENT: true,
    USE_PROFILES: { html: true },
    FORBID_TAGS: [
      "base",
      "link",
      "meta",
      "title",
      "iframe",
      "object",
      "embed",
      "form",
      "template",
      "audio",
      "video",
      "source",
      "track",
      "picture",
      "img",
      "noscript",
    ],
    FORBID_ATTR: [
      "src",
      "srcset",
      "href",
      "srcdoc",
      "action",
      "formaction",
      "background",
      "ping",
      "autofocus",
      "contenteditable",
      "tabindex",
      "accesskey",
      "download",
      "target",
    ],
  });
  if (!clean) return "";
  template.content.replaceChildren(clean);
  return template.innerHTML;
}
