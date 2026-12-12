// @ts-check
// MyGrail's releases on GitHub (the repository is the manifest's homepage_url): the latest one, its notes
// (extension/releases.json at its tag) and its ZIP. Public: no token, no account.
import { fetchTimeout } from "../../core/net.js";
import { moduleLabels, format } from "../../core/ui/component/labels.js";

const labels = await moduleLabels(import.meta.url);

/** "https://github.com/owner/repo" -> "owner/repo" ("" when it isn't a GitHub address). */
export function repoOf(/** @type {string} */ homepage) {
  const m = String(homepage || "").match(/github\.com\/([^/]+\/[^/#?]+)/);
  return m ? m[1].replace(/\.git$/, "") : "";
}

/**
 * The newest release: { version, tag, page (its GitHub page), zip (the extension's ZIP) }, or null when there's none
 * yet. @param {string} repo "owner/repo"
 */
export async function latestRelease(repo) {
  const r = await fetchTimeout(`https://api.github.com/repos/${repo}/releases/latest`, {
    headers: { Accept: "application/vnd.github+json" },
  });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(format(labels.noAnswer, { status: r.status }));
  const j = await r.json();
  const zip = (j.assets || []).find((/** @type {any} */ a) => /\.zip$/i.test(a.name));
  return {
    version: String(j.tag_name || "").replace(/^v/, ""),
    tag: j.tag_name,
    page: j.html_url || "",
    zip: zip?.browser_download_url || "",
  };
}

/** Every release's notes as of a release (its extension/releases.json), {} when it can't be read. */
export async function notesAt(/** @type {string} */ repo, /** @type {string} */ tag) {
  try {
    const r = await fetchTimeout(`https://raw.githubusercontent.com/${repo}/${tag}/extension/releases.json`);
    return r.ok ? await r.json() : {};
  } catch {
    return {};
  }
}

/** A release's ZIP, as bytes. */
export async function download(/** @type {string} */ url) {
  const r = await fetchTimeout(url, {}, 120000);
  if (!r.ok) throw new Error(format(labels.noDownload, { status: r.status }));
  return new Uint8Array(await r.arrayBuffer());
}
