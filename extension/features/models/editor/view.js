// Model editor · what's kept while the app is open: the open form tab and preview tab, suggestion filters;
// the preview tabs (which site, so which language, each shows).
import { SITES } from "../../publish/sites.js";

export const ui = { editorTab: "basics", pvSite: "printables" };
export const MW_TITLE_MAX = SITES.makerworld.titleMax;
// suggestion filters, kept while the app is open
export const prefs = { ownedOnly: true, expOwnedOnly: true };
// preview tabs: which site (and so which language) each one shows
export const PREVIEWS = [
  { id: "printables", label: "Printables", site: "printables" },
  { id: "makerworld", label: "MakerWorld", site: "makerworld" },
  { id: "forum", label: "Forum", site: "forum" },
  { id: "html", label: "HTML", site: "printables" },
  { id: "bbcode", label: "BBCode", site: "forum" },
];
export const pvSiteOf = (id) => PREVIEWS.find((p) => p.id === id)?.site || "printables";
