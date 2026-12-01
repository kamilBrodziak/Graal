// One-off import of already published models (Printables descriptions + MakerWorld links/dates).
import { h, clear, toast, checkbox, select, fmtDate, confirmModal } from "../../core/ui/dom.js";
import { state, latestTemplate, saveModel, saveSettings, setThumb, addExpansion, newModelId } from "../../app/state.js";
import { printablesModels, makerworldModels, bestMatch, similarity } from "../sync/sources.js";
import { modelFromListing } from "./importer.js";
import { listEntries, resolvePath } from "../../core/data/store.js";
import { scanFolder, suggestMain, thumbnailOf } from "./files.js";
import { fetchTimeout } from "../../core/net.js";

let rows = null; // cached fetch results for this session

export function renderImport($view) {
  const s = state.settings;
  const log = h("span.muted.small");
  const table = h("div");
  const pr = h("input", {
    value: s.printablesUserId || "",
    placeholder: "Printables user id, e.g. 659392",
    style: { maxWidth: "260px" },
  });
  const mw = h("input", {
    value: s.makerworldHandle || "",
    placeholder: "MakerWorld handle",
    style: { maxWidth: "220px" },
  });

  const fetchBtn = h(
    "button.primary",
    {
      onclick: async () => {
        s.printablesUserId = pr.value.trim();
        s.makerworldHandle = mw.value.trim().replace(/^@/, "");
        await saveSettings();
        if (!s.printablesUserId) return toast("Enter your Printables user id", "error");
        fetchBtn.disabled = true;
        try {
          const p = await printablesModels(s.printablesUserId, (t) => (log.textContent = t));
          let m = [];
          if (s.makerworldHandle) {
            try {
              m = await makerworldModels(s.makerworldHandle, (t) => (log.textContent = t));
            } catch (e) {
              toast(`MakerWorld: ${e.message} – importing Printables only`, "error");
            }
          }
          let folders = [];
          if (state.modelsRoot) folders = (await listEntries(state.modelsRoot)).dirs.map((d) => d.name);
          rows = p.map((x) => {
            const mwHit = bestMatch(x.title, m);
            const folder =
              bestMatch(
                x.title,
                folders.map((f) => ({ title: f })),
                (c) => c.title,
                0.99,
              )?.title || "";
            // imported before: the model linked to this listing (a model that only shares the title is another one)
            const existing = state.models.find((mm) => mm.published?.printables?.id === x.id);
            return { p: x, mw: mwHit, folder, existing, selected: !existing };
          });
          rows.folders = folders;
          rows.mwAll = m;
          log.textContent = `Found ${p.length} Printables models${m.length ? ` and ${m.length} MakerWorld models` : ""}.`;
          drawTable();
        } catch (e) {
          log.textContent = "";
          toast(e.message, "error");
        } finally {
          fetchBtn.disabled = false;
        }
      },
    },
    "Fetch my models",
  );

  const importBtn = h("button.primary", { onclick: () => runImport() }, "Import selected");

  function drawTable() {
    if (!rows) return clear(table);
    const folderOpts = [{ value: "", label: "— none —" }, ...rows.folders.map((f) => ({ value: f, label: f }))];
    const mwOpts = [{ value: "", label: "— none —" }, ...rows.mwAll.map((x) => ({ value: x.id, label: x.title }))];
    clear(
      table,
      h(
        "table.list",
        h(
          "tr",
          h(
            "th",
            checkbox(
              rows.every((r) => r.selected),
              (v) => (rows.forEach((r) => (r.selected = v)), drawTable()),
            ),
          ),
          h("th", "Printables model"),
          h("th", "MakerWorld match"),
          h("th", "Model folder"),
          h("th", ""),
        ),
        rows.map((r) =>
          h(
            "tr",
            h(
              "td",
              checkbox(r.selected, (v) => (r.selected = v)),
            ),
            h(
              "td",
              h("a", { href: r.p.url, target: "_blank" }, r.p.title),
              h("div.small.muted", `published ${fmtDate(r.p.firstPublish)} · updated ${fmtDate(r.p.datePublished)}`),
            ),
            h(
              "td",
              select(mwOpts, r.mw?.id || "", (v) => (r.mw = rows.mwAll.find((x) => x.id === v) || null)),
            ),
            h(
              "td",
              rows.folders.length
                ? select(folderOpts, r.folder, (v) => (r.folder = v))
                : h("span.small.muted", "set models folder in Settings"),
            ),
            h(
              "td",
              r.existing ? h("span.badge.warn", { title: "Importing again overwrites it" }, "already imported") : null,
            ),
          ),
        ),
      ),
      h(
        "div.row",
        { style: { marginTop: "12px" } },
        importBtn,
        h(
          "span.muted.small",
          "Imported models use the latest template. Text that doesn't match a template item becomes a custom item; unknown sections go to the model's private notes.",
        ),
      ),
    );
  }

  async function runImport() {
    const sel = rows.filter((r) => r.selected);
    if (!sel.length) return toast("Nothing selected");
    if (
      sel.some((r) => r.existing) &&
      !(await confirmModal("Some selected models were imported before. Overwrite them?", { ok: "Overwrite" }))
    )
      return;
    importBtn.disabled = true;
    const t = latestTemplate();
    let n = 0;
    for (const r of sel) {
      log.textContent = `Importing ${++n}/${sel.length}: ${r.p.title}`;
      try {
        // a new model gets an id of its own: two listings with one title don't overwrite each other
        const id = r.existing?.id || (await newModelId(r.p.title));
        const m = modelFromListing(r.p, t, id);
        m.published.printables = { id: r.p.id, url: r.p.url, date: r.p.firstPublish, updated: r.p.datePublished };
        if (r.mw)
          m.published.makerworld = { id: r.mw.id, url: r.mw.url, date: r.mw.firstPublish, updated: r.mw.datePublished };
        if (r.mw && r.mw.title !== r.p.title) m.titleMakerWorld = r.mw.title.slice(0, 50);
        if (r.folder && state.modelsRoot) {
          m.files.folder = r.folder;
          try {
            const scan = await scanFolder(await resolvePath(state.modelsRoot, r.folder));
            Object.assign(m.files, suggestMain(scan));
          } catch (e) {
            console.warn(e);
          }
        }
        for (const e of Object.keys(m.expansions)) await addExpansion(m.game, e);
        await saveModel(m);
        if (r.p.imageUrl) {
          try {
            const blob = await (await fetchTimeout(r.p.imageUrl)).blob();
            await setThumb(m.id, await thumbnailOf(blob));
          } catch (e) {
            console.warn("thumbnail", e);
          }
        }
        r.existing = m;
        r.selected = false;
      } catch (e) {
        console.error(e);
        toast(`${r.p.title}: ${e.message}`, "error");
      }
    }
    log.textContent = `Imported ${sel.length} models. Open each one to check it, then click "Re-read files" to measure parts and plates.`;
    importBtn.disabled = false;
    drawTable();
  }

  clear(
    $view,
    h("h1", "Import published models"),
    h("p", h("a", { href: "#/settings" }, "← Settings")),
    h(
      "p.muted",
      "Reads your public Printables listings (and MakerWorld links and dates) and turns them into models on the current template. Use it once to set up; afterwards MyGrail's own files are the source of truth.",
    ),
    h("div.card", h("div.row.wrap", pr, mw, fetchBtn, log)),
    table,
  );
  drawTable();
}

export { similarity };
