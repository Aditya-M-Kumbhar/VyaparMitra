const messages = {
  en: [
    "Type a command first (up to 1,000 characters).",
    "Checking language…",
    "Language detected",
    "Language unclear. Edit the command and try again.",
    "Language review is unavailable. You can still edit and submit your command.",
    "Original",
    "English suggestion",
    "Use suggestion",
    "Keep original",
    "Translation unavailable.",
  ],
  hi: [
    "पहले निर्देश लिखें (अधिकतम 1,000 अक्षर)।",
    "भाषा जाँच रहे हैं…",
    "पहचानी गई भाषा",
    "भाषा स्पष्ट नहीं है। निर्देश बदलकर फिर जाँचें।",
    "भाषा जाँच उपलब्ध नहीं है। आप निर्देश लिखकर भेज सकते हैं।",
    "मूल निर्देश",
    "अंग्रेज़ी सुझाव",
    "सुझाव अपनाएँ",
    "मूल रखें",
    "अनुवाद उपलब्ध नहीं है।",
  ],
  mr: [
    "आधी सूचना लिहा (कमाल १,००० अक्षरे).",
    "भाषा तपासत आहे…",
    "ओळखलेली भाषा",
    "भाषा स्पष्ट नाही. सूचना बदलून पुन्हा तपासा.",
    "भाषा तपासणी उपलब्ध नाही. तुम्ही सूचना लिहून पाठवू शकता.",
    "मूळ सूचना",
    "इंग्रजी पर्याय",
    "हा पर्याय वापरा",
    "मूळ ठेवा",
    "भाषांतर उपलब्ध नाही.",
  ],
};
export async function reviewLanguage(input, lang, onStatus) {
  const t = messages[lang] || messages.en,
    source = input.value;
  if (!source.trim() || source.length > 1000) {
    onStatus(t[0]);
    return;
  }
  onStatus(t[1]);
  try {
    const r = await fetch("/api/understand-language", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: source }),
    });
    if (!r.ok) throw Error();
    const data = await r.json();
    if (!input.isConnected || input.value !== source) return;
    if (!data.language) return onStatus(t[3]);
    const name = new Intl.DisplayNames([lang], { type: "language" }).of(
      data.language,
    );
    onStatus(
      t[2] + " · " + name + (data.translationUnavailable ? " · " + t[9] : ""),
    );
    if (!data.translated || data.translated === source) return;
    const dialog = document.createElement("dialog");
    for (const [label, text] of [
      [t[5], source],
      [t[6], data.translated],
    ]) {
      const h = document.createElement("strong"),
        p = document.createElement("p");
      h.textContent = label;
      p.textContent = text;
      dialog.append(h, p);
    }
    for (const [label, use] of [
      [t[7], true],
      [t[8], false],
    ]) {
      const button = document.createElement("button");
      button.textContent = label;
      button.onclick = () => {
        if (use && input.value === source) {
          input.value = data.translated;
          input.dispatchEvent(new Event("input", { bubbles: true }));
        }
        dialog.close();
      };
      dialog.append(button);
    }
    dialog.onclose = () => {
      dialog.remove();
      if (input.isConnected) input.focus();
    };
    document.body.append(dialog);
    dialog.showModal();
  } catch {
    onStatus(t[4]);
  }
}
