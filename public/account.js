import { openWorkspace } from "./workspace.js";

const text = {
  en: [
    "Shop account",
    "Open your counter",
    "Create your account",
    "Retailer",
    "Supplier",
    "Email",
    "Password",
    "Shop or business name",
    "Service area",
    "Sign in",
    "Create account",
    "New here? Create an account",
    "Already registered? Sign in",
    "Back",
    "Sign out",
    "Continue",
    "Your signed-in role",
    "Use at least 8 characters.",
  ],
  hi: [
    "दुकान का खाता",
    "अपना काउंटर खोलें",
    "अपना खाता बनाएं",
    "दुकानदार",
    "सप्लायर",
    "ईमेल",
    "पासवर्ड",
    "दुकान या व्यवसाय का नाम",
    "सेवा क्षेत्र",
    "साइन इन करें",
    "खाता बनाएं",
    "नए हैं? खाता बनाएं",
    "पहले से खाता है? साइन इन करें",
    "वापस",
    "साइन आउट",
    "आगे बढ़ें",
    "आपके खाते की भूमिका",
    "कम से कम 8 अक्षर इस्तेमाल करें।",
  ],
  mr: [
    "दुकानाचे खाते",
    "तुमचा काउंटर उघडा",
    "तुमचे खाते तयार करा",
    "दुकानदार",
    "पुरवठादार",
    "ईमेल",
    "पासवर्ड",
    "दुकानाचे किंवा व्यवसायाचे नाव",
    "सेवा क्षेत्र",
    "साइन इन करा",
    "खाते तयार करा",
    "नवीन आहात? खाते तयार करा",
    "आधीच खाते आहे? साइन इन करा",
    "मागे",
    "साइन आउट",
    "पुढे जा",
    "तुमच्या खात्याची भूमिका",
    "कमीत कमी ८ अक्षरे वापरा.",
  ],
};
async function api(endpoint, body) {
  const r = await fetch("/api/" + endpoint, {
    method: body ? "POST" : "GET",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json();
  if (!r.ok) throw Object.assign(Error(data.error), { status: r.status });
  return data;
}
export async function openAccount(role, lang, page) {
  const t = text[lang] || text.en,
    root = document.querySelector("#app");
  const element = (tag, value, cls) => {
    const n = document.createElement(tag);
    if (value) n.textContent = value;
    if (cls) n.className = cls;
    return n;
  };
  if (!document.querySelector('link[href="/workspace.css"]')) {
    const link = element("link");
    link.rel = "stylesheet";
    link.href = "/workspace.css";
    document.head.append(link);
  }
  const box = element("section", "", "ws"),
    header = element("header"),
    main = element("main");
  main.style.maxWidth = "32rem";
  main.style.margin = "2rem auto";
  header.append(element("b", "VyaparSathi", "wordmark"));
  const back = element("button", "← " + t[13]);
  back.onclick = () => location.assign("/");
  header.append(back);
  box.append(header, main);
  root.replaceChildren(box);
  const title = (heading) => {
    main.replaceChildren(
      element("small", t[0], "over"),
      element("h1", heading),
    );
  };
  const mailText =
    {
      en: [
        "Forgot password?",
        "Verify your email",
        "Reset password",
        "Send a recovery code",
        "Code from your email",
        "New password",
        "Confirm email",
        "If this email has an account, check your inbox for a code. It expires in 15 minutes.",
        "Enter the code sent to your email within 15 minutes.",
        "Password updated. Sign in with your new password.",
        "Email verified. Sign in to continue.",
        "Code expired or incorrect.",
        "Request another code",
      ],
      hi: [
        "पासवर्ड भूल गए?",
        "ईमेल सत्यापित करें",
        "पासवर्ड रीसेट करें",
        "रिकवरी कोड भेजें",
        "ईमेल में मिला कोड",
        "नया पासवर्ड",
        "ईमेल की पुष्टि करें",
        "अगर इस ईमेल का खाता है तो कोड के लिए इनबॉक्स देखें। कोड 15 मिनट तक मान्य है।",
        "ईमेल में मिला कोड 15 मिनट के भीतर दर्ज करें।",
        "पासवर्ड बदल गया। नए पासवर्ड से साइन इन करें।",
        "ईमेल सत्यापित हुआ। आगे बढ़ने के लिए साइन इन करें।",
        "कोड गलत है या उसकी अवधि समाप्त हो गई।",
        "दूसरा कोड मंगाएं",
      ],
      mr: [
        "पासवर्ड विसरलात?",
        "ईमेल पडताळा",
        "पासवर्ड रीसेट करा",
        "रिकव्हरी कोड पाठवा",
        "ईमेलमधील कोड",
        "नवीन पासवर्ड",
        "ईमेलची पुष्टी करा",
        "या ईमेलचे खाते असल्यास इनबॉक्समध्ये कोड पहा. कोड १५ मिनिटांसाठी वैध आहे.",
        "ईमेलमध्ये आलेला कोड १५ मिनिटांत टाका.",
        "पासवर्ड बदलला. नवीन पासवर्ड वापरून साइन इन करा.",
        "ईमेल पडताळला. पुढे जाण्यासाठी साइन इन करा.",
        "कोड चुकीचा आहे किंवा त्याची मुदत संपली आहे.",
        "दुसरा कोड मागवा",
      ],
    }[lang] || null;
  const m = mailText;
  let mailEnabled = false;
  const nameOf = (r) => t[r === "supplier" ? 4 : 3];
  async function enter(account) {
    if (account.role === role)
      return openWorkspace(role, lang, page, { account: true });
    title(t[16]);
    main.append(element("p", account.name + " · " + nameOf(account.role)));
    const go = element("button", t[15], "primary"),
      out = element("button", t[14]);
    go.onclick = () =>
      openWorkspace(account.role, lang, undefined, { account: true });
    out.onclick = async () => {
      await api("logout", {});
      form(false);
    };
    main.append(go, out);
  }
  function emailStep(mode, email = "") {
    const forgot = mode === "forgot",
      reset = mode === "reset";
    title(m[forgot ? 0 : reset ? 2 : 1]);
    const f = element("form"),
      status = element("p");
    status.setAttribute("role", "status");
    function input(label, name, type, auto) {
      const l = element("label", label),
        i = element("input");
      i.name = name;
      i.type = type;
      i.autocomplete = auto;
      i.required = true;
      l.style.display = "grid";
      l.style.marginBottom = ".85rem";
      l.append(i);
      f.append(l);
      return i;
    }
    const address = input(t[5], "email", "email", "email");
    address.value = email;
    address.readOnly = !forgot;
    if (!forgot) {
      f.append(element("p", m[reset ? 7 : 8]));
      const code = input(m[4], "code", "text", "one-time-code");
      code.autocapitalize = "none";
      code.spellcheck = false;
      code.maxLength = 64;
      if (reset) {
        const pw = input(m[5], "password", "password", "new-password");
        pw.minLength = 8;
        pw.maxLength = 128;
      }
    }
    const submit = element("button", m[forgot ? 3 : reset ? 2 : 6], "primary");
    submit.type = "submit";
    f.append(submit, status);
    const backToLogin = element("button", t[9]);
    backToLogin.onclick = () => form(false, address.value);
    main.append(f, backToLogin);
    if (!forgot) {
      const retry = element("button", m[12]);
      retry.onclick = () =>
        reset ? emailStep("forgot", address.value) : form(false, address.value);
      main.append(retry);
    }
    f.onsubmit = async (e) => {
      e.preventDefault();
      submit.disabled = true;
      status.textContent = "…";
      try {
        await api(mode, { ...Object.fromEntries(new FormData(f)), lang });
        if (forgot) emailStep("reset", address.value);
        else form(false, address.value, m[reset ? 9 : 10]);
      } catch (err) {
        status.textContent =
          err.message === "Code expired or incorrect." ? m[11] : err.message;
      } finally {
        submit.disabled = false;
      }
    };
    (forgot ? address : f.elements.code).focus();
  }
  function form(create, email = "", notice = "") {
    title(t[create ? 2 : 1]);
    main.append(element("p", nameOf(role), "stamp"));
    const f = element("form"),
      status = element("p");
    status.setAttribute("role", "status");
    function field(label, name, type, auto) {
      const l = element("label", label),
        input = element("input");
      input.name = name;
      input.type = type;
      input.required = true;
      input.autocomplete = auto;
      input.style.width = "100%";
      l.style.display = "grid";
      l.style.marginBottom = ".85rem";
      l.append(input);
      f.append(l);
      return input;
    }
    const mail = field(t[5], "email", "email", "email");
    mail.value = email;
    const pw = field(
      t[6],
      "password",
      "password",
      create ? "new-password" : "current-password",
    );
    pw.minLength = 8;
    pw.maxLength = 128;
    if (create) {
      f.append(element("small", t[17]));
      const n = field(t[7], "name", "text", "organization");
      n.minLength = 2;
      n.maxLength = 80;
      const l = element("label", t[8]),
        sel = element("select");
      l.style.display = "grid";
      sel.name = "zone";
      for (const zone of ["Pune Central", "Pune East", "Pune West"])
        sel.append(new Option(zone, zone));
      l.append(sel);
      f.append(l);
    }
    const submit = element("button", t[create ? 10 : 9], "primary");
    submit.type = "submit";
    submit.style.marginTop = "1rem";
    f.append(submit, status);
    const toggle = element("button", t[create ? 12 : 11]);
    toggle.onclick = () => form(!create, mail.value);
    main.append(f, toggle);
    status.textContent = notice;
    if (mailEnabled && !create) {
      const recovery = element("button", m[0]);
      recovery.onclick = () => emailStep("forgot", mail.value);
      main.append(recovery);
    }
    f.onsubmit = async (e) => {
      e.preventDefault();
      submit.disabled = toggle.disabled = true;
      status.textContent = "…";
      try {
        const result = await api(create ? "signup" : "login", {
          ...Object.fromEntries(new FormData(f)),
          role,
          lang,
        });
        if (result.verificationRequired) emailStep("verify", mail.value);
        else await enter(result.account);
      } catch (err) {
        status.textContent = err.message;
      } finally {
        submit.disabled = toggle.disabled = false;
      }
    };
    mail.focus();
  }
  try {
    mailEnabled = (await api("mail-settings")).enabled;
    const { account } = await api("me");
    await enter(account);
  } catch (e) {
    if (e.status === 401) form(false);
    else {
      title(t[1]);
      main.append(element("p", e.message));
    }
  }
}
