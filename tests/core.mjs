import test from "node:test";
import assert from "node:assert/strict";
import { resolve, route, decode, update, content } from "../src/data.ts";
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
    url.endsWith("version.json")
      ? Response.json({
          schema: 1,
          indexSha: "a".repeat(40),
          sourceSha: "b".repeat(40),
        })
      : new Response(null, { status: 404 });
  await assert.rejects(update(), /404/);
});
