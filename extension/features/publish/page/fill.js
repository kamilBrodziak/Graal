// Publish page script · Typing: text fields found by their label, the rich description editor, a field by selector (the forum).
// Loaded before main.js (see its header); shares globalThis.__mgPublish.
(() => {
  const MG = (globalThis.__mgPublish ||= {});
  const { describe, findControl, flash, insidePanel, setNativeValue, visible } = MG;

  function fillText({ words, value, avoid }) {
    const el = findControl('input:not([type]), input[type="text"], input[type="search"], textarea', words, avoid);
    if (!el) return { ok: false, detail: `No field found for "${words[0]}"` };
    const name = (el.getAttribute("placeholder") || el.name || words[0]).slice(0, 40);
    if (el.value === value) return { ok: true, detail: `"${name}" already filled` };
    el.focus();
    setNativeValue(el, value);
    flash(el);
    return { ok: true, detail: `Filled "${name}"` };
  }

  function richEditors() {
    return [...document.querySelectorAll('[contenteditable="true"], .ProseMirror, .ql-editor')]
      .filter(visible)
      .filter((el) => !el.parentElement.closest('[contenteditable="true"]'));
  }

  const squash = (s) =>
    String(s || "")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();

  function fillRich({ html, text }) {
    const eds = richEditors();
    if (!eds.length) return { ok: false, detail: "No rich-text editor found on this page" };
    // prefer an editor labelled as description, otherwise the biggest one
    const ed =
      eds.find((e) => /descri/i.test(describe(e))) ||
      eds.sort(
        (a, b) =>
          b.getBoundingClientRect().height * b.getBoundingClientRect().width -
          a.getBoundingClientRect().height * a.getBoundingClientRect().width,
      )[0];
    // already there (e.g. Fill all clicked twice): leave the editor alone
    const start = squash(text).slice(0, 120);
    if (start && squash(ed.innerText).startsWith(start)) return { ok: true, detail: "Description already filled" };
    ed.focus();
    const sel = getSelection();
    sel.removeAllRanges();
    const range = document.createRange();
    range.selectNodeContents(ed);
    sel.addRange(range);
    const dt = new DataTransfer();
    dt.setData("text/html", html);
    dt.setData("text/plain", text);
    const ev = new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true });
    ed.dispatchEvent(ev);
    if (!ev.defaultPrevented) document.execCommand("insertHTML", false, html);
    flash(ed);
    return { ok: true, detail: "Description pasted – check the formatting" };
  }

  /**
   * The upload field next to a label, e.g. "Web/App cover 4:3": the smallest block around a matching
   * label that holds exactly one file input. Returns { input, block } or null.
   */
  /**
   * A plain field found by CSS selector (the forum's #subject and #message). Replaces what's there:
   * the forum's reply form starts with "Re: …" in the title, and the message is ours.
   */
  function fillField({ selector, value, label }) {
    const el = [...document.querySelectorAll(selector)].find((x) => !insidePanel(x));
    if (!el) return { ok: false, detail: `No "${label}" field on this page (is the reply form open?)` };
    if (el.value === value) return { ok: true, detail: `${label} already filled` };
    const had = el.value.trim();
    el.focus();
    setNativeValue(el, value);
    // Graal's rich editor on the forum shows the box (hidden, still holding the BBCode): it takes the text from there
    const shown = el.previousElementSibling?.matches?.("[data-mg-forum-editor]") ? el.previousElementSibling : el;
    flash(shown);
    return {
      ok: true,
      detail: `${label} filled${had ? ` (replaced "${had.slice(0, 30)}${had.length > 30 ? "…" : ""}")` : ""}`,
    };
  }

  Object.assign(MG, { fillText, richEditors, squash, fillRich, fillField });
})();
