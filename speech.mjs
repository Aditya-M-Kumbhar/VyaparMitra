const languages = { en: "en-IN", hi: "hi-IN", mr: "mr-IN" };
const voices = {
  en: "en-IN-NeerjaNeural",
  hi: "hi-IN-SwaraNeural",
  mr: "mr-IN-AarohiNeural",
};
const fail = (message, status = 503) =>
  Object.assign(new Error(message), { status });
export function speechProviders(env = process.env) {
  return {
    sarvam: Boolean(env.SARVAM_API_KEY),
    azure: Boolean(
      env.AZURE_SPEECH_KEY && /^[a-z0-9]+$/.test(env.AZURE_SPEECH_REGION || ""),
    ),
    groq: Boolean(env.GROQ_API_KEY),
  };
}
function xml(text) {
  return text.replace(
    /[&<>"']/g,
    (value) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&apos;",
      })[value],
  );
}
async function send(url, options, request) {
  const response = await request(url, {
    ...options,
    method: "POST",
    signal: AbortSignal.timeout(17000),
  });
  if (!response.ok) throw fail("Speech provider unavailable.");
  return response;
}
async function service(provider, mode, input, env, request) {
  const language = languages[input.lang];
  if (provider === "sarvam") {
    const headers = { "api-subscription-key": env.SARVAM_API_KEY };
    if (mode === "transcribe") {
      const form = new FormData();
      form.append(
        "file",
        new Blob([input.bytes], { type: "audio/wav" }),
        "counter.wav",
      );
      form.append("model", "saaras:v4");
      form.append("mode", "transcribe");
      form.append("language_code", language);
      if (input.keyterms?.length)
        form.append("keyterms", JSON.stringify(input.keyterms));
      const r = await send(
        "https://api.sarvam.ai/speech-to-text",
        { headers, body: form },
        request,
      );
      return (await r.json()).transcript;
    }
    const r = await send(
      "https://api.sarvam.ai/text-to-speech",
      {
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "bulbul:v3",
          speaker: "shubh",
          language_code: language,
          text: input.text,
          output_audio_codec: "mp3",
        }),
      },
      request,
    );
    const audio = (await r.json()).audios?.[0];
    if (typeof audio !== "string" || !audio.length || audio.length > 8_000_000)
      throw fail("Empty speech response.");
    return Buffer.from(audio, "base64");
  }
  const region = env.AZURE_SPEECH_REGION;
  const headers = { "Ocp-Apim-Subscription-Key": env.AZURE_SPEECH_KEY };
  if (mode === "transcribe") {
    const r = await send(
      "https://" +
        region +
        ".stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=" +
        language +
        "&format=simple",
      {
        headers: {
          ...headers,
          "Content-Type": "audio/wav; codecs=audio/pcm; samplerate=16000",
        },
        body: input.bytes,
      },
      request,
    );
    const data = await r.json();
    return data.RecognitionStatus === "Success" ? data.DisplayText : "";
  }
  const r = await send(
    "https://" + region + ".tts.speech.microsoft.com/cognitiveservices/v1",
    {
      headers: {
        ...headers,
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
        "User-Agent": "VyaparSathi",
      },
      body:
        '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="' +
        language +
        '"><voice name="' +
        voices[input.lang] +
        '">' +
        xml(input.text) +
        "</voice></speak>",
    },
    request,
  );
  return Buffer.from(await r.arrayBuffer());
}
export async function runSpeech(
  mode,
  input,
  { env = process.env, request = fetch } = {},
) {
  if (
    !["transcribe", "synthesize"].includes(mode) ||
    !Object.hasOwn(languages, input.lang)
  )
    throw fail("Unsupported speech language.", 400);
  if (!["sarvam", "azure", "sarvam-azure"].includes(input.provider))
    throw fail("Choose a speech provider.", 400);
  if (
    mode === "synthesize" &&
    (typeof input.text !== "string" ||
      !input.text.trim() ||
      input.text.length > 1200)
  )
    throw fail("Enter 1 to 1200 characters.", 400);
  if (mode === "transcribe") {
    const b = input.bytes;
    if (
      !Buffer.isBuffer(b) ||
      b.length <= 44 ||
      b.length > 800044 ||
      b.toString("ascii", 0, 4) !== "RIFF" ||
      b.toString("ascii", 8, 16) !== "WAVEfmt " ||
      b.readUInt16LE(20) !== 1 ||
      b.readUInt16LE(22) !== 1 ||
      b.readUInt32LE(24) !== 16000 ||
      b.readUInt16LE(34) !== 16 ||
      b.toString("ascii", 36, 40) !== "data" ||
      b.readUInt32LE(40) !== b.length - 44
    )
      throw fail("Expected a short mono 16 kHz PCM WAV recording.", 415);
  }
  const configured = speechProviders(env);
  for (const provider of input.provider.split("-")) {
    if (!configured[provider]) continue;
    try {
      const data = await service(provider, mode, input, env, request);
      if (mode === "transcribe" && typeof data === "string" && data.trim())
        return { text: data.trim().slice(0, 2000), provider };
      if (mode === "synthesize" && data.length > 0 && data.length < 6_000_000)
        return { audio: data, provider };
    } catch {
      /* Try another service only when the user selected the combined route. */
    }
  }
  throw fail("Selected speech service unavailable.");
}
