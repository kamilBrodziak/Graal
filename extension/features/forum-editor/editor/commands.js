// What the toolbar's buttons do (as this forum's page offers them), and the same by typing: "/" at a line's start or
// after a space lists them, letters narrow the list ("/sp": Spoiler), Enter, Tab or a click takes one. A "/" in your
// text stays text: "one/two" never opens the list, a space closes it ("one / two"), and Enter right after a "/" is a new
// line, as nothing is chosen until you type a letter or use the arrows.
import { fe, uploadPictures } from "./editor-data.js";
import { command, wrap, richSurface, slashAtCaret } from "./surface.js";
import { moduleLabels } from "../../../core/ui/component/labels.js";
import { matching } from "../slash.js";

const labels = await moduleLabels(import.meta.url);

/** The forum's tags with a button of their own (the rest get a [tag] button). */
const OWN = new Set("b i u s quote code list img url media flash size color email spoiler".split(" "));
const BROWSER = {
  b: "bold",
  i: "italic",
  u: "underline",
  s: "strikeThrough",
  list: "insertUnorderedList",
  olist: "insertOrderedList",
};
const WRAPS = new Set(["quote", "code", "spoiler"]);

/** What this forum's page offers. @returns {{ id: string, tag: string }[]} tag: the forum's own tag, else "" */
export function commandList() {
  const page = fe.page || {};
  const tags = new Set(page.tags || []);
  const ids = ["b", "i", "u"];
  if (tags.has("s")) ids.push("s");
  ids.push("quote", "code", "list", "olist");
  if (tags.has("spoiler")) ids.push("spoiler");
  if (page.url !== false) ids.push("url");
  if (page.img !== false) ids.push("img");
  if (tags.has("media")) ids.push("media");
  const custom = [...tags].filter((t) => !OWN.has(t)).map((t) => ({ id: `tag:${t}`, tag: t }));
  return [...ids.map((id) => ({ id, tag: "" })), ...custom];
}

/** Its name in words. @param {{ id: string, tag: string }} c */
export const commandName = (c) => (c.tag ? `[${c.tag}]` : labels[c.id]);

/** @param {{ id: string, tag: string }} c */
export function runCommand({ id, tag }) {
  if (id === "upload") return uploadPictures();
  if (tag) return wrap(tag);
  if (BROWSER[id]) return command(BROWSER[id]);
  if (WRAPS.has(id)) return wrap(id);
  fe.asking = id;
}

/* ---------- "/" ---------- */

/** The list's commands by name; the most used first. */
const FIRST = ["spoiler", "img", "upload", "url", "media", "quote"];
function choices() {
  const all = commandList();
  if (fe.uploads) all.push({ id: "upload", tag: "" });
  const rank = (c) => FIRST.indexOf(c.id) + 1 || FIRST.length + 1;
  return all
    .map((c) => ({
      ...c,
      name: commandName(c),
      words: c.tag ? c.tag : `${labels[c.id]} ${labels[`also_${c.id}`] || ""} ${c.id}`,
    }))
    .sort((a, b) => rank(a) - rank(b));
}

/** The "/" the list is open for. @type {{ query: string, range: Range } | null} */
let open = null;
let listening = false;

/** After a keystroke: "/" opens the list, what follows it narrows it. @param {InputEvent} e */
export function typedSlash(e) {
  if (!open && !(e.inputType === "insertText" && e.data === "/")) return;
  const at = slashAtCaret();
  if (!at) return closeSlash();
  open = at;
  const items = matching(choices(), at.query);
  fe.slash = { items, at: at.query ? 0 : -1, x: 0, top: 0, bottom: 0, away: false };
  placeSlash();
  if (listening) return;
  listening = true;
  document.addEventListener("selectionchange", () => {
    if (!open) return;
    const now = slashAtCaret();
    if (now?.range.startContainer !== open.range.startContainer || now.query !== open.query) closeSlash();
  });
}

export function closeSlash() {
  open = null;
  if (fe.slash.items.length) fe.slash = { ...fe.slash, items: [] };
}

/** The list stays by its line as the text scrolls. */
export function placeSlash() {
  const area = richSurface.el?.getBoundingClientRect();
  if (!open || !area) return;
  const line = open.range.getBoundingClientRect();
  const away = line.bottom < area.top + 4 || line.top > area.bottom - 4;
  Object.assign(fe.slash, { x: line.left, top: line.top, bottom: line.bottom, away });
}

/** The "/" and the letters after it go, the command runs there. @param {{ id: string, tag: string }} c */
export function pickSlash(c) {
  if (!open) return;
  const { range } = open;
  closeSlash();
  richSurface.select(range);
  document.execCommand("delete");
  richSurface.remember();
  runCommand(c);
}

/** A key while the list shows. @param {KeyboardEvent} e -> true when it was the list's */
export function slashKey(e) {
  const { items, at, away } = fe.slash;
  if (!open || !items.length || away || e.ctrlKey || e.altKey || e.metaKey) return false;
  if (e.key === "Escape") closeSlash();
  else if (e.key === "ArrowDown") fe.slash.at = (at + 1) % items.length;
  else if (e.key === "ArrowUp") fe.slash.at = at <= 0 ? items.length - 1 : at - 1;
  else if ((e.key === "Enter" || e.key === "Tab") && items[at]) pickSlash(items[at]);
  else return false;
  e.preventDefault();
  return true;
}
