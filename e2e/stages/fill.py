"""putting an offer up on the taught portal: filled screen by screen, never submitted, the listing recorded."""
import json

from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = ['sell', 'teach']


def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    ctx, page, sw, out, base, folder, import_id = T.ctx, T.page, T.sw, T.out, T.base, T.folder, T.import_id
    sale = v["sale"]
    taught = v["taught"]
    # ---- putting an offer up on the taught portal: the fill panel fills the form screen by screen, starts over,
    # hands the offer's photos, never presses "Dodaj ogłoszenie"; reaching the listing page records it ----
    fill = {}
    offer_id = page.evaluate("""async () => {
        const c = await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle('graal')).getDirectoryHandle('profiles')).getDirectoryHandle('Tester');
        const s = JSON.parse(await (await (await c.getFileHandle('sell.json')).getFile()).text());
        return Object.keys(s.offers)[0];
    }""")
    # what the offer page's Put up on… does (startFill: the permission prompt can't be automated): the photos in
    # IndexedDB, the job from the taught form
    page.evaluate("""async ([taught, offerId]) => {
        const { kvSet } = await import('/core/data/store.js');
        const png = await (await fetch('/icons/icon-128.png')).blob();
        await kvSet('fillfile:0', new File([png], 'a.png', { type: 'image/png' }));
        await kvSet('fillfile:1', new File([png], 'b.png', { type: 'image/png' }));
        await kvSet('fillfiles', 2);
        const { fillJob } = await import('/features/sell/fill.js');
        const job = fillJob({ id: 'olx', name: 'OLX', url: 'https://www.printables.com/sale-form-test', listingUrl: 'sale-listing-test', taught },
            { title: 'Puerto Rico + New Buildings', text: 'Gra w bardzo dobrym stanie.', format: 'text', price: 250, isNew: false,
              facts: { players: [2, 4], playtime: [90, 150], age: 12, publishers: [], categories: [] } },
            { offerId, photos: 2, lang: 'en' });
        window.__fillJob = JSON.parse(JSON.stringify(job));
    }""", [taught["taught"], offer_id])
    sale.goto("https://www.printables.com/sale-form-test")
    sale.wait_for_timeout(800)
    sw.evaluate("""async (job) => {
        const [t] = await chrome.tabs.query({ url: 'https://www.printables.com/sale-form-test' });
        await chrome.storage.local.set({ portalFill: { ...job, tabId: t.id } });
        await chrome.scripting.executeScript({ target: { tabId: t.id }, files: ['core/page/panel-frame.js', 'core/page/picker.js', 'features/sell/page/fill-mode.js', 'features/sell/page/teach.js'] });
    }""", page.evaluate("window.__fillJob"))
    fframe = None
    for _ in range(20):
        sale.wait_for_timeout(300)
        fframe = next((f for f in sale.frames if "fill.html" in f.url), None)
        if fframe:
            break
    assert fframe, "the fill panel didn't open"
    fpanel = fframe.locator("g-sell-fill-panel")
    fpanel.locator("button.fillit").wait_for(timeout=10000)
    fpanel.locator("button.fillit").click()
    sale.wait_for_timeout(3500)
    fill["title"] = sale.locator("#title").input_value()
    fill["category"] = sale.locator("#cat").input_value()
    fill["startedOver"] = sale.evaluate("!!window.__fresh")
    assert fill["title"] == "Puerto Rico + New Buildings" and fill["category"] == "Gry planszowe" and fill["startedOver"], f"the first screen: {fill}"
    fpanel.locator("button.nextit").click()
    sale.wait_for_timeout(1800)
    fill["screen2"] = sale.locator("#s2").is_visible()
    fpanel.locator("button.fillit").click()
    sale.wait_for_timeout(8000)
    fill["photos"] = sale.locator("#photocount").inner_text()
    fill["desc"] = sale.locator("#desc").input_value()
    fill["price"] = sale.locator("#price").input_value()
    fill["used"] = sale.locator("#used").get_attribute("aria-pressed")
    fill["players"] = sale.locator("#playersIn").input_value()
    fill["submitted"] = sale.evaluate("!!window.__submitted")
    fill["rows"] = deep_texts(fpanel.locator(".fr"))
    sale.screenshot(path=str(out / "08h-fill-portal.png"))
    assert fill["screen2"] and fill["photos"] == "2" and fill["price"] == "250" and "dobrym stanie" in fill["desc"], f"the second screen: {fill}"
    assert fill["used"] == "true" and fill["players"] == "2-4 graczy", f"choices: {fill}"
    assert not fill["submitted"], "the fill pressed the form's final button"
    # published (by you): the tab reaches the listing's page -> noted, the app records it on the offer
    sale.goto("https://www.printables.com/sale-listing-test/123")
    listed = None
    for _ in range(20):
        page.wait_for_timeout(500)
        listed = page.evaluate("""async (id) => {
            const c = await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle('graal')).getDirectoryHandle('profiles')).getDirectoryHandle('Tester');
            const s = JSON.parse(await (await (await c.getFileHandle('sell.json')).getFile()).text());
            return s.offers[id]?.listings?.olx?.url || null;
        }""", offer_id)
        if listed:
            break
    fill["listed"] = listed
    assert listed == "https://www.printables.com/sale-listing-test/123", f"the listing wasn't recorded: {listed!r}"
    print("FILL", json.dumps(fill)[:900], flush=True)
    sale.close()
