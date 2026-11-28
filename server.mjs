import http from "node:http";
import { DatabaseSync } from "node:sqlite";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const store = process.env.DATA_DIR || path.join(root, ".data");
mkdirSync(store, { recursive: true });
const db = new DatabaseSync(path.join(store, "vyapar.sqlite"));
db.exec(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS shops (id TEXT PRIMARY KEY, state TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS tokens (hash TEXT PRIMARY KEY, shop TEXT, scope TEXT);
CREATE TABLE IF NOT EXISTS invites (hash TEXT PRIMARY KEY, shop TEXT, expires INTEGER);
CREATE TABLE IF NOT EXISTS receipts (shop TEXT, key TEXT, hash TEXT, PRIMARY KEY(shop,key));`);

const catalog = [
  ["good-day", "Britannia Good Day", "Butter biscuits · ₹10 pack"],
  ["parle-g", "Parle-G", "Glucose biscuits · ₹5 pack"],
  ["tata-tea", "Tata Tea Premium", "250 g pouch"],
  ["tata-salt", "Tata Salt", "1 kg pouch"],
  ["maggi", "Maggi Masala", "70 g packet"],
  ["aashirvaad", "Aashirvaad Atta", "5 kg bag"],
].map(([id, name, pack]) => ({ id, name, pack, unit: "carton" }));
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
function tokenFor(shop, scope) {
  const token = secret();
  db.prepare("INSERT INTO tokens VALUES(?,?,?)").run(hash(token), shop, scope);
  return token;
}
function view(s, role) {
  const result = { ...s, catalog };
  if (role === "supplier")
    return {
      ...result,
      memory: {},
      draft: [],
      bidHistory: (s.bidHistory || []).filter((b) => b.supplier === persona),
      bids: s.bids.filter((b) => b.supplier === persona),
      orders: s.orders.filter((o) => o.supplier === persona),
    };
  return result;
}
function act(s, a, role) {
  if (a.type === "bid")
    check(role === "supplier", "Switch to the supplier demo.", 403);
  else check(role === "retailer", "Switch to the retailer demo.", 403);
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
      const prior = s.bids.find((b) => b.supplier === persona);
      const bid = {
        id: prior?.id || shortId("BID"),
        supplier: persona,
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
        demo: true,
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
function atomic(fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const value = fn();
    db.exec("COMMIT");
    return value;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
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
        cloudProviders: [],
      });
    if (req.method === "GET" && url.pathname === "/health")
      return json(200, { status: "ok" });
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
    const a = post ? await body(req) : {};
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
        atomic(() => {
          db.prepare("INSERT INTO shops VALUES(?,?)").run(
            id,
            JSON.stringify(s),
          );
          return { token: tokenFor(id, "demo"), state: view(s, "retailer") };
        }),
      );
    }
    if (post && url.pathname === "/api/join")
      return json(
        200,
        atomic(() => {
          const key = hash(String(a.invite || "")),
            i = db
              .prepare("SELECT * FROM invites WHERE hash=? AND expires>?")
              .get(key, Date.now());
          check(i, "This invitation has expired or was already used.", 403);
          db.prepare("DELETE FROM invites WHERE hash=?").run(key);
          return {
            token: tokenFor(i.shop, "retailer"),
            state: view(
              JSON.parse(
                db.prepare("SELECT state FROM shops WHERE id=?").get(i.shop)
                  .state,
              ),
              "retailer",
            ),
          };
        }),
      );
    const actor = db
      .prepare("SELECT * FROM tokens WHERE hash=?")
      .get(hash((req.headers.authorization || "").replace(/^Bearer /, "")));
    check(actor, "Open your demo workspace first.", 401);
    const role = req.headers["x-role"] || "retailer";
    check(
      ["retailer", "supplier"].includes(role) &&
        (actor.scope === "demo" || actor.scope === role),
      "This device has retailer access only.",
      403,
    );
    if (post && url.pathname === "/api/invite") {
      check(role === "retailer", "Use the retailer workspace.", 403);
      const invite = secret();
      db.prepare("INSERT INTO invites VALUES(?,?,?)").run(
        hash(invite),
        actor.shop,
        Date.now() + 300000,
      );
      return json(201, { invite, expiresIn: 300 });
    }
    const outcome = atomic(() => {
      const s = JSON.parse(
        db.prepare("SELECT state FROM shops WHERE id=?").get(actor.shop).state,
      );
      if (post && url.pathname === "/api/action") {
        const key = a.actionId || req.headers["idempotency-key"];
        const digest = hash(JSON.stringify([role, a]));
        if (key) {
          check(
            typeof key === "string" && key.length <= 128,
            "Invalid action ID.",
          );
          const old = db
            .prepare("SELECT hash FROM receipts WHERE shop=? AND key=?")
            .get(actor.shop, key);
          if (old) {
            check(old.hash === digest, "Action ID reused.", 409);
            return view(s, role);
          }
        }
        check(
          a.version === s.version,
          "Workspace changed. Refresh and review before trying again.",
          409,
        );
        act(s, a, role);
        db.prepare("UPDATE shops SET state=? WHERE id=?").run(
          JSON.stringify(s),
          actor.shop,
        );
        if (key)
          db.prepare("INSERT INTO receipts VALUES(?,?,?)").run(
            actor.shop,
            key,
            digest,
          );
      } else
        check(
          req.method === "GET" && url.pathname === "/api/state",
          "Unknown endpoint.",
          404,
        );
      return view(s, role);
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
