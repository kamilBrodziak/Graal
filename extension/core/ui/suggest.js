// Search input with suggestions under it. Free text is always accepted: picking a suggestion is optional.
import { h, clear } from "./dom.js";

/**
 * find(query) -> items to show; label(item) -> text put in the input and shown in bold;
 * onPick(item) when a suggestion is chosen; onText(text) when free text is committed (change / Enter).
 * meta(item) -> extra nodes for the row (status badge, year…); sub(item) -> a second line under the name (e.g. its Polish name).
 */
export function suggestInput({
  value = "",
  placeholder = "",
  find,
  label = (it) => it.name,
  meta = () => null,
  sub = () => "",
  onPick,
  onText = () => {},
}) {
  const input = h("input", { value, placeholder, autocomplete: "off", spellcheck: false });
  const list = h("div.suggest", { hidden: true, role: "listbox" });
  const el = h("div.suggest-wrap", input, list);
  let items = [];
  let active = -1;
  let picked = value.trim(); // last picked / committed text, so a following change event doesn't commit it again

  // Rows are built once per search; hover and arrow keys only move the highlight. (Rebuilding rows on
  // hover replaced the row under the mouse, so a click could miss it and commit the typed text instead.)
  const draw = () => {
    clear(
      list,
      items.map((it, i) =>
        h(
          "div.sg",
          { role: "option", dataset: { i: String(i) } },
          it.thumbnail ? h("img", { src: it.thumbnail, alt: "", loading: "lazy" }) : h("span.noimg"),
          h(
            "span.grow",
            h("strong", label(it)),
            it.year ? h("span.muted", ` (${it.year})`) : null,
            sub(it) ? h("span.sgsub", sub(it)) : null,
          ),
          meta(it),
        ),
      ),
    );
    highlight();
  };
  const highlight = () => {
    list.querySelectorAll(".sg").forEach((r, i) => r.classList.toggle("active", i === active));
    list.querySelector(".active")?.scrollIntoView({ block: "nearest" });
  };
  const rowOf = (e) => e.target.closest?.(".sg");
  // mousedown + preventDefault: the input keeps focus, so no blur / change happens before the pick
  list.addEventListener("mousedown", (e) => {
    e.preventDefault();
    const r = rowOf(e);
    if (r) pick(items[Number(r.dataset.i)]);
  });
  list.addEventListener("mouseover", (e) => {
    const r = rowOf(e);
    if (r && Number(r.dataset.i) !== active) {
      active = Number(r.dataset.i);
      highlight();
    }
  });
  const open = () => {
    items = find(input.value) || [];
    active = items.length && input.value.trim() ? 0 : -1;
    // (the input's own root: inside a component, document.activeElement is the component)
    list.hidden = !items.length || input.getRootNode().activeElement !== input;
    draw();
  };
  const close = () => (list.hidden = true);
  function pick(it) {
    input.value = picked = label(it);
    close();
    onPick(it);
  }

  input.addEventListener("input", () => ((picked = null), open()));
  input.addEventListener("focus", open);
  input.addEventListener("blur", close);
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (list.hidden) return open();
      e.preventDefault();
      active = (active + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
      highlight();
    } else if (e.key === "Enter") {
      if (!list.hidden && active >= 0) {
        e.preventDefault();
        e.stopImmediatePropagation(); // the caller's own Enter handler (e.g. "Add") must not run too
        pick(items[active]);
      } else {
        close();
        commit();
      }
    } else if (e.key === "Escape") close();
  });
  // Enter and the change event on blur would both commit the same text: only the first counts
  function commit() {
    const v = input.value.trim();
    if (v === picked) return;
    picked = v;
    onText(v);
  }
  input.addEventListener("change", commit);
  return { el, input, refresh: open };
}
