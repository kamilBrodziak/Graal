// Model editor · Basics: title, game, expansions / upgrades, links, summary.
// A part of the editor (../editor.js open()): the editor's shared state and functions come in `page`;
// what changes while it's open (page.lang, page.dirty…) is read from there each time.
import { h, clear, toggle, fmtDate } from "../../../core/ui/dom.js";
import { suggestInput } from "../../../core/ui/suggest.js";
import { statusBadges } from "../../games/badges.js";
import { search, findGame, isOwned, yearText } from "../../games/bgg.js";
import { state, setGameName } from "../../../app/state.js";
import { titleFor } from "../template.js";
import { langLabel, ownTr, setTr } from "../../../core/lang.js";
import { trField, langNote } from "../../../core/ui/i18n.js";
import { shortenTitle } from "../../../core/text.js";
import { publishedAt, siteUpdatedAt, modifiedAt, siteIdFromUrl, profileIdFromUrl } from "../published.js";
import { prefs, MW_TITLE_MAX } from "./view.js";

export function basicsPart(page) {
  const { isNew, model } = page;
  const changed = (...a) => page.changed(...a);
  const ctx = (...a) => page.ctx(...a);
  const generatedTitle = (...a) => page.generatedTitle(...a);
  const persistQuiet = (...a) => page.persistQuiet(...a);
  const refreshPreview = (...a) => page.refreshPreview(...a);
  const rerender = (...a) => page.rerender(...a);
  const template = (...a) => page.template(...a);
  const titleIsCustom = (...a) => page.titleIsCustom(...a);
  const translating = (...a) => page.translating(...a);

  function basicsCard() {
    const db = state.bgg;
    const custom = titleIsCustom();
    const counter = h("span.counter");
    const mwLine = h("div.hint");
    const forumLine = h("div.hint");
    const titleNow = () => titleFor(model, template(), ctx(), { lang: page.lang, site: "printables" });
    const mwNow = () => titleFor(model, template(), ctx(), { lang: page.lang, site: "makerworld" });
    // English custom title: the field itself; another language: its translation (English as placeholder)
    const titleIn =
      custom && translating()
        ? trField(model, "title", page.lang, () => (updTitle(), changed()), { dataKey: "title" })
        : h("input", {
            value: custom ? model.title : titleNow(),
            placeholder: custom ? "e.g. Puerto Rico Special Edition Insert / Organizer" : "Choose the game first",
            readOnly: !custom,
            title: custom
              ? ""
              : "Generated from the game and expansions (title pattern in the template). Switch on Custom title to write your own.",
            dataset: { key: "title" },
          });
    function updTitle() {
      const title = titleNow();
      const own = (ownTr(model, "titleMakerWorld", page.lang) || "").trim();
      const over = title.length > MW_TITLE_MAX;
      titleIn.classList.toggle("over", over && !own);
      counter.textContent = `${title.length} / ${MW_TITLE_MAX} (MakerWorld)`;
      counter.classList.toggle("over", over);
      clear(
        mwLine,
        over || own
          ? [
              "MakerWorld title: ",
              h("strong", mwNow()),
              ` (${mwNow().length}/${MW_TITLE_MAX}) `,
              own ? "– your own " : "– shortened automatically ",
              h(
                "button.link",
                {
                  onclick: () => {
                    const v = prompt(
                      `MakerWorld title in ${langLabel(page.lang)} (max 50 characters). Leave empty to shorten automatically.`,
                      mwNow(),
                    );
                    if (v === null) return;
                    setTr(
                      model,
                      "titleMakerWorld",
                      page.lang,
                      v.trim() === shortenTitle(titleNow(), MW_TITLE_MAX) ? "" : v.trim().slice(0, MW_TITLE_MAX),
                    );
                    updTitle();
                    changed();
                  },
                },
                "edit",
              ),
            ]
          : null,
      );
      clear(
        forumLine,
        "Forum title: ",
        h("strong", titleFor(model, template(), ctx(), { lang: page.lang, site: "forum" })),
        h("span.muted", " (pattern in the template)"),
      );
    }
    if (!(custom && translating())) {
      titleIn.addEventListener("input", () => {
        model.title = titleIn.value;
        updTitle();
        changed();
      });
    }
    page.syncTitle = () => {
      if (!titleIsCustom()) {
        model.customTitle = false;
        const t = generatedTitle();
        if (model.title !== t) model.title = t;
        if (!titleIn.matches(":focus")) titleIn.value = titleNow();
      }
      updTitle();
    };
    page.syncTitle();
    const customToggle = toggle(
      custom,
      (v) => {
        model.customTitle = v;
        changed();
        rerender();
      },
      "Custom title",
      { title: "Off: the title is generated from the template's title pattern" },
    );
    const allInToggle = toggle(
      !!model.allIn,
      (v) => {
        model.allIn = v;
        changed();
      },
      "ALL IN",
      { title: 'The title\'s {{expansions}} becomes "ALL IN" instead of "+ N exp."' },
    );

    // game: suggestions from the BGG collection and the games of your models; any name is accepted
    const setGame = (name, id) => {
      const g = id ? db.items[id] : findGame(db, { name });
      model.game = name;
      if (g) model.bggId = g.id;
      else delete model.bggId;
      changed();
      rerender();
    };
    // your BGG games only (search works in every language; the field gets the English name)
    const gameItems = () => Object.values(db.items).filter((i) => i.type === "game");
    const gameS = suggestInput({
      value: model.game,
      placeholder: Object.keys(db.items).length
        ? "Start typing, e.g. Puerto or Rico (any language)"
        : "e.g. Puerto Rico",
      find: (q) =>
        search(gameItems(), q, { limit: 200 })
          .filter((it) => !prefs.ownedOnly || isOwned(it))
          .slice(0, 12),
      meta: (it) => [
        Object.values(it.names || {})[0] ? h("span.small.muted", Object.values(it.names)[0]) : null,
        statusBadges(it),
      ],
      onPick: (it) => setGame(it.name, it.id),
      onText: (t) => setGame(t),
    });
    gameS.input.dataset.key = "game";
    if (isNew && !model.game && !page.gameFocused) {
      page.gameFocused = true;
      requestAnimationFrame(() => gameS.input.focus());
    }
    const ownedToggle = toggle(
      prefs.ownedOnly,
      (v) => ((prefs.ownedOnly = v), gameS.input.focus(), gameS.refresh()),
      "Owned only",
      { title: "Suggest only games you own (BGG status Owned or Preordered)" },
    );
    const linked = model.bggId && db.items[model.bggId];
    const gameHint = linked
      ? h(
          "div.hint",
          "BGG: ",
          h(
            "a",
            { href: `https://boardgamegeek.com/boardgame/${linked.id}`, target: "_blank", rel: "noopener" },
            linked.name,
          ),
          yearText(linked) ? ` (${yearText(linked)}) ` : " ",
          statusBadges(linked),
        )
      : Object.keys(db.items).length
        ? h("div.hint", model.game ? "Not a game from your BGG collection – that's fine, any name works." : "")
        : h("div.hint", "Suggestions come from your BGG collection: ", h("a", { href: "#/games" }, "Games"), " page.");
    // the game's name in this language (games.json, shared by every model and plan of the game)
    const localName =
      translating() && model.game
        ? h(
            "label.field",
            h("span", `Game name in ${langLabel(page.lang)} (optional – shared by all models and plans of this game)`),
            h("input", {
              value: state.games[model.game]?.names?.[page.lang] || "",
              placeholder:
                findGame(state.bgg, { bggId: model.bggId, name: model.game })?.names?.[page.lang] || model.game,
              title: "Empty = your BGG edition's name, or the English one",
              onchange: async (e) => {
                await setGameName(model.game, page.lang, e.target.value);
                page.syncTitle();
                refreshPreview();
              },
            }),
          )
        : null;

    // where it's published: link, first published, last updated on the site (Sync and the panel fill these)
    const quiet = () => (persistQuiet(), refreshPreview());
    const dateIn = (site, key) => {
      const p = model.published[site];
      return h("input", {
        type: "date",
        value: (p?.[key] || "").slice(0, 10),
        disabled: !p?.url,
        title: key === "date" ? "First published" : "Last updated on the site",
        onchange: (e) => {
          const v = e.target.value;
          if (v)
            model.published[site][key] =
              (model.published[site][key] || "").slice(0, 10) === v ? model.published[site][key] : `${v}T12:00:00.000Z`;
          else delete model.published[site][key];
          quiet();
        },
      });
    };
    const pubRow = (site, label, placeholder) => {
      const p = model.published[site] || {};
      const dates = [dateIn(site, "date"), dateIn(site, "updated")];
      return h(
        "div.pubrow",
        { dataset: site === "forum" ? {} : { key: "links" } },
        h("span.small", label),
        h("input", {
          value: p.url || "",
          placeholder,
          onchange: (e) => {
            const url = e.target.value.trim();
            const id = siteIdFromUrl(site, url) || (url.match(/[?&]p=(\d+)/) || [])[1] || "";
            model.published[site] = url
              ? {
                  ...p,
                  url,
                  ...(id ? { id } : {}),
                  ...(site === "makerworld" && profileIdFromUrl(url) ? { profileId: profileIdFromUrl(url) } : {}),
                  date: p.date || new Date().toISOString(),
                }
              : null;
            quiet();
            // no redraw (the next field may be being typed in): just the dates
            const q = model.published[site];
            dates[0].disabled = dates[1].disabled = !q;
            dates[0].value = (q?.date || "").slice(0, 10);
            dates[1].value = (q?.updated || "").slice(0, 10);
          },
        }),
        ...dates,
      );
    };

    return h(
      "div.card",
      h(
        "div.head",
        h("h2.grow", "Basics"),
        langNote(page.lang),
        model.createdAt &&
          h("span.muted.small", `Created ${fmtDate(model.createdAt)} · updated ${fmtDate(model.updatedAt)}`),
      ),
      h(
        "div.field",
        h("span.row", h("span.grow", "Game (expansion lists are shared per game)"), ownedToggle),
        gameS.el,
        gameHint,
      ),
      localName,
      h(
        "div.field",
        h("span.row", h("span.grow", "Title"), allInToggle, customToggle, counter),
        titleIn,
        mwLine,
        forumLine,
      ),
      h(
        "label.field",
        h("span", "Summary (Printables, one line)"),
        trField(model, "summary", page.lang, changed, {
          placeholder: "e.g. Supports acrylic tiles, playmat, metal coins",
          dataKey: "summary",
        }),
      ),
      h(
        "div.field",
        h(
          "div.pubrow.head",
          h("span"),
          h("span.small.muted", "Link"),
          h("span.small.muted", "Published"),
          h("span.small.muted", "Updated on the site"),
        ),
        pubRow("printables", "Printables", "Printables model URL (after publishing)"),
        pubRow("makerworld", "MakerWorld", "MakerWorld model URL (after publishing)"),
        pubRow("forum", "Forum", "Link to your forum post"),
      ),
      h(
        "p.hint",
        `Created ${fmtDate(model.createdAt) || "–"} · last modified ${fmtDate(modifiedAt(model)) || "–"}${publishedAt(model) ? ` · first published ${fmtDate(publishedAt(model))}` : ""}${siteUpdatedAt(model) ? ` · last updated on a site ${fmtDate(siteUpdatedAt(model))}` : ""}. `,
        "Sync and the site panel fill in links and dates; the forum post links to the Printables and MakerWorld URLs.",
      ),
    );
  }

  /* files */
  return { basicsCard };
}
