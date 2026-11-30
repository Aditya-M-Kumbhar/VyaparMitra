import { shopApi } from "./shop-api.mjs";
import { setupAccounts } from "./accounts.mjs";
import http from "node:http";
import { mongoStore, sqliteStore } from "./database.mjs";
import { speechProviders } from "./speech.mjs";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const store = process.env.DATA_DIR || path.join(root, ".data");
const uri = process.env.MONGODB_URI?.trim();
if (!uri && process.env.REQUIRE_MONGODB === "1")
  throw Error("Set MONGODB_URI for this deployment.");
if (!uri) mkdirSync(store, { recursive: true });
const db = uri
  ? await mongoStore(uri)
  : sqliteStore(path.join(store, "vyapar.sqlite"));

const catalog = [
  ["good-day", "Britannia Good Day", "Butter biscuits · ₹10 pack"],
  ["parle-g", "Parle-G", "Glucose biscuits · ₹5 pack"],
  ["tata-tea", "Tata Tea Premium", "250 g pouch"],
  ["tata-salt", "Tata Salt", "1 kg pouch"],
  ["maggi", "Maggi Masala", "70 g packet"],
  ["aashirvaad", "Aashirvaad Atta", "5 kg bag"],
  ["sugar", "Sugar", "1 kg bag", "1 kg"],
].map(([id, name, pack, unit = "carton"]) => ({ id, name, pack, unit }));
const persona = "Sahyadri Wholesale";
const hash = (text) => createHash("sha256").update(text).digest("hex");
const secret = () => randomBytes(32).toString("base64url");
const iso = () => new Date().toISOString();
const shortId = (prefix) =>
  prefix + "-" + randomUUID().slice(0, 8).toUpperCase();
function check(ok, message, status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status });
}
function time(value) {
  return typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}
async function tokenFor(shop, scope) {
  const token = secret();
  await db.insert("tokens", { hash: hash(token), shop, scope });
  return token;
}
function view(s, role, supplierId = persona) {
  const result = { ...s, catalog };
  if (role === "supplier")
    return {
      ...result,
      memory: {},
      draft: [],
      bidHistory: (s.bidHistory || []).filter(
        (b) => (b.supplierId || b.supplier) === supplierId,
      ),
      bids: s.bids.filter((b) => (b.supplierId || b.supplier) === supplierId),
      orders: s.orders.filter(
        (o) => (o.supplierId || o.supplier) === supplierId,
      ),
    };
  return result;
}
function act(s, a, role, supplierId = persona, supplier = persona) {
  if (a.type === "bid")
    check(
      role === "supplier",
      "A supplier account is required to send a quote.",
      403,
    );
  else
    check(
      role === "retailer",
      "A retailer account is required for this action.",
      403,
    );
  const validProduct = catalog.some((p) => p.id === a.productId);
  const open = s.request?.status === "open";
  switch (a.type) {
    case "setLine": {
      check(
        validProduct && Number.isInteger(a.qty) && a.qty >= 0 && a.qty <= 9999,
        "Choose a catalogue item and a whole quantity up to 9999.",
      );
      const line = s.draft.find((l) => l.productId === a.productId);
      if (!a.qty) s.draft = s.draft.filter((l) => l.productId !== a.productId);
      else if (line) line.qty = a.qty;
      else s.draft.push({ productId: a.productId, qty: a.qty });
      break;
    }
    case "addVoiceLines": {
      check(
        Array.isArray(a.lines) && a.lines.length > 0 && a.lines.length <= 30,
        "Review the stock list.",
      );
      const draft = new Map(s.draft.map((line) => [line.productId, line.qty]));
      const memory = { ...s.memory };
      for (const line of a.lines) {
        const id = line?.productId,
          qty = line?.qty;
        check(
          catalog.some((item) => item.id === id) &&
            Number.isInteger(qty) &&
            qty > 0 &&
            qty <= 999,
          "Review the product and quantity.",
        );
        const total = (draft.get(id) || 0) + qty;
        check(total <= 9999, "Stock list quantity exceeds 9999.");
        draft.set(id, total);
        if (line.nickname) {
          const nickname =
            typeof line.nickname === "string"
              ? line.nickname.normalize("NFKC").trim().toLowerCase()
              : "";
          check(
            nickname.length >= 2 &&
              nickname.length <= 40 &&
              !Object.hasOwn(Object.prototype, nickname) &&
              (!memory[nickname] || memory[nickname] === id),
            "Review the shop nickname.",
          );
          memory[nickname] = id;
        }
      }
      s.draft = [...draft].map(([productId, qty]) => ({ productId, qty }));
      s.memory = memory;
      break;
    }
    case "remember":
    case "forget": {
      const n = String(a.nickname || "")
        .normalize("NFKC")
        .trim()
        .toLowerCase();
      check(
        n.length > 0 && n.length <= 80 && !Object.hasOwn(Object.prototype, n),
        "Enter a valid nickname.",
      );
      if (a.type === "forget") delete s.memory[n];
      else {
        check(validProduct, "Unknown product.");
        s.memory[n] = a.productId;
      }
      break;
    }
    case "request":
      check(
        !open && s.draft.length && time(a.deadline),
        "Review the draft and delivery deadline. Close the current request first.",
      );
      s.request = {
        id: shortId("RFQ"),
        status: "open",
        lines: s.draft,
        deadline: a.deadline,
        createdAt: iso(),
        deliveryDate: new Date(Date.now() + 86400000 + 19800000)
          .toISOString()
          .slice(0, 10),
      };
      s.bids = [];
      s.bidHistory = [];
      s.draft = [];
      break;
    case "deadline":
      check(
        open && time(a.deadline),
        "Choose a valid deadline for an open request.",
      );
      s.request.deadline = a.deadline;
      break;
    case "samples": {
      check(s.demo, "Sample quotes belong to demo workspaces.", 403);
      check(open, "Open a request before loading sample quotes.");
      check(
        s.request.lines.length === 1 && s.request.lines[0].qty === 3,
        "Sample offers demonstrate a single line of three cartons.",
      );
      const product = s.request.lines[0].productId;
      for (const [supplier, qty, totalPaise, arrival] of [
        ["Market Road Traders", 3, 490000, "08:30"],
        ["Deccan Distributors", 3, 480000, "14:00"],
        ["Shree Provision Co.", 2, 330000, "08:00"],
      ]) {
        if (!s.bids.some((b) => b.supplier === supplier))
          s.bids.push({
            id: shortId("BID"),
            supplier,
            revision: 1,
            coverage: { [product]: qty },
            totalPaise,
            arrival,
            validUntil: new Date(Date.now() + 3600000).toISOString(),
            sample: true,
            currency: "INR",
          });
      }
      break;
    }
    case "bid": {
      check(
        open && a.coverage && typeof a.coverage === "object",
        "Review requested quantities.",
      );
      const lines = s.request.lines;
      check(
        Object.keys(a.coverage).length === lines.length &&
          lines.every(
            (l) =>
              Object.hasOwn(a.coverage, l.productId) &&
              Number.isInteger(a.coverage[l.productId]) &&
              a.coverage[l.productId] >= 0 &&
              a.coverage[l.productId] <= l.qty,
          ) &&
          Object.values(a.coverage).some((q) => q > 0),
        "Enter available cartons for each requested item.",
      );
      check(
        Number.isSafeInteger(a.totalPaise) &&
          a.totalPaise > 0 &&
          time(a.arrival) &&
          Date.parse(a.validUntil) > Date.now(),
        "Check delivered total, arrival and expiry.",
      );
      const prior = s.bids.find(
        (b) => (b.supplierId || b.supplier) === supplierId,
      );
      const bid = {
        id: prior?.id || shortId("BID"),
        supplier,
        supplierId,
        revision: (prior?.revision || 0) + 1,
        coverage: a.coverage,
        totalPaise: a.totalPaise,
        arrival: a.arrival,
        validUntil: new Date(a.validUntil).toISOString(),
        currency: "INR",
        sample: false,
      };
      if (prior) {
        s.bidHistory ??= [];
        s.bidHistory.push(prior);
      }
      s.bids = s.bids.filter((b) => b !== prior).concat(bid);
      break;
    }
    case "accept": {
      const b = s.bids.find(
        (b) => b.id === a.bidId && b.revision === a.revision,
      );
      check(
        open && b && Date.parse(b.validUntil) > Date.now(),
        "This offer is closed, expired or revised. Review current quotes.",
        409,
      );
      s.orders.unshift({
        ...b,
        id: shortId("ORD"),
        bidId: b.id,
        requestId: s.request.id,
        demo: s.demo,
        acceptedAt: iso(),
        deliveryDate: s.request.deliveryDate,
        lines: s.request.lines.map((l) => ({
          ...catalog.find((p) => p.id === l.productId),
          productId: l.productId,
          qty: b.coverage[l.productId],
          requestedQty: l.qty,
        })),
      });
      s.request.status = "closed";
      break;
    }
    default:
      check(false, "Unknown action.");
  }
  s.version++;
}
async function body(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    check(size <= 16384, "Request too large.", 413);
    chunks.push(chunk);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString() || "{}");
    check(
      value && typeof value === "object" && !Array.isArray(value),
      "Expected an object.",
    );
    return value;
  } catch {
    check(false, "Expected a JSON object.");
  }
}
const accounts = setupAccounts(db);
const server = http.createServer(async (req, res) => {
  const json = (status, value) => {
    res.writeHead(status, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    });
    res.end(JSON.stringify(value));
  };
  try {
    const url = new URL(req.url, "http://localhost");
    if (req.method === "GET" && url.pathname === "/api/capabilities")
      return json(200, {
        mode: "demo",
        languages: ["en-IN", "hi-IN", "mr-IN"],
        speechInput: "browser-when-supported",
        speechOutput: "browser-when-supported",
        speechProviders: speechProviders(),
        languageReview: Boolean(
          process.env.AZURE_LANGUAGE_KEY && process.env.AZURE_LANGUAGE_ENDPOINT,
        ),
      });
    if (req.method === "GET" && url.pathname === "/health")
      return json(200, { status: "ok", storage: db.kind });
    if (!url.pathname.startsWith("/api/")) {
      check(["GET", "HEAD"].includes(req.method), "Unsupported method.", 405);
      const base = path.resolve(root, "public");
      let file = path.resolve(
        base,
        "." +
          decodeURIComponent(
            url.pathname === "/" ? "/index.html" : url.pathname,
          ),
      );
      check(file.startsWith(base + path.sep), "Missing file.", 404);
      if (
        !path.extname(file) &&
        (req.headers.accept || "").includes("text/html")
      )
        file = path.join(base, "index.html");
      let bytes;
      try {
        check(statSync(file).isFile(), "Missing file.", 404);
        bytes = readFileSync(file);
      } catch {
        check(false, "Missing file.", 404);
      }
      const types = {
        ".html": "text/html; charset=utf-8",
        ".js": "text/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".webmanifest": "application/manifest+json",
        ".json": "application/json",
        ".svg": "image/svg+xml",
        ".png": "image/png",
        ".webp": "image/webp",
        ".woff2": "font/woff2",
        ".jpg": "image/jpeg",
      };
      res.writeHead(200, {
        "Content-Type": types[path.extname(file)] || "application/octet-stream",
        "X-Content-Type-Options": "nosniff",
      });
      res.end(req.method === "HEAD" ? undefined : bytes);
      return;
    }
    const post = req.method === "POST";
    if (post && req.headers.origin) {
      let host;
      try {
        host = new URL(req.headers.origin).host;
      } catch {}
      check(
        host === req.headers.host,
        "Cross-origin actions are unavailable.",
        403,
      );
    }
    if (post && url.pathname === "/api/guide") {
      const { serveCounterGuide } = await import("./counter-guide.mjs");
      return await serveCounterGuide(req, res);
    }
    if (
      post &&
      ["/api/transcribe", "/api/restock-voice"].includes(url.pathname)
    ) {
      const bearer =
        req.headers.authorization?.match(/^Bearer ([\w-]{43})$/)?.[1];
      const actor = bearer
        ? await db.one("tokens", { hash: hash(bearer) })
        : null;
      const account = await accounts.current(req);
      const allowedDemo = ["demo", "retailer"].includes(actor?.scope);
      if (url.pathname === "/api/transcribe") {
        check(
          account || allowedDemo,
          "Open a workspace before recording.",
          401,
        );
        const { serveTranscription } = await import("./counter-guide.mjs");
        return await serveTranscription(
          req,
          res,
          allowedDemo ? "sarvam" : undefined,
          allowedDemo ? actor.shop : undefined,
        );
      }
      check(
        account?.role === "retailer" || allowedDemo,
        "Open a retailer workspace first.",
        403,
      );
      const data = await body(req),
        text =
          typeof data.text === "string" ? data.text.trim().slice(0, 2000) : "";
      check(
        text && ["en", "hi", "mr"].includes(data.lang),
        "Enter a stock list and choose its language.",
      );
      const { interpretShopping } = await import("./shopping-voice.mjs");
      return json(
        200,
        await interpretShopping(text, data.lang, catalog, data.aliases),
      );
    }
    if (post && url.pathname === "/api/synthesize") {
      const bearer =
        req.headers.authorization?.match(/^Bearer ([\w-]{43})$/)?.[1];
      const actor = bearer
        ? await db.one("tokens", { hash: hash(bearer) })
        : null;
      const account = await accounts.current(req);
      check(
        account || ["demo", "retailer"].includes(actor?.scope),
        "Open a workspace before using cloud speech.",
        401,
      );
      const { serveSynthesis } = await import("./counter-guide.mjs");
      return await serveSynthesis(req, res);
    }
    if (post && url.pathname === "/api/understand-language") {
      check(
        await accounts.current(req),
        "Sign in before language review.",
        401,
      );
      const { serveLanguage } = await import("./azure-language.mjs");
      return await serveLanguage(req, res);
    }
    if (post && url.pathname === "/api/shop/transcribe") {
      return await shopApi(
        "transcribe",
        req,
        res,
        db,
        {},
        url.searchParams,
        json,
      );
    }
    const a = post ? await body(req) : {};
    const endpoint = url.pathname.slice(5);
    if (endpoint.startsWith("shop/"))
      return await shopApi(
        endpoint.slice(5),
        req,
        res,
        db,
        a,
        url.searchParams,
        json,
      );
    if (
      (post &&
        ["signup", "login", "logout", "forgot", "reset", "verify"].includes(
          endpoint,
        )) ||
      (req.method === "GET" && ["me", "mail-settings"].includes(endpoint))
    )
      return json(200, await accounts.handle(endpoint, req, res, a));
    if (post && url.pathname === "/api/demo") {
      const id = randomUUID(),
        s = {
          version: 0,
          demo: true,
          timezone: "Asia/Kolkata",
          draft: [],
          memory: {},
          request: null,
          bids: [],
          orders: [],
        };
      return json(
        201,
        await db.atomic(async () => {
          await db.insert("shops", { id, state: s });
          return {
            token: await tokenFor(id, "demo"),
            state: view(s, "retailer"),
          };
        }),
      );
    }
    if (post && url.pathname === "/api/join")
      return json(
        200,
        await db.atomic(async () => {
          const key = hash(String(a.invite || ""));
          const invite = await db.one("invites", {
            hash: key,
            expires: { $gt: Date.now() },
          });
          check(
            invite,
            "This invitation has expired or was already used.",
            403,
          );
          await db.remove("invites", { hash: key });
          const { state } = await db.one("shops", { id: invite.shop });
          return {
            token: await tokenFor(invite.shop, "retailer"),
            state: view(state, "retailer"),
          };
        }),
      );
    const bearer = (req.headers.authorization || "").replace(/^Bearer\s*/, "");
    const account = bearer ? null : await accounts.current(req);
    let actor = account
      ? { shop: account.id, scope: account.role }
      : await db.one("tokens", { hash: hash(bearer) });
    check(actor, "Open your workspace first.", 401);
    const role = req.headers["x-role"] || account?.role || "retailer";
    check(
      ["retailer", "supplier"].includes(role) &&
        (actor.scope === "demo" || actor.scope === role),
      "This role is unavailable for this account.",
      403,
    );
    let rows = [];
    if (account?.role === "supplier") {
      rows = await accounts.eligible(account);
      const wanted = post ? a.requestId : url.searchParams.get("requestId");
      const selected = wanted
        ? rows.find(
            (r) =>
              r.state.request?.id === wanted &&
              (r.state.request.status === "open" ||
                r.state.bids.some((b) => b.supplierId === account.id)),
          )
        : rows.find((r) => r.state.request?.status === "open");
      check(
        !wanted || selected,
        "Request unavailable in your service zone.",
        404,
      );
      if (post && url.pathname === "/api/action")
        check(
          wanted && selected,
          "Choose the request before sending an offer.",
        );
      if (selected) actor = { ...actor, shop: selected.id };
    }
    function visible(s) {
      if (!account) return view(s, role);
      const result = { ...view(s, role, account.id), account };
      if (role === "supplier") {
        result.requests = rows
          .filter((r) => r.state.request?.status === "open")
          .map((r) => ({ ...r.state.request, retailer: r.name }));
        result.orders = rows
          .flatMap((r) =>
            r.state.orders.filter((o) => o.supplierId === account.id),
          )
          .sort((a, b) => b.acceptedAt.localeCompare(a.acceptedAt));
      }
      return result;
    }
    if (post && url.pathname === "/api/invite") {
      check(!account, "Sign in on your other device to use this account.", 403);
      check(role === "retailer", "Use the retailer workspace.", 403);
      const invite = secret();
      await db.insert("invites", {
        hash: hash(invite),
        shop: actor.shop,
        expires: Date.now() + 300000,
      });
      return json(201, { invite, expiresIn: 300 });
    }
    const outcome = await db.atomic(async () => {
      const { state: s } = await db.one("shops", { id: actor.shop });
      if (post && url.pathname === "/api/action") {
        const key = a.actionId || req.headers["idempotency-key"];
        const digest = hash(JSON.stringify([account?.id || role, a]));
        if (key) {
          check(
            typeof key === "string" && key.length <= 128,
            "Invalid action ID.",
          );
          const old = await db.one("receipts", { shop: actor.shop, key });
          if (old) {
            check(old.hash === digest, "Action ID reused.", 409);
            return visible(s);
          }
        }
        check(
          a.version === s.version,
          "Workspace changed. Refresh and review before trying again.",
          409,
        );
        act(s, a, role, account?.id, account?.name);
        await db.update("shops", { id: actor.shop }, { state: s });
        if (key)
          await db.insert("receipts", { shop: actor.shop, key, hash: digest });
      } else
        check(
          req.method === "GET" && url.pathname === "/api/state",
          "Unknown endpoint.",
          404,
        );
      return visible(s);
    });
    json(200, outcome);
  } catch (e) {
    json(e.status || 500, {
      error: e.status
        ? e.message
        : "The workspace could not be saved. Try again.",
    });
  }
});
server.listen(
  Number(process.env.PORT || 3000),
  process.env.HOST || "127.0.0.1",
  () => console.log("VyaparSathi listening on port " + server.address().port),
);
