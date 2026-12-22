import { get, set, update as modify } from "idb-keyval";
export type Entry = {
  path: string;
  sha: string;
  type: "note" | "asset";
  title: string;
  aliases: string[];
  tags: string[];
};
export type Wiki = {
  revision?: number;
  updatedAt?: string;
  noteCount?: number;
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
export class StaleIndex extends Error {}

export function saveSnapshot(w: Wiki) {
  // A slower tab must not overwrite a newer snapshot.
  return modify<Wiki>("snapshot", (latest) =>
    latest && (latest.revision ?? 0) > (w.revision ?? 0) ? latest : w,
  ).catch(() => {});
}

const valid = (s: string) => typeof s === "string" && /^[a-f0-9]{40}$/.test(s);

async function manifest(force: boolean) {
  const load = async () => {
    const now = Date.now();
    // Raw may ignore query strings. Reuse each path only after ten minutes.
    const minute = Math.floor(now / 60000);
    const ref = force ? "wiki-index/" : "refs/heads/wiki-index/";
    const endpoint = base + ref + "versions/" + (minute % 10) + ".json";
    const v = await (
      await request(endpoint + "?v=" + (force ? now : minute))
    ).json();
    if (
      v.schema !== 1 ||
      !valid(v.sourceSha) ||
      !valid(v.indexSha) ||
      (v.revision !== undefined &&
        (!Number.isSafeInteger(v.revision) || v.revision < 1))
    )
      throw Error("未知索引");
    return { time: now, v };
  };
  if (typeof indexedDB === "undefined" || !navigator.locks)
    return (await load()).v;
  return navigator.locks.request("heny-wiki-version", async () => {
    const last = await read("manifest");
    const age = Date.now() - last?.time;
    if (!force && age >= 0 && age < 15000) return last.v;
    const result = await load();
    await save("manifest", result);
    return result.v;
  });
}

export async function update(old?: Wiki, force = false): Promise<Wiki> {
  const v = await manifest(force);
  if (
    old?.revision &&
    ((v.revision ?? 0) < old.revision ||
      (v.revision === old.revision && v.indexSha !== old.indexSha))
  )
    throw new StaleIndex();
  if (old && old.indexSha === v.indexSha) return old;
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
  if (
    v.noteCount !== undefined &&
    v.noteCount !== tree.filter((e) => e.type === "note").length
  )
    throw Error("笔记数量不匹配");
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
export async function recent(w: Wiki): Promise<[string, string][]> {
  if (!w.revision) return [];
  const list = await index<{ path: string; updatedAt: string }[]>(w, "recent");
  const notes = new Set(
    w.tree.filter((e) => e.type === "note").map((e) => e.path),
  );
  return list
    .filter(
      (e) => notes.has(e.path) && Number.isFinite(Date.parse(e.updatedAt)),
    )
    .map((e) => [e.path, e.updatedAt.slice(0, 10)]);
}
