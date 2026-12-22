import test from "node:test";
import assert from "node:assert/strict";
import {
  resolve,
  route,
  decode,
  update,
  content,
  StaleIndex,
} from "../src/data.ts";
const a = { path: "甲/同名.md", aliases: ["别称"] },
  b = { path: "乙/同名.md" };
test("relative, ambiguous, alias and Unicode routes", () => {
  assert.deepEqual(resolve([a, b], "甲/一.md", "同名"), [a]);
  assert.deepEqual(resolve([a, b], "甲/一.md", "../乙/同名"), [b]);
  assert.deepEqual(resolve([a, b], "一.md", "同名"), [a, b]);
  assert.deepEqual(resolve([a, b], "一.md", "别称"), [a]);
  assert.equal(decode(route("文 档/#.md").slice(7)), "文 档/#.md");
});
test("reject unlisted files and invalid snapshots", async () => {
  assert.throws(() => content({ tree: [] }, a));
  globalThis.fetch = async () => Response.json({ schema: 2 });
  await assert.rejects(update());
  globalThis.fetch = async (url) =>
    new URL(url).pathname.includes("/wiki-index/versions/")
      ? Response.json({
          schema: 1,
          indexSha: "a".repeat(40),
          sourceSha: "b".repeat(40),
        })
      : new Response(null, { status: 404 });
  await assert.rejects(update(), /404/);
});
test("guard against old manifests and inconsistent note counts", async () => {
  const v = {
    schema: 1,
    sourceSha: "a".repeat(40),
    indexSha: "b".repeat(40),
    revision: 2,
    noteCount: 1,
  };
  globalThis.fetch = async (url) =>
    Response.json(url.includes("/wiki-index/versions/") ? v : []);
  await assert.rejects(update({ ...v, revision: 3 }), StaleIndex);
  await assert.rejects(update({ ...v, indexSha: "c".repeat(40) }), StaleIndex);
  await assert.rejects(update(), /笔记数量/);
  const current = { ...v, tree: [] };
  assert.equal(await update(current), current);
});
