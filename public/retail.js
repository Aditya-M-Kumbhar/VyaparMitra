import { briefSpeech, startReadback, stopReadback } from "./readback.js";
import { shoppingVoice } from "./retail-voice.js";
import { catalogueNames, interpretLocally, normalize } from "./voice-intent.js";
import { hasSeenTour, showTour } from "./retail-tour.js";
const ctx = document.querySelector("#retail");
const shopId = new URLSearchParams(location.search).get("shop");
const demoMode =
  !shopId && new URLSearchParams(location.search).get("demo") === "1";
const voiceQuantities = new Map();
const draftKey = "vyapar-list:" + shopId;
const maxQuantity = 999;
function saveDraft() {
  try {
    sessionStorage.setItem(
      draftKey,
      JSON.stringify({ cart, spoken: [...voiceQuantities] }),
    );
  } catch {}
}
function restoreDraft() {
  try {
    const draft = JSON.parse(sessionStorage.getItem(draftKey) || "{}");
    for (const [id, count] of Object.entries(draft.cart || {})) {
      const item = store.items.find((product) => product.id === id);
      if (!item) continue;
      if (!Number.isSafeInteger(count) || count < 1) continue;
      cart[item.id] = Math.min(count, item.stock, maxQuantity);
      const spoken =
        Array.isArray(draft.spoken) &&
        draft.spoken.find(
          (entry) => Array.isArray(entry) && entry[0] === item.id,
        )?.[1];
      if (typeof spoken === "string" && count === cart[item.id])
        voiceQuantities.set(item.id, spoken);
    }
  } catch {}
}
function downloadText(name, text) {
  const url = URL.createObjectURL(
    new Blob([text], { type: "text/plain;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const h = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (x) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        x
      ],
  );
const cash = (n) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(
    n / 100,
  );
const call = async (path, data) => {
  const r = await fetch(
    "/api/shop/" +
      path +
      (demoMode ? (path.includes("?") ? "&" : "?") + "demo=1" : ""),
    data === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        },
  );
  const result = await r.json();
  if (!r.ok)
    throw Object.assign(
      Error(result.error || "Could not complete that action."),
      { status: r.status },
    );
  return result;
};
let store,
  tab = "stock",
  cart = {},
  order,
  report,
  news,
  query = "",
  pending = false,
  speaking = false;
const shopSections = [
  ["stock", "Inventory"],
  ["sales", "Sales"],
  ["market", "Market audio"],
  ["settings", "Settings"],
];
function topNav() {
  const mode = store?.sample ? '<span class="demo-tag">Sample shop</span>' : "";
  const home = shopId
    ? location.pathname + location.search
    : demoMode
      ? "/?demo=1"
      : "/";
  return (
    '<header class="site-header"><div class="mast"><a href="' +
    h(home) +
    '" class="brand"><img alt="" src="/icon.svg">VyaparSathi</a>' +
    mode +
    '<div class="header-actions">' +
    (shopId
      ? '<button data-action="customer-intro">How to shop</button><button class="primary" data-action="jump-basket">Your list <span class="bag-count">' +
        Object.values(cart).reduce((sum, n) => sum + n, 0) +
        "</span></button>"
      : '<button data-action="tour">Introduction</button>' +
        (store
          ? '<a class="primary" href="' +
            h(link()) +
            '">Storefront <span aria-hidden="true">→</span></a>'
          : "")) +
    "</div></div>" +
    (!shopId && store
      ? '<nav class="section-nav" aria-label="Owner navigation">' +
        buttons(shopSections.slice(0, 2)) +
        '<a class="section-link" href="/bidding.html' +
        (demoMode ? "?demo=1" : "") +
        '">Supplier bids</a>' +
        buttons(shopSections.slice(2)) +
        "</nav>"
      : "") +
    (shopId && store?.ownerPortal
      ? '<div class="owner-return"><a href="' +
        h(store.ownerPortal) +
        '">← Back to owner portal</a></div>'
      : "") +
    "</header>"
  );
}
const shell = (title, inside) =>
  topNav() +
  '<main id="main" aria-label="' +
  h(title) +
  '">' +
  inside +
  '<p class="status" aria-live="polite"></p></main><dialog></dialog>';
const status = (s) => {
  const e = ctx.querySelector(".list-feedback") || ctx.querySelector(".status");
  if (e) e.textContent = s;
};
const link = () =>
  location.origin + "/shop?shop=" + encodeURIComponent(store.id);
const buttons = (names) =>
  names
    .map(
      ([key, label]) =>
        '<button class="nav" data-tab="' +
        key +
        '" aria-current="' +
        (tab === key ? "page" : "false") +
        '">' +
        label +
        "</button>",
    )
    .join("");
function stats(rows) {
  return (
    '<div class="stats">' +
    rows
      .map(
        ([key, value]) =>
          "<div><span>" + key + "</span><strong>" + value + "</strong></div>",
      )
      .join("") +
    "</div>"
  );
}
function owner() {
  let body;
  if (tab === "stock")
    body =
      stats([
        ["Listed products", store.items.filter((x) => x.active).length],
        [
          "Units on shelf",
          store.items.filter((x) => x.active).reduce((n, x) => n + x.stock, 0),
        ],
        [
          "At reorder level",
          store.items.filter((x) => x.active && x.stock <= x.reorder).length,
        ],
      ]) +
      '<section class="paper"><div class="bar"><h2>Stock ledger</h2><div class="bar"><a class="primary" href="/bidding.html?view=restock' +
      (demoMode ? "&amp;demo=1" : "") +
      '">Restock by voice</a><button data-action="add">Add product</button></div></div><div class="scroll"><table><thead><tr><th>Product</th><th>Price</th><th>Available</th><th>Status</th><th></th></tr></thead><tbody>' +
      store.items
        .map(
          (i) =>
            "<tr><th>" +
            h(i.name) +
            "<small>" +
            h(i.category) +
            " · " +
            h(i.unit) +
            "</small></th><td>" +
            cash(i.price) +
            "</td><td>" +
            i.stock +
            '</td><td><span class="pill">' +
            (!i.active
              ? "Hidden"
              : i.stock <= i.reorder
                ? "Reorder"
                : "On shelf") +
            '</span></td><td><button data-item="' +
            h(i.id) +
            '">Edit</button></td></tr>',
        )
        .join("") +
      "</tbody></table></div></section>";
  if (tab === "sales") body = salesView();
  if (tab === "market")
    body =
      '<section class="paper audio"><div class="signal" aria-hidden="true">▁ ▂ ▅ ▃ ▇ ▃ ▅ ▂ ▁</div><h2>Listen to the market</h2><p>Indian staples prices, FMCG supply, wholesale trade and inflation. The briefing reads recent market headlines and names each publisher.</p><div class="bar"><button class="primary" data-action="listen">' +
      (speaking ? "Stop audio" : "Play market briefing") +
      '</button><label>Language <select id="news-lang"><option value="en">English</option><option value="hi">हिन्दी</option><option value="mr">मराठी</option></select></label><button data-action="market-tips">Hear shop tips</button></div><p id="news-state" role="status">' +
      (news ? news.articles.length + " market headlines available" : "") +
      "</p></section>";
  if (tab === "settings")
    body =
      '<section class="paper"><h2>Shop identity &amp; UPI</h2><form id="settings" class="fields"><label>Shop name<input name="name" required value="' +
      h(store.name) +
      '" maxlength="75"></label><label>Owner UPI ID<input name="upi" placeholder="yourshop@bank" value="' +
      h(store.upi) +
      '" maxlength="100"></label><p>Checkout uses a test QR. It records a simulated sale without moving money. The UPI ID is saved privately for payment setup.</p><button class="primary">Save settings</button></form></section>';
  ctx.innerHTML = shell(
    store.sample ? "Sample data · test payments" : "Owner counter",
    '<section class="page-heading"><div><span class="workspace-label">' +
      (demoMode ? "SAMPLE WORKSPACE" : "OWNER COUNTER") +
      "</span><h1>" +
      h(store.name) +
      '</h1></div><div class="heading-actions"><a class="primary" href="' +
      h(link()) +
      '">Create shopping list <span aria-hidden="true">→</span></a><button data-action="copy">Copy shop link</button><a href="' +
      (demoMode ? "/" : "/?demo=1") +
      '">' +
      (demoMode ? "Return to my shop" : "Try sample shop") +
      '</a></div></section><div class="page-panel">' +
      body +
      "</div>",
  );
  if (tab === "market")
    ctx.querySelector("#news-lang").value =
      localStorage.getItem("retail-tour-language") || "en";
}
function salesView() {
  const r = report || store.report;
  const max = Math.max(1, ...r.products.map((p) => p.units));
  return (
    '<section class="paper"><div class="bar"><div><h2>Sales analysis</h2><p>Test sales only. Choose any date range for demand and turnover.</p></div><button data-action="read-sales">Listen to report</button></div><form id="dates" class="bar"><label>From<input name="from" type="date" required value="' +
    r.from +
    '"></label><label>Through<input name="to" type="date" required value="' +
    r.to +
    '"></label><button class="primary">Run report</button></form></section>' +
    stats([
      ["Test sales value", cash(r.total)],
      ["Receipts", r.orders],
      ["Units sold", r.units],
    ]) +
    '<div class="twocol"><section class="paper"><h2>Demand by product</h2>' +
    (r.products.length
      ? r.products
          .map(
            (p) =>
              '<div class="rank"><span>' +
              h(p.name) +
              '</span><progress max="' +
              max +
              '" value="' +
              p.units +
              '"></progress><b>' +
              p.units +
              " sold</b><small>" +
              cash(p.total) +
              "</small></div>",
          )
          .join("")
      : "<p>No sales in this date range yet.</p>") +
    '</section><section class="paper"><h2>Restock watch</h2>' +
    (r.low.length
      ? r.low
          .map(
            (p) =>
              "<p><b>" + h(p.name) + "</b> · " + p.stock + " remaining</p>",
          )
          .join("")
      : "<p>All listed items are above their reorder thresholds.</p>") +
    "</section></div>" +
    '<section class="paper"><h2>Daily sales</h2>' +
    (Object.keys(r.byDay).length
      ? Object.entries(r.byDay)
          .sort()
          .map(
            ([day, total]) =>
              '<div class="bar"><time>' +
              h(day) +
              "</time><strong>" +
              cash(total) +
              "</strong></div>",
          )
          .join("")
      : "<p>Confirmed test orders will appear here.</p>") +
    "</section>"
  );
}
function basketItems() {
  const items = new Map(store.items.map((item) => [item.id, item]));
  return Object.keys(cart)
    .filter((id) => cart[id] > 0 && items.has(id))
    .map((id) => items.get(id));
}
function buyer() {
  const search = normalize(query);
  const products = store.items.filter(
    (x) =>
      !search ||
      [...catalogueNames(x), normalize(x.category), normalize(x.unit)].some((v) =>
        v.includes(search),
      ),
  );
  const lines = basketItems();
  const total = lines.reduce((sum, i) => sum + i.price * cart[i.id], 0);
  ctx.innerHTML = shell(
    "Customer storefront",
    '<section class="page-heading customer-heading"><div><span class="workspace-label">CUSTOMER STOREFRONT</span><h1>' +
      h(store.name) +
      '</h1></div></section><section class="paper list-builder" aria-labelledby="create-title"><div><h2 id="create-title">Create your shopping list</h2><p>Say what you need, import an existing list, or pick products from this shop.</p></div><div class="bar"><button class="primary" data-action="voice">Speak a shopping list</button><button data-action="scan">Scan or paste a list</button><button data-action="browse">Pick products</button></div><p class="list-feedback" role="status"></p></section><div class="twocol shop-grid"><section><div class="bar search" id="browse-stock"><h2>Browse stock</h2><input id="search" type="search" placeholder="Find a product" aria-label="Search products" value="' +
      h(query) +
      '"></div><div class="cards">' +
      products
        .map(
          (i) =>
            '<article class="product"><span class="pill">' +
            h(i.category) +
            "</span><h3>" +
            h(i.name) +
            "</h3><p>" +
            h(i.unit) +
            " · " +
            (i.stock ? i.stock + " available" : "Sold out") +
            '</p><div class="bar"><b>' +
            cash(i.price) +
            '</b><div class="qty"><button data-change="-1" data-id="' +
            i.id +
            '" aria-label="Remove one ' +
            h(i.name) +
            '" ' +
            (!cart[i.id] ? "disabled" : "") +
            ">−</button><b>" +
            (cart[i.id] || 0) +
            '</b><button data-change="1" data-id="' +
            i.id +
            '" aria-label="Add one ' +
            h(i.name) +
            '" ' +
            ((cart[i.id] || 0) >= Math.min(i.stock, maxQuantity)
              ? "disabled"
              : "") +
            ">+</button></div></div></article>",
        )
        .join("") +
      (products.length ? "" : "<p>No products match your search.</p>") +
      '</div></section><aside class="paper basket" id="shopping-basket" tabindex="-1"><h2>Your list</h2>' +
      (lines.length
        ? lines
            .map(
              (i) =>
                "<p>" +
                cart[i.id] +
                " × " +
                h(i.name) +
                (voiceQuantities.has(i.id)
                  ? " <small>(" + h(voiceQuantities.get(i.id)) + ")</small>"
                  : "") +
                " <b>" +
                cash(cart[i.id] * i.price) +
                "</b></p>",
            )
            .join("")
        : "<p>Add products to get started.</p>") +
      '<div class="bar bill"><b>Total</b><strong>' +
      cash(total) +
      '</strong></div><button class="primary" data-action="checkout" ' +
      (lines.length ? "" : "disabled") +
      ">Get test QR</button>" +
      (lines.length
        ? '<div class="basket-tools"><button data-action="download-list">Download list</button><button data-action="read-cart">Listen to list</button></div>'
        : "") +
      "</aside></div>",
  );
}
const draw = () => (shopId ? buyer() : owner());
function modal(html) {
  const d = ctx.querySelector("dialog");
  d.innerHTML =
    '<button class="close" data-action="close" aria-label="Close">×</button>' +
    html;
  if (!d.open) d.showModal();
}
async function refresh() {
  store = await call(
    shopId ? "public?shop=" + encodeURIComponent(shopId) : "init",
    shopId ? undefined : {},
  );
  if (shopId) restoreDraft();
  draw();
}
function edit(id) {
  const i = store.items.find((x) => x.id === id) || {
    name: "",
    category: "",
    unit: "",
    stock: 0,
    price: 0,
    reorder: 8,
    active: true,
  };
  modal(
    "<h2>" +
      (id ? "Edit stock" : "Add a product") +
      '</h2><form class="fields" id="stock-edit" data-id="' +
      h(id || "") +
      '">' +
      [
        ["name", "Product name", i.name],
        ["category", "Category", i.category],
        ["unit", "Pack or unit", i.unit],
        ["price", "Price in ₹", id ? (i.price / 100).toFixed(2) : ""],
        ["stock", "Stock count", i.stock],
        ["reorder", "Reorder at", i.reorder],
      ]
        .map(
          ([k, label, value]) =>
            "<label>" +
            label +
            '<input required name="' +
            k +
            '" value="' +
            h(value) +
            '" ' +
            (["price", "stock", "reorder"].includes(k)
              ? 'type="number" min="' +
                (k === "price" ? "0.01" : "0") +
                '" step="' +
                (k === "price" ? "0.01" : "1") +
                '"'
              : 'maxlength="75"') +
            "></label>",
        )
        .join("") +
      '<label class="check"><input type="checkbox" name="active" ' +
      (i.active ? "checked" : "") +
      '> Show on storefront</label><button class="primary">Save product</button><p role="status" class="dialog-status"></p></form>',
  );
}
function readAloud(container, text, lang = "en", onDone) {
  return startReadback(container, {
    text: briefSpeech(text),
    lang,
    shop: store.id,
    cloud: store.sarvamBackup,
    onDone,
  });
}
const scanModal = () =>
  modal(
    '<h2>Import a shopping list</h2><p>Upload a QR image or a photo, or paste a list. Use one product per line, for example “Rice x 2”. Review the matches before checkout.</p><form id="scan" class="fields"><label>QR image, photo or text file<input id="scan-file" type="file" accept="image/*,.txt,text/plain"></label><label>Shopping list<textarea name="list" rows="5" placeholder="Rice x 2&#10;Sugar x 1"></textarea></label><button class="primary">Match products</button><p role="status" class="dialog-status"></p></form>',
  );
function parseList(value) {
  const matched = {},
    unknown = [];
  for (const line of value
    .split(/[\n;]+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 100)) {
    const prefix = line.match(/^(\d+)\s*[x×]?\s+(.+)$/i),
      suffix = line.match(/^(.+?)\s*[x×:]\s*(\d+)$/i);
    const description = (prefix?.[2] || suffix?.[1] || line)
      .trim()
      .toLowerCase();
    const pack = description.match(/^(.+?)\s*\[([^\]]+)\]$/);
    const label = pack?.[1].trim() || description;
    const choices = pack
      ? store.items.filter((i) => i.unit.toLowerCase() === pack[2].trim())
      : store.items;
    const hits = choices.filter((x) => catalogueNames(x).includes(normalize(label)));
    const candidates = hits.length
      ? hits
      : choices.filter((x) => x.name.toLowerCase().includes(label));
    const spoken = !candidates.length && !pack ? interpretLocally(line, choices) : null;
    const i = candidates.length === 1
      ? candidates[0]
      : choices.find((item) => item.id === spoken?.itemId);
    const qty = spoken ? spoken.qty : Number(prefix?.[1] || suffix?.[2] || 1);
    if (!i || spoken?.term || !Number.isInteger(qty) || qty < 1) {
      unknown.push(line);
      continue;
    }
    const next = (matched[i.id] || 0) + qty;
    if (next > Math.min(i.stock, maxQuantity)) {
      unknown.push(line);
      continue;
    }
    matched[i.id] = next;
  }
  return { matched, unknown };
}
function showReceipt(result) {
  order = null;
  cart = {};
  voiceQuantities.clear();
  saveDraft();
  draw();
  modal(
    '<h2>Shopping receipt</h2><p class="pill">Test sale · no money moved</p><p>' +
      h(result.shop) +
      " · " +
      h(result.date) +
      " · " +
      h(result.id.slice(0, 8)) +
      "</p><ul>" +
      result.items
        .map(
          (i) =>
            "<li>" +
            i.qty +
            " × " +
            h(i.name) +
            " · " +
            cash(i.qty * i.price) +
            "</li>",
        )
        .join("") +
      "</ul><h3>" +
      cash(result.total) +
      '</h3><button class="primary" data-action="receipt-download">Download list</button>',
  );
  ctx.querySelector("[data-action=receipt-download]").onclick = () => {
    const file = new Blob(
      [
        result.shop +
          " · Test receipt\n" +
          result.date +
          "\n" +
          result.items
            .map(
              (i) =>
                i.qty +
                " × " +
                i.name +
                " (" +
                i.unit +
                ") · " +
                cash(i.price * i.qty),
            )
            .join("\n") +
          "\nTotal: " +
          cash(result.total) +
          "\nNo money moved.",
      ],
      { type: "text/plain" },
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = "shopping-" + result.id.slice(0, 8) + ".txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
}
async function checkoutCall(endpoint, payload) {
  try {
    return await call(endpoint, payload);
  } catch (error) {
    if (error.status !== 409) throw error;
    const updated = await call(
      "public?shop=" + encodeURIComponent(shopId),
    ).catch(() => null);
    if (updated) {
      if (ctx.querySelector("dialog")?.open)
        ctx.querySelector("dialog").close();
      store = updated;
      cart = {};
      voiceQuantities.clear();
      restoreDraft();
      saveDraft();
      order = null;
      buyer();
      ctx.querySelector(".list-builder")?.scrollIntoView({ block: "start" });
      throw Error(
        error.message + " Review the refreshed list and request a new test QR.",
      );
    }
    throw error;
  }
}
async function action(k) {
  if (k === "tour") return startTour();
  if (k === "browse") {
    const input = ctx.querySelector("#search");
    input.focus({ preventScroll: true });
    ctx.querySelector("#browse-stock").scrollIntoView({ block: "start" });
    return;
  }
  if (k === "download-list") {
    const lines = basketItems().map(
      (i) => i.name + " [" + i.unit + "] x " + cart[i.id],
    );
    downloadText("shopping-list.txt", lines.join("\n") + "\n");
    return;
  }
  if (k === "jump-basket") {
    const basket = ctx.querySelector("#shopping-basket");
    basket.focus({ preventScroll: true });
    basket.scrollIntoView({
      block: "start",
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
    return;
  }
  if (k === "customer-intro") {
    modal(
      '<h2>How to shop</h2><ol class="shop-steps"><li><strong>Build your list</strong><p>Use Create your shopping list to speak, scan, paste, or pick products.</p></li><li><strong>Check your quantities</strong><p>Open Your list to review products and prices before checkout.</p></li><li><strong>Try the payment preview</strong><p>Get a test QR and confirm the test payment to receive your list and receipt.</p></li></ol><button class="primary" data-action="close">Start shopping</button>',
    );
    return;
  }
  if (k === "voice") {
    modal("");
    const d = ctx.querySelector("dialog");
    shoppingVoice(d, store, call, (rows) => {
      const next = { ...cart };
      for (const { item, qty } of rows) {
        const count = (next[item.id] || 0) + qty;
        if (count > Math.min(item.stock, maxQuantity))
          return (
            "Only " +
            Math.min(item.stock, maxQuantity) +
            " shop units of " +
            item.name +
            " are available. Review the list."
          );
        next[item.id] = count;
      }
      if (Object.values(next).filter(Boolean).length > 75)
        return "A shopping list can contain up to 75 products.";
      for (const { item, qty, spoken } of rows) {
        if (spoken.meaning && next[item.id] === qty)
          voiceQuantities.set(item.id, spoken.count + " × " + spoken.meaning);
        else voiceQuantities.delete(item.id);
      }
      cart = next;
      saveDraft();
      d.close();
      buyer();
      status(
        rows.length === 1
          ? "Added " +
              rows[0].qty +
              " × " +
              rows[0].item.name +
              " to your list."
          : "Added " + rows.length + " lines to your list in spoken order.",
      );
    });
    return;
  }
  if (k === "copy") {
    await navigator.clipboard.writeText(link());
    status("Shop link copied.");
    return;
  }
  if (k === "add") return edit();
  if (k === "close") {
    ctx.querySelector("dialog").close();
    return;
  }
  if (k === "scan") return scanModal();
  if (k === "read-sales") {
    const r = report || store.report;
    const leaders = r.products
      .slice(0, 5)
      .map((p) => p.name + ", " + p.units + " units")
      .join(". ");
    const low = r.low
      .slice(0, 5)
      .map((p) => p.name + ", " + p.stock + " remaining")
      .join(". ");
    readAloud(
      ctx.querySelector("#dates").closest("section"),
      "Test sales from " +
        r.from +
        " through " +
        r.to +
        ". " +
        r.orders +
        " receipts, " +
        r.units +
        " units, total " +
        (r.total / 100).toFixed(2) +
        " rupees. " +
        (leaders
          ? "Highest demand. " + leaders + ". "
          : "There are no sales in this date range. ") +
        (low
          ? "Restock watch. " + low
          : "All listed items are above their reorder thresholds."),
    );
    return;
  }
  if (k === "read-cart") {
    readAloud(
      ctx.querySelector(".basket"),
      basketItems()
        .map((i) => cart[i.id] + " " + i.name)
        .join(". ") || "Your list is empty.",
      ["en", "hi", "mr"].includes(
        localStorage.getItem("shopping-speech-language:" + store.id),
      )
        ? localStorage.getItem("shopping-speech-language:" + store.id)
        : "en",
    );
    return;
  }
  if (k === "checkout") {
    order = await checkoutCall("checkout", {
      shop: shopId,
      items: Object.entries(cart)
        .filter(([, qty]) => qty > 0)
        .map(([id, qty]) => ({ id, qty })),
    });
    modal(
      '<h2>Test payment</h2><p class="pill">TEST QR · no money moves</p><img class="qr" alt="Test checkout QR code" src="' +
        order.qr +
        '"><h3>' +
        cash(order.total) +
        '</h3><p>Simulate a successful payment to generate your shopping receipt and update stock.</p><button class="primary" data-action="confirm">Confirm test payment</button><p role="status" class="dialog-status"></p>',
    );
    return;
  }
  if (k === "confirm" && order) {
    const result = await checkoutCall("confirm", {
      shop: shopId,
      code: order.code,
    });
    try {
      store = await call("public?shop=" + encodeURIComponent(shopId));
    } catch {}
    showReceipt(result);
    return;
  }
  if (k === "market-tips") {
    stopReadback();
    const feedback = ctx.querySelector("#news-state"),
      lang = ctx.querySelector("#news-lang").value;
    feedback.textContent = "Checking the latest reports and your stock…";
    const advice = await call("market-tips?lang=" + lang);
    if (!feedback.isConnected) return;
    if (!advice.text) {
      feedback.textContent = advice.unavailable || "Shop tips are unavailable.";
      return;
    }
    feedback.textContent =
      "AI suggestions based on " +
      advice.sources.join(", ") +
      ". Check local rates and stock before ordering.";
    readAloud(ctx.querySelector(".audio"), advice.text, lang);
    return;
  }
  if (k === "listen") {
    if (speaking) {
      stopReadback();
      speaking = false;
      ctx.querySelector("[data-action=listen]").textContent =
        "Play market briefing";
      return;
    }
    const feedback = ctx.querySelector("#news-state"),
      lang = ctx.querySelector("#news-lang").value;
    feedback.textContent = "Preparing the market briefing…";
    news = await call("market?lang=" + lang);
    if (!feedback.isConnected) return;
    if (!news.articles.length) {
      feedback.textContent =
        "Recent market news is unavailable. Try again shortly.";
      return;
    }
    const audioLang = lang !== "en" && !news.translated ? "en" : lang;
    const segments = [
      new Intl.DateTimeFormat(audioLang + "-IN", {
        dateStyle: "long",
        timeZone: "Asia/Kolkata",
      }).format(new Date()),
    ];
    for (const article of news.articles.slice(0, 7)) {
      const sentence = article.source + ". " + article.title;
      if (segments.join(". ").length + sentence.length + 3 > 1200) break;
      segments.push(sentence);
    }
    if (segments.length === 1)
      segments.push(
        briefSpeech(
          news.articles[0].source + ". " + news.articles[0].title,
          1000,
        ),
      );
    const button = ctx.querySelector("[data-action=listen]");
    speaking = true;
    button.textContent = "Stop audio";
    feedback.textContent =
      audioLang !== lang
        ? "Translation is unavailable. Playing the English briefing."
        : news.stale
          ? "Last available market briefing."
          : Math.min(segments.length - 1, 7) + " market headlines.";
    readAloud(
      ctx.querySelector(".audio"),
      segments.join(". ") + ".",
      audioLang,
      () => {
        speaking = false;
        if (button.isConnected) button.textContent = "Play market briefing";
      },
    );
    return;
  }
}
async function run(el, fn) {
  if (pending) return;
  pending = true;
  el.disabled = true;
  try {
    await fn();
  } catch (e) {
    const d = ctx.querySelector("dialog[open] .dialog-status");
    if (d) d.textContent = e.message;
    else status(e.message);
  } finally {
    pending = false;
    el.disabled = false;
  }
}
ctx.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.tab) {
    stopReadback();
    speaking = false;
    tab = b.dataset.tab;
    const selected = tab;
    if (selected === "sales") report = null;
    draw();
    ctx
      .querySelector('[data-tab="' + selected + '"]')
      ?.focus({ preventScroll: true });
    if (selected === "stock" || selected === "sales") {
      void call("init", {})
        .then((updated) => {
          if (
            tab !== selected ||
            !ctx.querySelector(".section-nav") ||
            pending ||
            ctx.querySelector("dialog[open]") ||
            document.activeElement?.closest("#dates") ||
            updated.version < store.version
          )
            return;
          store = updated;
          if (selected === "sales" && report) return;
          const focused = document.activeElement?.dataset.tab === selected;
          draw();
          if (focused)
            ctx
              .querySelector('[data-tab="' + selected + '"]')
              ?.focus({ preventScroll: true });
        })
        .catch((error) => status(error.message));
    }
    return;
  }
  if (b.dataset.item) return edit(b.dataset.item);
  if (b.dataset.change) {
    const i = store.items.find((x) => x.id === b.dataset.id),
      n = Math.max(
        0,
        Math.min(
          i.stock,
          maxQuantity,
          (cart[i.id] || 0) + Number(b.dataset.change),
        ),
      );
    cart[i.id] = n;
    voiceQuantities.delete(i.id);
    saveDraft();
    buyer();
    ctx
      .querySelector(
        '[data-change="' + b.dataset.change + '"][data-id="' + i.id + '"]',
      )
      ?.focus();
    return;
  }
  if (b.dataset.action && b.dataset.action !== "receipt-download")
    void run(b, () => action(b.dataset.action));
});
ctx.addEventListener("input", (e) => {
  if (e.target.id === "search") {
    query = e.target.value;
    const pos = e.target.selectionStart;
    buyer();
    const input = ctx.querySelector("#search");
    input.focus();
    try {
      input.setSelectionRange(pos, pos);
    } catch {}
  }
});
ctx.addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target,
    data = Object.fromEntries(new FormData(f)),
    b = f.querySelector("button:not([type]),button[type=submit]");
  if (!b) return;
  void run(b, async () => {
    if (f.id === "stock-edit" || f.id === "settings") {
      const payload =
        f.id === "settings"
          ? { type: "settings", ...data }
          : {
              type: "item",
              item: {
                ...data,
                id: f.dataset.id,
                price: Math.round(Number(data.price) * 100),
                stock: Number(data.stock),
                reorder: Number(data.reorder),
                active: data.active === "on",
              },
            };
      try {
        store = await call("edit", { ...payload, version: store.version });
      } catch (error) {
        if (error.status === 409) {
          const latest = await call("init", {}).catch(() => null);
          if (latest) {
            store = latest;
            const item = latest.items.find((i) => i.id === payload.item?.id);
            throw Error(
              "Stock changed while you were editing. " +
                (item ? "Current stock is " + item.stock + ". " : "") +
                "Review your edits and save again.",
            );
          }
        }
        throw error;
      }
      draw();
      status("Saved.");
      return;
    }
    if (f.id === "dates") {
      report = await call("report?" + new URLSearchParams(data));
      draw();
      return;
    }
    if (f.id === "scan") {
      const { matched, unknown } = parseList(data.list || "");
      if (!Object.keys(matched).length)
        throw Error(
          "No products matched. Check names and stock, then try again.",
        );
      cart = { ...cart, ...matched };
      for (const id of Object.keys(matched)) voiceQuantities.delete(id);
      saveDraft();
      ctx.querySelector("dialog").close();
      buyer();
      status(
        "Review the imported quantities." +
          (unknown.length
            ? " Unmatched or unavailable: " + unknown.join(", ")
            : ""),
      );
    }
  });
});
ctx.addEventListener("change", (e) => {
  if (e.target.id !== "scan-file" || !e.target.files[0]) return;
  const f = e.target.form,
    file = e.target.files[0],
    message = f.querySelector(".dialog-status");
  void (async () => {
    try {
      if (file.size > 8_000_000) throw Error("Choose a file under 8 MB.");
      if (file.type === "text/plain" || file.name.endsWith(".txt")) {
        f.elements.list.value = await file.text();
        message.textContent = "Review the imported text.";
        return;
      }
      const bmp = await createImageBitmap(file),
        canvas = document.createElement("canvas"),
        scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
      canvas.width = Math.round(bmp.width * scale);
      canvas.height = Math.round(bmp.height * scale);
      const c = canvas.getContext("2d");
      c.drawImage(bmp, 0, 0, canvas.width, canvas.height);
      bmp.close();
      const image = c.getImageData(0, 0, canvas.width, canvas.height),
        qr = window.jsQR?.(image.data, image.width, image.height);
      if (qr) {
        f.elements.list.value = qr.data;
        message.textContent = "QR read. Review the list text.";
        return;
      }
      message.textContent = "Reading your photo…";
      const { readPhoto } = await import("/list-photo.js");
      f.elements.list.value = await readPhoto(canvas);
      message.textContent = "Check the scanned text before matching.";
    } catch (error) {
      message.textContent =
        error.message || "Could not scan. Paste the list instead.";
    }
  })();
});
function openCounter() {
  return refresh().catch((e) => {
    ctx.innerHTML = shell(
      "Shop counter",
      "<h1>Could not open the shop</h1><p>" + h(e.message) + "</p>",
    );
  });
}
function startTour() {
  stopReadback();
  speaking = false;
  showTour(ctx, (page) => {
    tab = page;
    void openCounter();
  });
}
if (demoMode && !new URLSearchParams(location.search).has("setup")) {
  tab = "sales";
  void openCounter();
} else if (
  !shopId &&
  (!hasSeenTour() || new URLSearchParams(location.search).has("setup"))
)
  startTour();
else void openCounter();
if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js").catch(() => {});
