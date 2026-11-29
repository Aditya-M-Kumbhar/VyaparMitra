const feeds = [
  [
    "Food & staples",
    "India retail food inflation wholesale prices rice pulses edible oil",
  ],
  ["Supply & trade", "India FMCG kirana retail supply wholesale goods"],
  ["Market policy", "India RBI inflation commodity trade retail economy"],
];
const relevant =
  /\b(inflation|wholesale|retail|kirana|fmcg|commodit(?:y|ies)|pulses|rice|wheat|oil|sugar|spices|supply|trade|rbi|prices?)\b/i;
let cache, inflight;
const plain = (s) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]*>/g, "")
    .replace(
      /&(amp|quot|apos|lt|gt|#39|#x27|#160);/g,
      (_, x) =>
        ({
          amp: "&",
          quot: '"',
          apos: "'",
          lt: "<",
          gt: ">",
          "#39": "'",
          "#x27": "'",
          "#160": " ",
        })[x],
    )
    .trim();
async function refresh() {
  const results = await Promise.allSettled(
    feeds.map(async ([topic, term]) => {
      const url = new URL("https://news.google.com/rss/search");
      url.search = new URLSearchParams({
        q: term + " when:7d",
        hl: "en-IN",
        gl: "IN",
        ceid: "IN:en",
      });
      const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
      if (!res.ok) throw Error();
      const xml = await res.text(),
        items = [];
      for (const match of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
        const field = (tag) =>
          plain(
            match[1].match(
              new RegExp(
                "<" + tag + "(?:\\s[^>]*)?>([\\s\\S]*?)<\\/" + tag + ">",
                "i",
              ),
            )?.[1] || "",
          );
        const source = field("source"),
          full = field("title"),
          link = field("link"),
          date = new Date(field("pubDate"));
        const title =
          source && full.endsWith(" - " + source)
            ? full.slice(0, -source.length - 3)
            : full;
        if (
          !title ||
          !source ||
          !relevant.test(title) ||
          !link.startsWith("https://news.google.com/") ||
          !Number.isFinite(+date) ||
          Date.now() - date > 8 * 86400000
        )
          continue;
        items.push({ title, source, link, date: date.toISOString(), topic });
        if (items.length >= 8) break;
      }
      return items;
    }),
  );
  const seen = new Set(),
    articles = results
      .flatMap((x) => (x.status === "fulfilled" ? x.value : []))
      .sort((a, b) => b.date.localeCompare(a.date))
      .filter((x) => {
        const key = x.title.toLowerCase().replace(/\W+/g, "");
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 12);
  if (articles.length || !cache)
    cache = { articles, checkedAt: new Date().toISOString(), stale: false };
  return articles.length ? cache : { ...cache, stale: true };
}
export function marketNews() {
  if (
    cache &&
    !cache.stale &&
    Date.now() - Date.parse(cache.checkedAt) < 300000 &&
    cache.articles.length
  )
    return Promise.resolve(cache);
  inflight ||= refresh().finally(() => {
    inflight = null;
  });
  return inflight;
}
export async function translateBriefing(briefing, lang) {
  const key = process.env.AZURE_TRANSLATOR_KEY;
  if (!key || !["hi", "mr"].includes(lang) || !briefing.articles.length)
    return briefing;
  const url = new URL(
    "https://api.cognitive.microsofttranslator.com/translate?api-version=3.0&from=en&to=" +
      lang,
  );
  const headers = {
    "Content-Type": "application/json",
    "Ocp-Apim-Subscription-Key": key,
  };
  if (process.env.AZURE_TRANSLATOR_REGION)
    headers["Ocp-Apim-Subscription-Region"] =
      process.env.AZURE_TRANSLATOR_REGION;
  try {
    const response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(briefing.articles.map((x) => ({ Text: x.title }))),
      signal: AbortSignal.timeout(6500),
    });
    if (!response.ok) return briefing;
    const translations = await response.json();
    if (
      translations.length !== briefing.articles.length ||
      translations.some((x) => !x.translations?.[0]?.text)
    )
      return briefing;
    return {
      ...briefing,
      translated: true,
      articles: briefing.articles.map((item, i) => ({
        ...item,
        title: translations[i].translations[0].text,
      })),
    };
  } catch {
    return briefing;
  }
}
