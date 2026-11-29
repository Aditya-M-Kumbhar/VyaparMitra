import { cloudMicrophone } from "./cloud-mic.js";
import { interpretLocally, labelFor, normalize } from "./voice-intent.js";
const backupCopy = {
  en: {
    label: "Use Sarvam backup",
    stop: "Finish Sarvam recording",
    notice:
      "Use this if the browser microphone struggles. Your recording is sent to Sarvam for transcription.",
    busy: "Opening microphone…",
    error: "Sarvam recording unavailable. You can type your list.",
  },
  hi: {
    label: "Sarvam बैकअप इस्तेमाल करें",
    stop: "Sarvam रिकॉर्डिंग पूरी करें",
    notice:
      "ब्राउज़र माइक्रोफ़ोन में दिक्कत हो तो इसका इस्तेमाल करें। रिकॉर्डिंग लिखने के लिए Sarvam को भेजी जाती है।",
    busy: "माइक्रोफ़ोन खोल रहे हैं…",
    error: "Sarvam रिकॉर्डिंग उपलब्ध नहीं है। आप सूची लिख सकते हैं।",
  },
  mr: {
    label: "Sarvam बॅकअप वापरा",
    stop: "Sarvam रेकॉर्डिंग पूर्ण करा",
    notice:
      "ब्राउझरचा मायक्रोफोन नीट चालत नसेल तर वापरा. मजकूर तयार करण्यासाठी रेकॉर्डिंग Sarvam कडे पाठवले जाते.",
    busy: "मायक्रोफोन सुरू करत आहे…",
    error: "Sarvam रेकॉर्डिंग उपलब्ध नाही. तुम्ही यादी लिहू शकता.",
  },
};
const dictionary = {
  en: [
    "Build a list by voice",
    "Say it the way you normally would. You can review the transcript and choose what any unfamiliar word means.",
    "Language",
    "Microphone",
    "What did you say?",
    "Interpret",
    "May send this transcript and the shop catalogue to Groq for help interpreting it.",
    "Choose the product and quantity.",
    "Product",
    "Number requested",
    "What does this word mean to you?",
    "Shop units per container",
    "Remember this meaning on this device for this product",
    "Add to list",
    "Listening…",
    "Microphone unavailable. Type what you would say.",
    "Review the product, count and pack before adding.",
    "Use 1 for a single listed pack. If your box contains 12 listed packs, enter 12.",
    "Speak or type the name and count you normally use.",
  ],
  hi: [
    "बोलकर सूची बनाएँ",
    "जैसे रोज़ बोलते हैं वैसे बोलें। पाठ जाँचें और अनजान शब्द का मतलब चुनें।",
    "भाषा",
    "माइक्रोफ़ोन",
    "आपने क्या कहा?",
    "समझें",
    "मदद के लिए यह पाठ और दुकान की सूची Groq को भेजी जा सकती है।",
    "उत्पाद और मात्रा चुनें।",
    "उत्पाद",
    "माँगी गई संख्या",
    "आपके लिए इस शब्द का मतलब क्या है?",
    "हर डिब्बे में दुकान की कितनी इकाइयाँ?",
    "इस उत्पाद के लिए इस डिवाइस पर अर्थ याद रखें",
    "सूची में जोड़ें",
    "सुन रहे हैं…",
    "माइक्रोफ़ोन उपलब्ध नहीं है। जो कहते वह लिखें।",
    "जोड़ने से पहले उत्पाद, संख्या और पैक जाँचें।",
    "एक सूचीबद्ध पैक के लिए 1 लिखें। डिब्बे में 12 पैक हैं तो 12 लिखें।",
    "अपनी भाषा में नाम और संख्या बताएँ।",
  ],
  mr: [
    "बोलून यादी बनवा",
    "नेहमीच्या भाषेत बोला. मजकूर तपासा आणि अनोळखी शब्दाचा अर्थ निवडा.",
    "भाषा",
    "मायक्रोफोन",
    "तुम्ही काय म्हणालात?",
    "अर्थ तपासा",
    "मदतीसाठी हा मजकूर आणि दुकानाची यादी Groq कडे पाठवली जाऊ शकते.",
    "वस्तू आणि संख्या निवडा.",
    "वस्तू",
    "मागितलेली संख्या",
    "या शब्दाचा तुमच्यासाठी काय अर्थ आहे?",
    "प्रत्येक खोक्यात दुकानाची किती युनिट?",
    "या वस्तूसाठी या डिव्हाइसवर अर्थ लक्षात ठेवा",
    "यादीत जोडा",
    "ऐकत आहे…",
    "मायक्रोफोन उपलब्ध नाही. तुम्ही काय बोलाल ते लिहा.",
    "जोडण्याआधी वस्तू, संख्या आणि पॅक तपासा.",
    "एका सूचीबद्ध पॅकसाठी 1 लिहा. खोक्यात 12 पॅक असल्यास 12 लिहा.",
    "नेहमीच्या भाषेत नाव आणि संख्या सांगा.",
  ],
};
const node = (tag, text) => {
  const n = document.createElement(tag);
  if (text) n.textContent = text;
  return n;
};
function field(parent, title, input) {
  const label = node("label", title);
  label.append(input);
  parent.append(label);
  return input;
}
function button(title) {
  const b = node("button", title);
  b.type = "button";
  return b;
}
export function shoppingVoice(dialog, shop, request, onAdd) {
  const content = node("section");
  dialog.append(content);
  let lang = localStorage.getItem("retail-tour-language") || "en",
    recognition;
  if (!Object.hasOwn(dictionary, lang)) lang = "en";
  const languageKey = "shopping-voice:" + shop.id;
  let history = {};
  try {
    history = JSON.parse(localStorage.getItem(languageKey) || "{}") || {};
  } catch {}
  let backupStop,
    backupGeneration = 0,
    resetBackup = () => {};
  const stop = () => {
    backupGeneration++;
    backupStop?.(true);
    backupStop = undefined;
    resetBackup();
    recognition?.abort();
    recognition = null;
  };
  dialog.addEventListener("close", stop, { once: true });
  let transcript = "",
    allowAI = false;
  function draw() {
    const d = dictionary[lang],
      heading = node("h2", d[0]),
      desc = node("p", d[1]),
      form = node("div");
    form.className = "fields";
    content.replaceChildren(heading, desc, form);
    content.lang = lang;
    const languages = node("select");
    for (const [code, name] of [
      ["en", "English"],
      ["hi", "हिन्दी"],
      ["mr", "मराठी"],
    ])
      languages.add(new Option(name, code));
    languages.value = lang;
    field(form, d[2], languages);
    const mic = button(d[3]);
    const micControls = node("div");
    micControls.className = "bar";
    micControls.append(mic);
    form.append(micControls);
    const input = node("textarea");
    input.maxLength = 350;
    input.value = transcript;
    input.placeholder = d[18];
    field(form, d[4], input);
    input.addEventListener("input", () =>
      form.querySelector(".voice-review")?.remove(),
    );
    const ai = node("input");
    ai.type = "checkbox";
    ai.checked = allowAI;
    const consent = aiLabel(ai, d[6]);
    form.append(consent);
    const next = button(d[5]);
    next.className = "primary";
    form.append(next);
    const status = node("p");
    status.className = "dialog-status";
    status.setAttribute("role", "status");
    form.append(status);
    languages.onchange = () => {
      stop();
      transcript = input.value;
      allowAI = ai.checked;
      lang = languages.value;
      draw();
    };
    mic.onclick = () => {
      stop();
      const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!Speech) {
        status.textContent = d[15];
        return;
      }
      try {
        recognition = new Speech();
        recognition.lang = lang + "-IN";
        recognition.onstart = () => (status.textContent = d[14]);
        recognition.onresult = (e) => {
          input.value = e.results[0][0].transcript;
          form.querySelector(".voice-review")?.remove();
          status.textContent = d[16];
        };
        recognition.onerror = () => (status.textContent = d[15]);
        recognition.start();
      } catch {
        status.textContent = d[15];
      }
    };
    if (shop.sarvamBackup) {
      const labels = backupCopy[lang];
      const backup = button(labels.label),
        notice = node("small", labels.notice);
      micControls.append(backup, notice);
      resetBackup = () => {
        backup.textContent = labels.label;
        backup.disabled = false;
      };
      backup.onclick = async () => {
        if (backupStop) {
          backup.disabled = true;
          backupStop();
          return;
        }
        stop();
        const session = backupGeneration;
        const current = () =>
          session === backupGeneration && dialog.open && form.isConnected;
        backup.disabled = true;
        status.textContent = labels.busy;
        try {
          const finish = await cloudMicrophone(
            lang,
            (text) => {
              if (!current()) return;
              input.value = text.slice(0, 350);
              form.querySelector(".voice-review")?.remove();
            },
            (message) => {
              if (current()) status.textContent = message;
            },
            "sarvam",
            {
              endpoint:
                "/api/shop/transcribe?shop=" + encodeURIComponent(shop.id),
              onDone: () => {
                if (!current()) return;
                backupStop = undefined;
                resetBackup();
              },
            },
          );
          if (!current()) {
            finish(true);
            return;
          }
          backupStop = finish;
          backup.textContent = labels.stop;
          backup.disabled = false;
        } catch {
          if (current()) {
            resetBackup();
            status.textContent = labels.error;
          }
        }
      };
    }
    next.onclick = async () => {
      const text = input.value.trim();
      if (!text) {
        input.focus();
        return;
      }
      stop();
      next.disabled = true;
      let guess = interpretLocally(text, shop.items);
      try {
        if (ai.checked)
          guess =
            (await request("voice", { shop: shop.id, text, lang })).intent ||
            guess;
      } catch {
      } finally {
        next.disabled = false;
      }
      if (!dialog.open || !form.isConnected || input.value.trim() !== text)
        return;
      form.querySelector(".voice-review")?.remove();
      const review = node("div");
      review.className = "fields voice-review";
      review.append(node("h3", guess ? d[16] : d[7]));
      form.append(review);
      const product = node("select");
      product.add(new Option("—", ""));
      for (const item of shop.items)
        product.add(new Option(item.name + " · " + item.unit, item.id));
      product.value = guess?.itemId || "";
      field(review, d[8], product);
      const qty = numberInput(guess?.qty || 1);
      field(review, d[9], qty);
      const term = normalize(guess?.term || "");
      const meaning = node("input");
      meaning.maxLength = 40;
      const multiplier = numberInput(1);
      const remember = node("input");
      remember.type = "checkbox";
      function packSettings() {
        const saved = history[product.value + ":" + lang + ":" + term];
        meaning.value = saved?.meaning || labelFor(term, lang) || "";
        multiplier.value = String(saved?.multiplier || 1);
      }
      if (term) {
        field(review, d[10] + " “" + term + "”", meaning);
        field(review, d[11], multiplier);
        review.append(node("small", d[17]), aiLabel(remember, d[12]));
        packSettings();
        product.onchange = packSettings;
      }
      const add = button(d[13]);
      add.className = "primary";
      review.append(add);
      add.onclick = () => {
        const item = shop.items.find((x) => x.id === product.value);
        if (!item) {
          product.focus();
          return;
        }
        const count = Number(qty.value),
          per = term ? Number(multiplier.value) : 1;
        if (
          !Number.isInteger(count) ||
          count < 1 ||
          !Number.isInteger(per) ||
          per < 1
        ) {
          qty.focus();
          return;
        }
        if (term && !meaning.value.trim()) {
          meaning.focus();
          return;
        }
        const error = onAdd(item, count * per, {
          count,
          meaning: term ? meaning.value.trim() : "",
          multiplier: per,
        });
        if (error) {
          status.textContent = error;
          return;
        }
        if (term && remember.checked) {
          history[product.value + ":" + lang + ":" + term] = {
            meaning: meaning.value.trim(),
            multiplier: per,
          };
          localStorage.setItem(languageKey, JSON.stringify(history));
        }
      };
      product.focus();
    };
  }
  draw();
}
function aiLabel(input, text) {
  const label = node("label", text);
  label.className = "check";
  label.prepend(input);
  return label;
}
function numberInput(value) {
  const x = node("input");
  x.type = "number";
  x.min = "1";
  x.max = "999";
  x.step = "1";
  x.value = String(value);
  return x;
}
