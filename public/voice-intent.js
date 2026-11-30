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
const productWords = {
  sugar: ["cheeni", "chini", "चीनी", "sakhar", "saakhar", "साखर"],
  rice: ["chawal", "chaawal", "चावल", "tandul", "तांदूळ"],
  tea: ["chai", "चाय", "chaha", "चहा"],
  "tata tea premium": ["tata tea", "chai", "चाय", "chaha", "चहा"],
  "britannia good day": ["good day", "goodday", "गुड डे", "गुडडे"],
  "good day biscuits": ["good day", "goodday", "गुड डे", "गुडडे"],
  "maggi masala": ["maggi", "मैगी", "मॅगी"],
  "maggi noodles": ["maggi", "मैगी", "मॅगी"],
  "tata salt": ["salt", "namak", "नमक", "mith", "मीठ"],
  "iodised salt": ["salt", "namak", "नमक", "mith", "मीठ"],
  "aashirvaad atta": ["atta", "aata", "आटा", "पीठ"],
  "wheat flour": ["atta", "aata", "आटा", "पीठ"],
};

export function catalogueNames(item, aliases = {}) {
  const name = normalize(item.name);
  return [
    name,
    ...(Object.hasOwn(productWords, name)
      ? productWords[name].filter((word) => !Object.hasOwn(aliases, word))
      : []),
    ...Object.keys(aliases).filter((word) => aliases[word] === item.id),
  ].filter(Boolean);
}

const massUnits = {
  kg: [
    "kg", "kgs", "kilo", "kilos", "kilogram", "kilograms", "किलो", "किलोग्राम", "केजी",
  ],
  g: ["g", "gram", "grams", "gm", "gms", "ग्राम", "ग्रॅम"],
};
const separateMassCount = (source) =>
  normalize(source).replace(
    /\b(\d+)([\p{L}\p{M}]+)/gu,
    (token, count, word) =>
      Object.values(massUnits).some((units) => units.includes(word))
        ? count + " " + word
        : token,
  );

export function spokenMassUnit(source) {
  const words = separateMassCount(source).split(" ");
  return Object.keys(massUnits).find((unit) =>
    words.some(
      (word, i) =>
        massUnits[unit].includes(word) &&
        (word !== "g" || /^\d+$/.test(words[i - 1]) ||
          Object.hasOwn(numbers, words[i - 1])),
    ),
  );
}

export function reviewMass(source, item, qty, term) {
  const mass = spokenMassUnit(source);
  if (!mass) return { qty, term };
  const listedUnit = normalize(item?.unit).split(" ").slice(0, 2).join(" ");
  if (listedUnit === "1 " + mass && !/\d[.,]\d/.test(source))
    return { qty, term: "" };
  return { term: "", unitNeedsReview: true };
}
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
  const text = " " + separateMassCount(transcript) + " ";
  if (
    /\b(?:no|remove|cancel|without|nahi|nahin|nako|instead|actually|rather)\b|नहीं|नको/.test(
      text,
    )
  )
    return null;
  const names = catalogue
    .map((item) => {
      const vocab = catalogueNames(item, aliases);
      const word = vocab
        .filter((name) => name && text.includes(" " + name + " "))
        .sort((a, b) => b.length - a.length)[0];
      return { item, word };
    })
    .filter((x) => x.word);
  names.sort((a, b) => b.word.length - a.word.length);
  if (!names.length) return null;
  const { item, word } = names[0];
  if (names.slice(1).some((other) =>
    other.word === word || !(" " + word + " ").includes(" " + other.word + " "),
  )) return null;
  if (spokenMassUnit(transcript) && /\d[.,]\d/.test(transcript))
    return { itemId: item.id, term: "", unitNeedsReview: true };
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
  return { itemId: item.id, ...reviewMass(transcript, item, q.value, relevant) };
}
function splitUnpunctuated(source, catalogue, aliases) {
  if (/\d[.,]\d/.test(source)) return [];
  const words = separateMassCount(source).split(/ +/);
  const names = [
    ...catalogue.flatMap((item) => catalogueNames(item, aliases)),
  ]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  const products = [];
  for (let i = 0; i < words.length; i++) {
    const name = names.find(
      (n) => words.slice(i, i + n.split(" ").length).join(" ") === n,
    );
    if (name) {
      const width = name.split(" ").length;
      products.push({ start: i, end: i + width });
      i += width - 1;
    }
  }
  if (products.length < 2) return [];
  const hasQuantity = (value) =>
    /^\d+$/.test(value) || Object.hasOwn(numbers, value);
  const prefixQuantity = words.slice(0, products[0].start).some(hasQuantity);
  const boundaries = [0];
  for (let i = 1; i < products.length; i++) {
    const before = products[i - 1].end,
      after = products[i].start;
    if (prefixQuantity) {
      const offset = words.slice(before, after).findIndex(hasQuantity);
      if (offset < 0) return [];
      boundaries.push(before + offset);
    } else boundaries.push(after);
  }
  boundaries.push(words.length);
  const proposals = boundaries.slice(0, -1).map((start, i) => {
    const source = words.slice(start, boundaries[i + 1]).join(" ");
    const intent = interpretLocally(source, catalogue, aliases);
    return { source, ...intent };
  });
  return proposals.every((line) => line.itemId) ? proposals : [];
}

export function localShoppingList(transcript, catalogue, aliases = {}) {
  const groups = transcript.split(
    /[;\n!?।]+|(?<!\d)[,.]|[,.](?!\d)|\b(?:and then|and|also|then|aur|aani)\b|(?:^|\s)(?:और|आणि|अन्)(?=\s|$)/giu,
  );
  const rows = [];
  for (const group of groups) {
    const source = group.trim();
    if (!source || /^(please|thanks|thank you|चाहिए|पाहिजे|द्या)$/i.test(source))
      continue;
    const intent = interpretLocally(source, catalogue, aliases);
    if (intent) rows.push({ source, ...intent });
    else {
      const proposals = splitUnpunctuated(source, catalogue, aliases);
      rows.push(...(proposals.length ? proposals : [{ source }]));
    }
    if (rows.length >= 30) break;
  }
  return rows.length > 30
    ? [
        ...rows.slice(0, 29),
        {
          source: rows
            .slice(29)
            .map((row) => row.source)
            .join("; "),
        },
      ]
    : rows;
}

export function validateVoiceAliases(value, catalogue) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const ids = new Set(catalogue.map((item) => item.id));
  return Object.fromEntries(
    Object.entries(value)
      .slice(0, 60)
      .filter(
        ([alias, id]) =>
          alias.length >= 2 &&
          alias.length <= 40 &&
          ids.has(id) &&
          !Object.hasOwn(Object.prototype, alias),
      )
      .map(([alias, id]) => [normalize(alias), id])
      .filter(([alias]) => alias),
  );
}

export function spokenQuantity(source, productNames = []) {
  if (/\d[.,]\d/.test(source)) return undefined;
  let text = " " + normalize(source) + " ";
  if (
    /\b(?:no|remove|cancel|without|nahi|nahin|nako|instead|actually|rather)\b|नहीं|नको/.test(
      text,
    )
  )
    return undefined;
  for (const name of productNames.map(normalize).filter(Boolean)) {
    text = text.replace(" " + name + " ", " ");
  }
  const values = text
    .trim()
    .split(/ +/)
    .map((word) =>
      /^\d+$/.test(word)
        ? Number(word)
        : Object.hasOwn(numbers, word)
          ? numbers[word]
          : undefined,
    )
    .filter((value) => value !== undefined);
  return values.length === 1 && values[0] >= 1 && values[0] <= 999
    ? values[0]
    : undefined;
}
