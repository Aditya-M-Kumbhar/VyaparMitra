const copy = {
  en: [
    "THE KIRANA COUNTER",
    "Your shop,",
    "in your words.",
    "Speak your stock list, compare supplier quotes, and choose what works for your shop.",
    "Start with voice",
    "How will you use VyaparSathi?",
    "Retailer",
    "I buy stock",
    "Supplier",
    "I sell to shops",
    "Private demo workspace",
    "Say “retailer” or “supplier”.",
  ],
  hi: [
    "किराना काउंटर",
    "आपकी दुकान,",
    "आपके शब्दों में।",
    "सामान की सूची बोलें, सप्लायर के भाव सुनें और अपनी दुकान के लिए चुनें।",
    "बोलकर शुरू करें",
    "आप व्यापारसाथी कैसे इस्तेमाल करेंगे?",
    "दुकानदार",
    "मैं सामान खरीदता हूँ",
    "सप्लायर",
    "मैं दुकानों को माल बेचता हूँ",
    "निजी डेमो",
    "दुकानदार या सप्लायर कहें।",
  ],
  mr: [
    "किराणा काउंटर",
    "तुमचं दुकान,",
    "तुमच्या शब्दांत.",
    "मालाची यादी बोला, पुरवठादारांचे दर पाहा आणि दुकानासाठी निवड करा.",
    "बोलून सुरू करा",
    "तुम्ही व्यापारसाथी कसे वापराल?",
    "दुकानदार",
    "मी माल खरेदी करतो",
    "पुरवठादार",
    "मी दुकानांना माल विकतो",
    "खासगी डेमो",
    "दुकानदार किंवा पुरवठादार म्हणा.",
  ],
};
const paths = {
  mic: '<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5m-4 0h8"/>',
  retailer: '<path d="M3 10h18l-2-6H5zM5 12v8h14v-8M9 20v-6h5v6"/>',
  supplier:
    '<path d="M2 5h12v12H2zM14 9h4l4 5v3h-8"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
};
const icon = (k) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">' +
  paths[k] +
  "</svg>";
let lang = localStorage.lang in copy ? localStorage.lang : "en",
  rec;
async function enter(role) {
  rec?.abort();
  window.speechSynthesis?.cancel();
  try {
    const { openWorkspace } = await import("/workspace.js");
    await openWorkspace(role, lang);
  } catch (e) {
    document.querySelector("#status").textContent = e.message;
  }
}
function render() {
  const t = copy[lang];
  document.documentElement.lang = lang;
  app.innerHTML =
    '<div class="landing"><header class="mast"><span class="mark"><img alt="" src="/icon.svg">VyaparSathi</span><label class="lang"><select aria-label="Language"><option value="en">English</option><option value="hi">हिन्दी</option><option value="mr">मराठी</option></select></label></header><section class="hero"><div><div class="kicker">' +
    t[0] +
    "</div><h1>" +
    t[1] +
    "<br><em>" +
    t[2] +
    '</em></h1><p class="intro">' +
    t[3] +
    '</p><button class="voice">' +
    icon("mic") +
    t[4] +
    '</button><div role="status" id="status" class="status"></div></div><figure class="print"><img src="/shop.svg" alt="Illustration of a neighbourhood kirana shop"><figcaption class="caption"><span>किराणा दुकान</span><span>PUNE · INDIA</span></figcaption></figure></section><section class="choice"><h2>' +
    t[5] +
    '</h2><div class="roles">' +
    ["retailer", "supplier"]
      .map(
        (r, i) =>
          '<button class="tile" data-role="' +
          r +
          '">' +
          icon(r) +
          "<span><strong>" +
          t[6 + i * 2] +
          "</strong><small>" +
          t[7 + i * 2] +
          '</small></span><span class="arrow">↗</span></button>',
      )
      .join("") +
    '</div></section><footer class="foot"><span>VyaparSathi</span><span>' +
    t[10] +
    "</span></footer></div>";
  const s = document.querySelector("select");
  s.value = lang;
  s.onchange = () => {
    lang = localStorage.lang = s.value;
    render();
  };
  document
    .querySelectorAll("[data-role]")
    .forEach((b) => (b.onclick = () => enter(b.dataset.role)));
  document.querySelector(".voice").onclick = () => {
    const S = window.SpeechRecognition || window.webkitSpeechRecognition,
      status = document.querySelector("#status");
    status.textContent = t[11];
    if (!S) {
      status.textContent +=
        " " +
        ["Choose a role below.", "नीचे भूमिका चुनें।", "खाली भूमिका निवडा."][
          ["en", "hi", "mr"].indexOf(lang)
        ];
      return;
    }
    rec?.abort();
    rec = new S();
    rec.lang = lang + "-IN";
    rec.onresult = (e) => {
      let v = e.results[0][0].transcript;
      if (/suppl|sell|सप्लायर|विक|पुरवठा|बेच/i.test(v)) enter("supplier");
      else if (/retail|buy|खरीद|दुकान|खरेदी|kharid/i.test(v)) enter("retailer");
      else status.textContent = v + " · " + t[11];
    };
    rec.onerror = (e) => (status.textContent = e.error + " · " + t[5]);
    const active = rec;
    const start = () => {
      if (rec !== active || !status.isConnected) return;
      try {
        active.start();
      } catch {
        status.textContent = t[5];
      }
    };
    active.onstart = () =>
      (status.textContent = { en: "Listening…", hi: "सुन रहे हैं…", mr: "ऐकत आहे…" }[
        lang
      ]);
    if (!window.speechSynthesis) return start();
    const u = new SpeechSynthesisUtterance(t[11]);
    u.lang = rec.lang;
    u.onend = start;
    u.onerror = start;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  };
}
render();
if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js").catch(() => {});

if (location.hash.startsWith("#pair=")) enter("retailer");
