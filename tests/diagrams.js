import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 850 },
  });
  page.setDefaultTimeout(13000);
  const path = "示例.md";
  await page.route("https://api.github.com/**", (r) => r.fulfill({ json: [] }));
  await page.route("https://raw.githubusercontent.com/**", (r) => {
    const url = r.request().url();
    if (new URL(url).pathname.includes("/wiki-index/versions/"))
      return r.fulfill({
        json: {
          schema: 1,
          indexSha: "a".repeat(40),
          sourceSha: "b".repeat(40),
        },
      });
    if (url.endsWith("tree.json"))
      return r.fulfill({
        json: [
          {
            path,
            sha: "c".repeat(40),
            type: "note",
            title: "示例",
            aliases: [],
            tags: [],
          },
        ],
      });
    if (url.endsWith(".json")) return r.fulfill({ json: {} });
    const graph = (n) =>
      [
        "```mermaid",
        "flowchart LR",
        Array.from({ length: n }, (_, i) => "N" + i + "[操作系统]").join(
          " --> ",
        ),
        "```",
      ].join("\n");
    return r.fulfill({
      body: ["# 流程图", graph(2), graph(12), "正文\n\n".repeat(50)].join(
        "\n\n",
      ),
    });
  });
  await page.goto(
    (process.argv[2] || "http://localhost:4173/HenyWiki/") +
      "#/note/" +
      encodeURIComponent(path),
  );
  const box = page.locator(".diagram-viewport").nth(1);
  await page.waitForSelector('.diagram-viewport[tabindex="0"]');
  await box.scrollIntoViewIfNeeded();
  const check = async (size) => {
    const dims = await page
      .locator(".diagram-viewport img")
      .evaluateAll((els) =>
        els.map((e) => [e.naturalWidth, e.width, e.naturalHeight, e.height]),
      );
    assert.equal(dims.length, 2);
    for (const [w, x, h, y] of dims) {
      assert.ok(w > 0 && Math.abs((w * size) / 16 - x) < 1);
      assert.ok(h > 0 && Math.abs((h * size) / 16 - y) < 1);
    }
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    console.log(size, dims);
  };
  await check(16);
  assert.equal(await page.locator(".diagram-hint").count(), 0);
  await box.hover();
  const initialY = await page.evaluate(() => scrollY);
  await page.mouse.wheel(0, 120);
  await page.waitForFunction((n) => scrollY > n, initialY);
  assert.equal(await box.evaluate((el) => el.scrollLeft), 0);
  await box.hover();
  const y = await page.evaluate(() => scrollY);
  await page.keyboard.down("Shift");
  await page.mouse.wheel(0, 130);
  await page.keyboard.up("Shift");
  await page.waitForFunction(
    () => document.querySelectorAll(".diagram-viewport")[1].scrollLeft > 0,
  );
  const x = await box.evaluate((el) => el.scrollLeft);
  await page.mouse.wheel(120, 0);
  await page.waitForFunction(
    (n) => document.querySelectorAll(".diagram-viewport")[1].scrollLeft > n,
    x,
  );
  assert.equal(await page.evaluate(() => scrollY), y);
  const middle = await box.evaluate((el) => el.scrollLeft);
  await page.mouse.wheel(0, 120);
  await page.waitForFunction((n) => scrollY > n, y);
  assert.equal(await box.evaluate((el) => el.scrollLeft), middle);
  await page.click('[title="排版设置"]');
  await page.locator("input[type=range]").press("End");
  await check(24);
  await page.setViewportSize({ width: 390, height: 844 });
  await check(24);
  await page.emulateMedia({ media: "print" });
  assert.ok(await box.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
  console.log(
    "Normal wheel, Shift+wheel, horizontal gesture, text size, mobile and print passed",
  );
} finally {
  await browser.close();
}
