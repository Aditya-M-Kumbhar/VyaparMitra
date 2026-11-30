export async function cloudMicrophone(
  lang,
  onText,
  onStatus,
  provider = "groq",
  {
    endpoint = "/api/transcribe",
    onDone = () => {},
    keyterms = [],
    token,
  } = {},
) {
  const messages = {
    en: [
      "Recording · tap again to finish",
      "Transcribing…",
      "Review the text before submitting.",
      "Cloud dictation is unavailable. You can type instead.",
    ],
    hi: [
      "रिकॉर्डिंग · पूरा करने के लिए फिर दबाएँ",
      "लिख रहे हैं…",
      "भेजने से पहले जाँचें।",
      "क्लाउड डिक्टेशन उपलब्ध नहीं है। लिखकर भेजें।",
    ],
    mr: [
      "रेकॉर्डिंग · थांबवण्यासाठी पुन्हा दाबा",
      "लिहीत आहे…",
      "पाठवण्याआधी मजकूर तपासा.",
      "क्लाउड डिक्टेशन उपलब्ध नाही. मजकूर लिहा.",
    ],
  }[lang];
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
    throw Error(messages[3]);
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const chunks = [];
  const upload = new AbortController();
  let recorder,
    timer,
    cancelled = false;
  const release = () => stream.getTracks().forEach((t) => t.stop());
  try {
    recorder = new MediaRecorder(stream);
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.onstop = async () => {
      clearTimeout(timer);
      release();
      if (cancelled) return;
      onStatus(messages[1]);
      try {
        const recording = new Blob(chunks, { type: recorder.mimeType });
        const audio =
          provider === "groq"
            ? recording
            : await (await import("./pcm-recorder.js")).pcmRecording(recording);
        if (cancelled) return;
        const r = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": audio.type,
            "X-Language": lang,
            "X-Speech-Provider": provider,
            ...(token ? { Authorization: "Bearer " + token } : {}),
            ...(keyterms.length
              ? {
                  "X-Speech-Keyterms": encodeURIComponent(
                    JSON.stringify(keyterms),
                  ),
                }
              : {}),
          },
          body: audio,
          signal: upload.signal,
        });
        if (!r.ok) {
          const fault = await r.json().catch(() => ({}));
          throw Error(
            typeof fault.error === "string" ? fault.error : messages[3],
          );
        }
        const { text, provider: used } = await r.json();
        if (!cancelled) {
          onText(text);
          onStatus(messages[2] + (used ? " · " + used : ""));
        }
      } catch (error) {
        if (!cancelled) onStatus(error.message || messages[3]);
      } finally {
        if (!cancelled) onDone();
      }
    };
    recorder.start();
    onStatus(messages[0]);
    timer = setTimeout(
      () => {
        if (recorder.state === "recording") recorder.stop();
      },
      provider === "sarvam" ? 24000 : 20000,
    );
  } catch (e) {
    release();
    throw e;
  }
  return (cancel = false) => {
    cancelled ||= cancel;
    if (cancel) upload.abort();
    if (recorder.state === "recording") recorder.stop();
  };
}
