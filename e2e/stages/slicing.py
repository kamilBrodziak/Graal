"""Slicing: the Models page's Slice and a model's, with a stand-in for the script and the slicer (what they write in the
Graal folder): exact grams by filament, a plate that couldn't be sliced (the error, Copy, tried again), a slicer that
isn't there; the preferred slicer in Settings."""
from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = ['models']

# plays Chrome's downloads and the script: takes each job Graal leaves, answers it with window.__sliced(plate)
STAND_IN = """() => {
  if (window.__runs) return;
  window.__runs = [];
  window.__slicers = { bambu: '02.09.02.65', orca: '2.5.5' };
  const d = chrome.downloads;
  window.__saved = 0;
  const graal = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('graal');
  // a script kept in the Graal folder has the id 8 (saveAs: you pick the folder, or another one: window.__elsewhere)
  d.download = async (o) => {
    const text = await (await fetch(o.url)).text();
    if (!o.saveAs) { window.__runs.push({ file: o.filename, text, jobs: [] }); return 7; }
    window.__saved++;
    if (!window.__elsewhere) { const w = await (await (await graal()).getFileHandle(o.filename, { create: true })).createWritable(); await w.write(text); await w.close(); }
    return 8;
  };
  d.search = async (q) => (q.filenameRegex ? [] : [{ id: q.id, state: 'complete', danger: 'safe', exists: true }]);
  d.removeFile = async (id) => { if (id === 8) await (await graal()).removeEntry('graal-slice.bat'); else window.__runs.at(-1).gone = true; };
  d.erase = async () => {};
  d.open = async (id) => {
    if (id === 8) window.__runs.push({ kept: true, text: await (await (await (await graal()).getFileHandle('graal-slice.bat')).getFile()).text(), jobs: [] });
    const run = window.__runs.at(-1);
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('graal');
    let job = run.text.match(/set "JOB=(\\w+)"/)?.[1];
    if (!job) for await (const k of (await root.getDirectoryHandle('slicing')).keys()) job = k;
    const dir = await (await root.getDirectoryHandle('slicing')).getDirectoryHandle(job);
    const write = async (name, x) => { const w = await (await dir.getFileHandle(name, { create: true })).createWritable(); await w.write(x); await w.close(); };
    (async () => {
      await write('ready.txt', ['GRAAL_ROOT=X:\\\\Graal', ...Object.entries(window.__slicers).map(([k, v]) => `${k}=${v}`), 'ready'].join('\\r\\n'));
      for (let i = 0; i < 6000; i++) {
        const names = [];
        for await (const n of dir.keys()) names.push(n);
        await write('alive.txt', String(i));
        if (names.includes('here')) await dir.removeEntry('here');
        if (names.includes('presets.go')) {
          await dir.removeEntry('presets.go');
          for (const [path, json] of Object.entries(window.__presets)) {
            const parts = `presets/BambuStudio/${path}`.split('/');
            let d = dir;
            for (const x of parts.slice(0, -1)) d = await d.getDirectoryHandle(x, { create: true });
            const w = await (await d.getFileHandle(parts.at(-1), { create: true })).createWritable();
            await w.write(JSON.stringify(json));
            await w.close();
          }
          await write('presets.txt', 'done');
        }
        for (const f of names.filter((x) => x.endsWith('.go') && x !== 'presets.go')) {
          const [n, slicer, plate, bed] = f.split('.');
          run.jobs.push({ slicer, plate: Number(plate), bed: Number(bed), size: (await (await dir.getFileHandle(`${n}.3mf`)).getFile()).size });
          await dir.removeEntry(f);
          (async () => {
          const r = await window.__sliced(Number(plate));
          if (r.info) {
            const { makeZip, pack } = await import('/core/zip.js');
            await write(`${n}.${plate}.sliced.3mf`, makeZip(new Map([['Metadata/slice_info.config', await pack(new TextEncoder().encode(r.info))]])));
          }
          await write(`${n}.${plate}.result.json`, JSON.stringify({ error_string: r.error || 'Success.' }));
          if (r.log) await write(`${n}.${plate}.log.txt`, r.log);
          await write(`${n}.${plate}.exit.txt`, `${r.exit}\\r\\n`);
          })();
        }
        if (names.includes('end')) return write('closed.txt', 'done');
        await new Promise((r) => setTimeout(r, 5));
      }
    })().catch((err) => console.error('stand-in', err));
  };
}"""
INFO = '`<config><plate><filament id="1" used_g="${a}"/><filament id="2" used_g="${b}"/></plate></config>`'


def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    page, out, base = T.page, T.out, T.base
    page.goto(base + "#/")
    # (off until it's turned on: Settings › Features)
    page.locator("g-models-page").wait_for(timeout=10000)
    page.wait_for_timeout(500)
    assert not page.locator("g-models-page g-slice-button").count() and not page.locator("g-models-page g-preset-button").count()
    page.goto(base + "#/settings/features")
    page.locator("g-switch-toggle.sw-slicing label.switch").click(timeout=10000)
    page.wait_for_timeout(500)
    page.goto(base + "#/")
    page.locator("g-models-page").wait_for(timeout=10000)
    find = "async () => { const m = (await import('/app/state.js')).state.models.find(m => m.files?.threeMf?.length); return structuredClone({ id: m.id, stats: m.stats, files: m.files, updated: m.updatedLocal }); }"
    was = page.evaluate(find)
    assert was["stats"].get("filament"), was["stats"]
    page.evaluate(STAND_IN)
    # (the weight it has was typed by an earlier stage: as if it was read)
    page.evaluate("async (id) => { const m = (await import('/app/state.js')).state.models.find((x) => x.id === id); m.files.auto = { ...m.files.auto, filament: m.stats.filament }; }", was["id"])

    # ---- the Models page: the first plate slices, the second doesn't ----
    page.evaluate(
        "() => { const info = (a, b) => " + INFO + """;
          window.__sliced = (plate) => (plate === 2 ? { exit: -52, error: 'Over the boundary of the bed', log: 'last words' }
            : plate ? { exit: 0, info: info(plate === 1 ? 200 : 1, plate === 1 ? 3 : 0) } : { exit: -52, error: 'Over the boundary' }); }"""
    )
    button = page.locator("g-models-page g-slice-button button")
    page.locator("g-models-page g-slice-button button.slice").wait_for(timeout=15000)
    assert button.inner_text().strip() == "Slice (1)", button.inner_text()
    button.click()
    # asked first: Cancel starts nothing; the script itself can be read there
    ask = page.locator("g-slice-dialog")
    ask.locator(".no").click(timeout=10000)
    page.wait_for_timeout(300)
    assert ask.count() == 0 and page.evaluate("() => window.__runs.length") == 0, "cancelled, but it started"
    button.click()
    ask.locator(".modal").wait_for(timeout=10000)
    page.screenshot(path=str(out / "slicing-ask.png"))
    ask.locator(".showcode").click()
    assert "graal-slice" in ask.locator("pre").inner_text()
    page.screenshot(path=str(out / "slicing-ask-code.png"))
    ask.locator(".once").click()
    page.locator("g-models-page g-slice-button button.slicing").wait_for(timeout=5000)
    errors = page.locator("g-models-page g-slice-errors .errors")
    errors.wait_for(timeout=45000)
    said = errors.inner_text()
    assert "Plate 2: Over the boundary of the bed" in said and "Bambu Studio" in said, said
    page.screenshot(path=str(out / "slicing-errors.png"))
    ran = page.evaluate("() => window.__runs")
    assert len(ran) == 1 and ran[0]["file"] == "graal-slice.bat" and ran[0].get("gone"), ran
    jobs = ran[0]["jobs"]
    # all the plates at once, then each on its own
    assert [j["plate"] for j in jobs][:3] == [0, 1, 2] and len(jobs) > 3 and all(j["slicer"] == "bambu" and j["size"] > 1000 for j in jobs), jobs
    m = page.evaluate(find)
    # partly sliced: still an estimate; "last modified" stays; not offered again until the file changes
    assert m["stats"].get("filamentEstimated") and int(m["stats"]["filament"]) > 203, m["stats"]
    assert m["updated"] == was["updated"], "slicing moved last modified"
    assert button.count() == 0, "a file that can't be sliced is offered again"
    left = page.evaluate("async () => { const g = await (await navigator.storage.getDirectory()).getDirectoryHandle('graal'); const n = []; for await (const k of g.keys()) n.push(k); return n; }")
    assert "slicing" not in left, left
    page.evaluate("() => { navigator.clipboard.writeText = async (t) => { window.__copied = t; }; }")
    errors.locator(".copy").click()
    page.wait_for_function("() => window.__copied")
    copied = page.evaluate("() => window.__copied")
    assert "Over the boundary of the bed" in copied and "last words" in copied, copied
    errors.locator(".closeerrors").click()
    page.wait_for_timeout(200)
    assert errors.count() == 0

    # ---- its page: the error stays there; tried again, all of it slices ----
    page.goto(base + f"#/model/{m['id']}")
    page.locator("g-model-rail .vtabs button", has_text="Files").click()
    numbers = page.locator("g-model-numbers")
    assert "Over the boundary of the bed" in numbers.locator("g-slice-errors .errors").inner_text(timeout=10000)
    assert numbers.locator(".tilde").count() == 1
    page.screenshot(path=str(out / "slicing-model-estimate.png"))
    page.evaluate("() => { const info = (a, b) => " + INFO + "; window.__sliced = () => ({ exit: 0, info: info(660.26, 3.04) }); }")
    numbers.locator("g-slice-button button.slice").click()
    # asked again after "Slice"; not any more after "don't ask again"
    ask.locator(".always").click(timeout=10000)
    numbers.locator("g-slice-button button.slicing").wait_for(timeout=5000)
    numbers.locator("g-slice-button button").wait_for(state="detached", timeout=45000)
    page.wait_for_timeout(1500)
    weight = numbers.locator(".weight input")
    assert weight.input_value() == "663" and numbers.locator(".tilde").count() == 0, weight.input_value()
    assert numbers.locator("g-slice-button button").count() == 0 and numbers.locator("g-slice-errors .errors").count() == 0
    # (by filament; the second one only when the file has two)
    assert "660 g" in deep_text(numbers), deep_text(numbers)
    page.screenshot(path=str(out / "slicing-model.png"))

    assert page.evaluate(find)["updated"] == was["updated"], "slicing on the model's page moved last modified"

    # ---- a weight you typed stays, the slicer's beside it ----
    weight.fill("700")
    page.wait_for_timeout(300)
    assert "Your files say 663 g" in deep_text(numbers), deep_text(numbers)
    numbers.locator("button.usefiles").click()
    page.wait_for_timeout(1500)
    assert weight.input_value() == "663"

    # ---- Slicing off: the buttons and settings go, filament is estimated; on: the slicer's again, nothing sliced ----
    def turn(on):
        page.goto(base + "#/settings/features")
        page.locator("g-switch-toggle.sw-slicing label.switch").click(timeout=10000)
        for _ in range(80):
            now = page.evaluate(find)
            if bool(now["stats"].get("filamentEstimated")) != on and now["files"]["analysis"].get("sliced") is on:
                return now
            page.wait_for_timeout(500)
        raise AssertionError(f"the numbers didn't follow the switch: {now['stats']} {now['files']['analysis'].get('sliced')}")
    ran = page.evaluate("() => window.__runs.length")
    on_before = page.evaluate(find)
    # (sliced before there was a switch: no estimate kept, so its files are read for one)
    page.evaluate("async (id) => { const m = (await import('/app/state.js')).state.models.find((x) => x.id === id); delete m.files.analysis.other; delete m.files.analysis.sliced; }", m["id"])
    off = turn(False)
    assert 500 < int(off["stats"]["filament"]) != 663 and off["files"]["sliced"] == on_before["files"]["sliced"], off["stats"]
    page.goto(base + "#/settings/materials")
    page.locator("g-filament-list").first.wait_for(timeout=10000)
    assert not page.locator("select.slicerpick, input.sliceask, input.slicekeep, g-preset-settings").count()
    page.goto(base + f"#/model/{m['id']}")
    page.locator("g-model-rail .vtabs button", has_text="Files").click()
    numbers.locator(".tilde").wait_for(timeout=10000)
    assert not numbers.locator("g-slice-button, g-slice-errors").count()
    page.goto(base + "#/")
    page.wait_for_timeout(300)
    again = turn(True)
    # and once more, now without reading
    assert turn(False)["stats"] == off["stats"]
    again = turn(True)
    assert again["stats"] == on_before["stats"] and again["updated"] == on_before["updated"], (again["stats"], on_before["stats"])
    assert page.evaluate("() => window.__runs.length") == ran
    page.goto(base + "#/")
    page.wait_for_timeout(1000)
    assert not page.locator("g-models-page g-slice-button button").count(), "offered again though nothing changed"

    # ---- no slicer installed: said, nothing changed ----
    page.goto(base + "#/")
    page.evaluate("async (id) => { const { state } = await import('/app/state.js'); delete state.models.find((x) => x.id === id).files.sliced; window.__slicers = {}; (await import('/features/slicing/slicing.js')).sl.rev++; }", m["id"])
    page.locator("g-models-page g-slice-button button.slice").click(timeout=10000)
    errors.wait_for(timeout=45000)
    assert "No slicer found" in errors.inner_text(), errors.inner_text()

    # ---- Graal not loaded again since it got the permission: said, nothing started ----
    page.evaluate("() => { window.__downloads = chrome.downloads; Object.defineProperty(chrome, 'downloads', { value: undefined, configurable: true, writable: true }); }")
    page.locator("g-models-page g-slice-button button.slice").click(timeout=10000)
    page.wait_for_timeout(300)
    assert "chrome://extensions" in errors.inner_text(), errors.inner_text()
    assert len(page.evaluate("() => window.__runs")) == 3
    page.evaluate("() => { chrome.downloads = window.__downloads; }")

    before_estimate = page.evaluate(find)["updated"]
    # ---- its estimate worked out the old way: again when it's opened, "last modified" stays ----
    page.evaluate("async (id) => { const m = (await import('/app/state.js')).state.models.find((x) => x.id === id); m.stats.filament = m.files.auto.filament = '10'; m.stats.filamentEstimated = true; delete m.files.analysis.estimate; }", m["id"])
    page.goto(base + f"#/model/{m['id']}")
    page.locator("g-model-rail .vtabs button", has_text="Files").click()
    for _ in range(40):
        if int(numbers.locator(".weight input").input_value()) > 500:
            break
        page.wait_for_timeout(500)
    page.wait_for_timeout(1500)
    again = page.evaluate(find)
    assert int(again["stats"]["filament"]) > 500 and again["stats"]["filamentEstimated"], again["stats"]
    assert again["updated"] == before_estimate, "a new estimate moved last modified"

    # ---- Settings: the one you prefer ----
    page.goto(base + "#/settings/materials")
    page.locator("select.slicerpick").select_option("orca")
    page.wait_for_timeout(300)
    assert page.evaluate("async () => (await import('/app/state.js')).state.settings.slicer") == "orca"
    page.locator("select.slicerpick").select_option("")
    assert not page.locator("input.sliceask").is_checked()
    page.locator("input.sliceask").check()
    page.wait_for_timeout(500)
    assert page.evaluate("async () => (await import('/app/state.js')).state.settings.sliceAsk") is True

    # ---- several models: more than one at a time while the computer has room; without Chrome saying so, half as many ----
    page.goto(base + "#/")
    many = """async ([id, known]) => {
      const { state } = await import('/app/state.js');
      const { sl, sliceModels } = await import('/features/slicing/slicing.js');
      const m = state.models.find((x) => x.id === id);
      const copies = [1, 2, 3].map((i) => { const c = structuredClone(m); c.id = `slice-copy-${i}`; delete c.files.sliced; return c; });
      state.models.push(...copies);
      state.settings.sliceAsk = false;
      window.__slicers = { bambu: '' };
      window.__sliced = async () => { await new Promise((r) => setTimeout(r, 14000)); return { exit: 0, info: '<filament id="1" used_g="5"/>' }; };
      const cpu = chrome.system.cpu;
      let t = 0;
      Object.defineProperty(chrome.system, 'cpu', { configurable: true, writable: true, value: known ? { getInfo: async () => ({ numOfProcessors: 24, processors: [{ usage: { idle: (t += 100) * 0.9, total: t } }] }) } : undefined });
      Object.defineProperty(chrome.system.memory, 'getInfo', { configurable: true, writable: true, value: async () => ({ availableCapacity: 16 * 2 ** 30 }) });
      Object.defineProperty(navigator, 'hardwareConcurrency', { configurable: true, value: 24 });
      let most = 0;
      const seen = setInterval(() => (most = Math.max(most, sl.now)), 100);
      await sliceModels(copies);
      clearInterval(seen);
      chrome.system.cpu = cpu;
      state.settings.sliceAsk = true;
      const grams = copies.map((c) => state.models.find((x) => x.id === c.id).files.sliced?.['Puerto Rico.3mf']?.grams?.[1]);
      for (const c of copies) { state.models.splice(state.models.findIndex((x) => x.id === c.id), 1); await state.store.trashModel(c.id); }
      return { most, grams, problem: sl.problem };
    }"""
    known, unknown = page.evaluate(many, [m["id"], True]), page.evaluate(many, [m["id"], False])
    assert known["most"] == 3 and known["grams"] == [5] * 3 and not known["problem"], known
    assert unknown["most"] == 2 and unknown["grams"] == [5] * 3, unknown

    # ---- the script kept in the Graal folder: saved the first time, then the same one, replaced when it's another ----
    page.goto(base + "#/settings/materials")
    page.locator("input.slicekeep").check()
    page.wait_for_timeout(400)
    page.goto(base + "#/")
    once = """async (id) => {
      const { state } = await import('/app/state.js');
      const { sl, withScript } = await import('/features/slicing/slicing.js');
      state.settings.sliceAsk = false;
      const m = state.models.find((x) => x.id === id);
      const ok = await withScript([m], async () => true);
      state.settings.sliceAsk = true;
      const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('graal');
      const file = await root.getFileHandle('graal-slice.bat').then(async (h) => (await h.getFile()).text(), () => null);
      const { slicingScript } = await chrome.storage.local.get('slicingScript');
      return { ok, problem: sl.problem, saved: window.__saved, kept: !!window.__runs.at(-1).kept, runs: window.__runs.length, file, slicingScript };
    }"""
    page.evaluate("async () => { window.__elsewhere = true; navigator.clipboard.writeText = async (t) => { window.__copied = t; }; await chrome.storage.local.set({ slicingFolder: 'X:\\\\Graal' }); }")
    wrong = page.evaluate(once, m["id"])
    assert not wrong["ok"] and "graal" in wrong["problem"] and wrong["file"] is None and not wrong["slicingScript"], wrong
    assert page.evaluate("() => window.__copied") == "X:\\Graal\\graal-slice.bat"
    page.evaluate("() => { window.__elsewhere = false; }")
    first = page.evaluate(once, m["id"])
    assert first["ok"] and first["kept"] and first["saved"] == 2 and "slice.bat" not in first["problem"] and "slicing" in first["file"], first
    again = page.evaluate(once, m["id"])
    assert again["ok"] and again["saved"] == 2 and again["runs"] == first["runs"] + 1 and again["file"] == first["file"], again
    page.evaluate("async () => { const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('graal'); const w = await (await root.getFileHandle('graal-slice.bat')).createWritable(); await w.write('an older one'); await w.close(); }")
    newer = page.evaluate(once, m["id"])
    assert newer["ok"] and newer["saved"] == 2 and newer["file"] == first["file"], newer
    # off again: it goes with the next run
    page.evaluate("async () => { const { state } = await import('/app/state.js'); state.settings.sliceKeep = false; (await import('/features/settings/settings-data.js')).persist(); }")
    off = page.evaluate(once, m["id"])
    assert off["ok"] and not off["kept"] and off["file"] is None and not off["slicingScript"], off

    # ---- a run cut off (Graal closed): what it left goes when the models open again ----
    page.evaluate("async () => { const g = await (await navigator.storage.getDirectory()).getDirectoryHandle('graal'); await (await g.getDirectoryHandle('slicing', { create: true })).getDirectoryHandle('sold', { create: true }); }")
    page.goto(base + "#/")
    page.reload()
    page.locator("g-models-page").wait_for(timeout=15000)
    page.wait_for_timeout(1500)
    left = page.evaluate("async () => { const g = await (await navigator.storage.getDirectory()).getDirectoryHandle('graal'); const n = []; for await (const k of g.keys()) n.push(k); return n; }")
    assert "slicing" not in left, left

    # put back as it was: later stages expect the numbers it came with
    page.evaluate(
        "async (was) => { const s = await import('/app/state.js'); const m = s.state.models.find((x) => x.id === was.id); Object.assign(m, { stats: was.stats, files: was.files }); await s.saveModel(m, { touch: false }); (await import('/app/reactive-state.js')).bumpData(); }",
        was,
    )
    page.wait_for_timeout(500)

    # as it's at first
    page.evaluate("async () => { const { rs } = await import('/app/reactive-state.js'); rs.settings.features = { ...rs.settings.features, slicing: false }; rs.settings.sliceAsk = true; (await import('/features/settings/settings-data.js')).persist(); }")
    page.wait_for_timeout(500)
