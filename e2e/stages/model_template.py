"""the model template (a section template, moved from the old one when the app started): a section edited in the rich editor (text, a variable, undo, a site's own version, a heading, italics on a pill), the titles; a model's own text for a section, the template changing under it, the template's text again."""
import json

from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = ['forum']

CONFIG = """(await (await (await navigator.storage.getDirectory()).getDirectoryHandle('graal')).getDirectoryHandle('profiles')).getDirectoryHandle('Tester')"""
READ_TEMPLATE = """async () => {
    const c = await %s;
    const d = await (await c.getDirectoryHandle('templates')).getDirectoryHandle('sections');
    return JSON.parse(await (await (await d.getFileHandle('model.json')).getFile()).text());
}""" % CONFIG
READ_MODELS = """async () => {
    const d = await (await %s).getDirectoryHandle('models');
    const out = [];
    for await (const [n, h] of d.entries()) out.push(JSON.parse(await (await h.getFile()).text()));
    return out;
}""" % CONFIG

OLD_MODELS = """async () => {
    const d = await (await %s).getDirectoryHandle('models');
    for (const id of ['old-1', 'old-2']) {
        const w = await (await d.getFileHandle(`${id}.json`, { create: true })).createWritable();
        await w.write(JSON.stringify({ id, title: id, game: '', updatedLocal: '2026-01-02T03:04:05.000Z', features: [], tags: [], stats: {}, sections: {}, inputs: {}, published: {}, files: {} }));
        await w.close();
    }
}""" % CONFIG
OLD_MODELS_GONE = """async () => {
    const d = await (await %s).getDirectoryHandle('models');
    for (const id of ['old-1', 'old-2']) await d.removeEntry(`${id}.json`);
}""" % CONFIG

def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    page, out, base = T.page, T.out, T.base
    page.goto(base + "#/templates")
    page.wait_for_selector("g-templates-page .tile[data-tile='model']", timeout=10000)
    page.locator("g-templates-page .tile[data-tile='model']").click()
    page.wait_for_selector("g-section-template-page .rail .oi", timeout=10000)
    page.wait_for_selector("g-template-preview g-preview-box", timeout=10000)
    page.wait_for_timeout(500)
    saved = page.evaluate(READ_TEMPLATE)
    tpl = {"sections": len(saved["sections"]), "inputs": len(saved["inputs"])}
    assert tpl["sections"] > 3 and tpl["inputs"] > 3, f"the model template made from the old one: {tpl}"
    # the old shape is gone from the model (its settings are the template's inputs now)
    models = page.evaluate(READ_MODELS)
    tpl["modelShape"] = [sorted(k for k in ("templateVersion", "vars", "inputs") if k in m) for m in models]
    assert all("templateVersion" not in m and "vars" not in m for m in models), f"models after the move: {tpl['modelShape']}"
    page.screenshot(path=str(out / "08-template.png"), full_page=True)
    read_sec = lambda name: next(s for s in page.evaluate(READ_TEMPLATE)["sections"] if s["name"] == name)

    # a section in the rich editor: variables are pills (their names, never {{…}}), boxes for repeats / conditions
    page.locator("g-section-template-page .rail .oi", has_text="What's included").first.click()
    page.wait_for_timeout(400)
    surface = page.locator("g-section-template-page g-template-editor .surface")
    tpl["boxes"] = surface.locator(".tbox").count()
    tpl["pills"] = surface.locator(".tvar").count()
    assert tpl["boxes"] >= 1 and tpl["pills"] >= 1, f"the editor's boxes / pills: {tpl}"
    assert "{{" not in surface.inner_text(), f"the editor shows {{{{…}}}}: {surface.inner_text()[:600]!r}"
    # typing at the end, then a variable from the picker: saved as the template's text
    surface.click()
    page.keyboard.press("Control+End")
    page.keyboard.press("Enter")
    page.keyboard.type("Made for ")
    page.locator("g-template-editor .tbtn.own", has_text="Variable").click()
    page.locator("g-template-editor .menu .pick", has_text="Game").first.click()
    page.wait_for_timeout(1500)
    text = read_sec("What's included")["text"]
    tpl["typed"] = text[-40:]
    assert "Made for {{game}}" in text, f"the section's text after typing: {text[-80:]!r}"
    assert "Made for" in deep_text(page.locator("g-template-preview g-preview-box")), "the preview shows the change"
    # Ctrl+Z takes the variable and then the typing back; Ctrl+Y puts them back
    surface.click()
    page.keyboard.press("Control+End")
    page.keyboard.press("Control+z")
    page.wait_for_timeout(1500)
    tpl["undone"] = read_sec("What's included")["text"][-40:]
    assert "Made for {{game}}" not in read_sec("What's included")["text"], f"after Ctrl+Z: {tpl['undone']!r}"
    assert surface.locator(".tvar", has_text="Game").count() == 0, "the pill is still there after Ctrl+Z"
    page.keyboard.press("Control+y")
    page.wait_for_timeout(1500)
    assert "Made for {{game}}" in read_sec("What's included")["text"], "after Ctrl+Y"
    # a click on a box's header (not on its settings) selects the whole box: cut, pasted at the end, taken back
    before = read_sec("What's included")["text"]
    boxes = surface.locator(".tbox").count()
    head = surface.locator(".tbox > .thead .tkw").first
    head.click()
    assert surface.locator(".tbox.picked").count() == 1, "the box isn't selected"
    page.screenshot(path=str(out / "50b-template-box-selected.png"))
    page.keyboard.press("Control+x")
    page.wait_for_timeout(1500)
    cut = read_sec("What's included")["text"]
    assert surface.locator(".tbox").count() < boxes and len(cut) < len(before), cut
    page.keyboard.press("Control+End")
    page.keyboard.press("Control+v")
    page.wait_for_timeout(1500)
    assert surface.locator(".tbox").count() == boxes, read_sec("What's included")["text"]
    page.keyboard.press("Control+z")
    page.keyboard.press("Control+z")
    page.wait_for_timeout(1500)
    assert read_sec("What's included")["text"] == before, repr(read_sec("What's included")["text"])
    # beside the box: Enter and Backspace, an empty line added and taken away
    head.click()
    page.keyboard.press("ArrowRight")
    assert surface.locator(".tbox.gap-after").count() == 1 and read_sec("What's included")["text"] == before
    page.keyboard.press("Enter")
    page.wait_for_timeout(300)
    assert surface.locator(".gap-after").count() == 0
    page.keyboard.press("Backspace")
    page.wait_for_timeout(1500)
    assert surface.locator(".tbox.gap-after").count() == 1 and read_sec("What's included")["text"] == before
    # the box is last here: selected, ↓ goes to a line after it
    head.click()
    page.keyboard.press("ArrowDown")
    page.keyboard.type("After the box")
    page.wait_for_timeout(1500)
    assert read_sec("What's included")["text"].rstrip().endswith("[/each]\nAfter the box"), repr(read_sec("What's included")["text"][-80:])
    page.keyboard.press("Control+z")
    page.keyboard.press("Control+z")
    page.keyboard.press("Control+z")
    page.wait_for_timeout(1500)
    assert read_sec("What's included")["text"] == before, repr(read_sec("What's included")["text"])
    # a site's own version: a copy of every site's text, its own tab
    page.locator("g-section-template-page .vrow g-menu-button button").first.click()
    page.locator("g-section-template-page .vrow g-menu-button .menu button", has_text="MakerWorld").first.click()
    page.wait_for_timeout(1500)
    tpl["variants"] = sorted((read_sec("What's included").get("variants") or {}).keys())
    assert "makerworld" in tpl["variants"], f"variants after + A site's own version: {tpl['variants']}"
    page.screenshot(path=str(out / "08b-template-editor.png"), full_page=True)
    # list lines that are conditions: drawn as boxes like a block, not squeezed into the line
    page.locator("g-section-template-page .rail .oi", has_text="At a glance").first.click()
    page.wait_for_timeout(400)
    tpl["lineBoxes"] = surface.locator("li > .tbox.block").count()
    assert tpl["lineBoxes"] >= 3, f"At a glance: line boxes {tpl['lineBoxes']}"
    page.locator("g-section-template-page g-template-editor").screenshot(path=str(out / "08c-template-glance.png"))
    # Heading turns a plain line into a heading ([h]); Italic styles a variable's pill too
    page.locator("g-section-template-page .rail .oi", has_text="Enjoy!").first.click()
    page.wait_for_timeout(400)
    surface.click()
    page.keyboard.press("Control+a")
    page.locator("g-template-editor .tbtn", has_text="Heading").click()
    page.wait_for_timeout(1500)
    closing = next(s for s in page.evaluate(READ_TEMPLATE)["sections"] if s["id"] == "closing")["text"]
    tpl["heading"] = closing
    assert closing.startswith("[h]") and "Enjoy!" in closing, f"after Heading: {closing!r}"
    assert surface.locator("h3").evaluate("h => getComputedStyle(h).textTransform") == "none"
    page.locator("g-section-template-page .rail .oi", has_text="What's next").first.click()
    page.wait_for_timeout(400)
    surface.click()
    page.keyboard.press("Control+a")
    page.locator("g-template-editor .tbtn.b-i").click()
    page.wait_for_timeout(1500)
    tpl["italicPill"] = surface.locator(".tvar").first.evaluate("p => !!p.closest('i, em')")
    future = next(s for s in page.evaluate(READ_TEMPLATE)["sections"] if s["id"] == "future")["text"]
    assert tpl["italicPill"] and "[i]" in future, f"italic on a pill: {future!r}"
    # the titles: the forum's pattern saved
    page.locator("g-section-template-page .rail .oi", has_text="Titles").first.click()
    page.locator("g-section-template-page input.ftp").fill("Inserts - {{game}} (test)")
    page.keyboard.press("Tab")
    page.wait_for_timeout(1500)
    tpl["forumTitle"] = page.evaluate(READ_TEMPLATE).get("forumTitlePattern")
    assert tpl["forumTitle"] == "Inserts - {{game}} (test)", f"forum title pattern: {tpl['forumTitle']!r}"

    # ---- a model's own text for a section; the template changes; the template's text again ----
    model = page.evaluate(READ_MODELS)[0]
    page.goto(base + f"#/model/{model['id']}")
    page.wait_for_selector("g-model-page", timeout=10000)
    page.locator("g-model-rail .vtabs button", has_text="Description").first.click()
    # Printables' preview (the forum has its own, Polish version of the section)
    page.locator("g-model-preview .itabs button", has_text="Printables").click()
    page.wait_for_timeout(400)
    page.locator("g-model-rail").screenshot(path=str(out / "08e-model-rail.png"))
    card = page.locator("g-model-section[data-sid='closing']")
    assert card.locator("g-template-editor").count() == 0, "the template's text is folded away at first"
    card.locator("button.fold").click()
    page.wait_for_timeout(200)
    tpl["readOnly"] = card.locator("g-template-editor .surface").get_attribute("contenteditable")
    assert tpl["readOnly"] == "false", "the template's text isn't edited on the model"
    card.locator("button", has_text="Edit for this model").click()
    page.wait_for_timeout(300)
    own = card.locator("g-template-editor .surface")
    assert own.get_attribute("contenteditable") == "true", "Edit for this model: the model's copy is edited"
    # (the section is a heading by now: a line under it, or the listing leaves a heading-only section out)
    own.click()
    page.keyboard.press("Control+End")
    page.keyboard.press("Enter")
    page.keyboard.type("Have fun!")
    page.wait_for_timeout(1500)
    st = next(m for m in page.evaluate(READ_MODELS) if m["id"] == model["id"])["sections"]["closing"]
    tpl["ownText"] = st.get("text")
    assert "Have fun!" in (st.get("text") or "") and st.get("base"), f"the model's own text: {st!r}"
    assert "Have fun!" in page.inner_text(".pv"), "the model's preview shows its own text"
    page.screenshot(path=str(out / "08d-model-own-text.png"), full_page=True)
    # the template's text of that section changes: the model keeps its own, and says so
    page.goto(base + "#/templates/model")
    page.wait_for_selector("g-section-template-page .rail .oi", timeout=10000)
    page.locator("g-section-template-page .rail .oi", has_text="Enjoy!").first.click()
    page.wait_for_timeout(400)
    tpl["ownTextNote"] = deep_text(page.locator("g-section-template-page .owntext"))
    surface.click()
    page.keyboard.press("Control+End")
    page.keyboard.press("Enter")
    page.keyboard.type("Thanks!")
    page.wait_for_timeout(1500)
    page.goto(base + f"#/model/{model['id']}")
    page.wait_for_selector("g-model-page", timeout=10000)
    page.locator("g-model-rail .vtabs button", has_text="Description").first.click()
    page.wait_for_timeout(400)
    card = page.locator("g-model-section[data-sid='closing']")
    tpl["badges"] = deep_texts(card.locator("h3 .badge"))
    assert "template changed" in tpl["badges"], f"the section's badges: {tpl['badges']}"
    card.locator("button", has_text="Use the template's text").first.click()
    card.locator("g-confirm-bar button", has_text="Use the template's text").click()
    page.wait_for_timeout(1500)
    st = next(m for m in page.evaluate(READ_MODELS) if m["id"] == model["id"])["sections"].get("closing") or {}
    assert "text" not in st and "base" not in st, f"after Use the template's text: {st!r}"
    assert "Thanks!" in page.inner_text(".pv"), "the preview shows the template's text again"
    # Tip link: yours in Settings, a code on every model, the default template's fixed link pointed at it, each site named
    page.goto(base + "#/settings/publish")
    tip = page.locator("g-settings-publish input.tipurl")
    tip.wait_for(state="attached", timeout=10000)
    page.locator("g-settings-page .vtabs button", has_text="Publishing").click()
    tip.fill("https://www.paypal.com/donate/?hosted_button_id=EXAMPLE")
    tip.press("Tab")
    page.wait_for_timeout(1000)
    code = next(m for m in page.evaluate(READ_MODELS) if m["id"] == model["id"]).get("tipCode") or ""
    assert len(code) == 6, f"the model's tip code: {code!r}"
    page.goto(base + "#/templates/model")
    page.wait_for_selector("g-section-template-page .rail .oi", timeout=10000)
    page.locator("g-section-template-page .rail .oi", has_text="Enjoy!").first.click()
    page.wait_for_timeout(400)
    surface.click()
    page.keyboard.press("Control+End")
    page.keyboard.press("Enter")
    page.keyboard.type("Donate")
    page.keyboard.press("Control+Shift+ArrowLeft")
    link_btn = page.locator("g-template-editor .tbtn", has_text="Link").first
    link_btn.click()
    page.locator("g-template-editor .menu .ask input").fill("https://old.example.com/tip")
    page.locator("g-template-editor .menu .ask button").click()
    page.wait_for_timeout(1500)
    assert "[url=https://old.example.com/tip]Donate[/url]" in read_sec("Enjoy!")["text"], read_sec("Enjoy!")["text"][-160:]
    # opened again, the caret in the link: it goes somewhere else now
    page.reload()
    page.wait_for_selector("g-section-template-page .rail .oi", timeout=10000)
    page.locator("g-section-template-page .rail .oi", has_text="Enjoy!").first.click()
    page.wait_for_timeout(400)
    surface.locator("a", has_text="Donate").click()
    link_btn.click()
    page.screenshot(path=str(out / "08e-tip-link.png"))
    page.locator("g-template-editor .menu .pick", has_text="Tip link").first.click()
    page.wait_for_timeout(1500)
    tpl["tip"] = read_sec("Enjoy!")["text"][-60:]
    assert "[url={{tipLink}}]Donate[/url]" in tpl["tip"], tpl["tip"]
    page.goto(base + f"#/model/{model['id']}")
    page.wait_for_selector("g-model-page", timeout=10000)
    page.wait_for_timeout(500)
    href = page.locator(".pv a", has_text="Donate").first.get_attribute("href") or ""
    assert "hosted_button_id=EXAMPLE&item_name=" in href and f"%2C%20{code}%29" in href, f"the model's tip link: {href}"
    # models from before tip codes get one each when the app starts, once; "last modified" stays
    page.evaluate(OLD_MODELS)
    codes = []
    for _ in range(2):
        page.reload()
        page.wait_for_selector("g-model-page", timeout=10000)
        page.wait_for_timeout(1500)
        now = {m["id"]: m for m in page.evaluate(READ_MODELS)}
        codes.append([now[i].get("tipCode") or "" for i in ("old-1", "old-2")])
        assert all(now[i]["updatedLocal"] == "2026-01-02T03:04:05.000Z" for i in ("old-1", "old-2")), "last modified moved"
        assert now[model["id"]]["tipCode"] == code, "a model's code changed"
    assert all(len(c) == 6 for c in codes[0]) and len({*codes[0], code}) == 3, f"the old models' codes: {codes}"
    assert codes[0] == codes[1], f"the codes changed on the next start: {codes}"
    page.evaluate(OLD_MODELS_GONE)
    page.reload()
    page.wait_for_selector("g-model-page", timeout=10000)
    print("TEMPLATE", json.dumps(tpl)[:700], flush=True)
    v.update({"tpl_forum": tpl})
