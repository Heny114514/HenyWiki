import { defaultSchema } from "rehype-sanitize";
import { findAndReplace } from "mdast-util-find-and-replace";
import { visit } from "unist-util-visit";
import type { Root, Paragraph, PhrasingContent } from "mdast";
import type { Root as HtmlRoot } from "hast";

// Sanitize before KaTeX and highlighting add their own trusted markup.
const calloutClasses: [string, ...(string | RegExp)[]] = [
  "className",
  "callout",
  /^callout-[a-z-]+$/,
];
export const schema: typeof defaultSchema = {
  ...defaultSchema,
  tagNames: defaultSchema
    .tagNames!.filter((t) => !["source", "picture"].includes(t))
    .concat("mark"),
  attributes: {
    "*": ["align", "rowSpan", "colSpan", "title"],
    a: ["href"],
    img: ["src", "alt"],
    code: [["className", /^language-[\w-]+$/, "math-inline", "math-display"]],
    div: [["className", "answer-space", "small", "medium", "large", "xlarge"]],
    input: defaultSchema.attributes!.input,
    li: defaultSchema.attributes!.li,
    ul: defaultSchema.attributes!.ul,
    ol: ["start"],
    blockquote: [calloutClasses],
    details: ["open", calloutClasses],
    p: [["className", "callout-title"]],
  },
};
const aliases = new Map(
  Object.entries({
    tips: "tip",
    hint: "tip",
    attention: "warning",
    check: "success",
    done: "success",
    help: "question",
    faq: "question",
    fail: "failure",
    missing: "failure",
    error: "danger",
    cite: "quote",
    summary: "abstract",
    tldr: "abstract",
  }),
);
function separateTitle(nodes: PhrasingContent[]) {
  const title: PhrasingContent[] = [];
  while (nodes.length) {
    const n = nodes.shift()!;
    if (n.type === "break") break;
    if (n.type === "text" && n.value.includes("\n")) {
      const i = n.value.indexOf("\n");
      if (i) title.push({ type: "text", value: n.value.slice(0, i) });
      if (i + 1 < n.value.length)
        nodes.unshift({ type: "text", value: n.value.slice(i + 1) });
      break;
    }
    if (n.type !== "text" || n.value) title.push(n);
  }
  return title;
}
export function obsidian() {
  return (tree: Root, file: { value: unknown }) => {
    const source = String(file.value);
    visit(tree, "blockquote", (b) => {
      const p = b.children[0];
      if (p?.type !== "paragraph") return;
      const t = p.children[0];
      if (t?.type !== "text") return;
      const match = t.value.match(/^\[!([\w-]+)\]([+-]?)[ \t]*/);
      if (!match) return;
      const [, name, fold] = match;
      const type = name.toLowerCase();
      t.value = t.value.slice(match[0].length);
      const title = separateTitle(p.children);
      if (!title.length)
        title.push({
          type: "text",
          value: type[0].toUpperCase() + type.slice(1),
        });
      const head: Paragraph = {
        type: "paragraph",
        children: title,
        data: {
          hName: fold ? "summary" : "p",
          hProperties: { className: ["callout-title"] },
        },
      };
      if (!p.children.length) b.children.shift();
      b.children.unshift(head);
      b.data = {
        hName: fold ? "details" : "blockquote",
        hProperties: {
          className: ["callout", "callout-" + (aliases.get(type) ?? type)],
          open: fold === "+",
        },
      };
    });
    findAndReplace(tree, [
      /==([^=\n]+)==/g,
      (_, value: string) => ({
        type: "strong",
        data: { hName: "mark" },
        children: [{ type: "text", value }],
      }),
    ]);
    // A single-line $$...$$ in Obsidian uses display math too.
    visit(tree, "inlineMath", (node) => {
      const start = node.position?.start.offset;
      if (
        start !== undefined &&
        source.startsWith("$$", start) &&
        node.data?.hProperties
      )
        node.data.hProperties.className = ["language-math", "math-display"];
    });
  };
}
// Raw HTML tables in the vault contain TeX that remark-math cannot see.
export function tableMath() {
  return (tree: HtmlRoot) => {
    visit(tree, "element", (cell) => {
      if (cell.tagName !== "td" && cell.tagName !== "th") return;
      visit(cell, "text", (node, i, parent) => {
        if (
          !parent ||
          i === undefined ||
          parent.type !== "element" ||
          !["td", "th"].includes(parent.tagName)
        )
          return;
        const chunks = node.value.split(/(\$[^$\n]+\$)/);
        if (chunks.length === 1) return;
        parent.children.splice(
          i,
          1,
          ...chunks.map((value, j) =>
            j % 2
              ? {
                  type: "element" as const,
                  tagName: "code",
                  properties: { className: ["language-math", "math-inline"] },
                  children: [
                    { type: "text" as const, value: value.slice(1, -1) },
                  ],
                }
              : { type: "text" as const, value },
          ),
        );
        return i + chunks.length;
      });
    });
  };
}
