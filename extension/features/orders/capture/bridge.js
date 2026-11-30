// @ts-check
// The capture panel is an iframe inside the shop's page; ../page/shop.js answers its commands there. The messages:
//   snapshot                       -> the page's reading (../page/snapshot.js) or { __error }
//   pick                           -> the text of the element you click (Esc: null)
//   pickEl                         -> { token, text } of the element you click (kept while the page is open)
//   itemRule / memberRule / fieldRule / applyLayout   site profiles (../profiles.js)
//   close, resetRect, dragStart    the panel's frame (no answer)

const parentOrigin = location.ancestorOrigins?.[0] || "*";
let seq = 0;
const pending = new Map();

window.addEventListener("message", (e) => {
  if (e.source !== parent || !e.data?.modelMakerShop) return;
  pending.get(e.data.id)?.(e.data.result);
  pending.delete(e.data.id);
});

/** A command for the page; resolves with its answer. */
export function send(cmd, args = undefined) {
  const id = ++seq;
  return new Promise((resolve) => {
    pending.set(id, resolve);
    parent.postMessage({ modelMakerShop: true, id, cmd, args }, parentOrigin);
  });
}

/** A command that has no answer (close, resetRect, dragStart). */
export const tell = (cmd, args = undefined) => parent.postMessage({ modelMakerShop: true, cmd, args }, parentOrigin);

/** The page's reading, or { __error } when it doesn't answer in time (an extension updated but not reloaded). */
/** @param {{ sym?: string }} [args] sym: the currency signs (rules/money.json) */
export const snapshot = (args = {}) =>
  Promise.race([
    send("snapshot", args),
    new Promise((r) =>
      setTimeout(
        () =>
          r({
            __error:
              "The page didn't answer. Reload the extension (chrome://extensions) and this page, then capture again.",
          }),
        20000,
      ),
    ),
  ]);

/** The header: × closes, ↺ resets size and place, dragging it moves the panel (the grips are the page's). */
export function wireFrame() {
  document.getElementById("close").onclick = () => tell("close");
  document.getElementById("reset").onclick = () => tell("resetRect");
  document.querySelector("header").addEventListener("mousedown", (e) => {
    if (/** @type {HTMLElement} */ (e.target).closest("button")) return;
    e.preventDefault();
    tell("dragStart", { x: e.screenX, y: e.screenY });
  });
  // ×, ⑂ and the list's lines don't take the focus: leaving a field redraws the panel (its change handler), and
  // the redraw would swallow the click that left it
  document.addEventListener(
    "mousedown",
    (e) => /** @type {HTMLElement} */ (e.target).closest?.("button.x, button.vadd, button.litem") && e.preventDefault(),
    true,
  );
}
