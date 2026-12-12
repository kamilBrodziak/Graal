"""forum sections added to the template, the model upgraded, checked in Polish, translated inline; Plans; the forum reply filled."""
import json

from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = ['models']


def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    ctx, page, sw, out, base, folder, import_id = T.ctx, T.page, T.sw, T.out, T.base, T.folder, T.import_id
    tab = v["tab"]
    publish_to = v["publish_to"]
    # ---- forum: add the forum sections to the old template (a new version), upgrade the model ----
    model_url = page.url
    page.goto(base + "#/templates/model")
    page.wait_for_timeout(600)
    page.locator("g-template-page .addsec button.primary").click()
    page.locator("g-template-page .addsec .menu button", has_text="Forum sections").click()
    page.wait_for_timeout(300)
    page.wait_for_timeout(2500)  # autosave
    tpl_saved = page.locator("#toast").inner_text()
    page.goto(model_url)
    page.wait_for_timeout(1500)
    page.locator("g-model-page .upg").click()
    page.wait_for_timeout(800)

    # ---- forum: links in Basics, validation in Polish, a template text translated inline ----
    tab("Basics")
    page.fill("input[placeholder^='Printables model URL']", "https://www.printables.com/model/1898654-puerto-rico")
    page.fill("input[placeholder^='MakerWorld model URL']", "https://makerworld.com/en/models/3530508-puerto-rico")
    page.keyboard.press("Tab")
    page.wait_for_timeout(300)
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
    # translate the Supports heading for the template, right from the model
    tab("Description")
    forum_check["previewTab"] = page.locator("g-model-preview .itabs button.on").inner_text()
    page.locator(".ttr input[data-fkey='heading:supports']").fill("Wspiera:")
    page.wait_for_timeout(1500)
    forum_check["templateHeadingPl"] = page.evaluate("""async () => {
        const root = await navigator.storage.getDirectory();
        const d = await (await (await (await (await root.getDirectoryHandle('graal')).getDirectoryHandle('profiles')).getDirectoryHandle('Tester')).getDirectoryHandle('templates')).getDirectoryHandle('model');
        const out = [];
        for await (const [n, h] of d.entries()) out.push(JSON.parse(await (await h.getFile()).text()));
        return out.map(t => t.sections.find(s => s.id === 'supports')?.i18n?.pl?.heading);
    }""")
    forum_check["previewHasPl"] = "Wspiera:" in page.inner_text(".pv")
    forum_check["templateSaved"] = tpl_saved
    forum_check["issuesAfter"] = page.locator(".warnbox.error li").count()
    model_url = page.url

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
