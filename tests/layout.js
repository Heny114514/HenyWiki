import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({
  channel: "chrome",
  ignoreDefaultArgs: ["--hide-scrollbars"],
});
try {
  for (const scale of [0.9, 1, 1.25, 1.5]) {
    const p = await b.newPage({
      deviceScaleFactor: scale,
      reducedMotion: "reduce",
      viewport: {
        width: Math.round(2490 / scale),
        height: Math.round(1340 / scale),
      },
    });
    await p.addInitScript(() => {
      Object.defineProperty(navigator, "platform", { value: "Win32" });
      localStorage.setItem("dark", "true");
    });
    const base = process.argv[2] || "http://localhost:4173/HenyWiki/";
    await p.goto(base);
    await p.waitForSelector(".hero");
    assert.equal(await p.locator(".search kbd").innerText(), "Ctrl + K");
    const check = async () =>
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    await check();
    await p.goto(
      base + "#/note/" + encodeURIComponent("操作系统原理/01-绪论.md"),
    );
    await p.waitForSelector("article img[alt=Mermaid]");
    await p.waitForFunction(
      () => document.querySelectorAll("article img[alt=Mermaid]").length >= 7,
    );
    await p
      .locator("article img[alt=Mermaid]")
      .nth(3)
      .evaluate((el) => el.scrollIntoView());
    await p.waitForTimeout(300);
    if (scale === 1)
      await p.screenshot({ path: "/tmp/windows-note.png", scale: "css" });
    const dims = await p.evaluate(() => {
      const rect = (sel) => document.querySelector(sel).getBoundingClientRect();
      return {
        width: innerWidth,
        side: rect(".side").width,
        gutter: rect(".reader").left - rect(".side").right,
        rightGutter: document.documentElement.clientWidth - rect("aside").right,
        icon: rect("header button svg").width,
        body: rect("article").width,
        font: getComputedStyle(document.querySelector("article")).fontSize,
        outline: rect("aside").width,
      };
    });
    console.log(scale, dims);
    assert.ok(dims.gutter < dims.width * 0.025);
    assert.ok(Math.abs(dims.gutter - dims.rightGutter) < 1);
    if (scale <= 1) {
      assert.equal(dims.font, "18px");
      assert.ok(Math.abs(dims.icon - 1.1875 * 18) < 0.1);
      assert.equal(dims.side, 297);
    }
    assert.ok(dims.body > dims.width * 0.62);
    await check();
    if (scale === 1.25) {
      for (const width of [1536, 1280, 1093, 961, 940, 820, 768, 390, 320]) {
        await p.setViewportSize({ width, height: width < 500 ? 800 : 540 });
        await check();
        if (width === 940) await p.click('[title="切换目录"]');
        if (width === 820) {
          await p.setViewportSize({ width: 1280, height: 650 });
          await p.waitForSelector(".cover", { state: "detached" });
        }
      }
    }
    await p.close();
  }
} finally {
  await b.close();
}
