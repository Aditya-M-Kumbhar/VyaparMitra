import { promisify } from "node:util";
import {
  scrypt,
  timingSafeEqual,
  randomBytes,
  randomUUID,
  createHash,
} from "node:crypto";

const derive = promisify(scrypt),
  hash = (s) => createHash("sha256").update(s).digest("hex");
const key = () => randomBytes(32).toString("base64url");
function check(ok, message, status = 400) {
  if (!ok) throw Object.assign(Error(message), { status });
}
export function setupAccounts(
  db,
  atomic,
  { env = process.env, send = fetch } = {},
) {
  const mailEnabled = Boolean(
    env.RESEND_API_KEY?.trim() && env.MAIL_FROM?.trim(),
  );
  db.exec(`CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY,email TEXT UNIQUE,name TEXT,role TEXT,zone TEXT,salt TEXT,digest TEXT);
  CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,account TEXT,expires INTEGER);`);
  if (
    !db
      .prepare("PRAGMA table_info(accounts)")
      .all()
      .some((c) => c.name === "verified")
  )
    db.exec(
      "ALTER TABLE accounts ADD COLUMN verified INTEGER NOT NULL DEFAULT 0",
    );
  db.exec(
    "CREATE TABLE IF NOT EXISTS email_tokens(hash TEXT PRIMARY KEY,account TEXT,purpose TEXT,expires INTEGER,issued INTEGER)",
  );
  async function sendCode(account, email, purpose, language) {
    const now = Date.now(),
      issued = db
        .prepare(
          "SELECT issued FROM email_tokens WHERE account=? AND purpose=? ORDER BY issued DESC LIMIT 1",
        )
        .get(account.id, purpose);
    if (issued && now - issued.issued < 60000) return;
    const code = randomBytes(16).toString("hex"),
      signature = hash(code);
    const reset = purpose === "reset";
    const subjects = {
      en: [
        "Verify your VyaparSathi account",
        "Reset your VyaparSathi password",
      ],
      hi: ["अपना व्यापारसाथी खाता सत्यापित करें", "व्यापारसाथी पासवर्ड रीसेट करें"],
      mr: ["तुमचे व्यापारसाथी खाते पडताळा", "व्यापारसाथी पासवर्ड रीसेट करा"],
    };
    const hints = {
      en: "Enter this code in VyaparSathi within 15 minutes.",
      hi: "15 मिनट के भीतर यह कोड व्यापारसाथी में दर्ज करें।",
      mr: "१५ मिनिटांच्या आत हा कोड व्यापारसाथीमध्ये टाका.",
    };
    const lang = Object.hasOwn(subjects, language) ? language : "en";
    db.prepare("DELETE FROM email_tokens WHERE expires<=?").run(now);
    db.prepare("INSERT INTO email_tokens VALUES(?,?,?,?,?)").run(
      signature,
      account.id,
      purpose,
      now + 900000,
      now,
    );
    try {
      const response = await send("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + env.RESEND_API_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: env.MAIL_FROM,
          to: [email],
          subject: subjects[lang][Number(reset)],
          text: hints[lang] + "\n\n" + code,
        }),
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw Error();
    } catch {
      db.prepare("DELETE FROM email_tokens WHERE hash=?").run(signature);
      throw Object.assign(
        Error("Email delivery is unavailable. Please try again."),
        { status: 503 },
      );
    }
  }
  const attempts = new Map();
  const cookie = (req) =>
    (req.headers.cookie || "")
      .split(";")
      .map((x) => x.trim())
      .find((x) => x.startsWith("vs_session="))
      ?.slice(11) || "";
  function sessionHeader(req, res, value, seconds) {
    const secure =
      req.socket.encrypted || req.headers["x-forwarded-proto"] === "https";
    res.setHeader(
      "Set-Cookie",
      "vs_session=" +
        value +
        "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" +
        seconds +
        (secure ? "; Secure" : ""),
    );
  }
  function current(req) {
    return db
      .prepare(
        "SELECT a.id,a.name,a.role,a.zone FROM sessions s JOIN accounts a ON a.id=s.account WHERE s.hash=? AND s.expires>? AND (?=0 OR a.verified=1)",
      )
      .get(hash(cookie(req)), Date.now(), Number(mailEnabled));
  }
  async function handle(endpoint, req, res, a) {
    if (endpoint === "mail-settings") return { enabled: mailEnabled };
    if (endpoint === "me") {
      const account = current(req);
      check(account, "Sign in to your workspace.", 401);
      return { account };
    }
    if (endpoint === "logout") {
      db.prepare("DELETE FROM sessions WHERE hash=?").run(hash(cookie(req)));
      sessionHeader(req, res, "", 0);
      return { ok: true };
    }
    const ip = req.socket.remoteAddress,
      now = Date.now();
    if (attempts.size > 1000)
      for (const [id, entry] of attempts)
        if (entry.end <= now) attempts.delete(id);
    let limit = attempts.get(ip);
    if (!limit || limit.end <= now) {
      limit = { count: 0, end: now + 60000 };
      attempts.set(ip, limit);
    }
    check(
      ++limit.count <= 35,
      "Too many attempts. Try again in a minute.",
      429,
    );
    const email = String(a.email || "")
      .trim()
      .toLowerCase();
    check(
      email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
      "Enter a valid email address.",
    );
    let account = db.prepare("SELECT * FROM accounts WHERE email=?").get(email);
    if (["forgot", "verify", "reset"].includes(endpoint))
      check(mailEnabled, "Account email is unavailable.", 503);
    if (endpoint === "forgot") {
      if (account) await sendCode(account, email, "reset", a.lang);
      return { ok: true };
    }
    if (["verify", "reset"].includes(endpoint)) {
      const purpose = endpoint === "verify" ? "verify" : "reset";
      const signature = hash(String(a.code || "").trim());
      const valid = () =>
        db
          .prepare(
            "SELECT 1 FROM email_tokens WHERE hash=? AND account=? AND purpose=? AND expires>?",
          )
          .get(signature, account?.id || "", purpose, Date.now());
      check(valid(), "Code expired or incorrect.");
      let salt, digest;
      if (purpose === "reset") {
        check(
          typeof a.password === "string" &&
            a.password.length >= 8 &&
            a.password.length <= 128,
          "Use a password of 8–128 characters.",
        );
        salt = key();
        digest = await derive(a.password, salt, 64);
      }
      atomic(() => {
        check(valid(), "Code expired or incorrect.");
        db.prepare(
          "DELETE FROM email_tokens WHERE account=? AND purpose=?",
        ).run(account.id, purpose);
        if (purpose === "reset") {
          db.prepare(
            "UPDATE accounts SET salt=?,digest=?,verified=1 WHERE id=?",
          ).run(salt, digest.toString("hex"), account.id);
          db.prepare("DELETE FROM sessions WHERE account=?").run(account.id);
        } else
          db.prepare("UPDATE accounts SET verified=1 WHERE id=?").run(
            account.id,
          );
      });
      return { ok: true };
    }
    check(
      typeof a.password === "string" &&
        a.password.length >= 8 &&
        a.password.length <= 128,
      "Use a password of 8–128 characters.",
    );
    const salt = account?.salt || key(),
      digest = await derive(a.password, salt, 64);
    if (endpoint === "signup") {
      check(
        ["retailer", "supplier"].includes(a.role) &&
          ["Pune Central", "Pune East", "Pune West"].includes(a.zone),
        "Choose a role and service zone.",
      );
      const name = String(a.name || "").trim();
      check(
        name.length >= 2 && name.length <= 80,
        "Enter a shop name of 2–80 characters.",
      );
      account = { id: randomUUID(), name, role: a.role, zone: a.zone };
      atomic(() => {
        check(
          !db.prepare("SELECT 1 FROM accounts WHERE email=?").get(email),
          "This email already has an account.",
          409,
        );
        db.prepare(
          "INSERT INTO accounts (id,email,name,role,zone,salt,digest) VALUES(?,?,?,?,?,?,?)",
        ).run(
          account.id,
          email,
          name,
          a.role,
          a.zone,
          salt,
          digest.toString("hex"),
        );
        db.prepare("INSERT INTO shops VALUES(?,?)").run(
          account.id,
          JSON.stringify({
            version: 0,
            demo: false,
            timezone: "Asia/Kolkata",
            draft: [],
            memory: {},
            request: null,
            bids: [],
            orders: [],
          }),
        );
      });
    } else
      check(
        account && timingSafeEqual(digest, Buffer.from(account.digest, "hex")),
        "Email or password is incorrect.",
        401,
      );
    if (mailEnabled && !account.verified) {
      await sendCode(account, email, "verify", a.lang);
      return { verificationRequired: true };
    }
    if (endpoint === "login")
      check(
        db.prepare("SELECT digest FROM accounts WHERE id=?").get(account.id)
          ?.digest === account.digest,
        "Password changed. Sign in again.",
        401,
      );
    const token = key(),
      seconds = 86400 * 7;
    db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(
      hash(token),
      account.id,
      Date.now() + seconds * 1000,
    );
    sessionHeader(req, res, token, seconds);
    return {
      account: {
        id: account.id,
        name: account.name,
        role: account.role,
        zone: account.zone,
      },
    };
  }
  function eligible(account) {
    return db
      .prepare(
        "SELECT a.id,a.name,s.state FROM accounts a JOIN shops s ON a.id=s.id WHERE a.role='retailer' AND a.zone=? ORDER BY a.id",
      )
      .all(account.zone)
      .map((r) => ({ ...r, state: JSON.parse(r.state) }));
  }
  return { handle, current, eligible };
}
