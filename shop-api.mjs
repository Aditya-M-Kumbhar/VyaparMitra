import { interpretShopping } from "./shopping-voice.mjs";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import QRCode from "qrcode";
import { marketAdvice, marketNews, translateBriefing } from "./market-news.mjs";

const seed = [
  ["Rice", "Grains", "1 kg", 65, 80],
  ["Wheat flour", "Grains", "1 kg", 52, 60],
  ["Toor dal", "Pulses", "500 g", 86, 35],
  ["Cooking oil", "Essentials", "1 L", 145, 42],
  ["Sugar", "Essentials", "1 kg", 48, 54],
  ["Tea", "Beverages", "250 g", 120, 31],
  ["Good Day biscuits", "Snacks", "1 pack", 10, 96],
  ["Maggi noodles", "Snacks", "70 g", 15, 72],
  ["Iodised salt", "Essentials", "1 kg", 26, 45],
];
const secret = () => randomBytes(32).toString("base64url");
const hash = (value) => createHash("sha256").update(value).digest("hex");
const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
const check = (ok, message, status = 400) => {
  if (!ok) throw Object.assign(Error(message), { status });
};
const cookieName = (demo) => (demo ? "vs_inventory_demo" : "vs_inventory");
const cookie = (req, demo) =>
  req.headers.cookie
    ?.split(";")
    .map((x) => x.trim())
    .find((x) => x.startsWith(cookieName(demo) + "="))
    ?.slice(cookieName(demo).length + 1);
const integer = (n, min, max) =>
  Number.isSafeInteger(n) && n >= min && n <= max;
const clean = (s, max) => (typeof s === "string" ? s.trim().slice(0, max) : "");
const safeDate = (s) =>
  typeof s === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  new Date(s).toJSON()?.slice(0, 10) === s;
function publicShop(state) {
  return {
    sample: Boolean(state.sample),
    sarvamBackup: Boolean(process.env.SARVAM_API_KEY?.trim()),
    aiVoice: Boolean(process.env.GROQ_API_KEY?.trim()),
    id: state.id,
    name: state.name,
    items: state.items.filter((x) => x.active),
  };
}
async function report(state, from, to, db) {
  const rowsForShop = await db.all("shop_sales", {
    shop: "inventory:" + state.id,
    date: { $gte: from, $lte: to },
  });
  const sales = rowsForShop.map((row) => row.state);
  const rows = new Map();
  for (const s of sales)
    for (const i of s.items) {
      const row = rows.get(i.id) || {
        id: i.id,
        name: i.name,
        units: 0,
        total: 0,
      };
      row.units += i.qty;
      row.total += i.qty * i.price;
      rows.set(i.id, row);
    }
  const byDay = {};
  for (const s of sales) byDay[s.date] = (byDay[s.date] || 0) + s.total;
  return {
    from,
    to,
    orders: sales.length,
    total: sales.reduce((sum, x) => sum + x.total, 0),
    units: [...rows.values()].reduce((sum, x) => sum + x.units, 0),
    products: [...rows.values()].sort(
      (a, b) => b.units - a.units || b.total - a.total,
    ),
    byDay,
    low: state.items.filter((x) => x.active && x.stock <= x.reorder),
    testMode: true,
  };
}
export async function shopApi(endpoint, req, res, db, data, query, json) {
  const post = req.method === "POST";
  const demo = query.get("demo") === "1";
  if (endpoint === "transcribe" && post) {
    const id = query.get("shop");
    check(
      id &&
        /^[a-f0-9-]{36}$/.test(id) &&
        (await db.one("shops", { id: "inventory:" + id })),
      "Shop not found.",
      404,
    );
    check(
      process.env.SARVAM_API_KEY?.trim(),
      "Sarvam backup is unavailable.",
      503,
    );
    check(
      req.headers["content-type"]?.split(";")[0] === "audio/wav",
      "Expected WAV audio.",
      415,
    );
    check(
      ["en", "hi", "mr"].includes(req.headers["x-language"]),
      "Unsupported speech language.",
      400,
    );
    const { serveTranscription } = await import("./counter-guide.mjs");
    return await serveTranscription(req, res, "sarvam", id);
  }
  if (endpoint === "speak" && post) {
    const id = data.shop;
    check(
      typeof id === "string" &&
        /^[a-f0-9-]{36}$/.test(id) &&
        (await db.one("shops", { id: "inventory:" + id })),
      "Shop not found.",
      404,
    );
    check(
      process.env.SARVAM_API_KEY?.trim(),
      "Cloud read-aloud is unavailable.",
      503,
    );
    const { serveSynthesis } = await import("./counter-guide.mjs");
    return serveSynthesis(
      req,
      res,
      { provider: "sarvam", lang: data.lang, text: data.text },
      id,
    );
  }
  if (endpoint === "voice" && post) {
    const transcript = clean(data.text, 2000);
    check(
      transcript && ["en", "hi", "mr"].includes(data.lang),
      "Enter a short list instruction and choose its language.",
    );
    const shop =
      typeof data.shop === "string" &&
      (await db.one("shops", { id: "inventory:" + data.shop }));
    check(shop, "Shop not found.", 404);
    return json(
      200,
      await interpretShopping(
        transcript,
        data.lang,
        publicShop(shop.state).items,
        data.aliases,
      ),
    );
  }
  if (endpoint === "market-tips" && !post) {
    const shop = await owner(req, db, demo);
    check(shop, "Open your shop dashboard first.", 401);
    return json(
      200,
      await marketAdvice(
        await marketNews(),
        query.get("lang"),
        shop.state.items,
      ),
    );
  }
  if (endpoint === "market" && !post) {
    check(await owner(req, db, demo), "Open your shop dashboard first.", 401);
    return json(
      200,
      await translateBriefing(await marketNews(), query.get("lang")),
    );
  }
  if (endpoint === "init" && post) {
    const saved = await owner(req, db, demo);
    if (saved) return json(200, await ownerView(saved.state, db));
    const id = randomUUID(),
      token = secret();
    const state = {
      id,
      name: demo ? "Sample Kirana" : "My Kirana",
      sample: demo,
      upi: "",
      version: 0,
      items: seed.map(([name, category, unit, rupees, stock]) => ({
        id: randomUUID(),
        name,
        category,
        unit,
        price: rupees * 100,
        stock,
        reorder: 8,
        active: true,
      })),
      checkout: [],
    };
    await db.atomic(async () => {
      if (demo) await seedSales(db, state);
      await db.insert("shops", { id: "inventory:" + id, state });
      await db.insert("tokens", {
        hash: hash(token),
        shop: "inventory:" + id,
        scope: demo ? "inventory-demo" : "inventory",
      });
    });
    const secure =
      req.socket.encrypted || req.headers["x-forwarded-proto"] === "https";
    res.setHeader(
      "Set-Cookie",
      cookieName(demo) +
        "=" +
        token +
        "; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000" +
        (secure ? "; Secure" : ""),
    );
    return json(201, await ownerView(state, db));
  }
  if (
    endpoint === "public" ||
    endpoint === "checkout" ||
    endpoint === "confirm"
  ) {
    const id = post ? data.shop : query.get("shop");
    check(
      typeof id === "string" && /^[a-f0-9-]{36}$/.test(id),
      "Shop not found.",
      404,
    );
    if (endpoint === "public" && !post) {
      const row = await db.one("shops", { id: "inventory:" + id });
      check(row, "Shop not found.", 404);
      const sample = Boolean(row.state.sample);
      const owned = await owner(req, db, sample);
      return json(200, {
        ...publicShop(row.state),
        ...(owned?.id === row.id
          ? { ownerPortal: sample ? "/?demo=1" : "/" }
          : {}),
      });
    }
    check(post, "Unsupported method.", 405);
    return json(
      200,
      await db.atomic(async () => {
        const row = await db.one("shops", { id: "inventory:" + id });
        check(row, "Shop not found.", 404);
        const s = row.state;
        if (endpoint === "checkout") {
          check(
            Array.isArray(data.items) &&
              data.items.length &&
              data.items.length <= 75,
            "Choose at least one item.",
          );
          const ids = new Set();
          const lines = data.items.map((line) => {
            const { id, qty } = line || {};
            check(
              !ids.has(id) && integer(qty, 1, 999),
              "Review the quantities.",
            );
            ids.add(id);
            const item = s.items.find((x) => x.id === id && x.active);
            check(
              item && item.stock >= qty,
              (item?.name || "An item") + " has insufficient stock.",
              409,
            );
            return {
              id,
              name: item.name,
              unit: item.unit,
              qty,
              price: item.price,
            };
          });
          const now = Date.now();
          s.checkout = s.checkout.filter((x) => x.until > now);
          check(
            s.checkout.length < 250,
            "Checkout is busy. Try again shortly.",
            429,
          );
          const order = {
            id: randomUUID(),
            code: secret(),
            until: now + 300000,
            items: lines,
            total: lines.reduce((sum, i) => sum + i.qty * i.price, 0),
          };
          s.checkout.push(order);
          await db.update("shops", { id: row.id }, { state: s });
          return {
            code: order.code,
            total: order.total,
            items: lines,
            until: order.until,
            qr: await QRCode.toDataURL(
              "VYAPARSATHI TEST ONLY | " +
                order.id.slice(0, 8) +
                " | INR " +
                (order.total / 100).toFixed(2),
              { width: 260, margin: 2 },
            ),
          };
        }
        check(
          typeof data.code === "string" && data.code.length === 43,
          "Invalid checkout link.",
        );
        const key = hash(data.code);
        const done = await db.one("shop_sales", { shop: row.id, key });
        if (done) return receipt(done.state);
        const order = s.checkout.find(
          (x) => x.code === data.code && x.until > Date.now(),
        );
        check(order, "This test QR has expired. Start checkout again.", 409);
        for (const line of order.items) {
          const item = s.items.find((x) => x.id === line.id && x.active);
          check(
            item && item.stock >= line.qty,
            line.name + " has insufficient stock.",
            409,
          );
          item.stock -= line.qty;
        }
        const sale = {
          id: order.id,
          date: today(),
          items: order.items,
          total: order.total,
          shop: s.name,
        };
        await db.insert("shop_sales", {
          shop: row.id,
          key,
          date: sale.date,
          state: sale,
        });
        s.checkout = s.checkout.filter((x) => x.code !== data.code);
        s.version++;
        await db.update("shops", { id: row.id }, { state: s });
        return receipt(sale);
      }),
    );
  }
  const owned = await owner(req, db, demo);
  check(owned, "Open your shop dashboard first.", 401);
  if (endpoint === "report" && !post) {
    const from = query.get("from"),
      to = query.get("to");
    check(
      safeDate(from) && safeDate(to) && from <= to,
      "Choose a valid date range.",
    );
    return json(200, await report(owned.state, from, to, db));
  }
  if (endpoint === "edit" && post)
    return json(
      200,
      await db.atomic(async () => {
        const { state: s } = await db.one("shops", { id: owned.id });
        check(
          data.version === s.version,
          "Stock has changed. Refresh and try again.",
          409,
        );
        if (data.type === "settings") {
          const name = clean(data.name, 75),
            upi = clean(data.upi, 100);
          check(
            name &&
              (!upi ||
                /^[a-zA-Z0-9._+-]{2,150}@[a-zA-Z0-9.-]{2,35}$/.test(upi)),
            "Enter a shop name and a valid UPI ID.",
          );
          s.name = name;
          s.upi = upi;
        } else if (data.type === "item") {
          const { item } = data;
          check(item && typeof item === "object", "Enter item details.");
          const id = item.id || randomUUID(),
            index = s.items.findIndex((x) => x.id === id);
          check(!item.id || index !== -1, "Item not found.", 404);
          check(
            index !== -1 || s.items.length < 500,
            "Shop inventory limit reached.",
          );
          const row = {
            id,
            name: clean(item.name, 75),
            category: clean(item.category, 40),
            unit: clean(item.unit, 25),
            stock: item.stock,
            price: item.price,
            reorder: item.reorder,
            active: item.active !== false,
          };
          check(
            row.name &&
              row.category &&
              row.unit &&
              integer(row.stock, 0, 999999) &&
              integer(row.price, 1, 100000000) &&
              integer(row.reorder, 0, 999999),
            "Check item name, pack, price and stock.",
          );
          if (index === -1) s.items.push(row);
          else s.items[index] = row;
        } else check(false, "Unknown stock update.");
        s.version++;
        await db.update("shops", { id: owned.id }, { state: s });
        return ownerView(s, db);
      }),
    );
  check(false, "Unknown shop endpoint.", 404);
}
async function owner(req, db, demo) {
  const key = cookie(req, demo);
  if (!key || key.length !== 43) return null;
  const token = await db.one("tokens", {
    hash: hash(key),
    scope: demo ? "inventory-demo" : "inventory",
  });
  return token ? db.one("shops", { id: token.shop }) : null;
}
async function ownerView(s, db) {
  const end = today();
  return {
    ...publicShop(s),
    items: s.items,
    upi: s.upi,
    version: s.version,
    report: await report(s, end.slice(0, 7) + "-01", end, db),
  };
}
function receipt(sale) {
  return { ...sale, testMode: true };
}

async function seedSales(db, shop) {
  const current = today(),
    month = current.slice(0, 7),
    day = Number(current.slice(-2));
  const dates = [1, 3, 5, 7, 11, 13].map(
    (i) => month + "-" + String(Math.min(i, day)).padStart(2, "0"),
  );
  shop.items[2].stock = 9;
  const baskets = [
    [
      [0, 3],
      [6, 8],
    ],
    [
      [3, 3],
      [4, 2],
    ],
    [
      [6, 10],
      [7, 4],
    ],
    [
      [1, 4],
      [2, 3],
    ],
    [
      [5, 2],
      [6, 12],
    ],
    [
      [0, 4],
      [8, 2],
    ],
  ];
  for (const [index, basket] of baskets.entries()) {
    const items = basket.map(([at, qty]) => {
      const item = shop.items[at];
      item.stock -= qty;
      return {
        id: item.id,
        name: item.name,
        unit: item.unit,
        qty,
        price: item.price,
      };
    });
    const id = randomUUID(),
      date = dates[index],
      total = items.reduce((sum, i) => sum + i.price * i.qty, 0);
    await db.insert("shop_sales", {
      shop: "inventory:" + shop.id,
      key: id,
      date,
      state: { id, date, total, items, shop: shop.name, sample: true },
    });
  }
}
