// @ts-check
// Naming helpers: STL file names -> readable parts and features, titles, tags, versions, dates.

const ACCESSORY = new Set([
  "cover",
  "covers",
  "shelf",
  "shelves",
  "divider",
  "dividers",
  "stand",
  "stands",
  "spacer",
  "spacers",
  "lid",
  "lids",
  "insert",
  "filler",
]);
const CONTAINER = new Set([
  "holder",
  "holders",
  "tray",
  "trays",
  "box",
  "tower",
  "towers",
  "dashboard",
  "organizer",
  "organiser",
  "rack",
  "case",
]);

/**
 * Parse one model file name.
 * "Workers_VP_Player_Count_Holder_3_Players.stl" -> { key: "Workers_VP_Player_Count_Holder", variant: "3 Players", count: 1, ... }
 */
export function parsePart(fileName) {
  const ext = (fileName.match(/\.([a-z0-9]+)$/i)?.[1] || "").toLowerCase();
  let base = fileName.replace(/\.[a-z0-9]+$/i, "");
  let tokens = base.split(/[_\s]+/).filter(Boolean);
  let count = 1;
  let countLabel = "";
  let optional = false;
  let asNeeded = false;
  const kept = [];
  for (const t of tokens) {
    let m;
    if ((m = t.match(/^x(\d+)$/i))) {
      count = Number(m[1]);
      countLabel = `×${count}`;
    } else if (/^x(x|n|xy|y)$/i.test(t)) {
      asNeeded = true;
      countLabel = "as many as needed";
    } else if (/^optional$/i.test(t)) {
      optional = true;
    } else kept.push(t);
  }
  tokens = kept;
  const lower = tokens.map((t) => t.toLowerCase());
  let accessory = null;
  let cut = tokens.length;
  const accIdx = lower.findIndex((t, i) => i > 0 && ACCESSORY.has(t));
  if (accIdx > 0) {
    accessory = lower[accIdx].replace(/s$/, "").replace(/ve$/, "f");
    cut = accIdx;
  }
  // group key: everything up to (and including) the last container word before the cut
  let keyEnd = cut;
  for (let i = cut - 1; i >= 0; i--) {
    if (CONTAINER.has(lower[i])) {
      keyEnd = i + 1;
      break;
    }
  }
  const keyTokens = tokens.slice(0, keyEnd);
  const variantTokens = tokens.slice(keyEnd, cut).concat(accessory ? tokens.slice(cut + 1) : []);
  return {
    file: fileName,
    ext,
    key: keyTokens.join("_"),
    title: prettyTokens(keyTokens),
    variant: variantTokens.length ? prettyTokens(variantTokens, false) : "",
    accessory,
    count,
    countLabel,
    optional,
    asNeeded,
  };
}

function prettyTokens(tokens, capitalizeFirst = true) {
  const words = tokens.map((t, i) => {
    if (/^\d/.test(t)) return t;
    if (/^[A-Z0-9]{2,4}$/.test(t)) return t; // VP, SG, VIP, ISS
    const w = t.toLowerCase();
    return i === 0 && capitalizeFirst ? w[0].toUpperCase() + w.slice(1) : w;
  });
  return words.join(" ");
}

/** Readable single part label, e.g. "Resources holder cover ×2". */
export function prettyPartName(fileName) {
  const p = parsePart(fileName);
  const bits = [p.title];
  if (p.variant) bits.push(p.variant);
  if (p.accessory) bits.push(p.accessory);
  let s = bits.join(" ").trim();
  if (p.countLabel) s += ` (${p.countLabel})`;
  if (p.optional) s += " (optional)";
  return s;
}

/** Group parts into features (one per holder, with its covers/shelves/variants). */
export function groupParts(fileNames) {
  const groups = new Map();
  for (const f of fileNames) {
    const p = parsePart(f);
    const key = p.key.toLowerCase();
    if (!groups.has(key)) groups.set(key, { key, title: p.title, parts: [] });
    groups.get(key).parts.push(p);
  }
  return [...groups.values()].map((g) => ({
    title: g.title,
    parts: g.parts.map((p) => p.file),
    summary: describeGroup(g.parts),
  }));
}

function describeGroup(parts) {
  const acc = new Map();
  const variants = [];
  for (const p of parts) {
    if (p.accessory) acc.set(p.accessory, (acc.get(p.accessory) || 0) + (p.asNeeded ? 0 : p.count));
    else if (p.variant) variants.push(p.variant);
  }
  const bits = [];
  if (variants.length) bits.push(variants.join(", "));
  for (const [a, n] of acc) bits.push(n > 1 ? `${n} ${a === "shelf" ? "shelves" : a + "s"}` : a);
  return bits.join(" · ");
}

export function partCount(fileNames) {
  let n = 0;
  for (const f of fileNames) n += parsePart(f).asNeeded ? 1 : parsePart(f).count;
  return n;
}

/* ---------- titles ---------- */

/** @type {[RegExp, string][]} */
const SHORTEN_STEPS = [
  [/\s*\/\s*Organi[sz]er\b/i, ""],
  [/\s+Board\s*Game\b/i, ""],
  [/\s+Organi[sz]er\b/i, ""],
  [/\s*\([^)]*\)/, ""],
  [/\s+Edition\b/i, ""],
  [/\s+Insert\b/i, ""],
];

export function shortenTitle(title, max = 50) {
  let t = String(title || "")
    .trim()
    .replace(/\s+/g, " ");
  for (const [re, rep] of SHORTEN_STEPS) {
    if (t.length <= max) break;
    t = t.replace(re, rep).replace(/\s+/g, " ").trim();
  }
  if (t.length > max) {
    t = t.slice(0, max + 1);
    const sp = t.lastIndexOf(" ");
    t = (sp > max * 0.6 ? t.slice(0, sp) : t.slice(0, max)).replace(/[\s/+:,-]+$/, "");
  }
  return t;
}

/** Guess the game name from a published title. */
export function gameFromTitle(title) {
  let t = String(title || "");
  t = t.replace(/\s*\+.*$/, ""); // "+ 2 expansions ..."
  t = t.replace(/\s*\(.*$/, "");
  t = t.replace(/\b(board\s*game|insert|organi[sz]er|all\s+in|with save system)\b.*$/i, "");
  t = t.replace(/[\s/:+-]+$/, "").trim();
  return t || String(title || "").trim();
}

/* ---------- tags ---------- */

const STOP = new Set(["the", "of", "a", "an", "and", "in", "on", "for", "to", "ad", "a.", "d."]);
const EDITION_WORDS =
  /\b(special|deluxe|collector'?s|big box|legendary|ultimate|all in|retail|kickstarter|second|2nd|edition|box)\b/gi;

export const GENERIC_TAGS = [
  "insert",
  "organizer",
  "organiser",
  "board game",
  "boardgame",
  "board game insert",
  "board game organizer",
  "boardgame insert",
  "boardgame organizer",
  "board game organiser",
  "game insert",
  "game organizer",
  "board game storage",
  "box insert",
  "storage",
  "tabletop",
  "board",
  "game",
];

function cleanWords(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

export function gameTagVariants(game) {
  const words = cleanWords(game);
  const out = [];
  const add = (s) => s && !out.includes(s) && out.push(s);
  if (!words.length) return out;
  const full = words.join(" ");
  add(full);
  const base = cleanWords(String(game).replace(EDITION_WORDS, " ")).join(" ");
  add(base);
  for (let i = 1; i < words.length; i++) {
    const pre = words.slice(0, i);
    if (pre.length === 1 && STOP.has(pre[0])) continue;
    add(pre.join(" "));
  }
  // trailing chunks ("special edition", "rico special")
  if (words.length > 2) add(words.slice(-2).join(" "));
  for (const w of words) if (!STOP.has(w) && w.length > 2) add(w);
  add(words.join(""));
  if (base) {
    add(`${base} insert`);
    add(`${base} organizer`);
    add(`${base} board game`);
  }
  return out;
}

/** How many tags a site takes (MakerWorld: 10); a site not listed takes them all. */
export const TAG_LIMITS = { makerworld: 10 };

/** The insert tags every model gets first: what someone looking for an insert searches for. */
const INSERT_TAGS = ["board game insert", "insert", "organizer", "board game organizer"];

/**
 * The tags in the order they matter, so a site's limit keeps the important ones: the game (its name, "<game> insert",
 * "<game> organizer", the edition's full name), the insert tags, then yours, then "board game" and the game's other forms (its words,
 * its shorter names) and the generic ones. Printables gets "_" instead of spaces.
 */
export function buildTags(
  game,
  { extra = [], removed = [], site = "makerworld", max = TAG_LIMITS[site] ?? Infinity } = {},
) {
  const rm = new Set(removed.map((t) => t.toLowerCase().replace(/_/g, " ")));
  const variants = gameTagVariants(game);
  const full = cleanWords(game).join(" ");
  const base = cleanWords(String(game || "").replace(EDITION_WORDS, " ")).join(" ") || full;
  const first = base ? [base, `${base} insert`, `${base} organizer`, full] : [];
  // an imported listing's tags are all "yours": the ones made here anyway keep their own place
  const made = new Set([...variants, ...GENERIC_TAGS]);
  const yours = extra.map((x) => x.toLowerCase().trim()).filter((x) => !made.has(x.replace(/_/g, " ")));
  const all = [];
  for (const t of [
    ...first,
    ...INSERT_TAGS,
    ...yours,
    "board game",
    base && `${base} board game`,
    ...variants,
    ...GENERIC_TAGS,
  ]) {
    const k = t.replace(/_/g, " ").trim();
    if (k && !rm.has(k) && !all.includes(k)) all.push(k);
  }
  const out = site === "printables" ? all.map((t) => t.replace(/\s+/g, "_")) : all;
  return out.slice(0, max);
}

/* ---------- versions & dates ---------- */

export function currentVersion(updates) {
  const vs = (updates || []).map((u) => u.version).filter(Boolean);
  return vs.sort(compareVersions).pop() || "1.0";
}

export function compareVersions(a, b) {
  const pa = String(a).split(".").map(Number);
  const pb = String(b).split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
}

export function nextVersion(updates, major) {
  const [ma, mi] = currentVersion(updates)
    .split(".")
    .map((x) => Number(x) || 0);
  return major ? `${ma + 1}.0` : `${ma}.${(mi || 0) + 1}`;
}

export function todayIso(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** "2026-11-01" -> "01.11.2026" */
export function formatDate(iso) {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : String(iso || "");
}

/** "01.11.2026" -> "2026-11-01" */
export function parseDate(s) {
  const m = String(s || "").match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : "";
}

export function slugify(s) {
  return (
    // accents dropped (ł too): "Wsiąść do pociągu" -> wsiasc-do-pociagu, not wsi-do-poci-gu
    String(s || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[łŁ]/g, "l")
      .toLowerCase()
      .replace(/[’']/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .replace(/^(.{0,60})(-.*)?$/, "$1") || "model"
  );
}

/** Minimum print bed from part footprints: longest side × largest short side, rounded up. */
export function minBed(footprints) {
  let long = 0;
  let short = 0;
  for (const [a, b] of footprints) {
    long = Math.max(long, Math.max(a, b));
    short = Math.max(short, Math.min(a, b));
  }
  return long ? [Math.ceil(long - 0.05), Math.ceil(short - 0.05)] : null;
}

/** Smallest square bed that fits the biggest part diagonally (rough helper hint). */
export function diagonalSquare(footprints) {
  let s = 0;
  for (const [a, b] of footprints) s = Math.max(s, Math.min(Math.max(a, b), (a + b) / Math.SQRT2));
  return Math.ceil(s);
}

export const DEFAULT_TITLE_PATTERN = "{{game}}{{expansions}} Insert / Organizer";

/** What {{expansions}} becomes: " ALL IN" when the model is marked all-in, " + 2 exp." for expansions, else "". */
export function expansionsPart(count, allIn = false) {
  return allIn ? " ALL IN" : count > 0 ? ` + ${count} exp.` : "";
}

/** Generated model title from the template's title pattern ({{game}}, {{expansions}}). */
export function autoTitle(game, { count = 0, allIn = false } = {}, pattern = DEFAULT_TITLE_PATTERN) {
  return (pattern || DEFAULT_TITLE_PATTERN)
    .replace(/\{\{\s*game\s*\}\}/g, String(game || "").trim())
    .replace(/\{\{\s*expansions\s*\}\}/g, expansionsPart(count, allIn))
    .replace(/\s{2,}/g, " ")
    .trim();
}

const FOLDER_STOP = new Set([
  "insert",
  "inserts",
  "organizer",
  "organiser",
  "board",
  "game",
  "boardgame",
  "the",
  "of",
  "and",
  "all",
  "in",
  "a",
]);
const folderWords = (s) =>
  new Set(
    String(s ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .split(" ")
      .filter((w) => w && !FOLDER_STOP.has(w)),
  );

/**
 * The model folder that belongs to a game. A folder counts when it has every word of one of the names
 * (the game, its BGG name…), ignoring filler like "board game" / "insert". Picks the folder with exactly
 * those words, otherwise the only folder that has them all (if it isn't much longer than the name).
 * Returns null when it would be a guess, e.g. between "Big Box" and "Deluxe" folders of one game.
 */
export function matchFolder(names, folders) {
  const queries = names.map(folderWords).filter((q) => q.size);
  const candidates = [];
  for (const f of folders) {
    const F = folderWords(f);
    if (!F.size) continue;
    let exact = false;
    let score = 0;
    for (const Q of queries) {
      if (![...Q].every((w) => F.has(w))) continue;
      exact ||= Q.size === F.size;
      score = Math.max(score, Q.size / F.size);
    }
    if (score) candidates.push({ f, exact, score });
  }
  const exact = candidates.filter((c) => c.exact);
  if (exact.length) return exact.length === 1 ? exact[0].f : null;
  return candidates.length === 1 && candidates[0].score >= 0.5 ? candidates[0].f : null;
}
