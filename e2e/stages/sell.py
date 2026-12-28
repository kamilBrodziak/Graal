"""the Sell page: an offer from the collection, its price and listing, the list post, sold; an expansion offer, its
copies and sales."""
import json

from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = ["models"]  # the insert search finds the model it made


def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    ctx, page, sw, out, base, folder, import_id = T.ctx, T.page, T.sw, T.out, T.base, T.folder, T.import_id
    # ---- the Sell page: a new offer from the collection, its price and a listing, the list post, sold ----
    page.goto(base + "#/sell")
    page.wait_for_selector("g-sell-page .newoffer", timeout=10000)
    # only games you own: one you used to own isn't offered
    page.locator("g-sell-page g-suggest-field input").type("Ricochet")
    page.wait_for_timeout(300)
    assert page.locator("g-sell-page .suggest .sg").count() == 0, "a game you don't own in the New offer search"
    page.locator("g-sell-page g-suggest-field input").fill("")
    page.locator("g-sell-page g-suggest-field input").type("o")
    page.wait_for_timeout(300)
    first_game = deep_text(page.locator("g-sell-page .suggest .sg").first)
    assert "Puerto" in first_game, f"Want to sell games first: {first_game!r}"
    page.locator("g-sell-page g-suggest-field input").fill("")
    page.locator("g-sell-page g-suggest-field input").type("Puerto")
    page.locator("g-sell-page .suggest .sg").first.click()
    page.wait_for_timeout(200)
    page.locator("g-sell-page .newoffer button.primary").click()
    page.wait_for_selector("g-sell-offer-page g-sell-preview g-preview-box", timeout=10000)
    offer = {"items": [i.input_value() for i in page.locator("g-sell-offer-contents .irow input[name=name]").all()]}
    assert any("New Buildings" in x for x in offer["items"]), f"the offer's items from the collection: {offer['items']!r}"
    rail = page.locator("g-sell-offer-rail g-tab-bar button")
    offer["tabs"] = rail.all_inner_texts()
    rail.nth(1).click()
    page.locator("g-sell-offer-price input.total").fill("250")
    offer["currency"] = page.locator("g-sell-offer-price select.currency").input_value()
    assert offer["currency"] == "PLN", f"a new offer's currency: {offer['currency']!r}"
    rail.nth(4).click()
    page.locator("g-sell-offer-listings input.listing").first.fill("https://example.com/listing/1")
    page.locator("g-sell-offer-listings input.listing").first.press("Tab")
    page.wait_for_timeout(600)
    offer["preview"] = deep_text(page.locator("g-sell-preview .pv")).replace(" ", " ")
    assert "250 zł" in offer["preview"] and "New Buildings" in offer["preview"] and "Nobles" not in offer["preview"], f"the offer's preview (a preordered expansion left out): {offer['preview'][:900]!r}"
    page.screenshot(path=str(out / "08i-sell-offer.png"), full_page=True)
    # Description: a card per section of the template for this type of offer, listed under the tab in the rail; a tick
    # shows in the preview; a section picked is outlined there; Edit for this offer gives it its own text
    rail.nth(2).click()
    page.wait_for_selector("g-sell-offer-section", timeout=10000)
    offer["outline"] = deep_texts(page.locator("g-sell-offer-rail .outline .oi"))
    assert len(offer["outline"]) >= 5 and page.locator("g-sell-offer-section").count() == len(offer["outline"]), f"the Description sections: {offer['outline']}"
    page.locator("g-sell-offer-section[data-sid='condition'] .it input[type=checkbox]").first.check()
    page.wait_for_timeout(600)
    assert "folii" in deep_text(page.locator("g-sell-preview .pv")), "a ticked condition isn't in the preview"
    page.locator("g-sell-offer-rail .outline .oi", has_text="Delivery").first.click()
    page.wait_for_timeout(400)
    assert page.locator("g-sell-preview .blk.cur[data-sid='delivery']").count() == 1, "the section picked isn't outlined in the preview"
    card = page.locator("g-sell-offer-section[data-sid='closing']")
    card.locator("button", has_text="Edit for this offer").click()
    page.wait_for_timeout(300)
    assert card.locator("g-template-editor .surface").get_attribute("contenteditable") == "true", "Edit for this offer: the offer's copy is edited"
    page.wait_for_timeout(800)
    offer["own"] = page.evaluate("""async () => {
        const c = await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle('graal')).getDirectoryHandle('profiles')).getDirectoryHandle('Tester');
        const s = JSON.parse(await (await (await c.getFileHandle('sell.json')).getFile()).text());
        const o = Object.values(s.offers).find(x => x.sections?.closing);
        return { inputs: o?.inputs, closing: o?.sections?.closing };
    }""")
    assert offer["own"]["inputs"].get("condition_shrink") is True and offer["own"]["closing"].get("base"), f"the offer saved: {offer['own']}"
    page.screenshot(path=str(out / "08i2-sell-offer-description.png"), full_page=True)
    page.goto(base + "#/sell")
    page.wait_for_selector("g-sell-page .offer", timeout=10000)
    offer["row"] = deep_text(page.locator("g-sell-page .offer").first)
    assert "250" in offer["row"], f"the offers list: {offer['row']!r}"
    page.locator("g-sell-page g-tab-bar button").nth(2).click()
    page.wait_for_selector("g-sell-page g-sell-preview g-preview-box", timeout=10000)
    offer["list"] = deep_text(page.locator("g-sell-page g-sell-preview .pv")).replace(" ", " ")[:900]
    assert "250 zł" in offer["list"], f"the list post: {offer['list']!r}"
    page.screenshot(path=str(out / "08j-sell-list.png"), full_page=True)
    page.locator("g-sell-page g-tab-bar button").nth(0).click()
    page.locator("g-sell-page .offer").first.click()
    page.wait_for_selector("g-sell-offer-rail", timeout=10000)
    page.locator("g-sell-offer-rail g-tab-bar button").nth(4).click()
    page.wait_for_selector("g-sell-offer-listings .soldsw", timeout=10000)
    page.locator("g-sell-offer-listings .soldsw .track").click()
    page.wait_for_timeout(600)
    page.goto(base + "#/sell")
    page.wait_for_selector("g-sell-page g-tab-bar", timeout=10000)
    page.locator("g-sell-page g-tab-bar button").nth(2).click()
    page.wait_for_timeout(400)
    assert page.locator("g-sell-page g-sell-preview").count() == 0, "a sold offer is still in the list post"
    page.locator("g-sell-page g-tab-bar button").nth(1).click()
    page.wait_for_selector("g-sell-page .offer", timeout=10000)
    offer["preview"] = offer["preview"][:400]
    print("OFFER", json.dumps(offer)[:900], flush=True)
    # ---- an expansion offer: from an expansion in the collection, its base game the game; three copies, one sold ----
    page.goto(base + "#/sell")
    page.wait_for_selector("g-sell-page .newoffer", timeout=10000)
    # each type's search has its own hint (a missing label shows as "[key]")
    for t in ("game", "expansion", "accessories", "insert"):
        page.locator("g-sell-page .newoffer select.type").select_option(t)
        hint = page.locator("g-sell-page g-suggest-field input").get_attribute("placeholder") or ""
        assert hint and not hint.startswith("["), f"the search hint for {t}: {hint!r}"
    # an upgrades offer searches your upgrades, not games
    page.locator("g-sell-page .newoffer select.type").select_option("accessories")
    page.locator("g-sell-page g-suggest-field input").type("Puerto")
    page.wait_for_timeout(300)
    found = deep_texts(page.locator("g-sell-page .suggest .sg"))
    assert not any("Puerto Rico" == x.split("\n")[0] for x in found), f"the upgrades search lists games: {found!r}"
    page.locator("g-sell-page g-suggest-field input").fill("")
    # an insert offer searches your insert models (the Models stage made one for Puerto Rico)
    page.locator("g-sell-page .newoffer select.type").select_option("insert")
    page.locator("g-sell-page g-suggest-field input").type("Puerto")
    page.wait_for_timeout(300)
    found = deep_texts(page.locator("g-sell-page .suggest .sg"))
    assert found and all("Puerto Rico" in x for x in found), f"the insert search: {found!r}"
    page.locator("g-sell-page g-suggest-field input").fill("")
    page.locator("g-sell-page .newoffer select.type").select_option("expansion")
    page.locator("g-sell-page g-suggest-field input").type("Buildings")
    page.wait_for_timeout(300)
    page.locator("g-sell-page .suggest .sg").first.click()
    page.wait_for_timeout(200)
    page.locator("g-sell-page .newoffer button.primary").click()
    page.wait_for_selector("g-sell-offer-page g-sell-preview g-preview-box", timeout=10000)
    page.wait_for_timeout(400)
    exp = {"preview": deep_text(page.locator("g-sell-preview .pv")).replace("\u00a0", " ")[:900]}
    assert "New Buildings" in exp["preview"] and "Puerto Rico" in exp["preview"], f"the expansion offer's preview: {exp['preview']!r}"
    assert "podstawka" in exp["preview"] or "base game" in exp["preview"], f"an expansion says it needs the base game: {exp['preview']!r}"
    assert "Nobles" not in exp["preview"], f"only the expansion picked: {exp['preview']!r}"
    rail = page.locator("g-sell-offer-rail g-tab-bar button")
    rail.nth(1).click()
    page.wait_for_selector("g-sell-offer-price input.copies", timeout=10000)
    page.locator("g-sell-offer-price input.copies").fill("3")
    page.wait_for_timeout(300)
    rail.nth(4).click()
    page.wait_for_selector("g-sell-offer-listings .addsale", timeout=10000)
    page.locator("g-sell-offer-listings .addsale").click()
    page.wait_for_timeout(600)
    exp["sales"] = page.locator("g-sell-offer-listings .sale").count()
    assert exp["sales"] == 1, f"a copy sold: {exp['sales']}"
    page.goto(base + "#/sell")
    page.wait_for_selector("g-sell-page g-tab-bar", timeout=10000)
    page.locator("g-sell-page g-tab-bar button").nth(0).click()
    page.wait_for_selector("g-sell-page .offer", timeout=10000)
    exp["row"] = deep_text(page.locator("g-sell-page .offer").first)
    assert page.locator("g-sell-page .offer .copies").count() == 1, f"an offer with a copy sold is still for sale: {exp['row']!r}"
    page.screenshot(path=str(out / "08k-sell-expansion.png"), full_page=True)
    print("EXPANSION", json.dumps(exp)[:900], flush=True)
