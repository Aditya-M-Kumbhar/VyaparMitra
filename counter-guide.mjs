import { runSpeech } from "./speech.mjs";
const windows = new Map();
const hour = 3600000;
function allowance(client, group = "default", ceiling = 80, perClient = 8) {
  const globalKey = "global:" + group;
  const clientKey = group + ":" + client;
  const now = Date.now();
  for (const [key, value] of windows)
    if (value.until <= now) windows.delete(key);
  const global = windows.get(globalKey) || { count: 0, until: now + hour };
  const local = windows.get(clientKey) || { count: 0, until: now + hour };
  if (global.count >= ceiling || local.count >= perClient) return false;
  global.count++;
  local.count++;
  windows.set(globalKey, global);
  windows.set(clientKey, local);
  return true;
}
export async function serveCounterGuide(req, res) {
  const send = (status, value) => {
    res.writeHead(status, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    });
    res.end(JSON.stringify(value));
  };
  if (!process.env.GROQ_API_KEY)
    return send(503, { error: "guide_unconfigured" });
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 2048) return send(413, { error: "too_long" });
    chunks.push(chunk);
  }
  let data;
  try {
    data = JSON.parse(Buffer.concat(chunks));
  } catch {
    return send(400, { error: "invalid_question" });
  }
  if (
    typeof data?.question !== "string" ||
    !data.question.trim() ||
    data.question.length > 400
  )
    return send(400, { error: "invalid_question" });
  if (!allowance(req.socket.remoteAddress))
    return send(429, { error: "guide_busy" });
  try {
    const response = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        signal: AbortSignal.timeout(12000),
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + process.env.GROQ_API_KEY,
        },
        body: JSON.stringify({
          model: process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-20b",
          reasoning_effort: "low",
          max_completion_tokens: 600,
          messages: [
            {
              role: "system",
              content:
                "You are the VyaparSathi product guide. Answer in " +
                ({ hi: "Hindi", mr: "Marathi", en: "English" }[data.lang] ||
                  "English") +
                ". Use 1-3 simple sentences. Only explain these features: retailer stock list by voice, typing or catalogue, correcting quantities, teaching product nicknames, requests with deadlines, supplier replies with quantities, total and arrival, comparing full/on-time/partial offers, reviewing and explicitly accepting an order, opening receipts. Try the demo opens private practice. You cannot access accounts, prices or orders or take actions. For anything else say you can explain how to use the counter.",
            },
            { role: "user", content: data.question },
          ],
        }),
      },
    );
    if (!response.ok) return send(503, { error: "guide_busy" });
    const answer = (await response.json()).choices?.[0]?.message?.content;
    if (typeof answer !== "string" || !answer.trim())
      return send(503, { error: "guide_busy" });
    return send(200, { answer: answer.slice(0, 1500) });
  } catch {
    return send(503, { error: "guide_busy" });
  }
}
export async function serveTranscription(
  req,
  res,
  provider = req.headers["x-speech-provider"] || "groq",
  shopId,
) {
  const send = (status, value) => {
    res.writeHead(status, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    });
    res.end(JSON.stringify(value));
  };
  if (provider !== "groq") {
    if (
      !(shopId
        ? allowance(shopId, "shop-dictation", 240, 30)
        : allowance("speech-" + req.socket.remoteAddress))
    )
      return send(429, { error: "Speech limit reached." });
    try {
      const bytes = await speechBody(req, 800044);
      const header = req.headers["x-speech-keyterms"];
      let keyterms = [];
      if (typeof header === "string" && header.length < 4200) {
        try {
          const words = JSON.parse(decodeURIComponent(header));
          if (Array.isArray(words))
            keyterms = words
              .filter(
                (word) =>
                  typeof word === "string" &&
                  word.length >= 2 &&
                  word.length <= 40 &&
                  /^[\p{L}\p{M}\p{N} -]+$/u.test(word),
              )
              .slice(0, 12);
        } catch {}
      }
      return send(
        200,
        await runSpeech("transcribe", {
          bytes,
          lang: req.headers["x-language"],
          provider,
          keyterms,
        }),
      );
    } catch (e) {
      return send(e.status || 503, {
        error: e.status ? e.message : "Speech unavailable.",
      });
    }
  }
  if (!process.env.GROQ_API_KEY)
    return send(503, { error: "Cloud dictation needs a configured Groq key." });
  const formats = {
    "audio/webm": "webm",
    "audio/mp4": "mp4",
    "audio/ogg": "ogg",
  };
  const type = (req.headers["content-type"] || "").split(";")[0],
    extension = formats[type];
  if (!extension) return send(415, { error: "Unsupported audio type." });
  if (!allowance("audio-" + req.socket.remoteAddress))
    return send(429, { error: "Cloud dictation limit reached." });
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 1500000) return send(413, { error: "Recording too long." });
    chunks.push(chunk);
  }
  if (!size) return send(400, { error: "Empty recording." });
  const form = new FormData();
  form.append("file", new Blob(chunks, { type }), "counter." + extension);
  form.append("model", "whisper-large-v3-turbo");
  const lang = req.headers["x-language"];
  if (["en", "hi", "mr"].includes(lang)) form.append("language", lang);
  try {
    const r = await fetch(
      "https://api.groq.com/openai/v1/audio/transcriptions",
      {
        method: "POST",
        headers: { Authorization: "Bearer " + process.env.GROQ_API_KEY },
        body: form,
        signal: AbortSignal.timeout(20000),
      },
    );
    if (!r.ok) return send(503, { error: "Cloud dictation is unavailable." });
    const { text } = await r.json();
    return send(200, { text: String(text || "").slice(0, 2000) });
  } catch {
    return send(503, { error: "Cloud dictation is unavailable." });
  }
}
export async function serveSynthesis(req, res, suppliedInput, shopId) {
  const sendError = (status, error) => {
    res.writeHead(status, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    });
    res.end(JSON.stringify({ error }));
  };
  if (
    !(shopId
      ? allowance(shopId, "shop-readback", 240, 40)
      : allowance("speech-" + req.socket.remoteAddress))
  )
    return sendError(429, "Speech limit reached.");
  try {
    let input = suppliedInput;
    if (!input) {
      try {
        input = JSON.parse(await speechBody(req, 10000));
      } catch (error) {
        return sendError(
          error.status || 400,
          error.status ? error.message : "Invalid speech request.",
        );
      }
    }
    const { audio, provider } = await runSpeech("synthesize", {
      provider: input?.provider,
      lang: input?.lang,
      text: input?.text,
    });
    res.writeHead(200, {
      "Content-Type": "audio/mpeg",
      "Cache-Control": "no-store",
      "X-Speech-Provider": provider,
    });
    res.end(audio);
  } catch (e) {
    sendError(e.status || 503, e.status ? e.message : "Speech unavailable.");
  }
}
async function speechBody(req, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit)
      throw Object.assign(new Error("Speech input too large."), {
        status: 413,
      });
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
