import { useEffect, useRef, useState } from "react";
let serial = 0;
export default function Diagram({
  code,
  dark,
}: {
  code: string;
  dark: boolean;
}) {
  const [image, set] = useState<Chart | "error">();
  useEffect(() => {
    let active = true;
    import("mermaid")
      .then(async ({ default: m }) => {
        const styles = getComputedStyle(document.documentElement);
        const color = (name: string) =>
          styles.getPropertyValue("--" + name).trim();
        m.initialize({
          theme: "base",
          themeVariables: {
            darkMode: dark,
            fontSize: baseFont + "px",
            primaryColor: dark ? "#0f222b" : "#eefafa",
            primaryTextColor: color("text-color"),
            primaryBorderColor: color("accent"),
            lineColor: color("text-color-secondary"),
            clusterBkg: dark ? "#122033" : "#f7efff",
            clusterBorder: color("secondary-color"),
            background: color("bg-color"),
          },
          securityLevel: "strict",
          startOnLoad: false,
          suppressErrorRendering: true,
        });
        const { svg } = await m.render("diagram" + serial++, code);
        if (active) set(toChart(svg));
      })
      .catch(() => {
        if (active) set("error");
      });
    return () => {
      active = false;
    };
  }, [code, dark]);
  if (image === "error") return <code>{code}</code>;
  return image ? <ChartViewport image={image} /> : "正在绘图…";
}

const baseFont = 16;
type Chart = { url: string; width: number; height: number };

function toChart(svg: string): Chart {
  // Mermaid's responsive SVG width is a percentage. Its viewBox records
  // the actual layout at baseFont, independent of the available column.
  const root = new DOMParser().parseFromString(
    svg,
    "image/svg+xml",
  ).documentElement;
  if (!(root instanceof SVGSVGElement)) throw Error("Invalid Mermaid SVG");
  const { width, height } = root.viewBox.baseVal;
  if (!(width > 0 && height > 0)) throw Error("Missing Mermaid dimensions");
  root.style.removeProperty("max-width");
  root.setAttribute("width", String(width));
  root.setAttribute("height", String(height));
  // Keep the SVG isolated in an image rather than inserting markup into the page.
  const url =
    "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(new XMLSerializer().serializeToString(root));
  return { url, width, height };
}

function ChartViewport({ image }: { image: Chart }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const box = ref.current!;
    const resize = new ResizeObserver(() =>
      setWide(box.scrollWidth > box.clientWidth + 1),
    );
    resize.observe(box);
    resize.observe(box.querySelector("img")!);
    return () => resize.disconnect();
  }, []);
  useEffect(() => {
    if (!wide) return;
    const box = ref.current!;
    function pan(e: WheelEvent) {
      // Some browsers already map Shift+wheel to deltaX. Only convert vertical input.
      if (
        e.deltaX ||
        !e.deltaY ||
        e.ctrlKey ||
        e.metaKey ||
        !e.shiftKey ||
        e.altKey ||
        !e.cancelable ||
        e.defaultPrevented
      )
        return;
      const unit =
        e.deltaMode === WheelEvent.DOM_DELTA_LINE
          ? parseFloat(getComputedStyle(box).fontSize)
          : e.deltaMode === WheelEvent.DOM_DELTA_PAGE
            ? box.clientWidth
            : 1;
      const limit = box.scrollWidth - box.clientWidth;
      if (e.deltaY > 0 ? box.scrollLeft >= limit - 1 : box.scrollLeft <= 0)
        return;
      e.preventDefault();
      box.scrollLeft += e.deltaY * unit;
    }
    box.addEventListener("wheel", pan, { passive: false });
    return () => box.removeEventListener("wheel", pan);
  }, [wide]);
  return (
    <>
      <span
        className="diagram-viewport"
        ref={ref}
        tabIndex={wide ? 0 : undefined}
        role="region"
        aria-label={wide ? "流程图，可左右滚动" : "流程图"}
      >
        <img
          src={image.url}
          alt="Mermaid"
          width={image.width}
          height={image.height}
          style={{ width: image.width / baseFont + "em" }}
        />
      </span>
      {wide && (
        <span className="diagram-hint" aria-hidden="true">
          ↔ Shift + 滚轮或触控板双指横滑
        </span>
      )}
    </>
  );
}
