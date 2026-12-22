import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Markdown from "react-markdown";
import math from "remark-math";
import raw from "rehype-raw";
import sanitize from "rehype-sanitize";
import katex from "rehype-katex";
import { normalizeMathBlocks, obsidian, schema } from "../src/obsidian.ts";

test("physics macros, cases and adjacent prose survive Markdown rendering", () => {
  const source = String.raw`$$
\newcommand{\oiint}{unused}
\newcommand{\parallel}{unused}
\newcommand{\d}{\text{d}}
$$
- **坐标变换**
$$
\large
\begin{cases}
x'=\gamma(x-vt)\\
y'=y
\end{cases}
$$
$$\large \begin{cases}
a=1\\
b=2
\end{cases}$$
消去时间可得轨迹方程
$\d x$`;
  const html = renderToStaticMarkup(
    createElement(Markdown, {
      remarkPlugins: [math, obsidian],
      rehypePlugins: [
        raw,
        [sanitize, schema],
        [katex, { globalGroup: true, macros: {} }],
      ],
      children: normalizeMathBlocks(source),
    }),
  );
  assert.doesNotMatch(html, /<pre|katex-error/);
  assert.equal(html.match(/class="katex-display"/g)?.length, 3);
  assert.match(html, /<p>消去时间可得轨迹方程/);
  assert.match(html, /<mtext>d<\/mtext>/);
});

test("leave code fences and single-line formulas intact", () => {
  const source = "~~~tex\n$$x\n+y$$\n~~~\n$$a$$\n$b$";
  assert.equal(normalizeMathBlocks(source), source);
  assert.equal(normalizeMathBlocks("$$x\n+y\n$$"), "$$\nx\n+y\n$$");
});
