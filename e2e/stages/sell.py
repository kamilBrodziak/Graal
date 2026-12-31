"""the Sell page: Consider selling (why, the formula, Keep, Make an offer), an offer from the collection, its price and listing, the list post, sold; an expansion offer, its
copies and sales; the carriers in Settings."""
import json

from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = ["models"]  # the insert search finds the model it made


def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    ctx, page, sw, out, base, folder, import_id = T.ctx, T.page, T.sw, T.out, T.base, T.folder, T.import_id
    # ---- the Sell page: a new offer from the collection, its price and a listing, the list post, sold ----
    page.goto(base + "#/sell")
    page.wait_for_selector("g-sell-page .newoffer", timeout=10000)
    # ---- Consider selling: the one owned game has no strong case, so it shows as the closest; why; the formula, a rule protecting it ----
    tabs = page.locator("g-sell-page g-tab-bar button")
    tabs.filter(has_text="Consider selling").click()
    # marked For trade on BGG it's decided already: not listed, until it isn't marked (put back below)
    page.wait_for_selector("g-sell-consider .cempty", timeout=10000)
    assert "For trade" in deep_text(page.locator("g-sell-consider")), "why a game For trade isn't listed"
    for_trade = """async on => {
        const { rs, bumpData } = await import(chrome.runtime.getURL('app/reactive-state.js'));
        rs.bgg.items['1'].status.fortrade = on;
        bumpData();
    }"""
    page.evaluate(for_trade, False)
    crow = page.locator("g-sell-consider .closest g-sell-consider-row")
    crow.first.wait_for(timeout=10000)
    idea = {"row": deep_text(crow.first)}
    assert crow.count() == 1 and "Puerto" in idea["row"], f"the closest game: {idea['row']!r}"
    crow.locator(".tog").click()
    page.wait_for_timeout(300)
    idea["why"] = deep_text(crow.locator(".copen"))
    assert "Last played" in idea["why"] and "You rated it 8" in idea["why"], f"why it's there: {idea['why']!r}"
    page.locator("g-sell-consider .adjust").click()
    most = page.locator("g-sell-formula .factor[data-factor=dust] .share")
    idea["most"] = deep_text(most)
    assert "% of the score" in idea["most"], f"how much a level counts: {idea['most']!r}"
    page.locator("g-sell-formula .factor[data-factor=dust] button", has_text="Off").click()
    page.wait_for_timeout(200)
    assert deep_text(most) == "not counted", f"a factor turned off: {deep_text(most)!r}"
    # only what's in the middle for a single game is left: 50 of 100
    for factor in ("players", "weight"):
        page.locator(f"g-sell-formula .factor[data-factor={factor}] button", has_text="Off").click()
    anything = page.locator("g-sell-formula .reach button", has_text="Anything")
    anything.click()
    assert page.locator("g-sell-formula .reach").evaluate("e => getComputedStyle(e).position") == "static", "the choice isn't in the popover"
    page.wait_for_timeout(200)
    assert "1" in deep_text(anything), f"how many games it suggests: {deep_text(anything)!r}"
    rated = page.locator("g-sell-formula input[name=rated]")
    rated.fill("8")
    rated.press("Tab")
    page.wait_for_timeout(300)
    assert "protected: rated 8" in deep_text(crow.first), f"a rule protects it: {deep_text(crow.first)!r}"
    rated.fill("")
    rated.press("Tab")
    page.wait_for_timeout(700)
    page.screenshot(path=str(out / "08h-sell-consider.png"), full_page=True)
    assert page.locator("g-sell-consider .suggested g-sell-consider-row").count() == 1, "no longer protected: it's suggested"
    assert page.locator("g-sell-consider-row .cpart[data-factor=dust]").count() == 0, "a factor turned off still counts"
    idea["saved"] = page.evaluate("""async () => {
        const c = await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle('graal')).getDirectoryHandle('profiles')).getDirectoryHandle('Tester');
        return JSON.parse(await (await (await c.getFileHandle('settings.json')).getFile()).text()).sellFormula;
    }""")
    assert idea["saved"]["levels"]["dust"] == "off" and idea["saved"]["suggest"] == "any" and idea["saved"]["rules"]["rated"] is None, f"the formula saved: {idea['saved']}"
    page.locator("g-sell-formula .reset").click()
    page.locator("g-sell-formula .done").click()
    assert not page.locator("g-sell-formula").is_visible(), "Done leaves What counts open"
    page.locator("g-sell-consider-row .keep").click()
    page.wait_for_timeout(300)
    assert page.locator("g-sell-consider-row").count() == 0, "a kept game is still suggested"
    page.locator("g-sell-consider .lists button", has_text="Kept").click()
    page.locator("g-sell-consider-row .again").click()
    page.locator("g-sell-consider .lists button", has_text="Played").first.click()
    # Make an offer opens it; the game with an offer isn't listed any more; the offer deleted, it's back
    page.locator("g-sell-consider-row button.offer").click()
    page.wait_for_selector("g-sell-offer-contents .chip.item", timeout=10000)
    offer_url = page.url
    page.goto(base + "#/sell")
    page.wait_for_selector("g-sell-consider .cempty", timeout=10000)
    page.goto(offer_url)
    page.wait_for_selector("g-sell-offer-contents .chip.item", timeout=10000)
    page.locator("g-sell-offer-page .acts g-menu-button.more button").first.click()
    page.locator("g-sell-offer-page .acts g-menu-button.more button.danger").click()
    page.locator("g-sell-offer-page g-confirm-bar button.danger").click()
    page.wait_for_selector("g-sell-consider-row", timeout=10000)
    page.evaluate(for_trade, True)
    print("CONSIDER", json.dumps(idea)[:900], flush=True)
    tabs.filter(has_text="For sale").click()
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
    offer = {"items": deep_texts(page.locator("g-sell-offer-contents .chip"))}
    assert any("New Buildings" in x for x in offer["items"]), f"the offer's items from the collection: {offer['items']!r}"
    rail = page.locator("g-sell-offer-rail g-tab-bar button")
    offer["tabs"] = rail.all_inner_texts()
    todo = page.locator("g-sell-offer-todo li")
    offer["todo"] = deep_texts(todo)
    assert len(offer["todo"]) >= 3, f"what's open before it goes up: {offer['todo']}"
    page.locator("g-sell-offer-price input.total").fill("250")
    page.wait_for_timeout(200)
    assert page.locator("g-sell-offer-todo li[data-todo=price]").count() == 0, "a price typed is still asked for"
    page.locator("g-sell-offer-todo li[data-todo=complete] .yes").click()
    # a chip's menu: a note, shown on it; left out; put back from + Add (the game's things not listed)
    chip = page.locator("g-sell-offer-contents .chip.item", has_text="New Buildings")
    chip.click()
    menu = page.locator("g-sell-offer-contents .menu:visible")
    menu.locator("input[name=note]").fill("unpunched")
    page.wait_for_timeout(200)
    assert "unpunched" in deep_text(chip), "a chip's note isn't on it"
    page.screenshot(path=str(out / "08i-sell-offer-chip.png"))
    menu.locator(".leaveout").click()
    page.wait_for_timeout(200)
    assert chip.count() == 0, "left out of the offer: still listed"
    page.locator("g-sell-offer-contents .chips .add").click()
    menu.locator(".cand", has_text="New Buildings").click()
    page.wait_for_timeout(200)
    assert chip.count() == 1, "+ Add doesn't put it back"
    offer["ticks"] = deep_text(page.locator("g-sell-offer-condition g-sell-offer-inputs"))
    assert "Freshly printed" not in offer["ticks"] and "Smoke-free" in offer["ticks"], f"an insert's tick on a game: {offer['ticks']!r}"
    # one line: a set, copies, exchange; Change opens it
    options = page.locator("g-sell-offer-options")
    assert "1 copy" in deep_text(options) and "No exchange" in deep_text(options), f"the options' line: {deep_text(options)!r}"
    # delivery: the carriers you use, a size, its dimensions under it, a price
    sent = page.locator("g-sell-offer-delivery")
    sent.locator(".change").click()
    way = sent.locator(".way[data-carrier=inpostLocker]")
    way.locator("g-tab-bar button", has_text="C").click()
    page.wait_for_timeout(200)
    offer["way"] = deep_text(way)
    assert "41 × 38 × 64 cm" in offer["way"] and way.locator(".money input").input_value() == "20.49", f"the size picked: {offer['way']!r}"
    assert way.locator(".dims").count() == 1, "only the picked size's dimensions show"
    offer["currency"] = page.locator("g-sell-offer-price select.currency").input_value()
    assert offer["currency"] == "PLN", f"a new offer's currency: {offer['currency']!r}"
    page.wait_for_timeout(600)
    page.screenshot(path=str(out / "08i-sell-offer.png"), full_page=True)
    page.locator("g-sell-offer-listings .address").first.click()
    page.locator("g-sell-offer-listings input.listing").first.fill("https://example.com/listing/1")
    page.locator("g-sell-offer-listings input.listing").first.press("Tab")
    page.keyboard.press("Escape")
    page.wait_for_timeout(600)
    assert page.locator("g-sell-offer-listings .site.on a").count() == 1 and not todo.count(), "listed: a link, nothing more to do before it goes up"
    offer["preview"] = deep_text(page.locator("g-sell-preview .pv")).replace("\u00a0", " ")
    assert "Paczkomat InPost – 20,49 zł" in offer["preview"], f"the carrier in the listing: {offer['preview']!r}"
    offer["preview"] = deep_text(page.locator("g-sell-preview .pv")).replace(" ", " ")
    assert "250 zł" in offer["preview"] and "New Buildings" in offer["preview"] and "Nobles" not in offer["preview"], f"the offer's preview (a preordered expansion left out): {offer['preview'][:900]!r}"
    plays = page.locator("g-sell-offer-condition g-sell-offer-plays")
    offer["plays"] = deep_text(plays)
    plays.locator("button", has_text="Exact plays").click()
    plays.locator("input[name=plays]").fill("7")
    page.wait_for_timeout(400)
    assert "7 partii" in deep_text(page.locator("g-sell-preview .pv")).replace("\u00a0", " "), "the exact number of plays isn't in the preview"
    plays.locator("button", has_text="New in shrink").click()
    page.wait_for_timeout(600)
    assert "folii" in deep_text(page.locator("g-sell-preview .pv")), "a ticked condition isn't in the preview"
    # Description: a card per section of the template for this type of offer, listed under the tab in the rail; a section
    # picked is outlined in the preview; what's typed in its finished text is the offer's; Back to the template drops it
    rail.nth(1).click()
    page.wait_for_selector("g-sell-offer-section", timeout=10000)
    offer["outline"] = deep_texts(page.locator("g-sell-offer-rail .outline .oi"))
    assert len(offer["outline"]) >= 5 and page.locator("g-sell-offer-section").count() == len(offer["outline"]), f"the Description sections: {offer['outline']}"
    page.locator("g-sell-offer-rail .outline .oi", has_text="Delivery").first.click()
    page.wait_for_timeout(400)
    assert page.locator("g-sell-preview .blk.cur[data-sid='delivery']").count() == 1, "the section picked isn't outlined in the preview"
    card = page.locator("g-sell-offer-section[data-sid='closing']")
    surface = card.locator("g-template-editor .surface")
    surface.click()
    page.keyboard.press("Control+End")
    page.keyboard.type(" Napisz!")
    page.wait_for_timeout(1200)
    assert "Napisz!" in deep_text(page.locator("g-sell-preview .pv")), "what's typed in the finished text isn't in the preview"
    assert card.locator(".totemplate").count() == 1, "the offer's own text: Back to the template"
    price = page.locator("g-sell-offer-section[data-sid='price'] g-template-editor .surface")
    about = page.locator("g-sell-offer-section[data-sid='about']")
    about.locator("g-menu-button.more button").first.click()
    about.locator("g-menu-button.more .menu button").first.click()
    ticks = about.locator("g-sell-offer-inputs label.it")
    offer["about"] = deep_texts(ticks)
    assert any("3–5 players" in x for x in offer["about"]) and not any("…" in x for x in offer["about"]), f"the ticks' names: {offer['about']}"
    about.screenshot(path=str(out / "08i3-sell-offer-about.png"))
    offer["priceText"] = deep_text(price).replace("\u00a0", " ")
    assert "250 zł" in offer["priceText"], f"the finished text shows the price: {offer['priceText']!r}"
    offer["own"] = page.evaluate("""async () => {
        const c = await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle('graal')).getDirectoryHandle('profiles')).getDirectoryHandle('Tester');
        const s = JSON.parse(await (await (await c.getFileHandle('sell.json')).getFile()).text());
        const o = Object.values(s.offers).find(x => x.sections?.closing);
        return { played: [o?.played, o?.typed?.played], closing: o?.sections?.closing };
    }""")
    assert offer["own"]["played"] == ["new", True] and offer["own"]["closing"].get("base") and "Napisz!" in offer["own"]["closing"]["langs"]["pl"], f"the offer saved: {offer['own']}"
    page.screenshot(path=str(out / "08i2-sell-offer-description.png"), full_page=True)
    page.goto(base + "#/sell")
    page.wait_for_selector("g-sell-page .offer", timeout=10000)
    offer["row"] = deep_text(page.locator("g-sell-page .offer").first)
    assert "250" in offer["row"], f"the offers list: {offer['row']!r}"
    page.locator("g-sell-page g-tab-bar button", has_text="List post").click()
    page.wait_for_selector("g-sell-page g-sell-preview g-preview-box", timeout=10000)
    offer["list"] = deep_text(page.locator("g-sell-page g-sell-preview .pv")).replace(" ", " ")[:900]
    assert "250 zł" in offer["list"], f"the list post: {offer['list']!r}"
    page.screenshot(path=str(out / "08j-sell-list.png"), full_page=True)
    page.locator("g-sell-page g-tab-bar button", has_text="For sale").click()
    page.locator("g-sell-page .offer").first.click()
    page.wait_for_selector("g-sell-offer-rail", timeout=10000)
    # ---- Record a sale… at the top of the offer: a popup; one copy, so it's sold; removed under the listings, it's for sale again ----
    page.locator("g-sell-offer-page .recordsale").click()
    popup = page.locator("g-sell-sale-dialog")
    assert not popup.locator("input.count").count() and not popup.locator(".closesw").count(), "one copy: nothing to count or end"
    assert popup.locator("input.price").input_value() == "250" and "each" not in deep_text(popup)
    page.screenshot(path=str(out / "08j-record-sale.png"))
    page.keyboard.press("Escape")
    page.wait_for_timeout(200)
    assert not popup.count() and page.locator("g-sell-offer-page .recordsale").count() == 1, "Esc records nothing"
    page.locator("g-sell-offer-page .recordsale").click()
    popup.locator(".save").click()
    page.wait_for_timeout(500)
    assert not popup.count() and not page.locator("g-sell-offer-page .recordsale").count(), "sold: nothing left to record"
    page.locator("g-sell-offer-listings .correct").click()
    page.locator("g-sell-offer-listings .removesale").click()
    page.wait_for_timeout(300)
    assert page.locator("g-sell-offer-page .recordsale").count() == 1, "the sale removed: for sale again"
    # ---- the same from the offers list ----
    page.goto(base + "#/sell")
    page.locator("g-sell-page .offer .recordsale").first.click()
    popup.locator(".save").click()
    page.wait_for_timeout(600)
    page.wait_for_selector("g-sell-page g-tab-bar", timeout=10000)
    page.locator("g-sell-page g-tab-bar button", has_text="List post").click()
    page.wait_for_timeout(400)
    assert page.locator("g-sell-page g-sell-preview").count() == 0, "a sold offer is still in the list post"
    page.goto(base + "#/sales")
    page.wait_for_selector("g-earnings-sales .salerow a", timeout=10000)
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
    page.locator("g-sell-offer-options .change").click()
    page.locator("g-sell-offer-options input.copies").fill("3")
    page.wait_for_timeout(300)
    page.locator("g-sell-offer-page .recordsale").click()
    page.locator("g-sell-sale-dialog .save").click()
    page.wait_for_timeout(600)
    exp["sales"] = page.locator("g-sell-offer-listings .sale").count()
    assert exp["sales"] == 1, f"a copy sold: {exp['sales']}"
    page.goto(base + "#/sell")
    page.wait_for_selector("g-sell-page g-tab-bar", timeout=10000)
    page.locator("g-sell-page g-tab-bar button", has_text="For sale").click()
    page.wait_for_selector("g-sell-page .offer", timeout=10000)
    page.screenshot(path=str(out / "08k-sell-list-row.png"))
    exp["row"] = deep_text(page.locator("g-sell-page .offer").first)
    assert page.locator("g-sell-page .offer .copies").count() == 1, f"an offer with a copy sold is still for sale: {exp['row']!r}"
    page.screenshot(path=str(out / "08k-sell-expansion.png"), full_page=True)
    print("EXPANSION", json.dumps(exp)[:900], flush=True)
    # ---- Settings › Delivery: a carrier used, a price of your own, back to Graal's, removed and put back, one of your own ----
    page.goto(base + "#/settings/delivery")
    page.wait_for_selector("g-settings-delivery .carrier", timeout=10000)
    orlen = page.locator("g-settings-delivery .carrier[data-carrier=orlen]")
    orlen.locator("g-switch-toggle").first.click()
    orlen.locator(".edit").click()
    orlen.locator("input[name=price]").first.fill("12")
    orlen.locator("input[name=price]").first.press("Tab")
    page.wait_for_timeout(300)
    page.screenshot(path=str(out / "08l-settings-delivery.png"), full_page=True)
    assert "12" in deep_text(orlen.locator(".prices")) and orlen.locator(".reset").count() == 1, f"a price of your own: {deep_text(orlen)!r}"
    orlen.locator(".reset").click()
    page.wait_for_timeout(300)
    assert "13.49" in deep_text(orlen.locator(".prices")), f"back to Graal's price: {deep_text(orlen)!r}"
    orlen.locator(".takeoff").click()
    page.wait_for_timeout(200)
    assert orlen.count() == 0, "a removed carrier is still listed"
    page.locator("g-settings-delivery .removed").click()
    page.locator("g-settings-delivery .putback").click()
    page.wait_for_timeout(200)
    assert orlen.count() == 1, "Put back"
    page.locator("g-settings-delivery .newname").fill("A friend's van")
    page.locator("g-settings-delivery .addown").click()
    page.wait_for_timeout(900)
    saved = page.evaluate("""async () => {
        const c = await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle('graal')).getDirectoryHandle('profiles')).getDirectoryHandle('Tester');
        return JSON.parse(await (await (await c.getFileHandle('delivery.json')).getFile()).text()).carriers;
    }""")
    assert saved["orlen"] == {"on": True} and any(x.get("name") == "A friend's van" for x in saved.values()), f"delivery.json: {saved}"
