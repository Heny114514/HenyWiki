import { get, set } from "idb-keyval";
export type Entry = {
  path: string;
  sha: string;
  type: "note" | "asset";
  title: string;
  aliases: string[];
  tags: string[];
};
export type Wiki = {
  indexSha: string;
  sourceSha: string;
  tree: Entry[];
  recent: string[];
};
export const base =
  "https://raw.githubusercontent.com/Heny114514/obsidianNotes/";
export const uri = encodeURIComponent;
export const route = (path: string, h = "") =>
  "#/note/" + uri(path) + (h ? "#" + uri(h) : "");
export function decode(s = "") {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}
export async function request(url: string) {
  const r = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(25000),
  });
  if (!r.ok) throw Error(String(r.status));
  return r;
}
export const read = (k: string) => get(k).catch(() => undefined);
export const save = (k: string, v: unknown) => set(k, v).catch(() => {});
export async function cached<T>(
  key: string,
  load: () => Promise<T>,
): Promise<T> {
  const hit = await read(key);
  if (hit !== undefined) return hit;
  const value = await load();
  await save(key, value);
  return value;
}
export async function update(old?: Wiki): Promise<Wiki> {
  const v = await (
    await request(base + "refs/heads/wiki-index/version.json")
  ).json();
  const valid = (s: string) =>
    typeof s === "string" && /^[a-f0-9]{40}$/.test(s);
  if (v.schema !== 1 || !valid(v.sourceSha) || !valid(v.indexSha))
    throw Error("未知索引");
  if (old?.indexSha === v.indexSha) return old!;
  const tree: Entry[] = await (
    await request(base + v.indexSha + "/tree.json")
  ).json();
  if (
    !Array.isArray(tree) ||
    !tree.every(
      (e) =>
        valid(e.sha) &&
        typeof e.path === "string" &&
        !e.path.split("/").some((p) => ["", ".", ".."].includes(p)) &&
        (e.type === "asset" ||
          (e.type === "note" &&
            typeof e.title === "string" &&
            Array.isArray(e.aliases))),
    )
  )
    throw Error("目录无效");
  const changes = old
    ? tree
        .filter((e) => old.tree.find((o) => o.path === e.path)?.sha !== e.sha)
        .map((e) => e.path)
    : [];
  return {
    ...v,
    tree,
    recent: [...new Set([...changes, ...(old?.recent ?? [])])].slice(0, 200),
  };
}
export function index<T>(w: Wiki, name: string) {
  return cached<T>(w.indexSha + name, async () =>
    (await request(base + w.indexSha + "/" + name + ".json")).json(),
  );
}
export function content(w: Wiki, e: Entry) {
  if (!w.tree.includes(e)) throw Error("未收录");
  return cached<string | Blob>(e.sha + e.path, async () => {
    const r = await request(
      base + w.sourceSha + "/" + e.path.split("/").map(uri).join("/"),
    );
    if (e.type === "note") return r.text();
    return r.blob();
  });
}
export function resolve(tree: Entry[], from: string, target: string) {
  if (!target) return tree.filter((e) => e.path === from);
  const parts = target.startsWith("/") ? [] : from.split("/").slice(0, -1);
  for (const p of target.split("/"))
    if (p === "..") parts.pop();
    else if (p && p !== ".") parts.push(p);
  for (const path of [parts.join("/"), target.replace(/^\//, "")]) {
    const exact = tree.find((e) => e.path === path || e.path === path + ".md");
    if (exact) return [exact];
  }
  return tree.filter(
    (e) =>
      e.path.endsWith("/" + target) ||
      e.path.endsWith("/" + target + ".md") ||
      e.title === target ||
      e.aliases?.includes(target),
  );
}
export async function recent(w: Wiki) {
  return cached<[string, string][]>("dates" + w.sourceSha, async () => {
    const api = "https://api.github.com/repos/Heny114514/obsidianNotes/commits";
    const list = await (
      await request(api + "?per_page=8&sha=" + w.sourceSha)
    ).json();
    const result = new Map<string, string>();
    for (const c of list) {
      const detail = await (await request(api + "/" + c.sha)).json();
      for (const f of detail.files)
        if (
          !result.has(f.filename) &&
          w.tree.some((e) => e.type === "note" && e.path === f.filename)
        )
          result.set(f.filename, c.commit.committer.date.slice(0, 10));
      if (result.size >= 6) break;
    }
    return [...result];
  }).catch(async () => {
    const dates = await (
      await request(import.meta.env.BASE_URL + "dates.json")
    ).json();
    return w.tree
      .filter((e) => e.type === "note" && dates[e.sha])
      .map<[string, string]>((e) => [e.path, dates[e.sha]])
      .sort((a, b) => b[1].localeCompare(a[1]));
  });
}
