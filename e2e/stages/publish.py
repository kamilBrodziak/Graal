"""the site panel filling a stub Printables form, then a stub MakerWorld one."""
import json

from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = ['models']


def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    ctx, page, sw, out, base, folder, import_id = T.ctx, T.page, T.sw, T.out, T.base, T.folder, T.import_id
    publish_to = v["publish_to"]
    # publish job: the extension opens about:blank (see settings above); the "site" is a stub page
    # served by Playwright in a tab the test opens itself (tabs opened by the extension aren't routed)
    with ctx.expect_page() as newp:
        publish_to("Printables")
    newp.value.close()
    site = ctx.new_page()
    site.route("**/*", lambda r: r.fulfill(status=200, body=STUB_SITE, content_type="text/html; charset=utf-8") if r.request.url.startswith("https://www.printables.com/") else (r.abort() if r.request.url.startswith("http") else r.continue_()))
    site.goto("https://www.printables.com/model/create")
    site.wait_for_timeout(3000)
    site.screenshot(path=str(out / "05-site-panel.png"))
    frame = next((f for f in site.frames if f.url.startswith("chrome-extension://")), None)
    panel_text = deep_text(frame.locator("body")) if frame else "NO PANEL FRAME"
    results = []
    again = []
    mw_results, mw_filled = [], {}
    if frame:
        for label in ["Name, summary, description", "Model files", "Photos (", "Tags (", "Category", "Model origin", "License"]:
            frame.locator(".step", has_text=label).locator("button").click()
            site.wait_for_timeout(2500 if label != "Photos (" else 9000)
        results = frame.locator(".res").all_inner_texts()
        # Fill all again: nothing may be added twice, nothing un-ticked
        frame.locator("button", has_text="Fill all").first.click()
        site.wait_for_timeout(9000)
        again = frame.locator(".res").all_inner_texts()
        site.screenshot(path=str(out / "06-site-filled.png"))
    filled = site.evaluate("() => ({ name: document.querySelector('input[placeholder=Name]').value, desc: document.querySelector('[contenteditable]').innerHTML.slice(0, 300), files: document.getElementById('models').files.length, chips: [...document.querySelectorAll('#chips span')].map(c => c.textContent), category: [document.getElementById('f-category-22').textContent, document.getElementById('f-sub')?.textContent], license: document.getElementById('f-license').textContent, openLists: document.querySelectorAll('.dd').length, original: document.getElementById('orig').checked, remix: document.getElementById('remix').checked, uploaded: window.uploaded })")
    site.close()

    # MakerWorld: STL to the STL field, covers + photos to their own fields, quick-search category
    with ctx.expect_page() as newp:
        publish_to("MakerWorld")
    newp.value.close()
    mw = ctx.new_page()
    mw.route("**/*", lambda r: r.fulfill(status=200, body=STUB_MW, content_type="text/html; charset=utf-8") if r.request.url.startswith("https://makerworld.com/") else (r.abort() if r.request.url.startswith("http") else r.continue_()))
    mw.goto("https://makerworld.com/en/my/models/publish")
    mw.wait_for_timeout(3000)
    mframe = next((f for f in mw.frames if f.url.startswith("chrome-extension://")), None)
    mw_results = []
    if mframe:
        # Fill all on both screens at once (they're on one stub page)
        for b in mframe.locator("button", has_text="Fill all").all():
            b.click()
        mw.wait_for_timeout(20000)
        mw_results = mframe.locator(".res").all_inner_texts()
        mw.screenshot(path=str(out / "06b-makerworld.png"))
    mw_filled = mw.evaluate("""() => ({
        tmf: [...(document.getElementById('tmf')?.files || [])].map(f => f.name),
        events: window.events,
        stl: document.getElementById('stl').files.length,
        stlNames: [...document.getElementById('stl').files].slice(0, 2).map(f => f.name),
        c43: [...document.getElementById('c43').files].map(f => f.name),
        c34: [...document.getElementById('c34').files].map(f => f.name),
        real: window.realOrder,
        tags: [...document.querySelectorAll('.tags .chip')].map(c => c.textContent),
        category: document.getElementById('chosen').textContent,
    })""")
    mw.close()
    if mframe:
        # MakerWorld takes 10 tags: the game's come first; the one an older tag left no room for is named, with that tag
        tags = mw_filled["tags"]
        assert len(tags) == 10 and tags[2:4] == ["puerto rico", "puerto rico insert"] and tags.count("insert") == 1, f"MakerWorld tags: {tags}"
        assert any("Not added:" in r and "board games" in r for r in mw_results), f"a full tag list isn't reported: {mw_results}"
    here = locals()
    v.update({k: here[k] for k in ['panel_text', 'results', 'again', 'mw_results', 'mw_filled', 'filled']})
