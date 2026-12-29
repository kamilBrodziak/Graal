// Test helper: an in-memory config folder (File System Access calls the store uses).

/** An in-memory folder with the File System Access calls the store uses. */
export function memFolder() {
  const make = () => {
    const files = new Map();
    const dirs = new Map();
    const dir = {
      kind: "directory",
      files,
      dirs,
      async getDirectoryHandle(name, o) {
        if (!dirs.has(name)) {
          if (!o?.create) throw Object.assign(new Error("nf"), { name: "NotFoundError" });
          dirs.set(name, make());
        }
        return dirs.get(name);
      },
      async getFileHandle(name, o) {
        if (!files.has(name) && !o?.create) throw Object.assign(new Error("nf"), { name: "NotFoundError" });
        return {
          kind: "file",
          // (written into another file as is: a copy)
          getFile: async () => ({
            size: files.get(name).length,
            text: async () => files.get(name),
            arrayBuffer: async () => Uint8Array.from(Buffer.from(files.get(name))).buffer,
            toString: () => files.get(name),
          }),
          createWritable: async () => {
            let buf = "";
            return {
              // (bytes are kept as bytes, text as text)
              write: async (d) => void (buf = d instanceof Uint8Array ? d : buf + d),
              close: async () => void files.set(name, buf),
            };
          },
        };
      },
      async removeEntry(name) {
        files.delete(name);
        dirs.delete(name);
      },
      async *entries() {
        for (const n of files.keys()) yield [n, await dir.getFileHandle(n)];
        for (const [n, d] of dirs) yield [n, d];
      },
    };
    return dir;
  };
  return make();
}
