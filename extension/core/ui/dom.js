// Small page helpers: toasts, the confirm dialog, debounce, dates.
import { reactive } from "../vendor/reactivity.js";
import { load } from "./component/component.js";

/** The note <g-toast-host> shows (components/toastHost): what the latest toast() said. */
export const toastNote = reactive({ text: "", kind: "info", shown: false });
const TOAST_HOST = new URL("../../components/toastHost/toastHost.js", import.meta.url);
const CONFIRM_DIALOG = new URL("../../components/confirmDialog/confirmDialog.js", import.meta.url);

let toastTimer;
/** A short note at the bottom of the page ("Saved", "Copied…"); kind "error" shows it red and longer. */
export function toast(msg, kind = "info") {
  Object.assign(toastNote, { text: msg, kind, shown: true });
  if (!document.querySelector("g-toast-host")) {
    load(TOAST_HOST);
    document.body.append(document.createElement("g-toast-host"));
  }
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toastNote.shown = false), kind === "error" ? 6000 : 2600);
}

/** fn at most once per `ms` (calls in between restart the wait); `.cancel()` drops a waiting call. */
export function debounce(fn, ms) {
  let t;
  const run = (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
  run.cancel = () => clearTimeout(t);
  return run;
}

export function fmtDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return isNaN(d) ? "" : d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

/**
 * Asks before something that can't be undone (removing an entry…): <g-confirm-dialog> over the page, not the browser's
 * confirm(). The confirm button has the focus (Enter), Esc / × / Cancel say no. title / ok / cancel: its texts (the
 * dialog's own when left out). -> true when confirmed
 */
export async function confirmModal(text, { title = "", ok = "", cancel = "", danger = true } = {}) {
  await load(CONFIRM_DIALOG);
  const dialog = Object.assign(document.createElement("g-confirm-dialog"), {
    text,
    heading: title,
    ok,
    cancel,
    danger,
  });
  return new Promise((resolve) => {
    dialog.addEventListener("answer", (e) => {
      dialog.remove();
      resolve(e.detail === true);
    });
    document.body.append(dialog);
  });
}
