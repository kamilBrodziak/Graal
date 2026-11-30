// Model editor · Description sections: text, lists, plans, custom items, expansions / upgrades, inline template translations.
// A part of the editor (../editor.js open()): the editor's shared state and functions come in `page`;
// what changes while it's open (page.lang, page.dirty…) is read from there each time.
import { h, clear, toast, debounce, checkbox, toggle, autoGrow } from "../../../core/ui/dom.js";
import { suggestInput } from "../../../core/ui/suggest.js";
import { statusBadges } from "../../games/badges.js";
import { search, findGame, expansionsOf, extrasOf, shortExpansionName, isOwned } from "../../games/bgg.js";
import {
  state,
  gameExpansions,
  addExpansion,
  removeExpansion,
  gameUpgrades,
  addUpgrade,
  removeUpgrade,
  gameNames,
  translateTemplate,
} from "../../../app/state.js";
import { itemOn, buildVars, showsOn, plansFor, PUBLISH_SITES } from "../template.js";
import { fillVars, inline, paragraphs, stripMd } from "../../../core/md.js";
import { langLabel, tr, hasTr, ownTr, setTr, ownTrIn, setTrIn, spliceTr, needsWords } from "../../../core/lang.js";
import { trField, trInField } from "../../../core/ui/i18n.js";
import { SITES } from "../../publish/sites.js";
import { ui, prefs, pvSiteOf } from "./view.js";
import { labelFor } from "./helpers.js";

export function sectionsPart(page) {
  const { model } = page;
  const changed = (...a) => page.changed(...a);
  const ctx = (...a) => page.ctx(...a);
  const featuresSection = (...a) => page.featuresSection(...a);
  const refreshPreview = (...a) => page.refreshPreview(...a);
  const template = (...a) => page.template(...a);
  const translating = (...a) => page.translating(...a);
  const updatesSection = (...a) => page.updatesSection(...a);

  const saveTemplateTr = debounce(async (find, key, value) => {
    try {
      await translateTemplate(model.templateVersion, (t) => {
        const target = find(t);
        if (target) setTr(target, key, page.lang, value);
      });
      refreshPreview();
    } catch (e) {
      toast(`Couldn't save the template: ${e.message}`, "error");
    }
  }, 600);
  /** Inline input for a template text that has no translation in this language yet. */
  function templateTrInput(find, key, base, dataKey, { multiline = true } = {}) {
    const el = h(multiline ? "textarea" : "input", {
      rows: 1,
      placeholder: base,
      title: `English: ${base}\nSaved in the template, for every model.`,
      dataset: { key: dataKey },
      oninput: (e) => (el.classList.remove("invalid"), saveTemplateTr(find, key, e.target.value)),
    });
    if (multiline) autoGrow(el);
    return h("div.ttr", h("span.small.muted", `${langLabel(page.lang)} text for the template (all models):`), el);
  }
  const findSec = (sid) => (t) => t.sections.find((s) => s.id === sid);
  // translating: only texts published to the preview's site (section on, shown there) offer a template translation
  const published = (sec) => !model.sections?.[sec.id]?.off && showsOn(sec, pvSiteOf(ui.pvSite));
  const findItem = (sid, iid) => (t) => t.sections.find((s) => s.id === sid)?.items?.find((i) => i.id === iid);

  /* one card per template section */
  function sectionCard(sec, t) {
    const st = (model.sections[sec.id] = model.sections[sec.id] || {});
    const card = h("div.card", { class: st.off ? "off" : "" });
    const vars = buildVars(model, t);
    const heading = tr(sec, "heading", page.lang);
    const titleText = sec.kind === "updates" ? "Updates" : stripMd(fillVars(heading, vars) || "") || labelFor(sec);
    const sites = Array.isArray(sec.sites) ? sec.sites : null;
    const head = h(
      "div.head",
      toggle(!st.off, (on) => {
        if (on) delete st.off;
        else st.off = true;
        card.classList.toggle("off", !on);
        changed();
      }),
      h("h2.grow", titleText),
      sites
        ? h(
            "span.badge",
            { title: "Shown only on these sites (set in the template)" },
            sites.map((s) => PUBLISH_SITES.find((x) => x.id === s)?.label || s).join(" + "),
          )
        : null,
      sec.spoiler ? h("span.badge", { title: "In a [spoiler] on the forum" }, "spoiler") : null,
      h("span.badge", sec.kind),
    );
    card.append(head);
    if (!showsOn(sec, pvSiteOf(ui.pvSite)))
      head.insertBefore(
        h(
          "span.badge.warn",
          { title: "Not in the post for the site of the preview tab" },
          `not on ${SITES[pvSiteOf(ui.pvSite)].name}`,
        ),
        head.lastChild,
      );
    if (
      translating() &&
      published(sec) &&
      sec.kind !== "updates" &&
      needsWords(sec.heading) &&
      !hasTr(sec, "heading", page.lang)
    )
      card.append(templateTrInput(findSec(sec.id), "heading", sec.heading, `heading:${sec.id}`, { multiline: false }));
    if (!card.querySelector(`[data-key="heading:${CSS.escape(sec.id)}"]`))
      head.querySelector("h2").dataset.key = `heading:${sec.id}`;
    if (sec.kind === "text") card.append(textSection(sec, st));
    else if (sec.kind === "list") card.append(listSection(sec, st, t));
    else if (sec.kind === "features") card.append(featuresSection());
    else if (sec.kind === "updates") card.append(updatesSection());
    else if (sec.kind === "links")
      card.append(h("p.small.muted", "The Printables and MakerWorld links from Basics, one per line."));
    else if (sec.kind === "plans") card.append(plansSection(sec));
    return card;
  }

  function plansSection(sec) {
    const ps = plansFor(sec, model, state.plans.items);
    return h(
      "div",
      ps.length
        ? h(
            "ul.small",
            ps.map((p) =>
              h(
                "li",
                h("strong", gameNames(page.lang)[p.game] || p.game),
                tr(p, "text", page.lang) ? ` – ${tr(p, "text", page.lang)}` : "",
              ),
            ),
          )
        : h("p.small.muted", "No open plans of this kind."),
      h(
        "p.small.muted",
        "From the ",
        h("a", { href: "#/plans" }, "Plans"),
        " page (the plan for this game is left out).",
        sec.spoiler ? " In a spoiler on the forum." : "",
      ),
    );
  }

  function textSection(sec, st) {
    const box = h("div");
    const key = `sec:${sec.id}:text`;
    const draw = () => {
      const ownEn = typeof st.text === "string";
      const ownHere = translating() ? typeof ownTr(st, "text", page.lang) === "string" : ownEn;
      const tplText = tr(sec, "text", page.lang) || "";
      const sugg = (tr(sec, "suggestions", page.lang) || []).length
        ? h(
            "div.row.wrap",
            h("span.small.muted", "Insert:"),
            tr(sec, "suggestions", page.lang).map((s) =>
              h(
                "button.link",
                {
                  onclick: () => {
                    const cur = translating()
                      ? (ownTr(st, "text", page.lang) ?? (ownEn ? "" : tplText))
                      : ownEn
                        ? st.text
                        : sec.text || "";
                    setTr(st, "text", page.lang, `${(cur || "").trim()}\n\n${s}`.trim());
                    draw();
                    changed();
                  },
                },
                `"${s}"`,
              ),
            ),
          )
        : null;
      if (ownHere || (ownEn && translating()) || !sec.text) {
        // this model's own text (in this language)
        if (!translating() && !ownEn) st.text = st.text ?? "";
        clear(
          box,
          trField(st, "text", page.lang, changed, {
            multiline: true,
            rows: 3,
            placeholder: sec.text ? "" : "Write this model's text…",
            dataKey: key,
          }),
          sugg,
          sec.text && (ownHere || !translating())
            ? h(
                "button.link",
                {
                  onclick: () => (translating() ? setTr(st, "text", page.lang, "") : delete st.text, draw(), changed()),
                },
                "↺ Use template text",
              )
            : null,
        );
      } else {
        const pv = h("div.small", { dataset: { key } });
        pv.innerHTML = paragraphs(fillVars(tplText, buildVars(model, template())) || "");
        const missing = translating() && published(sec) && needsWords(sec.text) && !hasTr(sec, "text", page.lang);
        if (missing) delete pv.dataset.key; // the input carries the key
        clear(
          box,
          pv,
          missing ? templateTrInput(findSec(sec.id), "text", sec.text, key) : null,
          h(
            "div.row",
            h(
              "button.link",
              { onclick: () => (setTr(st, "text", page.lang, tplText), draw(), changed()) },
              "Customize for this model",
            ),
            sugg,
          ),
        );
      }
    };
    draw();
    return box;
  }

  function listSection(sec, st, t) {
    st.items = st.items || {};
    st.custom = st.custom || [];
    const box = h("div");
    let vars;
    const draw = () =>
      clear(
        box,
        (vars = buildVars(model, t)) &&
          (sec.items || []).map((it) => {
            if (it.id === "@custom") return customItems(st, sec);
            if (it.id === "@expansions") return expansionsBox(it, vars, sec, "expansion");
            if (it.id === "@upgrades") return expansionsBox(it, vars, sec, "upgrade");
            const key = `item:${sec.id}:${it.id}`;
            const on = itemOn(model, sec, it, ctx());
            const ownEn = typeof st.overrides?.[it.id] === "string";
            const ownHere = translating() ? typeof ownTrIn(st, "overrides", it.id, page.lang) === "string" : ownEn;
            // this model's own text: in this language, or English waiting for its translation
            const editing = ownHere || (translating() && ownEn);
            const tplText = tr(it, "text", page.lang);
            let txt;
            if (editing) {
              txt = translating()
                ? trInField(st, "overrides", it.id, page.lang, changed, {
                    multiline: true,
                    base: st.overrides?.[it.id] ?? tplText,
                    dataKey: key,
                    title: "This model's own text for this item",
                  })
                : autoGrow(
                    h("textarea", {
                      value: st.overrides[it.id],
                      rows: 1,
                      title:
                        "This model's own text for this item. {{variables}} still work; lines starting with - become sub-points.",
                      dataset: { key },
                      oninput: (e) => ((st.overrides[it.id] = e.target.value), changed()),
                    }),
                  );
            } else {
              const text = fillVars(tplText, vars);
              const missing =
                translating() && on && published(sec) && needsWords(it.text) && !hasTr(it, "text", page.lang);
              const shown = h("div.txt", {
                class: text === null || missing ? "dim" : "",
                dataset: missing ? {} : { key },
              });
              shown.innerHTML = inline(text === null ? tplText : text);
              txt = missing
                ? h("div.grow", shown, templateTrInput(findItem(sec.id, it.id), "text", it.text, key))
                : shown;
            }
            const explicit = typeof st.items[it.id] === "boolean";
            const override = () => {
              setTrIn(st, "overrides", it.id, page.lang, tplText);
              draw();
              changed();
              box.querySelector(`[data-item="${CSS.escape(it.id)}"] textarea`)?.focus();
            };
            const reset = () => {
              setTrIn(st, "overrides", it.id, page.lang, translating() ? "" : undefined);
              if (st.overrides && !Object.keys(st.overrides).length) delete st.overrides;
              draw();
              changed();
            };
            return h(
              "div.item",
              { "data-item": it.id },
              checkbox(on, (v) => ((st.items[it.id] = v), draw(), changed())),
              txt,
              h(
                "span.row",
                it.when && !explicit
                  ? h("span.badge.accent", { title: `On automatically when a file name matches /${it.when}/` }, "auto")
                  : null,
                explicit && it.when
                  ? h(
                      "button.link.small",
                      { title: "Back to automatic", onclick: () => (delete st.items[it.id], draw(), changed()) },
                      "↺",
                    )
                  : null,
                ownHere
                  ? h("button.link.small", { title: "Back to the template's text", onclick: reset }, "↺ template text")
                  : editing
                    ? null
                    : h(
                        "button.icon",
                        {
                          title: `Change this item's text for this model only${translating() ? ` (${langLabel(page.lang)})` : ""}`,
                          onclick: override,
                        },
                        "✎",
                      ),
              ),
            );
          }),
      );
    draw();
    page.varRefreshers.push(draw);
    return box;
  }

  function customItems(st, sec) {
    const box = h("div", { style: { marginTop: "6px" } });
    const draw = () =>
      clear(
        box,
        st.custom.map((txt, i) =>
          h(
            "div.item",
            h("span.muted", "•"),
            translating()
              ? trInField(st, "custom", i, page.lang, changed, {
                  multiline: true,
                  base: txt,
                  dataKey: `custom:${sec.id}:${i}`,
                })
              : autoGrow(
                  h("textarea", {
                    value: txt,
                    rows: 1,
                    placeholder: "**Bold label** – text. Lines starting with - become sub-points.",
                    dataset: { key: `custom:${sec.id}:${i}` },
                    oninput: (e) => ((st.custom[i] = e.target.value), changed()),
                  }),
                ),
            h(
              "button.icon.danger",
              {
                title: "Remove (in every language)",
                onclick: () => (st.custom.splice(i, 1), spliceTr(st, "custom", i, 1), draw(), changed()),
              },
              "×",
            ),
          ),
        ),
        h(
          "button.link",
          { onclick: () => (st.custom.push(""), draw(), box.querySelector(".item:last-of-type textarea")?.focus()) },
          "+ Add item",
        ),
      );
    draw();
    return box;
  }

  /** The game's expansions (kind "expansion") or upgrades (kind "upgrade") the model supports, each with an optional description. */
  function expansionsBox(slot, vars, sec, kind = "expansion") {
    const up = kind === "upgrade";
    const flagsKey = up ? "upgrades" : "expansions";
    const notesKey = up ? "upgradeNotes" : "expansionNotes";
    const keyOf = (n) => (up ? `upg:${n}` : `exp:${n}`);
    const slotKey = up ? `slot:${sec.id}:up` : `slot:${sec.id}`;
    model[flagsKey] = model[flagsKey] || {};
    model[notesKey] = model[notesKey] || {};
    const flags = model[flagsKey];
    const notes = model[notesKey];
    const box = h("div.item");
    const inner = h("div.grow");
    box.append(h("span.muted", "⊕"), inner, h("span"));
    const grouped = !!(slot.text && slot.text.trim());
    const draw = () => {
      const base = findGame(state.bgg, { bggId: model.bggId, name: model.game });
      const names = [
        ...new Set([...(up ? gameUpgrades(model.game, base?.id) : gameExpansions(model.game)), ...Object.keys(flags)]),
      ];
      const label = (it) => shortExpansionName(it.name, base?.name);
      const noteIn = h("input.grow", { placeholder: "Description (optional)" });
      // suggestions: BGG's expansions + your own from the Games page; upgrades: your own from the Games page
      const pool = () =>
        up
          ? [...(base ? extrasOf(state.bgg, base.id, "upgrade") : []), ...extrasOf(state.bgg, null, "upgrade")]
          : base
            ? [...expansionsOf(state.bgg, base.id), ...extrasOf(state.bgg, base.id, "expansion")]
            : [];
      const nameS = suggestInput({
        placeholder: model.game
          ? `Add ${up ? "upgrade, e.g. Metal coins," : "expansion / extra"} for ${model.game}`
          : `Add ${kind} (set the game first to share the list)`,
        find: (q) =>
          search(pool(), q, { limit: 200 })
            .filter((it) => !names.includes(label(it)) && (up || it.baseId || !prefs.expOwnedOnly || isOwned(it)))
            .slice(0, 12),
        label,
        meta: (it) => (it.kind ? h("span.badge", "yours") : statusBadges(it)),
        onPick: () => noteIn.focus(),
      });
      const nameIn = nameS.input;
      nameIn.classList.add("grow");
      const expOwned =
        base && !up
          ? toggle(
              prefs.expOwnedOnly,
              (v) => ((prefs.expOwnedOnly = v), nameIn.focus(), nameS.refresh()),
              "Owned only",
              { title: "Suggest only expansions you own on BGG" },
            )
          : null;
      const add = async () => {
        const v = nameIn.value.trim();
        if (!v) return nameIn.focus();
        flags[v] = true;
        if (noteIn.value.trim()) setTrIn(model, notesKey, v, page.lang, noteIn.value.trim());
        if (model.game) await (up ? addUpgrade(model.game, v) : addExpansion(model.game, v));
        draw();
        changed();
        inner.querySelector(".suggest-wrap input")?.focus();
      };
      for (const el of [nameIn, noteIn]) el.addEventListener("keydown", (e) => e.key === "Enter" && add());
      const head = h("div.small");
      const slotText = tr(slot, "text", page.lang);
      if (grouped)
        head.innerHTML =
          inline(fillVars(slotText, vars) ?? slotText) +
          ` <span class="muted">– the ${up ? "upgrades" : "expansions"} below become its sub-points</span>`;
      else head.append(h("span.muted", up ? "Upgrades (one item each)" : "Expansions & extras (one item each)"));
      head.dataset.key = slotKey;
      const slotMissing =
        grouped && translating() && published(sec) && needsWords(slot.text) && !hasTr(slot, "text", page.lang);
      if (slotMissing) delete head.dataset.key;
      clear(
        inner,
        head,
        slotMissing
          ? templateTrInput(
              (t) => t.sections.find((s) => s.id === sec.id)?.items?.find((i) => i.id === slot.id),
              "text",
              slot.text,
              slotKey,
              { multiline: false },
            )
          : null,
        h(
          "div",
          { style: { margin: "4px 0 4px " + (grouped ? "18px" : "0") } },
          names.length
            ? names.map((n) =>
                h(
                  "div.row",
                  { class: flags[n] ? "" : "off", style: { marginBottom: "4px" } },
                  checkbox(!!flags[n], (v) => ((flags[n] = v), draw(), changed()), n),
                  flags[n] &&
                    (translating()
                      ? trInField(model, notesKey, n, page.lang, changed, {
                          base: notes[n],
                          placeholder: "Description (optional)",
                          dataKey: keyOf(n),
                          class: "grow",
                        })
                      : h("input.grow", {
                          value: notes[n] || "",
                          placeholder: "Description (optional)",
                          dataset: { key: keyOf(n) },
                          oninput: (e) => (
                            e.target.value.trim() ? (notes[n] = e.target.value) : delete notes[n], changed()
                          ),
                        })),
                  h(
                    "button.icon.danger",
                    {
                      title: "Remove from this game's list",
                      onclick: async () => {
                        delete flags[n];
                        delete notes[n];
                        await (up ? removeUpgrade(model.game, n) : removeExpansion(model.game, n));
                        draw();
                        changed();
                      },
                    },
                    "×",
                  ),
                ),
              )
            : h("span.small.muted", "none yet"),
        ),
        h("div.row", h("div.grow", nameS.el), noteIn, h("button", { onclick: add }, "Add"), expOwned),
      );
    };
    draw();
    return box;
  }

  return {
    saveTemplateTr,
    templateTrInput,
    findSec,
    published,
    findItem,
    sectionCard,
    plansSection,
    textSection,
    listSection,
    customItems,
    expansionsBox,
  };
}
