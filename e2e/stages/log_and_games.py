"""the Log, Orders' problems, Games' filters, ?show=, a bundle's menu, the confirm dialog, a variant, drag and drop."""
import json

from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = ['orders']


def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    ctx, page, sw, out, base, folder, import_id = T.ctx, T.page, T.sw, T.out, T.base, T.folder, T.import_id
    capture = v["capture"]
    bought_rows = v["bought_rows"]
    # the activity log (#/log): the captured orders and the migrations are there
    page.goto(base + "#/log")
    page.wait_for_selector("g-log-entry", timeout=10000)
    capture["log"] = deep_texts(page.locator("g-log-entry .lh .t"))[:8]
    page.locator("g-log-entry .lh").first.click()
    page.wait_for_timeout(300)
    capture["logDetails"] = deep_text(page.locator("g-log-entry .lb").first)[:300]
    page.screenshot(path=str(out / "11-log.png"), full_page=True)
    # Orders: problems flagged; Games: the "No insert yet" filter
    page.goto(base + "#/orders")
    page.wait_for_timeout(600)
    capture["orderProblems"] = page.locator(".order .badge.warn").count()
    page.goto(base + "#/games")
    page.wait_for_timeout(600)
    # whatever tab an earlier stage left open
    page.locator(".ftabs button", has_text="Owned").first.click()
    page.locator(".ghead .th", has_text="Insert").locator("button.fn").click()
    page.locator(".colmenu label", has_text="No insert yet").click()
    page.wait_for_timeout(400)
    capture["noInsert"] = page.locator(".gtable .grow-row:not(.ghead)").count()
    page.locator(".fchip").first.click()
    # "#/games?show=bgg:4" (the Orders page's "Saves as" links): that row open on its tab, scrolled into view
    page.goto(base + "#/games?show=bgg:4")
    page.wait_for_timeout(600)
    shown_row = page.locator(".gopen", has_text="Ricochet Robots")
    assert shown_row.count() == 1, "?show= didn't open the row"
    in_view = shown_row.first.evaluate("el => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }")
    assert in_view, "?show= didn't scroll the row into view"
    # the bundle's "+" (a shared menu button) lists what can join it; × asks in the app's own dialog (Cancel keeps it)
    page.goto(base + "#/games")
    page.wait_for_timeout(800)
    page.locator(".ftabs button", has_text="Owned").first.click()
    page.wait_for_timeout(400)
    bought_rows()
    native_dialogs = []
    page.on("dialog", lambda d: (native_dialogs.append(d.message), d.dismiss()))
    # an upgrade of its own: the ones added earlier may have been sold with the game (the sell stage)
    page.locator(".addextra input[placeholder^='Name, e.g.']").first.fill("Wooden houses")
    page.locator(".addextra button", has_text="Add").first.click()
    page.wait_for_timeout(500)
    box = page.locator(".gopen .ptable")
    page.locator(".gopen tr.bundle g-menu-button.addto button.add").click()
    page.wait_for_timeout(300)
    bundle_menu = page.locator(".gopen tr.bundle .menu button").all_inner_texts()
    page.keyboard.press("Escape")
    page.wait_for_timeout(300)
    box.locator("tr:not(.bundle):has-text('Wooden houses') g-menu-button.more button.add").click()
    page.wait_for_timeout(300)
    row_menu = box.locator("tr:not(.bundle):has-text('Wooden houses') .menu button").all_inner_texts()
    box.locator("tr:not(.bundle):has-text('Wooden houses') .menu button", has_text="Delete").click()
    page.wait_for_timeout(300)
    modal_text = page.locator(".modal").inner_text()
    # g:focus: the dialog's OK has the focus (Enter answers yes)
    assert page.evaluate(FOCUSED) == "BUTTON:Delete", f"dialog focus: {page.evaluate(FOCUSED)!r}"
    page.locator(".modal button", has_text="Cancel").click()
    page.wait_for_timeout(300)
    # the variant, typed in the row (⋯ › Set the variant…): shown after the name, saved on the item
    box.locator("tr:not(.bundle):has-text('Wooden houses') g-menu-button.more button.add").click()
    box.locator("tr:not(.bundle):has-text('Wooden houses') .menu button", has_text="variant").click()
    page.wait_for_timeout(300)
    # g:select: the variant field appears focused
    assert page.evaluate(FOCUSED).startswith("INPUT"), f"variant focus: {page.evaluate(FOCUSED)!r}"
    box.locator("input.variant").fill("Polish")
    box.locator("input.variant").press("Enter")
    page.wait_for_timeout(900)
    capture["variant"] = {"menu": row_menu, "row": first_line(deep_text(box.locator("tr:not(.bundle):has-text('Wooden houses')").first)), "saved": page.evaluate("""async () => {
        const root = await navigator.storage.getDirectory();
        const f = await (await (await (await root.getDirectoryHandle('graal')).getDirectoryHandle('profiles')).getDirectoryHandle('Tester')).getFileHandle('bgg.json');
        return Object.values(JSON.parse(await (await f.getFile()).text()).extras || {}).filter(x => x.name === 'Wooden houses').map(x => x.paid && x.paid.variant);
    }""")}
    # drag and drop: Wooden houses' grip onto the bundle puts it in; dragged onto the table's header it's out again
    box = page.locator(".gopen .ptable")
    box.locator("tr:not(.bundle):has-text('Wooden houses') .grip").drag_to(box.locator("tr.bundle"))
    page.wait_for_timeout(700)
    dragged_in = [first_line(t) for t in deep_texts(box.locator("tr.inb"))]
    box.locator("tr.inb:has-text('Wooden houses') .grip").drag_to(box.locator("tr:has(th)"))
    page.wait_for_timeout(700)
    capture["dragDrop"] = {"in": dragged_in, "out": [first_line(t) for t in deep_texts(box.locator("tr.inb"))]}
    capture["bundleMenu"] = {"options": bundle_menu, "closedByEsc": page.locator(".gopen tr.bundle .menu").count() == 0}
    capture["confirmModal"] = {"text": modal_text, "nativeDialogs": native_dialogs, "closed": page.locator(".modal").count() == 0, "rowsKept": box.locator("tr:not(.bundle):has-text('Wooden houses')").count()}
