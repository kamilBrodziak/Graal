// The model page's actions that need no page state: section labels, copying the description, publishing,
// photo thumbnails.
import { toast } from "../../core/ui/dom.js";
import { statusNote } from "../../core/data/autosave.js";
import { renderDescription, renderBBCode } from "./template.js";
import { thumbnailOf } from "./files.js";
import { SITES } from "../publish/sites.js";
import { buildJob, modeFor, openUrl, htmlToText } from "../publish/job.js";

export function labelFor(sec) {
  return { intro: "Intro", closing: "Closing", future: "What's next" }[sec.id] || sec.id;
}

export function escapeText(s) {
  return String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
}

export async function copyDescription(model, template, ctx, opts) {
  try {
    if (opts.site === "forum") {
      await navigator.clipboard.writeText(renderBBCode(model, template, ctx, opts));
      toast("Forum post (BBCode) copied – paste it into the forum's message box");
      return;
    }
    const html = renderDescription(model, template, ctx, opts);
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob([htmlToText(html)], { type: "text/plain" }),
      }),
    ]);
    toast("Description copied – paste it into the site's editor");
  } catch (e) {
    toast(`Clipboard blocked: ${e.message}`, "error");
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
    return toast(
      `The model's files changed since they were read (${[added.length && `new: ${added.join(", ")}`, removed.length && `gone: ${removed.join(", ")}`].filter(Boolean).join("; ")}). Click "Re-read files" (Files), check the text, then publish.`,
      "error",
    );
  }
  await chrome.tabs.create({ url: openUrl(data, site, model, mode) });
  toast(
    `Opened ${SITES[site].name}${mode === "update" ? " (edit page)" : ""} – use the MyGrail panel in the bottom-right corner`,
  );
}

/* thumbnails of photos for the grid (cached per session) */
export const photoCache = new Map();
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
