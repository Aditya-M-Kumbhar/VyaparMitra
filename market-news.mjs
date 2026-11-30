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
const translationCache = new Map();

export async function translateBriefing(
  briefing,
  lang,
  { env = process.env, request = fetch } = {},
) {
  const azureKey = env.AZURE_TRANSLATOR_KEY?.trim();
  const sarvamKey = env.SARVAM_API_KEY?.trim();
  if ((!azureKey && !sarvamKey) || !["hi", "mr"].includes(lang))
    return briefing;
  const articles = briefing.articles.slice(0, 7);
  if (!articles.length) return briefing;
  const titles = articles.map((article) => article.title);
  const key = JSON.stringify([
    lang,
    Boolean(azureKey),
    Boolean(sarvamKey),
    titles,
  ]);
  const now = Date.now();
  for (const [entry, cached] of translationCache) {
    if (cached.until <= now) translationCache.delete(entry);
  }
  let cached = translationCache.get(key);
  if (!cached) {
    if (translationCache.size >= 32) return briefing;
    cached = { until: now + 60_000 };
    cached.pending = (async () => {
      const translated =
        (azureKey &&
          (await azureTitles(titles, lang, azureKey, env, request))) ||
        (sarvamKey && (await sarvamTitles(titles, lang, sarvamKey, request)));
      if (translated) cached.until = Date.now() + 30 * 60_000;
      return translated;
    })();
    translationCache.set(key, cached);
  }
  const translated = await cached.pending;
  return translated
    ? {
        ...briefing,
        translated: true,
        articles: articles.map((article, i) => ({
          ...article,
          title: translated[i],
        })),
      }
    : briefing;
}

async function azureTitles(titles, lang, key, env, request) {
  try {
    const headers = {
      "Content-Type": "application/json",
      "Ocp-Apim-Subscription-Key": key,
    };
    if (env.AZURE_TRANSLATOR_REGION)
      headers["Ocp-Apim-Subscription-Region"] = env.AZURE_TRANSLATOR_REGION;
    const response = await request(
      "https://api.cognitive.microsofttranslator.com/translate?api-version=3.0&from=en&to=" +
        lang,
      {
        method: "POST",
        headers,
        body: JSON.stringify(titles.map((Text) => ({ Text }))),
        signal: AbortSignal.timeout(6500),
      },
    );
    if (!response.ok) return null;
    const data = await response.json();
    if (!Array.isArray(data) || data.length !== titles.length) return null;
    const translations = data.map((item) => item?.translations?.[0]?.text);
    return translations.every(validTranslation) ? translations : null;
  } catch {
    return null;
  }
}

async function sarvamTitles(titles, lang, key, request) {
  const signal = AbortSignal.timeout(8000);
  const results = await Promise.all(
    titles.map(async (input) => {
      if (typeof input !== "string" || !input.trim() || input.length > 2000)
        return null;
      try {
        const response = await request("https://api.sarvam.ai/translate", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "api-subscription-key": key,
          },
          body: JSON.stringify({
            input,
            source_language_code: "en-IN",
            target_language_code: lang + "-IN",
            model: "sarvam-translate:v1",
          }),
          signal,
        });
        if (!response.ok) return null;
        const { translated_text: text } = await response.json();
        return validTranslation(text) ? text.trim() : null;
      } catch {
        return null;
      }
    }),
  );
  return results.every(validTranslation) ? results : null;
}

function validTranslation(text) {
  return typeof text === "string" && Boolean(text.trim());
}
