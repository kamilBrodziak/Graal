// Games page · Detail: an open game – its big cover, names and people on the left, its inner tabs on the right
// (Bought, Materials, Insert, Names, Total). The Insert and Total tabs are drawn here.
// A part of renderGames() (games-page.js): it gets the page's shared state and functions in `page`.
import { h } from "../../../core/ui/dom.js";
import { state, thumbUrl } from "../../../app/state.js";
import { formatMoney, filamentCost } from "../costs.js";
import { SITE_IDS, publishedAt } from "../../models/published.js";
import { LANGS, BASE } from "../../../core/lang.js";
import { tabOf, view, INNER, modelsFor, bggUrl, niceDate } from "./view.js";

const SITE_NAMES = { printables: "Printables", makerworld: "MakerWorld" };
// colours of the Total tab's parts (the bar and the table)
const PARTS = [
  ["game", "Base game", "var(--accent)"],
  ["expansion", "Expansions", "color-mix(in srgb, var(--accent) 50%, var(--panel))"],
  ["upgrade", "Upgrades", "var(--info)"],
  ["bundle", "Bundles", "color-mix(in srgb, var(--info) 50%, var(--panel))"],
  ["sleeves", "Sleeves", "#c08a2a"],
  ["insert", "Insert", "#8a5cc2"],
];

export function detailPart(page) {
  const fill = (...a) => page.fill(...a);
  const persist = (...a) => page.persist(...a);
  const approx = (...a) => page.approx(...a);

  /**
   * The open area under a row. key: the row's key; it: the game (or loose expansion / universal upgrade);
   * tabs: { id: [count, () => element] } – the inner tabs it has, in INNER's order.
   */
  function openArea(key, it, tabs) {
    const ids = INNER.map((t) => t[0]).filter((id) => tabs[id]);
    let cur = view.inner.get(key);
    if (!ids.includes(cur)) cur = ids[0];
    const img = it.image || it.thumbnail;
    const langs = LANGS.filter((l) => l.id !== BASE);
    const extra = page.db.extras[it.id] === it;
    return h(
      "div.gopen",
      h(
        "div.gside",
        img ? h("img.gcover", { src: img, alt: "" }) : h("div.gcover.noimg", it.name),
        h(
          "div.small.gfacts",
          langs.map((l) => {
            const n = extra ? it.names?.[l.id] : page.localName(it, l.id);
            return n ? h("div", h("span.badge.lang", l.short), " ", n) : null;
          }),
          it.designers?.length ? h("div.muted", it.designers.join(", ")) : null,
          it.publishers?.length ? h("div.muted", it.publishers.slice(0, 3).join(", ")) : null,
          it.numplays ? h("div.muted", `${it.numplays} plays`) : null,
          extra ? null : h("a", { href: bggUrl(it), target: "_blank", rel: "noopener" }, "Open on BGG"),
        ),
      ),
      h(
        "div.gmain",
        h(
          "div.itabs",
          ids.map((id) =>
            h(
              "button",
              { class: id === cur ? "on" : "", onclick: () => (view.inner.set(key, id), fill()) },
              INNER.find((t) => t[0] === id)[1],
              tabs[id][0] !== null ? h("i", String(tabs[id][0])) : null,
            ),
          ),
        ),
        h("div.ipane", tabs[cur][1]()),
      ),
    );
  }

  /** The Insert tab: the model whose insert you use (picture, filament, cost, where it's published), the others. */
  function insertTab(g) {
    const models = modelsFor(g);
    const newModel = (label) =>
      h(
        "button",
        {
          onclick: () => {
            state.pendingGame = g.id;
            location.hash = "#/model/new";
          },
        },
        label,
      );
    if (!models.length)
      return h(
        "div.insert",
        h("div.render.empty", "No insert yet"),
        h(
          "div",
          h("h3", `No insert for ${g.name} yet`),
          h("p.small.muted", "Make a model for it: it shows here with its picture, filament and cost."),
          newModel("New model"),
        ),
      );
    const used = page.insertModelOf(g);
    const main = used || models[0];
    const pic = (m) => {
      const el = h("div.render");
      thumbUrl(m.id).then((u) => u && (el.style.backgroundImage = `url("${u}")`));
      return el;
    };
    const grams = (m) =>
      Number(m.stats?.filament) > 0 ? `${m.stats.filamentEstimated ? "≈ " : ""}${m.stats.filament} g` : "";
    const perKg = state.settings.filamentPerKg;
    const sites = SITE_IDS.filter((s) => main.published?.[s]);
    const others = models.filter((m) => m !== main);
    return h(
      "div.insert",
      pic(main),
      h(
        "div",
        h("h3", h("a", { href: `#/model/${encodeURIComponent(main.id)}` }, main.title || main.id)),
        h(
          "div.small.muted",
          used === main
            ? page.showInserts()
              ? "Its filament counts in this game's total"
              : "Inserts are off (View menu): not counted"
            : "No filament amount yet: not counted",
        ),
        h(
          "div.ifacts",
          h("div", h("span.k", "Filament"), h("strong", grams(main) || "–")),
          h(
            "div",
            h("span.k", "Cost"),
            h(
              "strong",
              grams(main) && perKg
                ? formatMoney(filamentCost(main.stats.filament, perKg), state.settings.currency || "PLN")
                : "–",
            ),
          ),
          h("div", h("span.k", "Published"), h("strong", publishedAt(main) ? niceDate(publishedAt(main)) : "not yet")),
        ),
        sites.length
          ? h(
              "div.small",
              h("span.k", "On "),
              sites.map((s) => [
                h("a", { href: main.published[s].url || "#", target: "_blank", rel: "noopener" }, SITE_NAMES[s]),
                " ",
              ]),
            )
          : null,
        others.length
          ? h(
              "div.ialts",
              h("span.k", "Other models for this game"),
              h(
                "div.row.wrap",
                others.map((m) =>
                  h(
                    "div.ialt",
                    pic(m),
                    h(
                      "div",
                      h("a", { href: `#/model/${encodeURIComponent(m.id)}` }, m.title || m.id),
                      h(
                        "div.small.muted",
                        grams(m) || "no filament amount",
                        grams(m)
                          ? [
                              " · ",
                              h(
                                "button.link.small",
                                {
                                  title: "Count this model's filament in the game's total",
                                  onclick: () => ((g.insertModel = m.id), persist(), fill()),
                                },
                                "use for the cost",
                              ),
                            ]
                          : null,
                      ),
                    ),
                  ),
                ),
              ),
            )
          : null,
        h("div.iafter", newModel("+ New model for this game")),
      ),
    );
  }

  /** The Total tab: the amount, per play, against the tab; what it's made of; discounts and shipping. */
  function totalTab(g) {
    const b = page.breakdown(g);
    const cur = view.currency;
    if (!b.count) return h("p.muted", "No prices yet: add the game to an order (Bought tab).");
    const byKind = PARTS.map(([k, label, color]) => {
      const ps = b.parts.filter((p) => (k === "upgrade" ? p.kind === "upgrade" : p.kind === k));
      return { k, label, color, n: ps.length, amount: ps.reduce((a, p) => a + p.amount, 0) };
    }).filter((x) => x.amount > 0);
    const share = (a) => `${Math.round((a / b.total) * 100)}%`;
    const avg = b.average ? Math.round((b.total / b.average) * 100) : 0;
    return h(
      "div.totaltab",
      h(
        "div",
        h("span.k", "Total"),
        h("div.bigt", `${approx(b.exact)}${formatMoney(b.total, cur)}`),
        h(
          "div.kpis",
          g.numplays
            ? h(
                "div",
                h("strong", formatMoney(b.total / g.numplays, cur)),
                h("span.muted", `per play (${g.numplays} plays)`),
              )
            : null,
          avg
            ? h(
                "div",
                h("strong", `${avg}%`),
                h("span.muted", `of the tab's average game (${formatMoney(b.average, cur)})`),
              )
            : null,
          b.rank ? h("div", h("strong", `${b.rank} of ${b.ranked}`), h("span.muted", "by total in this tab")) : null,
        ),
      ),
      h(
        "div",
        h(
          "div.stack",
          byKind.map((x) =>
            h("span", {
              title: `${x.label}: ${share(x.amount)}`,
              style: { width: share(x.amount), background: x.color },
            }),
          ),
        ),
        h(
          "table.ptable",
          h("tr", h("th", "Part"), h("th.r", "Items"), h("th.r", "Amount"), h("th.r", "Share")),
          byKind.map((x) =>
            h(
              "tr",
              h("td", h("span.sq", { style: { background: x.color } }), x.label),
              h("td.r.muted", ["sleeves", "insert"].includes(x.k) ? "" : String(x.n)),
              h("td.r.num", formatMoney(x.amount, cur)),
              h("td.r.num", share(x.amount)),
            ),
          ),
          h(
            "tr.sub",
            h("td", "Discounts"),
            h("td"),
            h("td.r.num", b.discount ? `−${formatMoney(b.discount, cur)}` : "–"),
            h("td.r.small.muted", "taken off the prices"),
          ),
          h(
            "tr.sub",
            h("td", "Shipping"),
            h("td"),
            h("td.r.num", page.showShipping() ? (b.shipping ? `+${formatMoney(b.shipping, cur)}` : "–") : "–"),
            h("td.r.small.muted", page.showShipping() ? "in the amounts above" : "not counted (View menu)"),
          ),
        ),
      ),
    );
  }

  /** Tabs with prices show a Total tab; wishlist / other have nothing bought. */
  const hasTotal = () => tabOf().tiles;

  return { openArea, insertTab, totalTab, hasTotal };
}
