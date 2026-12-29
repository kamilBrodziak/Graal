"""Buy: off until Settings › Features turns it on; then Missing expansions lists, per owned game, the expansions
you don't have (an owned or preordered one isn't there), opening like a Games row; Hide promos and the search narrow it."""
from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = []


def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    page, out, base, game = T.page, T.out, T.base, T.folder.name
    rep = {}

    def flip():
        page.goto(base + "#/settings/features")
        page.wait_for_timeout(500)
        page.locator("g-settings-features g-switch-toggle.sw-buy label.switch").click()
        page.wait_for_timeout(900)

    # ---- off by default: no switch on the Market, the page says it's turned off ----
    page.goto(base + "#/sell")
    page.wait_for_timeout(600)
    assert not page.locator("g-market-head .sides button", has_text="Buy").count()
    page.goto(base + "#/buy")
    page.wait_for_timeout(600)
    rep["off"] = deep_text(page.locator("g-page-error"))
    assert "Buying" in rep["off"] and "turned off" in rep["off"], rep["off"]

    # ---- on: a row per owned game with what it's missing ----
    flip()
    page.goto(base + "#/sell")
    page.wait_for_timeout(800)
    page.locator("g-market-head .sides button", has_text="Buy").click()
    page.wait_for_timeout(800)
    # another page, then the Market: the side you were on
    page.locator(".appnav [data-nav=games]").click()
    page.wait_for_timeout(600)
    page.locator(".appnav [data-nav=market]").click()
    page.wait_for_timeout(800)
    rep["tabs"] = deep_text(page.locator("g-buy-page g-tab-bar.pagetabs"))
    assert "Missing expansions" in rep["tabs"], rep["tabs"]
    row = page.locator("g-buy-row .brow", has_text=game).first
    rep["row"] = deep_text(row)
    assert "missing" in rep["row"], rep["row"]
    assert not page.locator("g-buy-row .brow", has_text="Ricochet Robots").count()  # previously owned: not yours
    assert not page.locator("g-buy-row .brow", has_text="Wished Game").count()

    # ---- the row opens to its expansions; the owned and the preordered aren't there ----
    row.locator(".tog").click()
    page.wait_for_timeout(400)
    rep["open"] = deep_text(page.locator("g-buy-row .bopen").first)
    assert "The Nobles" in rep["open"], rep["open"]
    assert "New Buildings" not in rep["open"], rep["open"]
    page.screenshot(path=str(out / "buy.png"), full_page=True)

    # ---- Hide promos: saved in settings.json; what isn't a promo stays ----
    page.locator("g-buy-page g-switch-toggle.sw-promos label.switch").click()
    page.wait_for_timeout(600)
    rep["hidePromos"] = page.evaluate("""async () => {
        const root = await navigator.storage.getDirectory();
        const f = await (await (await (await root.getDirectoryHandle('graal')).getDirectoryHandle('profiles')).getDirectoryHandle('Tester')).getFileHandle('settings.json');
        return JSON.parse(await (await f.getFile()).text()).buyHidePromos;
    }""")
    assert rep["hidePromos"] is True, rep["hidePromos"]
    assert "The Nobles" in deep_text(page.locator("g-buy-row .bopen").first)
    page.locator("g-buy-page g-switch-toggle.sw-promos label.switch").click()
    page.wait_for_timeout(600)

    # ---- the search: an expansion's name keeps its game; nothing matching says so ----
    find = page.locator("g-buy-page .bfind input[type=search]")
    find.fill("nobles")
    page.wait_for_timeout(300)
    assert page.locator("g-buy-row .brow", has_text=game).count() == 1
    find.fill("no such game at all")
    page.wait_for_timeout(300)
    rep["noMatch"] = deep_text(page.locator("g-buy-page .bempty"))
    assert rep["noMatch"], rep["noMatch"]
    find.fill("")

    # ---- Want to buy: the wishlist as a post, for each place ----
    page.locator("g-buy-page g-tab-bar.pagetabs button", has_text="Want to buy").click()
    page.wait_for_timeout(400)
    rep["want"] = deep_text(page.locator("g-buy-page g-post-view"))
    assert "Wished Game" in rep["want"] and game not in rep["want"], rep["want"]
    page.screenshot(path=str(out / "buy-want.png"), full_page=True)
    page.locator("g-post-view .places button", has_text="BGG").click()
    page.locator("g-post-view .views button", has_text="BGG code").click()
    page.wait_for_timeout(300)
    rep["wantBgg"] = deep_text(page.locator("g-post-view"))
    assert "[thing=5]Wished Game[/thing]" in rep["wantBgg"], rep["wantBgg"]
    page.locator("g-post-view .places button", has_text="Forum").click()
    page.goto(base + "#/templates")
    page.wait_for_timeout(600)
    assert page.locator("g-templates-page .tile[data-tile=want]").count() == 1
    page.goto(base + "#/buy")
    page.wait_for_timeout(600)
    page.locator("g-buy-page g-tab-bar.pagetabs button", has_text="Missing expansions").click()

    # ---- off again: the switch goes ----
    flip()
    page.goto(base + "#/sell")
    page.wait_for_timeout(600)
    assert not page.locator("g-market-head .sides button", has_text="Buy").count()
    v["buy_report"] = rep
