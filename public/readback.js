let current;

export function stopReadback() {
  current?.();
}

export function startReadback(
  container,
  {
    text,
    lang = "en",
    shop,
    cloud,
    endpoint = "/api/shop/speak",
    token,
    onDone = () => {},
  },
) {
  stopReadback();
  const panel = document.createElement("div");
  panel.className = "readback";
  const state = document.createElement("p");
  state.setAttribute("role", "status");
  const audio = document.createElement("audio");
  audio.controls = true;
  audio.preload = "auto";
  audio.hidden = true;
  audio.setAttribute("aria-label", "Read-aloud audio");
  const retry = document.createElement("button");
  retry.type = "button";
  retry.textContent = "Use device voice";
  retry.hidden = true;
  panel.append(state, audio, retry);
  container.append(panel);

  const controller = new AbortController();
  let url,
    utterance,
    timer,
    finished = false;
  function finish() {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    onDone();
  }
  function stop() {
    controller.abort();
    if (utterance) window.speechSynthesis?.cancel();
    if (url) {
      audio.pause();
      audio.removeAttribute("src");
      URL.revokeObjectURL(url);
    }
    panel.remove();
    if (current === stop) current = undefined;
    finish();
  }
  current = stop;
  function speakOnDevice() {
    clearTimeout(timer);
    retry.hidden = true;
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      state.textContent = "This device has no speech voice available.";
      finish();
      return;
    }
    if (url) audio.pause();
    const synth = window.speechSynthesis;
    synth.cancel();
    const message = new SpeechSynthesisUtterance(text);
    utterance = message;
    message.lang = lang + "-IN";
    const voice =
      synth
        .getVoices()
        .find((v) => v.lang.toLowerCase() === message.lang.toLowerCase()) ||
      synth
        .getVoices()
        .find((v) => v.lang.toLowerCase().startsWith(lang.toLowerCase() + "-"));
    if (voice) message.voice = voice;
    state.textContent = "Starting device voice…";
    const failed = () => {
      if (controller.signal.aborted) return;
      clearTimeout(timer);
      state.textContent =
        "No audio started. Check your volume or try the device voice again.";
      retry.hidden = false;
      finish();
    };
    message.onstart = () => {
      clearTimeout(timer);
      if (controller.signal.aborted) return;
      state.textContent = "Playing device voice.";
    };
    message.onend = () => {
      state.textContent = "Read-aloud finished.";
      finish();
    };
    message.onerror = failed;
    timer = setTimeout(failed, 4500);
    synth.resume?.();
    synth.speak(message);
  }
  retry.onclick = speakOnDevice;
  audio.onplaying = () => {
    state.textContent = "Playing audio.";
  };
  audio.onended = () => {
    state.textContent = "Read-aloud finished.";
    finish();
  };
  audio.onerror = () => {
    if (!controller.signal.aborted) {
      state.textContent = "Audio could not play. Try the device voice.";
      retry.hidden = false;
      finish();
    }
  };

  if (!cloud) {
    speakOnDevice();
    return stop;
  }

  state.textContent = "Preparing audio…";
  void (async () => {
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: "Bearer " + token } : {}),
        },
        body: JSON.stringify({ shop, text, lang, provider: "sarvam" }),
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(23000),
        ]),
      });
      if (
        !response.ok ||
        !response.headers.get("content-type")?.startsWith("audio/")
      )
        throw Error("Audio unavailable");
      const blob = await response.blob();
      if (!blob.size || controller.signal.aborted) return;
      url = URL.createObjectURL(blob);
      audio.src = url;
      audio.hidden = false;
      state.textContent = "Audio ready. Tap Play if it does not start.";
      try {
        await audio.play();
      } catch {
        if (!controller.signal.aborted)
          state.textContent = "Audio ready. Tap Play below.";
      }
    } catch {
      if (!controller.signal.aborted) speakOnDevice();
    }
  })();
  return stop;
}

export function briefSpeech(text, max = 1200) {
  if (text.length <= max) return text;
  const boundary = text.lastIndexOf(" ", max - 1);
  return text.slice(0, boundary > max * 0.7 ? boundary : max - 1) + ".";
}
