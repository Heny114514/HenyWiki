// Build-time fallback for visitors whose public API quota is exhausted.
import { writeFile } from "node:fs/promises";
import { update } from "./src/data.ts";
const wiki = await update();
const api = "https://api.github.com/repos/Heny114514/obsidianNotes/commits";
async function json(url) {
  const r = await fetch(url, {
    headers: { Authorization: "Bearer " + process.env.GITHUB_TOKEN },
  });
  if (!r.ok) throw Error(String(r.status));
  return r.json();
}
const dates = {};
for (const commit of await json(api + "?per_page=30&sha=" + wiki.sourceSha)) {
  const detail = await json(api + "/" + commit.sha);
  for (const f of detail.files) {
    if (
      wiki.tree.some(
        (e) => e.type === "note" && e.path === f.filename && e.sha === f.sha,
      )
    )
      dates[f.sha] ??= commit.commit.committer.date.slice(0, 10);
  }
  if (Object.keys(dates).length >= 12) break;
}
await writeFile("dist/dates.json", JSON.stringify(dates));
