// Models page: your models with their sites, dates and search / sort / filters.
import { h, clear, fmtDate, toggle } from "../../core/ui/dom.js";
import { publishedAt, siteUpdatedAt, modifiedAt, changedSincePublished, byDateDesc } from "./published.js";
import { state, thumbUrl, latestTemplate } from "../../app/state.js";
import { currentVersion } from "../../core/text.js";
import { $view } from "../../app/app.js";

/* ---------- library ---------- */

const lib = { q: "", sort: "modified", site: "all", changed: false, outdated: false };
const SORTS = [
  ["modified", "Last modified"],
  ["published", "Last published"],
  ["siteUpdated", "Last updated on a site"],
  ["created", "Created"],
  ["title", "Title"],
];
const SITE_FILTERS = [
  ["all", "All models"],
  ["printables", "On Printables"],
  ["makerworld", "On MakerWorld"],
  ["both", "On both"],
  ["onlyPrintables", "Only on Printables"],
  ["onlyMakerworld", "Only on MakerWorld"],
  ["forum", "Posted on the forum"],
  ["notForum", "Not on the forum yet"],
  ["none", "Not published"],
];

export async function renderLibrary() {
  const latest = latestTemplate();
  const grid = h("div.tiles");
  const on = (m, site) => !!m.published?.[site]?.url;
  const siteOk = (m) =>
    ({
      all: true,
      printables: on(m, "printables"),
      makerworld: on(m, "makerworld"),
      both: on(m, "printables") && on(m, "makerworld"),
      onlyPrintables: on(m, "printables") && !on(m, "makerworld"),
      onlyMakerworld: on(m, "makerworld") && !on(m, "printables"),
      forum: on(m, "forum"),
      notForum: (on(m, "printables") || on(m, "makerworld")) && !on(m, "forum"),
      none: !on(m, "printables") && !on(m, "makerworld"),
    })[lib.site];
  const search = h("input", {
    type: "search",
    placeholder: "Search models…",
    value: lib.q,
    oninput: (e) => ((lib.q = e.target.value), fill()),
  });
  const sel = (opts, key) =>
    h(
      "select",
      { style: { width: "auto" }, onchange: (e) => ((lib[key] = e.target.value), fill()) },
      opts.map(([v, l]) => h("option", { value: v, selected: v === lib[key] }, l)),
    );
  const info = h("span.small.muted");
  clear(
    $view,
    h(
      "div.toolbar",
      h("h1.grow", "Models"),
      search,
      sel(SORTS, "sort"),
      h("button.primary", { onclick: () => (location.hash = "#/model/new") }, "+ New model"),
    ),
    h(
      "div.toolbar",
      sel(SITE_FILTERS, "site"),
      toggle(lib.changed, (v) => ((lib.changed = v), fill()), "Changed since the last site update", {
        title: "Edited in MyGrail after its last publish / update on a site",
      }),
      toggle(lib.outdated, (v) => ((lib.outdated = v), fill()), "Older template"),
      h("span.grow"),
      info,
    ),
    grid,
  );

  async function fill() {
    const q = lib.q.toLowerCase();
    const sorter =
      lib.sort === "title"
        ? (a, b) => (a.title || "").localeCompare(b.title || "")
        : byDateDesc(
            { modified: modifiedAt, published: publishedAt, siteUpdated: siteUpdatedAt, created: (m) => m.createdAt }[
              lib.sort
            ],
          );
    const ms = state.models
      .filter((m) => !q || `${m.title} ${m.game}`.toLowerCase().includes(q))
      .filter(siteOk)
      .filter((m) => !lib.changed || changedSincePublished(m))
      .filter((m) => !lib.outdated || m.templateVersion !== latest.version)
      .sort((a, b) => sorter(a, b) || (a.title || "").localeCompare(b.title || ""));
    info.textContent = `${ms.length} of ${state.models.length}`;
    if (!ms.length) {
      clear(
        grid,
        h(
          "div.card",
          state.models.length
            ? "Nothing matches."
            : h(
                "span",
                "No models yet. Create one, or ",
                h("a", { href: "#/import" }, "import your published models"),
                ".",
              ),
        ),
      );
      return;
    }
    const d = (iso) => (iso ? fmtDate(iso) : "–");
    clear(
      grid,
      ms.map((m) => {
        const img = h("div.img");
        thumbUrl(m.id).then((u) => u && (img.style.backgroundImage = `url("${u}")`));
        const siteBadge = (site, label) => {
          const p = m.published?.[site];
          return (
            p?.url &&
            h(
              "span.badge.accent",
              { title: `${label}: published ${d(p.date)}, updated ${d(p.updated || p.date)}` },
              label,
            )
          );
        };
        return h(
          "a.tile",
          { href: `#/model/${encodeURIComponent(m.id)}` },
          img,
          h(
            "div.body",
            h("div.t", m.title || "(untitled)"),
            h(
              "div.meta",
              h("span", `v${currentVersion(m.updates)}`),
              publishedAt(m) ? h("span", `· published ${d(publishedAt(m))}`) : h("span", `· created ${d(m.createdAt)}`),
              siteUpdatedAt(m) && siteUpdatedAt(m) !== publishedAt(m)
                ? h("span", `· updated ${d(siteUpdatedAt(m))}`)
                : null,
            ),
            h(
              "div.meta",
              h("span", `modified ${d(modifiedAt(m))}`),
              changedSincePublished(m)
                ? h("span.badge.warn", { title: "Edited after its last update on a site" }, "changed")
                : null,
            ),
            h(
              "div.meta",
              siteBadge("printables", "Printables"),
              siteBadge("makerworld", "MakerWorld"),
              siteBadge("forum", "Forum"),
              !m.published?.printables?.url && !m.published?.makerworld?.url && h("span.badge", "draft"),
              m.templateVersion !== latest.version && h("span.badge.warn", `template v${m.templateVersion}`),
            ),
          ),
        );
      }),
    );
  }
  fill();
}
