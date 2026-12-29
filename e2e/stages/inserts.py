"""Inserts (other people's): one added by a Printables link (a stub API: its text, photos, files, a G-code's grams; the
game and an expansion guessed from its title), its status and filament counting on the Games page, its photos saved
in the inserts folder, a shop's product read from its tab (what the right-click item does) with its price; My models
off keeps the Inserts page, Models off hides it."""
import base64
import json
import struct
import zlib

from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = []

# a 1×1 PNG (a photo the stub site serves)
PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==")


def photo(size=200):
    """A PNG big enough to be worth making a WebP of (a made-up pattern)."""
    rows = b"".join(b"\0" + bytes(c for x in range(size) for c in ((x * y) % 256, (x * 7) % 256, (y * 5) % 256)) for y in range(size))
    chunk = lambda kind, data: struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b"")


# a shop's product page: JSON-LD Product with photos and a price
STUB_SHOP = """<html><head><title>Sample Tray – Example Shop</title>
<meta property="og:title" content="Sample Tray">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"Sample Tray for {game}",
"description":"A wooden tray.\\nFits sleeved cards.","image":["https://www.printables.com/shop-test/1.png","https://www.printables.com/shop-test/2.png"],
"brand":{"@type":"Brand","name":"Example Brand"},"offers":{"@type":"Offer","price":"75.00","priceCurrency":"PLN"}}</script>
</head><body><h1>Sample Tray</h1><p>75,00 zł</p></body></html>"""


def wait_hash(page, start, tries=40):
    """Wait until the app's address starts with `start` (the extension's page allows no string evaluation)."""
    for _ in range(tries):
        if page.evaluate("location.hash").startswith(start):
            return
        page.wait_for_timeout(250)
    raise AssertionError(f"the page didn't go to {start}: {page.evaluate('location.hash')}")


def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    ctx, page, sw, out, base, game = T.ctx, T.page, T.sw, T.out, T.base, T.folder.name
    rep = {}

    # never the real sites: Printables' API and its photos are stubs
    def printables(r):
        print_ = {
            "id": "999001", "slug": "test-insert", "name": f"{game} insert with New Buildings",
            "summary": "", "description": "<p>Holds <b>everything</b>.</p><ul><li>Card box</li><li>Token tray</li></ul>",
            "tags": [{"name": "boardgame"}], "images": [{"filePath": "media/prints/999001/a.png"}, {"filePath": "media/prints/999001/b.png"}],
            "user": {"id": "1", "publicUsername": "maker123", "handle": "maker123_1"}, "license": {"name": "CC", "abbreviation": "CC-BY"},
            "stls": [{"id": "10", "name": "box.stl", "fileSize": 2048}],
            "gcodes": [{"id": "20", "name": "all_PLA.gcode", "fileSize": 4096, "weight": 240.2, "printDuration": "7.5", "material": {"name": "PLA"}}],
            "slas": [], "otherFiles": [], "downloadCount": 12, "likesCount": 3, "makesCount": 1,
            "firstPublish": "2026-01-02T00:00:00Z", "datePublished": "2026-02-03T00:00:00Z",
        }
        r.fulfill(status=200, content_type="application/json", body=json.dumps({"data": {"print": print_}}))

    page.route("https://api.printables.com/**", printables)
    page.route("https://media.printables.com/**", lambda r: r.fulfill(status=200, content_type="image/png", body=photo() if "/a.png" in r.request.url else PNG))
    # (the stub shop's photos are on www.printables.com/shop-test: shown in the app too)
    page.route("https://www.printables.com/**", lambda r: r.fulfill(status=200, content_type="image/png", body=PNG))

    # the inserts folder (Settings › Folders): an OPFS folder, read when the app opens
    page.evaluate("""async () => {
        const root = await navigator.storage.getDirectory();
        const d = await root.getDirectoryHandle('inserts', { create: true });
        const s = await import('../core/data/store.js');
        await s.kvSet('insertsRoot:Tester', d);
    }""")
    page.goto(base + "#/inserts")
    page.reload()
    page.wait_for_timeout(1200)

    # ---- the page: under Models, empty at first ----
    assert "active" in page.locator(".appnav [data-nav=library]").get_attribute("class")
    rep["empty"] = deep_text(page.locator("g-inserts-page"))
    assert "No inserts yet" in rep["empty"], rep["empty"]

    # ---- a Printables link: read, its game and expansion guessed, its page opens ----
    page.locator("g-inserts-page input.link").fill("https://www.printables.com/model/999001-test-insert")
    page.locator("g-inserts-page button.add").click()
    wait_hash(page, "#/insert/")
    page.wait_for_timeout(600)
    rep["page"] = deep_text(page.locator("g-insert-page"))
    assert f"{game} insert with New Buildings" in rep["page"], rep["page"]
    assert "maker123" in rep["page"] and "Holds everything" in rep["page"] and "Token tray" in rep["page"], rep["page"]
    about = page.locator("g-insert-about")
    rep["game"] = deep_text(about.locator(".gname"))
    assert rep["game"] == game, rep["game"]
    assert about.locator(".exp", has_text="New Buildings").locator("input").is_checked()
    assert about.locator("input.grams").input_value() == "240"
    rep["files"] = deep_text(page.locator("g-insert-files .sitefiles"))
    assert "box.stl" in rep["files"] and "all_PLA.gcode" in rep["files"], rep["files"]
    page.screenshot(path=str(out / "inserts-page.png"), full_page=True)

    # ---- printed: it counts in the game's total ----
    about.locator("g-tab-bar.status button", has_text="Printed").click()
    page.wait_for_timeout(500)
    # a game with a model of yours counts that one (an earlier stage made one): this insert picked instead
    if about.locator("button.use-cost").count():
        about.locator("button.use-cost").click()
        page.wait_for_timeout(500)
    rep["counts"] = deep_text(about)
    assert f"Counts in the total of {game}" in rep["counts"], rep["counts"]

    # ---- its photos into the inserts folder ----
    page.locator("g-insert-files button.save-photos").click()
    page.wait_for_timeout(1500)
    rep["photos"] = page.evaluate("""async (game) => {
        const root = await navigator.storage.getDirectory();
        let d = await root.getDirectoryHandle('inserts');
        const names = [];
        const walk = async (dir, path) => { for await (const [n, h] of dir.entries()) h.kind === 'directory' ? await walk(h, path + n + '/') : names.push(path + n); };
        await walk(d, '');
        return names.sort();
    }""", game)
    assert len([p for p in rep["photos"] if "/photos/" in p]) == 2, rep["photos"]
    # the first as WebP; the second (one pixel) wouldn't get smaller: kept as it is
    assert [p.split("/photos/")[1] for p in rep["photos"] if "/photos/" in p] == ["01-a.webp", "02-b.png"], rep["photos"]

    # ---- saved in inserts.json ----
    saved = page.evaluate("""async () => {
        const root = await navigator.storage.getDirectory();
        const f = await (await (await (await root.getDirectoryHandle('graal')).getDirectoryHandle('profiles')).getDirectoryHandle('Tester')).getFileHandle('inserts.json');
        return JSON.parse(await (await f.getFile()).text());
    }""")
    ins = list(saved["inserts"].values())[0]
    assert ins["status"] == "have" and ins["game"] == "1" and ins["expansions"] == {"2": True}, ins
    assert len(ins["saved"]["images"]) == 2, ins["saved"]

    # ---- the Games page: the game's ✓, its Insert tab shows it ----
    page.goto(base + "#/games")
    page.wait_for_timeout(1200)
    row = page.locator(".gtable .grow-row:not(.ghead)", has_text=game).first
    assert row.locator(".gins .yes").count() == 1
    if page.locator(".gopen").count() == 0:
        row.locator(".tog").click()
        page.wait_for_timeout(400)
    page.locator(".gopen .itabs button", has_text="Insert").first.click()
    page.wait_for_timeout(500)
    rep["gameTab"] = deep_text(page.locator("g-game-insert"))
    assert "insert with New Buildings" in rep["gameTab"] and "240 g" in rep["gameTab"], rep["gameTab"]

    # ---- a shop's tab, read as the right-click item does (its menu can't be clicked from a test) ----
    shop = ctx.new_page()
    shop.route("**/*", lambda r: r.fulfill(status=200, body=STUB_SHOP.replace("{game}", game), content_type="text/html; charset=utf-8")
               if r.request.url.startswith("https://www.printables.com/shop-test")
               else (r.abort() if r.request.url.startswith("http") else r.continue_()))
    shop.goto("https://www.printables.com/shop-test/tray")
    shop.wait_for_timeout(500)
    # (from the app's page: the worker can't import a module on the fly; background.js does the same)
    page.evaluate("""async () => {
        const [t] = await chrome.tabs.query({ url: 'https://www.printables.com/shop-test/*' });
        const { grab } = await import('../features/inserts/grab.js');
        const shops = await (await fetch(chrome.runtime.getURL('features/inserts/shops.json'))).json();
        const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: t.id }, func: grab, args: [shops] });
        await chrome.storage.local.set({ ['insertCaptured:' + Date.now()]: { reading: result } });
    }""")
    shop.close()
    page.goto(base + "#/inserts")
    wait_hash(page, "#/insert/")
    page.wait_for_timeout(600)
    rep["shop"] = deep_text(page.locator("g-insert-page"))
    assert f"Sample Tray for {game}" in rep["shop"] and "Example Brand" in rep["shop"], rep["shop"]
    assert "75 PLN" in deep_text(page.locator("g-insert-about .shop-price")), rep["shop"]
    assert not page.locator("g-insert-files").count()  # a product: no files

    # ---- the list: both, by status ----
    page.goto(base + "#/inserts")
    page.wait_for_timeout(600)
    assert page.locator("g-inserts-page .tile.ins").count() == 2
    page.locator("g-inserts-page g-tab-bar button", has_text="Have").click()
    page.wait_for_timeout(300)
    assert page.locator("g-inserts-page .tile.ins").count() == 1

    # ---- My models off: the Inserts page stays; other people's inserts off: it goes, My models stays ----
    def flip(cls):
        page.goto(base + "#/settings/features")
        page.wait_for_timeout(500)
        page.locator(f"g-settings-features g-switch-toggle.{cls} label.switch").click()
        page.wait_for_timeout(900)

    flip("sw-mymodels")
    page.locator(".appnav [data-nav=library]").click()
    page.wait_for_timeout(600)
    assert page.locator("g-inserts-page").is_visible() and not page.locator("g-models-head .sides").count()
    flip("sw-mymodels")
    flip("sw-models")
    page.locator(".appnav [data-nav=library]").click()
    page.wait_for_timeout(600)
    assert page.locator("g-models-page").is_visible() and page.locator("g-models-head .sides button").count() == 2  # My models, Statistics
    flip("sw-models")
    page.locator(".appnav [data-nav=library]").click()
    page.wait_for_timeout(600)
    assert page.locator("g-models-head .sides button").count() == 3
    v["inserts_report"] = rep
