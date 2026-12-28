"""Templates: the tiles, the sell offer template (the section template page) and its preview per portal, Settings ›
Portals, the list post template."""
import json

from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = []

READ_SECTIONS = """async (name) => {
    const d = await (await (await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle('graal')).getDirectoryHandle('profiles')).getDirectoryHandle('Tester')).getDirectoryHandle('templates')).getDirectoryHandle('sections');
    return JSON.parse(await (await (await d.getFileHandle(name)).getFile()).text());
}"""


def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    ctx, page, sw, out, base, folder, import_id = T.ctx, T.page, T.sw, T.out, T.base, T.folder, T.import_id
    # ---- Templates: the landing page's tiles; the sell template, its preview per portal; Settings › Portals ----
    page.goto(base + "#/templates")
    page.wait_for_selector("g-templates-page .tile", timeout=10000)
    assert page.locator("g-templates-page .tile").count() == 5, "the Templates page should have five tiles (Want to buy's only with Buying on)"
    # every template is a section template in templates/sections/ (the model one seeded as templates/v1.json too)
    sec_files = page.evaluate("""async () => {
        const t = await (await (await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle('graal')).getDirectoryHandle('profiles')).getDirectoryHandle('Tester')).getDirectoryHandle('templates')).getDirectoryHandle('sections');
        const out = [];
        for await (const [n] of t.entries()) out.push(n);
        return out.sort();
    }""")
    assert sec_files == ["list.json", "model.json", "sell.json"], f"templates/sections: {sec_files}"
    page.locator("g-templates-page .tile[data-tile='sell']").click()
    page.wait_for_selector("g-template-preview g-preview-box", timeout=10000)
    page.wait_for_timeout(500)
    sell = {"heading": deep_text(page.locator("g-section-template-page h1"))}
    assert sell["heading"] in ("Sell offer template", "Szablon ogłoszenia"), f"sell page heading: {sell['heading']!r}"
    sell["portals"] = deep_texts(page.locator("g-template-preview g-tab-bar button"))
    assert len(sell["portals"]) >= 5, f"sell preview portal tabs: {sell['portals']}"
    page.locator("g-template-preview g-tab-bar button", has_text="OLX").click()
    page.wait_for_timeout(400)
    sell["olx"] = deep_text(page.locator("g-template-preview g-preview-box"))[:500]
    assert "Insert: Example Game Insert" in sell["olx"], f"the insert under What's included: {sell['olx']!r}"
    assert "W ZESTAWIE" in sell["olx"] and "CENA" not in sell["olx"], f"OLX preview: {sell['olx']!r}"
    page.screenshot(path=str(out / "08e-sell-template.png"), full_page=True)
    # nothing sticks out sideways on a smaller screen (portals that don't fit are in the ⋯ menu), Code stays beside the offer picked, and
    # the note is on the ? beside Copy; pills show names, not paths
    for kind in ["sell", "list", "model"]:
        page.goto(base + f"#/templates/{kind}")
        page.wait_for_selector("g-template-preview h2", timeout=10000)
        for w in [1680, 1280]:
            page.set_viewport_size({"width": w, "height": 900})
            page.wait_for_timeout(400)
            over = page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
            assert over <= 0, f"the {kind} template sticks out by {over}px at {w}px"
            right = page.locator("g-template-preview").bounding_box()
            for part in ["g-tab-bar button", ".hd g-switch-toggle", ".hd select"]:
                for b in page.locator(f"g-template-preview {part}").all():
                    if not b.is_visible():
                        continue  # in the ⋯ menu
                    x = b.bounding_box()
                    assert x["x"] + x["width"] <= right["x"] + right["width"] + 1, f"{kind} at {w}px: {part} past the preview"
            head = page.locator("g-template-preview .hd").bounding_box()
            assert head["height"] < 50, f"{kind} at {w}px: the preview's header takes two lines ({head['height']}px)"
            left = page.locator("g-section-template-page .main").first
            for part in [".secname", ".secedit > .row", "g-template-editor"]:
                for b in left.locator(part).all():
                    x = b.bounding_box()
                    assert not x or x["x"] + x["width"] <= right["x"] - 10, f"{kind} at {w}px: {part} runs into the preview"
            if kind == "model":
                assert page.locator("g-template-preview g-tab-bar .more").count() == 0, "a menu though every site fits"
            page.screenshot(path=str(out / f"08e-{kind}-{w}.png"))
    page.goto(base + "#/templates/sell")
    page.set_viewport_size({"width": 1680, "height": 900})
    page.wait_for_selector("g-template-preview g-help-tip", timeout=10000)
    tip = page.locator("g-template-preview g-help-tip .tip")
    assert not tip.is_visible(), "the preview's note shows before it's pointed at"
    page.locator("g-template-preview g-help-tip .help").hover()
    assert tip.is_visible(), "the preview's note doesn't show on hover"
    page.wait_for_timeout(300)
    page.screenshot(path=str(out / "08e-sell-tip.png"))
    page.mouse.move(5, 5)
    # the portals stay on one row, the rest in the menu; one picked there comes into the row
    page.set_viewport_size({"width": 1280, "height": 900})
    page.wait_for_timeout(400)
    bar = page.locator("g-template-preview g-tab-bar")
    assert bar.bounding_box()["height"] < 45, "the portals take more than one row"
    bar.locator(".more").click()
    in_menu = deep_texts(bar.locator(".menu button"))
    assert in_menu, "no portals in the menu"
    page.screenshot(path=str(out / "08e-sell-more.png"))
    bar.locator(".menu button").last.click()
    page.wait_for_timeout(300)
    assert deep_text(bar.locator("button.on")).strip() == in_menu[-1].strip() and bar.locator("button.on").is_visible(), "the portal picked in the menu"
    assert not bar.locator(".menu").is_visible(), "the menu stays open"
    assert "alone.lang" not in deep_text(page.locator("g-section-template-page .main")), "a variable without its name"
    page.set_viewport_size({"width": 1500, "height": 1000})
    # a section picked in the outline: outlined in the preview; for some offer types; a Polish version; saved
    page.locator("g-section-template-page .rail .oi", has_text="Sleeves").first.click()
    page.wait_for_timeout(300)
    types_on = [t.is_checked() for t in page.locator("g-section-template-page .types input").all()]
    assert types_on == [True, True, False, False], f"the Sleeves section's offer types: {types_on}"
    sell["versions"] = deep_texts(page.locator("g-section-template-page .vrow g-tab-bar button"))
    assert len(sell["versions"]) == 2, f"Sleeves' versions (every portal's, Polish): {sell['versions']}"
    assert page.locator("g-template-preview .blk.cur").count() == 1, "the section picked isn't outlined in the preview"
    page.locator("g-section-template-page .types input").nth(1).uncheck()
    page.locator("g-section-template-page input.secname").fill("Sleeves (test)")
    page.locator("g-section-template-page input.secname").press("Tab")
    page.wait_for_timeout(1600)
    saved = page.evaluate(READ_SECTIONS, "sell.json")
    sec = next(s for s in saved["sections"] if s["id"] == "sleeves")
    sell["saved"] = {"name": sec["name"], "types": sec.get("types")}
    assert sec["name"] == "Sleeves (test)" and sec.get("types") == ["game"], f"the sell template saved: {sell['saved']}"
    assert sec.get("langs", {}).get("pl"), "the Polish version of Sleeves"
    for name in ["Titles", "Inputs", "Portals"]:
        page.locator("g-section-template-page .rail .oi", has_text=name).first.click()
        page.wait_for_timeout(300)
        assert "[" + "field_" not in deep_text(page.locator("g-section-template-page .main")), f"a missing label on {name}"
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
    page.wait_for_selector("g-template-preview g-preview-box", timeout=10000)
    assert "OLX" not in deep_texts(page.locator("g-template-preview g-tab-bar button")), "OLX still in the sell preview"
    print("SELL", json.dumps(sell)[:600], flush=True)
    # the list post template: the same page for several offers in one post; the forum's preview has a line per
    # offer with links to its other listings, the sold one left out
    page.goto(base + "#/templates")
    page.wait_for_selector("g-templates-page .tile", timeout=10000)
    page.locator("g-templates-page .tile[data-tile='list']").click()
    page.wait_for_selector("g-template-preview g-preview-box", timeout=10000)
    page.wait_for_timeout(500)
    page.locator("g-template-preview g-tab-bar button", has_text="gry-planszowe").click()
    page.wait_for_timeout(400)
    listing = {"heading": deep_text(page.locator("g-section-template-page h1")), "forum": deep_text(page.locator("g-template-preview g-preview-box"))[:700]}
    assert "Wystawione na:" in listing["forum"] and "Vinted" in listing["forum"] and "Neoprene playmat" not in listing["forum"], f"list post preview (groups; sold left out): {listing['forum']!r}"
    page.locator("g-section-template-page .rail .oi .nm").get_by_text("For sale", exact=True).click()
    page.wait_for_timeout(300)
    surface = page.locator("g-section-template-page g-template-editor .surface")
    listing["boxes"] = surface.locator(".tbox").count()
    assert listing["boxes"] >= 1, f"the list's offers section: no repeat box ({listing})"
    assert page.locator("g-section-template-page .types").count() == 0, "a list post's section has no offer types"
    page.screenshot(path=str(out / "08h-list-template.png"), full_page=True)
    print("LIST", json.dumps(listing)[:900], flush=True)
