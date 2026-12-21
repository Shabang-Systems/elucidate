import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { STRINGS } from "../src/assets/strings.js";
import { StorageAlert } from "../src/components/storage-alert";

test("the paused editor identifies the source token and suggests a correction", () => {
  const issue = "layout.lisp:2:3: missing opening parenthesis\n  :version 2\n  ^^^^^^^^";
  const html = renderToStaticMarkup(<StorageAlert issue={issue} />);
  expect(html).toContain("layout.lisp:2:3");
  expect(html).toContain(STRINGS.storage.messages["missing opening parenthesis"]);
  expect(html).toContain(">:version</mark> 2");
  expect(html).toContain(STRINGS.storage.copy);
  expect(html).not.toContain(STRINGS.sourceDialog.close);
});

test("opening a deck highlights by Unicode scalar and offers dismissal", () => {
  const issue = 'template.lisp:1:9: invalid or repeated key\n(:a "🥬" :a 2)\n        ^^';
  const html = renderToStaticMarkup(<StorageAlert issue={issue} dismiss={() => {}} />);
  expect(html).toContain(">:a</mark> 2)");
  expect(html).toContain(STRINGS.storage.copy);
  expect(html).toContain(STRINGS.sourceDialog.close);
});

test("missing delimiter has an insertion mark, other failures don't invent a line", () => {
  const issue = "warp.lisp:2:16: missing closing parenthesis\n:transitions ()\n               ^";
  expect(renderToStaticMarkup(<StorageAlert issue={issue} />)).toContain(">\u00a0</mark>");
  const html = renderToStaticMarkup(<StorageAlert issue="slides.org: duplicate object" />);
  expect(html).toContain("duplicate object");
  expect(html).not.toContain("<mark");
});
