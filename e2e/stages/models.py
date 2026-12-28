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
    auto_title = page.locator("g-model-basics input.gen").input_value()
    def tab(name):
        page.locator("g-model-rail .vtabs button", has_text=name).first.click()
        page.wait_for_timeout(250)

    def publish_to(site):
        """The model page's Publish menu: the site's entry (Publish to / Update on)."""
        page.locator("g-model-page .publish button.primary").click()
        page.locator("g-model-page .publish .menu button", has_text=site).first.click()

    # expansions (Basics): "+ Add" searches the picked game's expansions; picking one ticks it, then a description
    exps = page.locator("g-model-basics g-model-expansions").first
    exps.locator(".addm button.add").click()
    exps.locator(".menu input[type=text]").fill("exp")
    page.wait_for_timeout(300)
    exp_suggestions = exps.locator(".menu .it:not(.all)").all_inner_texts()
    exps.locator(".menu .it:not(.all)").first.click()
    page.wait_for_timeout(400)
    exps.locator(".ex g-tr-field input").last.fill("holders for the new buildings")
    page.wait_for_timeout(400)
    auto_title_exp = page.locator("g-model-basics input.gen").input_value()
    page.locator("label.switch", has_text="Custom title").click()
    page.wait_for_timeout(300)
    page.locator("g-model-basics input[placeholder^='e.g. Puerto Rico Special Edition Insert']").fill(f"{folder.name} Special Edition Insert / Organizer With A Rather Long Title")
    page.wait_for_timeout(400)
    # the folder matching the game is picked automatically (the sandbox models folder has it)
    tab("Files")
    page.wait_for_timeout(6000)  # scan + analysis
    auto_folder = page.locator("g-model-files select").first.input_value()
    if auto_folder != folder.name:
        page.locator("g-model-files select").first.select_option(folder.name)
        page.wait_for_timeout(6000)
    tab("Numbers")
    page.fill("input[placeholder='e.g. 663']", "663")
    page.wait_for_timeout(1500)
    # the sidebar's status line (<g-save-status>, core/data/autosave.js): the edit saved by itself
    save_line = page.locator("g-save-status > span, g-save-status span[title]").first.get_attribute("title")
    assert save_line.startswith("Saved "), f"status line after an edit: {save_line!r}"
    page.screenshot(path=str(out / "03-editor.png"), full_page=True)
    preview = page.inner_text(".pv")
    stats = page.locator("g-model-numbers input").evaluate_all("els => els.map(e => e.value)")
    (out / "preview.txt").write_text(preview, encoding="utf-8")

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
    page.click("text=Minor update (1.1)")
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
