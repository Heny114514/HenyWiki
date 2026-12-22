import { cached, index, type Wiki, type Entry } from "./data";
type Row = Entry & { text: string };
let rows: Row[], tokens: Map<string, number[]>;
const segment = new Intl.Segmenter("zh", { granularity: "word" });
onmessage = async ({
  data: { wiki, q },
}: {
  data: { wiki: Wiki; q: string };
}) => {
  try {
    if (wiki) {
      rows = await index(wiki, "search");
      tokens = await cached(wiki.indexSha + "terms", async () => {
        const map = new Map<string, number[]>();
        rows.forEach((r, i) => {
          const words = new Set<string>();
          for (const s of segment.segment(r.text.toLowerCase()))
            if (s.isWordLike) words.add(s.segment);
          for (const word of words) {
            if (!map.has(word)) map.set(word, []);
            map.get(word)!.push(i);
          }
        });
        return map;
      });
      postMessage(null);
      return;
    }
    const term = q.toLowerCase(),
      hits = new Set(tokens.get(term));
    postMessage(
      rows
        .map((r, i) => {
          const match = (s: string) => s.toLowerCase().includes(term);
          const pos = r.text.toLowerCase().indexOf(term);
          const score = match(r.title)
            ? 10
            : r.aliases.some(match)
              ? 8
              : r.tags.some(match)
                ? 6
                : hits.has(i)
                  ? 4
                  : pos >= 0
                    ? 2
                    : 0;
          return {
            path: r.path,
            score,
            snippet: r.text.slice(Math.max(0, pos - 28), pos + 70),
          };
        })
        .filter((r) => r.score)
        .sort((a, b) => b.score - a.score),
    );
  } catch {
    postMessage(false);
  }
};
