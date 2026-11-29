import { AsyncLocalStorage } from "node:async_hooks";
import { MongoClient } from "mongodb";
import { DatabaseSync } from "node:sqlite";

export const tables = [
  "shops",
  "tokens",
  "invites",
  "receipts",
  "accounts",
  "sessions",
  "email_tokens",
  "shop_sales",
];
const indexes = {
  shops: [["id"]],
  tokens: [["hash"]],
  invites: [["hash"]],
  receipts: [["shop", "key"]],
  accounts: [["id"], ["email"]],
  sessions: [["hash"]],
  email_tokens: [["hash"]],
  shop_sales: [["shop", "key"]],
};

export async function mongoStore(uri) {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
  try {
    await client.connect();
    const hello = await client.db("admin").command({ hello: 1 });
    if (!hello.setName && hello.msg !== "isdbgrid")
      throw Error(
        "MongoDB must support transactions. Use a replica set or Atlas cluster.",
      );
    const db = client.db();
    const local = new AsyncLocalStorage();
    const options = () => ({ session: local.getStore() });
    for (const [name, keys] of Object.entries(indexes)) {
      for (const key of keys)
        await db
          .collection(name)
          .createIndex(Object.fromEntries(key.map((k) => [k, 1])), {
            unique: true,
          });
    }
    await db.collection("shop_sales").createIndex({ shop: 1, date: 1 });
    await db.collection("accounts").createIndex({ role: 1, zone: 1 });
    await db
      .collection("email_tokens")
      .createIndex({ account: 1, purpose: 1, issued: -1 });
    return {
      kind: "mongodb",
      one: (name, where, sort = {}) =>
        db
          .collection(name)
          .findOne(where, { ...options(), sort, projection: { _id: 0 } }),
      all: (name, where = {}) =>
        db
          .collection(name)
          .find(where, { ...options(), projection: { _id: 0 } })
          .toArray(),
      insert: (name, row) =>
        db.collection(name).insertOne({ ...row }, options()),
      update: (name, where, values) =>
        db.collection(name).updateOne(where, { $set: values }, options()),
      remove: (name, where) => db.collection(name).deleteMany(where, options()),
      atomic: (fn) =>
        client.withSession((session) =>
          session.withTransaction(() => local.run(session, fn), {
            readConcern: { level: "snapshot" },
            writeConcern: { w: "majority" },
          }),
        ),
      close: () => client.close(),
    };
  } catch (err) {
    await client.close();
    throw err;
  }
}

export function sqliteStore(file, { readOnly = false } = {}) {
  const db = new DatabaseSync(file, { readOnly });
  if (!readOnly) {
    db.exec(`PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS shops(id TEXT PRIMARY KEY,state TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS tokens(hash TEXT PRIMARY KEY,shop TEXT,scope TEXT);
    CREATE TABLE IF NOT EXISTS invites(hash TEXT PRIMARY KEY,shop TEXT,expires INTEGER);
    CREATE TABLE IF NOT EXISTS receipts(shop TEXT,key TEXT,hash TEXT,PRIMARY KEY(shop,key));
    CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY,email TEXT UNIQUE,name TEXT,role TEXT,zone TEXT,salt TEXT,digest TEXT);
    CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,account TEXT,expires INTEGER);
    CREATE TABLE IF NOT EXISTS shop_sales(shop TEXT,key TEXT,date TEXT,state TEXT NOT NULL,PRIMARY KEY(shop,key));
    CREATE INDEX IF NOT EXISTS shop_sales_dates ON shop_sales(shop,date);
    CREATE TABLE IF NOT EXISTS email_tokens(hash TEXT PRIMARY KEY,account TEXT,purpose TEXT,expires INTEGER,issued INTEGER);`);
    if (
      !db
        .prepare("PRAGMA table_info(accounts)")
        .all()
        .some((c) => c.name === "verified")
    )
      db.exec(
        "ALTER TABLE accounts ADD COLUMN verified INTEGER NOT NULL DEFAULT 0",
      );
    if (
      !db
        .prepare("PRAGMA table_info(sessions)")
        .all()
        .some((c) => c.name === "credential")
    )
      db.exec("ALTER TABLE sessions ADD COLUMN credential TEXT");
  }
  const existing = new Set(
    db
      .prepare("SELECT name FROM sqlite_master WHERE type='table'")
      .all()
      .map((row) => row.name),
  );
  const local = new AsyncLocalStorage();
  let tail = Promise.resolve();
  function exclusive(fn) {
    if (local.getStore()) return fn();
    const task = tail.then(() => local.run(true, fn));
    tail = task.catch(() => {});
    return task;
  }
  function filter(where) {
    const values = [],
      clauses = [];
    for (const [field, value] of Object.entries(where)) {
      if (typeof value === "object") {
        for (const [op, bound] of Object.entries(value)) {
          const sql = { $gte: ">=", $lte: "<=", $gt: ">" }[op];
          if (!sql) throw Error("Unsupported comparison");
          clauses.push(field + sql + "?");
          values.push(bound);
        }
      } else {
        clauses.push(field + "=?");
        values.push(value);
      }
    }
    return {
      sql: clauses.length ? " WHERE " + clauses.join(" AND ") : "",
      values,
    };
  }
  function encode(row) {
    return Object.entries(row).map(([k, v]) =>
      k === "state" ? JSON.stringify(v) : v,
    );
  }
  function decode(row) {
    if (row?.state) row.state = JSON.parse(row.state);
    return row;
  }
  return {
    kind: "sqlite",
    one: (name, where, sort = {}) =>
      exclusive(() => {
        const f = filter(where),
          order = Object.entries(sort)
            .map(([k, v]) => k + (v === -1 ? " DESC" : " ASC"))
            .join(",");
        return decode(
          db
            .prepare(
              "SELECT * FROM " +
                name +
                f.sql +
                (order ? " ORDER BY " + order : "") +
                " LIMIT 1",
            )
            .get(...f.values),
        );
      }),
    all: (name, where = {}) =>
      exclusive(() => {
        if (!existing.has(name)) return [];
        const f = filter(where);
        return db
          .prepare("SELECT * FROM " + name + f.sql)
          .all(...f.values)
          .map(decode);
      }),
    insert: (name, row) =>
      exclusive(() =>
        db
          .prepare(
            "INSERT INTO " +
              name +
              " (" +
              Object.keys(row).join(",") +
              ") VALUES (" +
              Object.keys(row)
                .map(() => "?")
                .join(",") +
              ")",
          )
          .run(...encode(row)),
      ),
    update: (name, where, values) =>
      exclusive(() => {
        const f = filter(where);
        return db
          .prepare(
            "UPDATE " +
              name +
              " SET " +
              Object.keys(values)
                .map((k) => k + "=?")
                .join(",") +
              f.sql,
          )
          .run(...encode(values), ...f.values);
      }),
    remove: (name, where) =>
      exclusive(() => {
        const f = filter(where);
        return db.prepare("DELETE FROM " + name + f.sql).run(...f.values);
      }),
    atomic: (fn) =>
      exclusive(async () => {
        db.exec("BEGIN IMMEDIATE");
        try {
          const value = await fn();
          db.exec("COMMIT");
          return value;
        } catch (e) {
          db.exec("ROLLBACK");
          throw e;
        }
      }),
    close: () => db.close(),
  };
}
