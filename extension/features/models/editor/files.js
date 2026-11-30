// Model editor · Files: the model's folder, its STL / 3MF / photos, what's on each site, photos.
// A part of the editor (../editor.js open()): the editor's shared state and functions come in `page`;
// what changes while it's open (page.lang, page.dirty…) is read from there each time.
import { h, clear, toast, debounce, checkbox, select, fmtDate } from "../../../core/ui/dom.js";
import { state, modelDir, setModelDir, modelsRootIsConfig, setThumb, thumbUrl } from "../../../app/state.js";
import { matchFolder } from "../../../core/text.js";
import {
  scanFolder,
  suggestMain,
  analyze,
  photoFiles,
  orderPhotos,
  thumbnailOf,
  filesSignature,
  filesChanges,
} from "../files.js";
import { listEntries } from "../../../core/data/store.js";
import { SITES } from "../../publish/sites.js";
import { photoThumb } from "./helpers.js";

export function filesPart(page) {
  const { model } = page;
  const changed = (...a) => page.changed(...a);
  const generateFeatures = (...a) => page.generateFeatures(...a);
  const persistQuiet = (...a) => page.persistQuiet(...a);
  const rerender = (...a) => page.rerender(...a);

  function filesCard() {
    const body = h("div");
    const f = model.files;
    const where = f.folderRef ? "own folder" : state.modelsRoot ? `in ${state.modelsRoot.name}` : "";
    const card = h("div.card", h("div.head", h("h2.grow", "Files"), h("span.muted.small", where)), body);
    const progress = h("span.muted.small");
    const results = h("div");

    const runAnalysis = async () => {
      if (!f.folder) return;
      try {
        const dir = await modelDir(f);
        const r = await analyze(dir, f, (p) => (progress.textContent = p));
        f.stlNames = r.stlNames;
        // overwrite a number only if it's empty or still what we measured last time (keeps hand edits)
        const prev = f.auto || {};
        const next = {
          bedX: r.bed?.[0],
          bedY: r.bed?.[1],
          parts: r.parts || "",
          plates: r.plates || "",
          printSettings: r.printSettings,
          // the sliced 3MFs' weight, else the estimate from the meshes ("≈", stats.filamentEstimated)
          filament: r.filamentGrams || r.filamentEstimate || "",
        };
        for (const [k, v] of Object.entries(next)) {
          if (v === undefined || v === null || v === "") continue;
          const cur = model.stats[k];
          if (!cur || cur === String(prev[k] ?? "")) model.stats[k] = String(v);
        }
        if (model.stats.filament === String(next.filament)) {
          if (!r.filamentGrams && r.filamentEstimate) model.stats.filamentEstimated = true;
          else delete model.stats.filamentEstimated;
        }
        f.auto = Object.fromEntries(
          Object.entries(next).map(([k, v]) => [k, v === undefined || v === null ? "" : String(v)]),
        );
        f.analysis = {
          bed: r.bed,
          diagonal: r.diagonal,
          biggest: r.biggest,
          rotated: r.rotated || [],
          printer: r.printer,
          warnings: r.warnings,
          at: new Date().toISOString(),
          // the files as they were read: an editor opened later notices what changed (checkChanged)
          sig: await filesSignature(dir, f),
        };
        if (!(model.features || []).length && r.stlNames.length) generateFeatures();
        changed();
        rerender();
      } catch (e) {
        toast(`Couldn't read files: ${e.message}`, "error");
      }
    };

    // once per editor: files added, changed or removed in the folder since the last read are read again by
    // themselves (names in the description, parts, plates, filament); hand-typed numbers stay
    const checkChanged = async () => {
      if (page.filesChecked || !f.folder || !f.analysis) return;
      page.filesChecked = true;
      let ch;
      try {
        ch = filesChanges(f.analysis.sig || null, await filesSignature(await modelDir(f), f), f.stlNames || []);
      } catch {
        return; // the folder needs a click to allow access: "Re-read files" does it
      }
      if (!ch.any) return;
      const what = [
        ch.added.length && `${ch.added.length} new`,
        ch.changed.length && `${ch.changed.length} changed`,
        ch.removed.length && `${ch.removed.length} removed`,
      ].filter(Boolean);
      toast(`This model's files changed since they were read (${what.join(", ")}): reading them again`);
      await runAnalysis();
    };

    (async () => {
      let rootDirs = [];
      const notes = [];
      if (state.modelsRoot) {
        try {
          if (await modelsRootIsConfig())
            notes.push(
              h(
                "div.warnbox",
                "The models folder in Settings is the MyGrail config folder. Set it to the folder that holds your model folders (e.g. D:\\3dPrints), or pick this model's folder with Browse…",
              ),
            );
          else {
            // e.g. D:\3dPrints\_MyGrail inside D:\3dPrints: not a model folder
            const cfg = state.configHandle && (await state.modelsRoot.resolve(state.configHandle));
            rootDirs = (await listEntries(state.modelsRoot)).dirs
              .map((d) => d.name)
              .filter((n) => !(cfg?.length === 1 && cfg[0] === n));
          }
        } catch (e) {
          notes.push(h("div.warnbox", `Can't read the models folder: ${e.message}`));
        }
      }
      const resetFiles = () => {
        f.photosDir = f.stlDir = "";
        f.threeMf = [];
        f.extraSets = [];
        f.photoOrder = [];
        f.photoExcluded = [];
      };
      // no folder yet: take the one in the models folder that matches the game, when it's unambiguous
      let autoPicked = "";
      if (!f.folder && model.game && rootDirs.length) {
        autoPicked =
          matchFolder([model.game, model.bggId && state.bgg.items[model.bggId]?.name].filter(Boolean), rootDirs) || "";
        if (autoPicked) {
          f.folder = autoPicked;
          delete f.folderRef;
          resetFiles();
        }
      }
      const OWN = "\u0000own";
      const opts = [
        { value: "", label: rootDirs.length ? "— choose model folder —" : "— use Browse… —" },
        ...rootDirs.map((d) => ({ value: d, label: d })),
      ];
      if (f.folderRef) opts.push({ value: OWN, label: `${f.folder} (own folder)` });
      else if (f.folder && !rootDirs.includes(f.folder)) opts.push({ value: f.folder, label: f.folder });
      const folderSel = select(opts, f.folderRef ? OWN : f.folder, async (v) => {
        if (v === OWN) return;
        f.folder = v;
        delete f.folderRef;
        resetFiles();
        await fillScan(true);
        changed();
        rerender();
      });
      const browse = h(
        "button",
        {
          title: "Any folder on your computer. Folders inside the models folder are saved as a relative path.",
          onclick: async () => {
            try {
              const d = await showDirectoryPicker({
                id: "mg-model",
                ...(state.modelsRoot ? { startIn: state.modelsRoot } : {}),
              });
              await setModelDir(f, d);
              resetFiles();
              await fillScan(true);
              changed();
              rerender();
            } catch (e) {
              if (e.name !== "AbortError") toast(e.message, "error");
            }
          },
        },
        "Browse…",
      );
      const scanBox = h("div");
      clear(
        body,
        ...notes,
        h(
          "div.row",
          { dataset: { key: "folder" } },
          h("label.field.grow", h("span", "Model folder"), h("div.row", folderSel, browse)),
        ),
        scanBox,
        h("div.row", h("button", { onclick: runAnalysis }, "Re-read files"), progress),
        results,
      );

      async function fillScan(autoPick) {
        clear(scanBox);
        if (!f.folder) return;
        let scan;
        try {
          scan = await scanFolder(await modelDir(f));
        } catch (e) {
          if (e.name === "NeedsPermission") {
            const allow = async () => {
              try {
                await modelDir(f, true);
                rerender();
              } catch (err) {
                toast(err.message, "error");
              }
            };
            clear(
              scanBox,
              h("div.warnbox.row", h("span.grow", e.message), h("button", { onclick: allow }, "Allow access")),
            );
          } else clear(scanBox, h("div.warnbox", `Can't open ${f.folder}: ${e.message}`));
          return;
        }
        if (autoPick) Object.assign(f, suggestMain(scan));
        const dirOpts = (key) => [
          { value: "", label: "— none —" },
          ...scan.dirs.map((d) => ({
            value: d.name,
            label: `${d.name} (${d.images} img, ${d.models} models)${d.sell ? " – sell, excluded" : ""}`,
            disabled: d.sell,
          })),
        ];
        const tmfChecks = (arr, onChange) =>
          h(
            "div.row.wrap",
            scan.threeMf.length
              ? scan.threeMf.map((x) =>
                  x.sell
                    ? h("span.badge", { title: "Files with 'sell' in the name are never uploaded" }, `${x.name} (sell)`)
                    : checkbox(
                        arr.includes(x.name),
                        (on) => (on ? arr.push(x.name) : arr.splice(arr.indexOf(x.name), 1), onChange()),
                        x.name,
                      ),
                )
              : h("span.muted", "no 3MF files in this folder"),
          );
        const sets = h("div");
        const drawSets = () =>
          clear(
            sets,
            (f.extraSets || []).map((s, i) =>
              h(
                "div.card",
                { style: { background: "var(--soft)" } },
                h(
                  "div.row",
                  h("input.grow", {
                    value: s.name,
                    placeholder: "e.g. Version 1.0",
                    oninput: (e) => ((s.name = e.target.value), changed()),
                  }),
                  h(
                    "button.icon.danger",
                    { title: "Remove", onclick: () => (f.extraSets.splice(i, 1), drawSets(), changed()) },
                    "×",
                  ),
                ),
                h(
                  "div.grid2",
                  h(
                    "label.field",
                    h("span", "Photos (optional)"),
                    select(dirOpts(), s.photosDir || "", (v) => ((s.photosDir = v), changed())),
                  ),
                  h(
                    "label.field",
                    h("span", "STL (optional)"),
                    select(dirOpts(), s.stlDir || "", (v) => ((s.stlDir = v), changed())),
                  ),
                ),
                h(
                  "div.field",
                  h("span.small.muted", "3MF (optional)"),
                  tmfChecks((s.threeMf = s.threeMf || []), changed),
                ),
              ),
            ),
          );
        drawSets();
        clear(
          scanBox,
          h("h3", "Main version"),
          h(
            "div.grid2",
            h(
              "label.field",
              h("span", "Photos folder"),
              select(dirOpts(), f.photosDir, (v) => ((f.photosDir = v), (f.photoOrder = []), changed(), rerender())),
            ),
            h(
              "label.field",
              h("span", "STL folder"),
              select(dirOpts(), f.stlDir, (v) => ((f.stlDir = v), changed(), runAnalysis())),
            ),
          ),
          h(
            "div.field",
            h("span.small.muted", "3MF"),
            tmfChecks(f.threeMf, () => (changed(), runAnalysis())),
          ),
          h("h3", "Other file sets"),
          h(
            "p.hint",
            "Extra versions (e.g. Version 1.0, an alternative 3MF). Any combination of photos, STL and 3MF; the panel offers them as separate uploads.",
          ),
          sets,
          h(
            "button",
            {
              onclick: () => (
                (f.extraSets = f.extraSets || []).push({ name: "", photosDir: "", stlDir: "", threeMf: [] }),
                drawSets(),
                changed()
              ),
            },
            "+ Add file set",
          ),
        );
        if (autoPick) await runAnalysis();
      }
      if (autoPicked) {
        toast(`Model folder "${autoPicked}" picked to match the game. Choose another one if it's wrong.`);
        changed();
        await fillScan(true);
      } else await fillScan(false);
      await checkChanged();
    })();

    const a = f.analysis;
    if (a) {
      results.append(
        h(
          "p.small.muted",
          `Read ${fmtDate(a.at)}: ${(f.stlNames || []).length} model files`,
          a.bed ? ` · biggest part ${a.biggest} → min. bed ${a.bed[0]} × ${a.bed[1]} mm` : "",
          a.diagonal && a.bed && a.diagonal < a.bed[0]
            ? ` (fits diagonally on a ${a.diagonal} × ${a.diagonal} mm bed)`
            : "",
          a.rotated?.length ? ` · measured as rotated on the 3MF plate: ${a.rotated.join(", ")}` : "",
          a.printer ? ` · 3MF printer: ${a.printer}` : "",
        ),
      );
      if (a.warnings?.length)
        results.append(
          h(
            "div.warnbox",
            h("strong", "File check:"),
            h(
              "ul",
              a.warnings.map((w) => h("li", w)),
            ),
          ),
        );
    }
    return card;
  }

  /* which files each site has: an update uploads only new and changed ones */
  function siteFilesCard() {
    const body = h("div");
    const sites = ["printables", "makerworld"].filter((x) => model.published?.[x]?.url);
    const card = h(
      "div.card",
      h("div.head", h("h2.grow", "Files on the sites"), h("span.muted.small", "what an update uploads")),
      h(
        "p.hint",
        "An update uploads only new and changed files. After you publish or update through the panel, MyGrail remembers each file's content, so the next comparison is exact. Before that, it compares with the site's file list: a file newer than the site's upload of it has changed (the same size doesn't prove it's unchanged – moving a hole keeps an STL's size), and names and folders give new, removed and moved files.",
      ),
      body,
    );
    if (!sites.length) {
      clear(body, h("p.small.muted", "Not on Printables or MakerWorld yet."));
      return card;
    }
    const G = [
      ["stl", "STL"],
      ["threeMf", "3MF"],
      ["photos", "Photos"],
    ];
    const check = async (btn) => {
      btn.disabled = true;
      btn.textContent = "Reading files…";
      try {
        const { previewUpdate } = await import("../../publish/job.js");
        const parts = [];
        for (const site of sites) {
          const name = SITES[site].name;
          const { plan, manifest } = await previewUpdate(state, site, model);
          const had = model.published[site].files;
          const lines = [];
          if (plan.source === "none") lines.push(plan.warning);
          else
            for (const [g, label] of G) {
              const d = plan.groups[g];
              if (!d) continue;
              if (d.changed.length)
                lines.push(
                  `${label} changed (re-uploaded, replace on ${name}): ${d.changed.map((p) => ((d.sameSize || []).includes(p) ? `${p} (same size – maybe only re-exported)` : p)).join(", ")}`,
                );
              if (d.added.length) lines.push(`${label} new: ${d.added.join(", ")}`);
              for (const m of d.moved || [])
                lines.push(`${label}: move ${m.name} from ${m.from || "(top)"} to ${m.to || "(top)"} on ${name}`);
              if (d.removed.length) lines.push(`${label} only on ${name} (remove there): ${d.removed.join(", ")}`);
            }
          parts.push(
            h(
              "div.sitefiles",
              h(
                "div.row",
                h("strong.grow", name),
                h(
                  "span.small.muted",
                  plan.source === "hash"
                    ? `exact (recorded ${fmtDate(had.at)})`
                    : plan.source === "site"
                      ? "from the site's file list"
                      : "",
                ),
                h(
                  "button",
                  {
                    title: `The files on ${name} are exactly the ones in the folder now: from now on updates compare by content`,
                    onclick: () => {
                      model.published[site].files = { ...manifest, at: new Date().toISOString() };
                      persistQuiet();
                      toast(`Recorded the current files as on ${name}`);
                      check(btn);
                    },
                  },
                  `Mark as on ${name}`,
                ),
              ),
              lines.length
                ? h(
                    "ul.small",
                    lines.map((l) => h("li", l)),
                  )
                : h("p.small.muted", "Same files as the folder – an update uploads nothing."),
            ),
          );
        }
        clear(body, ...parts, h("button", { onclick: (e) => check(e.target) }, "Check again"));
      } catch (e) {
        btn.disabled = false;
        btn.textContent = "Compare with the sites";
        toast(e.message, "error");
      }
    };
    const btn = h("button", { onclick: () => check(btn) }, "Compare with the sites");
    clear(body, btn);
    return card;
  }

  /* photos */
  function photosCard() {
    const grid = h("div.photos");
    const card = h(
      "div.card",
      h(
        "div.head",
        h("h2.grow", "Photos"),
        h(
          "span.muted.small",
          "Drag to reorder · first photo is the cover · click ✕ to leave a photo out · MakerWorld takes the first 16",
        ),
      ),
      grid,
    );
    const f = model.files;
    if (!f.folder || !f.photosDir) {
      clear(grid, h("p.muted", "Choose a photos folder above."));
      return card;
    }
    (async () => {
      let files;
      try {
        files = await photoFiles(await modelDir(f), f.photosDir);
      } catch (e) {
        return clear(grid, h("p.muted", e.message));
      }
      if (!files.length) return clear(grid, h("p.muted", "No photos in this folder."));
      let list = orderPhotos(files, f.photoOrder, f.photoExcluded);
      let dragFrom = null;
      const draw = () => {
        let n = 0;
        clear(
          grid,
          list.map((p, i) => {
            const num = p.excluded ? null : ++n;
            const tile = h(
              "div.photo",
              { class: p.excluded ? "excluded" : "", draggable: true, title: p.name },
              num && h("span.n", String(num)),
              num && num <= 16 && h("span.mw", "MW"),
              h(
                "button",
                {
                  onclick: (e) => {
                    e.stopPropagation();
                    p.excluded = !p.excluded;
                    f.photoExcluded = list.filter((x) => x.excluded).map((x) => x.name);
                    draw();
                    changed();
                    updateThumb();
                  },
                },
                p.excluded ? "+" : "✕",
              ),
            );
            photoThumb(p, `${f.folderRef || f.folder}/${f.photosDir}`).then(
              (u) => (tile.style.backgroundImage = `url("${u}")`),
            );
            tile.addEventListener("dragstart", () => (dragFrom = i));
            tile.addEventListener("dragover", (e) => (e.preventDefault(), tile.classList.add("drag-over")));
            tile.addEventListener("dragleave", () => tile.classList.remove("drag-over"));
            tile.addEventListener("drop", (e) => {
              e.preventDefault();
              if (dragFrom === null || dragFrom === i) return;
              const [moved] = list.splice(dragFrom, 1);
              list.splice(i, 0, moved);
              dragFrom = null;
              f.photoOrder = list.map((x) => x.name);
              draw();
              changed();
              updateThumb();
            });
            return tile;
          }),
        );
      };
      const updateThumb = debounce(async () => {
        const first = list.find((p) => !p.excluded);
        if (!first) return;
        try {
          await setThumb(model.id, await thumbnailOf(await first.handle.getFile()));
          model.files.coverPhoto = first.name;
        } catch (e) {
          console.warn(e);
        }
      }, 800);
      draw();
      const first = list.find((p) => !p.excluded);
      if (first && (model.files.coverPhoto !== first.name || !(await thumbUrl(model.id)))) updateThumb();
    })();
    return card;
  }

  /* stats + template variables */
  return { filesCard, siteFilesCard, photosCard };
}
