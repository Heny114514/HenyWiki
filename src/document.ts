import { content, decode, resolve, type Entry, type Wiki } from "./data";
import { unified } from "unified";
import parse from "remark-parse";
import { visit } from "unist-util-visit";
import type { Root, Text, Parent, Link, Image } from "mdast";
export function wikiLinks() {
  return (tree: Root) => {
    visit(tree, "text", (node: Text, i, parent: Parent | undefined) => {
      if (!parent || i === undefined || parent.type === "link") return;
      const out: (Text | Link | Image)[] = [];
      let start = 0;
      for (const m of node.value.matchAll(/(!?)\[\[([^\]\n]+)\]\]/g)) {
        const [ref, label] = m[2].split(/\\?\|/);
        const [path, ...h] = ref.split("#");
        const url =
          "wiki/" +
          encodeURIComponent(path) +
          (h.length ? "#" + encodeURIComponent(h.join("#")) : "");
        out.push(
          { type: "text", value: node.value.slice(start, m.index) },
          m[1]
            ? { type: "image", url, alt: label || path }
            : {
                type: "link",
                url,
                children: [{ type: "text", value: label || ref }],
              },
        );
        start = m.index + m[0].length;
      }
      if (start) {
        out.push({ type: "text", value: node.value.slice(start) });
        parent.children.splice(i, 1, ...out);
        return i + out.length;
      }
    });
    // Obsidian notes sometimes redeclare commands already defined by KaTeX.
    visit(tree, "math", (node) => {
      node.value = node.value.replace(
        /\\newcommand(?=\s*\{\\oiint\})/g,
        "\\providecommand",
      );
      if (node.data?.hChildren)
        node.data.hChildren = [{ type: "text", value: node.value }];
    });
    visit(tree, "blockquote", (b) => {
      const first = b.children[0];
      if (first?.type !== "paragraph") return;
      const t = first.children[0];
      if (t?.type !== "text") return;
      const m = t.value.match(/^\[!([\w-]+)\][+-]? *(.*)/);
      if (m) {
        b.data = { hProperties: { className: ["callout"] } } as typeof b.data;
        t.value = t.value.slice(m[0].length).trimStart();
        first.children.unshift(
          { type: "strong", children: [{ type: "text", value: m[2] || m[1] }] },
          { type: "break" },
        );
      }
    });
  };
}
export function lookup(w: Wiki, path: string, url: string) {
  const [raw, h] = url.split("#");
  return {
    choices: resolve(w.tree, path, decode(raw.replace(/^wiki\//, ""))),
    heading: decode(h),
  };
}
export type Page = { path: string; text: string; assets: Map<string, Blob> };
export async function prepare(
  w: Wiki,
  path: string,
  strict = false,
): Promise<Page | undefined> {
  const note = w.tree.find((e) => e.path === path && e.type === "note");
  if (!note) return;
  const text = ((await content(w, note)) as string)
    .replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, "")
    .replace(/%%[\s\S]*?%%|<!--[\s\S]*?-->/g, "");
  const tree = unified().use(parse).parse(text);
  wikiLinks()(tree);
  const files = new Set<Entry>(),
    assets = new Map<string, Blob>();
  visit(tree, "image", (img) => {
    const { choices } = lookup(w, path, img.url);
    if (choices.length === 1 && choices[0].type === "asset")
      files.add(choices[0]);
  });
  await Promise.all(
    [...files].map(async (e) => {
      try {
        assets.set(e.path, (await content(w, e)) as Blob);
      } catch (err) {
        if (strict) throw err;
      }
    }),
  );
  return { path, text, assets };
}
