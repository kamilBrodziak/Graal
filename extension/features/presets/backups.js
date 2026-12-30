// The copies of your 3MFs an update made (graal-backup/ in the models' folders): all of them removed, from Settings ›
// Materials. Only 3MFs in those folders; anything else you put there stays, and so does the folder then.
import { moduleLabels, format } from "../../core/ui/component/labels.js";
import { listEntries, permissionOf } from "../../core/data/store.js";
import { confirmModal, toast } from "../../core/ui/dom.js";
import { state, modelDir } from "../../app/state.js";
import { BACKUP_DIR } from "../models/files.js";
import { forgetBackups } from "./presets-data.js";

const labels = await moduleLabels(import.meta.url);

/** Every copy there is: [{ dir (the model's folder), backups, name, size }]; unread: models whose folder couldn't be opened. */
async function copies() {
  const found = [];
  const seen = new Set();
  let unread = 0;
  for (const m of state.models) {
    if (!m.files?.folder || (!m.files.folderRef && seen.has(m.files.folder))) continue;
    if (!m.files.folderRef) seen.add(m.files.folder);
    const dir = await modelDir(m.files, true).catch(() => null);
    if (!dir) {
      unread++;
      continue;
    }
    const backups = await dir.getDirectoryHandle(BACKUP_DIR).catch(() => null);
    for (const f of backups ? (await listEntries(backups)).files : [])
      if (/\.3mf$/i.test(f.name)) found.push({ dir, backups, name: f.name, size: (await f.handle.getFile()).size });
  }
  return { found, unread };
}

/** From a click: says how many there are, asks, removes them. */
export async function removeBackups() {
  if (state.modelsRoot) await permissionOf(state.modelsRoot, true);
  const { found, unread } = await copies();
  if (!found.length) return toast(unread ? format(labels.unread, { n: unread }) : labels.none);
  const mb = Math.max(0.1, found.reduce((a, f) => a + f.size, 0) / 2 ** 20).toFixed(1);
  if (!(await confirmModal(format(labels.ask, { n: found.length, mb }), { title: labels.title, ok: labels.remove })))
    return;
  let left = 0;
  for (const f of found) await f.backups.removeEntry(f.name).catch(() => left++);
  for (const dir of new Set(found.map((f) => f.dir))) {
    const backups = await dir.getDirectoryHandle(BACKUP_DIR).catch(() => null);
    if (!backups) continue;
    const { dirs, files } = await listEntries(backups);
    if (!dirs.length && !files.length) await dir.removeEntry(BACKUP_DIR).catch(() => {});
  }
  await forgetBackups();
  const said = format(labels.removed, { n: found.length - left });
  state.store.log("presets", said);
  toast(left ? `${said} ${format(labels.left, { n: left })}` : said, left ? "error" : "");
}
