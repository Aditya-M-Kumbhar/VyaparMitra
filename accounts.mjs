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
export function setupAccounts(db, { env = process.env, send = fetch } = {}) {
  const mailEnabled = Boolean(
    env.RESEND_API_KEY?.trim() && env.MAIL_FROM?.trim(),
  );
  async function sendCode(account, email, purpose, language) {
    const now = Date.now(),
      issued = await db.one(
        "email_tokens",
        { account: account.id, purpose },
        { issued: -1 },
      );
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
    await db.remove("email_tokens", { expires: { $lte: now } });
    await db.insert("email_tokens", {
      hash: signature,
      account: account.id,
      purpose,
      expires: now + 900000,
      issued: now,
    });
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
      await db.remove("email_tokens", { hash: signature });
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
  async function current(req) {
    const session = await db.one("sessions", {
      hash: hash(cookie(req)),
      expires: { $gt: Date.now() },
    });
    if (!session) return null;
    const account = await db.one("accounts", { id: session.account });
    if (
      !account ||
      (session.credential && session.credential !== hash(account.digest)) ||
      (mailEnabled && !account.verified)
    )
      return null;
    const { id, name, role, zone } = account;
    return { id, name, role, zone };
  }
  async function handle(endpoint, req, res, a) {
    if (endpoint === "mail-settings") return { enabled: mailEnabled };
    if (endpoint === "me") {
      const account = await current(req);
      check(account, "Sign in to your workspace.", 401);
      return { account };
    }
    if (endpoint === "logout") {
      await db.remove("sessions", { hash: hash(cookie(req)) });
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
    let account = await db.one("accounts", { email });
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
        db.one("email_tokens", {
          hash: signature,
          account: account?.id || "",
          purpose,
          expires: { $gt: Date.now() },
        });
      check(await valid(), "Code expired or incorrect.");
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
      await db.atomic(async () => {
        check(await valid(), "Code expired or incorrect.");
        await db.remove("email_tokens", { account: account.id, purpose });
        if (purpose === "reset") {
          await db.update(
            "accounts",
            { id: account.id },
            { salt, digest: digest.toString("hex"), verified: 1 },
          );
          await db.remove("sessions", { account: account.id });
        } else await db.update("accounts", { id: account.id }, { verified: 1 });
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
      try {
        await db.atomic(async () => {
          check(
            !(await db.one("accounts", { email })),
            "This email already has an account.",
            409,
          );
          await db.insert("accounts", {
            ...account,
            email,
            salt,
            digest: digest.toString("hex"),
            verified: 0,
          });
          await db.insert("shops", {
            id: account.id,
            state: {
              version: 0,
              demo: false,
              timezone: "Asia/Kolkata",
              draft: [],
              memory: {},
              request: null,
              bids: [],
              orders: [],
            },
          });
        });
      } catch (e) {
        if (e.code === 11000)
          check(false, "This email already has an account.", 409);
        throw e;
      }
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
    const token = key(),
      seconds = 86400 * 7;
    await db.atomic(async () => {
      if (endpoint === "login") {
        const latest = await db.one("accounts", { id: account.id });
        check(
          latest.digest === account.digest,
          "Password changed. Sign in again.",
          401,
        );
      }
      await db.insert("sessions", {
        hash: hash(token),
        account: account.id,
        expires: Date.now() + seconds * 1000,
        credential: hash(digest.toString("hex")),
      });
    });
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
  async function eligible(account) {
    const retailers = await db.all("accounts", {
      role: "retailer",
      zone: account.zone,
    });
    retailers.sort((a, b) => a.id.localeCompare(b.id));
    const rows = [];
    for (const { id, name } of retailers) {
      const shop = await db.one("shops", { id });
      if (shop) rows.push({ id, name, state: shop.state });
    }
    return rows;
  }
  return { handle, current, eligible };
}
