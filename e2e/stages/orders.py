"""order capture on stub shops (again, a bundle), the Orders page, editing and pasting an order, a site profile."""
import json

from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = ['games']


def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    ctx, page, sw, out, base, folder, import_id = T.ctx, T.page, T.sw, T.out, T.base, T.folder, T.import_id
    bought_rows = v["bought_rows"]
    # ---- order capture on a shop page: the panel reads the order, the app applies the purchases ----
    shop = ctx.new_page()
    shop.route("**/*", lambda r: r.fulfill(status=200, body=STUB_SHOP, content_type="text/html; charset=utf-8") if r.request.url.startswith("https://www.printables.com/") else (r.abort() if r.request.url.startswith("http") else r.continue_()))
    shop.goto("https://www.printables.com/shop-order-test")
    shop.wait_for_timeout(1500)
    # what the right-click menu / shortcut does (automation can't click Chrome's menu)
    sw.evaluate("""async () => {
        const [t] = await chrome.tabs.query({ url: 'https://www.printables.com/shop-order-test' });
        await chrome.scripting.executeScript({ target: { tabId: t.id }, files: ['core/page/panel-frame.js', 'core/page/picker.js', 'features/orders/page/snapshot.js', 'features/orders/page/shop.js'] });
    }""")
    shop.wait_for_timeout(2500)
    sframe = next((f for f in shop.frames if "capture.html" in f.url), None)
    capture = {"panel": bool(sframe)}
    if sframe:
        # the order as a receipt: a row per line; clicking one opens it under the row
        lines = sframe.locator(".rows .row")
        capture["lines"] = lines.count()
        capture["choices"], capture["names"] = [], []
        for i in range(lines.count()):
            sframe.locator(".rows .row").nth(i).click()
            shop.wait_for_timeout(150)
            le = sframe.locator(".rows .lopen").nth(i)
            capture["choices"].append(deep_text(le.locator("g-item-picker .field")))
            # the name field only while it's nothing of yours; else the page's words under the head
            capture["names"].append((le.locator(".lname").input_value() if le.locator(".lname").count() else deep_text(le.locator(".onpage"))))
        capture["date"] = sframe.locator(".rh-r input[type=date]").input_value()
        capture["total"] = deep_text(sframe.locator("g-receipt-totals .rl", has_text="Total paid").locator(".v"))
        print("CAPTURE", json.dumps(capture), ascii(deep_text(sframe.locator("g-capture-panel"))[:600]), flush=True)
        # the sleeves: a universal upgrade, named in the line's own name field
        le = sframe.locator(".rows .lopen").nth(2)
        # "Saves as": one search – nothing until you type, then at most three games and "＋ New universal upgrade"
        le.locator("g-item-picker .field").click()
        shop.wait_for_timeout(150)
        capture["pickerEmpty"] = le.locator("g-item-picker .grp").count()
        le.locator("g-item-picker input").type("p")
        shop.wait_for_timeout(200)
        capture["pickerGroups"] = le.locator("g-item-picker .grp").count()
        assert capture["pickerEmpty"] == 0 and 1 <= capture["pickerGroups"] <= 3, f"Saves as search: {capture['pickerEmpty']} groups before typing, {capture['pickerGroups']} after"
        le.locator("g-item-picker button", has_text="New universal upgrade").click()
        shop.wait_for_timeout(200)
        le.locator(".lname").fill("Sleeves 63.5x88")
        # an extra line: its name in Polish (the kind + text line)
        le.locator(".head .ib", has_text="⑂").click()
        shop.wait_for_timeout(150)
        capture["extraKinds"] = le.locator(".xline select").first.evaluate("s => [...s.options].map(o => o.text)")
        le.locator(".xline select").first.select_option("name:pl")
        shop.wait_for_timeout(150)
        le.locator(".xline input[type=text]").first.fill("Koszulki 63.5x88")
        shop.wait_for_timeout(300)
        capture["calc"] = deep_texts(sframe.locator(".rl.total"))
        capture["sum"] = deep_text(sframe.locator("g-receipt-totals"))
        shop.screenshot(path=str(out / "06h-capture.png"))
        # resize from the corner grip: remembered in the extension's storage; ↺ resets it
        fr = shop.locator("iframe").last.bounding_box()
        capture["defaultSize"] = [round(fr["width"]), round(fr["height"])]
        shop.mouse.move(fr["x"] + fr["width"] - 5, fr["y"] + fr["height"] - 5)
        shop.mouse.down()
        shop.mouse.move(fr["x"] + fr["width"] - 305, fr["y"] + fr["height"] - 105, steps=5)
        shop.mouse.up()
        shop.wait_for_timeout(400)
        fr2 = shop.locator("iframe").last.bounding_box()
        capture["resized"] = [round(fr2["width"]), round(fr2["height"])]
        capture["savedRect"] = sw.evaluate("async () => (await chrome.storage.local.get('shopPanelRect')).shopPanelRect")
        capture["receiptWidth"] = sframe.locator(".rcpt").evaluate("e => Math.round(e.getBoundingClientRect().width)")
        # the bottom-left grip: the right edge stays, the left edge follows
        shop.mouse.move(fr2["x"] + 10, fr2["y"] + fr2["height"] - 10)
        shop.mouse.down()
        shop.mouse.move(fr2["x"] - 90, fr2["y"] + fr2["height"] - 10, steps=5)
        shop.mouse.up()
        shop.wait_for_timeout(400)
        fr4 = shop.locator("iframe").last.bounding_box()
        capture["leftResized"] = [round(fr4["width"] - fr2["width"]), round(fr4["x"] + fr4["width"] - fr2["x"] - fr2["width"])]
        # captured again: the same script reopens it at the remembered size
        capture["grips"] = shop.locator("div[data-mg-grip]").count()
        shop.screenshot(path=str(out / "06h2-capture-resized.png"))
        # ↺ Reset is in the header's ⋯ menu
        sframe.locator("g-capture-tools .mb button[slot=trigger]").click()
        sframe.locator("g-capture-tools .menu button", has_text="Reset").click()
        shop.wait_for_timeout(400)
        fr3 = shop.locator("iframe").last.bounding_box()
        capture["afterReset"] = [round(fr3["width"]), round(fr3["height"]), sw.evaluate("async () => !!(await chrome.storage.local.get('shopPanelRect')).shopPanelRect")]
        # the app tab on the Games page, its page element marked: the order the panel saves shows in place
        page.goto(base + "#/games")
        page.wait_for_timeout(800)
        page.evaluate("document.querySelector('#view > g-games-page').__kept = true")
        sframe.locator(".savebar button.save").click()
        shop.wait_for_timeout(2000)
        capture["status"] = deep_text(sframe.locator(".savebar .status"))
        page.wait_for_timeout(800)
        kept = page.evaluate("!!document.querySelector('#view > g-games-page')?.__kept")
        assert kept, "the Games page was drawn anew after the panel's save (should refresh in place)"
        # the save left a practice page (teaching) in the config folder's training/<host>/, without personal details
        shop.wait_for_timeout(800)
        capture["practice"] = page.evaluate("""async () => {
            const root = await navigator.storage.getDirectory();
            const cfg = await (await (await root.getDirectoryHandle('graal')).getDirectoryHandle('profiles')).getDirectoryHandle('Tester');
            const out = [];
            try {
                const tr = await cfg.getDirectoryHandle('training');
                for await (const [host, d] of tr.entries())
                    for await (const [name, f] of d.entries()) {
                        const p = JSON.parse(await (await f.getFile()).text());
                        out.push({ host, name, kept: p.saved.lines.filter((l) => l.keep).length, lines: p.lines.length });
                    }
            } catch (e) { out.push(String(e)); }
            return out;
        }""")
    shop.close()
    page.wait_for_timeout(1500)
    capture["applied"] = page.evaluate("""async () => {
        const root = await navigator.storage.getDirectory();
        const cfg = await (await (await root.getDirectoryHandle('graal')).getDirectoryHandle('profiles')).getDirectoryHandle('Tester');
        const read = async (name) => JSON.parse(await (await (await cfg.getFileHandle(name)).getFile()).text());
        const db = await read('bgg.json');
        // orders live in orders.json (bgg.json keeps none)
        const orders = await read('orders.json');
        return { exp: db.items['2'].paid, extras: Object.values(db.extras).map(x => [x.name, x.kind, x.baseId, x.paid && x.paid.price, x.names]), orders: Object.values(orders).map(o => [o.shop, o.shipping, o.items.length, o.total]), ordersInBgg: !!db.orders };
    }""")

    # ---- the same order captured again: recognised, its saved items preselected ----
    shop = ctx.new_page()
    shop.route("**/*", lambda r: r.fulfill(status=200, body=STUB_SHOP, content_type="text/html; charset=utf-8") if r.request.url.startswith("https://www.printables.com/") else (r.abort() if r.request.url.startswith("http") else r.continue_()))
    shop.goto("https://www.printables.com/shop-order-test")
    shop.wait_for_timeout(1500)
    sw.evaluate("""async () => {
        const [t] = await chrome.tabs.query({ url: 'https://www.printables.com/shop-order-test' });
        await chrome.scripting.executeScript({ target: { tabId: t.id }, files: ['core/page/panel-frame.js', 'core/page/picker.js', 'features/orders/page/snapshot.js', 'features/orders/page/shop.js'] });
    }""")
    shop.wait_for_timeout(2500)
    kframe = next((f for f in shop.frames if "capture.html" in f.url), None)
    if kframe:
        capture["again"] = {"known": deep_text(kframe.locator(".rh-note")) if kframe.locator(".rh-note").count() else None, "list": [x.replace(chr(10), " / ") for x in deep_texts(kframe.locator(".rows .row"))]}
        # "Why?" (the panel's header): the reader's trace, grouped by stage
        kframe.locator("g-capture-tools .mb button[slot=trigger]").click()
        kframe.locator("g-capture-tools .menu button", has_text="Why?").click()
        kframe.wait_for_timeout(200)
        capture["why"] = deep_text(kframe.locator(".why"))[:600] if kframe.locator(".why").count() else None
    shop.close()

    # ---- a bundle: its products become its contents (matched, or new upgrades) ----
    shop = ctx.new_page()
    shop.route("**/*", lambda r: r.fulfill(status=200, body=STUB_BUNDLE, content_type="text/html; charset=utf-8") if r.request.url.startswith("https://www.printables.com/") else (r.abort() if r.request.url.startswith("http") else r.continue_()))
    shop.goto("https://www.printables.com/shop-bundle-test")
    shop.wait_for_timeout(1500)
    sw.evaluate("""async () => {
        const [t] = await chrome.tabs.query({ url: 'https://www.printables.com/shop-bundle-test' });
        await chrome.scripting.executeScript({ target: { tabId: t.id }, files: ['core/page/panel-frame.js', 'core/page/picker.js', 'features/orders/page/snapshot.js', 'features/orders/page/shop.js'] });
    }""")
    shop.wait_for_timeout(2500)
    bframe = next((f for f in shop.frames if "capture.html" in f.url), None)
    bundle = {"panel": bool(bframe)}
    if bframe:
        bl = bframe.locator(".rows .row")
        bundle["lines"] = bl.count()
        bl.first.click()
        shop.wait_for_timeout(200)
        le = bframe.locator(".rows .lopen").first
        # a bundle line: its name (no "Saves as", no game: its items say it), its items as a tree under its price
        bundle["choice"] = le.locator(".lname").input_value()
        bundle["contents"] = [deep_text(r.locator(".trow .tn")) for r in bframe.locator(".titem").all()]
        bundle["variants"] = [r.locator(".xline input[type=text]").first.input_value() if r.locator(".xline").count() else "" for r in bframe.locator(".titem").all()]
        n_items = len(bundle["contents"])
        # a line dragged onto the bundle's drop zone becomes one of its items; ↥ takes it out, its price back
        n_rows = bframe.locator(".rows .row").count()
        bframe.locator(".rows .row", has_text="Sleeve Pack").drag_to(le.locator(".drop"))
        shop.wait_for_timeout(300)
        bundle["dragged"] = [bframe.locator(".titem").count() - n_items, n_rows - bframe.locator(".rows .row").count()]
        bframe.locator(".titem").last.locator(".acts button", has_text="↥").click()
        shop.wait_for_timeout(300)
        out_le = bframe.locator(".rows .lopen").nth(1)
        bundle["takenOut"] = [bframe.locator(".titem").count() - n_items, out_le.locator(".nums input[type=number]").nth(1).input_value()]
        assert bundle["dragged"] == [1, 1] and bundle["takenOut"] == [0, "5"], f"drag into a bundle / take out: {bundle['dragged']} {bundle['takenOut']}"
        # ⋯ Mixed currencies: a currency select per line, for the discount and the shipping; off again
        bframe.locator("g-capture-tools .mb button[slot=trigger]").click()
        bframe.locator("g-capture-tools .menu button", has_text="Mixed currencies").click()
        shop.wait_for_timeout(200)
        bundle["mixed"] = bframe.locator("select.cur").count()
        assert bundle["mixed"] >= 3, f"mixed currencies: {bundle['mixed']} currency selects"
        bframe.locator("g-capture-tools .mb button[slot=trigger]").click()
        bframe.locator("g-capture-tools .menu button", has_text="Mixed currencies").click()
        shop.wait_for_timeout(200)
        shop.screenshot(path=str(out / "06i-bundle.png"))
        shop.emulate_media(color_scheme="dark")
        shop.wait_for_timeout(300)
        shop.screenshot(path=str(out / "06j-bundle-dark.png"))
        shop.emulate_media(color_scheme="light")
        bframe.locator(".savebar button.save").click()
        shop.wait_for_timeout(2000)
    shop.close()
    page.wait_for_timeout(1500)
    bundle["applied"] = page.evaluate("""async () => {
        const root = await navigator.storage.getDirectory();
        const f = await (await (await (await root.getDirectoryHandle('graal')).getDirectoryHandle('profiles')).getDirectoryHandle('Tester')).getFileHandle('bgg.json');
        const db = JSON.parse(await (await f.getFile()).text());
        return Object.values(db.bundles || {}).map(b => ({ name: b.name, baseId: b.baseId, paid: b.paid && [b.paid.price, b.paid.currency, b.paid.shipping], items: b.items.map(m => m.kind === 'bgg' ? db.items[m.id].name : db.extras[m.id].name + ' (' + db.extras[m.id].kind + ')') }));
    }""")
    capture["bundle"] = bundle
    page.goto(base + "#/games")
    page.wait_for_timeout(1000)
    bought_rows()
    box = page.locator(".gopen .ptable")
    bundle["block"] = {
        "bundle": [first_line(t) for t in deep_texts(box.locator("tr.bundle"))],
        "rows": [first_line(t) for t in deep_texts(box.locator("tr.inb"))],
        "table": deep_text(box)[:400],
    }
    page.locator(".gopen").screenshot(path=str(out / "09c-bundle-block.png"))
    page.goto(base + "#/orders")
    page.wait_for_timeout(800)
    page.locator(".order .ohead").first.click()
    page.wait_for_timeout(300)
    capture["ordersPage"] = deep_text(page.locator(".olist"))[:600]
    capture["ordersTiles"] = deep_text(page.locator("g-orders-page g-stat-tiles"))[:300]
    page.screenshot(path=str(out / "09d-orders.png"), full_page=True)
    # the Filters panel: an amount and what's in the orders, then a column's menu
    order_rows = page.locator("g-order-row")
    all_orders = order_rows.count()
    orders_panel = page.locator("g-orders-page g-filter-panel")
    orders_panel.locator("button.fbtn").click()
    orders_panel.locator("g-tab-bar button", has_text="Amounts").click()
    orders_panel.locator("[data-filter=paid] input").first.fill("1000000")
    orders_panel.locator("[data-filter=paid] input").first.press("Tab")
    page.wait_for_timeout(300)
    assert order_rows.count() == 0, "no order cost a million"
    # saved, its amount stays in the currency it was typed in: applying goes back to it
    orders_panel.locator(".ffoot button", has_text="Save filters").click()
    page.keyboard.type("A million")
    page.keyboard.press("Enter")
    page.keyboard.press("Escape")
    page.locator("g-orders-page select.cur").select_option("EUR")
    page.wait_for_timeout(300)
    orders_panel.locator("button.fbtn").click()
    million = deep_text(orders_panel.locator(".fset"))
    assert "A million" in million and "PLN" in million and "EUR" not in million, million
    orders_panel.locator(".fset button", has_text="Apply").click()
    page.wait_for_timeout(300)
    assert page.locator("g-orders-page select.cur").input_value() == "PLN" and order_rows.count() == 0
    orders_panel.locator("button.fbtn").click()
    orders_panel.locator(".ffoot button", has_text="Clear all").click()
    orders_panel.locator("g-tab-bar button", has_text="What's in it").click()
    orders_panel.locator("[data-filter=contents] button", has_text="Bundles").click()
    page.wait_for_timeout(300)
    page.screenshot(path=str(out / "09d2-orders-filters.png"))
    assert 0 < order_rows.count() <= all_orders and "Bundles" in deep_text(orders_panel.locator("g-filter-chips")), order_rows.count()
    orders_panel.locator(".ffoot button", has_text="Clear all").click()
    page.keyboard.press("Escape")
    page.locator(".olist .th", has_text="Shop").locator("button.fn").click()
    page.locator(".colmenu label").first.click()
    page.wait_for_timeout(300)
    assert 0 < order_rows.count() and page.locator(".fchip").count() == 1
    page.locator(".colmenu .mfoot button", has_text="Clear").click()
    page.wait_for_timeout(300)
    assert order_rows.count() == all_orders
    # the order read (its receipt), then ✎: the same receipt editable in place; left without saving
    page.locator(".order .oacts button", has_text="✎").first.click()
    page.locator(".order.editing .rows .row").first.wait_for(timeout=10000)
    capture["orderEdit"] = {
        "lines": deep_text(page.locator(".order.editing .rows"))[:300],
        "link": page.locator(".order.editing .rh-wide input[type=url]").input_value(),
        "title": deep_text(page.locator(".order.editing .editbar")),
    }
    page.screenshot(path=str(out / "09e-order-edit.png"))
    page.locator(".order.editing .savebar button", has_text="Cancel").click()
    page.wait_for_selector(".order.editing", state="detached", timeout=5000)
    # an order's discount: its items show their full price crossed out; "Not completed", its tab, and completed again
    row0 = page.locator("g-order-row").first
    order_id = row0.locator(".order").get_attribute("data-order")
    before = page.evaluate("async id => { const { state } = await import('/app/state.js'); return JSON.stringify(state.bgg.orders[id]); }", order_id)
    row0.locator(".oacts button", has_text="✎").click()
    editing = page.locator(".order.editing")
    editing.locator(".rows .row").first.wait_for(timeout=10000)
    editing.locator("g-receipt-totals .rl", has_text="Order discount").locator("input[type=number]").fill("5")
    editing.locator(".unfin input[type=checkbox]").check()
    editing.locator(".unfin input[type=text]").fill("shipping to pay")
    assert editing.locator(".rows .amt s").count() > 0, "the full price is crossed out"
    page.screenshot(path=str(out / "09e2-order-discount.png"))
    editing.locator(".savebar button.save").click()
    page.wait_for_selector(".order.editing", state="detached", timeout=10000)
    tabs = page.locator("g-orders-page g-tab-bar").first
    tabs.locator("button", has_text="Not completed").click()
    page.wait_for_timeout(300)
    assert page.locator("g-order-row").count() == 1
    saved = page.evaluate("async id => { const { state } = await import('/app/state.js'); const o = state.bgg.orders[id]; return [o.discount, o.unfinishedNote]; }", order_id)
    assert saved == [5, "shipping to pay"], saved
    page.screenshot(path=str(out / "09e3-not-completed.png"))
    page.locator("g-order-row button.done").click()
    page.wait_for_timeout(500)
    assert page.locator("g-order-row").count() == 0 and "Every order is completed" in deep_text(page.locator(".olist"))
    tabs.locator("button", has_text="All orders").click()
    page.evaluate("""async ([id, was]) => {
        const { state, saveBgg } = await import('/app/state.js');
        const o = state.bgg.orders[id];
        for (const k of Object.keys(o)) delete o[k];
        Object.assign(o, JSON.parse(was));
        await saveBgg();
    }""", [order_id, before])
    page.wait_for_timeout(500)
    # + New order with text pasted from a PDF invoice: the reader fills the lines; left without saving
    page.locator(".toolbar button", has_text="New order").click()
    page.locator(".newcard .nhead button", has_text="Paste text").click()
    page.locator(".pastebox textarea").fill(
        "Faktura VAT nr FV/1/2026\nData sprzedaży: 11.03.2026\n1 Puerto Rico 1 szt. 122,99 zł 122,99 zł\nDostawa 14,99 zł\nRazem do zapłaty: 137,98 zł"
    )
    page.screenshot(path=str(out / "09f0-paste-dialog.png"))
    page.locator(".pastebox button", has_text="Read").click()
    page.locator(".newcard .rows .row").first.wait_for(timeout=10000)
    capture["orderPasted"] = {
        "lines": deep_text(page.locator(".newcard .rows"))[:300],
        "date": page.locator(".newcard .rh-r input[type=date]").input_value(),
        "sum": deep_text(page.locator(".newcard g-receipt-totals"))[:200],
    }
    page.screenshot(path=str(out / "09f-order-pasted.png"))
    # a game that has a price already, bought once more: both purchases are kept; the order deleted, the first is its price again
    GAME = """async () => {
        const { state } = await import('/app/state.js');
        const g = state.bgg.items['1'];
        const lines = Object.values(state.bgg.orders).flatMap(o => (o.items || []).filter(m => m.kind === 'bgg' && m.id === '1' && m.paid).map(m => m.paid.price));
        return { price: g.paid.price, date: g.paid.date, order: g.paid.orderId, earlier: lines };
    }"""
    first = page.evaluate(GAME)
    new = page.locator(".newcard")
    if not new.locator("label.again").count():
        new.locator(".rows .row").first.click()
    new.locator("label.again input").wait_for(timeout=5000)
    new.locator("label.replace input").check()
    new.locator("label.again input").check()
    page.wait_for_timeout(200)
    assert not new.locator("label.replace input").is_checked(), "one or the other"
    page.screenshot(path=str(out / "09g-bought-again.png"))
    new.locator(".savebar button.save").click()
    page.wait_for_selector("g-order-new", state="detached", timeout=10000)
    again = page.evaluate(GAME)
    assert again["date"] == "2026-03-11" and again["earlier"] == [first["price"]], (first, again)
    page.goto(base + "#/games?show=bgg:1")
    page.wait_for_selector(".gopen", timeout=10000)
    page.locator(".gopen .itabs-bar button", has_text="Bought").first.click()
    page.locator(".gopen .ptable .before").first.wait_for(timeout=10000)
    assert "also bought" in deep_text(page.locator(".gopen .ptable .before").first)
    page.screenshot(path=str(out / "09h-bought-before.png"))
    page.goto(base + "#/orders")
    page.locator(f".order[data-order='{again['order']}'] .oacts .danger").click()
    page.locator(f".order[data-order='{again['order']}'] g-confirm-bar button.danger").click()
    page.wait_for_timeout(900)
    assert page.evaluate(GAME) == first, (first, page.evaluate(GAME))

    # ---- the page reader alone: a form's fields (never a personal one), and BackerKit's order link ----
    reader = ctx.new_page()
    reader.route("**/*", lambda r: r.fulfill(status=200, body=STUB_BACKERKIT if "backerkit" in r.request.url else STUB_FORM, content_type="text/html; charset=utf-8"))
    code = (Path(__file__).resolve().parents[2] / "extension/features/orders/page/snapshot.js").read_text(encoding="utf-8")
    snaps = []
    for url in ("https://form.test/answer/1", "https://a-game.backerkit.com/hosted_preorders/final_review"):
        reader.goto(url)
        reader.evaluate(code)
        snaps.append(reader.evaluate("async () => JSON.parse(JSON.stringify(await __mgSnapshot()))"))
    form, bk = snaps
    texts = json.dumps(form, ensure_ascii=False)
    assert "Kowalski" not in texts and "Total to pay (USD) 444 USD" in form["lines"], texts[:900]
    rows = [r["lines"] for r in form["rows"]]
    assert any("Quantity: 2" in r and any("Premium dice" in x for x in r) for r in rows), rows
    assert not any("Playmat" in x for r in rows for x in r), rows
    assert form["orderUrl"] == "" and bk["orderUrl"].endswith("login_account?backer_id=12345678"), bk["orderUrl"]
    reader.close()
    # ---- a site profile: pick where the site shows each value, then the order is read with it ----
    shop = ctx.new_page()
    shop.route("**/*", lambda r: r.fulfill(status=200, body=STUB_PROFILE, content_type="text/html; charset=utf-8") if r.request.url.startswith("https://www.printables.com/") else (r.abort() if r.request.url.startswith("http") else r.continue_()))
    shop.goto("https://www.printables.com/shop-profile-test")
    shop.wait_for_timeout(1500)
    # a remembered size and place (the panel opens there): narrower, so the page's values can be clicked
    sw.evaluate("async () => chrome.storage.local.set({ shopPanelRect: { left: 560, top: 20, width: 900, height: 860 } })")
    sw.evaluate("""async () => {
        const [t] = await chrome.tabs.query({ url: 'https://www.printables.com/shop-profile-test' });
        await chrome.scripting.executeScript({ target: { tabId: t.id }, files: ['core/page/panel-frame.js', 'core/page/picker.js', 'features/orders/page/snapshot.js', 'features/orders/page/shop.js'] });
    }""")
    shop.wait_for_timeout(2500)
    pframe = next((f for f in shop.frames if "capture.html" in f.url), None)
    prof = {"panel": bool(pframe)}
    if pframe:
        prof["before"] = deep_text(pframe.locator("g-capture-tools"))
        pframe.locator("g-capture-tools .mb button[slot=trigger]").click()
        pframe.locator("g-capture-tools .menu button").nth(2).click()  # the site profile
        shop.wait_for_timeout(300)

        def teach(row, target):
            pframe.locator(".prow", has_text=row).first.locator(".pk").click()
            shop.wait_for_timeout(200)
            shop.locator(target).first.click()
            shop.wait_for_timeout(300)

        teach("Product name", ".item .t")
        teach("Unit price", ".item .p")
        teach("Another product", ".item:nth-of-type(2) .t")
        teach("Total paid", ".total")
        teach("Shipping", ".ship")
        prof["rows"] = [t.replace("\n", " ") for t in pframe.locator(".prow").all_inner_texts()]
        # the layout is tested again after every pick
        shop.wait_for_timeout(500)
        prof["test"] = pframe.locator(".ptest").inner_text()
        shop.screenshot(path=str(out / "06k-profile-editor.png"))
        pframe.locator(".foot button", has_text="Save profile").click()
        shop.wait_for_timeout(1200)
        pl = pframe.locator(".rows .row")
        prof["after"] = deep_text(pframe.locator("g-capture-tools"))
        prof["lines"] = []
        for i in range(pl.count()):
            pframe.locator(".rows .row").nth(i).click()
            shop.wait_for_timeout(150)
            le = pframe.locator(".rows .lopen").nth(i)
            nums = le.locator(".nums input[type=number]")
            prof["lines"].append([(le.locator(".lname").input_value() if le.locator(".lname").count() else deep_text(le.locator(".onpage"))), nums.nth(0).input_value(), nums.nth(1).input_value()])
        prof["shipping"] = pframe.locator("g-receipt-totals .rl", has_text="Shipping").locator("input[type=number]").input_value()
        prof["total"] = deep_text(pframe.locator("g-receipt-totals .rl", has_text="Total paid").locator(".v"))
        prof["check"] = deep_text(pframe.locator("g-receipt-totals"))
        # a variant: ⑂ adds the field, × removes it
        le = pframe.locator(".rows .lopen").first
        le.locator(".head .ib", has_text="⑂").click()
        shop.wait_for_timeout(200)
        prof["variantField"] = le.locator(".xline input[type=text]").count()
        le.locator(".xline .x").click()
        shop.wait_for_timeout(200)
        prof["variantGone"] = le.locator(".xline").count() == 0
        shop.screenshot(path=str(out / "06l-profile-read.png"))
        # ⊘ Exclude: a click on a recommended product takes the whole block with its heading; what's left out is
        # listed in the site profile, shown on the page (⌖) and taken back (×)
        tools = pframe.locator("g-capture-tools")
        names = lambda: deep_text(pframe.locator(".rows"))
        tools.locator("select").select_option("default")
        shop.wait_for_timeout(600)
        assert "Azul Mini" in names() and "Wingspan Asia" in names(), names()
        tools.locator(".mb button[slot=trigger]").click()
        tools.locator(".menu button", has_text="Exclude").click()
        shop.wait_for_timeout(300)
        shop.locator(".card b").first.click()
        shop.wait_for_timeout(400)
        found = pframe.locator("g-exclusions .found")
        assert "Dobierz do tego" in deep_text(found), deep_text(found)
        assert shop.locator("[data-mg-ui][style*=dashed]").count() == 1, "the block isn't outlined"
        shop.screenshot(path=str(out / "06m-exclude.png"))
        found.locator("button.narrower").click()
        shop.wait_for_timeout(200)
        found.locator("button.wider").click()
        shop.wait_for_timeout(200)
        found.locator("button.accept").click()
        shop.wait_for_timeout(1000)
        assert "Azul Mini" not in names() and "Wingspan Asia" not in names(), names()
        # ↻: the page as it is now, a line added by hand stays
        pframe.locator(".addline", has_text="line").first.click()
        added = pframe.locator(".rows .row").count()
        shop.evaluate("document.querySelector('.items').insertAdjacentHTML('beforeend', '<div class=item><div class=t>Cascadia</div><div class=p>99,00 zł</div></div>')")
        tools.locator("button.refresh").click()
        shop.wait_for_timeout(1000)
        assert "Cascadia" in names() and pframe.locator(".rows .row").count() == added + 1, names()
        tools.locator(".mb button[slot=trigger]").click()
        tools.locator(".menu button").nth(2).click()
        shop.wait_for_timeout(600)
        row = pframe.locator("g-exclusions .xrow")
        assert row.count() == 1 and "Dobierz do tego" in deep_text(row), deep_text(row)
        row.locator("button.pk").click()
        shop.wait_for_timeout(300)
        assert shop.locator("[data-mg-ui][style*=dashed]").count() == 1, "⌖ shows it on the page"
        shop.screenshot(path=str(out / "06n-exclusions.png"))
        row.locator("button.x").click()
        shop.wait_for_timeout(500)
        assert row.count() == 0
        pframe.locator(".foot button", has_text="Save profile").click()
        shop.wait_for_timeout(1000)
        tools.locator("select").select_option("default")
        shop.wait_for_timeout(600)
        assert "Azul Mini" in names(), names()
    shop.close()
    page.wait_for_timeout(1500)
    prof["file"] = page.evaluate("""async () => {
        const root = await navigator.storage.getDirectory();
        try {
          const f = await (await (await (await root.getDirectoryHandle('graal')).getDirectoryHandle('profiles')).getDirectoryHandle('Tester')).getFileHandle('shops.json');
          const p = JSON.parse(await (await f.getFile()).text());
          return Object.fromEntries(Object.entries(p).map(([h, x]) => [h, { layouts: x.layouts.length, item: Object.keys(x.layouts[0].item).filter(k => !k.endsWith('Sample')), fields: Object.keys(x.layouts[0].fields) }]));
        } catch (e) { return String(e); }
    }""")
    capture["profile"] = prof
    print("PROFILE", json.dumps(prof), flush=True)
    here = locals()
    v.update({k: here[k] for k in ['capture']})
