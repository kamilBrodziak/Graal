"""Market › Sales and Models › Tips (off until Settings › Features turns it on): a sale of several copies of an
offer, one without an offer with its cost filled in, PayPal's report read (twice, dates both ways, a wrong file), a tip
typed in."""
from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = ['sell']

HEAD = "Date,Time,Name,Type,Status,Currency,Gross,Fee,Net,Transaction ID,Item Title,Reference Txn ID\n"
READ = """async () => {
    const root = await navigator.storage.getDirectory();
    const d = await (await (await root.getDirectoryHandle('graal')).getDirectoryHandle('profiles')).getDirectoryHandle('Tester');
    return (await (await (await d.getFileHandle('earnings.json')).getFile()).text());
}"""


def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    page, out, base = T.page, T.out, T.base

    def flip(cls):
        page.goto(base + "#/settings/features")
        page.wait_for_timeout(400)
        page.locator(f"g-settings-features g-switch-toggle.{cls} label.switch").click()
        page.wait_for_timeout(800)

    def csv(name, *rows):
        return {"name": name, "mimeType": "text/csv", "buffer": ("\ufeff" + HEAD + "\n".join(rows)).encode("utf-8")}

    # ---- Market › Sales: there with Selling ----
    page.goto(base + "#/sell")
    page.locator("g-market-head .sides button", has_text="Sales").click()
    page.wait_for_selector("g-earnings-sales", timeout=10000)
    assert "active" in page.locator(".appnav [data-nav=market]").get_attribute("class")
    # ---- the copies the sell stage sold are there by themselves ----
    page.wait_for_selector("g-earnings-sales .salerow", timeout=10000)
    before = page.locator("g-earnings-sales .salerow").count()
    page.screenshot(path=str(out / "earnings-sales.png"), full_page=True)

    # ---- an offer with copies left: two sold at once, and that's all ----
    page.locator("g-earnings-sales .record").click()
    src = page.locator("g-earnings-sale-form select.from")
    options = src.locator("option").all_inner_texts()
    several = next((o for o in options if "Expansion" in o), None)
    assert several, f"the offers still for sale: {options}"
    src.select_option(label=several)
    form = page.locator("g-sell-sale-form")
    form.locator("input.price").fill("80")
    assert not form.locator("input.paid").count(), "what it cost isn't typed: the orders have it"
    assert form.locator(".closesw").count(), "copies are left: selling can end here"
    page.screenshot(path=str(out / "earnings-offer-sale.png"), full_page=True)
    form.locator(".line.main input.qty").fill("2")
    form.locator(".line.main input.qty").press("Tab")
    form.locator(".save").click()
    page.wait_for_timeout(700)
    assert page.locator("g-earnings-sales .salerow").count() == before + 2, deep_text(page.locator("g-earnings-sales"))

    # ---- without an offer: a game of yours with three sets of coins (a price put on them here, taken off again) ----
    page.evaluate("""async name => {
        const { rs, bumpData } = await import('/app/reactive-state.js');
        const g = Object.values(rs.bgg.items).find(x => x.name === name);
        globalThis.paidOld = g.paid ? JSON.parse(JSON.stringify(g.paid)) : null;
        g.paid = { price: 300, currency: 'PLN', date: '' };
        // the orders stage may have put it in a bundle, whose price would count instead
        globalThis.bundlesOld = rs.bgg.bundles;
        rs.bgg.bundles = {};
        const { state } = await import('/app/state.js');
        const m = state.models.find(x => x.game === name || x.bggId === g.id);
        globalThis.insertOld = [m, m.stats, rs.settings.filamentPerKg];
        m.stats = { ...m.stats, filament: 500 };
        rs.settings.filamentPerKg = 80;
        globalThis.sleevesOld = [g.sleeves, rs.settings.sleeves];
        rs.settings.sleeves = [{ id: 'xs', brand: 'Test', size: '63x88', perPack: 100, packPrice: 10 }];
        g.sleeves = [{ productId: 'xs', count: 200 }];
        globalThis.thumbOld = g.thumbnail;
        g.thumbnail = '/icons/icon-128.png';
        rs.bgg.extras.xcoins = { id: 'xcoins', baseId: g.id, name: 'Test coins', kind: 'upgrade', paid: { price: 60, qty: 3, currency: 'PLN', date: '' } };
        bumpData();
    }""", T.folder.name)
    page.locator("g-earnings-sales .record").click()
    form = page.locator("g-earnings-sale-form")
    field = form.locator("g-suggest-field input")
    assert not form.locator("g-sell-sale-parts").count(), "nothing picked: no lines yet"
    field.fill(T.folder.name)
    page.wait_for_timeout(300)
    field.press("Enter")
    page.wait_for_timeout(300)
    lines = form.locator(".line:not(.head)")
    ticks = form.locator("g-sell-sale-parts input[type=checkbox]")
    n = ticks.count()
    assert n and lines.count() == n + 1 and all(ticks.nth(i).is_checked() for i in range(n)), deep_text(form)
    # one copy of the game: nothing to type
    assert not lines.first.locator("input").count() and lines.first.locator(".one").inner_text() == "1", deep_text(lines.first)
    coins = form.locator(".line", has_text="Test coins")
    assert lines.first.locator("img.thumb").count() == 1 and coins.locator(".thumb.none").count() == 1, "the game's picture; none for your own entry"
    assert coins.locator("input.qty").input_value() == "3", "every set goes at first"
    page.screenshot(path=str(out / "earnings-parts.png"), full_page=True)
    insert = form.locator(".line", has=page.locator("input[type=checkbox]")).nth(n - 2)
    sleeves = form.locator(".line", has_text="Sleeves")
    assert "with the insert: 40 PLN, with the sleeves: 20 PLN" in deep_text(form), deep_text(form)
    insert.locator("input[type=checkbox]").uncheck()
    page.wait_for_timeout(200)
    assert "the insert:" not in deep_text(form) and "kept" in deep_text(insert), "an insert kept costs the sale nothing"
    for i in range(n):
        ticks.nth(i).uncheck()
    page.wait_for_timeout(200)
    assert "Cost you: 300 PLN" in deep_text(form), deep_text(form)
    coins.locator("input[type=checkbox]").check()
    coins.locator("input.qty").fill("9")
    coins.locator("input.qty").press("Tab")
    assert coins.locator("input.qty").input_value() == "3", "never more than there are"
    coins.locator("input.qty").fill("1")
    coins.locator("input.qty").press("Tab")
    page.wait_for_timeout(200)
    assert "Cost you: 320 PLN" in deep_text(form), deep_text(form)
    form.locator("input.amount").fill("500")
    # the note: a line as wide as the form, more of them once it's clicked
    card = page.locator("g-earnings-sales .card", has=page.locator("table"))
    assert abs(form.locator(".saleform").first.bounding_box()["width"] - card.bounding_box()["width"]) < 2, "as wide as the page's other cards"
    note = form.locator("textarea[name=note]")
    low = note.bounding_box()
    note.click()
    page.wait_for_timeout(200)
    high = note.bounding_box()
    assert low["height"] < 40 < high["height"] and low["width"] > 500, (low, high)
    note.fill("to a friend")
    page.screenshot(path=str(out / "earnings-form.png"), full_page=True)
    form.locator(".save").click()
    page.wait_for_timeout(800)
    table = deep_text(page.locator("g-earnings-sales table"))
    assert "to a friend" in table and "+180" in table and page.locator("g-earnings-sales .salerow").count() == before + 3, table
    assert "with: Test coins" in deep_text(page.locator("g-earnings-sales .salerow", has_text="to a friend")), table
    # ---- the Games page follows: two sets still with the game, the one sold on Previously owned ----
    page.goto(base + "#/games?show=extra:xcoins")
    page.wait_for_selector(".gopen .ptable", timeout=10000)
    mine = deep_text(page.locator(".gopen .ptable tr", has_text="Test coins"))
    assert "× 2" in mine and "the price is for 3" in mine, mine
    page.screenshot(path=str(out / "earnings-games-own.png"), full_page=True)
    page.locator(".ftabs button", has_text="Previously owned").click()
    page.wait_for_timeout(500)
    sold = page.locator(".gtable .grow-row[data-key='l:xcoins']")
    assert f"sold with {T.folder.name}" in deep_text(sold), deep_text(sold)
    assert "Test coins" in deep_text(sold) and "Your upgrade for" in deep_text(sold) and "20 PLN" in deep_text(sold), deep_text(page.locator(".gtable"))
    assert sold.locator("img.gthumb").count() == 1, "your entry on its own has its game's picture"
    sold.locator(".tog").click()
    page.wait_for_timeout(300)
    page.screenshot(path=str(out / "earnings-games-had.png"), full_page=True)
    page.locator(".ftabs button", has_text="Owned").first.click()
    # ---- changed: two sets; then removed: all three are yours again ----
    page.goto(base + "#/sales")
    page.wait_for_selector("g-earnings-sales .salerow", timeout=10000)
    row = page.locator("g-earnings-sales .salerow", has_text="to a friend")
    row.locator(".edit").click()
    # under its row, not on top of the page
    form.wait_for(timeout=5000)
    gap = form.bounding_box()["y"] - (row.bounding_box()["y"] + row.bounding_box()["height"])
    assert form.count() == 1 and abs(gap) < 3 and "editing" in deep_text(row), (gap, deep_text(row))
    form.locator("input.amount").fill("510")
    # the insert and sleeves went after all: added to a sale recorded without them
    insert.locator("input[type=checkbox]").check()
    sleeves.locator("input[type=checkbox]").check()
    page.wait_for_timeout(200)
    assert "Cost you: 380 PLN" in deep_text(form), deep_text(form)
    page.screenshot(path=str(out / "earnings-insert.png"), full_page=True)
    assert coins.locator("input.qty").input_value() == "1" and coins.locator("input.qty").get_attribute("max") == "3", deep_text(coins)
    coins.locator("input.qty").fill("2")
    coins.locator("input.qty").press("Tab")
    form.locator(".save").click()
    page.wait_for_timeout(600)
    changed = deep_text(row)
    assert "510" in changed and "2 × Test coins" in changed and "+110" in changed, changed
    page.screenshot(path=str(out / "earnings-sales-2.png"), full_page=True)
    row.locator(".danger").click()
    ask = page.locator("g-earnings-sales g-confirm-bar")
    ask.locator("button", has_text="Cancel").click()
    assert not ask.count() and row.count() == 1
    row.locator(".danger").click()
    page.screenshot(path=str(out / "earnings-remove.png"), full_page=True)
    ask.locator("button.danger").click()
    page.wait_for_timeout(600)
    assert page.locator("g-earnings-sales .salerow").count() == before + 2
    left = page.evaluate("""async name => {
        const { rs, bumpData } = await import('/app/reactive-state.js');
        const g = Object.values(rs.bgg.items).find(x => x.name === name);
        const left = [rs.bgg.extras.xcoins.sold, rs.bgg.extras.xcoins.kept, Object.keys(g.sold || {}).find(k => !k.includes(':'))].filter(Boolean);
        if (globalThis.paidOld) g.paid = globalThis.paidOld; else delete g.paid;
        if (globalThis.thumbOld) g.thumbnail = globalThis.thumbOld; else delete g.thumbnail;
        rs.bgg.bundles = globalThis.bundlesOld;
        delete rs.bgg.extras.xcoins;
        const [m, stats, perKg] = globalThis.insertOld;
        m.stats = stats;
        rs.settings.filamentPerKg = perKg;
        if (globalThis.sleevesOld[0]) g.sleeves = globalThis.sleevesOld[0]; else delete g.sleeves;
        rs.settings.sleeves = globalThis.sleevesOld[1];
        bumpData();
        return left;
    }""", T.folder.name)
    assert left == [], f"a removed sale leaves nothing behind: {left}"

    # ---- a game previously owned (sold and synced before): found, its expansion gone too is ticked, its price filled in ----
    page.locator("g-earnings-sales .record").click()
    # nothing typed yet: what you had, without a sale, first
    field.click()
    page.wait_for_timeout(300)
    first = deep_texts(form.locator(".suggest .sg"))
    owned = next(i for i, x in enumerate(first) if T.folder.name in x)
    assert "previously owned" in first[0] and any("Zebra Isle" in x for x in first[:owned]), first
    page.screenshot(path=str(out / "earnings-suggest.png"), full_page=True)
    field.fill("Zebra")
    page.wait_for_timeout(300)
    assert "previously owned" in deep_text(form), deep_text(form)
    page.screenshot(path=str(out / "earnings-had.png"), full_page=True)
    field.press("Enter")
    page.wait_for_timeout(200)
    assert form.locator("g-sell-sale-parts input[type=checkbox]").is_checked() and "Tides" in deep_text(form)
    assert "Cost you: 40 PLN" in deep_text(form), deep_text(form)
    form.locator("input.amount").fill("30")
    form.locator(".save").click()
    page.wait_for_timeout(600)
    row = deep_text(page.locator("g-earnings-sales .salerow", has_text="Zebra Isle"))
    assert "with: Tides" in row and "10" in row, row
    # sold now: not among the first any more
    page.locator("g-earnings-sales .record").click()
    field.click()
    page.wait_for_timeout(300)
    after = deep_texts(form.locator(".suggest .sg"))
    assert next(i for i, x in enumerate(after) if "Zebra Isle" in x) >= next(i for i, x in enumerate(after) if "previously owned" not in x) or "Zebra" not in after[0], after
    form.locator(".cancel").click()

    # ---- Games > Previously owned: what it sold for under its total, and the Sale filter ----
    page.goto(base + "#/games")
    page.locator(".ftabs button", has_text="Previously owned").click()
    zebra = page.locator(".gtable .grow-row", has_text="Zebra Isle")
    zebra.wait_for(timeout=10000)
    total = deep_text(zebra.locator(".gtotal"))
    assert "sold for 30 PLN" in total and "lost 10 PLN" in total, total
    page.screenshot(path=str(out / "earnings-games-sold.png"), full_page=True)
    pick = """async (v) => { const { view } = await import('/features/games/view.js'); view.filters = { ...view.filters, sale: v }; }"""
    page.evaluate(pick, ["none"])
    page.wait_for_timeout(300)
    assert not zebra.count() and page.locator(".gtable .grow-row", has_text="Ricochet Robots").count() == 1, deep_text(page.locator(".gtable"))
    assert "No sale recorded" in deep_text(page.locator("g-games-page")), "the filter's chip"
    page.evaluate(pick, ["lost"])
    page.wait_for_timeout(300)
    assert zebra.count() == 1 and not page.locator(".gtable .grow-row", has_text="Ricochet Robots").count()
    page.locator("g-games-page button", has_text="Filters").first.click()
    page.wait_for_timeout(300)
    page.screenshot(path=str(out / "earnings-games-filter.png"))
    page.keyboard.press("Escape")
    # the same in the Total column's menu; Clear there takes it off
    funnel = page.locator(".ghead .th", has_text="Total").locator("button.fn")
    funnel.click()
    menu = page.locator(".colmenu")
    lost = menu.locator("label", has_text="Sold at a loss").locator("input")
    assert lost.is_checked() and "on" in funnel.get_attribute("class").split()
    lost.uncheck()
    menu.locator("label", has_text="No sale recorded").click()
    page.wait_for_timeout(300)
    assert not zebra.count() and page.locator(".gtable .grow-row", has_text="Ricochet Robots").count() == 1
    page.screenshot(path=str(out / "earnings-games-total.png"))
    menu.locator(".mfoot button", has_text="Clear").click()
    page.wait_for_timeout(300)
    assert zebra.count() == 1 and not page.locator(".fchip").count()
    page.locator(".ftabs button", has_text="Owned").first.click()
    page.wait_for_timeout(300)
    funnel.click()
    assert "Without price" in deep_text(menu) and "Sold at" not in deep_text(menu), "only where things were sold"
    page.keyboard.press("Escape")
    page.goto(base + "#/sales")
    page.wait_for_selector("g-earnings-sales .salerow", timeout=10000)

    # ---- the game's offer: one of its expansions kept, on its Listings tab ----
    page.locator("g-earnings-sales .salerow a", has_text=T.folder.name).filter(has_not_text="–").first.click()
    page.wait_for_selector("g-sell-offer-page", timeout=10000)
    page.locator("g-sell-offer-rail button, g-sell-offer-rail a", has_text="Listings").first.click()
    tick = page.locator("g-sell-offer-listings g-sell-sale-parts input[type=checkbox]").first
    tick.uncheck()
    page.wait_for_timeout(600)
    page.screenshot(path=str(out / "earnings-offer-parts.png"), full_page=True)
    page.goto(base + "#/sales")
    page.wait_for_selector("g-earnings-sales .salerow", timeout=10000)
    assert "kept: " in deep_text(page.locator("g-earnings-sales table"))

    # ---- Tips: the report read ----
    code = page.evaluate("async () => (await import('/app/state.js')).state.models[0].tipCode")
    # off until Settings › Features turns it on
    page.goto(base + "#/tips")
    page.wait_for_timeout(500)
    off = deep_text(page.locator("g-page-error"))
    assert "Tips" in off and "turned off" in off, off
    flip("sw-tips")
    page.goto(base + "#/")
    page.locator("g-models-head .sides button", has_text="Tips").click()
    page.wait_for_selector("g-earnings-import input[type=file]", state="attached", timeout=10000)
    assert page.locator("g-earnings-import a.reports").get_attribute("href") == "https://www.paypal.com/reports/dlog"
    page.screenshot(path=str(out / "earnings-import.png"), full_page=True)
    file = page.locator("g-earnings-import input[type=file]")
    report = csv(
        "Download.CSV",
        f'26/05/2026,10:00:00,Jan Kowalski,Donation Payment,Completed,EUR,"10,00","-0,64","9,36",TXN1,"Example insert (Printables, {code})",',
        '27/05/2026,10:00:00,Jan Kowalski,Donation Payment,Completed,EUR,"1,00","-0,38","0,62",TXN2,"Wingspan insert (Printables, k3f9)",',
        '28/05/2026,10:00:00,Jan Kowalski,Donation Payment,Completed,EUR,"13,00","-0,80","12,20",TXN3,Support my inserts,',
        '28/05/2026,10:00:00,Shop,Express Checkout Payment,Completed,EUR,"-5,00","0,00","-5,00",TXN4,A game,',
    )
    for said in ("3 new tips", "no new tips. 3 were here already"):
        file.set_input_files(report)
        page.wait_for_timeout(700)
        assert said in deep_text(page.locator("g-earnings-import .msg")), deep_text(page.locator("g-earnings-import"))
    # a report whose dates can be read two ways asks – unless one before said it; another file says what it hasn't
    page.evaluate("async () => { (await import('/app/reactive-state.js')).rs.earnings.dateOrder = ''; }")
    file.set_input_files(csv("two.csv", '03/04/2026,10:00:00,Jan Kowalski,Donation Payment,Completed,EUR,"2,00","0,00","2,00",TXN5,Support my inserts,'))
    page.locator("g-earnings-import .dmy").click()
    page.wait_for_timeout(600)
    assert "1 new tips" in deep_text(page.locator("g-earnings-import .msg"))
    file.set_input_files({"name": "other.csv", "mimeType": "text/csv", "buffer": b"a,b\n1,2"})
    page.wait_for_timeout(400)
    assert "isn't PayPal's activity report" in deep_text(page.locator("g-earnings-import .msg"))
    saved = page.evaluate(READ)
    assert "Kowalski" not in saved and "TXN" not in saved and '"2026-04-03"' in saved, saved
    page.locator("g-earnings-import .top button").click()
    # ---- the model by its code; the test tip listed, not counted; one through a plain link has no model ----
    assert page.locator("g-earnings-tips .tiprow").count() == 4
    assert page.locator("g-earnings-tips .tiprow a").count() == 1
    text = deep_text(page.locator("g-earnings-tips"))
    assert "test" in text and "Model not known" in text and "Support my inserts" in text, text
    assert "3" == page.locator("g-earnings-tips g-stat-tiles .stat .v").nth(1).inner_text(), text
    # ---- one typed in ----
    page.locator("g-earnings-tips .addtip").click()
    form = page.locator("g-earnings-tip-form")
    form.locator("input.amount").fill("20")
    form.locator("input[name=by]").fill("Revolut")
    form.locator(".save").click()
    page.wait_for_timeout(600)
    assert "Revolut" in deep_text(page.locator("g-earnings-tips table"))
    page.screenshot(path=str(out / "earnings-tips.png"), full_page=True)

    # ---- off again: its tab goes ----
    flip("sw-tips")
    page.goto(base + "#/")
    page.wait_for_selector("g-models-head", timeout=10000)
    assert not page.locator("g-models-head .sides button", has_text="Tips").count()
    print("EARNINGS", {"sales": before}, flush=True)
