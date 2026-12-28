"""Stats: the sidebar's Stats page – Spending (what you spent, cost per play, plays to your target), Plays and
Collection, each a grid of statistics; ⚙ Customize turns one off (kept in settings.json) and Show all brings it back.
Its Plays page: the table of plays, a row opened, the search and filters, a game's plays from its Stats tab."""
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

    # ---- Stats' switch: Plays – a row per play, the newest first; a row opens to its players and comment ----
    page.locator("g-stats-head .sides button", has_text="Plays").click()
    page.wait_for_timeout(700)
    rows = page.locator("g-play-row .grow-row")
    assert rows.count() == 2
    rep["playRow"] = deep_text(rows.first)
    for part in ["Won", "Jan, Anna, Piotr, Ewa", "120 min"]:
        assert part in rep["playRow"], (part, rep["playRow"])
    assert "Lost" in deep_text(rows.nth(1)) and "won by Anna" in deep_text(rows.nth(1)), deep_text(rows.nth(1))
    rows.first.locator(".pname").click()
    page.wait_for_timeout(300)
    rep["play"] = deep_text(page.locator("g-play-detail"))
    for part in ["against each other", "52", "Red", "first play", "A close one", "This play on BGG"]:
        assert part in rep["play"], (part, rep["play"])
    page.screenshot(path=str(out / "stats-plays-table.png"), full_page=True)

    # ---- the search (a player), a filter from a column's menu and its chip ----
    page.locator("g-plays-page .pfind input").fill("ewa")
    page.wait_for_timeout(300)
    assert rows.count() == 1
    page.locator("g-plays-page .pfind input").fill("")
    page.locator("g-plays-table .th", has_text="Result").locator("button.fn").click()
    page.locator("g-plays-table .colmenu label", has_text="Lost").click()
    page.wait_for_timeout(300)
    assert rows.count() == 1 and "won by Anna" in deep_text(rows.first)
    page.screenshot(path=str(out / "stats-plays-filter.png"), full_page=True)
    page.locator("g-plays-table .colmenu .mfoot button", has_text="Clear").click()
    page.wait_for_timeout(300)
    assert rows.count() == 2

    # ---- the Filters panel: who played, by name ----
    plays_panel = page.locator("g-plays-page g-filter-panel")
    plays_panel.locator("button.fbtn").click()
    plays_panel.locator("g-tab-bar button", has_text="Players").click()
    plays_panel.locator("[data-filter=players] g-suggest-field input").type("ewa")
    page.wait_for_timeout(300)
    plays_panel.locator("[data-filter=players] .sg").first.click()
    page.wait_for_timeout(300)
    page.screenshot(path=str(out / "stats-plays-panel.png"))
    assert rows.count() == 1 and "Ewa" in deep_text(plays_panel.locator("g-filter-chips")), deep_text(plays_panel.locator("g-filter-chips"))
    plays_panel.locator(".ffoot button", has_text="Clear all").click()
    page.keyboard.press("Escape")

    # ---- a game's link: only its plays, as a filter ----
    page.goto(base + "#/stats/plays?game=1")
    page.wait_for_timeout(500)
    assert rows.count() == 2 and "Game:" in deep_text(page.locator("g-plays-page g-filter-chips")), deep_text(page.locator("g-plays-page g-filter-chips"))

    # ---- a cooperative game: its plays are won or lost together (the data changed in this page only, then put back) ----
    coop = """async (on) => {
        const { state } = await import('../app/state.js');
        const { bumpData } = await import('../app/reactive-state.js');
        state.bgg.items['1'].mechanics = on ? ['Cooperative Game'] : [];
        state.bgg.plays.items.p2.who[1].win = !on;
        bumpData();
    }"""
    page.evaluate(coop, True)
    page.wait_for_timeout(300)
    assert "together" in deep_text(rows.nth(1)) and "Lost" in deep_text(rows.nth(1)), deep_text(rows.nth(1))
    page.goto(base + "#/games?show=bgg:1")
    page.wait_for_timeout(700)
    page.locator(".gopen g-tab-bar button", has_text="Stats").first.click()
    page.wait_for_timeout(300)
    rep["together"] = deep_text(page.locator("g-game-stats [data-chart=together]").first)
    assert "Won together" in rep["together"] and "Best score: 61" in rep["together"], rep["together"]
    page.locator(".gopen").first.screenshot(path=str(out / "stats-coop.png"))
    page.evaluate(coop, False)
    # the link under a game's figures: its plays
    page.locator("g-game-stats a.gplays").first.click()
    page.wait_for_timeout(500)
    assert rows.count() == 2, rows.count()
    v["stats_report"] = rep
