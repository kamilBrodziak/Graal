// @ts-check
// Languages. English is the base: every text is written in English first, and any object can carry
// translations next to it as `obj.i18n[lang][field]`. A missing translation falls back to English
// (and is reported by `untranslated` in template.js, so publishing can ask for it).
// Adding a language = one more entry in LANGS; the UI shows one language at a time (a switch).

export const BASE = "en";
// Languages offered when adding one in Settings (any other ISO 639-1 code can be added too)
export const KNOWN_LANGS = [
  { id: "pl", label: "Polski" },
  { id: "de", label: "Deutsch" },
  { id: "fr", label: "Français" },
  { id: "es", label: "Español" },
  { id: "it", label: "Italiano" },
  { id: "cs", label: "Čeština" },
  { id: "nl", label: "Nederlands" },
  { id: "pt", label: "Português" },
  { id: "uk", label: "Українська" },
  { id: "hu", label: "Magyar" },
  { id: "sv", label: "Svenska" },
  { id: "da", label: "Dansk" },
  { id: "no", label: "Norsk" },
  { id: "fi", label: "Suomi" },
  { id: "ja", label: "日本語" },
  { id: "zh", label: "中文" },
  { id: "ko", label: "한국어" },
];
export const DEFAULT_LANGUAGES = [{ id: "pl", label: "Polski" }];

/** The languages in use: English (the base) + the ones from Settings. One array, updated in place. */
export const LANGS = [];
export function setLanguages(list = DEFAULT_LANGUAGES) {
  const seen = new Set([BASE]);
  const extra = (list || []).filter((l) => /^[a-z]{2,3}$/.test(l?.id || "") && !seen.has(l.id) && seen.add(l.id));
  LANGS.splice(
    0,
    LANGS.length,
    { id: BASE, label: "English", short: "EN" },
    ...extra.map((l) => ({
      id: l.id,
      label: l.label || KNOWN_LANGS.find((k) => k.id === l.id)?.label || l.id,
      short: l.id.toUpperCase(),
    })),
  );
  return LANGS;
}
setLanguages();

export const langLabel = (id) => LANGS.find((l) => l.id === id)?.label || id;

const isBase = (lang) => !lang || lang === BASE;

/** The field in this language, or the English one. */
export function tr(obj, key, lang) {
  if (!obj) return undefined;
  if (isBase(lang)) return obj[key];
  const v = obj.i18n?.[lang]?.[key];
  return v !== undefined && v !== null ? v : obj[key];
}

/** True when the field has its own text in this language (always true for English). */
export function hasTr(obj, key, lang) {
  if (isBase(lang)) return true;
  const v = obj?.i18n?.[lang]?.[key];
  return Array.isArray(v) ? v.some((x) => String(x ?? "").trim()) : typeof v === "string" && v.trim() !== "";
}

/** Only the translation (undefined when there is none). English returns the field itself. */
export function ownTr(obj, key, lang) {
  if (isBase(lang)) return obj?.[key];
  return obj?.i18n?.[lang]?.[key];
}

/** Set the field in this language. Empty text removes the translation (back to English). */
export function setTr(obj, key, lang, value) {
  if (isBase(lang)) {
    obj[key] = value;
    return;
  }
  const empty =
    value === undefined ||
    value === null ||
    (typeof value === "string" && value === "") ||
    (Array.isArray(value) && !value.some((x) => String(x ?? "").trim()));
  if (empty) {
    if (obj.i18n?.[lang]) {
      delete obj.i18n[lang][key];
      prune(obj, lang);
    }
    return;
  }
  obj.i18n = obj.i18n || {};
  obj.i18n[lang] = obj.i18n[lang] || {};
  obj.i18n[lang][key] = value;
}

/** A keyed translation inside a map field, e.g. model.i18n.pl.vars[id] or a section's overrides[itemId]. */
export function trIn(obj, key, sub, lang) {
  const own = isBase(lang) ? undefined : obj?.i18n?.[lang]?.[key]?.[sub];
  return own !== undefined && own !== null ? own : obj?.[key]?.[sub];
}
export function ownTrIn(obj, key, sub, lang) {
  return isBase(lang) ? obj?.[key]?.[sub] : obj?.i18n?.[lang]?.[key]?.[sub];
}
export function setTrIn(obj, key, sub, lang, value) {
  if (isBase(lang)) {
    obj[key] = obj[key] || {};
    if (value === undefined || value === null) delete obj[key][sub];
    else obj[key][sub] = value;
    return;
  }
  if (value === undefined || value === null || value === "") {
    const m = obj.i18n?.[lang]?.[key];
    if (!m) return;
    if (Array.isArray(m)) m[sub] = "";
    else delete m[sub];
    if (Array.isArray(m) ? !m.some((x) => String(x ?? "").trim()) : !Object.keys(m).length) delete obj.i18n[lang][key];
    prune(obj, lang);
    return;
  }
  obj.i18n = obj.i18n || {};
  obj.i18n[lang] = obj.i18n[lang] || {};
  const cur = obj.i18n[lang][key];
  if (typeof sub === "number") {
    const arr = Array.isArray(cur) ? cur : [];
    while (arr.length < sub) arr.push("");
    arr[sub] = value;
    obj.i18n[lang][key] = arr;
  } else obj.i18n[lang][key] = { ...(cur || {}), [sub]: value };
}

/** Keep translation arrays in step with the English array (remove / move an entry). */
export function spliceTr(obj, key, index, removeCount, ...insert) {
  for (const lang of Object.keys(obj?.i18n || {})) {
    const arr = obj.i18n[lang]?.[key];
    if (!Array.isArray(arr)) continue;
    while (arr.length < index) arr.push("");
    arr.splice(index, removeCount, ...insert.map(() => ""));
    if (!arr.some((x) => String(x ?? "").trim())) delete obj.i18n[lang][key];
    prune(obj, lang);
  }
}

function prune(obj, lang) {
  if (obj.i18n?.[lang] && !Object.keys(obj.i18n[lang]).length) delete obj.i18n[lang];
  if (obj.i18n && !Object.keys(obj.i18n).length) delete obj.i18n;
}

/** Copy flat translations (i18n of an object) onto the object itself. */
function apply(obj, lang) {
  const L = obj?.i18n?.[lang];
  if (!L) return obj;
  for (const [k, v] of Object.entries(L)) {
    if (typeof v === "string" ? v.trim() !== "" : Array.isArray(v) && v.length) obj[k] = v;
  }
  return obj;
}

/** The template as it reads in this language (a copy; English texts where nothing is translated). */
export function localizeTemplate(t, lang) {
  if (isBase(lang) || !t) return t;
  const c = structuredClone(t);
  apply(c, lang);
  for (const v of c.vars || []) apply(v, lang);
  for (const s of c.sections || []) {
    apply(s, lang);
    for (const it of s.items || []) apply(it, lang);
  }
  return c;
}

/**
 * The model as it reads in this language (a copy). `gameNames` maps a game to its name in this
 * language (games.json `names`).
 */
export function localizeModel(model, lang, gameNames = {}) {
  if (isBase(lang) || !model) return model;
  const m = structuredClone(model);
  const L = model.i18n?.[lang] || {};
  m.game = gameNames[model.game] || model.game;
  for (const k of ["title", "summary", "titleMakerWorld"]) if (typeof L[k] === "string" && L[k].trim()) m[k] = L[k];
  m.vars = { ...(model.vars || {}), ...nonEmpty(L.vars) };
  // a section template's inputs: a text translated, a list of lines line by line
  if (model.inputs || L.inputs) {
    m.inputs = { ...(model.inputs || {}) };
    for (const [k, v] of Object.entries(L.inputs || {})) {
      if (typeof v === "string" && v.trim()) m.inputs[k] = v;
      else if (Array.isArray(v) && Array.isArray(m.inputs[k]))
        m.inputs[k] = m.inputs[k].map((x, i) => (String(v[i] ?? "").trim() ? v[i] : x));
      else if (Array.isArray(v) && v.length && m.inputs[k] === undefined) m.inputs[k] = v;
    }
  }
  m.expansionNotes = { ...(model.expansionNotes || {}), ...nonEmpty(L.expansionNotes) };
  m.upgradeNotes = { ...(model.upgradeNotes || {}), ...nonEmpty(L.upgradeNotes) };
  for (const st of Object.values(m.sections || {})) {
    const S = st.i18n?.[lang];
    if (!S) continue;
    if (typeof S.text === "string" && S.text.trim()) st.text = S.text;
    if (S.overrides) st.overrides = { ...(st.overrides || {}), ...nonEmpty(S.overrides) };
    if (Array.isArray(S.custom))
      st.custom = (st.custom || []).map((x, i) => (String(S.custom[i] ?? "").trim() ? S.custom[i] : x));
  }
  if (m.stats) {
    apply(m.stats, lang); // print settings (the numbers have nothing to translate)
    delete m.stats.i18n;
  }
  for (const f of m.features || []) apply(f, lang);
  for (const u of m.updates || []) apply(u, lang);
  return m;
}

function nonEmpty(map) {
  return Object.fromEntries(Object.entries(map || {}).filter(([, v]) => typeof v === "string" && v.trim()));
}

/** Text worth translating: has letters once {{variables}} and markdown are taken out. */
export function needsWords(text) {
  return /\p{L}/u.test(
    String(text ?? "")
      .replace(/\{\{[^}]*\}\}/g, "")
      .replace(/\]\([^)]*\)/g, "]"),
  );
}
