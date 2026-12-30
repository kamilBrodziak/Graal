// @ts-check
// The editor is an iframe inside the forum's page; ../page/editor.js answers its commands there (core/messages.js
// FORUM_EDITOR) and tells it when the forum's box changed outside it.

const parentOrigin = location.ancestorOrigins?.[0] || "*";
let seq = 0;
const pending = new Map();
/** @type {((text: string, byPage: boolean) => void) | null} */
let onSource = null;
/** @type {((res: any) => void) | null} */
let onResources = null;
/** @type {{ found: () => void, uploaded: (text: string) => void } | null} */
let onUploader = null;

window.addEventListener("message", (e) => {
  if (e.source !== parent || !e.data?.mgForum) return;
  if (e.data.push === "source") return onSource?.(String(e.data.text ?? ""), !!e.data.byPage);
  if (e.data.push === "uploader") return onUploader?.found();
  if (e.data.push === "uploaded") return onUploader?.uploaded(String(e.data.text ?? ""));
  if (e.data.push === "resources") return onResources?.(e.data);
  pending.get(e.data.id)?.(e.data.result);
  pending.delete(e.data.id);
});

/** A command for the page; resolves with its answer. @param {string} cmd @param {any} [args] -> Promise<any> */
export function send(cmd, args = undefined) {
  const id = ++seq;
  return new Promise((resolve) => {
    pending.set(id, resolve);
    parent.postMessage({ mgForum: true, id, cmd, args }, parentOrigin);
  });
}

/**
 * What to do when the forum's box was changed outside the editor (byPage: by a script of the page, not by you typing
 * in the forum's own box). @param {(text: string, byPage: boolean) => void} fn
 */
export const whenSourceChanges = (fn) => (onSource = fn);

/** What to do when the forum's smilies and stylesheets came (after the editor started). @param {(res: any) => void} fn */
export const whenResourcesCome = (fn) => (onResources = fn);

/** The forum has Postimages' button (it may come later), and the BBCode of what you uploaded there. @param {NonNullable<typeof onUploader>} on */
export const whenUploader = (on) => (onUploader = on);
