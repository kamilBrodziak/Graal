// The helper panel inside Printables / MakerWorld / the forum. It knows which page it's on:
// - edit page: finds the model, prepares the update (only new / changed files) and fills the form
// - new page: the job prepared by Publish, or a list of the models not on this site yet to pick from
// - any other page (opened from the "MG" launcher): your models on this site with Edit buttons, and on the
//   forum topic "Find my posts" to link posts to models
// It never presses the site's Publish / Update / Wyślij button; page/main.js records your click on it.
import { loadJob, clearJob } from "../../core/data/store.js";
import { SITES, stepsFor } from "./sites.js";
import { pageInfo, modelForPage, editUrl, matchPosts } from "../models/published.js";

const params = new URLSearchParams(location.search);
const site = params.get("site");
const href = params.get("href") || "";
const info = href ? pageInfo(site, href) : { kind: "other" };
const parentOrigin = location.ancestorOrigins?.[0] || "*";
const $main = document.getElementById("main");
document.getElementById("site").textContent = SITES[site]?.name || site;

let seq = 0;
const pending = new Map();

function send(cmd, args) {
  const id = ++seq;
  // photos go one by one and wait for each preview, so attaching can take minutes
  const timeout = cmd === "attach" ? 10 * 60000 : 30000;
  return new Promise((resolve) => {
    pending.set(id, resolve);
    parent.postMessage({ modelMaker: true, id, cmd, args }, parentOrigin);
    setTimeout(
      () =>
        pending.has(id) && (pending.delete(id), resolve({ ok: false, detail: "No answer from the page (reload it?)" })),
      timeout,
    );
  });
}

window.addEventListener("message", (e) => {
  if (e.source !== parent || !e.data?.modelMaker) return;
  const r = pending.get(e.data.id);
  if (r) {
    pending.delete(e.data.id);
    r(e.data.result);
  }
});

document.getElementById("close").onclick = () => parent.postMessage({ modelMaker: true, cmd: "close" }, parentOrigin);
let minimized = false;
document.getElementById("min").onclick = () => {
  minimized = !minimized;
  parent.postMessage({ modelMaker: true, cmd: "resize", args: { minimized } }, parentOrigin);
};

function el(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  for (const k of kids.flat()) if (k != null) e.append(k);
  return e;
}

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

// Steps are safe to run again: files already attached in this tab, filled text, existing tags and chosen
// options are skipped (reload the site's page to start over).
async function runStep(step, resEl, btn) {
  btn.disabled = true;
  resEl.replaceChildren(el("div", { className: "muted", textContent: "Working…" }));
  let allOk = true;
  const out = [];
  for (const c of step.cmds) {
    const r = await send(c.cmd, c.args);
    allOk &&= r.ok;
    out.push(el("div", { className: r.ok ? "ok" : "bad", textContent: `${r.ok ? "✓" : "✗"} ${r.detail}` }));
    resEl.replaceChildren(...out);
  }
  btn.disabled = false;
  btn.textContent = allOk ? "Again" : "Retry";
  return allOk;
}

/* ---------- what to show on this page ---------- */

const index = async () => (await chrome.storage.local.get("modelIndex")).modelIndex || { models: [] };
const flagOf = async () => (await chrome.storage.local.get(`job:${site}`))[`job:${site}`];
const onSite = (m) => !!m.published?.[site]?.url;
const nav = (url) => parent.postMessage({ modelMaker: true, cmd: "navigate", args: { url } }, parentOrigin);

function modelRow(m, action) {
  return el(
    "div",
    { className: "mrow" },
    m.thumb ? el("img", { src: m.thumb, alt: "" }) : el("span", { className: "noimg" }),
    el("span", { className: "mt", textContent: m.title || m.id, title: m.title }),
    action,
  );
}

async function main() {
  const idx = await index();
  const flag = await flagOf();
  const job = flag ? await loadJob(site) : null;
  if (!idx.models.length && !job) {
    $main.replaceChildren(
      el("p", {
        className: "muted",
        textContent: "Open MyGrail once (toolbar icon) so this panel knows your models.",
      }),
    );
    return;
  }
  if (info.kind === "edit") {
    const m = modelForPage(idx.models, site, info);
    if (job && job.mode === "update" && (!m || job.modelId === m.id)) return renderJob(job);
    if (m) return prepare(m, "update");
    return renderList(
      idx,
      "This edit page isn't linked to one of your models yet. Run ↻ Sync in MyGrail to pick up links, or open the model from here:",
    );
  }
  if (info.kind === "new") {
    if (job && job.mode !== "update") return renderJob(job, true);
    return renderPick(idx);
  }
  return renderList(idx);
}

/** A list of models not on this site yet; picking one prepares its job. */
function renderPick(idx) {
  const left = idx.models.filter(
    (m) => !onSite(m) && (site !== "forum" || m.published?.printables || m.published?.makerworld),
  );
  $main.replaceChildren(
    el("p", {
      className: "muted",
      textContent:
        site === "forum"
          ? "Which model is this post about? (models on Printables or MakerWorld that have no forum post yet)"
          : `Which model are you publishing? (models not on ${SITES[site].name} yet)`,
    }),
    ...(left.length
      ? left.map((m) =>
          modelRow(m, el("button", { className: "b", textContent: "Use", onclick: () => prepare(m, "new") })),
        )
      : [el("p", { className: "muted", textContent: "None – every model is already here." })]),
  );
}

/** Your models on this site, with Edit buttons; on the forum topic also "Find my posts". */
function renderList(idx, note = "") {
  const mine = idx.models
    .filter(onSite)
    .sort((a, b) =>
      (b.published[site].updated || b.published[site].date || "").localeCompare(
        a.published[site].updated || a.published[site].date || "",
      ),
    );
  const parts = [];
  if (note) parts.push(el("p", { className: "muted", textContent: note }));
  if (site === "forum") parts.push(...forumTools(idx));
  parts.push(el("h2", {}, `Your models on ${SITES[site].name} (${mine.length})`));
  for (const m of mine) {
    const url = site === "forum" ? m.published.forum.url : editUrlOf(m);
    parts.push(
      modelRow(
        m,
        url
          ? el("button", {
              className: "b ghost",
              textContent: site === "forum" ? "Post" : "Edit",
              title: url,
              onclick: () => nav(url),
            })
          : null,
      ),
    );
  }
  if (!mine.length)
    parts.push(
      el("p", { className: "muted", textContent: "None linked yet. ↻ Sync in MyGrail links published models." }),
    );
  $main.replaceChildren(...parts);
}

const editUrlOf = (m) => editUrl(site, { published: { [site]: m.published[site] } });

/* ---------- forum: link posts on this page to models ---------- */

function forumTools(idx) {
  const res = el("div", { className: "res" });
  const topic = (href.match(/[?&]t=(\d+)/) || [])[1];
  const ours = !idx.forumTopic || !topic || topic === idx.forumTopic;
  const btn = el("button", {
    className: "b",
    textContent: "Find my posts on this page",
    disabled: !ours,
    title: ours
      ? "Looks for posts linking to your models' Printables / MakerWorld pages and links them to the models"
      : "Only on your topic (Settings › Publish pages › Forum)",
    onclick: async () => {
      btn.disabled = true;
      const r = await send("scanPosts");
      btn.disabled = false;
      if (!r.ok) return res.replaceChildren(el("div", { className: "bad", textContent: `✗ ${r.detail}` }));
      const found = matchPosts(idx, r.posts || []);
      for (const f of found)
        await chrome.storage.local.set({
          [`result:forum:${f.model.id}:${f.kind}`]: {
            modelId: f.model.id,
            site: "forum",
            mode: f.kind === "post" ? "found" : "foundUpdate",
            id: f.post.id,
            url: f.post.url,
            date: f.post.time,
            at: new Date().toISOString(),
          },
        });
      res.replaceChildren(
        el("div", {
          className: found.length ? "ok" : "muted",
          textContent: `${r.posts.length} posts here, ${found.length} about your models${found.length ? " – saved to the models (MyGrail applies it when open)" : ""}.`,
        }),
        ...found.map((f) =>
          el("div", {
            textContent: `• ${f.model.title}: ${f.kind === "post" ? "its post" : "update post"} ${f.post.id}${f.post.time ? ` (${f.post.time.slice(0, 10)})` : ""}`,
          }),
        ),
      );
    },
  });
  return [
    el("h2", {}, "Forum posts"),
    el("p", {
      className: "muted",
      textContent: ours ? "Scans the posts on this page (one page of the topic at a time)." : "This isn't your topic.",
    }),
    btn,
    res,
  ];
}

/* ---------- preparing a job here (or in a MyGrail tab when the folders need a click) ---------- */

let waiting = null; // the model this panel is preparing (a job prepared in another tab is ignored)
async function prepare(m, mode) {
  waiting = m.id;
  const status = el("p", {
    className: "muted",
    textContent: `Preparing ${mode === "update" ? "the update of" : ""} ${m.title}…`,
  });
  $main.replaceChildren(modelRow(m, null), status);
  try {
    // the config folder read-only (app/workspace.js): no app start-up here, nothing written but the job
    const { openWorkspace } = await import("../../app/workspace.js");
    const data = await openWorkspace({ modelId: m.id }); // only this model's file, not all of them
    const full = data.models.find((x) => x.id === m.id);
    if (!full) throw new Error("Model not found – open MyGrail and ↻ Sync");
    const { buildJob } = await import("./job.js");
    const job = await buildJob(data, site, full, { mode, report: (t) => t && (status.textContent = t) });
    waiting = null;
    renderJob(job);
  } catch (e) {
    if (e.name !== "NeedsPermission" && !/permission|not allowed|security/i.test(e.message)) {
      status.textContent = `Couldn't prepare it: ${e.message}`;
      status.className = "bad";
      return;
    }
    // reading the folders needs a click Chrome won't take here: a MyGrail tab prepares it and comes back
    status.textContent = "Preparing it in a MyGrail tab (allow folder access there if asked)…";
    chrome.runtime.sendMessage({ type: "prepare", site, modelId: m.id, mode });
  }
}
// the job prepared in a MyGrail tab shows up here
chrome.storage.onChanged.addListener(async (ch, area) => {
  if (area !== "local" || !waiting || ch[`job:${site}`]?.newValue?.modelId !== waiting) return;
  waiting = null;
  renderJob(await loadJob(site));
});

/* ---------- a job: the steps ---------- */

// the site got the files: record them with the result page/main.js saved for your click on Publish / Update
let currentJob = null;
window.addEventListener("message", async (e) => {
  if (e.source !== parent || e.data?.cmd !== "submitted") return;
  // the site's own scripts can post to this frame too: only the noted click's key (page/main.js) is written
  const key = `submit:${site}`;
  if (e.data.key !== key) return;
  const r = (await chrome.storage.local.get(key))[key];
  if (r && currentJob?.manifest)
    await chrome.storage.local.set({ [key]: { ...r, files: { ...currentJob.manifest, at: r.at } } });
  if (r) showSubmitted();
});

/** After your click on the site's button: recorded when the site leaves the form; a site that stays can be confirmed. */
function showSubmitted() {
  document.getElementById("submitted")?.remove();
  const res = el("span", { className: "small" });
  const box = el(
    "div",
    { className: "note", id: "submitted" },
    el("div", {
      textContent:
        "Recorded once the site leaves this form. If it saved and stays here, confirm it; if it showed an error, fix it and click its button again.",
    }),
    el("button", {
      className: "b",
      textContent: "It's saved – record it",
      onclick: async () => {
        const r = await send("confirmSubmit", { byHand: true });
        res.textContent = r?.detail || "";
        if (r?.ok) box.remove();
      },
    }),
    " ",
    res,
  );
  $main.prepend(box);
}

/** What an update uploads and what to do by hand on the site. Changed files can be unticked (e.g. only re-exported). */
function updateBox(job) {
  const u = job.update;
  if (job.mode !== "update" || !u) return null;
  if (u.source === "none")
    return el(
      "div",
      { className: "note" },
      el("strong", { textContent: "Update" }),
      el("div", { textContent: u.warning || "Every file is offered." }),
    );
  const G = [
    ["stl", "STL"],
    ["threeMf", "3MF"],
    ["photos", "Photos"],
  ];
  const kids = [el("strong", { textContent: "Update" })];
  const same = G.reduce((n, [g]) => n + (u.groups[g]?.unchanged.length || 0), 0);
  kids.push(
    el("div", {
      textContent: `${same} files unchanged – not uploaded again. ${u.source === "hash" ? "(compared by content)" : "(compared with the site's list by date, name and folder)"}`,
    }),
  );
  for (const [g, label] of G) {
    const d = u.groups[g];
    if (!d) continue;
    for (const path of d.changed) {
      const sameSize = (d.sameSize || []).includes(path);
      const box = el("input", {
        type: "checkbox",
        checked: !job.skip?.includes(path),
        onchange: () => toggleSkip(job, path, !box.checked),
      });
      kids.push(
        el(
          "label",
          {
            className: "chg",
            title: sameSize
              ? "Newer than on the site, but exactly the same size: maybe only re-exported. Untick to keep the site's file."
              : "",
          },
          box,
          ` ${label} changed: ${path}${sameSize ? " (same size – maybe only re-exported)" : ""} – delete the old one on the site`,
        ),
      );
    }
    if (d.added.length) kids.push(el("div", { textContent: `${label} new: ${d.added.join(", ")}` }));
    for (const m of d.moved || [])
      kids.push(
        el("div", {
          textContent: `${label}: move ${m.name} on the site from ${m.from || "(top)"} to the folder ${m.to || "(top)"}`,
        }),
      );
    if (d.removed.length)
      kids.push(
        el("div", { textContent: `${label} not in your folder – remove on the site: ${d.removed.join(", ")}` }),
      );
  }
  return el("div", { className: "note" }, ...kids);
}

/** Untick / tick a changed file: it leaves / rejoins the uploads. */
async function toggleSkip(job, path, skip) {
  job.skip = job.skip || [];
  if (skip) job.skip.push(path);
  else job.skip = job.skip.filter((p) => p !== path);
  // rebuild the uploads from the full job (kept aside the first time)
  job.allFiles = job.allFiles || job.files;
  const { applyPlan } = await import("./job.js");
  const files = { ...job.allFiles, extra: job.allFiles.extra.map((x) => ({ ...x, files: [...x.files] })) };
  for (const g of ["stl", "threeMf", "photos"]) files[g] = [...job.allFiles[g]];
  applyPlan(files, job.update, new Set(job.skip));
  job.files = files;
  renderJob(job);
}

function renderJob(job, onNewPage = false) {
  if (!job) return main();
  currentJob = job;
  const frag = [];
  frag.push(
    el("p", { className: "title", textContent: job.title }),
    el("p", {
      className: "muted",
      textContent: `${job.mode === "update" ? "Update" : "New"} · ${job.lang?.toUpperCase() || ""} · prepared ${new Date(job.createdAt).toLocaleString()}`,
    }),
  );
  if (job.staleFiles)
    frag.push(
      el(
        "div",
        { className: "note bad" },
        el("strong", { textContent: "Files changed since the text was written" }),
        el("div", {
          textContent: `${[job.staleFiles.added.length && `New: ${job.staleFiles.added.join(", ")}`, job.staleFiles.removed.length && `Gone: ${job.staleFiles.removed.join(", ")}`].filter(Boolean).join(". ")}. Open the model in MyGrail, click "Re-read files" and prepare it again, or the description names the old files.`,
        }),
      ),
    );
  const box = updateBox(job);
  if (box) frag.push(box);
  if (job.profileUrl)
    frag.push(
      el(
        "p",
        {},
        el("button", {
          className: "b ghost",
          textContent: "Open the 3MF profile page",
          title: "MakerWorld edits the 3MF on its own page",
          onclick: () => nav(job.profileUrl),
        }),
      ),
    );

  for (const screen of stepsFor(site, job)) {
    // an update skips uploads with nothing to upload
    const steps = screen.steps.filter(
      (st) => job.mode !== "update" || !st.cmds.every((c) => c.cmd === "attach" && !(c.args.files || []).length),
    );
    if (!steps.length) continue;
    const runAll = el("button", { className: "b ghost", textContent: "Fill all" });
    frag.push(el("h2", {}, screen.screen, runAll));
    const runners = [];
    for (const step of steps) {
      const btn = el("button", { className: "b", textContent: "Fill" });
      const res = el("div", { className: "res" });
      const run = () => runStep(step, res, btn);
      btn.onclick = run;
      runners.push({
        id: step.id,
        run,
        after: (step.after || []).filter((id) => steps.some((x) => x.id === id)),
        lane: step.lane || (step.cmds.every((c) => c.cmd === "attach") ? "upload" : "form"),
      });
      frag.push(
        el(
          "div",
          { className: "step" },
          el("div", { className: "row" }, el("span", { className: "label", textContent: step.label }), btn),
          res,
        ),
      );
    }
    // lanes run in parallel, each one step at a time: uploads (slow, no typing) next to the form steps
    // (typing needs the focus). A step can pick its lane (`lane`) and wait for other steps (`after`).
    runAll.onclick = async () => {
      runAll.disabled = true;
      const done = new Map();
      const waits = new Map();
      for (const r of runners) {
        let open;
        waits.set(r.id, new Promise((res) => (open = res)));
        done.set(r.id, open);
      }
      const lane = async (list) => {
        for (const r of list) {
          await Promise.all(r.after.map((id) => waits.get(id)));
          try {
            await r.run();
          } finally {
            done.get(r.id)();
          }
        }
      };
      const lanes = [...new Set(runners.map((r) => r.lane))];
      await Promise.all(lanes.map((name) => lane(runners.filter((r) => r.lane === name))));
      runAll.disabled = false;
    };
  }

  const status = el("span", { className: "muted" });
  const flashStatus = (ok, what) =>
    (status.textContent = ok ? `${what} copied` : "Clipboard blocked – use the copy buttons in the MyGrail tab");
  frag.push(
    el("h2", {}, "Copy instead"),
    el(
      "div",
      { className: "copies" },
      el("button", {
        className: "b ghost",
        textContent: "Title",
        onclick: async () => flashStatus(await copyText(job.title), "Title"),
      }),
      job.bbcode
        ? el("button", {
            className: "b ghost",
            textContent: "Message",
            onclick: async () => flashStatus(await copyText(job.bbcode), "Message"),
          })
        : el("button", {
            className: "b ghost",
            textContent: "Description",
            onclick: async () => flashStatus(await copyRich(job.html, job.text), "Description"),
          }),
      (job.tags || []).length
        ? el("button", {
            className: "b ghost",
            textContent: "Tags",
            onclick: async () => flashStatus(await copyText(job.tags.join(", ")), "Tags"),
          })
        : null,
      job.summary
        ? el("button", {
            className: "b ghost",
            textContent: "Summary",
            onclick: async () => flashStatus(await copyText(job.summary), "Summary"),
          })
        : null,
    ),
    status,
  );
  if ((job.files?.extra || []).length) {
    frag.push(el("h2", {}, "Extra file sets"));
    for (const set of job.files.extra) {
      const btn = el("button", { className: "b", textContent: "Attach" });
      const res = el("div", { className: "res" });
      btn.onclick = () =>
        runStep({ cmds: [{ cmd: "attach", args: { files: set.files, kind: "model", label: set.name } }] }, res, btn);
      frag.push(
        el(
          "div",
          { className: "step" },
          el(
            "div",
            { className: "row" },
            el("span", { className: "label", textContent: `${set.name} (${set.files.length})` }),
            btn,
          ),
          res,
        ),
      );
    }
  }
  frag.push(
    el("div", {
      className: "note",
      textContent: `MyGrail never presses the site's ${site === "forum" ? "Wyślij" : "Publish / Update"} button. Check every field, then click it yourself – MyGrail then records the date${site === "makerworld" ? "" : " and the address"} for this model. If a step can't find its field, fill it by hand or use the copy buttons.`,
    }),
    el(
      "p",
      {},
      onNewPage
        ? el("button", {
            className: "b ghost",
            textContent: "Another model",
            onclick: async () => renderPick(await index()),
          })
        : null,
      " ",
      el("button", {
        className: "b ghost",
        textContent: "End this job",
        title: "Forget this prepared job",
        onclick: async () => {
          await clearJob(site); // its files too
          parent.postMessage({ modelMaker: true, cmd: "endJob" }, parentOrigin);
        },
      }),
    ),
  );
  $main.replaceChildren(...frag);
}

main().catch((e) => $main.replaceChildren(el("p", { className: "bad", textContent: `Couldn't load: ${e.message}` })));
