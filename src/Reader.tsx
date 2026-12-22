import { useEffect, useState, useRef, useLayoutEffect, useMemo } from "react";
import Markdown from "react-markdown";
import raw from "rehype-raw";
import sanitize from "rehype-sanitize";
import highlight from "rehype-highlight";
import breaks from "remark-breaks";
import { normalizeMathBlocks, obsidian, schema, tableMath } from "./obsidian";
import math from "remark-math";
import gfm from "remark-gfm";
import cjk from "remark-cjk-friendly";
import katex from "rehype-katex";
import "katex/dist/katex.min.css";
import "./reading-motion.css";
import { route, index, content, type Entry, type Wiki } from "./data";
import { lookup, wikiLinks, type Page } from "./document";
import { Star, Network } from "lucide-react";

import Diagram from "./Diagram";

function Asset({
  file,
  blob,
  alt,
  w,
}: {
  file: Entry;
  blob?: Blob;
  alt: string;
  w: Wiki;
}) {
  const [url, set] = useState(""),
    dialog = useRef<HTMLDialogElement>(null);
  const pdf = /\.pdf$/i.test(file.path);
  useEffect(() => {
    let active = true,
      src = "";
    if (blob || !alt)
      Promise.resolve(blob ?? content(w, file))
        .then((b) => {
          if (!active) return;
          const type = pdf
            ? "application/pdf"
            : /\.svg$/i.test(file.path)
              ? "image/svg+xml"
              : (b as Blob).type;
          src = URL.createObjectURL(new Blob([b], { type }));
          set(src);
        })
        .catch(() => set(""));
    return () => {
      active = false;
      URL.revokeObjectURL(src);
    };
  }, [blob, file, w, alt, pdf]);
  const dim = alt.match(/^(\d+)(?:x(\d+))?$/);
  if (!url) return <small>附件暂不可用 · {file.path}</small>;
  if (!alt || pdf)
    return (
      <a download={file.path.split("/").pop()} href={url}>
        {pdf ? "下载 PDF · " : ""}
        {file.path.split("/").pop()}
      </a>
    );
  return (
    <>
      <img
        alt={alt}
        width={dim?.[1]}
        height={dim?.[2]}
        src={url}
        onClick={() => dialog.current?.showModal()}
      />
      <dialog ref={dialog} onClick={() => dialog.current?.close()}>
        <img src={url} alt={alt} />
      </dialog>
    </>
  );
}
function Preview({
  w,
  e,
  heading,
  children,
}: {
  w: Wiki;
  e: Entry;
  heading: string;
  children: React.ReactNode;
}) {
  const [text, set] = useState("");
  function loadPreview() {
    if (text) return;
    content(w, e)
      .then((s) =>
        set(
          String(s)
            .replace(/^---[\s\S]*?\n---/, "")
            .replace(/%%[\s\S]*?%%|<!--[\s\S]*?-->/g, "")
            .slice(0, 160),
        ),
      )
      .catch(() => {});
  }
  return (
    <a
      href={route(e.path, heading)}
      onMouseEnter={loadPreview}
      onFocus={loadPreview}
    >
      {children}
      {text && <span className="preview">{text}</span>}
    </a>
  );
}
export default function Reader({
  w,
  page,
  heading,
  dark,
  favorite,
  toggle,
}: {
  w: Wiki;
  page: Page;
  heading: string;
  dark: boolean;
  favorite: boolean;
  toggle: () => void;
}) {
  const { path, text, assets } = page;
  const note = w.tree.find((e) => e.path === path)!;
  const [expanded, expand] = useState(false);
  const [toc, set] = useState<HTMLElement[]>([]),
    [back, links] = useState<string[]>([]);
  const ref = useRef<HTMLElement>(null);
  const outline = useRef<HTMLElement>(null);
  const [current, setCurrent] = useState(0);
  useEffect(() => {
    let live = true;
    links([]);
    index<Record<string, string[]>>(w, "backlinks")
      .then((r) => {
        if (live) links(r[path] || []);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [w, path]);
  const body = useMemo(() => {
    function link(url: string, alt: string, children?: React.ReactNode) {
      if (!alt && /^https?:\/\//i.test(url))
        return (
          <a href={url} target="_blank" rel="noopener noreferrer">
            {children}
          </a>
        );
      const { choices, heading } = lookup(w, path, url);
      if (choices.length > 1)
        return (
          <span>
            选择同名条目{" "}
            {choices.map((e) =>
              e.type === "note" ? (
                <a key={e.path} href={route(e.path, heading)}>
                  {e.path}{" "}
                </a>
              ) : (
                <Asset key={e.path} file={e} alt="" w={w} />
              ),
            )}
          </span>
        );
      const e = choices[0];
      if (!e) return <small>{children || alt}（未收录）</small>;
      if (e.type === "asset")
        return <Asset file={e} alt={alt} blob={assets.get(e.path)} w={w} />;
      return (
        <Preview w={w} e={e} heading={heading}>
          {children || e.title}
        </Preview>
      );
    }
    return (
      <Markdown
        remarkPlugins={[math, gfm, cjk, wikiLinks, obsidian, breaks]}
        rehypePlugins={[
          raw,
          [sanitize, schema],
          tableMath,
          [highlight, { plainText: ["mermaid", "math"] }],
          [katex, { globalGroup: true, macros: {}, maxSize: 50, trust: false }],
        ]}
        components={{
          a: ({ href, children }) => link(href || "", "", children),
          img: ({ src, alt }) => link(String(src), alt || "图片"),
          code: ({ className, children }) =>
            className === "language-mermaid" ? (
              <Diagram dark={dark} code={String(children)} />
            ) : (
              <code className={className}>{children}</code>
            ),
        }}
      >
        {normalizeMathBlocks(text)}
      </Markdown>
    );
  }, [w, page, dark]);
  const previous = useRef("");
  useLayoutEffect(() => {
    const heads = Array.from(
      ref.current!.querySelectorAll<HTMLElement>("h1,h2,h3,h4,h5,h6"),
    );
    set(heads);
    const key = "scroll:" + path;
    const dest =
      previous.current !== path + heading && heading
        ? heads.find((h) => h.innerText === heading)
        : undefined;
    previous.current = path + heading;
    const saved = Number(localStorage.getItem(key));
    // Images, diagrams and web fonts can change the document height after mount.
    const restore = () => {
      if (dest) dest.scrollIntoView();
      else window.scrollTo(0, saved);
    };
    const observer = new ResizeObserver(restore);
    const events = ["wheel", "touchstart", "pointerdown", "keydown"];
    function stop() {
      observer.disconnect();
      events.forEach((name) => window.removeEventListener(name, stop));
    }
    restore();
    if (dest || saved) {
      observer.observe(ref.current!);
      events.forEach((name) =>
        window.addEventListener(name, stop, { passive: true }),
      );
    }
    const timer = window.setTimeout(stop, 6000);
    function record() {
      localStorage.setItem(key, String(scrollY));
    }
    window.addEventListener("scroll", record);
    return () => {
      stop();
      clearTimeout(timer);
      window.removeEventListener("scroll", record);
    };
  }, [page, heading, dark]);
  useLayoutEffect(() => {
    if (!toc.length) return;
    const article = ref.current!;
    const cutoff = parseFloat(getComputedStyle(toc[0]).scrollMarginTop) + 1;
    const update = () => {
      // Short final sections may never reach the heading scroll margin.
      if (
        scrollY > 0 &&
        scrollY + innerHeight >= document.documentElement.scrollHeight - 1
      ) {
        setCurrent(toc.length - 1);
        return;
      }
      let low = 0;
      let high = toc.length;
      while (low < high) {
        const mid = Math.floor((low + high) / 2);
        if (toc[mid].getBoundingClientRect().top <= cutoff) low = mid + 1;
        else high = mid;
      }
      setCurrent(Math.max(0, low - 1));
    };
    const observer = new ResizeObserver(update);
    observer.observe(article);
    update();
    window.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [toc]);

  useLayoutEffect(() => {
    const panel = outline.current!;
    const item = panel.querySelector<HTMLElement>('[aria-current="location"]');
    if (!item) return;
    const reveal = () => {
      if (getComputedStyle(panel).position !== "sticky") return;
      const top = item.offsetTop - panel.scrollTop;
      const space = panel.clientHeight - item.offsetHeight;
      // Only move the outline. scrollIntoView can also move the article.
      if (top < 0 || top > space) panel.scrollTop += top - space / 2;
    };
    const observer = new ResizeObserver(reveal);
    observer.observe(panel);
    reveal();
    return () => observer.disconnect();
  }, [toc, current]);

  const series = w.tree
    .filter(
      (e) =>
        e.type === "note" &&
        path.startsWith("高中") &&
        e.path.replace(/-(讲义|练习题(-答案)?)\.md$/, "") ===
          path.replace(/-(讲义|练习题(-答案)?)\.md$/, ""),
    )
    .sort((a, b) => rank(a) - rank(b));
  function rank(e: Entry) {
    return e.path.endsWith("-讲义.md")
      ? 0
      : e.path.endsWith("-答案.md")
        ? 2
        : 1;
  }
  return (
    <div className="reader">
      <div>
        <div className="line">
          <h1>{note.title}</h1>
          <button title="收藏" onClick={toggle}>
            <Star fill={favorite ? "currentColor" : "none"} />
          </button>
          <a title="局部图谱" href={"#/graph/" + encodeURIComponent(path)}>
            <Network />
          </a>
        </div>
        {series.length > 1 && (
          <nav>
            {series.map((e) => (
              <a
                className={path === e.path ? "active" : ""}
                key={e.path}
                href={route(e.path)}
              >
                {e.path.split("-").pop()?.slice(0, -3)}
              </a>
            ))}
          </nav>
        )}
        <article ref={ref}>{body}</article>
        <h3>反向链接 · {back.length}</h3>
        {back.map((p) => (
          <a className="row" href={route(p)} key={p}>
            {p}
          </a>
        ))}
      </div>
      <aside ref={outline} className={expanded ? "expanded" : ""}>
        <button
          className="outline"
          aria-expanded={expanded}
          onClick={() => expand(!expanded)}
        >
          文章大纲
        </button>
        {toc.map((h, i) => (
          <button
            key={i}
            aria-current={current === i ? "location" : undefined}
            style={{ paddingLeft: 8 + (Number(h.tagName[1]) - 1) * 10 }}
            onClick={() => {
              expand(false);
              requestAnimationFrame(() => h.scrollIntoView());
            }}
          >
            {h.innerText}
          </button>
        ))}
      </aside>
    </div>
  );
}
