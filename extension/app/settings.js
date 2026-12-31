// @ts-check
// settings.json: its defaults and what a loaded copy is completed with. Shared by the app (state.js) and the
// read-only workspace a site panel opens (workspace.js).
import { SITES } from "../features/publish/sites.js";
import { BASE, setLanguages, DEFAULT_LANGUAGES } from "../core/lang.js";
import { DEFAULT_RATES, CURRENCIES, DEFAULT_SLEEVES } from "../features/games/costs.js";
import { FEATURE_DEFAULTS } from "./features.js";

/** Settings › Look. */
export const THEMES = ["system", "light", "dark"];

export const DEFAULT_SETTINGS = {
  printablesUserId: "",
  makerworldHandle: "",
  publishUrls: { printables: SITES.printables.newUrl, makerworld: SITES.makerworld.newUrl, forum: SITES.forum.newUrl },
  // Settings › Publishing › Tips: your tip link, the template's Tip link variable (features/models/tips.js)
  tipUrl: "",
  // the language of the app itself (Settings › App language): the components' labels (core/ui/component/labels.js)
  uiLanguage: "en",
  // Settings › Look: light, dark or as the system (THEMES)
  theme: "system",
  // the languages besides English (Settings › Languages), and the one each site gets (preview, publish)
  languages: DEFAULT_LANGUAGES,
  langs: { printables: "en", makerworld: "en", forum: "pl" },
  // Games page prices: the currencies you use, the default one (new prices, totals), NBP rates per
  // purchase date (fetched automatically), and these rates (PLN per unit) when NBP has none
  currencies: [...CURRENCIES],
  currency: "PLN",
  // tax added to shipping shown without it (Gamefound): your country's rate (it depends on where it's delivered)
  shippingTax: 23,
  // 04/11/25 on a shop's page, when nothing there says which number is the month: "dmy" (3 October) or "mdy" (April 11)
  dateOrder: "dmy",
  // a sell offer's suggested price: this share (%) of what you paid for what it sells (Sell › an offer › Price)
  sellShare: 60,
  // Sell › Consider selling: how much each factor counts, the games never suggested (features/sell/consider.js
  // formulaOf completes it; null: as Graal comes)
  sellFormula: null,
  // an edited photo's file (features/models/photo-edits.js MODES): your models' photos, sale offers' photos
  photoEdits: { models: "copy", sell: "copy" },
  autoRates: true,
  rates: { ...DEFAULT_RATES },
  // Settings › Materials (in the default currency): sleeve products, filament per kg, the filaments you print with, the brand suggested first
  // (features/filaments/filaments.js)
  sleeves: null,
  filamentPerKg: null,
  filaments: [],
  filamentBrand: "",
  // the slicer Slice uses for a 3MF whose own isn't installed ("": the first found; features/slicing/slicers.js SLICERS)
  slicer: "",
  // says what slicing does on this computer before it starts (off: "Slice and don't ask again")
  sliceAsk: true,
  // the slicing script stays in the Graal folder (off: saved to Downloads for each run and removed; features/slicing/script.js)
  sliceKeep: false,
  // updating your 3MFs with your presets (features/presets): the printer and print settings for all of them ("bambu/printer"
  // -> name; none: each 3MF's own), another filament in one's place ("bambu/filament/<name>" -> name), and whether each
  // 3MF's copy is kept first
  presetAll: {},
  presetMap: {},
  presetBackup: true,
  // Games › Card counts…: the lists read (own, preordered, prevowned, wishlist; features/games/games-data.js CARD_LISTS)
  cardsFrom: ["own"],
  // the Stats page: the statistics you turned off (⚙ Customize; their ids) and what a play may cost you (Plays to
  // your target; null: not set)
  statsHidden: [],
  statsPlayTarget: null,
  // the filters you saved under a name, of every page (app/page-filters.js): { id, page, name, filters, currency? }
  filterSets: [],
  // Posts (Stats › Posts, Buy › Want to buy; features/posts/posts-data.js): the parts a summary has, whether it shows
  // prices, and the language each place gets (one missing: the forum's; BGG: English)
  postParts: { bought: true, sold: true, played: true, waiting: false },
  postPrices: false,
  postLangs: {},
  // Sync by itself when the app opens: "manual" (never), "week", "month" (features/sync/sync.js syncDue)
  syncEvery: "manual",
  lastSync: "",
  // Settings › Features: parts of Graal you turn on or off (orders, sell, buy, models, myModels, privacy: app/features.js;
  // forumEditor: the rich editor on phpBB forums; quoteSpoilerOver: a post quoted in a reply longer than this many
  // characters goes into a spoiler – features/forum-editor/quote-reply.js)
  features: { ...FEATURE_DEFAULTS, forumEditor: false, quoteSpoilerOver: 1500 },
  // the version that last opened (features/update/update-data.js afterUpdate): a newer one shows What's new once
  seenVersion: "",
};

/** settings.json as read (or null) -> complete settings (defaults filled in, nested ones too). */
export function withDefaults(saved) {
  const s = { ...DEFAULT_SETTINGS, ...(saved || {}) };
  s.publishUrls = { ...DEFAULT_SETTINGS.publishUrls, ...(s.publishUrls || {}) };
  s.langs = { ...DEFAULT_SETTINGS.langs, ...(s.langs || {}) };
  s.photoEdits = { ...DEFAULT_SETTINGS.photoEdits, ...(s.photoEdits || {}) };
  s.postParts = { ...DEFAULT_SETTINGS.postParts, ...(s.postParts || {}) };
  s.postLangs = { ...(s.postLangs || {}) };
  s.rates = { ...DEFAULT_SETTINGS.rates, ...(s.rates || {}) };
  s.features = { ...DEFAULT_SETTINGS.features, ...(s.features || {}) };
  s.filaments = Array.isArray(s.filaments) ? s.filaments : [];
  if (!Array.isArray(s.sleeves)) s.sleeves = structuredClone(DEFAULT_SLEEVES);
  // the built-in sleeves saved before they had a thickness get theirs (one you cleared stays empty: null)
  for (const p of s.sleeves) {
    const builtIn = DEFAULT_SLEEVES.find((d) => d.id === p.id);
    if (builtIn && p.microns === undefined) p.microns = builtIn.microns;
  }
  applyLanguages(s);
  return s;
}

/** Make the settings' languages the ones offered everywhere; a site whose language was removed gets English. */
export function applyLanguages(s) {
  const langs = setLanguages(s.languages);
  for (const [site, l] of Object.entries(s.langs)) if (!langs.some((x) => x.id === l)) s.langs[site] = BASE;
}
