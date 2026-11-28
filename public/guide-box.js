import { words } from "./onboarding-copy.js";
const labels = {
  en: [
    "Ask about this step",
    "Your question goes to Groq. Leave out personal or order details.",
    "Ask",
    "The live guide is unavailable. Here’s the walkthrough for this step.",
    "Thinking…",
  ],
  hi: [
    "इस चरण के बारे में पूछें",
    "सवाल Groq को जाएगा। निजी या ऑर्डर की जानकारी न लिखें।",
    "पूछें",
    "लाइव गाइड अभी उपलब्ध नहीं है। इस चरण की जानकारी नीचे है।",
    "सोच रहे हैं…",
  ],
  mr: [
    "या टप्प्याबद्दल विचारा",
    "प्रश्न Groq कडे पाठवला जाईल. वैयक्तिक किंवा ऑर्डरची माहिती लिहू नका.",
    "विचारा",
    "लाइव्ह मार्गदर्शक उपलब्ध नाही. या टप्प्याची माहिती खाली दिली आहे.",
    "विचार करत आहे…",
  ],
};
export function guideBox(lang, index) {
  const t = labels[lang],
    box = document.createElement("details");
  box.className = "guide-box";
  const summary = document.createElement("summary");
  summary.textContent = t[0];
  const form = document.createElement("form"),
    input = document.createElement("input"),
    submit = document.createElement("button"),
    info = document.createElement("small"),
    answer = document.createElement("p");
  input.required = true;
  input.maxLength = 400;
  input.setAttribute("aria-label", t[0]);
  submit.textContent = t[2];
  info.textContent = t[1];
  answer.setAttribute("role", "status");
  form.append(info, input, submit, answer);
  box.append(summary, form);
  form.onsubmit = async (e) => {
    e.preventDefault();
    submit.disabled = true;
    answer.textContent = t[4];
    try {
      const r = await fetch("/api/guide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lang, question: input.value }),
      });
      if (!r.ok) throw Error();
      answer.textContent = (await r.json()).answer;
    } catch {
      answer.textContent = t[3] + " " + words[lang].slides[index][1];
    } finally {
      submit.disabled = false;
    }
  };
  return box;
}
