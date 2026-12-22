import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  p.setDefaultTimeout(10000);
  p.on("pageerror", console.error);
  const path = "课程/渲染测试.md";
  await p.route("https://api.github.com/**", (r) => r.fulfill({ json: [] }));
  await p.route("https://raw.githubusercontent.com/**", (r) => {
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
            title: "渲染测试",
            aliases: [],
            tags: [],
          },
        ],
      });
    if (url.endsWith(".json")) return r.fulfill({ json: {} });
    return r.fulfill({
      body: [
        "# 一、静电场与电势",
        "## 电场强度",
        "- **系统功能调用（程序接口）**：面向程序员，以**系统函数和系统调用（System Call）**的形式提供。",
        "以**（程序接口）**为例，代码 `**（程序接口）**` 保持原样。",
        "**电场强度** 是描述电场的物理量。==重点==\n下一行<br>换行",
        "> [!example] 例题 **一**\n> 已知 $F=qE$，求电场强度。",
        "> [!warning]- 注意\n> 这是提示。",
        "$$E=\\dfrac{F}{q}$$",
        '<table><tr><td rowspan="2">$x^2$</td><td>一</td></tr><tr><td>二</td></tr></table>',
        '<div class="answer-space medium"></div>',
        "<script>alert(1)</script>",
        '<div onclick="alert(1)" style="position:fixed">安全内容</div>',
        "```js\nconst x = 3\n```",
        "[[渲染测试]] 和 *斜体*",
        "---",
        "### 定义",
        "#### 练习",
        "##### 思考",
        "###### 答案",
        "```mermaid\nflowchart LR\n A --> B\n```",
      ].join("\n\n"),
    });
  });
  await p.goto(
    (process.argv[2] || "http://localhost:4173/HenyWiki/") +
      "#/note/" +
      encodeURIComponent(path),
  );
  await p.waitForSelector("article img[alt=Mermaid]");
  await p.screenshot({ path: "/tmp/phycat-check.png" });
  const css = (sel, prop) =>
    p
      .locator(sel)
      .first()
      .evaluate((e, k) => getComputedStyle(e)[k], prop);
  assert.equal(await css("article h1", "color"), "rgb(152, 36, 60)");
  assert.deepEqual(await p.locator("article li strong").allTextContents(), [
    "系统功能调用（程序接口）",
    "系统函数和系统调用（System Call）",
  ]);
  assert.equal(
    await p.locator("article p:has(code) strong").innerText(),
    "（程序接口）",
  );
  assert.equal(
    await p.locator("article p code").innerText(),
    "**（程序接口）**",
  );
  assert.equal(await p.locator("article mark").innerText(), "重点");
  assert.equal(await p.locator("article br").count(), 2);
  assert.equal(await p.locator("article .katex").count(), 3);
  assert.equal(await p.locator("article .katex-display").count(), 1);
  assert.equal(await p.locator('article td[rowspan="2"] .katex').count(), 1);
  assert.equal(await p.locator("article .hljs-keyword").count(), 1);
  assert.equal(
    await p
      .locator("article script, article [onclick],article div[style]")
      .count(),
    0,
  );
  assert.equal(await css(".answer-space", "display"), "none");
  assert.equal(await p.locator(".callout-warning[open]").count(), 0);
  const pseudo = (selector, property, part = "::before") =>
    p
      .locator(selector)
      .first()
      .evaluate(
        (el, [prop, pseudo]) => getComputedStyle(el, pseudo)[prop],
        [property, part],
      );
  const hover = async (selector) => {
    await p.locator(selector).first().hover();
    await p.waitForTimeout(440);
  };
  const height = () => p.locator("article").evaluate((el) => el.offsetHeight);
  const before = await height();
  await hover("article h1");
  assert.equal(await pseudo("article h1", "height"), "32px");
  await hover(".callout-example");
  assert.equal(await pseudo(".callout-example", "opacity", "::after"), "0.2");
  await hover("article td");
  assert.notEqual(await css("article td", "boxShadow"), "none");
  await hover("article hr");
  assert.equal(await pseudo("article hr", "rotate", "::after"), "225deg");
  await hover("article em");
  assert.equal(await css("article em", "animationName"), "underline-flow");
  await p.locator("article a").first().focus();
  await p.waitForSelector("article .preview");
  await p.waitForTimeout(360);
  assert.equal(await pseudo("article a", "translate"), "-4px");
  assert.equal(await height(), before);
  await p.emulateMedia({ reducedMotion: "reduce" });
  await hover("article h1");
  assert.equal(await pseudo("article h1", "height"), "22px");
  await p.mouse.move(0, 0);
  await p.emulateMedia({ reducedMotion: "no-preference" });
  await p.click(".callout-warning summary");
  await p.waitForTimeout(350);
  assert.ok((await height()) > before);
  assert.equal(await p.locator(".callout-warning[open]").count(), 1);
  await p.click('button[title="切换主题"]');
  await p.waitForSelector("html.dark");
  await p.waitForTimeout(440);
  assert.equal(
    await css(".callout-example .callout-title", "color"),
    "rgb(229, 174, 211)",
  );
  await p.screenshot({ path: "/tmp/phycat-dark.png" });
  await p.emulateMedia({ media: "print" });
  assert.equal(await css(".side", "display"), "none");
  assert.equal(await css(".answer-space", "display"), "block");
  assert.ok(
    Math.abs(
      parseFloat(await css(".answer-space", "height")) - (45 * 96) / 25.4,
    ) < 1,
  );
  console.log(
    "Phycat, Callout, Mermaid, math, table, HTML filtering and print checks passed",
  );
} finally {
  await browser.close();
}
