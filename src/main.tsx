import avatar from "./avatar.png";
import { createRoot } from "react-dom/client";
import {
  lazy,
  Suspense,
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useMemo,
} from "react";
import {
  BookOpen,
  House,
  History,
  Star,
  Network,
  ChevronRight,
  Folder,
  FolderOpen,
  FileText,
  Search,
  Sun,
  Moon,
  Menu,
  RefreshCw,
  Type,
  GraduationCap,
  Database,
  Cpu,
  Atom,
  Sigma,
  Globe,
  PanelLeft,
  Layers,
  Clock3,
  ChevronsDownUp,
  X,
} from "lucide-react";
import {
  read,
  saveSnapshot,
  StaleIndex,
  update,
  uri,
  decode,
  route,
  recent,
  type Wiki,
  type Entry,
} from "./data";
import { prepare, type Page } from "./document";
import "./style.css";
import "./phycat.css";
import "./motion.css";
const searchShortcut = /Mac|iPhone|iPad|iPod/.test(navigator.platform)
  ? "⌘ K"
  : "Ctrl + K";
const drawerLayout = matchMedia("(width <= 960px)");
const Reader = lazy(() => import("./Reader")),
  Graph = lazy(() => import("./Graph"));
function stored<T>(key: string, initial: T) {
  const [v, set] = useState<T>(
    () => JSON.parse(localStorage.getItem(key) ?? "null") ?? initial,
  );
  useEffect(() => localStorage.setItem(key, JSON.stringify(v)), [v]);
  return [v, set] as const;
}
function useWiki(path: string) {
  const [view, set] = useState<{ w?: Wiki; page?: Page; error?: string }>({});
  const [status, report] = useState("正在检查"),
    [checked, setChecked] = useState<number>(),
    [tick, reload] = useState(0);
  const current = useRef<Wiki>(undefined);
  const manual = useRef(false);
  const lastCheck = useRef(0);
  useEffect(() => {
    let live = true,
      busy = false,
      timer: number,
      delay = 60000;
    function pause() {
      clearTimeout(timer);
      if (!navigator.onLine) report("离线阅读");
    }
    async function sync() {
      if (!live || busy || document.hidden || !navigator.onLine) return;
      busy = true;
      clearTimeout(timer);
      const force = manual.current;
      manual.current = false;
      lastCheck.current = Date.now();
      report("正在检查");
      try {
        const old = current.current,
          w = await update(old, force);
        if (!live) return;
        setChecked(Date.now());
        if (w !== old) {
          report("正在更新");
          const page = await prepare(w, path, !!old);
          if (!live) return;
          current.current = w;
          set({ w, page });
          void saveSnapshot(w);
        }
        delay = 60000;
        report("已同步");
      } catch (err) {
        if (!live) return;
        if (err instanceof StaleIndex) {
          report("等待最新索引");
          delay = 60000;
        } else {
          report("同步失败 · 重试");
          delay = Math.min(960000, delay * 2);
        }
      } finally {
        busy = false;
        if (live && !navigator.onLine) pause();
        else if (live && !document.hidden)
          timer = window.setTimeout(sync, delay);
      }
    }
    function visibility() {
      if (document.hidden) pause();
      else void sync();
    }
    function focus() {
      if (Date.now() - lastCheck.current >= 15000) void sync();
    }
    async function start() {
      const w = current.current ?? (await read("snapshot"));
      if (!live) return;
      if (w) {
        current.current = w;
        try {
          const page = await prepare(w, path);
          if (live) set({ w, page });
        } catch {
          if (live) set({ w, error: "正文暂不可用，请重试" });
        }
      }
      if (!live) return;
      document.addEventListener("visibilitychange", visibility);
      window.addEventListener("focus", focus);
      window.addEventListener("offline", pause);
      window.addEventListener("online", sync);
      if (navigator.onLine) void sync();
      else pause();
    }
    void start();
    return () => {
      live = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("focus", focus);
      window.removeEventListener("offline", pause);
      window.removeEventListener("online", sync);
    };
  }, [path, tick]);
  function retry() {
    manual.current = true;
    reload((x) => x + 1);
  }
  return { ...view, status, checked, retry };
}
function Tree({
  notes,
  root = "",
  open,
  toggle,
  path,
}: {
  notes: Entry[];
  root?: string;
  open: string[];
  toggle: (p: string) => void;
  path: string;
}) {
  const folders = new Map<string, Entry[]>();
  const files: Entry[] = [];
  for (const e of notes) {
    const separator = e.path.indexOf("/", root.length);
    if (separator === -1) {
      files.push(e);
      continue;
    }
    const name = e.path.slice(root.length, separator);
    if (!folders.has(name)) folders.set(name, []);
    folders.get(name)!.push(e);
  }
  return (
    <>
      {[...folders].map(([name, list]) => {
        const p = root + name;
        const expanded = open.includes(p);
        return (
          <div key={p}>
            <button
              onClick={() => toggle(p)}
              aria-expanded={expanded}
              title={name}
            >
              <ChevronRight />
              {expanded ? <FolderOpen /> : <Folder />}
              <span>{name}</span>
              <small>{list.length}</small>
            </button>
            <div className="branch-frame" inert={!expanded}>
              <div className="branch">
                <Tree {...{ notes: list, root: p + "/", open, toggle, path }} />
              </div>
            </div>
          </div>
        );
      })}
      {files.map(({ path: p, title }) => (
        <a
          className={path === p ? "active" : ""}
          key={p}
          href={route(p)}
          title={p}
        >
          <FileText />
          <span>{title}</span>
        </a>
      ))}
    </>
  );
}
function SearchBox({ w, close }: { w: Wiki; close: () => void }) {
  const [q, set] = useState(""),
    [ready, mark] = useState("正在建立全文索引…"),
    [rows, results] = useState<{ path: string; snippet: string }[]>([]);
  const worker = useRef<Worker>(undefined);
  useEffect(() => {
    const t = new Worker(new URL("./search.ts", import.meta.url), {
      type: "module",
    });
    worker.current = t;
    t.onmessage = ({ data }) =>
      data === null
        ? mark("")
        : data === false
          ? mark("索引加载失败，请重新打开")
          : results(data);
    t.onerror = () => mark("搜索暂不可用");
    t.postMessage({ wiki: w });
    return () => t.terminate();
  }, [w]);
  useEffect(() => {
    if (!ready && q.trim()) worker.current?.postMessage({ q: q.trim() });
    else results([]);
  }, [ready, q]);
  return (
    <div className="shade" onClick={close}>
      <section className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="line">
          <Search />
          <input
            autoFocus
            placeholder="搜索标题、别名或正文"
            value={q}
            onChange={(e) => set(e.target.value)}
          />
          <button onClick={close}>
            <X />
          </button>
        </div>
        {ready ||
          (!q
            ? "输入关键词搜索全部笔记"
            : !rows.length
              ? "没有匹配的笔记"
              : rows.map((r) => (
                  <a
                    onClick={close}
                    className="result"
                    href={route(r.path)}
                    key={r.path}
                  >
                    {r.path}
                    <small>{r.snippet}</small>
                  </a>
                )))}
      </section>
    </div>
  );
}
const topics = [
  "高中内容",
  "操作系统原理",
  "数据库系统",
  "大学物理",
  "微积分",
  "计算机通信与网络",
];
const icons = [GraduationCap, Cpu, Database, Atom, Sigma, Globe];
const nav = [
  ["", "首页", House],
  ["graph", "知识图谱", Network],
  ["stars", "我的收藏", Star],
  ["history", "阅读历史", History],
] as const;
function App() {
  const [hash, change] = useState(location.hash);
  const [kind = "", raw = "", anchor] = hash.slice(2).split(/[/#]/);
  const path = decode(raw),
    heading = decode(anchor);
  const { w, page, error, status, checked, retry } = useWiki(
    kind === "note" ? path : "",
  );
  const [open, expand] = stored<string[]>("open", []),
    [dark, theme] = stored("dark", false),
    [stars, fav] = stored<string[]>("stars", []),
    [history, record] = stored<string[]>("history", []),
    [font, size] = stored("font", 16),
    [serif, face] = stored("serif", false);
  const [mobile, drawer] = useState(false),
    [collapsed, collapse] = useState(false),
    [search, show] = useState(false),
    [settings, prefs] = useState(false);
  const [dates, setDates] = useState<[string, string][]>([]);
  const notes = useMemo(
    () => w?.tree.filter((e) => e.type === "note") || [],
    [w],
  );
  const groups = [
    ...new Set(
      notes.map((e) => (e.path.includes("/") ? e.path.split("/")[0] : "其他")),
    ),
  ].sort(
    (a, b) =>
      (topics.includes(a) ? topics.indexOf(a) : 10) -
      (topics.includes(b) ? topics.indexOf(b) : 10),
  );
  const groupNotes = (g: string) =>
    notes.filter((e) =>
      g === "其他" ? !e.path.includes("/") : e.path.startsWith(g + "/"),
    );
  const current = notes.find((e) => e.path === path);
  const title =
    kind === "note"
      ? current?.title
      : kind === "category"
        ? path
        : kind === "all"
          ? "全部分类"
          : nav.find((n) => n[0] === kind)?.[1];
  useLayoutEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);
  useEffect(() => {
    document.title = (title || "首页") + " · Heny Wiki";
  }, [title]);
  useEffect(() => {
    function go() {
      change(location.hash);
      drawer(false);
      show(false);
      prefs(false);
      if (!location.hash.startsWith("#/note/")) window.scrollTo(0, 0);
    }
    function key(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        show(true);
      }
      if (e.key === "Escape") {
        show(false);
        prefs(false);
        drawer(false);
      }
    }
    const closeDrawer = () => drawer(false);
    drawerLayout.addEventListener("change", closeDrawer);
    window.history.scrollRestoration = "manual";
    window.addEventListener("hashchange", go);
    window.addEventListener("keydown", key);
    return () => {
      drawerLayout.removeEventListener("change", closeDrawer);
      window.removeEventListener("hashchange", go);
      window.removeEventListener("keydown", key);
    };
  }, []);
  useEffect(() => {
    if (page?.path === path && kind === "note") {
      record((a) => [path, ...a.filter((p) => p !== path)].slice(0, 100));
      const parts = path.split("/").slice(0, -1);
      expand((a) => [
        ...new Set([
          ...a,
          ...parts.map((_, i) => parts.slice(0, i + 1).join("/")),
        ]),
      ]);
    }
  }, [page?.path, path, kind]);
  useEffect(() => {
    let live = true;
    setDates([]);
    if (w)
      recent(w)
        .then((d) => {
          if (live) setDates(d);
        })
        .catch(() => {});
    return () => {
      live = false;
    };
  }, [w]);
  const toggle = (list: string[], p: string) =>
    list.includes(p) ? list.filter((x) => x !== p) : [...list, p];
  function rows(paths: string[]) {
    return paths
      .map((p) => notes.find((e) => e.path === p))
      .filter((e): e is Entry => !!e)
      .map((e) => (
        <a key={e.path} className="row" href={route(e.path)} title={e.path}>
          <FileText />
          <strong>{e.title}</strong>
          <small>{e.path.split("/").slice(0, -1).pop()}</small>
          <time>{dates.find((d) => d[0] === e.path)?.[1]}</time>
          <ChevronRight />
        </a>
      ));
  }
  const recentPaths = [
    ...new Set([
      ...dates.map((d) => d[0]),
      ...(w?.recent || []).filter((p) => notes.some((n) => n.path === p)),
    ]),
  ];
  function cards(all = false) {
    return (
      <div className="cards">
        {groups.slice(0, all ? undefined : 6).map((g, i) => {
          const Icon = icons[i % 6];
          return (
            <a key={g} title={g} href={"#/category/" + uri(g)}>
              <i className={"c" + (i % 6)}>
                <Icon />
              </i>
              <div>
                <strong>{g}</strong>
                <small>{groupNotes(g).length} 篇笔记</small>
              </div>
              <ChevronRight />
            </a>
          );
        })}
      </div>
    );
  }
  return (
    <div
      className={(collapsed ? "collapsed " : "") + (mobile ? "mobile" : "")}
      style={
        {
          "--size": font / 16 + "rem",
          "--face": serif ? "var(--serif)" : "var(--sans)",
        } as React.CSSProperties
      }
    >
      {mobile && <div className="cover" onClick={() => drawer(false)} />}
      <section className="side">
        <a className="brand" href="#/">
          <img src={avatar} alt="" width="36" height="36" />
          Heny Wiki
        </a>
        <nav>
          {nav.map(([k, label, Icon]) => (
            <a key={k} href={"#/" + k} className={kind === k ? "active" : ""}>
              <Icon />
              {label}
            </a>
          ))}
        </nav>
        <div className="treehead">
          笔记目录
          <button title="收起全部" onClick={() => expand([])}>
            <ChevronsDownUp />
          </button>
        </div>
        <div
          className="tree"
          onClick={(e) => {
            if ((e.target as Element).closest("a")) drawer(false);
          }}
        >
          <Tree
            notes={notes}
            open={open}
            toggle={(p) => expand(toggle(open, p))}
            path={path}
          />
        </div>
        <button
          className="sync"
          onClick={retry}
          title={[
            w && "索引版本  " + w.indexSha.slice(0, 7),
            w?.updatedAt &&
              "发布时间  " + new Date(w.updatedAt).toLocaleString(),
            checked && "上次检查  " + new Date(checked).toLocaleString(),
            w && "笔记数量  " + notes.length,
            "点击强制检查更新",
          ]
            .filter(Boolean)
            .join("\n")}
        >
          <em className={status === "已同步" ? "ok" : ""} />
          {status} <small>{w?.indexSha.slice(0, 7)}</small>
          <RefreshCw
            className={status.startsWith("正在") ? "syncing" : undefined}
          />
        </button>
      </section>
      <div className="shell">
        <header>
          <button
            title="切换目录"
            onClick={() =>
              drawerLayout.matches ? drawer(true) : collapse(!collapsed)
            }
          >
            {mobile ? <Menu /> : <PanelLeft />}
          </button>
          <span className="crumb">
            {kind && (
              <>
                <a href="#/">首页</a> /{" "}
              </>
            )}
            {title}
          </span>
          <button
            aria-label="搜索笔记"
            className="search"
            onClick={() => show(true)}
          >
            <Search />
            搜索笔记…<kbd>{searchShortcut}</kbd>
          </button>
          <button title="排版设置" onClick={() => prefs(!settings)}>
            <Type />
          </button>
          <button title="切换主题" onClick={() => theme(!dark)}>
            {dark ? <Sun /> : <Moon />}
          </button>
          {settings && (
            <section className="settings">
              基础字号 {font}
              <input
                type="range"
                min="14"
                max="24"
                value={font}
                onChange={(e) => size(+e.target.value)}
              />
              <button onClick={() => face(!serif)}>
                切换为{serif ? "无衬线体" : "宋体"}
              </button>
            </section>
          )}
        </header>
        <main key={kind + "/" + path}>
          <Suspense fallback="正在载入…">
            {!w ? (
              <button onClick={retry}>
                {status} <RefreshCw />
              </button>
            ) : kind === "note" ? (
              error ? (
                <button onClick={retry}>{error}</button>
              ) : !current ? (
                <a href="#/">笔记已删除或未收录，返回首页</a>
              ) : page?.path === path ? (
                <Reader
                  {...{
                    w,
                    page,
                    heading,
                    dark,
                    favorite: stars.includes(path),
                    toggle: () => fav(toggle(stars, path)),
                  }}
                />
              ) : (
                "加载正文…"
              )
            ) : kind === "graph" ? (
              <Graph dark={dark} key={w.indexSha + path} w={w} path={path} />
            ) : kind === "all" ? (
              <>
                <h2>全部分类</h2>
                {cards(true)}
              </>
            ) : kind === "category" ? (
              <>
                <h2>{path}</h2>
                {rows(groupNotes(path).map((e) => e.path))}
              </>
            ) : kind === "stars" || kind === "history" ? (
              <>
                <h2>{title}</h2>
                {rows(kind === "stars" ? stars : history).length
                  ? rows(kind === "stars" ? stars : history)
                  : "暂无记录"}
              </>
            ) : (
              <>
                <section className="hero">
                  <div>PERSONAL KNOWLEDGE BASE</div>
                  <h1>Heny 的知识库</h1>
                  <p>
                    <BookOpen /> {notes.length} 篇笔记　
                    <Layers /> {groups.length} 个分类
                  </p>
                </section>
                <h2>
                  <Layers />
                  学科分类
                  <a href="#/all">
                    查看全部 <ChevronRight />
                  </a>
                </h2>
                {cards()}
                <h2>
                  <Clock3 />
                  {recentPaths.length ? "最近更新" : "笔记精选"}
                </h2>
                {rows(
                  recentPaths.length
                    ? recentPaths.slice(0, 7)
                    : groups.slice(0, 7).map((g) => groupNotes(g)[0].path),
                )}
              </>
            )}
          </Suspense>
        </main>
      </div>
      {search && w && (
        <SearchBox key={w.indexSha} w={w} close={() => show(false)} />
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
