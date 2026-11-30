// @ts-check
// What the sites did with a publish (page/main.js records it as result:<site>:<model> in chrome.storage): links, dates and file manifests written to the models.
import { makerworldModels, makerworldFiles } from "../sync/sources.js";
import { matchListings } from "../models/published.js";
import { entriesWithPrefix } from "../../core/storage.js";

/**
 * A model just published on MakerWorld: find it in your MakerWorld listings (the open API Sync uses; it can take a
 * moment to appear) and save its link and dates. Tries a few times over two minutes; Sync does it otherwise.
 */
async function linkFromMakerWorld(app, model, tries = 4) {
  const handle = app.state.settings.makerworldHandle;
  if (!handle) return;
  for (let t = 0; t < tries; t++) {
    await new Promise((r) => setTimeout(r, t ? 40000 : 8000));
    try {
      const { changes } = matchListings([model], await makerworldModels(handle));
      const c = changes.find((x) => x.model === model && x.site === "makerworld");
      if (!c) continue;
      model.published.makerworld = { ...(model.published.makerworld || {}), ...c.set };
      await app.saveModel(model, { touch: false });
      await app.store.log("publish", `${model.title}: its MakerWorld link was found after publishing`, {
        url: c.set.url,
      });
      return;
    } catch (e) {
      console.warn("MyGrail: MakerWorld link", e);
    }
  }
}

/**
 * A MakerWorld model just published or updated without its 3MF print profile known (older models): read it from
 * the design (the author's own profile), so the model's 3MF button works without a Sync.
 */
async function profileFromMakerWorld(app, model) {
  const p = model.published?.makerworld;
  const id = p?.id || (String(p?.url || "").match(/models\/(\d+)/) || [])[1];
  if (!id || p.profileId) return;
  try {
    const profileId = (await makerworldFiles(id)).profileId;
    if (!profileId) return;
    model.published.makerworld = { ...model.published.makerworld, profileId };
    await app.saveModel(model, { touch: false });
  } catch (e) {
    console.warn("MyGrail: MakerWorld print profile", e);
  }
}

/**
 * The panel records `result:<site>:<modelId>` in chrome.storage when you click the site's own Publish /
 * Update button: { modelId, site, mode: "new" | "update", at, id?, url?, files? }, and "found" for posts the
 * forum's "Find my posts" recognised ({ date }). Apply them to the models.
 * @param {{ state: { models: any[], settings: any }, store: any, saveModel: (m: any, o?: any) => Promise<void> }} app
 */
export async function applySiteResults(app) {
  if (!globalThis.chrome?.storage?.local) return [];
  const all = await entriesWithPrefix(["result:"]);
  const done = [];
  for (const [k, r] of Object.entries(all)) {
    if (!k.startsWith("result:") || !r?.modelId) continue;
    const m = app.state.models.find((x) => x.id === r.modelId);
    if (m) {
      const p = (m.published[r.site] = { ...(m.published[r.site] || {}) });
      const later = (a, b) => (Date.parse(a || 0) || 0) >= (Date.parse(b || 0) || 0);
      if (r.mode === "found") {
        // the model's forum post, found by "Find my posts": never replaces a known post or date
        if (!p.url) Object.assign(p, { id: r.id, url: r.url });
        if (!p.date) p.date = r.date || r.at;
        if (!p.updated) p.updated = p.date;
      } else if (r.mode === "foundUpdate") {
        // a later post about the model: only the "updated" date moves
        if (r.date && later(r.date, p.updated)) p.updated = r.date;
      } else {
        if (r.id) p.id = r.id;
        if (r.url) p.url = r.url;
        if (r.profileId) p.profileId = r.profileId;
        if (r.mode === "new" && !p.date) p.date = r.at;
        p.updated = r.at;
      }
      if (r.files) p.files = r.files;
      await app.saveModel(m, { touch: false });
      done.push(m);
      // MakerWorld lands on a list page after Publish: its link comes from its listing (as Sync would), now
      if (r.site === "makerworld" && r.mode === "new" && !p.url) linkFromMakerWorld(app, m);
      else if (r.site === "makerworld" && (r.mode === "new" || r.mode === "update")) profileFromMakerWorld(app, m);
    }
    await chrome.storage.local.remove(k);
  }
  return done;
}
