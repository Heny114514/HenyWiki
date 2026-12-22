import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage();
  p.setDefaultTimeout(7000);
  await p.clock.install();
  const checks = [];
  let apiCalls = 0;
  let version = 1,
    fail = false;
  const sha = (n) => String(n).repeat(40),
    path = "课程/讲义 #1.md";
  const respond = (r, data) => r.fulfill({ json: data });
  await p.route("https://api.github.com/**", (r) => {
    apiCalls++;
    return respond(r, []);
  });
  await p.route("https://raw.githubusercontent.com/**", (r) => {
    const url = decodeURIComponent(r.request().url());
    if (new URL(r.request().url()).pathname.includes("/wiki-index/versions/")) {
      checks.push(new URL(url).searchParams.get("v"));
      return respond(r, {
        schema: 1,
        revision: version,
        indexSha: sha(version),
        sourceSha: sha(version + 4),
      });
    }
    if (url.endsWith("recent.json"))
      return respond(r, [{ path, updatedAt: "2026-12-20T08:00:00Z" }]);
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
    (process.argv[2] || "http://localhost:4173/HenyWiki/") +
      "#/note/" +
      encodeURIComponent(path),
  );
  await p.waitForSelector('article img[width="60"]');
  await p.waitForSelector(".callout");
  await p.evaluate(() => scrollTo(0, 800));
  await p.waitForTimeout(200);
  version = 2;
  fail = true;
  await p.clock.fastForward(61000);
  await p.waitForSelector("text=同步失败");
  assert.match(await p.innerText("article"), /版本1/);
  fail = false;
  await p.click(".sync");
  await p.waitForSelector("text=版本2");
  await p.waitForSelector("text=新建");
  assert.equal(await p.evaluate(() => scrollY), 800);
  assert.equal(checks.length, 3);
  assert.ok(Number(checks[0]) > 0 && Number(checks[1]) > Number(checks[0]));
  assert.ok(Number(checks[2]) > 1e12);
  version = 1;
  await p.click(".sync");
  await p.getByText("等待最新索引").waitFor();
  assert.match(await p.innerText("article"), /版本2/);
  await p.context().setOffline(true);
  await p.getByText("离线阅读").waitFor();
  await p.clock.fastForward(125000);
  assert.equal(checks.length, 4);
  version = 3;
  await p.context().setOffline(false);
  await p.waitForSelector("text=笔记已删除");
  assert.equal(checks.length, 5);
  assert.equal(apiCalls, 0);
  console.log(
    "snapshot rollback, update, position, addition and deletion passed",
  );
} finally {
  await browser.close();
}
