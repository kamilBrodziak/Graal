// The site panel's state and what it does (<g-publish-panel>, components/publishPanel; the entry is panel.js):
// messages to the page scripts (page/*.js through the parent frame), what to show on this page, preparing a job,
// running its steps (in lanes), copying, the forum's "Find my posts" and an update's unticked files.
// It never presses the site's Publish / Update button; page/main.js records your click on it.
import { reactive, markRaw } from "../../core/vendor/reactivity.js";
import { loadJob, clearJob } from "../../core/data/store.js";
import { SITES, stepsFor } from "./sites.js";
import { pageInfo, modelForPage, editUrl, matchPosts } from "../models/published.js";
import { busy } from "../../core/async.js";
import { moduleLabels } from "../../core/ui/component/labels.js";

const labels = await moduleLabels(import.meta.url);

const params = new URLSearchParams(location.search);
export const site = params.get("site") || "";
const href = params.get("href") || "";
const info = href ? pageInfo(site, href) : { kind: "other" };
const parentOrigin = location.ancestorOrigins?.[0] || "*";

/**
 * What the panel shows. view: loading | noIndex | pick | list | preparing | job | failed. `models`: the rows of
 * pick / list ({ id, title, thumb, url }); `note`: why the list is shown (notLinked); `forum`: the forum topic's
 * tools; `prep`: a job being prepared; `job`: the prepared job's card, files, screens of steps, copies, extra sets.
 */
export const pp = reactive({
  site,
  siteName: SITES[site]?.name || site,
  view: "loading",
  error: "",
  note: "",
  models: [],
  forum: null,
  prep: null,
  job: null,
  copied: "",
  submitted: null,
});

/* ---------- messages to the page (page/*.js) ---------- */

let seq = 0;
const pending = new Map();

export function send(cmd, args) {
  const id = ++seq;
  // photos go one by one and wait for each preview, so attaching can take minutes
  const timeout = cmd === "attach" ? 10 * 60000 : 30000;
  return new Promise((resolve) => {
    pending.set(id, resolve);
    parent.postMessage({ modelMaker: true, id, cmd, args }, parentOrigin);
    setTimeout(() => pending.has(id) && (pending.delete(id), resolve({ ok: false, detail: labels.noAnswer })), timeout);
  });
}

/** A command to the page with no answer (close, resize, navigate, endJob). */
export const tell = (cmd, args) => parent.postMessage({ modelMaker: true, cmd, args }, parentOrigin);

window.addEventListener("message", (e) => {
  if (e.source !== parent || !e.data?.modelMaker) return;
  const r = pending.get(e.data.id);
  if (r) {
    pending.delete(e.data.id);
    r(e.data.result);
  }
});

/* ---------- what to show on this page ---------- */

const index = async () => (await chrome.storage.local.get("modelIndex")).modelIndex || { models: [] };
const flagOf = async () => (await chrome.storage.local.get(`job:${site}`))[`job:${site}`];
const onSite = (m) => !!m.published?.[site]?.url;
const editUrlOf = (m) => editUrl(site, { published: { [site]: m.published[site] } });
const rowOf = (m, url = "") => ({ id: m.id, title: m.title || m.id, thumb: m.thumb || "", url });
let thumbs = new Map();

export async function start() {
  const idx = await index();
  thumbs = new Map(idx.models.map((m) => [m.id, m.thumb || ""]));
  const flag = await flagOf();
  const job = flag ? await loadJob(site) : null;
  if (!idx.models.length && !job) return (pp.view = "noIndex");
  if (info.kind === "edit") {
    const m = modelForPage(idx.models, site, info);
    if (job && job.mode === "update" && (!m || job.modelId === m.id)) return showJob(job);
    if (m) return prepare(m, "update");
    return showList(idx, "notLinked");
  }
  if (info.kind === "new") {
    if (job && job.mode !== "update") return showJob(job, true);
    return showPick(idx);
  }
  return showList(idx);
}

/** The models not on this site yet; picking one prepares its job. */
function showPick(idx) {
  pp.models = idx.models
    .filter((m) => !onSite(m) && (site !== "forum" || m.published?.printables || m.published?.makerworld))
    .map((m) => rowOf(m));
  pp.view = "pick";
}

export async function anotherModel() {
  showPick(await index());
}

/** Your models on this site, with Edit buttons; on the forum topic also "Find my posts". */
function showList(idx, note = "") {
  const at = (m) => m.published[site].updated || m.published[site].date || "";
  pp.models = idx.models
    .filter(onSite)
    .sort((a, b) => at(b).localeCompare(at(a)))
    .map((m) => rowOf(m, site === "forum" ? m.published.forum.url : editUrlOf(m) || ""));
  pp.note = note;
  if (site === "forum") {
    const topic = (href.match(/[?&]t=(\d+)/) || [])[1];
    pp.forum = {
      ours: !idx.forumTopic || !topic || topic === idx.forumTopic,
      busy: false,
      error: "",
      posts: 0,
      found: [],
    };
  }
  pp.view = "list";
}

export const openUrl = (url) => tell("navigate", { url });

/** Forum: posts on this page that link to your models' pages, saved as results for MyGrail to apply. */
export async function findPosts() {
  const f = pp.forum;
  const r = await busy(f, "busy", () => send("scanPosts"));
  if (!r.ok) return Object.assign(f, { error: r.detail, found: [], posts: 0 });
  const found = matchPosts(await index(), r.posts || []);
  for (const x of found)
    await chrome.storage.local.set({
      [`result:forum:${x.model.id}:${x.kind}`]: {
        modelId: x.model.id,
        site: "forum",
        mode: x.kind === "post" ? "found" : "foundUpdate",
        id: x.post.id,
        url: x.post.url,
        date: x.post.time,
        at: new Date().toISOString(),
      },
    });
  Object.assign(f, {
    error: "",
    posts: (r.posts || []).length,
    found: found.map((x) => ({
      key: `${x.model.id}:${x.kind}`,
      title: x.model.title,
      kind: x.kind,
      id: x.post.id,
      date: (x.post.time || "").slice(0, 10),
    })),
  });
}

/* ---------- preparing a job here (or in a MyGrail tab when the folders need a click) ---------- */

let waiting = null; // the model this panel is preparing (a job prepared in another tab is ignored)

export async function prepare(m, mode) {
  waiting = m.id;
  pp.prep = { model: rowOf(m), mode, text: "", failed: "", elsewhere: false };
  pp.view = "preparing";
  try {
    // the config folder read-only (app/workspace.js): no app start-up here, nothing written but the job
    const { openWorkspace } = await import("../../app/workspace.js");
    const data = await openWorkspace({ modelId: m.id }); // only this model's file, not all of them
    const full = data.models.find((x) => x.id === m.id);
    if (!full) throw new Error(labels.notFound);
    const { buildJob } = await import("./job.js");
    const job = await buildJob(data, site, full, { mode, report: (t) => t && (pp.prep.text = t) });
    waiting = null;
    showJob(job);
  } catch (e) {
    if (e.name !== "NeedsPermission" && !/permission|not allowed|security/i.test(e.message)) {
      pp.prep.failed = e.message;
      return;
    }
    // reading the folders needs a click Chrome won't take here: a MyGrail tab prepares it and comes back
    pp.prep.elsewhere = true;
    chrome.runtime.sendMessage({ type: "prepare", site, modelId: m.id, mode });
  }
}

/** Picking a model from the list (by its row). */
export async function prepareRow(row) {
  const m = (await index()).models.find((x) => x.id === row.id);
  if (m) prepare(m, "new");
}

// the job prepared in a MyGrail tab shows up here
chrome.storage.onChanged.addListener(async (ch, area) => {
  if (area !== "local" || !waiting || ch[`job:${site}`]?.newValue?.modelId !== waiting) return;
  waiting = null;
  showJob(await loadJob(site));
});

/* ---------- a job: the card, the files, the steps ---------- */

let current = null; // the job (Files inside: kept raw)
let onNew = false;

const GROUPS = ["stl", "threeMf", "photos"];

/** What the job uploads: an update's changed / new / moved / removed files, or a new listing's files per group. */
function filesOf(job) {
  const u = job.update;
  const rows = [];
  if (job.mode === "update" && u && u.source !== "none") {
    for (const g of GROUPS) {
      const d = u.groups[g];
      if (!d) continue;
      for (const path of d.changed)
        rows.push({
          key: `c:${g}:${path}`,
          g,
          kind: "changed",
          name: path,
          sameSize: (d.sameSize || []).includes(path),
          ticked: !job.skip?.includes(path),
        });
      for (const name of d.added) rows.push({ key: `a:${g}:${name}`, g, kind: "added", name });
      for (const m of d.moved || [])
        rows.push({ key: `m:${g}:${m.name}`, g, kind: "moved", name: m.name, from: m.from, to: m.to });
      for (const name of d.removed) rows.push({ key: `r:${g}:${name}`, g, kind: "removed", name });
    }
    const same = GROUPS.reduce((n, g) => n + (u.groups[g]?.unchanged.length || 0), 0);
    return { update: true, source: u.source, same, warning: "", rows };
  }
  if (job.mode === "update") return { update: true, source: "none", same: 0, warning: u?.warning || "", rows };
  for (const g of GROUPS) {
    const list = job.files?.[g] || [];
    if (list.length)
      rows.push({ key: `n:${g}`, g, kind: "added", name: list.map((f) => f.name).join(", "), count: list.length });
  }
  return { update: false, source: "", same: 0, warning: "", rows };
}

const stepRow = (step, key) => ({
  key,
  id: step.id || key,
  label: step.label,
  lane: step.lane || (step.cmds.every((c) => c.cmd === "attach") ? "upload" : "form"),
  after: step.after || [],
  cmds: markRaw(step.cmds),
  busy: false,
  ran: false,
  ok: true,
  lines: [],
});

export function showJob(job, onNewPage = onNew) {
  if (!job) return start();
  current = job;
  onNew = onNewPage;
  const screens = [];
  for (const screen of stepsFor(site, job)) {
    // an update skips uploads with nothing to upload
    const steps = screen.steps.filter(
      (st) => job.mode !== "update" || !st.cmds.every((c) => c.cmd === "attach" && !(c.args.files || []).length),
    );
    if (!steps.length) continue;
    const rows = steps.map((st, i) => stepRow(st, `${screen.screen}:${i}`));
    for (const r of rows) r.after = r.after.filter((id) => rows.some((x) => x.id === id));
    screens.push({ key: screen.screen, name: screen.screen, busy: false, steps: rows });
  }
  pp.job = {
    title: job.title,
    modelId: job.modelId,
    thumb: thumbs.get(job.modelId) || "",
    mode: job.mode,
    lang: (job.lang || "").toUpperCase(),
    createdAt: job.createdAt,
    stale: job.staleFiles ? { added: job.staleFiles.added, removed: job.staleFiles.removed } : null,
    profileUrl: job.profileUrl || "",
    files: filesOf(job),
    screens,
    copies: {
      title: true,
      message: !!job.bbcode,
      description: !job.bbcode,
      tags: (job.tags || []).length > 0,
      summary: !!job.summary,
    },
    extra: (job.files?.extra || []).map((set, i) =>
      stepRow(
        {
          label: `${set.name} (${set.files.length})`,
          cmds: [{ cmd: "attach", args: { files: set.files, kind: "model", label: set.name } }],
        },
        `x${i}`,
      ),
    ),
    onNew: onNewPage,
  };
  pp.copied = "";
  pp.view = "job";
}

// Steps are safe to run again: files already attached in this tab, filled text, existing tags and chosen
// options are skipped (reload the site's page to start over).
export async function runStep(step) {
  step.lines = [];
  let ok = true;
  await busy(step, "busy", async () => {
    for (const c of step.cmds) {
      const r = await send(c.cmd, c.args);
      ok &&= r.ok;
      step.lines.push({ key: step.lines.length, ok: r.ok, detail: r.detail });
    }
  });
  Object.assign(step, { ran: true, ok });
  return ok;
}

// lanes run in parallel, each one step at a time: uploads (slow, no typing) next to the form steps
// (typing needs the focus). A step can pick its lane (`lane`) and wait for other steps (`after`).
export async function runScreen(screen) {
  const done = new Map();
  const waits = new Map();
  for (const r of screen.steps) {
    let open;
    waits.set(r.id, new Promise((res) => (open = res)));
    done.set(r.id, open);
  }
  const lane = async (list) => {
    for (const r of list) {
      await Promise.all(r.after.map((id) => waits.get(id)));
      try {
        await runStep(r);
      } finally {
        done.get(r.id)();
      }
    }
  };
  const lanes = [...new Set(screen.steps.map((r) => r.lane))];
  await busy(screen, "busy", () => Promise.all(lanes.map((name) => lane(screen.steps.filter((r) => r.lane === name)))));
}

/** Untick / tick a changed file: it leaves / rejoins the uploads. */
export async function toggleSkip(path, skip) {
  const job = current;
  job.skip = job.skip || [];
  if (skip) job.skip.push(path);
  else job.skip = job.skip.filter((p) => p !== path);
  // rebuild the uploads from the full job (kept aside the first time)
  job.allFiles = job.allFiles || job.files;
  const { applyPlan } = await import("./job.js");
  const files = { ...job.allFiles, extra: job.allFiles.extra.map((x) => ({ ...x, files: [...x.files] })) };
  for (const g of GROUPS) files[g] = [...job.allFiles[g]];
  applyPlan(files, job.update, new Set(job.skip));
  job.files = files;
  showJob(job);
}

/* ---------- copying instead ---------- */

async function copyRich(html, text) {
  try {
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob([text], { type: "text/plain" }),
      }),
    ]);
    return true;
  } catch {
    return false;
  }
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** what: title | message | description | tags | summary. pp.copied: the one copied, or "blocked". */
export async function copy(what) {
  const j = current;
  const ok =
    what === "description"
      ? await copyRich(j.html, j.text)
      : await copyText(
          { title: j.title, message: j.bbcode, tags: (j.tags || []).join(", "), summary: j.summary }[what],
        );
  pp.copied = ok ? what : "blocked";
}

export async function endJob() {
  await clearJob(site); // its files too
  tell("endJob");
}

/* ---------- after your click on the site's button ---------- */

// the site got the files: record them with the result page/main.js saved for your click on Publish / Update
window.addEventListener("message", (e) => e.source === parent && e.data?.cmd === "submitted" && submitted(e.data.key));
async function submitted(key) {
  // the site's own scripts can post to this frame too: only the noted click's key (page/main.js) is written
  if (key !== `submit:${site}`) return;
  const r = (await chrome.storage.local.get(key))[key];
  if (r && current?.manifest)
    await chrome.storage.local.set({ [key]: { ...r, files: { ...current.manifest, at: r.at } } });
  if (r) pp.submitted = { text: "" };
}

/** Recorded when the site leaves the form; a site that saved and stays can be confirmed here. */
export async function confirmSubmitted() {
  const r = await send("confirmSubmit", { byHand: true });
  if (r?.ok) pp.submitted = null;
  else if (pp.submitted) pp.submitted.text = r?.detail || "";
}
