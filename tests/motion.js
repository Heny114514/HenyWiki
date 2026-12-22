import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage({ reducedMotion: "no-preference" });
  await p.addInitScript(() => {
    window.effects = [];
    for (const event of ["animationstart", "transitionstart"])
      document.addEventListener(event, (e) =>
        window.effects.push(e.animationName || e.propertyName),
      );
  });
  await p.goto(process.argv[2] || "http://localhost:4173/HenyWiki/");
  await p.waitForSelector(".hero");
  const folder = p.locator(".tree button").first();
  const panel = p.locator(".branch-frame").first();
  await folder.click();
  await p.waitForTimeout(300);
  assert.ok((await panel.boundingBox()).height > 0);
  await folder.click();
  await p.waitForTimeout(300);
  assert.equal((await panel.boundingBox()).height, 0);
  await p.click(".search");
  await p.waitForTimeout(240);
  await p.keyboard.press("Escape");
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(300);
  await p.click('[title="切换目录"]');
  await p.waitForTimeout(300);
  assert.equal((await p.locator(".side").boundingBox()).x, 0);
  await p.click(".cover", { position: { x: 355, y: 120 } });
  await p.waitForTimeout(300);
  assert.ok(await p.locator(".side").isHidden());
  const effects = await p.evaluate(() => [...new Set(window.effects)]);
  console.log(effects);
  for (const e of [
    "reveal",
    "arrive",
    "pop",
    "rotate",
    "grid-template-rows",
    "translate",
  ])
    assert.ok(effects.includes(e), e);
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.evaluate(() => (window.effects = []));
  await p.locator(".cards a").first().click();
  await p.waitForSelector(".row");
  await p.click('[title="切换目录"]');
  await p.waitForTimeout(250);
  assert.deepEqual(await p.evaluate(() => window.effects), []);
  console.log("Reduced motion passed");
} finally {
  await browser.close();
}
