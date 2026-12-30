// The script slicing runs (slice.bat) on its way to Windows: an extension can only open a file Chrome saved itself. Either
// saved to Downloads for each run and removed after it, or kept in the Graal folder (Settings › Materials, `sliceKeep`):
// saved there the first time it's needed, then opened again each time, and written anew when it isn't this Graal's.
import { toast } from "../../core/ui/dom.js";
import { moduleLabels, format } from "../../core/ui/component/labels.js";
import { state } from "../../app/state.js";
import { readText, write } from "./exchange.js";
import { sl } from "./progress.js";
import { launcher } from "./slicers.js";

const labels = await moduleLabels(import.meta.url);

const NAME = "graal-slice.bat";

let script = 0; // its download

export const scriptText = async () => (await fetch(new URL("./slice.bat", import.meta.url))).text();

export async function openScript() {
  sl.waiting = "";
  try {
    await chrome.downloads.open(script);
  } catch (err) {
    console.error("Graal: opening the slicing script", err);
    sl.waiting = "start"; // too long since the click: another one opens it
  }
}

/** From a click: the button shown while Chrome wants one more. */
export const startScript = () => openScript();

/** Saves it with Chrome. ask: you say where. */
async function save(text, ask) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/octet-stream" }));
  try {
    script = await chrome.downloads.download({
      url,
      filename: NAME,
      saveAs: ask,
      conflictAction: ask ? "overwrite" : "uniquify",
    });
    while (!sl.stop) {
      const [d] = await chrome.downloads.search({ id: script });
      if (!d || d.state === "interrupted") throw new Error(labels.notSaved);
      if (d.state === "complete") break;
      if (!["safe", "accepted"].includes(d.danger)) sl.waiting = "keep";
      await new Promise((r) => setTimeout(r, 150));
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function remove(id) {
  await chrome.downloads.removeFile(id).catch(() => {});
  await chrome.downloads.erase({ id }).catch(() => {});
}

const keptId = async () => (await chrome.storage.local.get("slicingScript")).slicingScript || 0;

/** The one kept in the Graal folder, gone: it's not wanted there any more, or can't be used. */
export async function forgetScript() {
  const id = await keptId();
  if (!id) return;
  await remove(id);
  await chrome.storage.local.remove("slicingScript");
}

/**
 * Chrome's Save window can't be told which folder to open in: the whole path is copied instead, to paste as the file's
 * name. -> false when it isn't known (no run has found the folder yet).
 */
async function copyPath(folder) {
  const { slicingFolder: path = "" } = await chrome.storage.local.get("slicingFolder");
  if (path.split("\\").pop().toLowerCase() !== folder.toLowerCase()) return false;
  return navigator.clipboard.writeText(`${path}\\${NAME}`).then(
    () => true,
    () => false,
  );
}

/** The one in the Graal folder, as this Graal has it: there already, written anew, or saved now (you pick the folder). */
async function takeKept(text) {
  const root = state.rootHandle;
  const id = await keptId();
  const [d] = id ? await chrome.downloads.search({ id }) : [];
  const now = await readText(root, NAME);
  if (d?.exists && now !== null) {
    script = id;
    if (now === text) return;
    await write(root, NAME, text).catch((err) => console.warn("Graal: writing the slicing script", err));
    if ((await readText(root, NAME)) === text) {
      state.store.log("slicing", labels.replaced);
      toast(labels.replaced);
      return;
    }
  }
  // the first time, or it's gone (from the folder or from Chrome's list of downloads)
  await forgetScript();
  sl.waiting = (await copyPath(root.name)) ? "paste" : "save";
  try {
    await save(text, true);
  } catch (err) {
    console.warn("Graal: saving the slicing script", err);
    throw new Error(format(labels.notKept, { folder: root.name }));
  }
  if (sl.stop) return;
  if ((await readText(root, NAME)) !== text) {
    await remove(script);
    throw new Error(format(labels.notKept, { folder: root.name }));
  }
  await chrome.storage.local.set({ slicingScript: script });
}

/** Gets the script ready for a run. */
export async function takeScript(job) {
  const words = Object.fromEntries(
    Object.entries(labels).flatMap(([k, v]) => (k.startsWith("script_") ? [[k.slice(7), v]] : [])),
  );
  const text = await scriptText();
  if (state.settings.sliceKeep) return takeKept(launcher(text, { words }));
  await forgetScript();
  const { slicingFolder: hint = "" } = await chrome.storage.local.get("slicingFolder");
  return save(launcher(text, { job, hint, words }), false);
}

/** After a run: the one from Downloads goes. */
export async function dropScript() {
  if (script && script !== (await keptId())) await remove(script);
  script = 0;
}

/** What runs that were cut off left in Downloads. */
export async function tidyScripts() {
  const kept = await keptId();
  const left = await chrome.downloads.search({ filenameRegex: "graal-slice[^\\\\/]*\\.bat$" });
  for (const d of left)
    if (d.byExtensionId === chrome.runtime.id && d.id !== kept) {
      if (d.exists) await remove(d.id);
      else await chrome.downloads.erase({ id: d.id }).catch(() => {});
    }
}
