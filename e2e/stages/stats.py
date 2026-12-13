"""Stats: the sidebar's Stats page – Spending (what you spent, cost per play, plays to your target), Plays and
Collection, each a grid of statistics; ⚙ Customize turns one off (kept in settings.json) and Show all brings it back."""
from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = ['orders']


def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    page, out, base = T.page, T.out, T.base
    rep = {}

    def card(cid):
        return page.locator(f"g-stat-card section[data-stat={cid}]")

    def settings():
        return page.evaluate("""async () => {
            const root = await navigator.storage.getDirectory();
            const f = await (await (await (await root.getDirectoryHandle('graal')).getDirectoryHandle('profiles')).getDirectoryHandle('Tester')).getFileHandle('settings.json');
            return JSON.parse(await (await f.getFile()).text());
        }""")

    # ---- the sidebar's Stats: three tabs, Spending first ----
    page.locator(".appnav [data-nav=stats]").click()
    page.wait_for_timeout(800)
    rep["tabs"] = deep_text(page.locator("g-stats-page g-tab-bar.pagetabs"))
    for t in ["Spending", "Plays", "Collection"]:
        assert t in rep["tabs"], rep["tabs"]
    rep["totals"] = deep_text(card("spend_totals"))
    assert "Spent" in rep["totals"] and "purchases" in rep["totals"], rep["totals"]
    rep["perPlay"] = deep_text(card("value_totals"))
    assert "A play" in rep["perPlay"], rep["perPlay"]

    # ---- a card's mode: the last 12 months as columns ----
    card("spend_time").locator("g-tab-bar button", has_text="Last 12 months").click()
    page.wait_for_timeout(300)
    assert card("spend_time").locator(".scol").count() == 12

    # ---- your target per play: kept in settings.json, the games above it listed ----
    card("value_target").locator(".sinput input").fill("5")
    card("value_target").locator(".sinput input").dispatch_event("change")
    page.wait_for_timeout(800)
    assert settings().get("statsPlayTarget") == 5, settings().get("statsPlayTarget")
    rep["target"] = deep_text(card("value_target"))
    page.screenshot(path=str(out / "stats-spending.png"), full_page=True)

    # ---- ⚙ Customize: a statistic turned off is gone (kept in settings.json); Show all brings it back ----
    page.locator("g-stats-page button.scustomize").click()
    page.wait_for_timeout(300)
    card("spend_shops").locator("g-switch-toggle.sw-shown label.switch").click()
    page.wait_for_timeout(800)
    assert "spend_shops" in settings().get("statsHidden", []), settings().get("statsHidden")
    page.screenshot(path=str(out / "stats-customize.png"), full_page=True)
    page.locator("g-stats-page button.scustomize").click()
    page.wait_for_timeout(300)
    assert not card("spend_shops").count()
    page.locator("g-stats-page button.scustomize").click()
    page.locator("g-stats-page button.sshowall").click()
    page.wait_for_timeout(800)
    assert settings().get("statsHidden") == [], settings().get("statsHidden")
    page.locator("g-stats-page button.scustomize").click()
    page.wait_for_timeout(300)
    assert card("spend_shops").count() == 1

    # ---- Plays: the totals, the h-index ----
    page.locator("g-stats-page g-tab-bar.pagetabs button", has_text="Plays").click()
    page.wait_for_timeout(600)
    rep["plays"] = deep_text(card("plays_totals"))
    assert "Plays" in rep["plays"] and "on 2 days" in rep["plays"], rep["plays"]
    rep["h"] = deep_text(card("plays_h"))
    assert "H-index" in rep["h"], rep["h"]
    page.screenshot(path=str(out / "stats-plays.png"), full_page=True)

    # ---- Collection: what you have, BGG's ranking ----
    page.locator("g-stats-page g-tab-bar.pagetabs button", has_text="Collection").click()
    page.wait_for_timeout(600)
    rep["counts"] = deep_text(card("coll_counts"))
    assert "Games owned" in rep["counts"], rep["counts"]
    rep["ranks"] = deep_text(card("coll_ranks"))
    assert "#40" in rep["ranks"], rep["ranks"]
    page.screenshot(path=str(out / "stats-collection.png"), full_page=True)
    v["stats_report"] = rep
