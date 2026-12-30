"""Card counts read from BGG's Card Sets pages (a stub): the add-ons ticked, saved per item, asked about what's missing,
the next game; sleeves suggested by card size, the Sleeves filter."""
import re

from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = ['games']

# BGG's Card Sets page: the drawer with the card sets and add-ons, Update (works them in after a moment and changes the
# address), Detailed Overview; a game without cards shows only the empty state. "Submit a Card Set" must never be clicked.
STUB_SLEEVES = """<!doctype html><html><head><meta charset="utf-8"><title>stub</title></head><body><main><div class="sleeve-tab" id="tab"></div></main>
<script>
const GAME = %s, ADDON = GAME + ': Expansion I \u2013 New Buildings', HAS = %s;
let ticked = false;
const el = (h) => { const d = document.createElement('div'); d.innerHTML = h; return d.firstElementChild; };
setTimeout(() => {
  document.getElementById('tab').innerHTML = HAS
    ? '<div class="sleeve-visualizer"><nav><div class="sleeve-visualizer__btn-container"><button id="pick">Default Card Set</button></div><a onclick="window.submitted = true">Submit a Card Set</a></nav><nav><button class="sleeve-visualizer__overview-btn">Detailed Overview</button></nav></div>'
    : '<div class="sleeve-empty-state"><p>We don\\'t have card information.</p><a onclick="window.submitted = true">add a card set</a></div>';
  if (!HAS) return;
  document.getElementById('pick').onclick = drawer;
  document.querySelector('.sleeve-visualizer__overview-btn').onclick = overview;
}, 700);
function drawer() {
  const m = el('<div class="modal-content"><button class="close">x</button><div class="input-list-modal-body"><div class="input-list__item"><input type="radio" checked><label>Default Card Set</label></div><div id="addons"></div></div><button>Update</button><button>Cancel</button></div>');
  const [close, update, cancel] = m.querySelectorAll('button');
  close.onclick = cancel.onclick = () => m.remove();
  update.onclick = () => { const on = m.querySelector('[type=checkbox]').checked; m.remove(); setTimeout(() => { ticked = on; history.pushState(null, '', location.pathname + '?cardSets=1,2'); }, 900); };
  document.body.append(m);
  // the add-ons come in a moment after the drawer, as on BGG
  setTimeout(() => { m.querySelector('#addons').innerHTML = '<div class="input-list__item"><input type="checkbox"><label>' + ADDON + '</label></div>'; }, 700);
}
function overview() {
  const row = (n, name, note) => '<tr><td>' + n + '</td><td>' + name + (note ? '<span class="card-detail-table__note">Notes: ' + note + '</span>' : '') + '</td></tr>';
  const item = (id, name) => '<tr><td><a href="/boardgame/' + id + '/x">' + name + '</a></td></tr>';
  const t = (th, rows) => '<table class="card-detail-table"><thead><tr><th>' + th + '</th></tr></thead><tbody>' + rows + '</tbody></table>';
  const m = el('<div class="modal-content"><button class="close">x</button><div class="modal-body"><h4>Items to Sleeve</h4>' + t('Base Game', item(1, GAME)) + (ticked ? t('Add-ons', item(2, ADDON)) : '')
    + '<h4>Card Totals</h4>' + t('57 x 87', row(110, GAME, 'Including 10 solo cards') + (ticked ? row(20, ADDON) : '')) + t('117 x 88 <span>\u2013</span> <span class="card-name">Boards</span>', row(4, GAME)) + '</div></div>');
  m.querySelector('.close').onclick = () => m.remove();
  document.body.append(m);
}
</script></body></html>"""


def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    ctx, page, sw, out, base = T.ctx, T.page, T.sw, T.out, T.base
    items = lambda: page.evaluate("""async () => {
        const c = await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle('graal')).getDirectoryHandle('profiles')).getDirectoryHandle('Tester');
        return JSON.parse(await (await (await c.getFileHandle('bgg.json')).getFile()).text()).items;
    }""")
    before = items()
    game = before["1"]["name"]
    page.goto(base + "#/games")
    page.wait_for_timeout(800)
    page.locator(".ftabs button", has_text="Owned").first.click()
    page.locator(".cardsbtn").click()
    menu = page.locator("g-games-cards .menu")
    pages = lambda: int(re.search(r"Pages to go through: (\d+)", deep_text(menu)).group(1))
    lists = menu.locator(".list input:not(.again)")
    assert lists.evaluate_all("els => els.map(e => [e.value, e.checked])") == [["own", True], ["preordered", False], ["prevowned", False], ["wishlist", False]]
    owned = pages()
    # the wishlist too, kept after a reload; none picked: nothing to start
    menu.locator("input[value=wishlist]").check()
    assert pages() > owned, deep_text(menu)
    # the small risk with BGG, said before you start; more on its ?
    assert "small risk that BGG" in deep_text(menu.locator(".note")), deep_text(menu)
    menu.locator(".note g-help-tip .help").hover()
    assert "crawler" in menu.locator(".note g-help-tip .tip").inner_text()
    page.screenshot(path=str(out / "09k-card-counts.png"))
    page.wait_for_timeout(1200)
    page.reload()
    page.locator(".cardsbtn").click()
    assert menu.locator("input[value=wishlist]").is_checked(), "the lists picked weren't kept"
    menu.locator("input[value=wishlist]").uncheck()
    menu.locator("input[value=own]").uncheck()
    assert "Pick at least one list" in deep_text(menu) and not page.locator(".startcards").count(), deep_text(menu)
    menu.locator("input[value=own]").check()
    assert pages() == owned
    # Start reading: the background opens the first game's page (caught here: no tab on the real BGG)
    sw.evaluate("""() => {
        self.__create = chrome.tabs.create;
        chrome.tabs.create = async (o) => { self.__opened = o.url; return (await chrome.tabs.query({ active: true }))[0]; };
    }""")
    page.locator(".startcards").click()
    page.wait_for_timeout(1000)
    opened = sw.evaluate("""async () => {
        chrome.tabs.create = self.__create;
        return [self.__opened, (await chrome.storage.local.get("cardRead")).cardRead?.games.map((g) => g.items.length)];
    }""")
    assert opened == ["https://boardgamegeek.com/boardgame/1/cards/sleeves", [2]], opened

    # what Start reading does (Playwright doesn't route a tab the extension opens): the job, in a tab with the stub
    tab = ctx.new_page()
    tab.on("console", lambda m: m.type == "error" and ERRORS.append(f"[card reader] {m.text}"))
    tab.on("pageerror", lambda e: ERRORS.append(f"[card reader pageerror] {e}"))
    tab.route("**/*", lambda r: r.fulfill(status=200, content_type="text/html; charset=utf-8", body=STUB_SLEEVES % (json.dumps(game), "true" if "/boardgame/1/" in r.request.url else "false"))
              if r.request.url.startswith("https://boardgamegeek.com/") else (r.abort() if r.request.url.startswith("http") else r.continue_()))
    games = [
        {"id": "1", "type": "game", "name": game, "items": [{"id": "1", "name": game, "want": True}, {"id": "2", "name": before["2"]["name"], "want": True}]},
        {"id": "4", "type": "game", "name": "Ricochet Robots", "items": [{"id": "4", "name": "Ricochet Robots", "want": True}]},
        {"id": "5", "type": "game", "name": "Wished Game", "items": [{"id": "5", "name": "Wished Game", "want": True}]},
    ]
    tab.goto("https://boardgamegeek.com/start")
    tab.bring_to_front()
    sw.evaluate("""async (games) => {
        const [t] = await chrome.tabs.query({ url: 'https://boardgamegeek.com/start' });
        await chrome.storage.local.set({ cardRead: { profile: 'Tester', lang: 'en', games, at: 0, counted: 0, skipped: [], tabId: t.id } });
    }""", games)
    tab.goto("https://boardgamegeek.com/boardgame/1/cards/sleeves")

    def panel():
        return tab.frame_locator("iframe[data-mg-cards]").locator("g-cards-panel")

    # the first game's page has everything: shown, but nothing saved and no other page opened without a click
    panel().locator(".saveit").wait_for(timeout=20000)
    found = deep_text(panel())
    assert "57 \u00d7 87: 110" in found and "57 \u00d7 87: 20" in found and not panel().locator(".ask").count(), found
    tab.wait_for_timeout(6000)
    assert "/boardgame/1/" in tab.url, "it went on by itself"
    assert not any("cards" in x for x in items().values()), "saved before the click"
    tab.screenshot(path=str(out / "09l-card-reader.png"))
    assert not tab.evaluate("!!window.submitted"), "the reader clicked a Submit link"
    assert tab.locator("iframe[data-mg-cards]").count() == 1, "the changed address put a second panel in"
    panel().locator(".saveit").click()
    # the second one has none: it asks; typed by hand
    try:
        tab.wait_for_url("**/boardgame/4/**", timeout=15000)
    except Exception:
        tab.screenshot(path=str(out / "09l-card-reader.png"))
        raise AssertionError(f"the reader didn't go on: {deep_text(panel())} | {tab.evaluate('document.visibilityState')} | {sw.evaluate('chrome.storage.local.get(\"cardRead\")')}")
    panel().locator(".ask select").wait_for(timeout=15000)
    assert "/boardgame/4/" in tab.url, tab.url
    # read once more: still nothing, asked again
    panel().locator(".rereadit").click()
    panel().locator(".ask select").wait_for(state="detached", timeout=5000)
    panel().locator(".ask select").wait_for(timeout=15000)
    panel().locator(".ask select").select_option("typed")
    panel().locator("g-card-rows input").first.fill("63.5 x 88")
    panel().locator("g-card-rows input").nth(1).fill("12")
    panel().locator("g-card-rows input").nth(1).press("Tab")
    tab.screenshot(path=str(out / "09m-card-reader-ask.png"))
    panel().locator(".saveit").click()
    # the third: skipped, the end
    tab.wait_for_url("**/boardgame/5/**", timeout=15000)
    panel().locator(".skipit").wait_for(timeout=15000)
    panel().locator(".skipit").click()
    panel().locator(".donetext").wait_for(timeout=10000)
    last = deep_text(panel())
    assert "Cards counted: 3" in last and "next time: 1" in last, last
    tab.close()

    page.bring_to_front()
    page.wait_for_timeout(1500)
    now = items()
    sets = {i: [(s["size"], s["count"]) for s in (now[i].get("cards") or {}).get("sets", [])] for i in ("1", "2", "4")}
    assert sets == {"1": [("57x87", 110), ("88x117", 4)], "2": [("57x87", 20)], "4": [("63.5x88", 12)]}, sets
    assert now["1"]["cards"]["sets"][0]["note"] == "Including 10 solo cards" and "cards" not in now["5"], now["1"]["cards"]
    assert now["4"]["cards"]["from"] == "you", now["4"]["cards"]

    # read again: what's saved is compared – typed (stays unless you say so), from BGG (its new count picked), not there
    saved = lambda frm, count: {"at": "2026-01-02", "from": frm, "sets": [{"size": "57x87", "count": count}]}
    again = [{"id": "1", "type": "game", "name": game, "items": [
        {"id": "1", "name": game, "want": False, "saved": saved("you", 100)},
        {"id": "2", "name": before["2"]["name"], "want": False, "saved": saved("bgg", 19)},
        {"id": "4", "name": "Ricochet Robots", "want": False, "saved": saved("you", 12)}]}]
    tab = ctx.new_page()
    tab.route("**/*", lambda r: r.fulfill(status=200, content_type="text/html; charset=utf-8", body=STUB_SLEEVES % (json.dumps(game), "true"))
              if r.request.url.startswith("https://boardgamegeek.com/") else (r.abort() if r.request.url.startswith("http") else r.continue_()))
    tab.goto("https://boardgamegeek.com/start")
    tab.bring_to_front()
    sw.evaluate("""async (games) => {
        const [t] = await chrome.tabs.query({ url: 'https://boardgamegeek.com/start' });
        await chrome.storage.local.set({ cardRead: { profile: 'Tester', lang: 'en', games, at: 0, counted: 0, skipped: [], tabId: t.id } });
    }""", again)
    tab.goto("https://boardgamegeek.com/boardgame/1/cards/sleeves")
    panel().locator(".saveit").wait_for(timeout=20000)
    tab.screenshot(path=str(out / "09p-card-reader-again.png"))
    diff = panel().locator(".diff")
    assert diff.count() == 2 and "what you typed: 57 \u00d7 87: 100" in deep_text(diff.nth(0)) and "BGG's: 57 \u00d7 87: 110" in deep_text(diff.nth(0)), deep_text(panel())
    assert diff.nth(0).locator(".keepit").is_checked() and diff.nth(1).locator(".takeit").is_checked(), "the picks at first"
    assert "Ricochet Robots" in deep_text(panel().locator(".kept")), deep_text(panel())
    panel().locator(".saveit").click()
    panel().locator(".donetext").wait_for(timeout=10000)
    assert "Cards counted: 1" in deep_text(panel()) and "Checked and kept: 2" in deep_text(panel()), deep_text(panel())
    tab.close()
    page.bring_to_front()
    page.wait_for_timeout(1500)
    now = items()
    assert now["1"]["cards"].get("checked") and now["4"]["cards"].get("checked") and "checked" not in now["2"]["cards"], now["1"]["cards"]
    # all counted: nothing to read, unless the counted ones are checked again
    page.locator(".cardsbtn").click()
    assert "has its cards counted" in deep_text(menu), deep_text(menu)
    menu.locator("input.again").check()
    assert pages() == owned
    page.keyboard.press("Escape")

    # the Materials tab: the counts, a size left out, + sleeves suggests the product for the card size
    page.goto(base + "#/games")
    page.wait_for_timeout(800)
    if page.locator(".gopen").count() == 0:
        page.locator(".gtable .grow-row[data-key='g:1'] .tog").click()
    page.locator(".gopen .itabs button", has_text="Materials").first.click()
    page.wait_for_timeout(400)
    blocks = page.locator(".gopen .materials .mitem")
    exp = blocks.filter(has_text="New Buildings").first
    exp.locator("button", has_text="+ sleeves").click()
    page.wait_for_timeout(400)
    assert exp.locator("select").input_value() == "sloyca-58x88" and exp.locator("input.cnt").input_value() == "20", "the suggested sleeves"
    main = page.locator(".gopen .materials g-game-cards").first
    main.locator(".set", has_text="117").locator("button").click()
    # the row taken off again: Mark as sleeved puts it back for every size
    exp.locator(".slrow button").click()
    exp.locator(".sleeveall").click(timeout=5000)
    page.wait_for_timeout(1200)
    page.screenshot(path=str(out / "09n-materials-cards.png"))
    assert "\u2713 sleeved" in deep_text(main) and "\u2713 sleeved" in deep_text(exp), (deep_text(main), deep_text(exp))
    now = items()
    assert now["2"]["sleeves"] == [{"productId": "sloyca-58x88", "count": 20}], now["2"]["sleeves"]
    assert now["1"]["cards"]["sets"][1]["skip"] is True, now["1"]["cards"]

    # plastic cards: one tick for the game and its expansions; the counts stay, nothing to sleeve is offered
    tick = page.locator(".gopen .nosleeves input")
    tick.check()
    page.wait_for_timeout(1200)
    page.screenshot(path=str(out / "09o-no-sleeves.png"))
    assert "20 cards" in deep_text(exp) and exp.locator("button", has_text="+ sleeves").count() == 0, deep_text(exp)
    assert "\u2713 sleeved" not in deep_text(exp) and items()["1"]["noSleeves"] is True
    tick.uncheck()
    page.wait_for_timeout(1200)
    assert "noSleeves" not in items()["1"]

    # put back what the later stages expect of the game's materials
    page.evaluate("""async (sleeves) => {
        const { state, saveBgg } = await import('/app/state.js');
        const { bumpData } = await import('/app/reactive-state.js');
        for (const id of ['1', '2']) {
            if (sleeves[id]) state.bgg.items[id].sleeves = sleeves[id];
            else delete state.bgg.items[id].sleeves;
        }
        await saveBgg();
        bumpData();
    }""", {i: before[i].get("sleeves") for i in ("1", "2")})
    v["cards_report"] = {"end": last}
