// @ts-check
// The teaching panel is an iframe inside the portal's page; ../page/teach.js answers its commands there
// (core/messages.js TEACH_PANEL).

const parentOrigin = location.ancestorOrigins?.[0] || "*";
let seq = 0;
const pending = new Map();

window.addEventListener("message", (e) => {
  if (e.source !== parent || !e.data?.mgTeach) return;
  pending.get(e.data.id)?.(e.data.result);
  pending.delete(e.data.id);
});

/** A command for the page; resolves with its answer. @param {string} cmd @param {any} [args] -> Promise<any> */
export function send(cmd, args = undefined) {
  const id = ++seq;
  return new Promise((resolve) => {
    pending.set(id, resolve);
    parent.postMessage({ mgTeach: true, id, cmd, args }, parentOrigin);
  });
}

/** A command that has no answer (close, resetRect, dragStart / dragMove / dragEnd). @param {string} cmd @param {any} [args] */
export const tell = (cmd, args = undefined) => parent.postMessage({ mgTeach: true, cmd, args }, parentOrigin);

/** The header was pressed: the page moves the panel while the button is down. @param {MouseEvent} e */
export function dragFrom(e) {
  e.preventDefault();
  tell("dragStart", { cx: e.clientX, cy: e.clientY });
  // the frame keeps the mouse while the button is down: its moves and the release go to the page
  const move = (/** @type {MouseEvent} */ ev) => tell("dragMove", { cx: ev.clientX, cy: ev.clientY });
  const up = () => {
    removeEventListener("mousemove", move);
    removeEventListener("mouseup", up);
    tell("dragEnd");
  };
  addEventListener("mousemove", move);
  addEventListener("mouseup", up);
}
