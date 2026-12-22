import Graph from "react-force-graph-2d";
import { useState, useEffect, useRef } from "react";
import { index, route, type Wiki } from "./data";
type Edge = { source: string; target: string };
const groupsPalette = ["orange", "green", "blue", "purple", "cyan", "pink"];
export default function Network({
  w,
  path,
  dark,
}: {
  w: Wiki;
  path: string;
  dark: boolean;
}) {
  const [colors, setColors] = useState<string[]>([]);
  useEffect(() => {
    const styles = getComputedStyle(document.documentElement);
    const color = (name: string) => styles.getPropertyValue(name).trim();
    setColors([
      color("--accent"),
      ...groupsPalette.map((name) => color("--nav-c-" + name)),
    ]);
  }, [dark]);
  const ref = useRef<HTMLDivElement>(null);
  const [size, resize] = useState(0),
    [data, set] = useState<{
      nodes: { id: string; name: string; group: number }[];
      links: Edge[];
    }>(),
    [failed, fail] = useState(false);
  useEffect(() => {
    const observer = new ResizeObserver(([e]) => resize(e.contentRect.width));
    observer.observe(ref.current!);
    let active = true;
    index<{ nodes: string[]; edges: Edge[] }>(w, "graph")
      .then((g) => {
        const links = g.edges.filter(
          (e) => !path || e.source === path || e.target === path,
        );
        const visible = new Set([
          path,
          ...links.flatMap((e) => [e.source, e.target]),
        ]);
        const groups = [...new Set(g.nodes.map((p) => p.split("/")[0]))];
        const nodes = g.nodes
          .filter((p) => !path || visible.has(p))
          .map((id) => ({
            id,
            name: w.tree.find((e) => e.path === id)?.title || id,
            group:
              id === path
                ? 0
                : 1 + (groups.indexOf(id.split("/")[0]) % groupsPalette.length),
          }));
        if (active) set({ nodes, links });
      })
      .catch(() => fail(true));
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [w, path]);
  return (
    <div ref={ref}>
      <h2>{path ? "局部" : "知识"}图谱</h2>
      {path && <a href={route(path)}>{path}</a>}
      {data ? (
        <>
          <p>
            {data.nodes.length} 篇笔记 · {data.links.length}{" "}
            条关联　滚轮缩放，点击节点阅读
          </p>
          <Graph
            width={size}
            height={560}
            graphData={data}
            nodeColor={(n) => colors[n.group]}
            linkColor={() => (dark ? "#d4ada77a" : "#98645d88")}
            nodeLabel={() => ""}
            nodeCanvasObjectMode={() => "after"}
            nodeCanvasObject={(n, c, k) => {
              if (k > 1.4 || path) {
                c.fillStyle = getComputedStyle(document.body).color;
                c.font = 10 / k + "px sans-serif";
                c.fillText(n.name, n.x! + 5, n.y!);
              }
            }}
            onNodeClick={(n) => (location.hash = route(String(n.id)))}
          />
        </>
      ) : failed ? (
        "图谱加载失败"
      ) : (
        "载入图谱…"
      )}
    </div>
  );
}
