// Plans page: future updates of existing inserts and new inserts, with a game from your collection,
// a description and when. Saved in plans.json; the forum post's "plans" sections list the open ones.
import { h, clear, toast, debounce, toggle, langSwitch, confirmModal } from "../../core/ui/dom.js";
import { suggestInput } from "../../core/ui/suggest.js";
import { statusBadges } from "../games/badges.js";
import { state, savePlans, setGameName, siteLang } from "../../app/state.js";
import { search, norm, findGame } from "../games/bgg.js";
import { LANGS, BASE } from "../../core/lang.js";
import { trField, langNote } from "../../core/ui/i18n.js";
import { flash } from "../../core/ui/tabs.js";
import { newId } from "../../core/id.js";

const KINDS = [
  {
    id: "update",
    title: "Updates of existing inserts",
    add: "+ Planned update",
    hint: "Inserts you've published and want to change.",
  },
  { id: "new", title: "New inserts", add: "+ Planned insert", hint: "Games you want to make an insert for." },
];
let lang = null; // kept while the app is open
let showDone = false;

export function renderPlans($view) {
  lang = lang || siteLang("forum");
  const plans = state.plans;
  const persist = debounce(async () => {
    try {
      await savePlans();
      document.getElementById("status").textContent = `Saved ${new Date().toLocaleTimeString()}`;
    } catch (e) {
      toast(`Couldn't save plans: ${e.message}`, "error");
    }
  }, 500);
  const changed = () => ((document.getElementById("status").textContent = "Unsaved changes…"), persist());

  const body = h("div");
  const sw = langSwitch(LANGS, lang, (l) => ((lang = l), draw()));
  clear(
    $view,
    h(
      "div.toolbar",
      h("h1.grow", "Plans"),
      h("span.small.muted", "Texts in"),
      sw,
      toggle(showDone, (v) => ((showDone = v), draw()), "Show done"),
    ),
    h(
      "p.hint",
      "What you plan to do next. Forum posts list the open plans in their plan sections (in spoilers), except the plan for the game you're posting. Write each text in English first, or switch to another language and write it there – the forum uses ",
      h("strong", LANGS.find((l) => l.id === siteLang("forum"))?.label),
      " (Settings).",
    ),
    body,
  );

  const modelGames = () => [...new Set(state.models.map((m) => m.game).filter(Boolean))];
  const gameItems = (kind) => {
    const games = Object.values(state.bgg.items).filter((i) => i.type === "game");
    const known = new Set(games.map((g) => norm(g.name)));
    const mine = new Set(modelGames().map(norm));
    const local = modelGames()
      .filter((n) => !known.has(norm(n)))
      .map((n) => ({ id: "", name: n, local: true, status: {} }));
    const all = [...games, ...local];
    // updates: games you have models for first
    return kind === "update"
      ? [...all.filter((g) => mine.has(norm(g.name))), ...all.filter((g) => !mine.has(norm(g.name)))]
      : all;
  };

  function row(p, list, i) {
    const translating = lang !== BASE;
    const g = findGame(state.bgg, { bggId: p.bggId, name: p.game });
    const model = state.models.find((m) => p.game && norm(m.game) === norm(p.game));
    const setGame = (name, id) => {
      p.game = name;
      if (id) p.bggId = id;
      else delete p.bggId;
      changed();
      draw();
    };
    const gameS = suggestInput({
      value: p.game,
      placeholder: "Game – start typing",
      find: (q) => search(gameItems(p.kind), q, { limit: 12 }),
      meta: (it) => (it.local ? h("span.badge", "from your models") : statusBadges(it)),
      onPick: (it) => setGame(it.name, it.id),
      onText: (t) => setGame(t),
    });
    const localName =
      translating && p.game
        ? h("input", {
            value: state.games[p.game]?.names?.[lang] || "",
            placeholder: `${p.game} – name in ${LANGS.find((l) => l.id === lang)?.label} (optional)`,
            title: "Shared by every model and plan for this game",
            onchange: async (e) => (await setGameName(p.game, lang, e.target.value), toast("Game name saved")),
          })
        : null;
    return h(
      "div.card.plan",
      { class: p.done ? "off" : "", dataset: { key: `plan:${p.id}`, title: p.game || "Plan" } },
      h(
        "div.row",
        g?.thumbnail ? h("img.pthumb", { src: g.thumbnail, alt: "" }) : null,
        h("div.grow", gameS.el),
        trField(p, "when", lang, changed, { placeholder: "When, e.g. soon", style: { width: "150px" } }),
        toggle(!!p.done, (v) => ((p.done = v), changed(), draw()), "done", { title: "Done plans aren't posted" }),
        h(
          "button.icon",
          {
            title: "Move up",
            disabled: i === 0,
            onclick: () => (list.splice(i - 1, 0, list.splice(i, 1)[0]), reorder(), draw(), changed()),
          },
          "↑",
        ),
        h(
          "button.icon",
          {
            title: "Move down",
            disabled: i === list.length - 1,
            onclick: () => (list.splice(i + 1, 0, list.splice(i, 1)[0]), reorder(), draw(), changed()),
          },
          "↓",
        ),
        h(
          "button.icon.danger",
          {
            title: "Remove",
            onclick: async () =>
              (await confirmModal(`Remove the plan for ${p.game || "this game"}?`)) &&
              ((plans.items = plans.items.filter((x) => x !== p)), draw(), changed()),
          },
          "×",
        ),
      ),
      localName,
      trField(p, "text", lang, changed, {
        multiline: true,
        rows: 1,
        placeholder: "What you plan, e.g. a big update: both comics and the acrylic tokens",
        dataKey: `plan:${p.id}`,
      }),
      h(
        "div.small.muted.row.wrap",
        model
          ? h("a", { href: `#/model/${encodeURIComponent(model.id)}` }, `Model: ${model.title}`)
          : p.kind === "update" && p.game
            ? h("span", "no model for this game yet")
            : null,
        g ? statusBadges(g) : null,
        langNote(lang),
      ),
    );
  }

  // the order of plans.items is the posting order; each kind keeps its own order inside it
  let ordered = {};
  const reorder = () =>
    (plans.items = [
      ...ordered.update,
      ...ordered.new,
      ...plans.items.filter((p) => !KINDS.some((k) => k.id === p.kind)),
    ]);

  function draw() {
    sw.set(lang);
    ordered = Object.fromEntries(KINDS.map((k) => [k.id, plans.items.filter((p) => p.kind === k.id)]));
    clear(
      body,
      KINDS.map((k) => {
        const all = ordered[k.id];
        const shown = all.filter((p) => showDone || !p.done);
        return h(
          "section.plans",
          h(
            "div.head.row",
            h("h2.grow", k.title, " ", h("span.muted.small", `${all.filter((p) => !p.done).length} open`)),
            h(
              "button",
              {
                onclick: () => {
                  const p = {
                    id: newId("p"),
                    kind: k.id,
                    game: "",
                    text: "",
                    when: "",
                    done: false,
                    createdAt: new Date().toISOString(),
                  };
                  plans.items.push(p);
                  changed();
                  draw();
                  body.querySelector(`[data-key="plan:${p.id}"] input`)?.focus();
                },
              },
              k.add,
            ),
          ),
          h("p.hint", k.hint),
          shown.length ? shown.map((p) => row(p, all, all.indexOf(p))) : h("p.muted.small", "Nothing planned."),
        );
      }),
    );
    // jump here from a model's "translate this plan" link
    if (state.focusKey?.startsWith("plan:")) {
      const el = body.querySelector(`textarea[data-key="${CSS.escape(state.focusKey)}"]`);
      delete state.focusKey;
      if (el)
        requestAnimationFrame(
          () => (el.scrollIntoView({ block: "center" }), flash(el.closest(".card") || el), el.focus()),
        );
    }
  }
  draw();
}
