// The model page's actions that need no page state: section labels, copying the description, publishing,
// photo thumbnails.
import { toast } from "../../core/ui/dom.js";
import { moduleLabels, format } from "../../core/ui/component/labels.js";
import { statusNote } from "../../core/data/autosave.js";
import { nextHtml, nextBBCode } from "./sections/render.js";
import { thumbnailOf } from "./files.js";
import { SITES } from "../publish/sites.js";
import { buildJob, modeFor, openUrl, htmlToText } from "../publish/job.js";

// the toasts' words (model-actions.labels.json)
const labels = await moduleLabels(import.meta.url);

export function labelFor(sec) {
  return { intro: "Intro", closing: "Closing", future: "What's next" }[sec.id] || sec.id;
}

export function escapeText(s) {
  return String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
}

export async function copyDescription(model, template, ctx, opts) {
  try {
    if (opts.site === "forum") {
      await navigator.clipboard.writeText(nextBBCode(model, template, ctx, opts));
      toast(labels.forumCopied);
      return;
    }
    const html = nextHtml(model, template, ctx, opts);
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob([htmlToText(html)], { type: "text/plain" }),
      }),
    ]);
    toast(labels.descriptionCopied);
  } catch (e) {
    toast(format(labels.clipboardBlocked, { error: e.message }), "error");
  }
}

/**
 * Prepare the job (texts in the site's language, files), then open the site's new or edit page.
 * `data`: the app's state (publish/job.js).
 */
export async function publishModel(data, site, model, lang) {
  const mode = modeFor(site, model);
  // its progress in the sidebar's status line
  const job = await buildJob(data, site, model, { lang, mode, report: statusNote });
  // the folder changed since its files were read: the description would name the old ones
  if (job.staleFiles) {
    const { added, removed } = job.staleFiles;
    const what = [
      added.length && format(labels.filesNew, { files: added.join(", ") }),
      removed.length && format(labels.filesGone, { files: removed.join(", ") }),
    ];
    return toast(format(labels.filesChanged, { what: what.filter(Boolean).join("; ") }), "error");
  }
  await chrome.tabs.create({ url: openUrl(data, site, model, mode) });
  toast(format(mode === "update" ? labels.openedEdit : labels.opened, { site: SITES[site].name }));
}

/* thumbnails of photos for the grid (cached per session) */
export const photoCache = new Map();
/** A photo's file changed: its thumbnail is made again. */
export const forgetPhotoThumb = (name, dir) => photoCache.delete(`${dir}/${name}`);
export async function photoThumb(p, dir) {
  const key = `${dir}/${p.name}`;
  if (!photoCache.has(key)) {
    photoCache.set(
      key,
      p.handle
        .getFile()
        .then((file) => thumbnailOf(file, 240))
        .then((b) => URL.createObjectURL(b)),
    );
  }
  return photoCache.get(key);
}
