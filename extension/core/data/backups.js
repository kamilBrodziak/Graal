// @ts-check
// Earlier versions of the config files, kept in the config folder's backups/<file>/<time>.json: before a save
// overwrites a file, what was on disk is copied there – at most once every 10 minutes per file, the newest 30 kept.
// A bug that writes wrong data, or a change you regret, can be undone by copying a backup back.

export const BACKUP_EVERY_MS = 10 * 60 * 1000;
export const BACKUPS_KEPT = 30;

/** "models/abc.json" -> "models__abc.json" (one folder per file) */
export const backupFolderOf = (path) => path.replaceAll("/", "__");
/** 2026-11-30T12:34:56.789Z -> 2026-11-30T12-34-56 (sorts by time, valid file name) */
export const stampOf = (date = new Date()) => date.toISOString().slice(0, 19).replaceAll(":", "-");

const lastAt = new Map(); // path -> when this page last backed it up (Date.now())

/** Copies `value` (what's on disk) to backups/ unless a backup of `path` was made less than BACKUP_EVERY_MS ago. */
export async function backup(
  root,
  path,
  value,
  { now = Date.now(), every = BACKUP_EVERY_MS, keep = BACKUPS_KEPT } = {},
) {
  if (path.startsWith("backups/") || path.startsWith("logs/")) return false;
  if (now - (lastAt.get(path) ?? 0) < every) return false;
  const dir = await (
    await root.getDirectoryHandle("backups", { create: true })
  ).getDirectoryHandle(backupFolderOf(path), { create: true });
  const names = [];
  for await (const [name, h] of dir.entries()) if (h.kind === "file" && name.endsWith(".json")) names.push(name);
  names.sort();
  // another tab may have made one recently: the newest file's time counts too
  const newest = names.at(-1);
  if (newest) {
    const t = Date.parse(newest.slice(0, 19).replace(/T(\d\d)-(\d\d)-(\d\d)$/, "T$1:$2:$3") + "Z");
    if (Number.isFinite(t) && now - t < every) {
      lastAt.set(path, t);
      return false;
    }
  }
  const w = await (await dir.getFileHandle(`${stampOf(new Date(now))}.json`, { create: true })).createWritable();
  await w.write(JSON.stringify(value, null, 2));
  await w.close();
  lastAt.set(path, now);
  for (const old of names.slice(0, Math.max(0, names.length + 1 - keep))) await dir.removeEntry(old);
  return true;
}
