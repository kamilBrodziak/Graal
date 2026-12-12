// Updating MyGrail (features/update/README.md) · what Settings' version box and What's new share: the version
// running, the newest release on GitHub and its notes, putting it into MyGrail's folder. Checked when the app opens
// (once a day; app.js tells you once per version) and on demand.
import { reactive } from "../../core/vendor/reactivity.js";
import { kvGet, kvSet, permissionOf } from "../../core/data/store.js";
import { busy } from "../../core/async.js";
import { moduleLabels, format } from "../../core/ui/component/labels.js";
import { state, saveSettings } from "../../app/state.js";
import { compareVersions, releasesBetween, actionsBetween, notesView } from "./releases.js";
import { repoOf, latestRelease, notesAt, download } from "./github.js";
import { readZip } from "./unzip.js";
import { installInfo, checkFolder, installFiles } from "./install.js";

const labels = await moduleLabels(import.meta.url);
const DAY = 24 * 3600 * 1000;
const manifest = chrome.runtime.getManifest();

export const upd = reactive({
  current: manifest.version,
  repo: repoOf(manifest.homepage_url),
  latest: null, // { version, tag, page, zip } of the newest release
  notes: {}, // releases.json as of the newest release
  fromRelease: true, // this copy came from a release's ZIP (install.json): a git checkout updates with git pull
  checkedAt: "",
  checking: false,
  installing: false,
  progress: "",
  error: "",
});

installInfo().then((info) => (upd.fromRelease = !!info));

/** A newer release than the one running. */
export const hasUpdate = () => !!upd.latest && compareVersions(upd.latest.version, upd.current) > 0;

/** The releases the update brings, newest first, as <g-release-notes> shows them. */
export const pendingNotes = () =>
  hasUpdate() ? notesView(releasesBetween(upd.notes, upd.current, upd.latest.version), state.settings.uiLanguage) : [];

/** It asks you to do something after updating. */
export const needsAction = () => pendingNotes().some((r) => r.sections.some((s) => s.kind === "action"));

/** Which release is the newest: GitHub's answer from the last day, unless `force` (Check now). */
export async function checkForUpdate({ force = false } = {}) {
  if (!upd.repo) return;
  const { updateCheck: cached } = await chrome.storage.local.get("updateCheck");
  if (!force && cached && Date.now() - Date.parse(cached.at) < DAY) {
    Object.assign(upd, { latest: cached.latest, notes: cached.notes || {}, checkedAt: cached.at });
    return;
  }
  await busy(upd, "checking", async () => {
    upd.error = "";
    try {
      const latest = await latestRelease(upd.repo);
      const notes =
        latest && compareVersions(latest.version, upd.current) > 0 ? await notesAt(upd.repo, latest.tag) : {};
      const at = new Date().toISOString();
      Object.assign(upd, { latest, notes, checkedAt: at });
      await chrome.storage.local.set({ updateCheck: { at, latest, notes, told: cached?.told || "" } });
    } catch (e) {
      upd.error = e.message;
    }
  });
}

/** The newer version, the first time it's seen (app.js says so once); "" when there's none or it was said. */
export async function announceOnce() {
  if (!hasUpdate()) return "";
  const { updateCheck: c } = await chrome.storage.local.get("updateCheck");
  if (!c || c.told === upd.latest.version) return "";
  await chrome.storage.local.set({ updateCheck: { ...c, told: upd.latest.version } });
  return upd.latest.version;
}

/**
 * Puts the newest release into MyGrail's folder and starts it again (runs inside a click: the folder may need
 * picking, or access granting again). A failure is shown in the box (upd.error); nothing's lost, try again.
 */
export async function installUpdate() {
  if (!hasUpdate() || !upd.latest.zip) return;
  const { version } = upd.latest;
  await busy(upd, "installing", async () => {
    upd.error = "";
    try {
      const dir = await extensionFolder();
      upd.progress = labels.downloading;
      const files = await readZip(await download(upd.latest.zip));
      const got = JSON.parse(new TextDecoder().decode(files.get("manifest.json") || new Uint8Array()) || "{}");
      if (got.version !== version) throw new Error(format(labels.wrongVersion, { version, got: got.version || "?" }));
      const before = (await installInfo())?.files || [];
      await installFiles(dir, files, before, (done, total) => (upd.progress = format(labels.writing, { done, total })));
      await state.store.log("update", format(labels.updated, { from: upd.current, to: version }), {
        files: files.size,
      });
      upd.progress = labels.restarting;
      // starting again closes the app's tabs: background.js opens this page again
      await chrome.storage.local.set({ reopenAfterUpdate: location.hash || "#/settings" });
      chrome.runtime.reload();
    } catch (e) {
      upd.progress = "";
      if (e.name !== "AbortError") upd.error = e.message; // (picking a folder cancelled)
    }
  });
}

/** MyGrail's own folder: the one picked before (access granted again if needed), else picked now and checked. */
async function extensionFolder() {
  const kept = await kvGet("extensionDir");
  if (kept && (await permissionOf(kept, true)) === "granted") {
    try {
      await checkFolder(kept, upd.current);
      return kept;
    } catch {
      /* moved or another copy: pick it again */
    }
  }
  const dir = await showDirectoryPicker({ id: "mg-extension", mode: "readwrite" });
  await checkFolder(dir, upd.current);
  await kvSet("extensionDir", dir);
  return dir;
}

/** releases.json of the running version (What's new after an update). */
async function localNotes() {
  try {
    return await (await fetch(chrome.runtime.getURL("releases.json"))).json();
  } catch {
    return {};
  }
}

/**
 * Once after an update (the app opening on a newer version than settings.json's seenVersion): what each version
 * since asks you to do goes to the Log (needs a look), and -> the releases since, newest first, for What's new ([] on
 * a first start, or when nothing changed).
 */
export async function afterUpdate() {
  const seen = state.settings.seenVersion;
  if (seen === upd.current) return [];
  state.settings.seenVersion = upd.current;
  await saveSettings();
  if (!seen || compareVersions(upd.current, seen) < 0) return [];
  const notes = await localNotes();
  const lang = state.settings.uiLanguage;
  // (the Log's texts are in English, like its other entries)
  for (const a of actionsBetween(notes, seen, upd.current, "en"))
    await state.store.log(
      "update",
      a.text,
      { version: a.version, ...(a.link ? { where: a.link } : {}) },
      { attention: true },
    );
  return notesView(releasesBetween(notes, seen, upd.current), lang);
}
