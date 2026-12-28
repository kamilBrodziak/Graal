"""Games: prices from orders, rates, sleeves, column filters, names, upgrades, tabs, linking an expansion, BGG's facts
(General), ratings and plays (Stats), the Rating column, the Want to play tab and a standalone game put under another."""
import json

from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = ['models']


def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    ctx, page, sw, out, base, folder, import_id = T.ctx, T.page, T.sw, T.out, T.base, T.folder, T.import_id
    # ---- Games: prices come from orders: "+ add to an order…" opens the order editor (the capture panel in the app) ----
    page.goto(base + "#/games")
    page.wait_for_timeout(800)

    def open_game(i=0):
        """Open the i-th game's row (the table's rows open to inner tabs) unless a game is open already."""
        if page.locator(".gopen").count() == 0:
            page.locator(".gtable .grow-row:not(.ghead)").nth(i).locator(".tog").click()
            page.wait_for_timeout(400)

    def inner(tab):
        """Switch the open game to one of its inner tabs (Bought, Materials, Insert, Names, Total)."""
        page.locator(".gopen .itabs button", has_text=tab).first.click()
        page.wait_for_timeout(300)

    def bought_rows():
        open_game()
        inner("Bought")
        return page.locator(".gopen .ptable tr:has(td)")

    def order_for(row_index, price, currency=None, date="", url="", discount=None):
        """A new order with this Bought tab row's item, typed in place on the Orders page; back on the Games page after saving."""
        bought_rows().nth(row_index).locator("a", has_text="add to an order").click()
        ed = page.locator(".newcard")
        ed.locator(".nums").first.wait_for(timeout=10000)
        if currency:
            ed.locator(".rh-r select").first.select_option(currency)
            page.wait_for_timeout(300)
        if date:
            ed.locator(".rh-r input[type=date]").fill(date)
        if url:
            ed.locator(".rh-wide input[type=url]").fill(url)
        if discount is not None:
            ed.locator(".rl", has_text="Order discount").locator("input").fill(str(discount))
        ed.locator(".nums label.f", has_text="Unit price").locator("input").fill(str(price))
        page.wait_for_timeout(300)
        shot = out / f"09a-order-editor-{row_index}.png"
        page.screenshot(path=str(shot))
        ed.locator(".savebar button.save").click()
        page.wait_for_selector("g-order-new", state="detached", timeout=10000)
        page.wait_for_timeout(600)
        page.goto(base + "#/games")
        page.wait_for_timeout(800)

    # a fake NBP (never the real one): table A for 2 May 2024 (1-3 May holidays, 4 May a Saturday)
    order_for(0, 199)
    # 10 EUR with a 1 EUR discount = 9 EUR (shipping is the order's, on the Orders page)
    order_for(1, 10, currency="EUR", date="2024-05-04", url="https://shop.example/order/123", discount=1)
    page.wait_for_timeout(1500)
    converted_line = deep_text(bought_rows().nth(1).locator(".conv"))
    # sleeves for the game: 120 Standard CCG (8,95 zł / 100) = 10,74 zł; the insert from the model
    open_game()
    inner("Materials")
    first = page.locator(".gopen")
    first.locator(".materials button", has_text="+ sleeves").first.click()
    page.wait_for_timeout(300)
    first.locator(".materials select").first.select_option("sloyca-63.5x88")
    page.wait_for_timeout(300)
    first.locator(".materials input.cnt").first.fill("120")
    first.locator(".materials input.cnt").first.press("Tab")
    page.wait_for_timeout(600)
    # the Bought column's filter (the old Missing one): no purchase date -> Puerto Rico (199 zł, no date)
    page.locator(".ghead .th", has_text="Bought").locator("button.fn").click()
    page.locator(".colmenu label", has_text="Without date").click()
    page.wait_for_timeout(400)
    missing_rows = [deep_text(r.locator(".gname")) for r in page.locator(".gtable .grow-row:not(.ghead)").all()]
    missing_badges = page.locator(".gtable .badge.warn").all_inner_texts()
    page.locator(".fchip").first.click()
    page.wait_for_timeout(400)
    row_total = lambda: page.locator(".gtable .grow-row:not(.ghead) .gtotal").first.inner_text()
    materials_line = deep_text(page.locator(".gopen .materials"))
    materials_total = row_total()
    page.locator(".viewbtn").click()
    page.locator(".viewmenu label.switch", has_text="Sleeves").click()
    page.wait_for_timeout(500)
    materials_off = {"total": row_total(), "sleeveRows": page.locator(".materials .slrow select").count()}
    page.locator(".viewmenu label.switch", has_text="Sleeves").click()
    page.wait_for_timeout(500)
    page.locator("h1", has_text="Games").click()
    # <g-popup>: a click outside closed the View menu; Escape closes a column's menu
    page.wait_for_timeout(200)
    assert not page.locator(".viewmenu").is_visible(), "View menu still open after a click outside"
    page.locator(".ghead .th", has_text="Bought").locator("button.fn").click()
    page.wait_for_timeout(200)
    assert page.locator(".colmenu").count() == 1, "column menu didn't open"
    page.keyboard.press("Escape")
    page.wait_for_timeout(200)
    assert page.locator(".colmenu").count() == 0, "Escape didn't close the column menu"
    # the game's Polish name: edit it in the Names tab (saved to games.json)
    inner("Names")
    page.locator(".gnames button", has_text="✎").first.click()
    page.locator(".gnames input").fill("Puerto Rico (edycja PL)")
    page.locator(".gnames input").press("Enter")
    page.wait_for_timeout(800)
    game_names = deep_text(page.locator(".gnames").first)
    # an upgrade with its Polish name
    inner("Bought")
    page.locator(".addextra input[placeholder^='Name, e.g.']").first.fill("Metal coins")
    page.locator(".addextra input.lname").first.fill("Metalowe monety")
    page.locator(".addextra button", has_text="Add").first.click()
    page.wait_for_timeout(1000)
    extra_row = deep_text(page.locator(".gopen .ptable tr", has_text="Metal coins").first)
    extras_saved = page.evaluate("""async () => {
        const root = await navigator.storage.getDirectory();
        const f = await (await (await (await root.getDirectoryHandle('graal')).getDirectoryHandle('profiles')).getDirectoryHandle('Tester')).getFileHandle('bgg.json');
        return Object.values(JSON.parse(await (await f.getFile()).text()).extras || {}).map(x => [x.name, x.kind, x.names]);
    }""")
    games_json_names = page.evaluate("""async () => {
        const root = await navigator.storage.getDirectory();
        const f = await (await (await (await root.getDirectoryHandle('graal')).getDirectoryHandle('profiles')).getDirectoryHandle('Tester')).getFileHandle('games.json');
        return Object.fromEntries(Object.entries(JSON.parse(await (await f.getFile()).text())).filter(([, g]) => g.names).map(([k, g]) => [k, g.names]));
    }""")
    game_total = row_total()
    games_tiles = page.locator(".stat-tiles").inner_text()
    games_tabs = page.locator(".ftabs").inner_text()
    page.locator(".ftabs button", has_text="Preordered").click()
    page.wait_for_timeout(400)
    # link the loose expansion to a game by hand (search): open its row, its Bought tab has the link
    page.locator(".gtable .grow-row[data-key^='l:'] .tog").first.click()
    page.wait_for_timeout(400)
    page.locator(".linkline button", has_text="game").first.click()
    page.locator(".linkline .suggest-wrap input").type("Puerto")
    page.wait_for_timeout(400)
    page.locator(".linkline .suggest").screenshot(path=str(out / "09b-link-suggest.png"))
    page.locator(".linkline .suggest .sg").first.click()
    page.wait_for_timeout(800)
    linked = page.evaluate("""async () => {
        const root = await navigator.storage.getDirectory();
        const f = await (await (await (await root.getDirectoryHandle('graal')).getDirectoryHandle('profiles')).getDirectoryHandle('Tester')).getFileHandle('bgg.json');
        return JSON.parse(await (await f.getFile()).text()).items['6'].myBaseId;
    }""")
    preordered_tab = {"tiles": " | ".join(page.locator(".stat-tiles").inner_text().splitlines()), "list": deep_text(page.locator(".glist"))[:240]}
    page.locator(".ftabs button", has_text="Wishlist").click()
    page.wait_for_timeout(400)
    wishlist_tab = {"rows": deep_text(page.locator(".glist"))[:200], "priceInputs": page.locator(".glist .price input").count(), "tilesShown": page.locator(".stat-tiles").is_visible()}
    page.locator(".ftabs button", has_text="Want to sell").click()
    page.wait_for_timeout(400)
    sell_tab = {"rows": deep_text(page.locator(".glist"))[:300], "priceInputs": page.locator(".glist .price input").count(), "tiles": page.locator(".stat-tiles").inner_text()}
    # Want to play: the games with that status, in another tab too
    page.locator(".ftabs button", has_text="Want to play").click()
    page.wait_for_timeout(400)
    play_tab = deep_text(page.locator(".glist"))[:200]
    assert folder.name in play_tab and "Ricochet" not in play_tab, play_tab
    # a standalone game under another (⋯ Put under another game…): its row goes, the other game's row holds it (its price
    # in that total) and the tab counts one game fewer; ⋯ Back to its own row undoes it
    page.locator(".ftabs button", has_text="Previously owned").click()
    page.wait_for_timeout(400)
    game_rows = lambda: page.locator(".gtable g-game-row .grow-row[data-key^='g:']").count()
    prev_tiles = lambda: page.locator(".stat-tiles").inner_text()
    rows_before, tiles_before = game_rows(), prev_tiles()
    page.locator(".gtable .grow-row[data-key='g:7'] .tog").click()
    page.wait_for_timeout(400)
    zebra = page.locator(".gopen .ptable tr", has_text="Zebra Isle").first
    zebra.locator("g-menu-button.more button.add").click()
    zebra.locator(".menu button", has_text="Put under another game").click()
    page.wait_for_timeout(300)
    page.locator(".gopen .linkline .suggest-wrap input").type("Ricochet")
    page.wait_for_timeout(400)
    page.locator(".gopen .linkline .suggest .sg").first.click()
    page.wait_for_timeout(900)
    assert page.locator(".gtable .grow-row[data-key='g:7']").count() == 0, "the standalone still has its own row"
    assert page.locator(".gtable .grow-row[data-key='l:8']").count() == 0, "the standalone's expansion shows as loose"
    assert game_rows() == rows_before - 1, (game_rows(), rows_before)
    ricochet = page.locator(".gtable .grow-row[data-key='g:4']")
    assert "with Zebra Isle" in deep_text(ricochet), deep_text(ricochet)
    assert "40 PLN" in deep_text(ricochet.locator(".gtotal")) or "40 zł" in deep_text(ricochet.locator(".gtotal")), deep_text(ricochet)
    tiles_under = prev_tiles()
    assert tiles_under != tiles_before, tiles_under
    ricochet.locator(".tog").click()
    page.wait_for_timeout(400)
    inner("Bought")
    standalone_row = page.locator(".gopen .ptable tr.sa", has_text="Zebra Isle")
    under_row = deep_text(standalone_row)
    assert "Standalone game" in under_row, under_row
    assert page.locator(".gopen .ptable tr.nest", has_text="Tides").count() == 1, "the standalone's expansion isn't under it"
    standalone_saved = page.evaluate("""async () => {
        const root = await navigator.storage.getDirectory();
        const f = await (await (await (await root.getDirectoryHandle('graal')).getDirectoryHandle('profiles')).getDirectoryHandle('Tester')).getFileHandle('bgg.json');
        return JSON.parse(await (await f.getFile()).text()).items['7'].myBaseId;
    }""")
    assert standalone_saved == "4", standalone_saved
    page.locator(".gopen").screenshot(path=str(out / "09d-standalone-under.png"))
    standalone_row.locator("g-menu-button.more button.add").click()
    standalone_row.locator(".menu button", has_text="Back to its own row").click()
    page.wait_for_timeout(900)
    assert game_rows() == rows_before and prev_tiles() == tiles_before, (game_rows(), prev_tiles())
    standalone = {"under": under_row, "tiles": " | ".join(tiles_under.splitlines())}
    page.locator(".ftabs button", has_text="Owned").first.click()
    page.wait_for_timeout(400)
    # the Rating column: yours and BGG's average; General: BGG's facts and your copy's box; Stats: ratings and plays
    rating_cell = deep_text(page.locator(".gtable .grow-row:not(.ghead) .grate").first)
    assert "★ 8" in rating_cell and "BGG 8.0" in rating_cell, rating_cell
    # the Rating column's ⋯: sort by your rating (first) or BGG's average – its name then says so
    page.locator(".ghead .th", has_text="Rating").locator("button.fn").click()
    page.locator(".colmenu label", has_text="BGG's average").click()
    page.wait_for_timeout(400)
    rating_head = deep_text(page.locator(".ghead"))
    assert "Rating · BGG's average" in rating_head, rating_head
    page.locator(".colmenu label", has_text="Your rating").click()
    page.wait_for_timeout(400)
    assert "Rating · " not in deep_text(page.locator(".ghead"))
    page.locator(".ghead .th", has_text="Rating").locator("button.fn").click()  # closes the menu
    page.wait_for_timeout(300)
    # the Filters panel: a player count BGG calls best, a price range, a searched category, a preset; their chips
    rows = page.locator(".gtable .grow-row[data-key^='g:']")
    panel = page.locator("g-filter-panel")
    field = lambda name: panel.locator(f"[data-filter={name}]")
    category = lambda name: panel.locator("g-tab-bar button", has_text=name).click()
    all_rows = rows.count()
    panel.locator("button.fbtn").click()
    assert field("bought").count() == 1 and field("players").count() == 0, "one category's filters at a time"
    page.screenshot(path=str(out / "09e-games-filters.png"))
    category("Players & time")
    field("players").locator("input").fill("4")
    field("players").locator("input").press("Tab")
    field("players").locator("select").select_option("best")
    category("Buying")
    field("total").locator("input").first.fill("100")
    field("total").locator("input").first.press("Tab")
    category("About the game")
    field("category").locator("g-suggest-field input").type("econ")
    page.wait_for_timeout(300)
    # the suggestions open over the panel's edge: nothing scrolls but their own list
    field("publisher").locator("g-suggest-field input").click()
    page.wait_for_timeout(300)
    page.screenshot(path=str(out / "09h-games-filters-search.png"))
    assert panel.locator(".fpanel").evaluate("el => [el, ...el.querySelectorAll('.fbody, .fields')].every(x => getComputedStyle(x).overflowY === 'visible')"), "the panel scrolls"
    assert field("publisher").locator(".sg").count() == 1 and field("publisher").locator(".noimg").count() == 0
    field("category").locator("g-suggest-field input").click()
    page.wait_for_timeout(300)
    field("category").locator(".sg", has_text="Economic").click()
    page.wait_for_timeout(400)
    page.screenshot(path=str(out / "09f-games-filters-on.png"))
    chips = deep_text(page.locator("g-filter-chips"))
    for part in ["Players", "4 · best", "from 100 PLN", "Economic"]:
        assert part in chips, (part, chips)
    assert rows.count() == 1 and "Filters (3)" in panel.locator("button.fbtn").inner_text(), (rows.count(), panel.locator("button.fbtn").inner_text())
    category("Players & time")
    field("players").locator("input").fill("3")
    field("players").locator("input").press("Tab")
    page.wait_for_timeout(300)
    assert rows.count() == 0, "best with 4, not 3"
    panel.locator(".ffoot button", has_text="Clear all").click()
    category("Plays")
    # what can't be is marked with the reason, and filters nothing
    field("plays").locator("input").nth(0).fill("1")
    field("plays").locator("input").nth(0).press("Tab")
    field("plays").locator("input").nth(1).fill("0")
    field("plays").locator("input").nth(1).press("Tab")
    page.wait_for_timeout(300)
    page.screenshot(path=str(out / "09g-games-filters-invalid.png"))
    assert "can't be more than" in field("plays").locator(".problem").inner_text()
    assert field("plays").locator("input[aria-invalid=true]").count() == 2
    assert rows.count() == all_rows and page.locator(".fchip").count() == 0, "an impossible range filters nothing"
    field("plays").locator("button", has_text="Never played").click()
    page.wait_for_timeout(300)
    assert rows.count() == 0 and "Never played" in deep_text(page.locator("g-filter-chips")), "a played game isn't never played"
    page.keyboard.press("Escape")
    page.wait_for_timeout(200)
    assert panel.locator(".fpanel").count() == 0, "Escape didn't close the Filters panel"
    page.locator(".fchip").first.click()
    page.wait_for_timeout(300)
    assert rows.count() == all_rows, (rows.count(), all_rows)
    # the same range from a column's menu: under the game's rating of 8
    page.locator(".ghead .th", has_text="Rating").locator("button.fn").click()
    page.locator(".colmenu .range input").nth(1).fill("7.5")
    page.locator(".colmenu .range input").nth(1).press("Tab")
    page.wait_for_timeout(300)
    assert rows.count() == 0 and "up to 7.5" in deep_text(page.locator("g-filter-chips")), deep_text(page.locator("g-filter-chips"))
    page.locator(".colmenu .range input").nth(1).fill("11")
    page.locator(".colmenu .range input").nth(1).press("Tab")
    page.wait_for_timeout(300)
    assert "Can't be more than 10" in page.locator(".colmenu .problem").inner_text() and page.locator(".fchip").count() == 0
    page.locator(".colmenu .mfoot button", has_text="Clear").click()
    page.wait_for_timeout(300)
    assert rows.count() == all_rows and page.locator(".fchip").count() == 0
    # saved filters: none at first; what's on is kept under a name (a preset by its name) in settings.json, not the browser
    saved = lambda: page.evaluate("""async () => (await (await import('../app/state.js')).state.store.file('settings.json').read()).filterSets""")
    foot = lambda text: panel.locator(".ffoot button", has_text=text)
    panel.locator("button.fbtn").click()
    assert foot("Save filters").is_disabled() and panel.locator("g-tab-bar button", has_text="Saved filters").count() == 0
    category("Buying")
    field("bought").locator("button", has_text="Last year").click()
    category("Players & time")
    field("players").locator("input").fill("4")
    field("players").locator("input").press("Tab")
    foot("Save filters").click()
    page.keyboard.type("Four players")
    page.screenshot(path=str(out / "09i-games-filters-name.png"))
    page.keyboard.press("Enter")
    page.wait_for_timeout(1200)
    page.screenshot(path=str(out / "09j-games-filters-saved.png"))
    fset = panel.locator(".fset")
    summary = deep_text(fset)
    for part in ["Four players", "Bought: Last year", "Players: 4 · can be played"]:
        assert part in summary, (part, summary)
    assert [(s["page"], s["name"], s["filters"]["bought"]["pick"]) for s in saved()] == [("games", "Four players", "lastYear")], saved()
    foot("Clear all").click()
    # a filter Graal doesn't have (any more) is left out of the summary and of what's applied
    page.evaluate("""async () => {
        const { rs } = await import('../app/reactive-state.js');
        const [s] = rs.settings.filterSets;
        s.filters.goneFilter = ['x'];
        s.filters.bought = { pick: 'goneChoice', from: '', to: '' };
    }""")
    page.wait_for_timeout(300)
    assert "Players: 4" in deep_text(fset) and "Bought" not in deep_text(fset) and "gone" not in deep_text(fset), deep_text(fset)
    fset.locator("button", has_text="Apply").click()
    page.wait_for_timeout(300)
    assert panel.locator(".fpanel").count() == 0 and page.locator(".fchip").count() == 1, "applied, and the panel closed"
    assert "4 · can be played" in deep_text(page.locator("g-filter-chips"))
    # the same name replaces the set; × asks first, and with the last set its entry goes
    panel.locator("button.fbtn").click()
    foot("Save filters").click()
    page.keyboard.type("four players")
    assert foot("Replace").count() == 1
    page.keyboard.press("Escape")
    assert panel.locator(".fpanel").count() == 1 and foot("Save filters").count() == 1, "Escape leaves only the naming"
    category("Saved filters")
    fset.locator("button", has_text="×").click()
    fset.locator("g-confirm-bar button", has_text="Remove").click()
    page.wait_for_timeout(1200)
    assert fset.count() == 0 and panel.locator("g-tab-bar button", has_text="Saved filters").count() == 0 and saved() == [], saved()
    foot("Clear all").click()
    page.keyboard.press("Escape")
    page.wait_for_timeout(300)
    assert rows.count() == all_rows
    open_game()
    inner("General")
    general_tab = deep_text(page.locator(".gopen g-game-about"))
    for part in ["3–5 · best with 4 · recommended 3–5", "296 × 296 × 72 mm", "Example edition", "Example Shop", "No in-game text"]:
        assert part in general_tab, (part, general_tab)
    inner("Stats")
    stats_tab = deep_text(page.locator(".gopen g-game-stats"))
    for part in ["★ 8", "#40", "3.27 / 5", "1 of 2", "2026: 1"]:
        assert part in stats_tab, (part, stats_tab)
    assert page.locator(".gopen g-game-stats [data-play=count]").inner_text() == "2", stats_tab
    # beside them six tiles, then the charts of its plays:
    play_tiles = deep_text(page.locator(".gopen g-game-stats g-stat-tiles"))
    for part in ["on 2 days", "2 h", "BGG: 90–150 min", "time logged in 1 of 2 plays", "43.7", "winners: 56.5", "50%", "Last played"]:
        assert part in play_tiles, (part, play_tiles)
    assert page.locator(".gopen g-game-stats .stat").count() == 6
    # wins and the highest score per player
    wins_chart = deep_text(page.locator(".gopen g-game-stats [data-chart=wins]"))
    assert "Jan" in wins_chart and "1 of 2 · 50%" in wins_chart and "0 of 1 · 0%" in wins_chart, wins_chart
    bars = page.locator(".gopen g-game-stats [data-chart=wins] .sbarh")
    assert len({round(bars.nth(i).bounding_box()["width"]) for i in range(bars.count())}) == 1, "the bars line up"
    scores_chart = deep_text(page.locator(".gopen g-game-stats [data-chart=scores]"))
    assert "61" in scores_chart and "average 55" in scores_chart, scores_chart
    assert not page.locator(".gopen g-game-stats [data-chart=together]").count()
    page.locator(".gopen").screenshot(path=str(out / "09c-game-stats.png"))
    inner("Bought")
    page.screenshot(path=str(out / "09-games.png"), full_page=True)
    here = locals()
    v.update({k: here[k] for k in ['open_game', 'inner', 'bought_rows', 'converted_line', 'missing_rows', 'missing_badges', 'materials_line', 'materials_total', 'materials_off', 'game_names', 'extra_row', 'extras_saved', 'games_json_names', 'game_total', 'games_tiles', 'games_tabs', 'linked', 'preordered_tab', 'wishlist_tab', 'sell_tab', 'general_tab', 'stats_tab', 'standalone']})
