// @ts-check
// Where and when a model is published, and what to upload when it's updated.
//
// model.published[site] = { id, url, date (first published), updated (last update on the site),
//                           profileId (MakerWorld 3MF profile), files: Manifest (what the site has) }
// Manifest: { stl|threeMf|photos: [{ name, size, hash }] } – recorded when you publish / update through the
// panel (or with "Mark as published" in the model), compared with the folder's files on the next update.
// Pure: no DOM / fetch (hashing uses WebCrypto, which Node has too).
import { bestMatch } from "../sync/similar.js";

export const SITE_IDS = ["printables", "makerworld"];
const time = (iso) => (iso ? Date.parse(iso) || 0 : 0);

/* ---------- dates ---------- */

/** When it was first published anywhere (the earliest of the sites), or "". */
export function publishedAt(model) {
  const ds = SITE_IDS.map((s) => model.published?.[s]?.date).filter(Boolean);
  return ds.sort((a, b) => time(a) - time(b))[0] || "";
}
/** The last update on any site (or the publish date when it was never updated), or "". */
export function siteUpdatedAt(model) {
  const ds = SITE_IDS.flatMap((s) => [model.published?.[s]?.updated, model.published?.[s]?.date]).filter(Boolean);
  return ds.sort((a, b) => time(b) - time(a))[0] || "";
}
/** Last change in Graal. */
export const modifiedAt = (model) => model.updatedLocal || model.updatedAt || model.createdAt || "";
/** Changed in Graal after its last publish / update on a site. */
export const changedSincePublished = (model) =>
  !!siteUpdatedAt(model) && time(modifiedAt(model)) > time(siteUpdatedAt(model)) + 60000;

/** Comparator on an ISO date getter, newest first; models without the date go last. */
export const byDateDesc = (get) => (a, b) => time(get(b)) - time(get(a));

/* ---------- site ids and edit pages ---------- */

/** Printables "/model/1898654-slug" -> "1898654"; MakerWorld "/models/3530508-slug#profileId-4036645" -> "3530508". */
export function siteIdFromUrl(site, url) {
  const u = String(url || "");
  const m =
    site === "printables"
      ? u.match(/printables\.com\/(?:[a-z]{2}\/)?model\/(\d+)/)
      : u.match(/makerworld\.com\/(?:[a-z]{2}\/)?(?:my\/)?models\/(\d+)/);
  return m ? m[1] : "";
}
export function profileIdFromUrl(url) {
  return (String(url || "").match(/profileId-(\d+)/) || [])[1] || "";
}

/** The site's edit page for a published model, or "" when it isn't published there. */
export function editUrl(site, model) {
  const p = model.published?.[site];
  if (!p) return "";
  if (site === "printables") {
    const base = String(p.url || "")
      .split(/[?#]/)[0]
      .replace(/\/edit\/?$/, "")
      .replace(/\/$/, "");
    return base ? `${base}/edit` : p.id ? `https://www.printables.com/model/${p.id}/edit` : "";
  }
  if (site === "makerworld") {
    const id = p.id || siteIdFromUrl("makerworld", p.url);
    return id ? `https://makerworld.com/en/my/models/${id}/edit` : "";
  }
  return "";
}
/** MakerWorld keeps the 3MF on its own edit page (the print profile). */
export function profileEditUrl(model) {
  const p = model.published?.makerworld;
  const id = p?.profileId || profileIdFromUrl(p?.url);
  return id ? `https://makerworld.com/en/my/profiles/${id}/edit` : "";
}

/**
 * Your click on a site's Publish / Update (`pending`: the result-to-be plus `from`, the form's address) on the page
 * you're on now (`href`): the result to record, or null while you're still on the form (the site refused it, or
 * hasn't answered yet) – unless `byHand` (the panel's "It's saved"). The page the site lands on gives the new
 * model's link: Printables' model page, the forum's post.
 * @param {string} site @param {any} pending @param {string} href @param {boolean} [byHand]
 */
export function submitResult(site, pending, href, byHand = false) {
  const info = pageInfo(site, href);
  const onForm = href === pending.from || info.kind === "new" || info.kind === "edit";
  if (onForm && !byHand) return null;
  const { from, clickedAt, ...r } = pending; // eslint-disable-line no-unused-vars
  const u = new URL(href);
  if (site === "printables") {
    const m = u.pathname.match(/\/model\/(\d+)-[^/]+\/?$/);
    if (m) Object.assign(r, { id: m[1], url: `https://www.printables.com${u.pathname.replace(/\/$/, "")}` });
  } else if (site === "forum") {
    const m = u.search.match(/[?&]p=(\d+)/) || u.hash.match(/^#p(\d+)/);
    if (m) Object.assign(r, { id: m[1], url: `${u.origin}/viewtopic.php?p=${m[1]}#p${m[1]}` });
  }
  return r;
}

/** Which model a site page belongs to: { kind: "new" | "edit" | "model" | "other", id, profileId }. */
export function pageInfo(site, href) {
  const u = new URL(href);
  const path = u.pathname;
  if (site === "printables") {
    if (/\/model\/create/.test(path)) return { kind: "new" };
    const m = path.match(/\/model\/(\d+)[^/]*(\/edit)?/);
    if (m) return { kind: m[2] ? "edit" : "model", id: m[1] };
  } else if (site === "makerworld") {
    if (/\/my\/models\/publish|\/publish(\/|$)/.test(path)) return { kind: "new" };
    let m = path.match(/\/my\/models\/(\d+)\/edit/);
    if (m) return { kind: "edit", id: m[1] };
    m = path.match(/\/my\/profiles\/(\d+)\/edit/);
    if (m) return { kind: "edit", profileId: m[1] };
    m = path.match(/\/models\/(\d+)/);
    if (m) return { kind: "model", id: m[1], profileId: profileIdFromUrl(href) };
  } else if (site === "forum") {
    if (/posting\.php/.test(path) && /mode=(reply|post)/.test(u.search)) return { kind: "new" };
  }
  return { kind: "other" };
}

/** The model a page belongs to (by the site's model id or MakerWorld profile id). */
export function modelForPage(models, site, info) {
  if (!info.id && !info.profileId) return null;
  return (
    models.find((m) => {
      const p = m.published?.[site];
      if (!p) return false;
      const id = p.id || siteIdFromUrl(site, p.url);
      return (
        (info.id && id === info.id) || (info.profileId && (p.profileId || profileIdFromUrl(p.url)) === info.profileId)
      );
    }) || null
  );
}

/* ---------- files: what changed since the site got them ---------- */

export async function hashBytes(buf) {
  const d = await crypto.subtle.digest("SHA-1", buf);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Manifest entry of a File / Blob with a name. */
export async function fileEntry(file) {
  return { name: file.name, size: file.size, hash: await hashBytes(await file.arrayBuffer()) };
}

const IMAGE = /\.(jpe?g|png|webp)$/i;
const stem = (n) =>
  String(n || "")
    .toLowerCase()
    .replace(IMAGE, "");

/**
 * Compare the folder's files with what the site has (one group, e.g. stl). Names alone can't tell a
 * changed file (it usually keeps its name), so the content hash decides.
 * -> { unchanged: [names], changed: [names] (same name, new content: replace on the site),
 *      added: [names], removed: [names] (on the site, gone from the folder), known: bool (a record exists) }
 */
export function diffFiles(local, published) {
  if (!Array.isArray(published))
    return { unchanged: [], changed: [], added: local.map((f) => f.name), removed: [], known: false };
  const byHash = new Map(published.map((p) => [p.hash, p]));
  const byName = new Map(published.map((p) => [p.name, p]));
  const out = { unchanged: [], changed: [], added: [], removed: [], known: true };
  const used = new Set();
  const rest = [];
  for (const f of local) {
    const same = byHash.get(f.hash);
    if (same && !used.has(same)) {
      out.unchanged.push(f.name); // also when it was only renamed: the content is on the site already
      used.add(same);
    } else if (byName.has(f.name) && !used.has(byName.get(f.name))) {
      out.changed.push(f.name);
      used.add(byName.get(f.name));
    } else rest.push(f);
  }
  // a photo saved in another format since (a.jpg, now a.webp): the same photo, changed
  for (const f of rest) {
    const p =
      IMAGE.test(f.name) && published.find((x) => !used.has(x) && IMAGE.test(x.name) && stem(x.name) === stem(f.name));
    if (p) used.add(p);
    (p ? out.changed : out.added).push(f.name);
  }
  for (const p of published) if (!used.has(p)) out.removed.push(p.name);
  return out;
}

/** A photo was only saved in another format: where the sites' record has it as it was (`from`), it's `to` now. */
export function carryPhoto(model, from, to) {
  for (const site of Object.values(model.published || {})) {
    const photos = site?.files?.photos;
    const i = Array.isArray(photos) ? photos.findIndex((p) => p.hash === from.hash) : -1;
    if (i >= 0) photos[i] = to;
  }
}

/* ---------- sync: pair the sites' listings with the models ---------- */

/**
 * listings: [{ site, id, url, title, firstPublish, datePublished, profileId? }] from lib/sources.js.
 * Pairs each listing with a model (same site id first, else a similar title among models without that
 * site) and returns the changes, without touching the models:
 * [{ model, site, set: { id?, url?, date?, updated?, profileId? }, linked: bool }], unmatched: [listing]
 */
export function matchListings(models, listings) {
  const changes = [];
  const unmatched = [];
  const taken = new Set();
  for (const l of listings) {
    let m = models.find((x) => {
      const p = x.published?.[l.site];
      return p && (p.id || siteIdFromUrl(l.site, p.url)) === String(l.id);
    });
    const linked = !m;
    if (!m)
      m = bestMatch(
        l.title,
        models.filter((x) => !x.published?.[l.site]?.url && !taken.has(`${l.site}:${x.id}`)),
        (x) => x.title,
      );
    if (!m) {
      unmatched.push(l);
      continue;
    }
    taken.add(`${l.site}:${m.id}`);
    const p = m.published?.[l.site] || {};
    const set = {};
    const put = (k, v) => v && String(p[k] || "") !== String(v) && (set[k] = v);
    put("id", String(l.id));
    put("url", l.url);
    put("date", l.firstPublish);
    // the site's last update; never older than what the panel recorded
    if (l.datePublished && time(l.datePublished) > time(p.updated)) set.updated = l.datePublished;
    put("profileId", l.profileId);
    if (Object.keys(set).length) changes.push({ model: m, site: l.site, set, linked });
  }
  return { changes, unmatched };
}

/* ---------- forum: posts about your models ---------- */

/**
 * Forum posts about your models: a post linking to a model's Printables / MakerWorld page (only your posts
 * when idx.forumUser is set). The earliest one is the model's post ({ kind: "post" }, when it has none yet);
 * a later one is an update ({ kind: "update" }: it only moves the "updated" date). -> [{ model, post, kind }]
 */
export function matchPosts(idx, posts) {
  const out = [];
  const mine = posts.filter(
    (p) => !idx.forumUser || !p.author || p.author.toLowerCase() === idx.forumUser.toLowerCase(),
  );
  const order = (a, b) => (Number(a.id) || 0) - (Number(b.id) || 0);
  for (const m of idx.models) {
    const pr = m.published?.printables?.id || siteIdFromUrl("printables", m.published?.printables?.url);
    const mw = m.published?.makerworld?.id || siteIdFromUrl("makerworld", m.published?.makerworld?.url);
    if (!pr && !mw) continue;
    const hits = mine
      .filter((p) =>
        p.links.some(
          (u) => (pr && siteIdFromUrl("printables", u) === pr) || (mw && siteIdFromUrl("makerworld", u) === mw),
        ),
      )
      .sort(order);
    if (!hits.length) continue;
    const known = m.published?.forum?.id || "";
    const first = known || hits[0].id;
    if (!known) out.push({ model: m, post: hits[0], kind: "post" });
    const later = hits.filter((p) => Number(p.id) > Number(first));
    if (later.length) out.push({ model: m, post: later[later.length - 1], kind: "update" });
  }
  return out;
}

/* ---------- first update of a model published before Graal recorded its files ---------- */

const msOf = (t) => (typeof t === "number" ? t : Date.parse(t || "") || 0);
const pathOf = (f) => (f.folder ? `${f.folder}/${f.name}` : f.name);
const nameKey = (n) => String(n || "").toLowerCase();
// Printables lower-cases photo names (and may drop odd characters)
const photoKey = (n) => nameKey(n).replace(/[^a-z0-9.]/g, "");

/**
 * Compare the folder's files with the site's file list (lib/sources.js siteFiles). Without content
 * fingerprints the file's date decides: a local file newer than the site's upload of it has changed.
 * Size only proves a change (an edit that keeps the triangle count keeps a binary STL's size, so the
 * same size proves nothing); a newer file of the same size is "changed, same size" so you can skip a
 * mere re-export.
 * local / site: [{ name, size, time, folder }]. opts.photos: names only (and, of the photos Graal edited – opts.edited –, those saved after opts.since: changed). opts.dateOnly: MakerWorld's 3MF.
 * -> { known, source: "site", unchanged, changed, sameSize, added, removed, moved: [{ name, from, to }] }
 *    (lists hold "folder/name" paths; upload = changed + added)
 */
export function siteDiff(local, site, opts = {}) {
  const out = {
    known: true,
    source: "site",
    unchanged: [],
    changed: [],
    sameSize: [],
    added: [],
    removed: [],
    moved: [],
  };
  if (!Array.isArray(site)) return { ...out, known: false, added: local.map(pathOf) };
  if (opts.dateOnly) {
    if (!site.length) return { ...out, added: local.map(pathOf) };
    const newest = Math.max(...site.map((s) => msOf(s.time)));
    for (const f of local) (msOf(f.time) > newest ? out.changed : out.unchanged).push(pathOf(f));
    return out;
  }
  const key = opts.photos ? photoKey : nameKey;
  const left = [...local];
  const pairs = [];
  // each site file takes its best local match: same name, preferring one not newer than the upload (the
  // same file) in the same folder, then one not newer anywhere (moved), then a newer one in the same folder (changed)
  for (const s of site) {
    const cands = left.filter((f) => key(f.name) === key(s.name));
    if (!cands.length) continue;
    const old = (f) => msOf(f.time) <= msOf(s.time);
    const same = (f) => opts.photos || (f.folder || "") === (s.folder || "");
    const pick = cands.find((f) => old(f) && same(f)) || cands.find(old) || cands.find(same);
    if (!pick) continue;
    left.splice(left.indexOf(pick), 1);
    pairs.push([pick, s]);
  }
  // a photo saved in another format since (a.jpg, now a.webp): the same photo
  if (opts.photos) {
    const has = new Set(pairs.map((p) => p[1]));
    for (const s of site.filter((x) => !has.has(x) && IMAGE.test(x.name))) {
      const pick = left.find((f) => IMAGE.test(f.name) && photoKey(stem(f.name)) === photoKey(stem(s.name)));
      if (!pick) continue;
      left.splice(left.indexOf(pick), 1);
      pairs.push([pick, s]);
    }
  }
  const paired = new Set(pairs.map((p) => p[1]));
  for (const [f, s] of pairs) {
    // a photo's name says nothing about an edit made since the site got it: its copy's date does
    if (opts.photos)
      (opts.edited?.includes(f.name) && msOf(f.time) > msOf(opts.since) ? out.changed : out.unchanged).push(pathOf(f));
    else if ((f.folder || "") !== (s.folder || ""))
      out.moved.push({ name: f.name, from: s.folder || "", to: f.folder || "" });
    else {
      const newer = msOf(f.time) > msOf(s.time);
      const sizeDiffers =
        s.size !== null && s.size !== undefined && f.size !== null && f.size !== undefined && s.size !== f.size;
      if (newer || sizeDiffers) {
        out.changed.push(pathOf(f));
        if (!sizeDiffers) out.sameSize.push(pathOf(f));
      } else out.unchanged.push(pathOf(f));
    }
  }
  out.added = left.map(pathOf);
  out.removed = site.filter((s) => !paired.has(s)).map(pathOf);
  return out;
}

/** The content-fingerprint comparison (diffFiles) in the same shape as siteDiff. */
export function hashDiff(local, published) {
  const d = diffFiles(local, published);
  return {
    known: d.known,
    source: "hash",
    unchanged: d.unchanged,
    changed: d.changed,
    sameSize: [],
    added: d.added,
    removed: d.removed,
    moved: [],
  };
}
