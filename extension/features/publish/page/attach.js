// Publish page script · Files and tags: handing files to the right file field (STL / 3MF / photos, one by one or in one go), tag chips.
// Loaded before main.js (see its header); shares globalThis.__mgPublish.
(() => {
  const MG = (globalThis.__mgPublish ||= {});
  const { LABELISH, describe, findControl, flash, insidePanel, norm, setNativeValue, sleep, squash, visible } = MG;

  function inputNear(re) {
    const labels = [...document.querySelectorAll(LABELISH)]
      .filter((el) => !insidePanel(el) && visible(el))
      .map((el) => ({ el, t: norm(el.textContent) }))
      .filter(({ t }) => t && t.length < 80 && re.test(t))
      .sort((a, b) => a.t.length - b.t.length);
    for (const { el } of labels) {
      let p = el;
      for (let i = 0; i < 7 && p; i++, p = p.parentElement) {
        const ins = p.querySelectorAll('input[type="file"]');
        if (ins.length === 1) return { input: ins[0], block: p };
        if (ins.length > 1) break; // this block has several upload fields: not this label's own
      }
    }
    return null;
  }

  /**
   * Upload fields for a kind of file, best first. prefer "stl" / "3mf" picks the field that accepts
   * that type (MakerWorld has a 3MF field before the STL one, and the 3MF one also takes models).
   */
  function fileInputs(kind, prefer) {
    const all = [...document.querySelectorAll('input[type="file"]')].filter((el) => !insidePanel(el));
    const acc = (el) => (el.getAttribute("accept") || "").toLowerCase();
    const isImg = (el) => /image|\.jpe?g|\.png|\.webp/.test(acc(el));
    const isModel = (el) => /\.stl|\.3mf|\.step|\.obj|model|application/.test(acc(el));
    const score = (el) => {
      const a = acc(el);
      const d = describe(el);
      let s = 0;
      if (kind === "image") s += isImg(el) ? 2 : a ? -10 : 0;
      if (kind === "model") s += isModel(el) ? 2 : isImg(el) ? -10 : 0;
      if (prefer === "stl") {
        if (/\.stl/.test(a)) s += 3;
        else if (/\.3mf/.test(a)) s -= 3;
        if (/\bstl\b/.test(d)) s += 1;
        if (/3mf|print profile|project/.test(d)) s -= 1;
      }
      if (prefer === "3mf") {
        if (/\.3mf/.test(a)) s += 3;
        if (/\.stl/.test(a)) s -= /\.3mf/.test(a) ? 1 : 3; // a field taking both is less specific
        if (/3mf|print profile|project/.test(d)) s += 1;
      }
      return s;
    };
    return all
      .map((el, i) => ({ el, i, s: score(el) }))
      .filter((x) => x.s > -5)
      .sort((a, b) => b.s - a.s || a.i - b.i)
      .map((x) => x.el);
  }

  /** A field made for that file type only (MakerWorld's 3MF field shows up a moment after "Yes"). */
  function dedicated(el, prefer) {
    const a = (el.getAttribute("accept") || "").toLowerCase();
    const other = prefer === "3mf" ? /\.stl/ : /\.3mf/;
    return a.includes(`.${prefer}`)
      ? !other.test(a)
      : new RegExp(`\\b${prefer}\\b`).test(describe(el)) && !other.test(describe(el));
  }

  // Files handed to the page in this tab (until it's reloaded), so Fill all / Again don't upload twice.
  const attached = new Set();
  const fileKey = (f) => `${f.name}|${f.size}|${f.lastModified}`;

  /** The site already lists this file (uploaded earlier, e.g. a saved draft) in scope. */
  function onPage(name, scope = document.body) {
    const n = name.toLowerCase();
    if (scope.innerText.toLowerCase().includes(n)) return true;
    for (const el of scope.querySelectorAll("[title], [alt], [aria-label]")) {
      const v =
        `${el.getAttribute("title") || ""} ${el.getAttribute("alt") || ""} ${el.getAttribute("aria-label") || ""}`.toLowerCase();
      if (v.includes(n)) return true;
    }
    return false;
  }

  /** Something that grows by one per uploaded photo: previews (images, background images) on the page. */
  const previewCount = () => document.querySelectorAll('img, [style*="background-image"]').length;

  function handTo(input, files) {
    const dt = new DataTransfer();
    for (const f of files) dt.items.add(f);
    input.files = dt.files;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  /**
   * Attach files to the site's upload field. Skips files already attached in this tab (until the page is reloaded) or
   * already listed on the page. oneByOne: one file at a time, each after the previous one shows up, so
   * the site keeps the order (photos).
   */
  /** A modal popup on the page (MakerWorld's cover crop dialog), not our own panel. */
  const DIALOG =
    '[role="dialog"], [aria-modal="true"], .MuiDialog-root, .MuiModal-root:not(.MuiPopover-root):not(.MuiPopper-root), .ant-modal-wrap, .modal.show';
  const openDialog = () => [...document.querySelectorAll(DIALOG)].find((d) => visible(d) && !insidePanel(d));

  /** After a file goes in: if a popup opens (max 5 s), wait until the user confirms or closes it (max 9 min). */
  async function waitForDialog() {
    let t = 0;
    while (!openDialog() && t++ < 10) await sleep(500);
    if (!openDialog()) return false;
    for (let i = 0; i < 9 * 60 * 2 && openDialog(); i++) await sleep(500);
    await sleep(500);
    return true;
  }

  async function attach({ files, kind, label, oneByOne, near, prefer, waitDialog }) {
    if (!files?.length) return { ok: false, detail: "No files in this group" };
    // near: the field labelled like this (MakerWorld's cover / photo fields); else by kind + prefer
    const nearRe = near ? new RegExp(near, "i") : null;
    const find = () => (nearRe ? inputNear(nearRe)?.input : fileInputs(kind, prefer)[0]);
    const spot = nearRe ? inputNear(nearRe) : null;
    if (nearRe && !spot)
      return { ok: false, detail: `No upload field labelled like "${label}" on this page (is the right step open?)` };
    // remembered per field, so the same photo can go to a cover field and to the photo list
    const slot = near || prefer || kind;
    const key = (f) => `${slot}|${fileKey(f)}`;
    const scope = spot?.block || document.body;
    const todo = files.filter((f) => !attached.has(key(f)) && !onPage(f.name, scope));
    const skipped = files.length - todo.length;
    const skipNote = skipped ? ` (${skipped} already there, skipped)` : "";
    if (!todo.length) return { ok: true, detail: `All ${files.length} ${label || "files"} are already attached` };
    // the 3MF field may appear only after "Yes": wait for it (max 6 s) instead of using the STL field,
    // whose next upload would replace the 3MF
    if (prefer === "3mf") for (let t = 0; t < 12 && !(find() && dedicated(find(), prefer)); t++) await sleep(500);
    const input = find();
    if (input) {
      try {
        if (oneByOne) {
          let i = 0;
          for (const f of todo) {
            const before = previewCount();
            const target = find() || input; // the site may re-render its input after each upload
            handTo(target, [f]);
            attached.add(key(f));
            i++;
            // wait until its preview appears (max 20 s), then a little more so uploads start in order
            for (let t = 0; t < 40 && previewCount() <= before; t++) await sleep(500);
            await sleep(700);
          }
          flash(input.closest("label, div") || input);
          return {
            ok: true,
            detail: `${i} ${label || "files"} attached one by one, in order${skipNote} – wait for the uploads to finish`,
          };
        }
        handTo(input, todo);
        todo.forEach((f) => attached.add(key(f)));
        flash(input.closest("label, div") || input);
        if (waitDialog && (await waitForDialog()))
          return { ok: true, detail: `${label || "Picture"} set (popup confirmed)` };
        return {
          ok: true,
          detail: `${todo.length} ${label || "files"} handed to the upload field${skipNote} – wait for the site to finish uploading`,
        };
      } catch {
        /* fall through to the drop zone */
      }
    }
    // fall back to a drop on something that looks like a drop zone
    const zone = [...document.querySelectorAll("div, section, label")]
      .filter(visible)
      .find(
        (el) =>
          /drag|drop|upload/i.test(el.textContent || "") &&
          el.textContent.length < 300 &&
          el.getBoundingClientRect().height > 60,
      );
    if (zone) {
      const dt = new DataTransfer();
      for (const f of todo) dt.items.add(f);
      for (const type of ["dragenter", "dragover", "drop"])
        zone.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
      todo.forEach((f) => attached.add(key(f)));
      flash(zone);
      return { ok: true, detail: `${todo.length} ${label || "files"} dropped onto the upload area${skipNote}` };
    }
    return { ok: false, detail: "No upload field found on this page (is the right step open?)" };
  }

  /** Texts of the chips around a tag field (tags already added). */
  function existingTags(input) {
    const out = new Set();
    let box = input.parentElement;
    for (let i = 0; i < 4 && box; i++, box = box.parentElement) {
      for (const el of box.querySelectorAll("*")) {
        if (el.children.length || el === input) continue;
        const t = squash(el.textContent).replace(/[×✕]$/, "").trim();
        if (t && t.length < 60) out.add(t);
      }
      if (out.size) break;
    }
    return out;
  }

  /**
   * Types the tags not there yet, the most important first. `max`: how many the site takes – a listing full of older
   * tags refuses the new ones, so it then says which didn't go in and which older ones you can remove (never by itself).
   */
  async function addTags({ tags, words, max }) {
    const el = findControl('input:not([type]), input[type="text"], input[type="search"]', words || ["tag"]);
    if (!el) return { ok: false, detail: "No tag field found" };
    const have = existingTags(el);
    const norm = (t) => squash(t).replace(/[_\s]+/g, " ");
    const haveN = new Set([...have].map(norm));
    const todo = tags.filter((t) => !haveN.has(norm(t)));
    if (!todo.length) return { ok: true, detail: `All ${tags.length} tags are already there` };
    el.focus();
    for (const t of todo) {
      setNativeValue(el, t);
      for (const type of ["keydown", "keypress", "keyup"])
        el.dispatchEvent(
          new KeyboardEvent(type, {
            key: "Enter",
            code: "Enter",
            keyCode: 13,
            which: 13,
            bubbles: true,
            cancelable: true,
          }),
        );
      await sleep(120);
    }
    flash(el);
    const now = [...existingTags(el)].map(norm);
    const missing = todo.filter((t) => !now.includes(norm(t)));
    const wanted = new Set(tags.map(norm));
    const older = [...have].filter((t) => /\p{L}/u.test(t) && !wanted.has(norm(t)) && !words?.includes(norm(t)));
    if (max && missing.length && older.length)
      return {
        ok: false,
        detail: `Not added: ${missing.join(", ")}. The site takes ${max} tags – remove older ones (${older.join(", ")}) and run this step again`,
      };
    const skipped = tags.length - todo.length;
    return {
      ok: true,
      detail: `Typed ${todo.length} tags${skipped ? ` (${skipped} already there)` : ""} – check that they all turned into chips`,
    };
  }

  Object.assign(MG, {
    inputNear,
    fileInputs,
    dedicated,
    attached,
    fileKey,
    onPage,
    previewCount,
    handTo,
    DIALOG,
    openDialog,
    waitForDialog,
    attach,
    existingTags,
    addTags,
  });
})();
