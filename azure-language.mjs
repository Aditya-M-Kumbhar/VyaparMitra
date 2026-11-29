const quotas = new Map();
function admit(ip) {
  const now = Date.now();
  for (const [id, q] of quotas) if (q.until <= now) quotas.delete(id);
  const client = quotas.get(ip) || { n: 0, until: now + 3600000 },
    total = quotas.get("*") || { n: 0, until: now + 3600000 };
  if (client.n >= 40 || total.n >= 200) return false;
  client.n++;
  total.n++;
  quotas.set(ip, client);
  quotas.set("*", total);
  return true;
}
export async function serveLanguage(req, res) {
  const send = (status, data) => {
    res.writeHead(status, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    });
    res.end(JSON.stringify(data));
  };
  const key = process.env.AZURE_LANGUAGE_KEY,
    base = process.env.AZURE_LANGUAGE_ENDPOINT;
  if (!key || !base) return send(503, { error: "unconfigured" });
  let bytes = 0,
    chunks = [];
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > 8192) return send(413, { error: "too_long" });
    chunks.push(chunk);
  }
  let input;
  try {
    input = JSON.parse(Buffer.concat(chunks)).text;
  } catch {
    return send(400, { error: "invalid_text" });
  }
  if (typeof input !== "string" || !input.trim() || input.length > 1000)
    return send(400, { error: "invalid_text" });
  if (!admit(req.socket.remoteAddress)) return send(429, { error: "quota" });
  try {
    const url = new URL("/language/:analyze-text?api-version=2024-11-01", base);
    if (url.protocol !== "https:") return send(503, { error: "configuration" });
    const detected = await fetch(url, {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        kind: "LanguageDetection",
        parameters: { loggingOptOut: true },
        analysisInput: { documents: [{ id: "1", text: input }] },
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!detected.ok) return send(503, { error: "unavailable" });
    const result = (await detected.json()).results?.documents?.[0]
      ?.detectedLanguage;
    if (
      !result?.iso6391Name ||
      result.iso6391Name === "(Unknown)" ||
      !(result.confidenceScore >= 0.7)
    )
      return send(200, { language: null });
    const language = result.iso6391Name;
    if (language === "en" || !process.env.AZURE_TRANSLATOR_KEY)
      return send(200, { language });
    try {
      const headers = {
        "Content-Type": "application/json",
        "Ocp-Apim-Subscription-Key": process.env.AZURE_TRANSLATOR_KEY,
      };
      if (process.env.AZURE_TRANSLATOR_REGION)
        headers["Ocp-Apim-Subscription-Region"] =
          process.env.AZURE_TRANSLATOR_REGION;
      const toEnglish = new URL(
        "https://api.cognitive.microsofttranslator.com/translate",
      );
      toEnglish.search = new URLSearchParams({
        "api-version": "3.0",
        from: language,
        to: "en",
      }).toString();
      const response = await fetch(toEnglish, {
        method: "POST",
        headers,
        body: JSON.stringify([{ Text: input }]),
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok)
        return send(200, { language, translationUnavailable: true });
      const translated = (await response.json())[0]?.translations?.[0]?.text;
      return send(
        200,
        typeof translated === "string" && translated.trim()
          ? { language, translated }
          : { language, translationUnavailable: true },
      );
    } catch {
      return send(200, { language, translationUnavailable: true });
    }
  } catch {
    return send(503, { error: "unavailable" });
  }
}
