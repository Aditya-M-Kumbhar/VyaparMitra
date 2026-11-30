import { shoppingVoice } from "./retail-voice.js";
import {
  catalogueNames,
  localShoppingList,
  spokenMassUnit,
} from "./voice-intent.js";
import { briefSpeech, startReadback, stopReadback } from "./readback.js";
import { localize, translate } from "./workspace-language.js";
let role,
  lang,
  accountMode = false,
  activeRequest,
  stopCloud,
  cloudGeneration = 0,
  speechRoute = "sarvam",
  configuredSpeech = {},
  playback,
  speechRequest,
  state,
  token,
  page,
  rec,
  focusId,
  lastSpeech = "",
  busy = false,
  signal,
  undo = [],
  practice = 0,
  practiceMuted = false;
const $ = (s) => document.querySelector(s);
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const cash = (p) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: p % 100 ? 2 : 0,
  }).format(p / 100);
const local = (en, hi, mr) => (lang === "hi" ? hi : lang === "mr" ? mr : en);
const product = (id) =>
  state.catalog.find((p) => p.id === id) || { id, name: id, pack: "" };
const unit = (id) => product(id).unit || product(id).purchaseUnit || "carton";
const spokenUnit = (id) =>
  unit(id) === "carton" ? local("cartons", "कार्टन", "कार्टन") : unit(id);
const name = (id) => esc(product(id).name) + " · " + esc(product(id).pack);
const btn = (label, act, value = "", primary = false) =>
  '<button type="button" data-do="' +
  act +
  '" data-value="' +
  esc(value) +
  '" class="' +
  (primary ? "primary" : "") +
  '">' +
  esc(label) +
  "</button>";
const options = () =>
  state.catalog
    .map((p) => '<option value="' + esc(p.id) + '">' + name(p.id) + "</option>")
    .join("");
const lines = (ls) =>
  (ls || [])
    .map(
      (l) =>
        '<div class="entry split"><strong>' +
        name(l.productId) +
        "</strong><span>" +
        esc(l.qty) +
        " × " +
        esc(unit(l.productId)) +
        "</span></div>",
    )
    .join("");
const navs = () =>
  role === "retailer"
    ? {
        draft: local("Order book", "ऑर्डर बुक", "ऑर्डर वही"),
        offers: local("Offers", "ऑफ़र", "दरपत्रके"),
        orders: local("Orders", "ऑर्डर", "ऑर्डर"),
        memory: local("Shop vocabulary", "दुकान के शब्द", "दुकानाचे शब्द"),
      }
    : {
        offers: local("Requests", "माँग", "मागण्या"),
        orders: local("Orders won", "मिली ऑर्डर", "मिळालेल्या ऑर्डर"),
      };
function say(s) {
  lastSpeech = s;
  const host = $(".ws .notice")?.parentElement;
  if (host)
    startReadback(host, {
      text: briefSpeech(translate(s, lang)),
      lang,
      cloud: configuredSpeech.sarvam,
      endpoint: "/api/synthesize",
      token,
    });
}
function note(s) {
  const n = $(".ws .notice");
  if (n) n.textContent = translate(s, lang);
}
async function api(path, body) {
  if (accountMode && path === "state" && activeRequest)
    path += "?requestId=" + encodeURIComponent(activeRequest);
  const r = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
      "X-Role": role,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json();
  if (!r.ok) throw Error(data.error || "Could not save this change.");
  return data;
}
async function act(type, data = {}) {
  state = await api("action", {
    type,
    ...(accountMode && state.request?.id
      ? { requestId: state.request.id }
      : {}),
    ...data,
    version: state.version,
    actionId: crypto.randomUUID?.() || String(Math.random()).slice(2),
  });
}
export async function openWorkspace(
  nextRole = "retailer",
  language = "en",
  preferredPage,
  options = {},
) {
  endCloud();
  rec?.abort();
  window.speechSynthesis?.cancel();
  signal?.abort();
  signal = new AbortController();
  accountMode = options.account === true;
  activeRequest = null;
  role = nextRole === "supplier" ? "supplier" : "retailer";
  lang = ["en", "hi", "mr"].includes(language) ? language : "en";
  document.documentElement.lang = lang;
  page = role === "supplier" ? "offers" : "draft";
  if (preferredPage === "guide" || Object.hasOwn(navs(), preferredPage))
    page = preferredPage;
  undo = [];
  practice = 0;
  if (!document.querySelector('link[href="/workspace.css"]')) {
    const l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = "/workspace.css";
    document.head.append(l);
  }
  const a = $("#app");
  a.innerHTML =
    '<section class="ws"><main><h1>Opening your counter…</h1></main></section>';
  localize(a, lang);
  try {
    const invite = new URLSearchParams(location.hash.slice(1)).get("pair");
    token = localStorage.getItem("vs-workspace");
    if (accountMode) {
      token = null;
      state = await api("state");
    } else if (invite) {
      const joined = await api("join", { invite });
      token = joined.token;
      state = joined.state;
      role = "retailer";
      page = "draft";
      history.replaceState(null, "", location.pathname + location.search);
    } else if (token) state = await api("state");
    else {
      const d = await api("demo", {});
      token = d.token;
      state = role === "supplier" ? await api("state") : d.state;
    }
    try {
      const caps = await api("capabilities");
      configuredSpeech = {
        ...caps.speechProviders,
        languageReview: caps.languageReview,
      };
    } catch {
      configuredSpeech = {};
    }
    speechRoute = configuredSpeech.sarvam
      ? "sarvam"
      : configuredSpeech.azure
        ? "azure"
        : "sarvam";
    if (!accountMode) localStorage.setItem("vs-workspace", token);
    a.addEventListener(
      "change",
      (e) => {
        if (e.target.id === "speech-route") {
          endCloud();
          speechRoute = e.target.value;
          return;
        }
        if (e.target.id === "active-request") {
          guard(async () => {
            activeRequest = e.target.value;
            state = await api("state");
            draw();
          });
          return;
        }
        if (e.target.id === "step") {
          practice = Number(e.target.value);
          draw();
          if (!practiceMuted) say(practiceSteps()[practice][1]);
        }
      },
      { signal: signal.signal },
    );
    a.addEventListener("click", click, { signal: signal.signal });
    a.addEventListener("submit", submit, { signal: signal.signal });
    window.addEventListener("focus", refresh, { signal: signal.signal });
    draw();
  } catch (e) {
    a.innerHTML =
      '<section class="ws"><main><h1>Counter unavailable</h1><p>' +
      esc(e.message) +
      '</p><button id="retry-work">Retry</button> <button id="fresh-work">Create fresh demo</button></main></section>';
    if (accountMode) $("#fresh-work").hidden = true;
    localize(a, lang);
    $("#retry-work").onclick = () =>
      openWorkspace(role, lang, preferredPage, options);
    $("#fresh-work").onclick = () => {
      localStorage.removeItem("vs-workspace");
      history.replaceState(null, "", location.pathname + location.search);
      openWorkspace(role, lang);
    };
  }
}
async function refresh() {
  if (stopCloud || busy || document.querySelector(".ws dialog[open]")) return;
  try {
    const s = await api("state");
    if (s.version !== state.version) {
      state = s;
      draw("Workspace refreshed.");
    }
  } catch {
    note("Connection unavailable. Your last saved list is shown.");
  }
}
function draw(message = "") {
  stopReadback();
  const first = role === "retailer",
    labels = navs();
  $("#app").innerHTML =
    '<div class="ws"><header><div class="row"><span class="wordmark">VyaparSathi</span><span class="stamp">Demo counter</span></div><div class="row"><b>' +
    (state.demo === false
      ? esc(state.account?.name) +
        " · " +
        (first
          ? local("Retailer", "दुकानदार", "दुकानदार")
          : local("Supplier", "सप्लायर", "पुरवठादार"))
      : first
        ? "Retailer · Shop owner"
        : "Supplier · Sahyadri Wholesale") +
    "</b>" +
    (state.demo !== false ? btn("Switch role", "switch") : "") +
    btn("Personalize / replay tour", "personalize") +
    btn("Home", "home") +
    (accountMode
      ? btn(local("Sign out", "लॉग आउट", "बाहेर पडा"), "logout")
      : "") +
    '</div></header><nav aria-label="Workspace">' +
    Object.entries(labels)
      .map(
        ([k, v]) =>
          '<button data-do="nav" data-value="' +
          k +
          '" ' +
          (page === k ? 'aria-current="page"' : "") +
          ">" +
          v +
          "</button>",
      )
      .join("") +
    btn("Guide", "guide") +
    (state.demo !== false && first ? btn("Share demo", "share") : "") +
    '</nav><main><div class="over">' +
    (first ? "Retailer’s ledger" : "Wholesale desk") +
    "</div><h1>" +
    esc(labels[page] || "Practice counter") +
    '</h1><div class="notice" role="status">' +
    esc(message) +
    "</div>" +
    (
      {
        draft: draft,
        offers: offers,
        orders: orders,
        memory: memory,
        guide: guide,
      }[page] || draft
    )() +
    '</main><form id="voice-form" class="voice"><label for="command">Counter assistant</label><div class="row"><input id="command" autocomplete="off" placeholder="' +
    (first
      ? "Try “Good Day four cartons”"
      : "Ask to open requests or read the list") +
    '">' +
    btn("Microphone", "mic") +
    (accountMode
      ? btn(
          local(
            "Cloud dictation (Groq)",
            "क्लाउड डिक्टेशन (Groq)",
            "क्लाउड लेखन (Groq)",
          ),
          "cloud",
        )
      : "") +
    '<button class="primary">Use text</button></div><small id="voice-status" aria-live="polite">Voice starts only when you tap Microphone.</small></form><dialog></dialog></div>';
  if (accountMode) {
    const privacy = document.createElement("small");
    privacy.textContent = local(
      "Cloud dictation sends your recording to Groq. Tap it again to finish and review the text.",
      "क्लाउड डिक्टेशन आपकी रिकॉर्डिंग Groq को भेजता है। समाप्त करने और पाठ जाँचने के लिए दोबारा दबाएं।",
      "क्लाउड लेखन तुमचे रेकॉर्डिंग Groq कडे पाठवते. थांबवण्यासाठी आणि मजकूर तपासण्यासाठी पुन्हा दाबा.",
    );
    $("#voice-status").after(privacy);
    const tools = document.createElement("details");
    const routeLabel = local("Speech provider", "वाणी सेवा", "वाणी सेवा");
    tools.innerHTML =
      "<summary>" +
      local(
        "More speech and language tools",
        "अन्य वाणी और भाषा साधन",
        "इतर वाणी आणि भाषा साधने",
      ) +
      '</summary><label for="speech-route">' +
      routeLabel +
      '</label><select id="speech-route"></select>';
    tools.open = Boolean(
      configuredSpeech.sarvam ||
      configuredSpeech.azure ||
      configuredSpeech.languageReview,
    );
    const select = tools.querySelector("select");
    const available = Boolean(
      configuredSpeech.sarvam || configuredSpeech.azure,
    );
    for (const [value, label, enabled] of [
      ["sarvam", "Sarvam", configuredSpeech.sarvam],
      ["azure", "Azure Speech", configuredSpeech.azure],
      [
        "sarvam-azure",
        local(
          "Sarvam, then Azure on failure",
          "पहले Sarvam, विफल होने पर Azure",
          "आधी Sarvam, अडचण आल्यास Azure",
        ),
        configuredSpeech.sarvam && configuredSpeech.azure,
      ],
    ]) {
      const opt = new Option(
        label +
          (enabled
            ? ""
            : local(" · unavailable", " · अनुपलब्ध", " · उपलब्ध नाही")),
        value,
      );
      opt.disabled = !enabled;
      opt.selected = value === speechRoute;
      select.add(opt);
    }
    const actions = document.createElement("div");
    actions.className = "actions";
    actions.innerHTML =
      btn(
        local(
          "Record with selected service",
          "चुनी सेवा से रिकॉर्ड करें",
          "निवडलेल्या सेवेने रेकॉर्ड करा",
        ),
        "provider-record",
      ) +
      btn(
        local("Read typed text aloud", "लिखा पाठ सुनें", "लिहिलेला मजकूर ऐका"),
        "provider-read",
      ) +
      btn(
        local(
          "Detect / translate with Azure",
          "Azure से भाषा पहचानें / अनुवाद करें",
          "Azure ने भाषा ओळखा / भाषांतर करा",
        ),
        "language-review",
      );
    actions.querySelector("[data-do=language-review]").disabled =
      !configuredSpeech.languageReview;
    actions.querySelector("[data-do=provider-record]").disabled = !available;
    actions.querySelector("[data-do=provider-read]").disabled = !available;
    const policy = document.createElement("small");
    policy.textContent = local(
      "Record shares audio with the selected service. Read aloud shares the text in the command box. Selecting both services allows retry through Azure. Azure language review sends the typed text to Azure.",
      "रिकॉर्ड करने पर ऑडियो चुनी सेवा को जाता है। सुनने पर लिखे निर्देश भेजे जाते हैं। दोनों सेवाएँ चुनने पर दोबारा प्रयास Azure से होता है। भाषा जाँचने पर लिखा पाठ Azure को जाता है।",
      "रेकॉर्ड केल्यास आवाज निवडलेल्या सेवेकडे जातो. ऐकण्यासाठी लिहिलेली सूचना पाठवली जाते. दोन्ही सेवा निवडल्यास पुन्हा प्रयत्न Azure मार्फत होतो. भाषा तपासण्यासाठी लिहिलेला मजकूर Azure कडे जातो.",
    );
    tools.append(policy, actions);
    privacy.after(tools);
  }
  if (state.demo === false) {
    const stamp = $(".ws header .stamp");
    if (stamp)
      stamp.textContent = local("Shop account", "दुकान खाता", "दुकान खाते");
    if (page === "offers" && state.requests?.length > 1) {
      const label = document.createElement("label");
      label.textContent = local("Choose a request", "माँग चुनें", "मागणी निवडा");
      const select = document.createElement("select");
      select.id = "active-request";
      for (const r of state.requests) {
        const option = new Option(
          (r.retailer ? r.retailer + " · " : "") + r.id,
          r.id,
        );
        option.selected = r.id === state.request?.id;
        select.add(option);
      }
      label.append(select);
      $(".ws main h1").after(label);
    }
  }
  localize($("#app"), lang);
}
function draft() {
  return (
    '<div class="grid"><section class="sheet"><div class="split"><h2>Your stock list</h2><span class="saved">' +
    state.draft.length +
    " lines</span></div>" +
    (state.draft.length
      ? state.draft
          .map(
            (l) =>
              '<div class="entry split"><div><strong>' +
              name(l.productId) +
              "</strong><small>" +
              l.qty +
              " × " +
              esc(unit(l.productId)) +
              "</small></div><div>" +
              btn("Edit", "edit", l.productId) +
              btn("Remove", "remove", l.productId) +
              "</div></div>",
          )
          .join("")
      : "<p>Your list is empty. Speak a product and quantity, or choose a pack below.</p>") +
    '<div class="actions">' +
    btn("Build stock list by voice", "restock-voice", "", true) +
    btn("Review request", "review") +
    (undo.length ? btn("Undo last edit", "undo") : "") +
    '</div></section><aside class="sheet ochre"><h2>Add a pack</h2><form id="add"><label for="product">Catalogue pack</label><select id="product">' +
    options() +
    '</select><label for="qty">Purchase units</label><input id="qty" required type="number" min="1" step="1" placeholder="Quantity"><div class="actions"><button>Add to list</button></div></form></aside></div>'
  );
}
function memory() {
  return (
    '<div class="grid"><section class="sheet"><h2>Your shop’s words</h2>' +
    (Object.entries(state.memory || {})
      .map(
        ([k, v]) =>
          '<div class="entry split"><div><b>' +
          '<span translate="no">' +
          esc(k) +
          "</span>" +
          "</b><small>" +
          name(v) +
          "</small></div>" +
          btn("Forget", "forget", k) +
          "</div>",
      )
      .join("") || "<p>Teach the counter a nickname for a pack you buy.</p>") +
    '</section><form class="sheet ochre" id="teach"><h2>Teach a nickname</h2><label for="nickname">What do you call it?</label><input required maxlength="80" id="nickname"><label for="product">Exact pack</label><select id="product">' +
    options() +
    '</select><div class="actions"><button>Review pairing</button></div></form></div>'
  );
}
function rank(b) {
  const r = state.request;
  if (Date.parse(b.validUntil) <= Date.now()) return 3;
  return r.lines.some((l) => (b.coverage[l.productId] || 0) < l.qty)
    ? 2
    : b.arrival > r.deadline
      ? 1
      : 0;
}
function offers() {
  const r = state.request;
  if (!r && accountMode && role === "supplier")
    return (
      '<section class="sheet compact"><h2>' +
      local(
        "No requests in your area",
        "आपके क्षेत्र में कोई माँग नहीं है",
        "तुमच्या भागात मागण्या नाहीत",
      ) +
      "</h2></section>"
    );
  if (!r)
    return (
      '<section class="sheet compact"><h2>No published requests</h2><p>' +
      (role === "supplier"
        ? "Switch to the retailer counter to publish a stock list in this demo."
        : "Review your order book and ask suppliers for prices.") +
      "</p>" +
      btn(
        role === "retailer" ? "Open order book" : "Switch to retailer",
        role === "retailer" ? "draft" : "switch",
      ) +
      (!accountMode && role === "retailer" && !state.draft.length
        ? btn(
            local("Try sample bids", "नमूना बोलियाँ देखें", "नमुना दर पाहा"),
            "sample-request",
            "",
            true,
          )
        : "") +
      "</section>"
    );
  const open = r.status === "open",
    ret = role === "retailer";
  const bids = [...state.bids].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      a.totalPaise - b.totalPaise ||
      a.arrival.localeCompare(b.arrival) ||
      a.id.localeCompare(b.id),
  );
  return (
    '<div class="grid"><section class="sheet"><div class="split"><h2>Request ' +
    esc(r.id) +
    '</h2><span class="stamp">' +
    esc(r.status) +
    "</span></div>" +
    lines(r.lines) +
    "<p>Delivery by <b>" +
    esc(r.deadline) +
    '</b></p><div class="actions">' +
    btn("Read request", "read") +
    (open && ret ? btn("Change cut-off", "deadline") : "") +
    (!ret && open ? btn("Prepare quote", "bid", "", true) : "") +
    '</div></section><section class="sheet ochre"><h2>' +
    (ret ? "Compare offers" : "Your quotes") +
    "</h2>" +
    (ret
      ? "<small>Full, on-time offers are ranked by delivered price. Late and partial offers follow.</small>"
      : "") +
    (bids
      .map(
        (b) =>
          '<div class="entry"><div class="split"><strong>' +
          esc(b.supplier) +
          (b.sample ? " · sample" : "") +
          "</strong><b>" +
          cash(b.totalPaise) +
          "</b></div><small>" +
          [
            "Full · on time",
            "Full · after cut-off",
            "Partial coverage",
            "Expired",
          ][rank(b)] +
          " · " +
          esc(b.arrival) +
          " · revision " +
          b.revision +
          "</small>" +
          r.lines
            .map(
              (l) =>
                "<small>" +
                esc(product(l.productId).name) +
                ": " +
                (b.coverage[l.productId] || 0) +
                " of " +
                l.qty +
                "</small>",
            )
            .join("") +
          (open && ret && Date.parse(b.validUntil) > Date.now()
            ? btn("Review offer", "accept", b.id)
            : "") +
          "</div>",
      )
      .join("") || "<p>Waiting for the first quote.</p>") +
    (ret &&
    state.demo !== false &&
    open &&
    r.lines.length === 1 &&
    r.lines[0].qty === 3 &&
    !bids.some((b) => b.sample)
      ? btn("Load labelled sample quotes", "samples")
      : "") +
    "</section></div>"
  );
}
function orders() {
  return (
    '<section class="sheet"><h2>Confirmed orders</h2>' +
    (state.orders
      .map(
        (o) =>
          '<article class="entry"><div class="split"><h3>' +
          esc(o.id) +
          '</h3><span class="stamp">' +
          (state.demo === false
            ? local("Order", "ऑर्डर", "ऑर्डर")
            : "Demo order") +
          "</span></div><b>" +
          esc(o.supplier) +
          " · " +
          cash(o.totalPaise) +
          "</b>" +
          lines(o.lines) +
          "<p>Promised arrival " +
          esc(o.arrival) +
          "</p></article>",
      )
      .join("") ||
      "<p>Accepted offers appear here with their agreed goods, total and delivery time.</p>") +
    "</section>"
  );
}
const practiceSteps = () =>
  role === "retailer"
    ? [
        [
          "Speak your first line",
          "Good Day, ten rupee pack, four cartons.",
          "Try four cartons",
        ],
        ["Correct the quantity", "Actually three.", "Change to three"],
        ["Teach your shop’s word", "I call this laal packet.", "Pair nickname"],
        [
          "Review the practice list",
          "Good Day ₹10 · three cartons. Your nickname is laal packet.",
          "Finish practice",
        ],
      ]
    : [
        [
          "Hear a request",
          "The retailer needs three cartons before nine.",
          "Open practice request",
        ],
        [
          "Offer what you have",
          "Two cartons available. Total ₹3,300 including delivery.",
          "Show partial coverage",
        ],
        [
          "Review the shortfall",
          "Two of three cartons offered. One carton remains uncovered.",
          "Finish practice",
        ],
      ];
function guide() {
  const steps = practiceSteps(),
    s = steps[practice];
  return (
    '<section class="sheet compact"><span class="stamp">Practice only</span><h2>' +
    esc(s[0]) +
    "</h2><p>" +
    esc(s[1]) +
    '</p><div class="actions">' +
    btn(s[2], "practice-next", "", true) +
    btn("Replay", "replay") +
    btn(practiceMuted ? "Unmute" : "Mute", "mute") +
    btn("Skip practice", "start") +
    '</div><label for="step">Jump to step</label><select id="step">' +
    steps
      .map(
        (x, i) =>
          "<option " +
          (i === practice ? "selected" : "") +
          ' value="' +
          i +
          '">' +
          (i + 1) +
          ". " +
          esc(x[0]) +
          "</option>",
      )
      .join("") +
    "</select></section>"
  );
}
let pending;
function modal(title, html, task) {
  const d = $(".ws dialog");
  d.innerHTML =
    "<h2>" +
    esc(title) +
    '</h2><form id="confirm">' +
    html +
    '<div class="actions">' +
    (task ? '<button class="primary">' + esc(task.label) + "</button>" : "") +
    btn("Close", "close") +
    "</div></form>";
  localize(d, lang);
  pending = task;
  d.onclose = () => {
    if (!d.open) pending = null;
  };
  if (!d.open) d.showModal();
}
async function setLine(id, qty) {
  const prev = state.draft.find((l) => l.productId === id)?.qty || 0;
  await act("setLine", { productId: id, qty });
  undo.push({ productId: id, qty: prev });
  focusId = id;
  draw("Saved " + product(id).name + ".");
}
function teach(n, p) {
  modal(
    "Confirm shop nickname",
    "<p>When you say <b>" +
      '<span translate="no">' +
      esc(n) +
      "</span>" +
      "</b>, use " +
      name(p) +
      ".</p>" +
      (state.memory[n] && state.memory[n] !== p
        ? "<p>This replaces the previous pairing.</p>"
        : ""),
    {
      label: "Save nickname",
      run: async () => {
        await act("remember", { nickname: n, productId: p });
        draw("Shop nickname saved.");
      },
    },
  );
}
function endCloud() {
  stopReadback();
  cloudGeneration++;
  speechRequest?.abort();
  speechRequest = null;
  playback?.pause();
  if (playback?.src) URL.revokeObjectURL(playback.src);
  playback = null;
  const stop = stopCloud;
  stopCloud = null;
  stop?.(true);
}
async function handle(a, v) {
  if (a === "restock-voice" && role === "retailer") {
    const dialog = $(".ws dialog");
    dialog.innerHTML = btn("Close", "close");
    if (!dialog.open) dialog.showModal();
    const catalogue = state.catalog.map((item) => ({
      ...item,
      unit: item.unit + " · " + item.pack,
    }));
    shoppingVoice(
      dialog,
      {
        id: "wholesale",
        items: catalogue,
        sarvamBackup: configuredSpeech.sarvam,
        aiVoice: configuredSpeech.groq,
      },
      (path, body) => api("restock-voice", body),
      async (lines) => {
        try {
          await act("addVoiceLines", {
            lines: lines.map((line) => ({
              productId: line.item.id,
              qty: line.qty,
              nickname: line.nickname,
            })),
          });
        } catch (error) {
          if (error.message.includes("Workspace changed"))
            state = await api("state");
          return error.message;
        }
        undo = [];
        dialog.close();
        draw("Voice stock list saved. Review it before asking suppliers.");
      },
      {
        title: local(
          "Speak your stock list",
          "बोलकर स्टॉक सूची बनाएं",
          "बोलून साठा यादी बनवा",
        ),
        addLabel: local("Save stock list", "स्टॉक सूची सहेजें", "साठा यादी जतन करा"),
        language: lang,
        aliases: state.memory,
        transcribeEndpoint: "/api/transcribe",
        speakEndpoint: "/api/synthesize",
        token,
      },
    );
    return;
  }
  if (a === "language-review" && accountMode) {
    const { reviewLanguage } = await import("./language-review.js");
    return reviewLanguage($("#command"), lang, note);
  }
  if (a === "provider-read" && accountMode) {
    const text = $("#command").value.trim();
    if (!text)
      return note(
        local(
          "Type the text you want to hear first.",
          "पहले सुनने के लिए पाठ लिखें।",
          "आधी ऐकण्यासाठी मजकूर लिहा.",
        ),
      );
    endCloud();
    const abort = new AbortController();
    speechRequest = abort;
    const request = async () => {
      try {
        const response = await fetch("/api/synthesize", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ provider: speechRoute, lang, text }),
          signal: abort.signal,
        });
        if (!response.ok) throw Error();
        const audio = await response.blob();
        if (abort.signal.aborted) return;
        playback = new Audio(URL.createObjectURL(audio));
        const current = playback;
        current.onended = () => {
          URL.revokeObjectURL(current.src);
          if (playback === current) playback = null;
        };
        await current.play();
        note(
          local("Reading aloud", "पढ़ रहे हैं", "वाचत आहे") +
            " · " +
            response.headers.get("X-Speech-Provider"),
        );
      } catch {
        if (!abort.signal.aborted)
          note(
            local(
              "Speech playback unavailable.",
              "आवाज़ अभी उपलब्ध नहीं है।",
              "आवाज सध्या उपलब्ध नाही.",
            ),
          );
      }
    };
    void request();
    return;
  }
  if ((a === "cloud" || a === "provider-record") && accountMode) {
    if (stopCloud) {
      const stop = stopCloud;
      stopCloud = null;
      stop();
      return;
    }
    const session = ++cloudGeneration;
    rec?.abort();
    const { cloudMicrophone } = await import("./cloud-mic.js");
    stopCloud = await cloudMicrophone(
      lang,
      (text) => {
        if (session !== cloudGeneration) return;
        stopCloud = null;
        const input = $("#command");
        if (input) {
          input.value = text;
          input.focus();
        }
      },
      (message) => {
        if (session === cloudGeneration && $("#voice-status"))
          $("#voice-status").textContent = translate(message, lang);
      },
      a === "cloud" ? "groq" : speechRoute,
    );
    return;
  }
  if (
    [
      "nav",
      "draft",
      "start",
      "guide",
      "switch",
      "home",
      "personalize",
      "logout",
      "mic",
    ].includes(a)
  )
    endCloud();

  if (a === "logout") {
    await api("logout", {});
    location.replace("/");
    return;
  }
  if (a === "personalize") {
    location.assign("/?setup=1");
    return;
  }
  if (a === "home") {
    location.assign(
      location.pathname === "/bidding.html"
        ? new URLSearchParams(location.search).get("demo") === "1"
          ? "/?demo=1"
          : "/"
        : location.pathname,
    );
    return;
  }
  if (a === "switch") {
    await openWorkspace(role === "retailer" ? "supplier" : "retailer", lang);
    return;
  }
  if (a === "nav" || a === "draft" || a === "start" || a === "guide") {
    rec?.abort();
    page =
      a === "nav"
        ? v
        : a === "start"
          ? role === "retailer"
            ? "draft"
            : "offers"
          : a;
    practice = 0;
    draw();
    if (page === "guide" && !practiceMuted) say(practiceSteps()[0][1]);
    return;
  }
  if (a === "close") {
    $(".ws dialog").close();
    return;
  }
  if (a === "share") {
    if (role !== "retailer")
      return note("Open the retailer demo to pair a device.");
    const { invite } = await api("invite", {});
    const url = new URL(location.href);
    url.hash = "pair=" + encodeURIComponent(invite);
    modal(
      "Pair another device",
      '<p>Open this single-use link on your other device within five minutes to access this demo as a retailer.</p><label for="pair">Private pairing link</label><input id="pair" readonly value="' +
        esc(url.href) +
        '">' +
        btn("Copy link", "copy"),
    );
    return;
  }
  if (a === "copy") {
    const i = $("#pair");
    i.select();
    await navigator.clipboard.writeText(i.value);
    return;
  }
  if (a === "practice-next") {
    if (++practice >= practiceSteps().length) {
      practice = 0;
      page = role === "retailer" ? "draft" : "offers";
      draw("Practice finished. Your counter is ready.");
    } else {
      draw();
      if (!practiceMuted) say(practiceSteps()[practice][1]);
    }
    return;
  }
  if (a === "mute") {
    practiceMuted = !practiceMuted;
    window.speechSynthesis?.cancel();
    draw();
    return;
  }
  if (a === "replay") {
    if (!practiceMuted) say(practiceSteps()[practice][1]);
    return;
  }
  if (a === "mic") {
    listen();
    return;
  }
  if (a === "read") {
    say(
      state.request.lines
        .map(
          (l) =>
            product(l.productId).name +
            " " +
            l.qty +
            " " + spokenUnit(l.productId),
        )
        .join(", ") +
        local(
          ". Delivery by ",
          "। डिलीवरी की समय सीमा ",
          ". पोहोचण्याची अंतिम वेळ ",
        ) +
        state.request.deadline,
    );
    return;
  }
  if (a === "remove") {
    await setLine(v, 0);
    return;
  }
  if (a === "edit") {
    const q = state.draft.find((l) => l.productId === v).qty;
    modal(
      "Edit quantity",
      "<p>" +
        name(v) +
        '</p><label for="editqty">Cartons</label><input id="editqty" type="number" min="1" max="9999" required value="' +
        q +
        '">',
      {
        label: "Save quantity",
        run: () => setLine(v, Number($("#editqty").value)),
      },
    );
    return;
  }
  if (a === "undo") {
    if (!undo.length) return note("No reversible edits in this session.");
    await act("setLine", undo.at(-1));
    undo.pop();
    draw("Last draft edit undone.");
    return;
  }
  if (a === "forget") {
    await act("forget", { nickname: v });
    draw("Nickname removed.");
    return;
  }
  if (a === "review") {
    if (!state.draft.length) return note("Add a product and quantity first.");
    modal(
      "Review request",
      lines(state.draft) +
        "<p>" +
        (state.demo === false
          ? esc(state.account?.zone)
          : "Service area · local demo market") +
        '</p><label for="cut">Tomorrow’s delivery cut-off (IST)</label><input id="cut" type="time" required value="09:00">',
      {
        label: "Ask suppliers for prices",
        run: async () => {
          await act("request", { deadline: $("#cut").value });
          undo = [];
          page = "offers";
          draw(
            state.demo === false
              ? local(
                  "Your request is open to suppliers.",
                  "आपकी माँग सप्लायरों को भेजी गई है।",
                  "तुमची मागणी पुरवठादारांसाठी खुली आहे.",
                )
              : "Your request is open to demo suppliers.",
          );
        },
      },
    );
    return;
  }
  if (
    a === "sample-request" &&
    !accountMode &&
    role === "retailer" &&
    !state.request &&
    !state.draft.length
  ) {
    await act("setLine", { productId: "good-day", qty: 3 });
    await act("request", { deadline: "09:00" });
    await act("samples");
    draw("Sample offers loaded.");
    return;
  }
  if (a === "samples") {
    await act("samples");
    draw("Sample offers loaded.");
    return;
  }
  if (a === "deadline") {
    modal(
      "Change delivery cut-off",
      '<label for="cut">Tomorrow, IST</label><input id="cut" type="time" required value="' +
        esc(state.request.deadline) +
        '">',
      {
        label: "Update comparison",
        run: async () => {
          await act("deadline", { deadline: $("#cut").value });
          draw("Offers ranked against your new deadline.");
        },
      },
    );
    return;
  }
  if (a === "accept") {
    const b = state.bids.find((x) => x.id === v);
    modal(
      state.demo === false
        ? local("Confirm order", "ऑर्डर पक्की करें", "ऑर्डर निश्चित करा")
        : "Confirm demo order",
      "<p><strong>" +
        esc(b.supplier) +
        "</strong> · revision " +
        b.revision +
        "</p>" +
        lines(
          state.request.lines.map((l) => ({
            ...l,
            qty: b.coverage[l.productId] || 0,
          })),
        ) +
        "<p>Delivered basket total <strong>" +
        cash(b.totalPaise) +
        "</strong><br>Arrival " +
        esc(b.arrival) +
        " IST</p>",
      {
        label:
          state.demo === false
            ? local("Accept this offer", "यह भाव स्वीकारें", "हे दरपत्रक स्वीकारा")
            : "Accept this demo offer",
        run: async () => {
          await act("accept", { bidId: b.id, revision: b.revision });
          page = "orders";
          draw(
            state.demo === false
              ? local("Order confirmed.", "ऑर्डर पक्की हुई।", "ऑर्डर निश्चित झाली.")
              : "Demo order confirmed.",
          );
        },
      },
    );
    return;
  }
  if (a === "bid") {
    const r = state.request;
    modal(
      "Prepare your quote",
      r.lines
        .map(
          (l) =>
            "<label>" +
            name(l.productId) +
            " · " +
            l.qty +
            " × " +
            esc(unit(l.productId)) +
            ' requested<input data-cover="' +
            esc(l.productId) +
            '" required type="number" min="0" max="' +
            l.qty +
            '" placeholder="Available quantity"></label>',
        )
        .join("") +
        '<label>Basket total including delivery (₹)<input id="total" required type="number" min=".01" step=".01"></label><label>Arrival tomorrow, IST<input id="arrival" required type="time" ></label><label>Valid for (hours)<input id="valid" required type="number" min="1" max="168" value="1"></label>',
      {
        label: "Review quote",
        run: () => {
          const coverage = Object.fromEntries(
              [...document.querySelectorAll("[data-cover]")].map((i) => [
                i.dataset.cover,
                Number(i.value),
              ]),
            ),
            data = {
              coverage,
              totalPaise: Math.round(Number($("#total").value) * 100),
              arrival: $("#arrival").value,
              validUntil: new Date(
                Date.now() + Number($("#valid").value) * 3600000,
              ).toISOString(),
            };
          $(".ws dialog").close();
          modal(
            "Publish this quote?",
            lines(r.lines.map((l) => ({ ...l, qty: coverage[l.productId] }))) +
              "<p>" +
              cash(data.totalPaise) +
              " including delivery · " +
              esc(data.arrival) +
              " IST</p>",
            {
              label:
                state.demo === false
                  ? local("Publish quote", "भाव भेजें", "दरपत्रक पाठवा")
                  : "Publish demo quote",
              run: async () => {
                await act("bid", data);
                draw("Your quote has been published.");
              },
            },
          );
        },
      },
    );
    return;
  }
}
async function guard(fn) {
  if (busy) return;
  busy = true;
  try {
    await fn();
  } catch (e) {
    const d = $(".ws dialog[open]");
    if (d) d.close();
    note(e.message);
    try {
      const fresh = await api("state");
      if (fresh.version !== state.version) {
        state = fresh;
        undo = [];
        draw(e.message);
      }
    } catch {}
  } finally {
    busy = false;
  }
}
function click(e) {
  const b = e.target.closest("[data-do]");
  if (b) guard(() => handle(b.dataset.do, b.dataset.value));
}
function submit(e) {
  e.preventDefault();
  guard(async () => {
    switch (e.target.id) {
      case "voice-form":
        return command($("#command").value);
      case "add": {
        const id = $("#product").value;
        return setLine(
          id,
          (state.draft.find((l) => l.productId === id)?.qty || 0) +
            Number($("#qty").value),
        );
      }
      case "teach":
        return teach(
          $("#nickname").value.trim().toLowerCase(),
          $("#product").value,
        );
      case "confirm":
        return pending?.run();
    }
  });
}
const numberWords = {
  one: 1,
  ek: 1,
  एक: 1,
  two: 2,
  do: 2,
  दो: 2,
  दोन: 2,
  पाच: 5,
  three: 3,
  teen: 3,
  तीन: 3,
  four: 4,
  chaar: 4,
  char: 4,
  चार: 4,
  five: 5,
  paanch: 5,
  पाँच: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};
async function command(raw) {
  const t = raw
    .trim()
    .toLowerCase()
    .replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 2406));
  if (!t) return note("Enter a command or choose a catalogue pack.");
  if (/^(pause|stop listening|stop)$/.test(t)) {
    rec?.abort();
    window.speechSynthesis?.cancel();
    return note("Paused. Your saved list is ready.");
  }
  if (/help|show me again|dikhao|मदद|मदत|दिखाओ|दाखवा/.test(t))
    return handle("guide");
  if (/repeat|read back|what did you understand/.test(t)) {
    say(
      lastSpeech ||
        state.draft
          .map(
            (l) =>
              product(l.productId).name +
              " " +
              l.qty +
              " " + spokenUnit(l.productId),
          )
          .join(", ") ||
        "Your draft is empty.",
    );
    return;
  }
  if (/open (draft|offers|requests|orders)|go back/.test(t)) {
    const k = t.includes("orders")
      ? "orders"
      : /offers|requests/.test(t)
        ? "offers"
        : role === "retailer"
          ? "draft"
          : "offers";
    return handle("nav", k);
  }
  if (page === "guide") {
    return handle("practice-next");
  }
  if (role !== "retailer") return supplierCommand(t);
  if (/undo/.test(t)) return handle("undo");
  if (/afternoon is fine/.test(t) && state.request?.status === "open")
    return handle("deadline");
  if (/same as before|pichhli baar/.test(t)) {
    const order = state.orders[0];
    if (!order)
      return note("No previous order here. Please name the product and pack.");
    return modal("Review last order", lines(order.lines), {
      label: "Use these quantities in draft",
      run: async () => {
        for (const l of order.lines) await setLine(l.productId, l.qty);
      },
    });
  }
  const pairing = t.match(/(?:i call this|call this|nickname is)\s+(.+)/);
  if (pairing && focusId) return teach(pairing[1], focusId);
  const issues = [];
  const prior = t.match(
    /(?:wahi|same|previous|last)\s+biscuit[s]?,?\s+([\w\d]+)\s+cartons?/i,
  );
  if (prior) {
    const priorOrder = state.orders.find((o) =>
        o.lines.some(
          (l) => l.qty > 0 && ["good-day", "parle-g"].includes(l.productId),
        ),
      ),
      matches =
        priorOrder?.lines.filter(
          (l) => l.qty > 0 && ["good-day", "parle-g"].includes(l.productId),
        ) || [],
      amount = quotedNumber(prior[1]);
    if (matches.length !== 1 || !amount)
      return note(
        "Which biscuit and pack? Choose the exact item from the catalogue.",
      );
    await setLine(matches[0].productId, amount);
  }
  const cleaned = t
    .replace(prior?.[0] || "\u0000", "")
    .replace(/,?\s*(?:ten|10) rupee pack,?/g, " ")
    .replace(/(good day|maggi),\s*(?=four|three|two|[0-9])/g, "$1 ");
  for (const line of localShoppingList(cleaned, state.catalog, state.memory)) {
    const part = line.source;
    if (/\b(nahi|nahin|nako|skip|exclude|without|no)\b|नहीं|नको/.test(part)) {
      issues.push("Check any existing draft line for " + part);
      continue;
    }
    if (line.qty && line.itemId) {
      await setLine(line.itemId, line.qty);
      continue;
    }
    if (spokenMassUnit(part)) {
      issues.push(part);
      continue;
    }
    const keys = [
      ...Object.entries(state.memory),
      ...state.catalog.flatMap((item) =>
        catalogueNames(item, state.memory).map((word) => [word, item.id]),
      ),
      ["good day", "good-day"],
      ["goodday", "good-day"],
      ["गुड डे", "good-day"],
      ["गुडडे", "good-day"],
      ["पारले", "parle-g"],
      ["चाय", "tata-tea"],
      ["चहा", "tata-tea"],
      ["नमक", "tata-salt"],
      ["मीठ", "tata-salt"],
      ["मैगी", "maggi"],
      ["मॅगी", "maggi"],
      ["आटा", "aashirvaad"],
      ["पीठ", "aashirvaad"],
      ["parle", "parle-g"],
      ["chai", "tata-tea"],
      ["tea", "tata-tea"],
      ["salt", "tata-salt"],
      ["maggi", "maggi"],
      ["atta", "aashirvaad"],
    ];
    const hit = keys
      .filter(([w]) => part.includes(w))
      .sort((a, b) => b[0].length - a[0].length)[0];
    const correction =
      /actually|make that|make it|kar$|असल में|खरं तर|करा|करो/.test(part);
    const id =
      hit?.[1] ||
      (correction
        ? part.includes("biscuit")
          ? state.draft.filter((l) =>
              ["good-day", "parle-g"].includes(l.productId),
            ).length === 1
            ? state.draft.find((l) =>
                ["good-day", "parle-g"].includes(l.productId),
              ).productId
            : null
          : focusId ||
            (state.draft.length === 1 ? state.draft[0].productId : null)
        : null);
    const nums = part
      .replace(
        /(?:₹\s*\d+|(?:ten|10|dus)\s*(?:rupee|rupaye|wala)(?:\s*pack)?)/g,
        "",
      )
      .split(/[\s-]+/)
      .map((w) =>
        Object.hasOwn(numberWords, w)
          ? numberWords[w]
          : /^\d+$/.test(w)
            ? Number(w)
            : null,
      )
      .filter((n) => n !== null);
    if (!id || !nums.length) {
      issues.push(part);
      continue;
    }
    await setLine(id, nums.at(-1));
  }
  if (issues.length)
    note(
      "Please choose the exact pack and quantity for “" +
        issues.join(", ") +
        "”. Other recognised items are saved.",
    );
  else note("Your stock list has been updated.");
}
function listen() {
  if (rec) {
    rec.stop();
    return;
  }
  const R = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!R)
    return note(
      "This browser has no speech recognition. Type the same instruction below.",
    );
  rec = new R();
  rec.lang = { en: "en-IN", hi: "hi-IN", mr: "mr-IN" }[lang] || "en-IN";
  rec.interimResults = true;
  const status = (s) => {
    const v = $("#voice-status");
    if (v) {
      v.textContent = translate(s, lang);
      v.dataset.listening = s.startsWith("Listening") ? "yes" : "no";
    }
  };
  rec.onstart = () => status("Listening… Tap Microphone to stop.");
  rec.onresult = (e) => {
    const result = e.results[e.resultIndex],
      s = result[0].transcript;
    $("#command").value = s;
    status(result.isFinal ? "Heard: " + s : "Listening: " + s);
    if (result.isFinal) guard(() => command(s));
  };
  rec.onerror = (e) =>
    status("Microphone: " + e.error + ". You can type below.");
  rec.onend = () => {
    rec = null;
    const v = $("#voice-status");
    if (v?.dataset.listening === "yes") status("Listening stopped.");
  };
  try {
    rec.start();
  } catch (e) {
    rec = null;
    note(e.message);
  }
}
function quotedNumber(text) {
  const vals = {
    ...numberWords,
    eleven: 11,
    twelve: 12,
    thirteen: 13,
    fourteen: 14,
    fifteen: 15,
    sixteen: 16,
    seventeen: 17,
    eighteen: 18,
    nineteen: 19,
    twenty: 20,
    thirty: 30,
    forty: 40,
    fifty: 50,
    sixty: 60,
    seventy: 70,
    eighty: 80,
    ninety: 90,
  };
  const clean = text.toLowerCase().trim().replace(/,/g, "");
  if (/^\d+(\.\d{1,2})?$/.test(clean)) return Number(clean);
  let current = 0,
    large = 0;
  for (const w of clean.split(/[ -]+/)) {
    if (w === "and") continue;
    if (Object.hasOwn(vals, w)) current += vals[w];
    else if (w === "hundred") current *= 100;
    else if (w === "thousand") {
      large += current * 1000;
      current = 0;
    } else return null;
  }
  return current + large || null;
}
async function supplierCommand(t) {
  if (!state.request || state.request.status !== "open")
    return note("There is no open request to quote yet.");
  await handle("bid");
  const available = t.match(/^([\w -]+?)\s+cartons?\s+available/),
    total = t.match(
      /(?:total|rupees|₹)\s*([\w ,.\-]+?)\s+(?:including|delivered)/,
    ),
    clock = t.match(/(?:before|by|at)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/),
    spoken = t.match(
      /(?:before|by|at)\s+(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(fifteen|thirty|forty five)\b/,
    );
  if (available && state.request.lines.length === 1) {
    const n = quotedNumber(available[1]);
    if (n !== null) document.querySelector("[data-cover]").value = n;
  }
  if (total) {
    const n = quotedNumber(total[1]);
    if (n !== null) $("#total").value = n;
  }
  if (clock) {
    const h = Number(clock[1]);
    $("#arrival").value =
      String(clock[3] ? (h % 12) + (clock[3] === "pm" ? 12 : 0) : h).padStart(
        2,
        "0",
      ) +
      ":" +
      (clock[2] || "00");
  } else if (spoken) {
    $("#arrival").value =
      String(quotedNumber(spoken[1])).padStart(2, "0") +
      ":" +
      quotedNumber(spoken[2]);
  }
}
