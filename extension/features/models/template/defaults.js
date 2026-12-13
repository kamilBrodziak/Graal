// @ts-check
// Description templates · the sites, automatic variables, section kinds and the default template (with its forum sections).

/** Where a section can show; a section without `sites` shows everywhere. */
export const PUBLISH_SITES = [
  { id: "printables", label: "Printables" },
  { id: "makerworld", label: "MakerWorld" },
  { id: "forum", label: "Forum" },
];
export const showsOn = (sec, site) => !site || !Array.isArray(sec.sites) || sec.sites.includes(site);

// forum post title; the template's forumTitlePattern wins
export const DEFAULT_FORUM_TITLE = "Inserts - {{game}}";
export const DEFAULT_FORUM_TITLE_I18N = { pl: { forumTitlePattern: "Inserty - {{game}}" } };
// links section: lower-case site names, MakerWorld first (as in the forum posts)
export const LINK_SITES = [
  { id: "makerworld", name: "makerworld" },
  { id: "printables", name: "printables" },
];

/** Variables filled automatically from the model's files/stats (not edited in the template). */
export const AUTO_VARS = [
  { id: "game", label: "Game" },
  { id: "filament", label: "Filament (g)" },
  { id: "bedX", label: "Min. bed X (mm)" },
  { id: "bedY", label: "Min. bed Y (mm)" },
  { id: "parts", label: "Printed parts" },
  { id: "plates", label: "Plates" },
  { id: "printSettings", label: "Print settings" },
  // the game's box (Games › General: your edition's on BGG, else the size most of its editions have)
  { id: "box", label: "Box size" },
];

export const SECTION_KINDS = ["text", "list", "features", "updates", "links", "plans"];

/** The preview tabs (the model page's and the template page's): which site each shows, so which language. */
export const PREVIEWS = [
  { id: "printables", site: "printables" },
  { id: "makerworld", site: "makerworld" },
  { id: "forum", site: "forum" },
  { id: "html", site: "printables" },
  { id: "bbcode", site: "forum" },
];
export const pvSiteOf = (id) => PREVIEWS.find((p) => p.id === id)?.site || "printables";

/** A new section of this kind, as the template page adds it (links and plans: the forum only). */
export function newSection(kind, id) {
  const fresh = {
    list: { id, kind, heading: "New section", items: [{ id: "@custom" }] },
    text: { id, kind, heading: "New section", text: "" },
    features: { id, kind, heading: "What's included", itemFormat: "**{{title}}** – {{text}}" },
    updates: { id, kind, heading: "Update {{date}} – version {{version}}", headingNoVersion: "Update {{date}}" },
    links: { id, kind, heading: "", itemFormat: "[{{site}}]({{url}})", sites: ["forum"] },
    plans: {
      id,
      kind,
      heading: "Plans:",
      filter: "new",
      itemFormat: "**{{game}}**{{expansions}} – {{text}}",
      spoiler: true,
      sites: ["forum"],
    },
  };
  return fresh[kind] || { id, kind, heading: "New section" };
}

/** A section id not used yet in the template ("section5"). */
export function freeSectionId(template) {
  const ids = new Set(template.sections.map((s) => s.id));
  let n = template.sections.length + 1;
  while (ids.has(`section${n}`)) n++;
  return `section${n}`;
}

/** True when the template has the forum's own sections (the links or the plans). */
export const hasForumSections = (template) => template.sections.some((s) => s.kind === "links" || s.kind === "plans");

/** Adds the forum sections (intro and links at the top, plans and a closing line at the bottom) and the forum title. */
export function addForumSections(template) {
  const f = forumSections();
  const ids = new Set(template.sections.map((s) => s.id));
  template.sections.unshift(...f.top.filter((s) => !ids.has(s.id)));
  template.sections.push(...f.bottom.filter((s) => !ids.has(s.id)));
  if (template.forumTitlePattern) return;
  template.forumTitlePattern = DEFAULT_FORUM_TITLE;
  template.i18n = template.i18n || {};
  for (const [lang, tr] of Object.entries(DEFAULT_FORUM_TITLE_I18N))
    template.i18n[lang] = { ...(template.i18n[lang] || {}), ...tr };
}

/** Sections for the forum post (also offered as one button in the template editor). */
export function forumSections() {
  return {
    top: [
      {
        id: "forumIntro",
        kind: "text",
        heading: "",
        sites: ["forum"],
        text: "Hi! I've just published an insert for **{{game}}**:",
        i18n: { pl: { text: "Cześć! Dodałem dzisiaj insert do **{{game}}**:" } },
      },
      { id: "links", kind: "links", heading: "", sites: ["forum"], itemFormat: "[{{site}}]({{url}})" },
    ],
    bottom: [
      {
        id: "plansUpdates",
        kind: "plans",
        filter: "update",
        heading: "Future updates:",
        i18n: { pl: { heading: "Przyszłe aktualizacje:" } },
        itemFormat: "**{{game}}**{{expansions}} – {{text}}",
        spoiler: true,
        sites: ["forum"],
      },
      {
        id: "plansNew",
        kind: "plans",
        filter: "new",
        heading: "Plans:",
        i18n: { pl: { heading: "Plany:" } },
        itemFormat: "**{{game}}**{{expansions}} – {{text}}",
        spoiler: true,
        sites: ["forum"],
      },
      {
        id: "forumOutro",
        kind: "text",
        heading: "",
        sites: ["forum"],
        text: "",
        suggestions: ["Have a nice weekend ;)"],
        i18n: { pl: { suggestions: ["Miłego weekendu ;)"] } },
      },
    ],
  };
}

export function defaultTemplate() {
  const forum = forumSections();
  const t = {
    version: 1,
    name: "Board game insert",
    // generated model title (until a model switches on Custom title); see autoTitle in text.js
    titlePattern: "{{game}}{{expansions}} Insert / Organizer",
    forumTitlePattern: DEFAULT_FORUM_TITLE,
    i18n: structuredClone(DEFAULT_FORUM_TITLE_I18N),
    savedAt: new Date().toISOString(),
    vars: [
      { id: "sleeves", label: "Sleeves", default: "designed for 70 micron sleeves (I use Sloyca)" },
      { id: "supportsNeeded", label: "Supports needed", default: "not needed" },
      { id: "lidLift", label: "Lid lift", default: "none" },
      { id: "bedNote", label: "Print bed note (optional)", default: "" },
    ],
    sections: [
      {
        id: "intro",
        kind: "text",
        heading: "",
        text: "Hi! In case you don't know my *insert philosophy*: I design modular inserts that cut down setup time and save space on the table. Saving filament isn't my top priority, but I trim it wherever I can.",
      },
      {
        id: "support",
        kind: "text",
        heading: "Support my work",
        text: "If you like my inserts, you can support new designs with a [donation via PayPal](https://www.paypal.com/donate/?hosted_button_id=J2YS7MREH8MU8). Thank you!\n\nNeed a commercial licence for this model? You'll find it on my Printables club page.",
      },
      {
        id: "glance",
        kind: "list",
        heading: "At a glance",
        items: [
          { id: "filament", text: "🧵 **Filament:** about {{filament}} g", on: true },
          { id: "bed", text: "📐 **Minimum print bed:** {{bedX}} × {{bedY}} mm", on: true },
          { id: "parts", text: "🧩 **Parts:** {{parts}} to print, {{plates}} plates in the 3MF", on: true },
          { id: "supportsNeeded", text: "🛠️ **Supports:** {{supportsNeeded}}", on: true },
          { id: "lidLift", text: "📦 **Lid lift:** {{lidLift}}", on: true },
          { id: "@custom" },
        ],
      },
      {
        id: "updates",
        kind: "updates",
        heading: "Update {{date}} – version {{version}}",
        headingNoVersion: "Update {{date}}",
      },
      {
        id: "notes",
        kind: "list",
        heading: "Important notes",
        items: [
          { id: "lid", text: "My inserts have **no lid lift** unless stated otherwise.", on: true, match: "lid lift" },
          {
            id: "clearance",
            text: "**Cover clearance is tight** – only 0.2 mm horizontally. Print the smallest holder and its cover first to check the fit. If the cover is too tight, calibrate your printer or scale the cover up slightly in the slicer (adding 0.2–0.4 mm to its width is usually enough).",
            on: true,
            match: "clearen?ce",
          },
          {
            id: "cardsTight",
            text: "**Card holders are tight** – put most of the cards in first, then squeeze in the rest.",
            on: false,
            match: "card holders.*tight",
          },
          {
            id: "slowPrints",
            text: "**Why do my prints take so long?** I print to save filament (where I live, filament costs far more than electricity) and to keep the insert light – a heavy insert can damage the box (and your back), and it makes vertical storage less reliable.",
            on: false,
            match: "take a lot of time",
          },
          { id: "@custom" },
        ],
      },
      {
        id: "supports",
        kind: "list",
        heading: "Supports",
        items: [
          { id: "vertical", text: "**Vertical storage**", on: true, match: "vertical storage" },
          // left out while BGG has no size for the game's box
          {
            id: "box",
            text: "**Box:** {{box}}",
            on: true,
            match: "box:",
            i18n: { pl: { text: "**Pudełko:** {{box}}" } },
          },
          // text set: one item with the expansions as sub-points; empty: one item per expansion
          { id: "@expansions", text: "**Expansions**" },
          // your upgrades for the game (playmat, metal coins, deluxe tokens…), like the expansions
          { id: "@upgrades", text: "**Upgrades**", i18n: { pl: { text: "**Ulepszenia**" } } },
          { id: "stretchGoals", text: "**Stretch goals**", on: false, match: "stretch goals" },
          { id: "promo", text: "**Promo cards**", on: false, match: "promo" },
          { id: "playmat", text: "**Playmat**", on: false, match: "playmat" },
          { id: "sleeves", text: "**Sleeves** – {{sleeves}}", on: true, match: "sleeve" },
          { id: "@custom" },
        ],
      },
      {
        id: "features",
        kind: "features",
        heading: "What's included",
        itemFormat: "**{{title}}** – {{text}}",
      },
      {
        id: "requirements",
        kind: "list",
        heading: "Requirements",
        items: [
          {
            id: "filament",
            text: "About **{{filament}} g** of filament (depends on your settings – mine are listed below)",
            on: true,
            match: "filament",
          },
          {
            id: "bed",
            text: "A print bed of at least **{{bedX}} × {{bedY}} mm**{{bedNote?}}",
            on: true,
            match: "print bed",
          },
          { id: "@custom" },
        ],
      },
      {
        id: "instructions",
        kind: "list",
        heading: "Printing & assembly",
        items: [
          { id: "noSupports", text: "**No supports** needed.", on: true, match: "no supports" },
          {
            id: "multiples",
            text: "Files ending in **xN** (e.g. **x16**) need to be printed N times – everything else once.",
            on: true,
            match: "ended with x|ending in x",
          },
          {
            id: "asNeeded",
            text: "Files ending in **xXY** (card and tile dividers) – print as many as you like.",
            on: false,
            when: "_x(x|xy|n)(_|\\.|$)",
            match: "xXY",
          },
          { id: "optional", text: "Files marked **OPTIONAL** aren't required.", on: false, when: "optional" },
          { id: "settings", text: "My settings: {{printSettings}}.", on: true, match: "gyroid|my settings" },
          {
            id: "spacers",
            text: "I print spacers and card dividers with 4 walls, no top or bottom layers and honeycomb infill – it saves filament and they're still sturdy.",
            on: false,
            when: "spacer|divider",
            match: "spacers|dividers.*walls",
          },
          {
            id: "joints",
            text: "**Joints** – press them together slowly, alternating: the first joint goes over the hole in the other part, the second under, the third over, and so on. No glue needed (I didn't use any), although it makes the part a bit stronger.",
            on: false,
            when: "joint|_left|_right",
            match: "joint",
          },
          {
            id: "photos",
            text: "See the photos for how everything fits in the box.",
            on: true,
            match: "refer to pictures|photos",
          },
          { id: "@custom" },
        ],
      },
      {
        id: "future",
        kind: "text",
        heading: "What's next",
        text: "",
        suggestions: ["I think this insert is finished.", "I might update it when a new expansion comes out."],
      },
      { id: "closing", kind: "text", heading: "", text: "Enjoy!" },
    ],
  };
  t.sections.find((s) => s.id === "intro").sites = ["printables", "makerworld"];
  t.sections.unshift(...forum.top);
  t.sections.push(...forum.bottom);
  return t;
}
