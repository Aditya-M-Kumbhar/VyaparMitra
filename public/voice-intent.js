const numbers = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  ek: 1,
  do: 2,
  don: 2,
  teen: 3,
  tin: 3,
  char: 4,
  chaar: 4,
  paanch: 5,
  pach: 5,
  एक: 1,
  दो: 2,
  दोन: 2,
  तीन: 3,
  चार: 4,
  पाँच: 5,
  पाच: 5,
  छह: 6,
  सहा: 6,
  सात: 7,
  आठ: 8,
  नौ: 9,
  नऊ: 9,
  दस: 10,
  दहा: 10,
};
export const normalize = (value) =>
  String(value || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[०-९]/g, (x) => String(x.charCodeAt(0) - 0x966))
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
const packWords = new Set([
  "pack",
  "packs",
  "packet",
  "packets",
  "unit",
  "units",
  "piece",
  "pieces",
  "box",
  "boxes",
  "carton",
  "cartons",
  "cartoon",
  "cartoons",
  "kartoon",
  "kartoons",
  "karton",
  "kartons",
  "पैक",
  "पॅक",
  "बॉक्स",
  "डब्बा",
  "डब्बे",
  "डबा",
  "खोका",
  "कार्टन",
  "कार्टून",
]);
export function labelFor(term, language) {
  const key = normalize(term);
  if (
    /^([ck]artoons?|[ck]artons?|boxes?|कार्टन|कार्टून|बॉक्स|डब्ब[ाे]|डबा|खोका)$/.test(
      key,
    )
  )
    return { en: "box", hi: "डिब्बा", mr: "खोका" }[language];
  if (/^(packs?|packets?|पैक|पॅक)$/.test(key))
    return { en: "pack", hi: "पैक", mr: "पॅक" }[language];
  return "";
}
export function interpretLocally(transcript, catalogue, aliases = {}) {
  const text = " " + normalize(transcript) + " ";
  if (
    /\b(?:no|remove|cancel|without|nahi|nahin|nako|instead|actually|rather)\b|नहीं|नको/.test(
      text,
    )
  )
    return null;
  const names = catalogue
    .map((item) => {
      const vocab = [
        normalize(item.name),
        ...Object.entries(aliases)
          .filter(([, id]) => id === item.id)
          .map(([name]) => normalize(name)),
      ];
      const word = vocab
        .filter((name) => name && text.includes(" " + name + " "))
        .sort((a, b) => b.length - a.length)[0];
      return { item, word };
    })
    .filter((x) => x.word);
  if (names.length !== 1) return null;
  const { item, word } = names[0];
  const parts = text
    .replace(" " + word + " ", " ")
    .trim()
    .split(/\s+/);
  const quantities = parts
    .map((word, index) => ({
      index,
      value: /^\d+$/.test(word)
        ? Number(word)
        : Object.hasOwn(numbers, word)
          ? numbers[word]
          : null,
    }))
    .filter((x) => x.value !== null);
  if (
    quantities.length !== 1 ||
    quantities[0].value < 1 ||
    quantities[0].value > 999
  )
    return null;
  const q = quantities[0],
    following = parts[q.index + 1],
    preceding = parts[q.index - 1];
  const term =
    packWords.has(preceding) && !packWords.has(following)
      ? preceding
      : following || "";
  const filler =
    /^(please|thanks|for|of|the|के|चाहिए|पाहिजे|द्या|मला|चाहिये|chahiye|pahije)$/;
  const relevant = term && !filler.test(term) ? term : "";
  return { itemId: item.id, qty: q.value, term: relevant };
}
