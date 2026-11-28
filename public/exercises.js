const captions = {
  en: [
    "Cartons",
    "Your nickname",
    "Latest delivery",
    "Cartons available",
    "Allow afternoon delivery",
    "Confirm practice order",
    "cartons",
    "Morning",
    "Afternoon",
    "Confirmed",
    "You still need",
    "carton(s)",
  ],
  hi: [
    "कार्टन",
    "आपका उपनाम",
    "डिलीवरी की सीमा",
    "उपलब्ध कार्टन",
    "दोपहर की डिलीवरी स्वीकारें",
    "अभ्यास ऑर्डर की पुष्टि",
    "कार्टन",
    "सुबह",
    "दोपहर",
    "पुष्टि हुई",
    "अभी और चाहिए",
    "कार्टन",
  ],
  mr: [
    "कार्टन",
    "तुमचे टोपणनाव",
    "माल पोहोचण्याची वेळ",
    "उपलब्ध कार्टन",
    "दुपारची डिलीव्हरी स्वीकारा",
    "सराव ऑर्डर निश्चित करा",
    "कार्टन",
    "सकाळ",
    "दुपार",
    "निश्चित",
    "अजून हवेत",
    "कार्टन",
  ],
};
export const sample = {
  qty: 4,
  nick: "",
  deadline: "09:00",
  available: 2,
  confirmed: false,
};
export function makeExercise(index, lang, slide, t) {
  const l = captions[lang],
    card = document.createElement("article");
  card.className = "ticket";
  const add = (tag, text) => {
    const n = document.createElement(tag);
    n.textContent = text;
    card.append(n);
    return n;
  };
  add("small", t.practice);
  add("strong", slide[2]);
  const out = add("output", "");
  out.setAttribute("aria-live", "polite");
  const row = add("div", "");
  row.className = "exercise";
  function field(name, type, value, change) {
    const label = document.createElement("label"),
      i = document.createElement("input");
    label.textContent = name;
    i.type = type;
    i.value = value;
    i.maxLength = 32;
    label.append(i);
    row.append(label);
    i.oninput = () => change(i.value);
    return i;
  }
  function control(text, fn) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = text;
    b.onclick = fn;
    row.append(b);
    return b;
  }
  function refresh() {
    const late = sample.deadline >= "14:00";
    const total = late ? 4800 : 4900;
    const summary = [
      sample.qty + " " + l[6],
      (sample.nick || slide[2]) + " → " + slide[4],
      sample.deadline,
      sample.available +
        " / " +
        sample.qty +
        " · " +
        l[10] +
        " " +
        Math.max(0, sample.qty - sample.available) +
        " " +
        l[11],
      "₹" + total.toLocaleString("en-IN") + " · " + (late ? "14:00" : "08:30"),
      (sample.confirmed ? l[9] + " · " : "") +
        sample.qty +
        " " +
        l[6] +
        " · ₹" +
        total.toLocaleString("en-IN"),
    ];
    out.textContent = summary[index];
    card.classList.toggle("applied", sample.confirmed && index === 5);
  }
  if (index === 0 || index === 3) {
    const key = index === 0 ? "qty" : "available";
    const minus = control("−", () => {
      sample[key] = Math.max(index === 0 ? 1 : 0, sample[key] - 1);
      refresh();
    });
    minus.setAttribute("aria-label", l[index === 0 ? 0 : 3] + " −1");
    const plus = control("+", () => {
      sample[key] = Math.min(9, sample[key] + 1);
      refresh();
    });
    plus.setAttribute("aria-label", l[index === 0 ? 0 : 3] + " +1");
  }
  if (index === 1)
    field(l[1], "text", sample.nick, (v) => {
      sample.nick = v;
      refresh();
    });
  if (index === 2)
    field(l[2], "time", sample.deadline, (v) => {
      if (v) sample.deadline = v;
      refresh();
    });
  if (index === 4) {
    control(l[7], () => {
      sample.deadline = "09:00";
      refresh();
    });
    control(l[8], () => {
      sample.deadline = "14:00";
      refresh();
    });
  }
  if (index === 5)
    control(l[5], () => {
      sample.confirmed = true;
      refresh();
    });
  refresh();
  return card;
}
