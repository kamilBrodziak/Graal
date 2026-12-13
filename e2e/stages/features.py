"""Settings › Features: each part of Graal turned off hides its pages, sidebar items, settings and columns (and
turned on again shows them as they were); privacy hides prices from the sidebar's 👁; nothing in the data changes."""
from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = ['models', 'games', 'orders', 'sell']


def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    page, sw, out, base = T.page, T.sw, T.out, T.base
    rep = {}

    def flip(cls):
        page.goto(base + "#/settings/features")
        page.wait_for_timeout(500)
        page.locator(f"g-settings-features g-switch-toggle.{cls} label.switch").click()
        page.wait_for_timeout(900)

    def nav_shown(nav):
        return page.locator(f".appnav [data-nav={nav}]").is_visible()

    def rail():
        return page.locator("g-settings-page .vtabs button").all_inner_texts()

    def saved_features():
        return page.evaluate("""async () => {
            const root = await navigator.storage.getDirectory();
            const f = await (await (await (await root.getDirectoryHandle('graal')).getDirectoryHandle('profiles')).getDirectoryHandle('Tester')).getFileHandle('settings.json');
            return JSON.parse(await (await f.getFile()).text()).features;
        }""")

    def bgg_json():
        return page.evaluate("""async () => {
            const root = await navigator.storage.getDirectory();
            const f = await (await (await (await root.getDirectoryHandle('graal')).getDirectoryHandle('profiles')).getDirectoryHandle('Tester')).getFileHandle('bgg.json');
            return await (await f.getFile()).text();
        }""")

    before = bgg_json()

    # ---- Settings: Features is the first tab ----
    page.goto(base + "#/settings/features")
    page.wait_for_timeout(500)
    rep["rail"] = rail()
    assert rep["rail"][0].startswith("Features"), rep["rail"]
    # My models is a switch of its own (under Models: greyed out only while Models is off)
    assert not page.locator("g-settings-features g-switch-toggle.sw-mymodels input").is_disabled()
    page.screenshot(path=str(out / "features-settings.png"), full_page=True)

    # ---- Orders & prices off: no Orders page, capture, prices, Bought / Total columns, privacy button ----
    flip("sw-orders")
    assert saved_features()["orders"] is False, saved_features()
    rep["appFeatures"] = sw.evaluate("async () => (await chrome.storage.local.get('appFeatures')).appFeatures")
    assert rep["appFeatures"]["orders"] is False, rep["appFeatures"]
    assert not nav_shown("orders")
    assert not page.locator("g-privacy-toggle button").count()
    rep["railNoOrders"] = rail()
    page.goto(base + "#/orders")
    page.wait_for_timeout(600)
    rep["ordersOff"] = deep_text(page.locator("g-page-error"))
    assert "turned off" in rep["ordersOff"], rep["ordersOff"]
    page.goto(base + "#/games")
    page.wait_for_timeout(800)
    rep["headNoOrders"] = deep_text(page.locator(".ghead"))
    assert "Total" not in rep["headNoOrders"] and "Bought" not in rep["headNoOrders"], rep["headNoOrders"]
    assert not page.locator("g-games-tiles .stat-tiles, g-games-tiles .tile").count()
    assert not page.locator("g-games-page select.cur").count()
    page.screenshot(path=str(out / "features-no-orders.png"), full_page=True)
    flip("sw-orders")

    # ---- Privacy from the sidebar: prices hidden on the Games page, the Orders page shows nothing ----
    page.goto(base + "#/games")
    page.wait_for_timeout(800)
    total_before = page.locator(".gtable .grow-row:not(.ghead) .gtotal").first.inner_text()
    page.locator("g-privacy-toggle button").click()
    page.wait_for_timeout(800)
    assert saved_features()["privacy"] is True
    rep["totalPrivate"] = page.locator(".gtable .grow-row:not(.ghead) .gtotal").first.inner_text()
    assert rep["totalPrivate"].strip() in ("•••", ""), rep["totalPrivate"]
    assert "•••" in deep_text(page.locator("g-games-tiles")), deep_text(page.locator("g-games-tiles"))
    page.goto(base + "#/orders")
    page.wait_for_timeout(600)
    rep["ordersPrivate"] = deep_text(page.locator("g-orders-page"))
    assert not page.locator("g-orders-page g-order-row").count(), rep["ordersPrivate"]
    page.screenshot(path=str(out / "features-privacy.png"), full_page=True)
    page.locator("g-privacy-toggle button").click()
    page.wait_for_timeout(800)
    page.goto(base + "#/games")
    page.wait_for_timeout(800)
    assert page.locator(".gtable .grow-row:not(.ghead) .gtotal").first.inner_text() == total_before

    # ---- Selling off: no Sell page, no sell templates, no Portals tab ----
    flip("sw-sell")
    assert not nav_shown("sell")
    rep["railNoSell"] = rail()
    assert not any(t.startswith("Portals") for t in rep["railNoSell"]), rep["railNoSell"]
    page.goto(base + "#/sell")
    page.wait_for_timeout(600)
    assert "turned off" in deep_text(page.locator("g-page-error"))
    page.goto(base + "#/templates")
    page.wait_for_timeout(600)
    rep["templatesNoSell"] = page.locator("g-templates-page [data-tile]").evaluate_all("els => els.map(e => e.dataset.tile)")
    assert rep["templatesNoSell"] == ["model"], rep["templatesNoSell"]
    flip("sw-sell")

    # ---- the two insert switches are separate: other people's inserts off leaves My models as it is ----
    flip("sw-models")
    f = saved_features()
    assert f["models"] is False, f
    assert page.locator("g-settings-features g-switch-toggle.sw-mymodels input").is_checked()
    assert not page.locator("g-settings-features g-switch-toggle.sw-mymodels input").is_disabled()
    assert nav_shown("library") and not nav_shown("inserts")
    # ---- My models off too: no Models / Plans pages (the start page is the games), no Insert column, no Publishing tab ----
    flip("sw-mymodels")
    assert not nav_shown("library") and not nav_shown("plans")
    rep["railNoModels"] = rail()
    assert not any(t.startswith("Publishing") for t in rep["railNoModels"]), rep["railNoModels"]
    page.goto(base + "#/")
    page.wait_for_timeout(900)
    rep["startNoModels"] = page.evaluate("location.hash")
    assert rep["startNoModels"] == "#/games", rep["startNoModels"]
    rep["headNoModels"] = deep_text(page.locator(".ghead"))
    assert "Insert" not in rep["headNoModels"], rep["headNoModels"]
    flip("sw-mymodels")
    flip("sw-models")

    # ---- everything back on: the pages and the data as they were ----
    f = saved_features()
    assert all(f.get(k, True) for k in ("orders", "sell", "models", "myModels")) and not f["privacy"], f
    assert nav_shown("library") and nav_shown("orders") and nav_shown("sell")
    assert bgg_json() == before, "bgg.json changed while switching parts of Graal"

    v["features_report"] = rep
