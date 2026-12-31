// @ts-check
// The capture panel is an iframe inside the shop's page; ../page/shop.js answers its commands there. The messages:
//   snapshot                       -> the page's reading (../page/snapshot.js) or { __error }
//   pick                           -> the text of the element you click (Esc: null)
//   pickEl                         -> { token, text } of the element you click (kept while the page is open)
//   itemRule / memberRule / fieldRule / applyLayout   site profiles (../profiles.js)
//   excludeRule, outline           a block to leave out of the page, shown on it (exclusions.js)
//   close, resetRect, dragStart / dragMove / dragEnd    the panel's frame (no answer)

import { moduleLabels } from "../../../core/ui/component/labels.js";

const labels = await moduleLabels(import.meta.url);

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

/** A command that has no answer (close, resetRect, dragStart / dragMove / dragEnd). */
export const tell = (cmd, args = undefined) => parent.postMessage({ modelMakerShop: true, cmd, args }, parentOrigin);

/** The page's reading, or { __error } when it doesn't answer in time (an extension updated but not reloaded). */
/** @param {{ sym?: string, exclude?: string[] }} [args] sym: the currency signs (rules/money.json); exclude: what to leave out */
export const snapshot = (args = {}) =>
  Promise.race([
    send("snapshot", args),
    new Promise((r) =>
      setTimeout(
        () =>
          r({
            __error: labels.noAnswer,
          }),
        20000,
      ),
    ),
  ]);

/** The header: × closes, dragging it moves the panel (the grips are the page's; ↺ Reset is in the ⋯ menu). */
export function wireFrame() {
  document.getElementById("close").onclick = () => tell("close");
  document.querySelector("header").addEventListener("mousedown", (e) => {
    // the header's controls (the reader's tools are a component: its path reaches into its shadow root) don't drag
    const onControl = e
      .composedPath()
      .some((n) => n instanceof Element && n.matches("button, select, input, a, label"));
    if (onControl) return;
    e.preventDefault();
    tell("dragStart", { cx: e.clientX, cy: e.clientY });
    // the frame keeps the mouse while the button is down: its moves and the release go to the page
    const move = (ev) => tell("dragMove", { cx: ev.clientX, cy: ev.clientY });
    const up = () => {
      removeEventListener("mousemove", move);
      removeEventListener("mouseup", up);
      tell("dragEnd");
    };
    addEventListener("mousemove", move);
    addEventListener("mouseup", up);
  });
}
