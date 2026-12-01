// Settings: folders, sites, languages, materials, currencies, BGG token.
import { h, clear, toast, select, toggle, checkbox, confirmModal } from "../core/ui/dom.js";
import { ALL_CURRENCIES } from "../features/games/rates.js";
import { sleeveLabel } from "../features/games/costs.js";
import {
  state,
  pickConfigFolder,
  pickModelsRoot,
  modelsRootIsConfig,
  bggToken,
  setBggToken,
  saveSettings,
  reloadModels,
  applyLanguages,
  writeGamesIndex,
} from "./state.js";
import { LANGS, BASE, KNOWN_LANGS } from "../core/lang.js";
import { PUBLISH_SITES } from "../features/models/template.js";
import { $view } from "./app.js";
import { UI_LANGUAGES, setLanguage } from "../core/ui/component/labels.js";
import { newId } from "../core/id.js";

/* ---------- settings ---------- */

export function renderSettings() {
  const s = state.settings;
  const save = async () => {
    await saveSettings();
    writeGamesIndex(); // currencies / languages offered by the order-capture panel
    toast("Settings saved");
  };
  const input = (obj, key, props = {}) =>
    h("input", { ...props, value: obj[key] || "", onchange: (e) => ((obj[key] = e.target.value.trim()), save()) });
  clear(
    $view,
    h("h1", "Settings"),
    h(
      "div.card",
      h("h2", "Folders"),
      h("p", "Config folder (models, templates, thumbnails): ", h("strong", state.configHandle?.name || "–")),
      h(
        "p",
        "Models folder, the main folder all your model folders live in (e.g. D:\\3dPrints; only read): ",
        h("strong", state.modelsRoot?.name || "not set"),
      ),
      h(
        "p.hint",
        "A model's Model folder list shows its subfolders, Browse… opens in it, and a model without a folder gets the subfolder that matches its game picked automatically.",
      ),
      (() => {
        const warn = h("div");
        modelsRootIsConfig().then(
          (bad) =>
            bad &&
            warn.append(
              h(
                "div.warnbox",
                "The models folder is the config folder. Change it to the folder that holds your model folders (e.g. D:\\3dPrints).",
              ),
            ),
        );
        return warn;
      })(),
      h(
        "div.row",
        h(
          "button",
          {
            onclick: async () => {
              try {
                await pickConfigFolder();
                toast("Config folder changed – models loaded from the new folder");
                renderSettings();
              } catch (e) {
                if (e.name !== "AbortError") toast(e.message, "error");
              }
            },
          },
          "Change config folder…",
        ),
        h(
          "button",
          {
            onclick: async () => {
              try {
                await pickModelsRoot();
                renderSettings();
              } catch (e) {
                if (e.name !== "AbortError") toast(e.message, "error");
              }
            },
          },
          "Change models folder…",
        ),
        h(
          "button",
          { onclick: async () => (await reloadModels(), toast(`Reloaded ${state.models.length} models`)) },
          "Reload from disk",
        ),
      ),
      h(
        "p.hint",
        "The config folder always holds MyGrail's data. A model's files folder can be anywhere: inside the models folder it's saved as a relative path (moving the whole folder only needs this setting changed); a folder elsewhere is remembered by this browser and may need an Allow access click after a restart.",
      ),
    ),
    h(
      "div.card",
      h("h2", "Your profiles"),
      h(
        "div.grid2",
        h(
          "label.field",
          h("span", "Printables user id (number in your profile URL, e.g. 659392)"),
          input(s, "printablesUserId"),
        ),
        h("label.field", h("span", "MakerWorld handle (without @)"), input(s, "makerworldHandle")),
      ),
      h(
        "div.row",
        h("button", { onclick: () => (location.hash = "#/import") }, "Import published models…"),
        h("span.hint", "Reads your public Printables listings (and MakerWorld links) and turns them into models."),
      ),
    ),
    syncCard(s, save),
    bggCard(s, input, save),
    h(
      "div.card",
      h("h2", "Publish pages"),
      h(
        "p.hint",
        "The page that opens when you click Publish. If a site changes its upload address, paste the new one here. The helper panel appears on any page of the site while a publish job is open.",
      ),
      h(
        "div.grid2",
        h("label.field", h("span", "Printables – new model"), input(s.publishUrls, "printables")),
        h("label.field", h("span", "MakerWorld – upload"), input(s.publishUrls, "makerworld")),
      ),
      h(
        "div.grid2",
        h(
          "label.field",
          h("span", "Forum – reply in your topic (posting.php?mode=reply&t=… – t is the topic)"),
          input(s.publishUrls, "forum"),
        ),
        h(
          "label.field",
          h("span", "Your forum user name (optional: Find my posts then only takes your posts)"),
          input(s, "forumUser"),
        ),
      ),
    ),
    appLanguageCard(s, save),
    languageCard(s, save),
    currencyCard(s, save),
    materialsCard(s, save),
  );
}

/** Settings card: the languages besides English (add / rename / remove) and the language of each site. */
/** The app's own language (pages built from components: their labels), not the languages your texts are written in. */
function appLanguageCard(s, save) {
  return h(
    "div.card",
    h("h2", "App language"),
    h(
      "p.hint",
      "The language MyGrail itself is shown in (the Games page so far). Your models' texts have their own languages (Languages, below).",
    ),
    select(
      UI_LANGUAGES.map((l) => ({ value: l.id, label: l.label })),
      s.uiLanguage || "en",
      (v) => {
        s.uiLanguage = v;
        setLanguage(v);
        save();
      },
      { style: { width: "auto" } },
    ),
  );
}

function languageCard(s, save) {
  const box = h("div");
  const draw = () => {
    s.languages = (s.languages || []).filter((l) => l.id && l.id !== BASE);
    applyLanguages();
    const used = new Set([BASE, ...s.languages.map((l) => l.id)]);
    const known = KNOWN_LANGS.filter((k) => !used.has(k.id));
    const pick = select(
      [
        { value: "", label: "— add a language —" },
        ...known.map((k) => ({ value: k.id, label: `${k.label} (${k.id})` })),
        { value: "?", label: "Other (type its code)…" },
      ],
      "",
      (v) => {
        if (!v) return;
        let id = v;
        let label = KNOWN_LANGS.find((k) => k.id === v)?.label;
        if (v === "?") {
          id = (prompt("Two-letter language code (ISO 639-1), e.g. ro for Romanian:") || "").trim().toLowerCase();
          if (!/^[a-z]{2,3}$/.test(id) || used.has(id)) return draw();
          label = (prompt("Its name, as you want to see it:", id.toUpperCase()) || id).trim();
        }
        s.languages.push({ id, label });
        save();
        draw();
      },
      { style: { width: "auto" } },
    );
    clear(
      box,
      h(
        "p.hint",
        "Texts are written in English; each language here can have its own translation of any text (switch the language at the top of a model, the template or the plans). Removing a language only hides it: its translations stay in your files, and adding it back brings them back.",
      ),
      h(
        "div.langlist",
        h("div.row", h("span.badge", "EN"), h("strong.grow", "English"), h("span.small.muted", "the base language")),
        s.languages.map((l, i) =>
          h(
            "div.row",
            h("span.badge.lang", l.id.toUpperCase()),
            h("input.grow", {
              value: l.label || "",
              title: "Name shown in the language switches",
              onchange: (e) => ((l.label = e.target.value.trim() || l.id), save(), draw()),
            }),
            h(
              "button.icon.danger",
              {
                title: `Remove ${l.label} (its translations are kept in your files)`,
                onclick: async () => {
                  if (
                    !(await confirmModal(
                      `Remove ${l.label}? Its translations stay in your files and come back if you add ${l.id.toUpperCase()} again.`,
                    ))
                  )
                    return;
                  s.languages.splice(i, 1);
                  applyLanguages(); // a site that used it goes back to English
                  save();
                  draw();
                },
              },
              "×",
            ),
          ),
        ),
        h("div.row", pick),
      ),
      h("h3", "Language of each site"),
      h(
        "p.hint",
        "Its preview tab switches to it, and Publish uses it. Anything not translated yet goes out in English, so Publish asks for it first.",
      ),
      h(
        "div.grid3",
        PUBLISH_SITES.map((site) =>
          h(
            "label.field",
            h("span", site.label),
            select(
              LANGS.map((l) => ({ value: l.id, label: l.label })),
              s.langs[site.id],
              (v) => ((s.langs[site.id] = v), save()),
            ),
          ),
        ),
      ),
    );
  };
  draw();
  return h("div.card", h("h2", "Languages"), box);
}

/** Settings card: sleeve products and the filament price (in the default currency), for the games' totals. */
function materialsCard(s, save) {
  const box = h("div");
  const draw = () => {
    const field = (p, key, props = {}) =>
      h("input", {
        value: p[key] ?? "",
        ...props,
        onchange: (e) => (
          (p[key] =
            props.type === "number" ? (e.target.value === "" ? null : Number(e.target.value)) : e.target.value.trim()),
          save()
        ),
      });
    clear(
      box,
      h(
        "p.hint",
        `Used on the Games page: a game's total includes its sleeves (the share of packs you use) and its insert (your model's filament grams × the price per kg). Prices in ${s.currency}.`,
      ),
      h(
        "div.grid3",
        h(
          "label.field",
          h("span", `Filament, price per kg (${s.currency})`),
          field(s, "filamentPerKg", { type: "number", min: "0", step: "0.01", placeholder: "e.g. 80" }),
        ),
      ),
      h("h3", "Sleeves"),
      h(
        "table.list.sleeves",
        h(
          "tr",
          h("th", "Brand"),
          h("th", "Name"),
          h("th", "Size (mm)"),
          h("th", "Per pack"),
          h("th", `Pack price (${s.currency})`),
          h("th"),
        ),
        s.sleeves.map((p, i) =>
          h(
            "tr",
            h("td", field(p, "brand")),
            h("td", field(p, "name")),
            h("td", field(p, "size", { placeholder: "63.5x88" })),
            h("td", field(p, "perPack", { type: "number", min: "1", step: "1" })),
            h("td", field(p, "packPrice", { type: "number", min: "0", step: "0.01" })),
            h(
              "td",
              h(
                "button.icon.danger",
                {
                  title: "Remove (games using it lose that sleeve row's cost)",
                  onclick: async () =>
                    (await confirmModal(`Remove ${sleeveLabel(p)}?`)) && (s.sleeves.splice(i, 1), save(), draw()),
                },
                "×",
              ),
            ),
          ),
        ),
      ),
      h(
        "button.link",
        {
          onclick: () => (
            s.sleeves.push({
              id: newId("sl"),
              brand: s.sleeves.at(-1)?.brand || "",
              name: "",
              size: "",
              perPack: 100,
              packPrice: null,
            }),
            save(),
            draw()
          ),
        },
        "+ Add sleeves",
      ),
    );
  };
  draw();
  return h("div.card", h("h2", "Materials"), box);
}

/** Settings card: the currencies you use, the default one, and exchange rates (NBP per purchase date). */
function currencyCard(s, save) {
  const box = h("div");
  const draw = () => {
    s.currencies = [...new Set(["PLN", ...(s.currencies || []), s.currency])].filter((c) => ALL_CURRENCIES.includes(c));
    const days = Object.keys(state.rates?.days || {}).length;
    clear(
      box,
      h(
        "div.field",
        h("span.small.muted", "Your currencies (offered next to prices and for the totals)"),
        h(
          "div.row.wrap",
          ALL_CURRENCIES.map((c) =>
            checkbox(
              s.currencies.includes(c),
              (on) => (
                (s.currencies = on
                  ? [...s.currencies, c]
                  : s.currencies.filter((x) => x !== c || x === "PLN" || x === s.currency)),
                save(),
                draw()
              ),
              c,
              c === "PLN" || c === s.currency
                ? { title: "Always on (PLN is the rates' base; the default can't be turned off)" }
                : {},
            ),
          ),
        ),
      ),
      h(
        "div.grid3",
        h(
          "label.field",
          h("span", "Default currency (new prices, totals)"),
          select(s.currencies, s.currency, (v) => ((s.currency = v), save(), draw())),
        ),
        h(
          "label.field",
          h("span", "Exchange rates"),
          toggle(s.autoRates !== false, (v) => ((s.autoRates = v), save()), "NBP rate of each purchase date", {
            title:
              "Fetched from api.nbp.pl (the Polish central bank's average rates) once per date and kept in rates.json",
          }),
        ),
        h("div.field", h("span", "Stored"), h("span.small", `${days} days of NBP rates`)),
        h(
          "label.field",
          {
            title:
              "Added to shipping a shop shows without tax (Gamefound), when you tick it in the capture panel. It's the tax of the country it's delivered to.",
          },
          h("span", "Tax on shipping (%)"),
          h("input", {
            type: "number",
            min: "0",
            max: "100",
            step: "0.1",
            value: s.shippingTax ?? 23,
            onchange: (e) => ((s.shippingTax = e.target.value === "" ? 23 : Number(e.target.value)), save()),
          }),
        ),
      ),
      h(
        "p.hint",
        "A price is converted with the rate of its purchase date (weekends and holidays use the last working day before); without a date, today's rate. Until a rate is fetched (or with fetching off), these rates are used – how many PLN one unit costs:",
      ),
      h(
        "div.grid3",
        s.currencies
          .filter((c) => c !== "PLN")
          .map((c) =>
            h(
              "label.field",
              h("span", `1 ${c} in PLN`),
              h("input", {
                type: "number",
                step: "0.0001",
                min: "0",
                value: s.rates[c] ?? "",
                onchange: (e) => ((s.rates[c] = Number(e.target.value) || s.rates[c]), save()),
              }),
            ),
          ),
      ),
    );
  };
  draw();
  return h("div.card", h("h2", "Currencies"), box);
}

/** Settings card: BGG username (config folder) and API token (this browser only). */
/** Settings card: how often ↻ Sync runs by itself (when the app opens and it's due). */
function syncCard(s, save) {
  return h(
    "div.card",
    h("h2", "Sync"),
    h(
      "label.field",
      h("span", "Run Sync by itself"),
      select(
        [
          { value: "manual", label: "Never – only when I click ↻ Sync" },
          { value: "week", label: "Once a week" },
          { value: "month", label: "Once a month" },
        ],
        s.syncEvery || "manual",
        (v) => ((s.syncEvery = v), save()),
      ),
    ),
    h(
      "p.hint",
      "When the app opens and the last sync is older than this, Sync runs in the background: your BGG collection (with an API token; no CSV question), then links and dates from Printables and MakerWorld. A message sums it up; ↻ Sync shows the full report.",
    ),
  );
}

function bggCard(s, input) {
  const tokenIn = h("input", { type: "password", placeholder: "paste the token from BGG", autocomplete: "off" });
  const show = h(
    "button.icon",
    { title: "Show / hide", onclick: () => (tokenIn.type = tokenIn.type === "password" ? "text" : "password") },
    "👁",
  );
  const state_ = h("span.small.muted");
  bggToken().then((t) => {
    tokenIn.value = t;
    state_.textContent = t ? "Token saved in this browser." : "No token yet.";
  });
  tokenIn.addEventListener("change", async () => {
    await setBggToken(tokenIn.value.trim());
    state_.textContent = tokenIn.value.trim() ? "Token saved in this browser." : "Token removed.";
    toast("BGG token saved");
  });
  return h(
    "div.card",
    h("h2", "BoardGameGeek"),
    h(
      "p.hint",
      "BGG's API needs a token: register a free app on ",
      h(
        "a",
        { href: "https://boardgamegeek.com/using_the_xml_api", target: "_blank", rel: "noopener" },
        "boardgamegeek.com/using_the_xml_api",
      ),
      " and paste its token here. Without one, import your collection's CSV export on the ",
      h("a", { href: "#/games" }, "Games"),
      " page.",
    ),
    h(
      "div.grid2",
      h("label.field", h("span", "BGG username"), input(s, "bggUsername", { placeholder: "your BGG username" })),
      h(
        "label.field",
        h("span", "API token (kept in this browser only, not in the config folder)"),
        h("div.row", tokenIn, show),
        state_,
      ),
    ),
  );
}
