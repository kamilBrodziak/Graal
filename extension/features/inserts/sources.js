// @ts-check
// Reading an insert's page on Printables and MakerWorld by its link: their public APIs (as ↻ Sync reads your own
// models: features/sync/sources.js). Printables' GraphQL gives the text, photos, files and, for a G-code, its weight
// and print time; MakerWorld's design gives the photos and each print profile's filament and time. Downloading the
// files needs your login there (Printables also a check only its page can pass): features/inserts/files.js.
import { fetchTimeout } from "../../core/net.js";
import { htmlToMd } from "./insert.js";
import { countsFrom } from "../sync/sources.js";
import { moduleLabels, format } from "../../core/ui/component/labels.js";

const labels = await moduleLabels(import.meta.url);

const PRINTABLES_API = "https://api.printables.com/graphql/";
const PRINTABLES_MEDIA = "https://media.printables.com/";
const MW_API = "https://makerworld.com/api/v1";

/** A Printables model's fields: everything first, the dates and text alone when the API refuses one of the others. */
const PRINT_FULL = `id slug name summary description tags { name } images { filePath } user { id publicUsername handle }
  license { name abbreviation } stls { id name fileSize } gcodes { id name fileSize weight printDuration material { name } }
  slas { id name fileSize } otherFiles { id name fileSize } downloadCount likesCount makesCount firstPublish datePublished`;
const PRINT_BASIC = "id slug name summary description tags { name } images { filePath } firstPublish datePublished";

/** @param {string} query */
async function gql(query) {
  const res = await fetchTimeout(PRINTABLES_API, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query }),
  });
  if (!res.ok) throw new Error(format(labels.siteHttp, { site: "Printables", status: res.status }));
  const j = await res.json();
  if (j.errors?.length) throw new Error(`Printables: ${j.errors[0].message}`);
  return j.data;
}

/** A Printables model by its id -> an insert draft. @param {string} id */
export async function readPrintables(id) {
  const ask = (/** @type {string} */ fields) => gql(`query { print(id: ${JSON.stringify(String(id))}) { ${fields} } }`);
  let d;
  try {
    d = await ask(PRINT_FULL);
  } catch {
    d = await ask(PRINT_BASIC);
  }
  if (!d?.print) throw new Error(format(labels.notFound, { site: "Printables" }));
  return fromPrintables(d.print);
}

/** Printables' `print` -> an insert draft. @param {any} p */
export function fromPrintables(p) {
  const file = (/** @type {any} */ f, /** @type {string} */ kind) => ({
    id: String(f.id),
    name: f.name,
    size: Number(f.fileSize) || 0,
    kind,
  });
  const files = [
    ...(p.stls || []).map((f) => file(f, "stl")),
    ...(p.gcodes || []).map((f) => file(f, "gcode")),
    ...(p.slas || []).map((f) => file(f, "sla")),
    ...(p.otherFiles || []).map((f) => file(f, "other")),
  ];
  // a G-code knows its filament (grams) and time (hours): each one a print profile
  const profiles = (p.gcodes || [])
    .filter((g) => Number(g.weight) > 0)
    .map((g) => ({
      id: String(g.id),
      title: g.name,
      grams: Math.round(Number(g.weight)),
      minutes: Number(g.printDuration) > 0 ? Math.round(Number(g.printDuration) * 60) : null,
      material: g.material?.name || "",
    }));
  const user = p.user || {};
  return {
    source: "printables",
    siteId: String(p.id),
    url: `https://www.printables.com/model/${p.id}${p.slug ? `-${p.slug}` : ""}`,
    title: p.name || "",
    author: user.publicUsername || "",
    authorUrl: user.handle ? `https://www.printables.com/@${user.handle}` : "",
    license: p.license?.abbreviation || p.license?.name || "",
    summary: p.summary || "",
    description: htmlToMd(p.description || ""),
    tags: (p.tags || []).map((/** @type {any} */ t) => t.name).filter(Boolean),
    images: (p.images || [])
      .map((/** @type {any} */ i) => i.filePath && `${PRINTABLES_MEDIA}${i.filePath}`)
      .filter(Boolean),
    files,
    profiles,
    stats: countsFrom({ downloads: p.downloadCount, likes: p.likesCount, makes: p.makesCount }),
    published: p.firstPublish || "",
    updated: p.datePublished || p.firstPublish || "",
  };
}

/** @param {string} path */
async function mwGet(path) {
  const res = await fetchTimeout(`${MW_API}${path}`);
  if (res.status === 404) throw new Error(format(labels.notFound, { site: "MakerWorld" }));
  if (!res.ok) throw new Error(format(labels.siteHttp, { site: "MakerWorld", status: res.status }));
  return res.json();
}

/** A MakerWorld design by its id -> an insert draft. @param {string} id */
export async function readMakerworld(id) {
  return fromMakerworld(await mwGet(`/design-service/design/${encodeURIComponent(id)}`));
}

/** A date MakerWorld gives as text or seconds. @param {any} v */
const isoOf = (v) => (v ? new Date(typeof v === "number" && v < 1e12 ? v * 1000 : v).toISOString() : "");

/** MakerWorld's design -> an insert draft. @param {any} d */
export function fromMakerworld(d) {
  const ext = d.designExtension || {};
  const pics = (ext.design_pictures || []).map((/** @type {any} */ p) => p.url).filter(Boolean);
  const images = pics.length ? pics : d.coverUrl ? [d.coverUrl] : [];
  // the design's own print profiles first (others' too: a profile you pick says its maker)
  const profiles = (d.instances || []).map((/** @type {any} */ i) => ({
    id: String(i.id),
    title: i.title || "",
    grams: Number(i.weight) > 0 ? Math.round(Number(i.weight)) : null,
    minutes: Number(i.prediction) > 0 ? Math.round(Number(i.prediction) / 60) : null,
    plates: Number(i.extention?.modelInfo?.plates?.length) || null,
    material: [...new Set((i.instanceFilaments || []).map((/** @type {any} */ f) => f.type).filter(Boolean))].join(
      ", ",
    ),
    maker: i.instanceCreator?.name || "",
    isDefault: String(i.id) === String(d.defaultInstanceId),
  }));
  profiles.sort((/** @type {any} */ a, /** @type {any} */ b) => Number(b.isDefault) - Number(a.isDefault));
  const files = (ext.model_files || [])
    .filter((/** @type {any} */ f) => f.modelName)
    .map((/** @type {any} */ f, /** @type {number} */ i) => ({
      id: String(i),
      name: f.modelName,
      size: Number(f.modelSize) || 0,
      kind: String(f.modelType || "").toLowerCase() || "other",
    }));
  const creator = d.designCreator || {};
  return {
    source: "makerworld",
    siteId: String(d.id),
    url: `https://makerworld.com/en/models/${d.id}${d.slug ? `-${d.slug}` : ""}`,
    title: d.title || "",
    author: creator.name || "",
    authorUrl: creator.handle ? `https://makerworld.com/en/@${creator.handle}` : "",
    license: typeof d.license === "string" ? d.license : "",
    summary: "",
    description: htmlToMd(d.summary || ""),
    tags: d.tags || [],
    images,
    files,
    profiles,
    stats: countsFrom({ downloads: d.downloadCount, likes: d.likeCount, prints: d.printCount }),
    published: isoOf(d.createTime),
    updated: isoOf(d.updateTime || d.createTime),
  };
}
