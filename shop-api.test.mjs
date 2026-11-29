import { test } from "node:test";
import assert from "node:assert/strict";
import { sqliteStore } from "./database.mjs";
import { shopApi } from "./shop-api.mjs";

test("inventory checkout isolates owners, protects the last unit and records a sale once", async (t) => {
  const db = sqliteStore(":memory:");
  t.after(() => db.close());
  const call = async (endpoint, { body, query, cookie } = {}) => {
    const req = {
      method: body ? "POST" : "GET",
      headers: { cookie },
      socket: {},
    };
    const result = {};
    const res = {
      setHeader(key, value) {
        if (key === "Set-Cookie") result.cookie = value.split(";")[0];
      },
    };
    return shopApi(
      endpoint,
      req,
      res,
      db,
      body || {},
      new URLSearchParams(query),
      (status, data) => ({ ...result, status, data }),
    );
  };
  const { cookie, data: shop } = await call("init", { body: {} });
  await assert.rejects(
    call("edit", { body: { type: "settings", name: "Intruder" } }),
    { status: 401 },
  );
  const { data: changed } = await call("edit", {
    cookie,
    body: {
      version: shop.version,
      type: "settings",
      name: "Test shop",
      upi: "merchant@bank",
    },
  });
  assert.equal(changed.upi, "merchant@bank");
  const first = changed.items[0];
  await call("edit", {
    cookie,
    body: {
      version: changed.version,
      type: "item",
      item: { ...first, stock: 1 },
    },
  });
  const { data: listed } = await call("public", { query: { shop: shop.id } });
  assert.equal(Object.hasOwn(listed, "upi"), false);
  assert.equal(listed.ownerPortal, undefined);
  const { data: ownerListing } = await call("public", {
    cookie,
    query: { shop: shop.id },
  });
  assert.equal(ownerListing.ownerPortal, "/");
  const other = await call("init", { body: {} });
  const { data: otherListing } = await call("public", {
    cookie: other.cookie,
    query: { shop: shop.id },
  });
  assert.equal(otherListing.ownerPortal, undefined);
  const items = [{ id: first.id, qty: 1, price: 1 }],
    body = { shop: shop.id, items };
  const { data: a } = await call("checkout", { body }),
    { data: b } = await call("checkout", { body });
  assert.equal(a.total, first.price);
  assert.match(a.qr, /^data:image\/png;base64,/);
  const outcomes = await Promise.allSettled(
    [a, b].map((x) =>
      call("confirm", { body: { shop: shop.id, code: x.code } }),
    ),
  );
  const winner = outcomes.findIndex((x) => x.status === "fulfilled");
  assert.notEqual(winner, -1);
  assert.equal(outcomes[1 - winner].reason.status, 409);
  const receipt = outcomes[winner].value.data;
  const again = await call("confirm", {
    body: { shop: shop.id, code: [a, b][winner].code },
  });
  assert.deepEqual(again.data, receipt);
  const { data: after } = await call("public", { query: { shop: shop.id } });
  assert.equal(after.items.find((x) => x.id === first.id).stock, 0);
  const { data: report } = await call("report", {
    cookie,
    query: { from: receipt.date, to: receipt.date },
  });
  assert.equal(report.orders, 1);
  assert.equal(report.units, 1);
  assert.equal(report.total, first.price);
  assert.equal(report.products[0].name, first.name);
  const { data: older } = await call("report", {
    cookie,
    query: { from: "2000-01-01", to: "2000-01-31" },
  });
  assert.equal(older.orders, 0);
});

test("the seeded demo has its own cookie and sales, separate from the owner's shop", async (t) => {
  const db = sqliteStore(":memory:");
  t.after(() => db.close());
  const init = async (q, cookie) => {
    const result = {};
    return shopApi(
      "init",
      { method: "POST", headers: { cookie }, socket: {} },
      {
        setHeader(k, v) {
          result.cookie = v.split(";")[0];
        },
      },
      db,
      {},
      new URLSearchParams(q),
      (status, data) => ({ ...result, data }),
    );
  };
  const real = await init("");
  const demo = await init("demo=1", real.cookie);
  assert.equal(demo.data.sample, true);
  assert.notEqual(real.data.id, demo.data.id);
  assert.equal(demo.data.report.orders, 6);
  assert.ok(demo.data.report.products.length > 1);
  assert.ok(demo.data.report.low.length > 0);
  assert.equal(real.data.report.orders, 0);
  assert.equal(
    (await init("", real.cookie + "; " + demo.cookie)).data.id,
    real.data.id,
  );
  assert.equal(
    (await init("demo=1", real.cookie + "; " + demo.cookie)).data.id,
    demo.data.id,
  );
});
