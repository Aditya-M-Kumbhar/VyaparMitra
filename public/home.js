import { makeExercise } from "./exercises.js";
import { guideBox } from "./guide-box.js";
import { words } from "./onboarding-copy.js";
const root = document.querySelector("#app");
let profile;
try {
  profile = JSON.parse(localStorage.getItem("counter-profile"));
} catch {}
let lang = Object.hasOwn(words, profile?.lang)
  ? profile.lang
  : Object.hasOwn(words, localStorage.lang)
    ? localStorage.lang
    : "en";
let role = profile?.role === "supplier" ? "supplier" : "retailer",
  goal = Number(profile?.goal) || 0;
let step = profile && !location.search.includes("setup") ? 9 : 0;
const pages = () =>
  role === "retailer" ? ["draft", "offers", "memory"] : ["offers", "orders"];
const el = (tag, cls, value) => {
  let n = document.createElement(tag);
  if (cls) n.className = cls;
  if (value) n.textContent = value;
  return n;
};
function button(label, fn, cls = "") {
  const b = el("button", cls, label);
  b.onclick = fn;
  return b;
}
function move(to) {
  window.speechSynthesis?.cancel();
  step = to;
  draw(true);
}
async function enter(demo = false) {
  let host = document.querySelector(".gate") || root;
  try {
    if (demo) {
      const { openWorkspace } = await import("./workspace.js");
      await openWorkspace(role, lang, pages()[goal]);
    } else {
      localStorage.setItem(
        "counter-profile",
        JSON.stringify({ role, lang, goal }),
      );
      const { openAccount } = await import("./account.js");
      await openAccount(role, lang, pages()[goal]);
    }
  } catch (e) {
    host.append(el("p", "", e.message));
  }
}
function draw(focus = false) {
  const t = words[lang],
    tour = step >= 3 && step <= 8,
    slide = tour ? t.slides[step - 3] : null;
  document.documentElement.lang = lang;
  root.innerHTML =
    '<div class="gate"><header><b class="brand"><img src="/icon.svg" alt="">VyaparSathi</b><button class="demo"></button></header><main class="spread"><aside class="scene"><div class="scene-type"></div><img class="bazaar" src="/market.svg" alt=""><div class="scene-foot"></div></aside><section class="panel"><div class="track"></div><div class="body"></div><footer></footer></section></main></div>';
  const q = (s) => root.querySelector(s),
    body = q(".body"),
    foot = q("footer");
  q(".demo").textContent = t.demo + " ↗";
  q(".demo").onclick = () => enter(true);
  q(".scene-type").textContent = ["बाज़ार", "बाज़ार", "बाजार"][
    ["en", "hi", "mr"].indexOf(lang)
  ];
  q(".scene-foot").textContent = t.brand;
  for (let i = 0; i < 9; i++) {
    const bar = el("i", i <= step ? "filled" : "");
    q(".track").append(bar);
  }
  const heading =
    step === 0
      ? t.language
      : step === 1
        ? t.role
        : step === 2
          ? t.goal
          : tour
            ? slide[0]
            : t.welcome;
  const desc =
    step === 0
      ? t.lead
      : step === 1
        ? t.roleNote
        : step === 2
          ? t.goalNote
          : tour
            ? slide[1]
            : t.ready;
  body.append(
    el(
      "small",
      "folio",
      tour ? t.tour + "   /   " + (step - 2) + " — 6" : t.brand,
    ),
    el("h1", "", heading),
    el("p", "desc", desc),
  );
  if (step < 3) {
    const opts =
      step === 0
        ? ["English", "हिन्दी", "मराठी"]
        : step === 1
          ? t.roles
          : role === "retailer"
            ? t.buyer
            : t.seller;
    const selected =
      step === 0
        ? ["en", "hi", "mr"].indexOf(lang)
        : step === 1
          ? Number(role === "supplier")
          : goal;
    const list = el("div", "options");
    opts.forEach((s, i) => {
      const b = button(
        s,
        () => {
          if (step === 0) {
            lang = ["en", "hi", "mr"][i];
            localStorage.lang = lang;
          } else if (step === 1) {
            role = i ? "supplier" : "retailer";
            goal = 0;
          } else goal = i;
          draw();
          root.querySelectorAll(".options button")[i].focus();
        },
        "opt",
      );
      b.setAttribute("aria-pressed", String(i === selected));
      b.append(el("span", "", i === selected ? "●" : "○"));
      list.append(b);
    });
    body.append(list);
  }
  if (tour) {
    body.append(makeExercise(step - 3, lang, slide, t));
    if (window.speechSynthesis)
      body.append(
        button(
          "◖ " + t.listen,
          () => {
            speechSynthesis.cancel();
            const u = new SpeechSynthesisUtterance(heading + ". " + desc);
            u.lang = lang + "-IN";
            speechSynthesis.speak(u);
          },
          "link",
        ),
      );
  }
  if (tour) body.append(guideBox(lang, step - 3));
  if (step > 0 && step < 9)
    foot.append(button("← " + t.back, () => move(step - 1), "link"));
  foot.append(
    button(
      (step === 9 ? t.resume : step === 8 ? t.launch : t.next) + " →",
      () => (step >= 8 ? enter(false) : move(step + 1)),
      "advance",
    ),
  );
  if (tour) foot.append(button(t.skip, () => enter(false), "link"));
  if (step === 9) foot.append(button(t.reset, () => move(0), "link"));
  if (focus) {
    let h = body.querySelector("h1");
    h.tabIndex = -1;
    h.focus({ preventScroll: true });
  }
}
draw();
if (location.hash.startsWith("#pair=")) enter(true);
if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js").catch(() => {});
