// Sync (top-right button): 1. your BGG games (API, or a CSV export when there's no token, or skipped),
// 2. games picked by a local name get the English one, 3. links, dates and numbers (downloads, likes…) from
// Printables and MakerWorld.
// Everything is reported in one dialog at the end. It runs when you click ↻ Sync, or by itself when the app
// opens and Settings › Sync says it's due (`syncDue`): then without the dialog (a toast sums it up) and without
// asking for a CSV.
import { h, clear, modal, toast } from "../../core/ui/dom.js";
import { state, app, saveModel, saveSettings, applySiteResults } from "../../app/state.js";
import { refreshBgg, importBggCsv, fixGameNames } from "../games/collection.js";
import { printablesDates, makerworldModels, makerworldFiles } from "./sources.js";
import { matchListings } from "../models/published.js";
import { applyStats } from "../models/stats.js";
import { syncDue, SYNC_EVERY } from "./sync-schedule.js";

export { syncDue, SYNC_EVERY };

let running = false;

/** Ask for a CSV when there's no API token. -> File | null (skip). */
function askCsv() {
  const pick = h("input", { type: "file", accept: ".csv,text/csv", hidden: true });
  const dlg = modal({
    title: "BoardGameGeek",
    body: h(
      "div",
      h("p", "There's no BGG API token in Settings, so MyGrail can't fetch your collection."),
      h(
        "p",
        "Import your collection's CSV export instead (on BGG: your collection → Export), or skip the games – Sync then only updates links and dates from Printables and MakerWorld.",
      ),
      pick,
    ),
    buttons: [
      { label: "Skip games", value: "skip" },
      { label: "Import CSV…", primary: true, onclick: () => pick.click() },
    ],
  });
  pick.addEventListener("change", () => dlg.close(pick.files[0] || "skip"));
  return dlg.done.then((v) => (v instanceof File ? v : null));
}

/** opts.auto: started by itself (no dialog, no questions; a toast at the end). */
export async function runSync(onDone = () => {}, { auto = false } = {}) {
  if (running) return;
  running = true;
  /** each step's outcome, for the automatic run's toast */
  const outcome = [];
  const steps = h("ul.steps");
  // a step: ✓ (green) done, ✗ (red) failed, – skipped; its lines are rows with their own mark
  const line = (title) => {
    const icon = h("span.mark.busy", "…");
    const det = h("div.det");
    steps.append(h("li", icon, h("strong", title), det));
    return {
      progress: (t) => (det.textContent = t),
      done: (ok, text, rows = []) => {
        outcome.push({ title, ok, text });
        icon.className = `mark ${ok === null ? "skip" : ok ? "ok" : "err"}`;
        icon.textContent = ok === null ? "–" : ok ? "✓" : "✗";
        clear(det, text, rows.length ? h("ul.rows", rows) : null);
      },
    };
  };
  /** One report row: kind "ok" | "warn" | "err", then text and nodes (titles, site names in bold). */
  const row = (kind, ...parts) =>
    h("li", h(`span.mark.${kind}`, { ok: "✓", warn: "!", err: "✗" }[kind]), h("span", parts));
  const modelLink = (m) =>
    h("a.strong", { href: `#/model/${encodeURIComponent(m.id)}`, onclick: () => dlg.close(null) }, m.title || m.id);
  const siteName = (site) => h("strong", site === "printables" ? "Printables" : "MakerWorld");
  // the automatic run reports in a toast: the steps are drawn, just not shown
  const dlg = auto
    ? { close: () => {}, setButtons: () => {}, done: Promise.resolve(null) }
    : modal({ title: "Sync", body: steps, buttons: [] });
  const s = state.settings;
  try {
    // 1. games
    const games = line("BoardGameGeek collection");
    try {
      if (s.bggUsername && (await app.bggToken())) {
        games.done(true, await refreshBgg(app, games.progress));
      } else {
        games.progress("Waiting for your choice…");
        const file = auto ? null : await askCsv();
        if (file) games.done(true, await importBggCsv(app, file));
        else games.done(null, "Skipped.");
      }
    } catch (e) {
      games.done(false, e.message);
    }

    // 2. models and plans picked by a local game name
    const names = line("Game names in models and plans");
    try {
      const changed = await fixGameNames(app);
      names.done(
        true,
        changed.length
          ? `${changed.length} switched to BGG's English name (the local name is kept as the translation):`
          : "All match BGG.",
        changed.map((c) =>
          row(
            "ok",
            h("strong", c.from),
            " → ",
            h("strong", c.to),
            h("span.muted", c.model ? " · model " : " · plan"),
            c.model ? modelLink(c.model) : null,
          ),
        ),
      );
    } catch (e) {
      names.done(false, e.message);
    }

    // 3. links and dates from the sites
    const sites = line("Printables and MakerWorld: links, dates and numbers");
    try {
      await applySiteResults();
      const listings = [];
      const notes = [];
      // one site failing doesn't stop the other
      if (s.printablesUserId) {
        try {
          listings.push(...(await printablesDates(s.printablesUserId, sites.progress)));
        } catch (e) {
          notes.push(`Printables: ${e.message}`);
        }
      } else notes.push("Printables: no user id in Settings, skipped.");
      if (s.makerworldHandle) {
        try {
          listings.push(...(await makerworldModels(s.makerworldHandle, sites.progress)));
        } catch (e) {
          notes.push(`MakerWorld: ${e.message}`);
        }
      } else notes.push("MakerWorld: no handle in Settings, skipped.");
      const { changes, unmatched } = matchListings(state.models, listings);
      // one row per model: what changed on which site
      const perModel = new Map(); // model -> [nodes]
      const note = (m, ...nodes) => (perModel.get(m) || perModel.set(m, []).get(m)).push(nodes);
      const FIELD = { url: "link", date: "published date", updated: "updated date", profileId: "3MF profile" };
      for (const c of changes) {
        c.model.published[c.site] = { ...(c.model.published[c.site] || {}), ...c.set };
        await saveModel(c.model, { touch: false });
        const what = Object.keys(c.set).filter((k) => k !== "id" && !(c.linked && (k === "url" || k === "date")));
        if (c.linked)
          note(
            c.model,
            "linked to ",
            siteName(c.site),
            what.length ? ` (${what.map((k) => FIELD[k] || k).join(", ")})` : "",
          );
        else note(c.model, siteName(c.site), `: ${what.map((k) => FIELD[k] || k).join(", ")}`);
      }
      // MakerWorld's 3MF profile (own edit page) isn't in the listing: one request per model that lacks it
      for (const m of state.models) {
        const p = m.published?.makerworld;
        if (!p?.url || p.profileId) continue;
        try {
          sites.progress(`Reading MakerWorld 3MF profile of ${m.title}…`);
          const id = (await makerworldFiles(p.id || (p.url.match(/models\/(\d+)/) || [])[1])).profileId;
          if (id) {
            p.profileId = id;
            await saveModel(m, { touch: false });
            note(m, h("strong", "MakerWorld"), " 3MF profile");
          }
        } catch {
          /* not critical: the 3MF button just stays hidden */
        }
      }
      // the counts (downloads, likes…): today's totals; the previous Sync's stay for "+N since the previous Sync"
      const counted = applyStats(state.models, listings, new Date().toISOString());
      for (const m of counted) await saveModel(m, { touch: false });
      const rows = [...perModel].map(([m, list]) =>
        row(
          "ok",
          modelLink(m),
          ": ",
          list.flatMap((nodes, i) => (i ? [" · ", ...nodes] : nodes)),
        ),
      );
      for (const u of unmatched)
        rows.push(
          row(
            "warn",
            "Not matched to a model: ",
            h("a.strong", { href: u.url, target: "_blank", rel: "noopener" }, u.title),
            " on ",
            siteName(u.site),
            h("span.muted", " – import it from Settings, or paste its link into the model"),
          ),
        );
      for (const n of notes) rows.push(row(/skipped/.test(n) ? "warn" : "err", n));
      const skipped = !s.printablesUserId && !s.makerworldHandle;
      sites.done(
        skipped ? null : listings.length > 0,
        skipped
          ? "Skipped – add your Printables user id and MakerWorld handle in Settings."
          : `${listings.length} listings read, ${perModel.size} models updated${counted.length ? `, numbers for ${counted.length}` : ""}${unmatched.length ? `, ${unmatched.length} not matched` : ""}.`,
        skipped ? [] : rows,
      );
    } catch (e) {
      sites.done(false, e.message);
    }
    s.lastSync = new Date().toISOString();
    await saveSettings();
    window.dispatchEvent(new CustomEvent("mg:synced"));
  } finally {
    running = false;
    if (auto) {
      const failed = outcome.filter((o) => o.ok === false);
      toast(
        failed.length
          ? `Automatic sync: ${failed.map((o) => `${o.title} – ${o.text}`).join(" · ")}`
          : `Automatic sync done: ${outcome.map((o) => o.text).join(" · ")}`,
        failed.length ? "error" : undefined,
      );
    }
    dlg.setButtons([{ label: "Close", value: null, primary: true }]);
    await dlg.done;
    onDone();
  }
}
