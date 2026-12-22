import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage();
  p.setDefaultTimeout(7000);
  let version = 1,
    fail = false;
  const sha = (n) => String(n).repeat(40),
    path = "课程/讲义 #1.md";
  const respond = (r, data) => r.fulfill({ json: data });
  await p.route("https://api.github.com/**", (r) => respond(r, []));
  await p.route("https://raw.githubusercontent.com/**", (r) => {
    const url = decodeURIComponent(r.request().url());
    if (url.endsWith("version.json"))
      return respond(r, {
        schema: 1,
        indexSha: sha(version),
        sourceSha: sha(version + 4),
      });
    if (url.endsWith("tree.json"))
      return respond(
        r,
        version === 3
          ? []
          : [
              {
                path,
                title: "讲义",
                aliases: [],
                tags: [],
                type: "note",
                sha: sha(version),
              },
              { path: "图片.png", type: "asset", sha: sha(version + 1) },
              ...(version === 2
                ? [
                    {
                      path: "新建.md",
                      type: "note",
                      title: "新建",
                      aliases: [],
                      tags: [],
                      sha: sha(4),
                    },
                  ]
                : []),
            ],
      );
    if (url.endsWith(".json")) return respond(r, {});
    if (url.endsWith(".png"))
      return fail
        ? r.fulfill({ status: 404 })
        : r.fulfill({
            contentType: "image/png",
            body: Buffer.from(
              "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aV0AAAAASUVORK5CYII=",
              "base64",
            ),
          });
    return r.fulfill({
      body:
        "版本" +
        version +
        "\n\n![[图片.png|60]]\n\n> [!note] 测试\n> 描述\n\n[[讲义 #1]]\n\n" +
        "长文段落\n\n".repeat(100),
    });
  });
  await p.goto(
    "http://localhost:4173/HenyWiki/#/note/" + encodeURIComponent(path),
  );
  await p.waitForSelector('article img[width="60"]');
  await p.waitForSelector(".callout");
  await p.evaluate(() => scrollTo(0, 800));
  await p.waitForTimeout(200);
  version = 2;
  fail = true;
  await p.click(".sync");
  await p.waitForSelector("text=同步失败");
  assert.match(await p.innerText("article"), /版本1/);
  fail = false;
  await p.click(".sync");
  await p.waitForSelector("text=版本2");
  await p.waitForSelector("text=新建");
  assert.equal(await p.evaluate(() => scrollY), 800);
  version = 3;
  await p.click(".sync");
  await p.waitForSelector("text=笔记已删除");
  console.log(
    "snapshot rollback, update, position, addition and deletion passed",
  );
} finally {
  await browser.close();
}
