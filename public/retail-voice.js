import { cloudMicrophone } from "./cloud-mic.js";
import { localShoppingList, labelFor, normalize } from "./voice-intent.js";
import { startReadback, stopReadback } from "./readback.js";
const learningCopy = {
  en: {
    alias: "What do you call this product? (optional)",
    term: "What word did you use for the pack? (optional)",
    prompt: "I’m not sure what you meant. Which product and how many?",
    heard: "Hear the question",
    heardList: "Hear the interpreted list",
    saved: "Remembered for this product",
    conflict:
      "That nickname already points to another product. Choose a different nickname.",
    hints:
      "When you choose Sarvam, saved shop words can be sent with the recording to help it recognize them.",
  },
  hi: {
    alias: "इस उत्पाद को आप क्या कहते हैं? (वैकल्पिक)",
    term: "पैक के लिए आपने क्या शब्द कहा? (वैकल्पिक)",
    prompt: "कौन-सा उत्पाद और कितनी मात्रा चाहिए?",
    heard: "सवाल सुनें",
    heardList: "समझी गई सूची सुनें",
    saved: "इस उत्पाद के लिए याद है",
    conflict: "यह नाम दूसरे उत्पाद के लिए है। कोई और नाम चुनें।",
    hints:
      "Sarvam इस्तेमाल करने पर पहचाने हुए दुकान के शब्द रिकॉर्डिंग के साथ भेजे जा सकते हैं।",
  },
  mr: {
    alias: "तुम्ही या वस्तूला काय म्हणता? (ऐच्छिक)",
    term: "पॅकसाठी कोणता शब्द वापरला? (ऐच्छिक)",
    prompt: "कोणती वस्तू आणि किती हवी आहे?",
    heard: "प्रश्न ऐका",
    heardList: "समजलेली यादी ऐका",
    saved: "या वस्तूसाठी लक्षात आहे",
    conflict: "हे नाव दुसऱ्या वस्तूसाठी वापरले आहे. वेगळे नाव निवडा.",
    hints:
      "Sarvam निवडल्यावर ओळख सुधारण्यासाठी जतन केलेले दुकानातील शब्द रेकॉर्डिंगसोबत पाठवले जाऊ शकतात.",
  },
};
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
export function shoppingVoice(dialog, shop, request, onAdd, options = {}) {
  const content = node("section");
  dialog.append(content);
  const voiceLanguageKey = "shopping-speech-language:" + shop.id;
  let lang =
      options.language ||
      localStorage.getItem(voiceLanguageKey) ||
      localStorage.getItem("retail-tour-language") ||
      "en",
    recognition;
  if (!Object.hasOwn(dictionary, lang)) lang = "en";
  const languageKey = "shopping-voice:" + shop.id;
  let history = {},
    aliases = {};
  try {
    history = JSON.parse(localStorage.getItem(languageKey) || "{}") || {};
    aliases =
      JSON.parse(localStorage.getItem(languageKey + ":products") || "{}") || {};
  } catch {}
  let backupStop,
    backupGeneration = 0,
    resetBackup = () => {},
    resetBrowser = () => {};
  const stop = () => {
    backupGeneration++;
    backupStop?.(true);
    backupStop = undefined;
    resetBackup();
    stopReadback();
    recognition?.abort();
    recognition = null;
    resetBrowser();
  };
  dialog.addEventListener("close", stop, { once: true });
  let transcript = "",
    allowAI = shop.aiVoice === true;
  function draw() {
    const learning = learningCopy[lang];
    const names = { ...(aliases[lang] || {}), ...(options.aliases || {}) };
    const d = dictionary[lang],
      heading = node("h2", options.title || d[0]),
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
    resetBrowser = () => {
      mic.disabled = false;
      mic.textContent = d[3];
    };
    const micControls = node("div");
    micControls.className = "bar";
    micControls.append(mic);
    form.append(micControls);
    const input = node("textarea");
    input.maxLength = 2000;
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
    if (shop.aiVoice) form.append(consent);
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
      localStorage.setItem(voiceLanguageKey, lang);
      draw();
    };
    mic.onclick = () => {
      if (recognition) {
        if (recognition.stop) {
          mic.disabled = true;
          recognition.stop();
        } else stop();
        return;
      }
      stop();
      const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!Speech) {
        status.textContent = d[15];
        return;
      }
      try {
        const engine = new Speech();
        recognition = engine;
        engine.lang = lang + "-IN";
        engine.continuous = true;
        engine.interimResults = true;
        const prefix = input.value.trim();
        const fragments = new Map();
        let failed = false;
        engine.onstart = () => {
          mic.textContent =
            lang === "hi"
              ? "रिकॉर्डिंग पूरी करें"
              : lang === "mr"
                ? "रेकॉर्डिंग पूर्ण करा"
                : "Finish recording";
          status.textContent = d[14];
        };
        engine.onresult = (event) => {
          if (recognition !== engine) return;
          for (let i = event.resultIndex || 0; i < event.results.length; i++) {
            const result = event.results[i];
            if (result.isFinal !== false && result[0]?.transcript?.trim())
              fragments.set(i, result[0].transcript.trim());
          }
          const captured = [...fragments.entries()]
            .sort(([a], [b]) => a - b)
            .map(([, text]) => text)
            .join("\n");
          input.value = [prefix, captured]
            .filter(Boolean)
            .join("\n")
            .slice(0, 2000);
          form.querySelector(".voice-review")?.remove();
          status.textContent = d[14];
        };
        engine.onerror = () => {
          failed = true;
          status.textContent = d[15];
        };
        engine.onend = () => {
          if (recognition !== engine) return;
          recognition = null;
          mic.disabled = false;
          mic.textContent = d[3];
          if (fragments.size) {
            status.textContent = d[16];
            void next.onclick();
          } else if (!failed) status.textContent = d[15];
        };
        engine.start();
      } catch {
        recognition = null;
        mic.disabled = false;
        mic.textContent = d[3];
        status.textContent = d[15];
      }
    };
    if (shop.sarvamBackup) {
      const labels = backupCopy[lang];
      const backup = button(labels.label),
        notice = node("small", labels.notice + " " + learning.hints);
      backup.className = "primary";
      micControls.prepend(backup);
      form.insertBefore(notice, micControls.nextSibling);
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
        const prefix = input.value.trim();
        let captured = false;
        try {
          const finish = await cloudMicrophone(
            lang,
            (text) => {
              if (!current()) return;
              captured = Boolean(text.trim());
              input.value = [prefix, text.trim()]
                .filter(Boolean)
                .join("\n")
                .slice(0, 2000);
              form.querySelector(".voice-review")?.remove();
            },
            (message) => {
              if (current()) status.textContent = message;
            },
            "sarvam",
            {
              endpoint:
                options.transcribeEndpoint ||
                "/api/shop/transcribe?shop=" + encodeURIComponent(shop.id),
              token: options.token,
              keyterms: [
                ...new Set([
                  ...Object.keys(names),
                  ...Object.keys(history)
                    .filter((key) => key.split(":")[1] === lang)
                    .map((key) => key.split(":")[2]),
                ]),
              ]
                .filter(Boolean)
                .slice(-12),
              onDone: () => {
                if (!current()) return;
                backupStop = undefined;
                resetBackup();
                if (captured) void next.onclick();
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
      if (next.disabled) return;
      const text = input.value.trim();
      if (!text) {
        input.focus();
        return;
      }
      stop();
      next.disabled = true;
      let lines = localShoppingList(text, shop.items, names);
      status.textContent = ai.checked
        ? "Interpreting the complete transcript…"
        : "Review the list below.";
      try {
        if (ai.checked) {
          const result = await request("voice", {
            shop: shop.id,
            text,
            lang,
            aliases: names,
          });
          if (Array.isArray(result.lines) && result.lines.length)
            lines = result.lines;
          status.textContent =
            result.interpretedBy === "ai"
              ? "AI interpretation ready. Review the lines before adding."
              : "AI is unavailable. Review the locally matched lines.";
        }
      } catch {
        status.textContent =
          "AI is unavailable. Review the locally matched lines.";
      } finally {
        next.disabled = false;
      }
      if (!dialog.open || !form.isConnected || input.value.trim() !== text)
        return;
      form.querySelector(".voice-review")?.remove();
      const review = node("div");
      review.className = "fields voice-review";
      review.append(
        node(
          "h3",
          lines.length > 1
            ? "Review " + lines.length + " list items"
            : lines[0]?.itemId
              ? d[16]
              : learning.prompt,
        ),
      );
      form.append(review);
      const readRows = [];
      (lines.length ? lines : [{ source: text }]).forEach((guess, index) => {
        const row = node("fieldset");
        row.className = "fields voice-review-line";
        row.append(
          node("legend", String(index + 1)),
          Object.assign(node("p", guess.source), { className: "voice-source" }),
        );
        review.append(row);
        const product = node("select");
        product.add(new Option("—", ""));
        for (const item of shop.items)
          product.add(new Option(item.name + " · " + item.unit, item.id));
        product.value = guess?.itemId || "";
        field(row, d[8], product);
        const qty = numberInput(guess?.qty ?? "");
        field(row, d[9], qty);
        if (guess?.unitNeedsReview) {
          row.append(node("small", {
            en: "Enter the number of listed packs for the weight you requested.",
            hi: "माँगे गए वज़न के लिए सूची वाले पैक की संख्या भरें।",
            mr: "मागितलेल्या वजनासाठी यादीतील पॅकची संख्या भरा.",
          }[lang]));
        }
        const spokenTerm = normalize(guess?.term || "");
        const termInput = node("input");
        termInput.maxLength = 40;
        termInput.value = spokenTerm;
        const term = () => normalize(termInput.value);
        const pack = node("div");
        pack.className = "fields";
        const meaning = node("input");
        meaning.maxLength = 40;
        const multiplier = numberInput(1);
        const remember = node("input");
        remember.type = "checkbox";
        const remembered = node("small");
        const meaningLabel = field(
          pack,
          d[10] + (spokenTerm ? " “" + spokenTerm + "”" : ""),
          meaning,
        ).parentElement;
        field(pack, d[11], multiplier);
        pack.append(node("small", d[17]), remembered, aiLabel(remember, d[12]));
        if (!spokenTerm) field(row, learning.term, termInput);
        row.append(pack);
        const alias = node("input");
        alias.maxLength = 40;
        field(row, learning.alias, alias);
        function packSettings() {
          const word = term(),
            saved = history[product.value + ":" + lang + ":" + word];
          pack.hidden = !word;
          meaning.value = saved?.meaning || labelFor(word, lang) || "";
          multiplier.value = String(saved?.multiplier || 1);
          remembered.textContent = saved
            ? learning.saved + ": " + saved.meaning + " × " + saved.multiplier
            : "";
          if (!spokenTerm)
            meaningLabel.firstChild.textContent =
              d[10] + (word ? " “" + word + "”" : "");
        }
        packSettings();
        product.onchange = packSettings;
        termInput.oninput = packSettings;

        if (lines.length > 1) {
          const skip = button("Skip this line");
          skip.onclick = () => {
            row.hidden = true;
          };
          row.append(skip);
        }
        readRows.push(() => {
          if (row.hidden) return null;
          const item = shop.items.find((x) => x.id === product.value);
          const word = term(),
            nickname = normalize(alias.value);
          if (!item) {
            product.focus();
            throw Error("Choose the product for line " + (index + 1) + ".");
          }
          if (
            nickname &&
            (Object.hasOwn(Object.prototype, nickname) ||
              (names[nickname] && names[nickname] !== item.id) ||
              shop.items.some(
                (other) =>
                  other.id !== item.id && normalize(other.name) === nickname,
              ))
          ) {
            alias.focus();
            throw Error(learning.conflict);
          }
          const count = Number(qty.value),
            per = word ? Number(multiplier.value) : 1;
          if (
            !Number.isInteger(count) ||
            !Number.isInteger(per) ||
            count < 1 ||
            per < 1 ||
            count * per > 999
          ) {
            qty.focus();
            throw Error("Review the quantity for line " + (index + 1) + ".");
          }
          if (word && !meaning.value.trim()) {
            meaning.focus();
            throw Error(
              "Confirm what “" + word + "” means on line " + (index + 1) + ".",
            );
          }
          return {
            item,
            qty: count * per,
            spoken: {
              count,
              meaning: word ? meaning.value.trim() : "",
              multiplier: per,
            },
            word,
            nickname,
            remember: remember.checked,
          };
        });
      });
      const needsReview = lines.some((line) => !line.itemId || !line.qty || line.term);
      const hear = button(needsReview ? learning.heard : learning.heardList);
      hear.onclick = () => {
        const line = lines.find((item) => item.term);
        const question = line
          ? d[10] + " " + line.term + ". " + d[11]
          : learning.prompt;
        const summary = lines.flatMap(({ itemId, qty }) => {
          const item = shop.items.find((product) => product.id === itemId);
          return item && qty ? [qty + " " + item.name] : [];
        });
        if (needsReview) summary.push(question);
        startReadback(review, {
          text: summary.join(". "),
          lang,
          shop: shop.id,
          cloud: shop.sarvamBackup,
          endpoint: options.speakEndpoint,
          token: options.token,
        });
      };
      review.append(hear);
      const add = button(options.addLabel || d[13]);
      add.className = "primary";
      review.append(add);
      add.onclick = async () => {
        add.disabled = true;
        try {
          const confirmed = readRows.map((read) => read()).filter(Boolean);
          if (!confirmed.length) throw Error("Keep at least one item to add.");
          const error = await onAdd(confirmed);
          if (error) throw Error(error);
          for (const line of confirmed) {
            const { item, word, nickname, spoken, remember } = line;
            if (word && remember)
              history[item.id + ":" + lang + ":" + word] = {
                meaning: spoken.meaning,
                multiplier: spoken.multiplier,
              };
            if (nickname) names[nickname] = item.id;
          }
          aliases[lang] = Object.fromEntries(Object.entries(names).slice(-60));
          localStorage.setItem(
            languageKey,
            JSON.stringify(
              Object.fromEntries(Object.entries(history).slice(-120)),
            ),
          );
          localStorage.setItem(
            languageKey + ":products",
            JSON.stringify(aliases),
          );
        } catch (error) {
          status.textContent = error.message;
        } finally {
          add.disabled = false;
        }
      };
      review.querySelector("select")?.focus();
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
