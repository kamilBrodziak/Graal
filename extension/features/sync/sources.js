// @ts-check
// Read already published models (for the one-off import and for published/updated dates).
// Printables: public GraphQL (no key). MakerWorld: public /api/v1 (pages are behind Cloudflare, the API isn't).

import { fetchTimeout } from "../../core/net.js";
import { norm } from "../../core/search.js";

// the counts on a Printables model (likes, downloads, makes, views): asked for with the dates, left out when the
// API refuses them (the field names were read off the site, not from a schema: introspection is off)
const PRINTABLES_COUNTS = "likesCount downloadCount makesCount displayCount";

/** A listing's counts from a site's API fields: numbers only (features/models/stats.js keeps them). @param {Record<string, any>} fields */
export function countsFrom(fields) {
  /** @type {Record<string, number>} */
  const out = {};
  for (const [k, v] of Object.entries(fields)) if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
  return Object.keys(out).length ? out : null;
}

const PRINTABLES_API = "https://api.printables.com/graphql/";
const MW_API = "https://makerworld.com/api/v1";

async function gql(query) {
  const res = await fetchTimeout(PRINTABLES_API, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query }),
  });
  if (!res.ok) throw new Error(`Printables API returned HTTP ${res.status}`);
  const j = await res.json();
  if (j.errors?.length) throw new Error(`Printables API: ${j.errors[0].message}`);
  return j.data;
}

/**
 * All of a user's Printables models with these fields, a page of 100 at a time (the listing's `cursor`). When the
 * API doesn't take a cursor, one list of up to 300 (as before paging).
 * @param {string} userId @param {string} fields @param {(text: string) => void} [report]
 */
async function userModels(userId, fields, report = () => {}) {
  const uid = JSON.stringify(String(userId));
  const LIMIT = 100;
  let paged;
  try {
    paged = [];
    let cursor = null;
    for (let page = 0; page < 50; page++) {
      const at = cursor ? `, cursor: ${JSON.stringify(cursor)}` : "";
      const r =
        (
          await gql(
            `query { userModels(userId: ${uid}, limit: ${LIMIT}, ordering: "-first_publish"${at}) { cursor items { ${fields} } } }`,
          )
        ).userModels || {};
      paged.push(...(r.items || []));
      if (!r.cursor || r.cursor === cursor || (r.items || []).length < LIMIT) break;
      cursor = r.cursor;
      report(`Listing Printables models… ${paged.length}`);
    }
  } catch {
    paged = null;
  }
  if (paged) return paged;
  const r = await gql(
    `query { userModels(userId: ${uid}, limit: 300, ordering: "-first_publish") { items { ${fields} } } }`,
  );
  return r.userModels?.items || [];
}

/** @param {string} userId @param {(text: string) => void} [report] */
export async function printablesModels(userId, report = () => {}) {
  report("Listing Printables models…");
  const items = await userModels(userId, "id slug name", report);
  const out = [];
  for (const [i, it] of items.entries()) {
    report(`Reading Printables model ${i + 1}/${items.length}…`);
    const d = await gql(
      `query { print(id: ${JSON.stringify(String(it.id))}) { id slug name summary description firstPublish datePublished tags { name } images { filePath } } }`,
    );
    const p = d.print;
    out.push({
      site: "printables",
      id: String(p.id),
      title: p.name,
      summary: p.summary || "",
      description: p.description || "",
      tags: (p.tags || []).map((t) => t.name),
      firstPublish: p.firstPublish,
      datePublished: p.datePublished,
      url: `https://www.printables.com/model/${p.id}-${p.slug}`,
      imageUrl: p.images?.[0]?.filePath ? `https://media.printables.com/${p.images[0].filePath}` : "",
    });
  }
  return out;
}

/**
 * Your Printables models with their dates and counts (for Sync): one request when the listing has them,
 * otherwise one small request per model (dates only).
 */
/** @param {string} userId @param {(text: string) => void} [report] */
export async function printablesDates(userId, report = () => {}) {
  report("Listing Printables models…");
  let items;
  try {
    items = await userModels(userId, `id slug name firstPublish datePublished ${PRINTABLES_COUNTS}`, report);
  } catch {
    items = null;
  }
  if (!items)
    try {
      items = await userModels(userId, "id slug name firstPublish datePublished", report);
    } catch {
      items = null;
    }
  if (!items) {
    const list = await userModels(userId, "id slug name", report);
    items = [];
    for (const [i, it] of list.entries()) {
      report(`Reading Printables dates ${i + 1}/${list.length}…`);
      const p = (
        await gql(`query { print(id: ${JSON.stringify(String(it.id))}) { id slug name firstPublish datePublished } }`)
      ).print;
      if (p) items.push(p);
    }
  }
  return items.map((p) => ({
    site: "printables",
    id: String(p.id),
    title: p.name,
    url: `https://www.printables.com/model/${p.id}-${p.slug}`,
    firstPublish: p.firstPublish || "",
    datePublished: p.datePublished || p.firstPublish || "",
    stats: countsFrom({ downloads: p.downloadCount, likes: p.likesCount, makes: p.makesCount, views: p.displayCount }),
  }));
}

async function mwGet(path, params = {}) {
  const qs = new URLSearchParams(params).toString();
  const res = await fetchTimeout(`${MW_API}${path}${qs ? "?" + qs : ""}`);
  if (!res.ok) throw new Error(`MakerWorld API returned HTTP ${res.status} for ${path}`);
  return res.json();
}

/**
 * The design's own print profiles: MakerWorld lets other people add theirs to a design, so only the author's
 * count (the 3MF MyGrail compares and the profile it links). An instance without a known maker is kept.
 * @param {any} d a design @param {string | number} [authorUid] known from the listing
 */
export function authorInstances(d, authorUid) {
  const instances = d?.instances || [];
  const uid = authorUid ?? d?.designCreator?.uid ?? d?.creator?.uid ?? d?.userId;
  if (uid == null) return instances;
  const makerOf = (i) => i?.instanceCreator?.uid ?? i?.creator?.uid ?? i?.designCreator?.uid ?? i?.userId;
  return instances.filter((i) => makerOf(i) == null || String(makerOf(i)) === String(uid));
}

/**
 * The author's print profile id: the design's default when it's theirs, else their first; "" when every profile
 * is someone else's. A listing without instances can only give the default.
 * @param {any} d @param {string | number} [authorUid]
 */
export function authorProfileId(d, authorUid) {
  if (!(d?.instances || []).length) return String(d?.defaultInstanceId || "");
  const own = authorInstances(d, authorUid);
  const def = own.find((i) => String(i.id) === String(d.defaultInstanceId));
  return String((def || own[0])?.id || "");
}

function pickDate(o, keys) {
  for (const k of keys)
    if (o?.[k]) return new Date(typeof o[k] === "number" && o[k] < 1e12 ? o[k] * 1000 : o[k]).toISOString();
  return "";
}

/** @param {string} handle @param {(text: string) => void} [report] */
export async function makerworldModels(handle, report = () => {}) {
  report("Looking up MakerWorld user…");
  const hits = (await mwGet("/search-service/search/user", { keyword: handle, limit: 20, offset: 0 })).hits || [];
  const user = hits.find((h) => (h.handle || "").toLowerCase() === String(handle).toLowerCase());
  if (!user) throw new Error(`Couldn't find MakerWorld user @${handle}`);
  const designs = [];
  for (let offset = 0; ; ) {
    const page = await mwGet(`/design-service/published/${user.uid}/design`, { limit: 50, offset });
    const h = page.hits || [];
    designs.push(...h);
    offset += h.length;
    if (!h.length || offset >= Number(page.total || 0)) break;
  }
  return designs.map((d) => ({
    site: "makerworld",
    id: String(d.id),
    title: d.title,
    url: `https://makerworld.com/en/models/${d.id}${d.slug ? "-" + d.slug : ""}`,
    firstPublish: pickDate(d, ["publishTime", "createTime", "createdAt"]),
    datePublished: pickDate(d, ["updateTime", "updatedAt", "publishTime"]),
    // the 3MF print profile (its own edit page /my/profiles/<id>/edit; the #profileId- in links)
    profileId: authorProfileId(d, user.uid),
    imageUrl: d.coverUrl || "",
    // the listing has the counts (prints are MakerWorld's makes); views come back as 0 there, so only when given
    stats: countsFrom({
      downloads: d.downloadCount,
      likes: d.likeCount,
      makes: d.printCount,
      collections: d.collectionCount,
      boosts: d.boostCnt,
      comments: d.commentCount,
      ...(d.readCount ? { views: d.readCount } : {}),
    }),
  }));
}

/** Loose title similarity (0..1) used to pair listings and folders. */
export function similarity(a, b) {
  const words = (s) =>
    new Set(
      // accents dropped like search does ("Wsiąść do pociągu" -> wsiasc do pociagu), so Polish titles keep their words
      norm(String(s).replace(/ł/gi, "l"))
        .split(" ")
        .filter(
          (w) =>
            w.length > 1 &&
            !["insert", "organizer", "organiser", "board", "game", "all", "in", "the", "of"].includes(w),
        ),
    );
  const A = words(a);
  const B = words(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  return inter / Math.min(A.size, B.size);
}

export function bestMatch(title, candidates, key = (c) => c.title, min = 0.6) {
  let best = null;
  let score = 0;
  for (const c of candidates) {
    const s = similarity(title, key(c));
    if (s > score) (best = c), (score = s);
  }
  return score >= min ? best : null;
}

/* ---------- the files a published model has on the site (for the first update of older models) ---------- */
// Each file: { name, size (bytes or null), time (when the site got it), folder }. Photos only have names.

export function parsePrintablesFiles(p) {
  const files = (p?.stls || []).map((s) => ({
    name: s.name,
    size: s.fileSize ?? null,
    time: s.created || "",
    folder: s.folder || "",
  }));
  return {
    at: new Date().toISOString(),
    stl: files.filter((f) => !/\.3mf$/i.test(f.name)),
    threeMf: files.filter((f) => /\.3mf$/i.test(f.name)),
    // Printables keeps the photo's file name (lower-cased) at the end of its path
    photos: (p?.images || [])
      .map((i) => ({
        name: decodeURIComponent(
          String(i.filePath || "")
            .split("/")
            .pop() || "",
        ),
      }))
      .filter((x) => x.name),
  };
}

export async function printablesFiles(id) {
  const d = await gql(
    `query { print(id: ${JSON.stringify(String(id))}) { stls { name fileSize created folder } images { filePath } } }`,
  );
  if (!d.print) throw new Error(`Printables model ${id} not found`);
  return parsePrintablesFiles(d.print);
}

export function parseMakerworldFiles(d) {
  const ext = d?.designExtension || {};
  const stl = [];
  const walk = (list, folder) => {
    for (const f of list || []) {
      if (f.isDir) walk(f.children || f.subFiles || f.files || [], f.dirName || f.modelName || folder);
      else if (f.modelName)
        stl.push({
          name: f.modelName,
          size: f.modelSize ?? null,
          time: f.modelUpdateTime || "",
          folder: f.dirName || folder || "",
        });
    }
  };
  walk(ext.model_files, "");
  const instances = authorInstances(d);
  const pics = (ext.real_pictures || []).length ? ext.real_pictures : ext.design_pictures || [];
  return {
    at: new Date().toISOString(),
    stl,
    // the 3MF is a print profile that MakerWorld re-processes: only its date can be compared
    threeMf: instances.map((i) => ({
      name: i.title || "3MF print profile",
      size: null,
      time: i.updateTime || i.createTime || "",
      folder: "",
      profile: true,
    })),
    photos: pics.map((p) => ({ name: p.name })).filter((x) => x.name),
    profileId: authorProfileId(d),
  };
}

export async function makerworldFiles(id) {
  return parseMakerworldFiles(await mwGet(`/design-service/design/${encodeURIComponent(id)}`));
}

/** The site's files of a published model (null when it isn't on that site). */
export async function siteFiles(site, published) {
  const id =
    published?.id ||
    (String(published?.url || "").match(site === "printables" ? /model\/(\d+)/ : /models\/(\d+)/) || [])[1];
  if (!id) return null;
  return site === "printables" ? printablesFiles(id) : makerworldFiles(id);
}
