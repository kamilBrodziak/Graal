"""the model checked for the forum in Polish (what goes out in English listed), a text translated; Plans; the forum reply filled."""
import json

from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = ['models']


def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    ctx, page, sw, out, base, folder, import_id = T.ctx, T.page, T.sw, T.out, T.base, T.folder, T.import_id
    tab = v["tab"]
    publish_to = v["publish_to"]
    # ---- forum: links in Basics, validation in Polish, a text translated ----
    tab("Basics")
    for site, url in [("printables", "https://www.printables.com/model/1898654-puerto-rico"), ("makerworld", "https://makerworld.com/en/models/3530508-puerto-rico")]:
        row = page.locator(f"g-model-basics .lnk[data-site='{site}']")
        assert "not published" in row.inner_text(), row.inner_text()
        row.locator("button.addlink").click()
        row.locator("input.url").fill(url)
        row.locator("input.url").press("Enter")
        page.wait_for_timeout(200)
        assert "published" in row.inner_text() and "not published" not in row.inner_text(), row.inner_text()
    # its dates: from ⋯
    row.locator("g-menu-button button.icon").click()
    row.locator("g-menu-button .menu button", has_text="Change the dates").click()
    row.locator("input[data-which='updated']").fill("2026-04-12")
    row.locator("button", has_text="Done").click()
    assert "updated" in row.inner_text() and row.locator("input").count() == 0, row.inner_text()
    page.wait_for_timeout(300)
    # the line at the top: each site's state, the downloads and likes together, which open Statistics
    page.evaluate("async () => { const { mp, changed } = await import('/features/models/model-data.js'); mp.model.published.printables.stats = { downloads: 310, likes: 40, makes: 3, at: '2026-04-20' }; mp.model.published.makerworld.stats = { downloads: 5, likes: 2, makes: 0, at: '2026-04-20' }; changed(); }")
    page.wait_for_timeout(300)
    strip = page.locator("g-model-strip .strip")
    sites = {s: strip.locator(f".site.{s}") for s in ("printables", "makerworld", "forum")}
    assert "behind" in sites["makerworld"].inner_text() and "12 Apr 2026" in sites["makerworld"].get_attribute("title"), sites["makerworld"].inner_text()
    assert "to fix" in sites["forum"].inner_text(), sites["forum"].inner_text()
    assert strip.locator(".totals").inner_text() == "315 downloads · 42 likes", strip.inner_text()
    page.screenshot(path=str(out / "06g-top-line.png"))
    strip.locator(".totals").click()
    page.locator("g-model-stats").wait_for(timeout=3000)
    tab("Basics")
    page.evaluate("async () => { const { mp } = await import('/features/models/model-data.js'); delete mp.model.published.printables.stats; delete mp.model.published.makerworld.stats; }")
    pages_before = len(ctx.pages)
    publish_to("Forum")
    page.wait_for_timeout(800)
    forum_check = {
        "opened": len(ctx.pages) > pages_before,
        "lang": page.locator("g-model-page .langs .seg button.on").inner_text(),
        "langbar": page.locator(".langbar").count(),
        "issues": page.locator(".warnbox.error li").all_inner_texts()[:8],
        "issueCount": page.locator(".warnbox.error li").count(),
        "invalid": page.locator(".invalid").count(),
        "tab": page.locator("g-model-rail .vtabs button.on").inner_text(),
        "toast": page.locator("#toast").inner_text(),
    }
    page.screenshot(path=str(out / "06c-forum-check.png"), full_page=True)
    # what would go out in English is listed; the first one is translated right there (the issue goes)
    tab("Description")
    forum_check["previewTab"] = page.locator("g-model-preview .itabs button.on").inner_text()
    forum_check["untranslated"] = page.locator("g-model-preview g-check-list li").all_inner_texts()[:6]
    forum_check["issuesAfter"] = page.locator(".warnbox.error li").count()
    model_url = page.url
    # an expansion's note without a translation: its chip opens, ready to type; Basics in Polish
    page.evaluate("async () => (await import('/features/models/model-data.js')).goTo({ key: 'exp:' + Object.keys((await import('/features/models/model-data.js')).mp.model.expansions)[0], scope: 'model' })")
    note = page.locator("g-model-basics g-model-holds g-tr-field input:visible")
    note.wait_for(timeout=3000)
    page.wait_for_timeout(700)  # scrolled to
    page.screenshot(path=str(out / "06f-basics-pl.png"))
    assert "untr" in (note.get_attribute("class") or "") or page.locator("g-model-basics button.holds.untr").count(), "the chip isn't marked"
    page.keyboard.type("na nowe budynki", delay=10)
    assert note.input_value() == "na nowe budynki", "the note doesn't have the focus"
    page.keyboard.press("Escape")
    assert page.locator("g-model-basics button.holds.untr").count() == 0
    note_pl = page.evaluate("async () => (await import('/features/models/model-data.js')).mp.model.i18n.pl.expansionNotes")
    assert list(note_pl.values()) == ["na nowe budynki"], note_pl
    page.wait_for_timeout(1500)  # autosave: leaving before it asks

    # plans page: a new insert with a game from the collection, ALL IN; its line as the forum lists it; the
    # update plan of a game with no model can't Update model
    page.goto(base + "#/plans")
    page.wait_for_timeout(500)
    page.locator("g-plans-page .ftabs button", has_text="New inserts").click()
    page.locator("g-plans-page .toolbar button", has_text="+ Plan").click()
    page.wait_for_timeout(300)
    prow = page.locator("g-plan-row").last
    prow.locator("g-suggest-field input").fill("Ricochet")
    page.wait_for_timeout(300)
    page.locator(".suggest .sg").first.click()
    page.wait_for_timeout(300)
    prow.locator("g-tr-field textarea").fill("maybe one day")
    prow.locator("g-model-expansions").first.locator(".lab > .r > g-switch-toggle label.switch").click()  # ALL IN (the closed menu has a switch too)
    page.wait_for_timeout(1200)
    plans_ui = {"newRows": page.locator("g-plan-row").count(), "forumLine": deep_text(prow.locator(".fp li.me")), "badges": deep_text(prow.locator(".pmeta"))}
    page.screenshot(path=str(out / "06d-plans.png"), full_page=True)
    page.locator("g-plans-page .ftabs button", has_text="Updates").click()
    page.wait_for_timeout(300)
    page.locator("g-plan-row[data-id='p1'] .phead").click()
    page.wait_for_timeout(300)
    plans_ui["updateDisabled"] = page.locator("g-plan-row[data-id='p1'] .pfoot button.primary").is_disabled()
    plans_ui["noModel"] = deep_text(page.locator("g-plan-row[data-id='p1'] .pfoot"))
    plans_saved = page.evaluate("""async () => {
        const root = await navigator.storage.getDirectory();
        const f = await (await (await (await root.getDirectoryHandle('graal')).getDirectoryHandle('profiles')).getDirectoryHandle('Tester')).getFileHandle('plans.json');
        return JSON.parse(await (await f.getFile()).text()).items.map(p => [p.kind, p.game, p.text, p.i18n?.pl?.text, !!p.allIn]);
    }""")

    # forum in English (Settings), so this model is complete: publish fills the stub reply form
    page.goto(base + "#/settings/languages")
    page.wait_for_timeout(400)
    page.locator("g-settings-languages label.fld[data-site='forum'] select").select_option("en")
    page.wait_for_timeout(500)
    page.goto(model_url)
    page.wait_for_timeout(1500)
    with ctx.expect_page() as newp:
        publish_to("Forum")
    newp.value.close()
    fo = ctx.new_page()
    fo.route("**/*", lambda r: r.fulfill(status=200, body=STUB_FORUM, content_type="text/html; charset=utf-8") if r.request.url.startswith("https://www.gry-planszowe.pl/") else (r.abort() if r.request.url.startswith("http") else r.continue_()))
    fo.goto("https://www.gry-planszowe.pl/posting.php?mode=reply&t=78713")
    fo.wait_for_timeout(3000)
    fframe = next((f for f in fo.frames if f.url.startswith("chrome-extension://")), None)
    forum_results = []
    if fframe:
        fframe.locator("button", has_text="Fill all").first.click()
        fo.wait_for_timeout(2500)
        fframe.locator("button", has_text="Fill all").first.click()
        fo.wait_for_timeout(2500)
        forum_results = fframe.locator(".res").all_inner_texts()
        fo.screenshot(path=str(out / "06e-forum.png"))
    forum_filled = fo.evaluate("() => ({ subject: document.getElementById('subject').value, message: document.getElementById('message').value, submitted: !!window.submitted })")
    fo.close()
    (out / "forum-post.txt").write_text(forum_filled["message"], encoding="utf-8")
    here = locals()
    v.update({k: here[k] for k in ['forum_check', 'plans_ui', 'plans_saved', 'forum_results', 'forum_filled']})
