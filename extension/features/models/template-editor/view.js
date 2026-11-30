// Template editor · kept while the app is open: the open tab and preview tab; the preview tabs.
export const ui = { templateTab: "title", pvSite: "printables" };
export const PREVIEWS = [
  { id: "printables", label: "Printables", site: "printables" },
  { id: "makerworld", label: "MakerWorld", site: "makerworld" },
  { id: "forum", label: "Forum", site: "forum" },
  { id: "html", label: "HTML", site: "printables" },
  { id: "bbcode", label: "BBCode", site: "forum" },
];
export const pvSiteOf = (id) => PREVIEWS.find((p) => p.id === id)?.site || "printables";
