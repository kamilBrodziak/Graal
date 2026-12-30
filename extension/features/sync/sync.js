// Sync (top-right button): 1. your BGG games (API, or a CSV export when there's no token, or skipped),
// 2. games picked by a local name get the English one, 3. links, dates and numbers (downloads, likes…) from
// Printables and MakerWorld (2 and 3 only with My models turned on: Settings › Features), 4. other people's inserts
// from Printables and MakerWorld read again (with Models on: features/inserts).
// Everything is reported in <g-sync-dialog> (components/syncDialog), which reads `report`. It runs when you click
// ↻ Sync – with a BGG username and API token the dialog first asks which: a normal sync (BGG: only what changed since the last one) or a complete one
// (BGG: everything again, games you removed there included) – or by itself (a normal one) when the app opens and Settings › Sync says it's due (`syncDue`): then without the dialog (a
// toast sums it up) and without asking for a CSV.
import { reactive } from "../../core/vendor/reactivity.js";
import { load } from "../../core/ui/component/component.js";
import { toast } from "../../core/ui/dom.js";
import { state, app, saveModel, saveSettings, applySiteResults, saveInserts } from "../../app/state.js";
import { refreshSiteInserts } from "../inserts/read.js";
import { refreshBgg, importBggCsv, fixGameNames } from "../games/collection.js";
import { printablesDates, makerworldModels, makerworldFiles } from "./sources.js";
import { matchListings } from "../models/published.js";
import { applyStats, countChanges } from "../models/stats.js";
import { syncDue, SYNC_EVERY } from "./sync-schedule.js";
import { featuresOf } from "../../app/features.js";
import { moduleLabels, format } from "../../core/ui/component/labels.js";

const labels = await moduleLabels(import.meta.url);

export { syncDue, SYNC_EVERY };

const DIALOG = new URL("./components/syncDialog/syncDialog.js", import.meta.url);

/** The kinds of sync the dialog offers: normal (what changed on BGG) and complete (everything again). */
export const SYNC_MODES = ["normal", "complete"];

/**
 * What the dialog shows. choosing: it waits for you to pick a kind of sync (SYNC_MODES). steps: [{ id: games | names | sites, ok (undefined running · true · false failed · null
 * skipped), progress, text (an outcome in words, or an error), sum (the step's figures), rows }]; a row is
 * { key, kind, type: name | model | modelsSame | unmatched | noAccount | siteError | insert | insertsSame |
 * insertFailed, or the BGG step's (games/sync-report.js), … }; kind: ok · none (read, nothing changed) · failed (the
 * step's line says it already) · warn, err (needsLook). asking: the BGG question (CSV or skip) is waiting for you.
 */
export const report = reactive({ open: false, choosing: false, running: false, steps: [], asking: false, opened: [] });

/** A row that wants a look: its step opens by itself at the end and is counted in the dialog. */
export const needsLook = (row) => row.kind === "warn" || row.kind === "err";

let running = false;
let answer = null;
let closed = null;
let chosen = null;

/** The dialog's choice: a kind of sync (SYNC_MODES), or null to close it without syncing. */
export function chooseSync(mode) {
  report.choosing = false;
  chosen?.(mode);
}

/** The BGG question's answer: a CSV file, or null to skip the games. */
export function answerCsv(file) {
  report.asking = false;
  answer?.(file);
}

export function closeSync() {
  report.open = false;
  if (report.choosing) chooseSync(null);
  closed?.();
}

/** Ask for a CSV when there's no API token. -> File | null (skip). */
function askCsv() {
  report.asking = true;
  return new Promise((r) => (answer = r));
}

/**
 * opts.auto: started by itself (a normal sync: no dialog, no questions; a toast at the end). Otherwise the dialog
 * asks which kind first (when BGG can be read), and closing it then syncs nothing.
 */
export async function runSync(onDone = () => {}, { auto = false } = {}) {
  if (running) return;
  running = true;
  const s = state.settings;
  const canRead = !!(s.bggUsername && (await app.bggToken()));
  Object.assign(report, {
    steps: [],
    running: false,
    choosing: !auto && canRead,
    asking: false,
    opened: [],
    open: !auto,
  });
  let mode = "normal";
  if (!auto) {
    await load(DIALOG);
    if (!document.querySelector("g-sync-dialog")) document.body.append(document.createElement("g-sync-dialog"));
    if (canRead) mode = await new Promise((r) => (chosen = r));
    if (!mode) {
      running = false;
      report.open = false;
      return;
    }
  }
  report.running = true;
  /** a step of the report (reactive: the dialog shows its progress as it goes) */
  const line = (id, title) => {
    report.steps.push({ id, title, ok: undefined, progress: "", text: "", sum: null, rows: [] });
    const step = report.steps[report.steps.length - 1];
    return {
      progress: (t) => (step.progress = t),
      done: (ok, text, rows = [], sum = null) => Object.assign(step, { ok, text, rows, sum, progress: "" }),
    };
  };
  const ref = (m) => ({ id: m.id, title: m.title || m.id });
  try {
    // 1. games
    const games = line("games", labels.games);
    try {
      if (canRead) {
        const r = await refreshBgg(app, games.progress, { complete: mode === "complete" });
        games.done(true, r.text, r.rows);
      } else {
        const file = auto ? null : await askCsv();
        if (file) {
          const r = await importBggCsv(app, file);
          games.done(true, r.text, r.rows);
        } else games.done(null, labels.skipped);
      }
    } catch (e) {
      games.done(false, e.message);
    }

    // 2 and 3 are about your models: not with Models turned off (Settings › Features)
    if (featuresOf(s).myModels) {
      // 2. models and plans picked by a local game name
      const names = line("names", labels.names);
      try {
        const changed = await fixGameNames(app);
        names.done(
          true,
          changed.length ? format(labels.namesChanged, { n: changed.length }) : labels.namesMatch,
          changed.map((c, i) => ({
            key: `n${i}`,
            kind: "ok",
            type: "name",
            from: c.from,
            to: c.to,
            model: c.model ? ref(c.model) : null,
          })),
          { changed: changed.length },
        );
      } catch (e) {
        names.done(false, e.message);
      }

      // 3. links and dates from the sites
      const sites = line("sites", labels.sites);
      try {
        await applySiteResults();
        const listings = [];
        const notes = [];
        // one site failing doesn't stop the other
        if (s.printablesUserId) {
          try {
            listings.push(...(await printablesDates(s.printablesUserId, sites.progress)));
          } catch (e) {
            notes.push({ type: "siteError", kind: "err", site: "printables", text: e.message });
          }
        } else notes.push({ type: "noAccount", kind: "warn", site: "printables" });
        if (s.makerworldHandle) {
          try {
            listings.push(...(await makerworldModels(s.makerworldHandle, sites.progress)));
          } catch (e) {
            notes.push({ type: "siteError", kind: "err", site: "makerworld", text: e.message });
          }
        } else notes.push({ type: "noAccount", kind: "warn", site: "makerworld" });
        const { changes, unmatched } = matchListings(state.models, listings);
        // one row per model: what changed on which site ({ site, linked, fields } or, its numbers, { site, counts })
        const perModel = new Map();
        const note = (m, change) => (perModel.get(m) || perModel.set(m, []).get(m)).push(change);
        for (const c of changes) {
          c.model.published[c.site] = { ...(c.model.published[c.site] || {}), ...c.set };
          await saveModel(c.model, { touch: false });
          const fields = Object.keys(c.set).filter((k) => k !== "id" && !(c.linked && (k === "url" || k === "date")));
          note(c.model, { site: c.site, linked: Boolean(c.linked), fields });
        }
        // MakerWorld's 3MF profile (own edit page) isn't in the listing: one request per model that lacks it
        for (const m of state.models) {
          const p = m.published?.makerworld;
          if (!p?.url || p.profileId) continue;
          try {
            sites.progress(`MakerWorld 3MF: ${m.title}…`);
            const id = (await makerworldFiles(p.id || (p.url.match(/models\/(\d+)/) || [])[1])).profileId;
            if (id) {
              p.profileId = id;
              await saveModel(m, { touch: false });
              note(m, { site: "makerworld", linked: false, fields: ["profileId"] });
            }
          } catch {
            /* not critical: the 3MF button just stays hidden */
          }
        }
        // the counts (downloads, likes…): today's totals; the previous Sync's stay for "+N since the previous Sync"
        const updated = perModel.size; // models with a link or date changed: the numbers are counted apart
        const at = new Date().toISOString();
        const counted = applyStats(state.models, listings, at);
        const same = [];
        for (const m of counted) {
          await saveModel(m, { touch: false });
          const moved = countChanges(m, at);
          moved.forEach((c) => note(m, c));
          if (!perModel.has(m)) same.push(m.title || m.id);
        }
        const rows = [...perModel].map(([m, list], i) => ({
          key: `m${i}`,
          kind: "ok",
          type: "model",
          model: ref(m),
          changes: list,
        }));
        if (same.length) rows.push({ key: "same", kind: "none", type: "modelsSame", names: same.sort() });
        unmatched.forEach((u, i) =>
          rows.push({ key: `u${i}`, kind: "warn", type: "unmatched", url: u.url, title: u.title, site: u.site }),
        );
        notes.forEach((n, i) => rows.push({ key: `e${i}`, ...n }));
        const skipped = !s.printablesUserId && !s.makerworldHandle;
        const sum = {
          listings: listings.length,
          updated,
          counted: counted.length,
          unmatched: unmatched.length,
        };
        sites.done(
          skipped ? null : listings.length > 0,
          skipped
            ? labels.sitesSkipped
            : format(labels.sitesRead, sum) +
                (sum.counted ? format(labels.sitesCounted, sum) : "") +
                (sum.unmatched ? format(labels.sitesUnmatched, sum) : "") +
                ".",
          skipped ? [] : rows,
          skipped ? null : sum,
        );
      } catch (e) {
        sites.done(false, e.message);
      }
    }
    // 4. other people's inserts (the Inserts page) from Printables and MakerWorld
    if (featuresOf(s).models) {
      const others = line("inserts", labels.inserts);
      try {
        const r = await refreshSiteInserts(state.inserts.inserts, others.progress);
        if (r.read) await saveInserts();
        const rows = r.list
          .filter((x) => x.updated || x.error)
          .map((x) => ({
            key: `i${x.id}`,
            kind: x.error ? "failed" : "ok",
            type: x.error ? "insertFailed" : "insert",
            insert: { id: x.id, title: x.title },
            text: x.error || "",
          }));
        const same = r.list.filter((x) => !x.updated && !x.error).map((x) => x.title);
        if (same.length) rows.push({ key: "same", kind: "none", type: "insertsSame", names: same.sort() });
        others.done(
          r.read || r.failed ? !r.failed || r.read > 0 : null,
          r.read || r.failed ? format(labels.insertsRead, r) : labels.insertsNone,
          rows,
        );
      } catch (e) {
        others.done(false, e.message);
      }
    }
    s.lastSync = new Date().toISOString();
    await saveSettings();
    window.dispatchEvent(new CustomEvent("mg:synced"));
  } finally {
    running = false;
    report.running = false;
    report.opened = report.steps.filter((st) => st.rows.some((r) => needsLook(r))).map((st) => st.id);
    if (auto) {
      const failed = report.steps.filter((o) => o.ok === false);
      toast(
        failed.length
          ? format(labels.autoFailed, { steps: failed.map((o) => `${o.title} – ${o.text}`).join(" · ") })
          : format(labels.autoDone, { steps: report.steps.map((o) => o.text).join(" · ") }),
        failed.length ? "error" : undefined,
      );
    } else await new Promise((r) => (closed = r));
    onDone();
  }
}
