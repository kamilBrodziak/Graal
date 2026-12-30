// The files Graal and the slicing script tell each other things with (slicing.js, script.js, features/presets).

/**
 * A sign for the script: an empty file, there or not. Made and never written: the script may take it away at once, and
 * a write still going then fails ("state cached in an interface object…").
 */
export const sign = (dir, name) => dir.getFileHandle(name, { create: true });

export async function write(dir, name, what) {
  const w = await (await dir.getFileHandle(name, { create: true })).createWritable();
  await w.write(what);
  await w.close();
}

/** A file the script writes: its text, null when it isn't there (yet). */
export async function readText(dir, name) {
  try {
    return await (await (await dir.getFileHandle(name)).getFile()).text();
  } catch {
    return null;
  }
}
