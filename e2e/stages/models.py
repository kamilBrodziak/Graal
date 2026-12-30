"""a new model: the game from the collection, its title, expansions, files, numbers; saved by itself; Find a setting; the preview."""
import json

from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = []


def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    ctx, page, sw, out, base, folder, import_id = T.ctx, T.page, T.sw, T.out, T.base, T.folder, T.import_id
    # new model
    page.goto(base + "#/model/new")
    page.wait_for_timeout(500)
    # game first: typing a later word suggests the BGG game, Enter picks it, the title is generated
    game = page.locator("g-model-basics .gamebox input").first
    game.fill(folder.name.split()[-1])
    page.wait_for_timeout(300)
    suggestions = page.locator(".suggest .sg").all_inner_texts()
    # pick with the mouse, moving over the rows first (hover used to rebuild the list and lose the click)
    page.locator(".suggest .sg").first.hover()
    page.mouse.move(5, 5)
    page.locator(".suggest .sg").first.hover()
    page.locator(".suggest .sg").first.click()
    page.wait_for_timeout(500)
    game_after_pick = page.locator("g-model-basics .gamebox input").first.input_value()
    auto_title = page.locator("g-model-basics textarea.title").input_value()
    def tab(name):
        page.locator("g-model-rail .vtabs button", has_text=name).first.click()
        page.wait_for_timeout(250)

    def publish_to(site):
        """The model page's Publish menu: the site's entry (Publish to / Update on)."""
        page.locator("g-model-page .publish button.primary").click()
        page.locator("g-model-page .publish .menu button", has_text=site).first.click()

    # expansions (Basics): "+ Add" searches the picked game's expansions; picking one makes it a chip, its note is in it
    holds = page.locator("g-model-basics g-model-holds")
    holds.locator("button.add").click()
    holds.locator(".menu input[type=text]").first.fill("exp")
    page.wait_for_timeout(300)
    exp_suggestions = holds.locator(".menu .found .it").all_inner_texts()
    holds.locator(".menu .found .it").first.click()
    page.wait_for_timeout(400)
    page.keyboard.press("Escape")
    chip = holds.locator("button.holds:not(.off)").last
    chip.click()
    holds.locator("g-tr-field input:visible").fill("holders for the new buildings")
    page.wait_for_timeout(400)
    page.keyboard.press("Escape")
    assert "with a note" in chip.inner_text(), chip.inner_text()
    title = page.locator("g-model-basics textarea.title")
    auto_title_exp = title.input_value()
    # left out of the model (the title follows), put back
    now = lambda: page.evaluate("async () => { const m = (await import('/features/models/model-data.js')).mp.model; return JSON.parse(JSON.stringify(m)); }")
    chip.click()
    holds.locator("button.it:visible", has_text="Leave out of this model").click()
    page.wait_for_timeout(300)
    assert title.input_value() != auto_title_exp and not any(now()["expansions"].values()), title.input_value()
    holds.locator("button.holds.off").last.click()
    holds.locator("button.it:visible", has_text="Put in this model").click()
    page.wait_for_timeout(300)
    assert title.input_value() == auto_title_exp, title.input_value()
    # an upgrade of your own, beside them; off the game's list again
    holds.locator("button.add").click()
    holds.locator(".menu input[type=text]:visible").fill("Fancy coins")
    holds.locator("button.it:visible", has_text='"Fancy coins" as an upgrade').click()
    page.wait_for_timeout(300)
    page.keyboard.press("Escape")
    assert now()["upgrades"] == {"Fancy coins": True}, now().get("upgrades")
    holds.locator("button.holds", has_text="Fancy coins").click()
    holds.locator("button.it.danger:visible").click()
    page.wait_for_timeout(300)
    assert not now()["upgrades"] and holds.locator("button.holds", has_text="Fancy coins").count() == 0
    # the title: ALL IN from its menu; typed over it's yours, emptied it's the generated one again
    def title_menu(item):
        page.locator("g-model-basics .titlemenu button.icon").click()
        page.locator("g-model-basics .titlemenu .menu button", has_text=item).click()
        page.wait_for_timeout(300)
    title_menu("Say ALL IN")
    assert "ALL IN" in title.input_value(), title.input_value()
    title_menu("ALL IN in the title")
    title.fill("Mine")
    assert now()["customTitle"] is True
    title.fill("")
    page.keyboard.press("Tab")
    page.wait_for_timeout(300)
    assert now()["customTitle"] is False and title.input_value() == auto_title_exp, title.input_value()
    # a long one: a letter at a time, the caret stays; MakerWorld's shorter one shows under it, and can be yours
    title.click()
    page.keyboard.press("Control+a")
    page.keyboard.type(f"{folder.name} Special Edition Insert / Organizer With A Rather Long Title", delay=5)
    page.wait_for_timeout(300)
    assert title.input_value().endswith("Special Edition Insert / Organizer With A Rather Long Title"), title.input_value()
    mw = page.locator("g-model-basics input.mwtitle")
    short = mw.input_value()
    assert 0 < len(short) <= 50, short
    mw.fill("My short one")
    mw.press("Tab")
    page.wait_for_timeout(200)
    assert now()["titleMakerWorld"] == "My short one"
    mw.fill("")
    mw.press("Tab")
    page.wait_for_timeout(200)
    assert mw.input_value() == short and not now().get("titleMakerWorld"), mw.input_value()
    # tags at the end of Basics: yours added, one made by itself taken off and put back from ⋯
    tags = page.locator("g-model-tags")
    names = lambda: [t.split("×")[0].strip() for t in tags.locator(".chip").all_inner_texts()]
    made = names()
    tags.locator("input.tagin").fill("Colonists, ships")
    page.keyboard.press("Enter")
    page.wait_for_timeout(200)
    assert set(names()) == {*made, "colonists", "ships"} and now()["tags"]["extra"] == ["colonists", "ships"], names()
    assert tags.locator("g-menu-button button").count() == 0, "⋯ with nothing to put back"
    tags.locator(".chip button").nth(1).click()
    page.wait_for_timeout(200)
    assert now()["tags"]["removed"] == [made[1]] and made[1] not in names(), names()
    tags.locator("g-menu-button button.icon").click()
    tags.locator("g-menu-button .menu button", has_text=made[1]).click()
    page.wait_for_timeout(200)
    assert made[1] in names() and now()["tags"]["removed"] == [], names()
    # the private note: from the page's ⋯, under the name on every tab, gone when emptied
    note = page.locator("g-model-page .note textarea")
    def ask_note():
        page.locator("g-model-page .mhd .more button.icon").click()
        page.locator("g-model-page .mhd .more .menu button", has_text="Add a note").click()
    assert note.count() == 0
    ask_note()
    page.wait_for_timeout(200)
    page.keyboard.type("Thinner lid", delay=10)
    page.keyboard.press("Enter")
    page.keyboard.type("next time", delay=10)
    assert now()["privateNotes"] == "Thinner lid\nnext time", now().get("privateNotes")
    tab("Files")
    assert note.is_visible()
    tab("Basics")
    page.wait_for_timeout(200)
    page.screenshot(path=str(out / "03a-basics.png"), full_page=True)
    note.fill("")
    page.keyboard.press("Tab")
    page.wait_for_timeout(200)
    assert note.count() == 0, "an empty note stays shown"
    assert [t.strip() for t in page.locator("g-model-rail .vtabs button").all_inner_texts()] == ["Basics", "Files & numbers", "Description", "Statistics"]
    strip = page.locator("g-model-strip .strip")
    assert strip.locator(".site").count() == 3 and "not published" in strip.inner_text() and strip.locator(".totals").count() == 0, strip.inner_text()
    # the folder matching the game is picked automatically (the sandbox models folder has it)
    tab("Files")
    page.wait_for_timeout(6000)  # scan + analysis
    auto_folder = page.locator("g-model-files select").first.input_value()
    if auto_folder != folder.name:
        page.locator("g-model-files select").first.select_option(folder.name)
        page.wait_for_timeout(6000)
    # another version: its own header and pickers, taken off again
    files = page.locator("g-model-files")
    files.locator("button.addset").click()
    assert files.locator(".version").count() == 2
    page.keyboard.type("Version 1.0")
    files.locator("button.pick3mf").last.click()
    files.locator(".menu input:not([disabled])").last.check()
    page.keyboard.press("Escape")
    page.wait_for_timeout(300)
    second = page.evaluate("async () => (await import('/features/models/model-data.js')).mp.model.files.extraSets[0]")
    assert second["name"] == "Version 1.0" and len(second["threeMf"]) == 1, second
    page.screenshot(path=str(out / "03-files.png"), full_page=True)
    files.locator(".version button.x").click()
    # a figure you typed: what the files say stays beside it
    parts = page.locator("g-model-numbers .tile", has_text="Printed parts")
    read_parts = parts.locator("input").input_value()
    parts.locator("input").fill("99")
    parts.locator("button.usefiles").click()
    assert parts.locator("input").input_value() == read_parts
    page.locator("g-model-numbers .weight input").fill("663")
    page.wait_for_timeout(1500)
    # the sidebar's status line (<g-save-status>, core/data/autosave.js): the edit saved by itself
    save_line = page.locator("g-save-status > span, g-save-status span[title]").first.get_attribute("title")
    assert save_line.startswith("Saved "), f"status line after an edit: {save_line!r}"
    page.screenshot(path=str(out / "03-editor.png"), full_page=True)
    preview = page.inner_text(".pv")
    stats = page.locator("g-model-numbers input").evaluate_all("els => els.map(e => e.value)")
    (out / "preview.txt").write_text(preview, encoding="utf-8")

    # a 3MF printing with supports while the description says none: said on Files & numbers, put right by a click
    sup = """async (on) => {
        const { mp } = await import('/features/models/model-data.js');
        mp.model.files.analysis.supports = on ? { on: true, all: true, names: [] } : { on: false, all: false, names: [] };
        const now = { ...mp.model.inputs };
        if (!on) for (const k of ['supportsNeeded', 'instructions_noSupports']) { delete mp.model.inputs[k]; delete mp.model.i18n?.pl?.inputs?.[k]; }
        return now;
    }"""
    assert page.locator("g-model-files .supports").count() == 0
    page.evaluate(sup, True)
    page.locator("g-model-files .supports button").click()
    page.locator("g-model-files .supports").wait_for(state="detached", timeout=3000)
    put = page.evaluate(sup, False)
    assert put.get("supportsNeeded") == "needed" and put.get("instructions_noSupports") is False, put

    # features + update + tags interactions
    # setting search: finds an item on another tab, switches there and highlights it
    find = page.locator(".find input")
    find.fill("sleeves")
    page.wait_for_timeout(300)
    find_results = page.locator(".suggest .sg").all_inner_texts()
    find.press("Enter")
    page.wait_for_timeout(150)
    find_tab = page.locator("g-model-rail .vtabs button.on").inner_text()
    find_flash = page.locator(".flash").count()
    tab("Description")
    # ---- a section is its text, filled in: what's typed goes where it belongs ----
    now = lambda: page.evaluate("async () => { const m = (await import('/features/models/model-data.js')).mp.model; return JSON.parse(JSON.stringify({ inputs: m.inputs || {}, features: m.features, sections: m.sections || {} })); }")
    section = lambda sid: page.locator(f"g-model-section[data-sid='{sid}']")
    # at the end of a line of the section's text
    def caret(sid, words):
        section(sid).locator(".surface li, .surface h3", has_text=words).last.click()
        page.keyboard.press("End" if words else "Control+End")
    assert section("glance").locator("g-template-editor .tvar", has_text="663").count() == 1, "the filament's pill doesn't show its value"
    # a value in a line
    caret("glance", "Lid lift:")
    for _ in range(4):
        page.keyboard.press("Backspace")
    page.keyboard.type("3 mm", delay=15)
    assert now()["inputs"].get("lidLift") == "3 mm", now()["inputs"]
    assert "Lid lift: 3 mm" in page.inner_text(".pv").replace("\n", " "), page.inner_text(".pv")
    # a new line under the last one: your own; the text isn't drawn again under the caret
    caret("notes", "")
    page.keyboard.press("Enter")
    page.keyboard.type("Mind the lids", delay=15)
    got = now()
    assert got["inputs"].get("notes_custom") == ["Mind the lids"], got["inputs"]
    assert "text" not in got["sections"].get("notes", {}), "a line of your own made the section the model's own"
    # a feature: its text, then a new one
    first = got["features"][0]["title"]
    caret("features", first)
    page.keyboard.type(" – keeps it all", delay=15)
    page.keyboard.press("Enter")
    page.keyboard.type("Spare box", delay=15)
    got = now()
    assert got["features"][0]["text"] == "keeps it all" and any(f["title"] == "Spare box" for f in got["features"]), got["features"]
    assert "text" not in got["sections"].get("features", {}), got["sections"]
    # a template's line taken out, put back with + Line
    lines = section("supports").locator(".surface li")
    lines.filter(has_text="Vertical storage").click()
    page.keyboard.press("Home")
    page.keyboard.press("Shift+End")
    page.keyboard.press("Backspace")
    page.keyboard.press("Backspace")
    page.wait_for_timeout(200)
    assert now()["inputs"].get("supports_vertical") is False, now()["inputs"]
    page.screenshot(path=str(out / "03b-description.png"), full_page=True)
    section("supports").locator("g-menu-button.putback button").first.click()
    section("supports").locator("g-menu-button.putback .menu button", has_text="Vertical storage").click()
    page.wait_for_timeout(200)
    assert now()["inputs"].get("supports_vertical") is True and lines.filter(has_text="Vertical storage").count() == 1
    # the template's words changed: this model's own; back to the template
    caret("closing", "") if section("closing").locator(".surface li, .surface h3").count() else section("closing").locator(".surface").click()
    page.keyboard.press("Control+End")
    page.keyboard.type(" Have fun!", delay=15)
    assert "Have fun!" in now()["sections"]["closing"].get("text", ""), now()["sections"]
    section("closing").locator("button.totemplate").click()
    section("closing").locator("g-confirm-bar button", has_text="Back to the template").click()
    page.wait_for_timeout(200)
    assert "text" not in now()["sections"]["closing"]
    # as it was, for the steps after this one
    page.evaluate("async () => { const m = (await import('/features/models/model-data.js')).mp.model; m.features.splice(m.features.findIndex((f) => f.title === 'Spare box'), 1); m.features[0].text = ''; delete m.inputs.notes_custom; delete m.inputs.lidLift; }")
    section("updates").locator("g-menu-button.newupdate button").first.click()
    section("updates").locator("g-menu-button.newupdate .menu button", has_text="Minor update (1.1)").click()
    section("updates").locator(".fields textarea").first.wait_for(timeout=5000)
    page.wait_for_timeout(300)
    page.locator("g-model-preview .itabs button", has_text="MakerWorld").click()
    page.wait_for_timeout(400)
    page.screenshot(path=str(out / "04-preview-mw.png"))
    page.wait_for_timeout(1500)  # autosave
    saved = page.evaluate("""async () => {
        const root = await navigator.storage.getDirectory();
        const d = await (await (await (await root.getDirectoryHandle('graal')).getDirectoryHandle('profiles')).getDirectoryHandle('Tester')).getDirectoryHandle('models');
        const out = [];
        for await (const [n, h] of d.entries()) out.push(JSON.parse(await (await h.getFile()).text()));
        return out;
    }""")
    (out / "saved-model.json").write_text(json.dumps(saved, indent=2), encoding="utf-8")
    here = locals()
    v.update({k: here[k] for k in ['suggestions', 'auto_title', 'exp_suggestions', 'auto_title_exp', 'auto_folder', 'find_results', 'find_tab', 'find_flash', 'game_after_pick', 'stats', 'saved', 'tab', 'publish_to']})
