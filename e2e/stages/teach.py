"""teaching a sale portal on a stub two-screen form; saved to portals.json; Settings › Portals says Taught."""
import json

from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = []


def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    ctx, page, sw, out, base, folder, import_id = T.ctx, T.page, T.sw, T.out, T.base, T.folder, T.import_id
    # ---- teaching a sale portal: the panel on a stub two-screen form; fields, buttons, tries, saved to portals.json ----
    sale = ctx.new_page()
    sale.route("**/*", lambda r: r.fulfill(status=200, body=STUB_SALE, content_type="text/html; charset=utf-8") if r.request.url.startswith("https://www.printables.com/") else (r.abort() if r.request.url.startswith("http") else r.continue_()))
    sale.goto("https://www.printables.com/sale-form-test")
    sale.wait_for_timeout(1000)
    # what Settings › Portals › Teach… does (the permission prompt and the new tab can't be automated): the
    # teaching noted for this tab, the panel put in
    sw.evaluate("""async () => {
        const [t] = await chrome.tabs.query({ url: 'https://www.printables.com/sale-form-test' });
        await chrome.storage.local.set({ portalTeach: { portal: { id: 'olx', name: 'OLX', url: 'https://www.printables.com/sale-form-test', fields: { price: true, condition: true } },
            draft: { screens: [{ id: 's1', url: '', fields: [], next: null }], final: null, url: '', own: [] }, lang: 'en', tabId: t.id } });
        await chrome.scripting.executeScript({ target: { tabId: t.id }, files: ['core/page/panel-frame.js', 'core/page/picker.js', 'features/sell/page/teach.js'] });
    }""")
    sale.wait_for_timeout(2000)
    tframe = next((f for f in sale.frames if "teach.html" in f.url), None)
    assert tframe, "the teaching panel didn't open"
    tp = tframe.locator("g-sell-teach-panel")
    tp.locator(".tp", has_text="Title").first.wait_for(timeout=10000)
    teach = {}

    def pick_on_page(row, sel):
        tp.locator(".tp", has_text=row).first.locator("button.pickb").click()
        sale.wait_for_timeout(200)
        sale.locator(sel).click()
        sale.wait_for_timeout(500)

    # an unfinished offer offered first (OLX): its "start over" button, recorded – never pressed while teaching
    tp.locator(".brow").nth(2).locator("button.pickb").click()
    sale.wait_for_timeout(200)
    sale.locator("#fresh").click()
    sale.wait_for_timeout(400)
    teach["startOver"] = deep_text(tp.locator(".brow").nth(2).locator("p.hint"))
    assert "zaczynam od nowa" in teach["startOver"], f"start over: {teach['startOver']!r}"
    assert not sale.evaluate("window.__fresh === true"), "picking the start-over button pressed it"
    # screen 1: the category (answered), the title (tried: typed into the page)
    pick_on_page("Category", "#cat")
    tp.locator(".fld", has_text="Category").locator("input.answer").fill("Gry planszowe")
    tp.locator(".fld", has_text="Category").locator("input.answer").press("Tab")
    # an insert goes in another category (empty for the others: the same as a game's)
    tp.locator(".fld", has_text="Category").locator("input.fortype").nth(2).fill("Akcesoria")
    tp.locator(".fld", has_text="Category").locator("input.fortype").nth(2).press("Tab")
    pick_on_page("Title", "#title")
    tp.locator(".fld", has_text="Title").locator("button", has_text="Try").click()
    sale.wait_for_timeout(400)
    teach["titleTried"] = sale.locator("#title").input_value()
    assert "Graal test" in teach["titleTried"], f"Try didn't type the title: {teach['titleTried']!r}"
    # its "next" button: picked (the click doesn't reach the page), screen 2 added
    tp.locator(".brow").first.locator("button.pickb").click()
    sale.wait_for_timeout(200)
    sale.locator("#next").click()
    sale.wait_for_timeout(500)
    teach["screens"] = tp.locator(".screens button:not(.link)").count()
    assert teach["screens"] == 2, f"screens after picking Next: {teach['screens']}"
    assert sale.locator("#s2").is_hidden(), "picking the Next button pressed it"
    # you press it yourself, then go on in the panel
    sale.locator("#next").click()
    tp.locator(".screens button", has_text="Screen 2").click()
    sale.wait_for_timeout(300)
    # screen 2: the photos (a hidden file field in the drop area; Try hands it a made-up picture), the description, the price
    pick_on_page("Photos", "#drop")
    tp.locator(".fld", has_text="Photos").locator("button", has_text="Try").click()
    sale.wait_for_timeout(800)
    teach["photos"] = sale.locator("#photocount").inner_text()
    assert teach["photos"] == "1", f"the test picture didn't reach the file field: {teach['photos']}"
    pick_on_page("Description", "#desc")
    pick_on_page("Price", "#price")
    # your own field: a parcel size, chosen from a list
    tp.locator(".own input").fill("Parcel size")
    tp.locator(".own select").select_option("choice")
    tp.locator(".own button").click()
    pick_on_page("Parcel size", "#size")
    tp.locator(".fld", has_text="Parcel size").locator("input.answer").fill("M")
    tp.locator(".fld", has_text="Parcel size").locator("input.answer").press("Tab")
    # the page's name for it: its label, without the list's options
    teach["sizeName"] = deep_text(tp.locator(".fld", has_text="Parcel size").locator("p.hint"))
    assert teach["sizeName"].startswith('The page calls it "Rozmiar paczki"'), f"the field's name: {teach['sizeName']!r}"
    # the condition: a row of buttons (OLX: Używane / Nowe), its buttons the options
    pick_on_page("Condition", "#used")
    teach["condition"] = deep_text(tp.locator(".fld", has_text="Condition").locator(".badge"))
    # a game fact: the site's own list, its options read once you open it; what a made-up game would get
    pick_on_page("Number of players", "#playersIn")
    sale.locator("#playersIn").click()
    sale.wait_for_timeout(300)
    tp.locator(".fld", has_text="Number of players").locator(".opts button").click()
    sale.wait_for_timeout(500)
    teach["players"] = deep_text(tp.locator(".fld", has_text="Number of players").locator(".opts .hint"))
    assert teach["players"].endswith("2-4 graczy"), f"the game fact's choice: {teach['players']!r}"
    # Try chooses: the made-up game's option in the site's own list (opened, then clicked), a row's button
    tp.locator(".fld", has_text="Number of players").locator("button", has_text="Try").click()
    sale.wait_for_timeout(1500)
    teach["playersTried"] = sale.locator("#playersIn").input_value()
    assert teach["playersTried"] == "2-4 graczy", f"Try on the players: {teach['playersTried']!r}"
    tp.locator(".fld", has_text="Condition").locator("button", has_text="Try").click()
    sale.wait_for_timeout(800)
    assert sale.locator("#used").get_attribute("aria-pressed") == "true", "Try didn't choose the condition"
    assert not sale.evaluate("window.__submitted === true"), "a try pressed the publish button"
    # the publish button refused as "next", then recorded as the final one – never pressed
    tp.locator(".brow").first.locator("button.pickb").click()
    sale.wait_for_timeout(200)
    sale.locator("#publish").click()
    sale.wait_for_timeout(400)
    teach["refused"] = deep_text(tp.locator("footer .note"))
    assert "publishes" in teach["refused"], f"the publish button was taken as Next: {teach['refused']!r}"
    tp.locator(".brow").nth(1).locator("button.pickb").click()
    sale.wait_for_timeout(200)
    sale.locator("#publish").click()
    sale.wait_for_timeout(400)
    assert not sale.evaluate("window.__submitted === true"), "picking the publish button pressed it"
    teach["missing"] = tp.locator("footer .miss li").count()
    sale.screenshot(path=str(out / "08g-teach-portal.png"))
    tp.locator("footer button.primary").click()
    sale.wait_for_timeout(1500)
    taught = page.evaluate("""async () => {
        const c = await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle('graal')).getDirectoryHandle('profiles')).getDirectoryHandle('Tester');
        return JSON.parse(await (await (await c.getFileHandle('portals.json')).getFile()).text()).portals.olx;
    }""")
    teach["saved"] = [[f["id"] for f in s["fields"]] for s in (taught.get("taught") or {}).get("screens", [])]
    teach["titleMax"] = taught.get("titleMax")
    assert teach["saved"][0] == ["category", "title"] and teach["saved"][1][:3] == ["photos", "description", "price"] and teach["saved"][1][-2:] == ["condition", "players"], f"taught: {teach['saved']}"
    t2 = taught["taught"]["screens"][1]["fields"]
    assert t2[-2]["options"] == ["Używane", "Nowe"] and t2[-1]["options"][-1] == "Inna", f"options: {t2[-2:]}"
    cat = taught["taught"]["screens"][0]["fields"][0]
    assert cat.get("answers") == {"insert": "Akcesoria"}, f"the category per offer type: {cat}"
    assert taught["taught"]["startOver"]["text"] == "Nie, zaczynam od nowa", f"start over: {taught['taught'].get('startOver')}"
    assert taught["taught"]["screens"][0]["next"]["text"] == "Dalej" and taught["taught"]["final"]["text"] == "Dodaj ogłoszenie", f"buttons: {taught['taught']}"
    assert teach["titleMax"] == 70, f"the title's limit from the form: {teach['titleMax']}"
    # a page load in the teaching tab: the panel comes back with what's picked (background.js)
    sale.reload()
    tframe = None
    for _ in range(20):
        sale.wait_for_timeout(500)
        tframe = next((f for f in sale.frames if "teach.html" in f.url), None)
        if tframe:
            break
    if tframe:
        tframe.locator("g-sell-teach-panel .screens").wait_for(timeout=8000)
    teach["afterReload"] = tframe.locator("g-sell-teach-panel .screens button:not(.link)").count() if tframe else None
    assert teach["afterReload"] == 2, f"the panel after a page load: {teach['afterReload']}"
    sw.evaluate("() => chrome.storage.local.set({ portalTeach: null })")
    print("TEACH", json.dumps(teach), flush=True)
    page.goto(base + "#/settings/portals")
    page.wait_for_selector("g-settings-portals .portal", timeout=10000)
    teach["badge"] = deep_text(page.locator("g-settings-portals .portal[data-portal='olx'] .ph .badge"))
    assert teach["badge"].startswith("Taught"), f"Settings › Portals: {teach['badge']!r}"
    here = locals()
    v.update({k: here[k] for k in ['taught', 'sale']})
