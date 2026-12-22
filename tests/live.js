import assert from "node:assert/strict";
import { chromium } from "playwright";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage({ viewport: { width: 1360, height: 920 } });
  p.on("pageerror", (e) => console.log("error", e.message));
  p.on("requestfailed", (r) =>
    console.log("fail", r.url().slice(0, 110), r.failure()),
  );
  p.on("response", (r) => {
    if (!r.ok()) console.log("HTTP", r.status(), r.url().slice(0, 120));
  });
  const base = process.argv[2] || "http://localhost:4173/HenyWiki/";
  let apiCalls = 0;
  p.on("request", (r) => {
    if (new URL(r.url()).hostname === "api.github.com") apiCalls++;
  });
  const recent = p.waitForResponse((r) => r.url().endsWith("/recent.json"));
  await p.goto(base);
  await p.waitForSelector(".hero", { timeout: 20000 });
  const entries = await (await recent).json();
  await p.waitForSelector(".row time:not(:empty)");
  assert.deepEqual(
    await p.locator(".row").evaluateAll((rows) => rows.map((row) => row.title)),
    entries.slice(0, 7).map((e) => e.path),
  );
  assert.equal(apiCalls, 0);
  console.log("recent index matched", entries.length, "entries");
  await p.screenshot({ path: "/tmp/heny.png" });
  await p.click(".search");
  await p.fill("input", "库仑定律");
  await p.waitForSelector(".result");
  console.log("search", await p.locator(".result").count());
  await p.keyboard.press("Escape");
  await p.click('a[href="#/graph"]');
  await p.waitForSelector("canvas");
  console.log("graph ok");
  await p.goto(base + "#/note/" + encodeURIComponent("大学物理/静电场分布.md"));
  await p.waitForSelector("article", { timeout: 60000 });
  await p.reload();
  await p.waitForSelector("article");
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(1500);
  console.log(
    await p.evaluate(() => [
      document.title,
      document.body.scrollWidth,
      document.querySelectorAll(".katex").length,
      Array.from(document.images).map((i) => i.naturalWidth),
      document.querySelector("article").innerText.slice(0, 160),
    ]),
  );
  assert.ok(await p.locator(".katex").count());
  assert.ok(await p.locator("article img").count());
  assert.ok(
    await p.evaluate(() =>
      Array.from(document.images).every((i) => i.naturalWidth > 0),
    ),
  );
  assert.equal(await p.evaluate(() => document.body.scrollWidth), 390);
  console.log("formula errors", await p.locator(".katex-error").count());
  await p.screenshot({ path: "/tmp/henym.png" });
  await p.setViewportSize({ width: 1280, height: 850 });
  await p.waitForTimeout(300);
  await p.mouse.wheel(0, 600);
  await p.waitForTimeout(500);
  const before = await p.evaluate(() => scrollY);
  assert.ok(before > 0);
  await p.context().setOffline(true);
  await p.click('a[href="#/history"]');
  await p.click(".row");
  await p.waitForSelector("article img");
  await p.waitForTimeout(800);
  const after = await p.evaluate(() => scrollY);
  console.log("offline progress", before, after);
  assert.equal(after, before);
} finally {
  await browser.close();
}
