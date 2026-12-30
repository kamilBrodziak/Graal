// The rich editor's state (its components read and write it) and its work: your text as BBCode (`fe.text`, always
// in the forum's box too), the rich view drawn from it and read back, the tags the forum doesn't know (Teach these),
// the two previews, @mentions. The page (../page/editor.js) tells what it offers once (`fe.page`).
import { reactive } from "../../../core/vendor/reactivity.js";
import { busy } from "../../../core/async.js";
import { parse, serialize, unknownTags, openingTags, knownTags, CORE_TAGS } from "../tree.js";
import { escapeHtml } from "../../../core/md.js";
import { editorHtml, PREVIEW_OWN } from "../render.js";
import { fromDom } from "../from-dom.js";
import {
  previewBody,
  previewOf,
  tagTestMessage,
  tagTestResult,
  tagLooks,
  mentionChoices,
  LIMITS,
} from "../requests.js";
import { teachForum } from "../profiles.js";
import { send, whenSourceChanges, whenResourcesCome, whenUploader } from "./bridge.js";
import { ask, postPreview, getLookup } from "./forum.js";
import { spoilerLongQuotes } from "../quote-reply.js";
import {
  surface,
  mentionAtCaret,
  memberTagAtCaret,
  replaceRange,
  useSurface,
  insertPasted,
  smileyBeforeCaret,
  selectedFragment,
  hadCaret,
  richSurface,
  listMarkBeforeCaret,
  command,
  caretOffset,
  placeCaret,
  useHistory,
  resetHistory,
  record,
} from "./surface.js";
import { bbcodeOfHtml, copyOf } from "./clipboard.js";
import { selectPicture } from "../../../core/ui/rich-links.js";

/**
 * page: what the forum's page offers (tags, sizes, smilies, img / url, mention, sheets, text name);
 * unknown: tags left locked that the forum may know (the banner); taught: what
 * Teach these found last ({ works, not, failed }); tab: the preview shown (local | forum); localVersion: bumped when
 * the As you type preview should draw again; forum: the forum's own preview ({ html, errors, text: the text it
 * shows, failed: refused | failed | none }); waiting: a request waiting for the forum's limits ({ until, why });
 * mention: the names offered for the @name being typed (loading: asked, none to show yet), its line's place.
 */
/** The page script this editor works with (page/editor.js VERSION). */
export const PAGE_SCRIPT = 7;

export const fe = reactive({
  ready: false,
  outdated: false, // the forum's page runs an older page script (Graal reloaded, the page not yet; or Chrome kept it)
  none: false,
  page: null,
  text: "",
  unknown: [],
  teaching: false,
  taught: null,
  looks: {}, // what the forum makes of the tags taught there (profiles.js), for the As you type preview
  tab: "local",
  scroll: 0, // how far down the editor is scrolled (px): the preview follows (preview-scroll.js)
  uploads: false, // the forum has Postimages' button: Picture offers its upload window
  asking: "", // the toolbar's address field: url | img | media (a button or Ctrl+K)
  localVersion: 0,
  forum: { html: null, errors: [], text: null, failed: "" },
  loading: false,
  waiting: null,
  mention: noMention(),
  slash: { items: [], at: -1, x: 0, top: 0, bottom: 0, away: false }, // the "/" list (commands.js)
});

/** The tags the forum knows (its page's and phpBB's own, plus what was taught), and the ones it doesn't. */
let known = new Set();
let unsupported = [];
/** Tags whose banner you closed: not asked about again until the page is opened again. @type {string[]} */
let closedTags = [];
/** The text as a tree (the previews draw it). */
let tree = [];
export const currentTree = () => tree;

/** The page says what it offers; the editor starts with the box's text. -> false when there's no page to edit */
export async function init() {
  whenUploader({ found: () => (fe.uploads = true), uploaded: (text) => insertUploaded(text.trim()) });
  const page = await send("init");
  if (!page || page.__error) return false;
  if (page.uploader) fe.uploads = true;
  fe.page = page;
  fe.outdated = page.v !== PAGE_SCRIPT;
  await learnTaught();
  fe.text = page.text || "";
  if (page.quoting) {
    const text = spoilerLongQuotes(fe.text, { over: page.quoteSpoilerOver, known });
    if (text !== fe.text) {
      fe.text = text;
      send("change", { text });
    }
  }
  fe.ready = true;
  learnLooks();
  whenResourcesCome(({ smilies, css }) => {
    if (fe.page.css === css && JSON.stringify(fe.page.smilies) === JSON.stringify(smilies)) return;
    fe.page.smilies = smilies;
    fe.page.css = css;
    draw();
  });
  whenSourceChanges((text, byPage) => {
    if (text === fe.text) return;
    // the forum's own button (a picture uploaded) adds to its hidden box, at the end: it goes where your caret was
    const added = byPage && (hadCaret() || replacing) ? addedTo(fe.text, text) : "";
    if (added) {
      insertUploaded(added.trim() || added);
      return;
    }
    fe.text = text;
    draw();
    record();
    // typed in the forum's own box (Forum editor) or filled by the publish panel: the forum's preview follows
    if (fe.tab === "forum") forumPreview();
  });
  return true;
}

/** What was put at the end (or the start) of a text that's otherwise the same; "" for any other change. */
function addedTo(before, after) {
  if (!before.trim() || after.length <= before.length) return "";
  if (after.startsWith(before)) return after.slice(before.length);
  return after.endsWith(before) ? after.slice(0, -before.length) : "";
}

/** What was taught about this forum (chrome.storage `forumProfiles`) -> the tags the editor knows. */
async function learnTaught() {
  const { forumProfiles } = await chrome.storage.local.get("forumProfiles");
  const taught = forumProfiles?.[fe.page.host]?.taught || {};
  known = knownTags(fe.page, taught);
  unsupported = Object.keys(taught).filter((t) => !taught[t]);
  fe.looks = forumProfiles?.[fe.page.host]?.looks || {};
}

/**
 * Tags taught before Graal kept what the forum makes of them: asked once (one preview request for them all), so the
 * As you type preview draws them as the forum does.
 */
async function learnLooks() {
  const { forumProfiles } = await chrome.storage.local.get("forumProfiles");
  const p = forumProfiles?.[fe.page.host];
  // the forum's own tags beyond phpBB's (its buttons, [user]…) and the ones taught
  const names = [...known].filter((t) => !PREVIEW_OWN.has(t) && !CORE_NAMES.has(t) && !(t in (p?.looks || {})));
  if (!names.length) return;
  const tags = names.map((name) => ({ name, open: `[${name}]` }));
  const got = await askPreview(tagTestMessage(tags));
  if (got.html == null) return;
  const looks = Object.fromEntries(names.map((n) => [n, ""]));
  Object.assign(looks, tagLooks(tags, got.html));
  const now = await chrome.storage.local.get("forumProfiles");
  await chrome.storage.local.set({
    forumProfiles: teachForum(now.forumProfiles || {}, fe.page.host, {}, new Date().toISOString(), looks),
  });
  await learnTaught();
  fe.localVersion++;
}

/** The editable area is on the page: your text drawn in it; undo / redo know how to read and show it. @param {HTMLElement} el */
export function surfaceReady(el) {
  useSurface(el);
  useHistory({
    read: () => serialize(fromDom(/** @type {any} */ (surface()))),
    show: (text) => {
      changed(text, parse(text, { known }));
      draw();
    },
  });
  draw();
  resetHistory(fe.text);
  document.addEventListener("selectionchange", caretMoved);
}

/** The text drawn in the rich view. */
export function draw() {
  const el = surface();
  const t = parse(fe.text, { known });
  if (el) el.innerHTML = editorHtml(t, { smilies: fe.page?.smilies || [] });
  setTree(t);
}

let localTimer = null;
/** @param {any[]} t */
function setTree(t) {
  tree = t;
  // (a known tag can be locked too: an [img] whose address isn't one yet)
  fe.unknown = unknownTags(t, [...unsupported, ...known, ...closedTags]);
  clearTimeout(localTimer);
  localTimer = setTimeout(() => fe.localVersion++, 250);
}

/** The text changed: written to the forum's box at once (so the forum's buttons send what you see). */
function changed(text, t) {
  setTree(t);
  if (text === fe.text) return;
  fe.text = text;
  send("change", { text });
}

/** You typed in the rich view. */
export function edited() {
  const el = surface();
  if (!el) return;
  const t = fromDom(el);
  changed(serialize(t), t);
  lookFor();
}

/** BBCode put where the caret is (or was last). @param {string} bb */
function insertCode(bb) {
  insertPasted(editorHtml(parse(bb, { known }), { smilies: fe.page?.smilies || [] }));
}

/** The picture the uploaded one takes the place of. @type {HTMLElement | null} */
let replacing = null;

/**
 * Postimages' window, to choose files in; the pictures come where the caret was, or in place of one.
 * @param {HTMLElement | null} [instead]
 */
export function uploadPictures(instead = null) {
  replacing = instead;
  send("upload");
}

/** What came back from Postimages. @param {string} bb */
function insertUploaded(bb) {
  if (replacing?.isConnected) selectPicture(richSurface, replacing);
  replacing = null;
  insertCode(bb);
}

/**
 * Pasted: formatted text (another editor, a page, this editor in another tab) with what BBCode can say kept, else
 * the plain text read as BBCode. @param {{ html?: string, text?: string }} clip
 */
export function paste({ html, text }) {
  const bb = html ? bbcodeOfHtml(html) : text || "";
  if (bb) insertCode(bb);
}

/** Copied (or cut): the formatting for other editors, the BBCode for plain boxes. @returns {{ html: string, text: string } | null} */
export function copied() {
  const frag = selectedFragment();
  return frag ? copyOf(frag) : null;
}

/** The list "1. " just made, until you type something else (Backspace then gives "1. " back, as word processors do). */
let justListed = false;
/** the text with the "1. " typed, before it made a list */
let listBefore = { text: "", caret: 0 };

/** "1. " or "- " typed at a line's start: a numbered or bulleted list (the marks go). -> true when it made one */
export function typedListMark() {
  justListed = false;
  const mark = listMarkBeforeCaret();
  if (!mark) return false;
  listBefore = { text: serialize(fromDom(/** @type {any} */ (surface()))), caret: caretOffset() };
  const root = /** @type {any} */ (surface()?.getRootNode());
  const sel = root?.getSelection?.();
  sel?.removeAllRanges();
  sel?.addRange(mark.range);
  document.execCommand("delete");
  command(mark.list === "ordered" ? "insertOrderedList" : "insertUnorderedList");
  justListed = true;
  return true;
}

/**
 * A key right after "1. " made a list: Backspace takes it back to the text "1. " (the browser's undo: the list, the
 * marks' removal) -> true when it did; any other key keeps the list. @param {KeyboardEvent} e
 */
export function undoListMark(e) {
  if (!justListed || ["Shift", "Control", "Alt", "Meta"].includes(e.key)) return false;
  justListed = false;
  if (e.key !== "Backspace" || e.ctrlKey || e.altKey || e.metaKey) return false;
  e.preventDefault();
  changed(listBefore.text, parse(listBefore.text, { known }));
  draw();
  placeCaret(listBefore.caret);
  record();
  return true;
}

/** A smiley's code you just typed (":D" and a space): the forum's picture in its place, as the forum will show it. */
export function typedSmiley() {
  const smilies = fe.page?.smilies || [];
  const over = smileyBeforeCaret(smilies.map((s) => s.code));
  if (!over) return;
  const code = over.toString();
  replaceRange(over, editorHtml([{ t: "text", v: ` ${code} ` }], { smilies }).replace(/^ | $/g, ""));
  // the caret back after the space or full stop that ended the code
  const root = /** @type {any} */ (surface()?.getRootNode());
  root?.getSelection?.()?.modify?.("move", "forward", "character");
}

/** The forum's own box and buttons in place of the editor (it has a button back). */
export async function forumBox() {
  const r = await send("native");
  if (r !== true) fe.outdated = true;
}

/* ---------- the forum's own preview ---------- */

/** The forum's preview of your text, unless it shows this text already (force: ↻). */
let previewAgain = false;
export async function forumPreview(force = false) {
  if (!fe.ready) return;
  // asked while one is on its way (or waiting for the forum's limits): the newest text goes once that one is back
  if (fe.loading) {
    previewAgain = true;
    return;
  }
  if (!force && fe.forum.text === fe.text && fe.forum.html != null) return;
  const text = fe.text;
  await busy(fe, "loading", async () => {
    const got = await askPreview(text);
    fe.forum = { html: got.html, errors: got.errors, text, failed: got.failed };
  });
  if (previewAgain) {
    previewAgain = false;
    await forumPreview();
  }
}

/**
 * A preview of `text` through the forum. -> { html, errors, failed: "" | refused | failed | none }
 * @param {string} text
 */
async function askPreview(text) {
  const fields = await send("fields");
  if (!Array.isArray(fields)) return { html: null, errors: [], failed: "failed" };
  const body = previewBody(fields, { text, textName: fe.page.textName });
  const r = await ask(
    fe.page.host,
    "preview",
    () => postPreview(body),
    (w) => (fe.waiting = w),
  );
  if (!r || r.outcome !== "ok") return { html: null, errors: [], failed: r?.outcome || "failed" };
  const doc = new DOMParser().parseFromString(r.text, "text/html");
  ownSmilies(doc);
  const { html, errors } = previewOf(doc);
  return { html, errors, failed: html == null ? "none" : "" };
}

/** The forum's smilies in its preview: the copies the page loaded (the forum refuses them to this frame). */
function ownSmilies(doc) {
  const byUrl = new Map((fe.page.smilies || []).map((x) => [x.url, x.src]));
  for (const img of doc.querySelectorAll("img[src]")) {
    let url;
    try {
      url = new URL(img.getAttribute("src"), fe.page.href).href;
    } catch {
      continue;
    }
    if (byUrl.has(url)) img.setAttribute("src", byUrl.get(url));
  }
}

/* ---------- Teach these ---------- */

/** The banner closed: these tags stay as written, a new one still shows it. */
export function closeUnknown() {
  closedTags = [...closedTags, ...fe.unknown];
  fe.unknown = [];
}

/** The tags the editor doesn't know, tried on the forum in one preview; what it draws, the editor knows from now. */
export async function teach() {
  const names = [...fe.unknown];
  if (!names.length || fe.teaching) return;
  await busy(fe, "teaching", async () => {
    const opens = openingTags(tree, names);
    const tags = names.map((name) => ({ name, open: opens[name] || `[${name}]` }));
    const got = await askPreview(tagTestMessage(tags));
    const found = got.html == null ? {} : tagTestResult(tags, got.html);
    const looks = got.html == null ? {} : tagLooks(tags, got.html);
    if (!Object.keys(found).length) {
      fe.taught = { works: [], not: [], failed: got.failed || "none" };
      return;
    }
    const { forumProfiles } = await chrome.storage.local.get("forumProfiles");
    await chrome.storage.local.set({
      forumProfiles: teachForum(forumProfiles || {}, fe.page.host, found, new Date().toISOString(), looks),
    });
    await learnTaught();
    fe.taught = { works: names.filter((n) => found[n]), not: names.filter((n) => found[n] === false), failed: "" };
    draw();
  });
}

/* ---------- @mentions: the forum's own lookup ---------- */

/** No list of names. */
function noMention() {
  return { items: /** @type {any[]} */ ([]), at: 0, loading: false, away: false, x: 0, top: 0, bottom: 0 };
}

let lookTimer = null;
let typed = null;
const lookups = new Map();

/** phpBB's own tags (their look is phpBB's, drawn by render.js or left as they are). */
const CORE_NAMES = new Set([...CORE_TAGS, "flash", "attachment"]);

/** The tags naming a member: what the forum makes of them links to a member's profile by the name. */
const memberTags = () =>
  Object.keys(fe.looks || {}).filter((t) => /memberlist\.php[^"'>]*\{content\}/.test(fe.looks[t]));

/** The name the caret is in: an @name, or a member's tag. */
const nameAtCaret = () => (fe.page?.mention ? mentionAtCaret() || memberTagAtCaret(memberTags()) : null);

/** The caret somewhere else than in the name being typed (a click, an arrow): no names offered. */
function caretMoved() {
  if (!typed) return;
  const now = nameAtCaret()?.range;
  const same = now?.startContainer === typed.range.startContainer && now?.startOffset === typed.range.startOffset;
  if (!same) closeMention();
}

/** After a keystroke: an @name being typed asks the forum for names (a moment after you stop). */
function lookFor() {
  const m = fe.page?.mention;
  const at = nameAtCaret();
  if (!at || at.query.length < m.min) return closeMention();
  typed = at;
  clearTimeout(lookTimer);
  // the names already offered stay while they still fit what you've typed; without any: it says it's loading
  const q = at.query.toLowerCase();
  if (!lookups.has(q))
    offer(
      at,
      fe.mention.items.filter((x) => x.name.toLowerCase().includes(q)),
      true,
    );
  lookTimer = setTimeout(() => lookUp(at), lookups.has(q) ? 0 : LIMITS.lookupDelayMs);
}

/** The list by the name being typed. @param {{ rect: DOMRect }} at @param {any[]} items @param {boolean} [loading] */
function offer(at, items, loading = false) {
  const { left, top, bottom } = at.rect;
  fe.mention = { items, at: 0, loading: loading && !items.length, away: false, x: left, top, bottom };
  placeMention();
}

/** The list stays by the name being typed as the text scrolls; not shown while that line is out of sight. */
export function placeMention() {
  if (!typed || !(fe.mention.items.length || fe.mention.loading)) return;
  const line = typed.range.getBoundingClientRect();
  const area = surface()?.getBoundingClientRect();
  if (!area || !line.height) return;
  const away = line.bottom < area.top + 4 || line.top > area.bottom - 4;
  Object.assign(fe.mention, { x: line.left, top: line.top, bottom: line.bottom, away });
}

async function lookUp(at) {
  const q = at.query.toLowerCase();
  let items = lookups.get(q);
  if (!items) {
    const url = new URL(fe.page.mention.url);
    url.searchParams.set("q", at.query);
    const r = await ask(fe.page.host, "lookup", () => getLookup(url.href));
    if (!r || r.outcome !== "ok") {
      if (typed === at) closeMention();
      return;
    }
    try {
      items = mentionChoices(JSON.parse(r.text), at.query.replace(/\s+/g, " "));
    } catch {
      items = [];
    }
    lookups.set(q, items);
  }
  // you've typed on since
  if (typed !== at) return;
  // a member's tag takes a member, not a group
  if (at.member) items = items.filter((x) => !x.group);
  offer(at, items);
}

export function closeMention() {
  typed = null;
  clearTimeout(lookTimer);
  if (fe.mention.items.length || fe.mention.loading) fe.mention = noMention();
}

/** A name picked: the @name typed becomes the forum's mention. @param {{ bb: string }} choice */
export function pickMention(choice) {
  if (!typed) return;
  if (typed.member) {
    // [user]: the name itself in the tag
    replaceRange(typed.range, escapeHtml(choice.name));
    closeMention();
    edited();
    return;
  }
  const html = editorHtml([{ t: "raw", v: choice.bb, name: "smention" }]);
  replaceRange(typed.range, `${html}\u00a0`);
  closeMention();
  edited();
}

/** Arrow keys over the names. @param {number} by */
export function moveMention(by) {
  const n = fe.mention.items.length;
  if (n) fe.mention.at = (fe.mention.at + by + n) % n;
}
