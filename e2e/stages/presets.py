"""Update presets on the Models page, with the stand-in for the script (stages/slicing.py): the presets read, what's
different in a 3MF shown and picked, the 3MF updated, its copy kept, sliced, the summary, Restore; Settings › Materials."""
from common import *  # noqa: F401,F403 (the stubs and helpers)
from stages.slicing import STAND_IN

NEEDS = ['models']

READ = """async (id) => {
  const s = await import('/app/state.js');
  const { openZip } = await import('/features/models/zip.js');
  const m = s.state.models.find((x) => x.id === id);
  const dir = await s.modelDir(m.files);
  const f = await (await dir.getFileHandle(m.files.threeMf[0])).getFile();
  const zip = await openZip(f);
  const p = JSON.parse(await zip.text('Metadata/project_settings.config'));
  const dirs = [];
  for await (const k of dir.keys()) dirs.push(k);
  const sum = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await f.arrayBuffer()))].join();
  return { p, sum, files: zip.names().length, dirs, title: m.title, updated: m.updatedLocal };
}"""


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
    find = "async () => { const m = (await import('/app/state.js')).state.models.find(m => m.files?.threeMf?.length); return structuredClone({ id: m.id, stats: m.stats, files: m.files }); }"
    was = page.evaluate(find)
    before = page.evaluate(READ, was["id"])
    p = before["p"]
    process, filament = p["print_settings_id"], p["filament_settings_id"][0]
    first = lambda x: x[0] if isinstance(x, list) else x
    page.evaluate(STAND_IN)
    presets = {
        "system/BBL/process/Standard.json": {"name": "Standard", "layer_height": "0.2", "sparse_infill_density": "77%"},
        f"user/1/process/{process}.json": {"name": process, "inherits": "Standard", "layer_height": "0.31"},
        "user/1/process/Other one.json": {"name": "Other one", "inherits": "Standard", "layer_height": "0.11"},
        "user/1/process/For P9.json": {"name": "For P9", "inherits": "Standard", "compatible_printers": ["P9"]},
        "system/BBL/machine/P8.json": {"name": "P8"},
        "system/BBL/machine/P7.json": {"name": "P7"},
        f"user/1/filament/{filament}.json": {"name": filament, "filament_cost": ["123"]},
        "user/1/filament/Yellow for P9.json": {"name": "Yellow for P9", "compatible_printers": ["P9"]},
        "user/1/filament/Yellow for P8.json": {"name": "Yellow for P8", "compatible_printers": ["P8"]},
        "user/1/filament/Yellow PETG.json": {"name": "Yellow PETG", "filament_cost": ["99"]},
    }
    page.evaluate(
        "(x) => { window.__slicers = { bambu: '' }; window.__presets = x; window.__sliced = () => ({ exit: 0, info: '<filament id=\"1\" used_g=\"512\"/>' }); }",
        presets,
    )
    page.locator("g-models-page g-preset-button button.presets").click(timeout=10000)
    ask = page.locator("g-slice-dialog")
    ask.locator(".modal").wait_for(timeout=10000)
    said = ask.locator(".modal").inner_text()
    assert "Read your slicers' presets?" in said and "copies your presets" in said, said
    ask.locator(".once").click()
    dialog = page.locator("g-preset-dialog")
    dialog.locator(".file").first.wait_for(timeout=45000)
    said = deep_text(dialog)
    # (its printer has no preset here)
    assert before["title"] in said and "Not in your slicer: " in said and p["printer_settings_id"] in said, said
    dialog.locator("button.more").click()
    changes = dialog.locator("g-preset-changes")
    said = deep_text(changes)
    assert "Layer height" in said and "0.31" in said and "77%" in said and "123" in said, said
    page.screenshot(path=str(out / "presets-preview.png"))
    # all unticked: nothing to update
    ticks = changes.locator("input.one")
    for i in range(ticks.count()):
        ticks.nth(i).uncheck()
    assert dialog.locator("button.go").is_disabled() and not dialog.locator("input.row").is_checked()
    for i in range(ticks.count()):
        ticks.nth(i).check()
    assert dialog.locator("button.go").is_enabled() and dialog.locator("input.row").is_checked()
    # the infill stays as it is
    changes.locator("tr", has_text="Sparse infill density").locator("input").uncheck()
    assert page.evaluate(READ, was["id"])["sum"] == before["sum"], "changed before Update"
    dialog.locator("button.go").click()
    # slicing is asked about too; cancelled: the preview stays, nothing changed
    ask.locator(".no").click(timeout=10000)
    page.wait_for_timeout(300)
    assert dialog.locator(".file").count() == 1 and page.evaluate(READ, was["id"])["sum"] == before["sum"]
    dialog.locator("button.go").click()
    ask.locator(".once").click(timeout=10000)
    summary = page.locator("g-preset-summary")
    summary.locator(".modal").wait_for(timeout=60000)
    said = deep_text(summary)
    page.get_by_text("Sliced: 1.").wait_for(timeout=5000)
    assert "512 g" in said and before["title"] in said and "3MFs updated with your presets: 1" in said, said
    summary.locator("button.more").click()
    page.wait_for_timeout(200)
    page.screenshot(path=str(out / "presets-summary.png"))
    now = page.evaluate(READ, was["id"])
    assert now["p"]["layer_height"] == "0.31" and first(now["p"]["filament_cost"]) == "123", (now["p"]["layer_height"], now["p"]["filament_cost"])
    assert now["p"]["sparse_infill_density"] == p["sparse_infill_density"], "the infill unticked changed"
    assert now["p"]["filament_colour"] == p["filament_colour"] and now["files"] == before["files"]
    assert "graal-backup" in now["dirs"], now["dirs"]
    assert now["updated"] == before["updated"], "updating moved last modified"

    # ---- put back: the same file as before, byte for byte ----
    summary.locator("button.restore").click()
    summary.get_by_text("Back as it was before the update.").wait_for(timeout=15000)
    back = page.evaluate(READ, was["id"])
    assert back["sum"] == before["sum"] and "graal-backup" not in back["dirs"], back["dirs"]
    summary.locator("button.done").click()

    # ---- Settings: another preset in its place, no copies ----
    page.goto(base + "#/settings/materials")
    box = page.locator("g-preset-settings")
    # (the presets read before are still there after a reload)
    page.reload()
    box.locator("select.pickprocess").select_option("Other one", timeout=15000)
    # another filament in one's place
    field = box.locator("g-preset-map tr", has_text=filament).locator("g-suggest-field input")
    field.click(timeout=10000)
    field.fill("yellow")
    # neither of the ones for other printers than the 3MF's
    names = box.locator("g-preset-map .sg strong")
    names.first.wait_for()
    assert names.all_inner_texts() == ["Yellow PETG"], names.all_inner_texts()
    box.locator("g-preset-map .sg", has_text="Yellow PETG").click()
    # a printer of its own: print settings for others aren't offered, and it says to pick some
    offered = box.locator("select.pickprocess option").all_inner_texts()
    assert "For P9" in offered, offered
    box.locator("select.pickprinter").select_option("P8")
    page.wait_for_timeout(300)
    assert "For P9" not in box.locator("select.pickprocess option").all_inner_texts()
    # with a printer picked: the filaments for it
    field.click()
    field.fill("yellow")
    page.wait_for_timeout(300)
    assert names.all_inner_texts() == ["Yellow for P8", "Yellow PETG"] or names.all_inner_texts() == ["Yellow PETG", "Yellow for P8"], names.all_inner_texts()
    box.locator("g-preset-map .sg", has_text="Yellow for P8").click()
    box.locator("select.pickprinter").select_option("P7")
    box.locator("g-preset-map .badge.other").wait_for(timeout=5000)
    page.screenshot(path=str(out / "presets-other-printer.png"), full_page=True)
    box.locator("select.pickprinter").select_option("")
    field.click()
    field.fill("yellow petg")
    box.locator("g-preset-map .sg", has_text="Yellow PETG").click()
    box.locator("input.presetbackup").uncheck()
    page.wait_for_timeout(500)
    page.screenshot(path=str(out / "presets-settings.png"), full_page=True)
    kept = page.evaluate("async () => { const { settings } = (await import('/app/state.js')).state; return structuredClone({ all: settings.presetAll, map: settings.presetMap, backup: settings.presetBackup }); }")
    assert kept["all"] == {"bambu/process": "Other one"} and list(kept["map"].values()) == ["Yellow PETG"] and kept["backup"] is False, kept
    page.goto(base + "#/")
    page.evaluate(STAND_IN)
    page.evaluate("(x) => { window.__slicers = { bambu: '' }; window.__presets = x; }", presets)
    page.locator("g-models-page g-preset-button button.presets").click(timeout=10000)
    ask.locator(".once").click(timeout=10000)
    dialog.locator(".file").first.wait_for(timeout=45000)
    assert f"{process} → Other one" in deep_text(dialog), deep_text(dialog)
    # without slicing: no script this time
    ran = page.evaluate("() => window.__runs.length")
    dialog.locator("input.thenslice").uncheck()
    dialog.locator("button.go").click()
    summary.locator(".modal").wait_for(timeout=30000)
    now = page.evaluate(READ, was["id"])
    assert now["p"]["print_settings_id"] == "Other one" and now["p"]["layer_height"] == "0.11" and now["p"]["filament_settings_id"][0] == "Yellow PETG" and now["p"]["filament_colour"] == p["filament_colour"] and "graal-backup" not in now["dirs"], now["dirs"]
    assert page.evaluate("() => window.__runs.length") == ran and summary.locator("button.restore").count() == 0
    summary.locator("button.done").click()

    # ---- Remove backups…: only Graal's copies, after asking ----
    page.evaluate("""async (id) => {
      const s = await import('/app/state.js');
      const dir = await s.modelDir(s.state.models.find((x) => x.id === id).files);
      const b = await dir.getDirectoryHandle('graal-backup', { create: true });
      for (const n of ['Puerto Rico.3mf', 'mine.txt']) { const w = await (await b.getFileHandle(n, { create: true })).createWritable(); await w.write('x'.repeat(200000)); await w.close(); }
    }""", was["id"])
    copies = """async (id) => {
      const s = await import('/app/state.js');
      const dir = await s.modelDir(s.state.models.find((x) => x.id === id).files);
      const n = [];
      const b = await dir.getDirectoryHandle('graal-backup').catch(() => null);
      if (b) for await (const k of b.keys()) n.push(k);
      return n.sort();
    }"""
    page.goto(base + "#/settings/materials")
    remove = box.locator("button.removebackups")
    remove.click(timeout=10000)
    confirm = page.locator("g-confirm-dialog")
    confirm.get_by_text("0.2 MB").wait_for(timeout=10000)
    page.keyboard.press("Escape")
    page.wait_for_timeout(300)
    assert page.evaluate(copies, was["id"]) == ["Puerto Rico.3mf", "mine.txt"], "removed without a yes"
    remove.click()
    confirm.get_by_text("0.2 MB").wait_for(timeout=10000)
    confirm.locator("button", has_text="Remove backups").click()
    page.get_by_text("3MF backups removed: 1.").wait_for(timeout=10000)
    assert page.evaluate(copies, was["id"]) == ["mine.txt"]
    assert page.evaluate(READ, was["id"])["sum"] == now["sum"], "the 3MF itself changed"
    page.evaluate("async (id) => { const s = await import('/app/state.js'); await (await s.modelDir(s.state.models.find((x) => x.id === id).files)).removeEntry('graal-backup', { recursive: true }); }", was["id"])
    page.goto(base + "#/")

    # ---- again: it's as its presets now, so it isn't listed or written ----
    page.locator("g-models-page g-preset-button button.presets").click(timeout=10000)
    ask.locator(".once").click(timeout=10000)
    dialog.locator(".same").wait_for(timeout=45000)
    assert dialog.locator(".file").count() == 0 and dialog.locator("button.go").count() == 0, deep_text(dialog)
    assert page.evaluate(READ, was["id"])["sum"] == now["sum"]
    dialog.locator("button.no").click()

    # put back as it was: later stages expect the 3MF and the numbers it came with
    page.evaluate(
        """async ([was, p]) => {
          const s = await import('/app/state.js');
          const { openZip, replaceIn } = await import('/features/models/zip.js');
          const m = s.state.models.find((x) => x.id === was.id);
          const h = await (await s.modelDir(m.files)).getFileHandle(m.files.threeMf[0]);
          const made = await replaceIn(await h.getFile(), 'Metadata/project_settings.config', new TextEncoder().encode(JSON.stringify(p, null, 4)));
          const w = await h.createWritable();
          await w.write(made);
          await w.close();
          Object.assign(m, { stats: was.stats, files: was.files });
          await s.saveModel(m, { touch: false });
          Object.assign(s.state.settings, { presetAll: {}, presetMap: {}, presetBackup: true });
          (await import('/features/settings/settings-data.js')).persist();
          (await import('/app/reactive-state.js')).bumpData();
        }""",
        [was, p],
    )
    page.wait_for_timeout(800)

    # as it's at first
    page.evaluate("async () => { const { rs } = await import('/app/reactive-state.js'); rs.settings.features = { ...rs.settings.features, slicing: false }; (await import('/features/settings/settings-data.js')).persist(); }")
    page.wait_for_timeout(500)
