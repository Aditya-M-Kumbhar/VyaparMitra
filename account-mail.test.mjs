import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { setupAccounts } from "./accounts.mjs";

test("mail verification and recovery use expiring, single-use codes and invalidate sessions", async () => {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE shops (id TEXT PRIMARY KEY,state TEXT)");
  const atomic = (fn) => {
    db.exec("BEGIN");
    try {
      const value = fn();
      db.exec("COMMIT");
      return value;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  };
  const sent = [];
  const accounts = setupAccounts(db, atomic, {
    env: { RESEND_API_KEY: "mock", MAIL_FROM: "shop@example.test" },
    send: async (url, opts) => {
      assert.equal(url, "https://api.resend.com/emails");
      sent.push(JSON.parse(opts.body));
      return { ok: true };
    },
  });
  let cookie = "";
  const handle = (endpoint, body = {}) =>
    accounts.handle(
      endpoint,
      { socket: { remoteAddress: "local" }, headers: { cookie } },
      {
        setHeader: (name, v) => {
          cookie = v.split(";")[0];
        },
      },
      body,
    );
  const user = {
    email: "buyer@example.test",
    password: "a long pass",
    name: "A Shop",
    role: "retailer",
    zone: "Pune East",
    lang: "mr",
  };
  assert.deepEqual(await handle("signup", user), {
    verificationRequired: true,
  });
  assert.equal(cookie, "");
  const lastCode = () => sent.at(-1).text.trim().split(/\s+/).at(-1);
  const code = lastCode();
  assert.match(code, /^[0-9a-f]{32}$/);
  assert.notEqual(db.prepare("SELECT hash FROM email_tokens").get().hash, code);
  assert.deepEqual(await handle("login", user), { verificationRequired: true });
  assert.equal(sent.length, 1);
  await assert.rejects(handle("verify", { email: user.email, code: "wrong" }));
  await handle("verify", { email: user.email, code });
  await assert.rejects(handle("verify", { email: user.email, code }));
  assert.equal((await handle("login", user)).account.role, "retailer");
  const session = cookie;
  assert.ok(session);
  await handle("forgot", { email: "absent@example.test" });
  assert.equal(sent.length, 1);
  await handle("forgot", { email: user.email });
  const expired = lastCode();
  db.prepare("UPDATE email_tokens SET expires=0,issued=0").run();
  await assert.rejects(
    handle("reset", {
      email: user.email,
      code: expired,
      password: "my new password",
    }),
  );
  await handle("forgot", { email: user.email });
  const resetCode = lastCode();
  await handle("reset", {
    email: user.email,
    code: resetCode,
    password: "my new password",
  });
  await assert.rejects(
    handle("reset", {
      email: user.email,
      code: resetCode,
      password: "another password",
    }),
  );
  await assert.rejects(handle("me"));
  await assert.rejects(handle("login", user));
  assert.equal(
    (await handle("login", { ...user, password: "my new password" })).account
      .name,
    "A Shop",
  );
  db.close();
});
