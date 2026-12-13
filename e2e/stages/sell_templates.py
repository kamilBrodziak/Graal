"""Templates: the tiles, the sell template and its preview per portal, Settings › Portals, the list post template."""
import json

from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = []


def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    ctx, page, sw, out, base, folder, import_id = T.ctx, T.page, T.sw, T.out, T.base, T.folder, T.import_id
    # ---- Templates: the landing page's two tiles; the sell template, its preview per portal; Settings › Portals ----
    page.goto(base + "#/templates")
    page.wait_for_selector("g-templates-page .tile", timeout=10000)
    assert page.locator("g-templates-page .tile").count() == 3, "the Templates page should have three tiles"
    # the model templates seeded as templates/v1.json were moved to templates/model/
    tpl_files = page.evaluate("""async () => {
        const t = await (await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle('graal')).getDirectoryHandle('profiles')).getDirectoryHandle('Tester')).getDirectoryHandle('templates');
        const out = [];
        for await (const [n, h] of t.entries()) out.push(h.kind === 'directory' ? n + '/' : n);
        return out.sort();
    }""")
    assert tpl_files == ["list/", "model/", "sell/"], f"templates folder: {tpl_files}"
    page.locator("g-templates-page .tile[data-tile='sell']").click()
    page.wait_for_selector("g-sell-template-preview g-preview-box", timeout=10000)
    page.wait_for_timeout(500)
    sell = {"portals": deep_texts(page.locator("g-sell-template-preview .itabs button"))}
    assert len(sell["portals"]) >= 5, f"sell preview portal tabs: {sell['portals']}"
    page.locator("g-sell-template-preview .itabs button", has_text="OLX").click()
    page.wait_for_timeout(400)
    sell["olx"] = deep_text(page.locator("g-sell-template-preview .pv"))[:500]
    assert "W ZESTAWIE" in sell["olx"] and "CENA" not in sell["olx"], f"OLX preview: {sell['olx']!r}"
    page.screenshot(path=str(out / "08e-sell-template.png"), full_page=True)
    # a section picked in the outline: edited, outlined in the preview, saved to templates/sell/
    page.locator("g-sell-template-page .langs .seg button", has_text="EN").click()
    page.wait_for_timeout(200)
    page.locator("g-sell-template-rail .oi", has_text="Sleeves").first.click()
    page.wait_for_timeout(300)
    # an offer template's section is for some offer types (sleeves: a game or an expansion)
    types_on = [t.is_checked() for t in page.locator("g-sell-template-section .fortypes g-switch-toggle input").all()]
    assert types_on == [True, True, False, False], f"the Sleeves section's offer types: {types_on}"
    page.locator("g-sell-template-section g-tr-field input").first.fill("Sleeves included")
    page.wait_for_timeout(1600)
    sell["saved"] = page.evaluate("""async () => {
        const d = await (await (await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle('graal')).getDirectoryHandle('profiles')).getDirectoryHandle('Tester')).getDirectoryHandle('templates')).getDirectoryHandle('sell');
        const t = JSON.parse(await (await (await d.getFileHandle('v1.json')).getFile()).text());
        return t.sections.find(s => s.id === 'sleeves').heading;
    }""")
    assert sell["saved"] == "Sleeves included", f"sell template heading saved: {sell['saved']!r}"
    for name in ["Titles", "Variables", "Portals", "Translations", "Versions"]:
        page.locator("g-sell-template-rail .vtabs button", has_text=name).first.click()
        page.wait_for_timeout(250)
    page.locator("g-sell-template-versions .newver").click()
    page.wait_for_timeout(800)
    sell["versions"] = page.locator("g-sell-template-versions .ver").count()
    assert sell["versions"] == 2, f"sell template versions after New version: {sell['versions']}"
    # Settings › Portals: switching OLX off takes it out of the sell preview; saved to portals.json
    page.goto(base + "#/settings/portals")
    page.wait_for_selector("g-settings-portals .portal", timeout=10000)
    page.locator("g-settings-portals .portal[data-portal='olx'] .ph label.switch").first.click()
    page.wait_for_timeout(900)
    sell["portalsJson"] = page.evaluate("""async () => {
        const c = await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle('graal')).getDirectoryHandle('profiles')).getDirectoryHandle('Tester');
        return JSON.parse(await (await (await c.getFileHandle('portals.json')).getFile()).text());
    }""")
    assert sell["portalsJson"]["portals"]["olx"]["on"] is False, f"portals.json: {sell['portalsJson']}"
    page.locator("g-settings-portals .portal[data-portal='olx'] .ph .nm").click()
    page.wait_for_timeout(300)
    assert page.locator("g-settings-portals .portal[data-portal='olx'] .pb").count() == 1, "the portal didn't open"
    page.screenshot(path=str(out / "08f-settings-portals.png"), full_page=True)
    page.goto(base + "#/templates/sell")
    page.wait_for_selector("g-sell-template-rail", timeout=10000)
    # the page keeps the tab you were on (Versions: no preview)
    page.locator("g-sell-template-rail .vtabs button", has_text="Sections").first.click()
    page.wait_for_selector("g-sell-template-preview g-preview-box", timeout=10000)
    assert "OLX" not in deep_texts(page.locator("g-sell-template-preview .itabs button")), "OLX still in the sell preview"
    print("SELL", json.dumps(sell)[:600], flush=True)
    # the list post template: the same page for several offers in one post; the forum's preview has a line per
    # offer with links to its other listings, the sold one marked; "+ Section" offers the list's kinds
    page.goto(base + "#/templates")
    page.wait_for_selector("g-templates-page .tile", timeout=10000)
    page.locator("g-templates-page .tile[data-tile='list']").click()
    page.wait_for_selector("g-sell-template-preview g-preview-box", timeout=10000)
    page.wait_for_timeout(500)
    page.locator("g-sell-template-preview .itabs button", has_text="gry-planszowe").click()
    page.wait_for_timeout(400)
    listing = {"heading": deep_text(page.locator("g-sell-template-page h1")), "forum": deep_text(page.locator("g-sell-template-preview .pv"))[:700]}
    assert "Wystawione na:" in listing["forum"] and "Vinted" in listing["forum"] and "Neoprene playmat" not in listing["forum"], f"list post preview (groups; sold left out): {listing['forum']!r}"
    assert "A game" not in deep_text(page.locator("g-sell-template-preview .bar")), "a list post has one sample: no sample tabs"
    page.locator("g-sell-template-page .addsec button").first.click()
    page.wait_for_timeout(300)
    listing["kinds"] = " | ".join(page.locator("g-sell-template-page .addsec .menu button").all_inner_texts())
    assert "Contents" not in listing["kinds"] and "Offers" in listing["kinds"], f"+ Section on a list: {listing['kinds']!r}"
    page.keyboard.press("Escape")
    page.wait_for_timeout(200)
    # every label found (a field another kind has too, in this kind's words): the intro, then the offers section
    listing["intro"] = deep_text(page.locator("g-sell-template-section"))
    page.locator("g-sell-template-rail .oi", has_text="Na sprzedaż").first.click()
    page.wait_for_timeout(300)
    listing["offers"] = deep_text(page.locator("g-sell-template-section"))
    for part in ("intro", "offers"):
        assert "[field_" not in listing[part] and "[fieldHint_" not in listing[part], f"a missing label: {listing[part]!r}"
    assert "Każdy portal" in listing["offers"] or "Each portal" in listing["offers"], f"the offers section's fields: {listing['offers']!r}"
    page.screenshot(path=str(out / "08h-list-template.png"), full_page=True)
    print("LIST", json.dumps(listing)[:900], flush=True)
