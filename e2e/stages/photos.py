"""Photos: the model page's editor (crop, rotate; a copy, the original kept), Convert to WebP (hidden while Settings keep
the original's format; copies; replacing the originals from the Models page), a sale offer's photos with
their own setting."""
from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = []

# a model folder of its own, in the sandbox models folder: two JPGs, a PNG, a small WebP; a model using it
SETUP = """async () => {
    const st = (await import('/app/state.js')).state;
    const { saveModel } = await import('/app/state.js');
    const dir = await (await st.modelsRoot.getDirectoryHandle('Photo Test', { create: true })).getDirectoryHandle('photos', { create: true });
    const make = async (name, type, w, h) => {
        const c = new OffscreenCanvas(w, h);
        const g = c.getContext('2d');
        for (let i = 0; i < 400; i++) { g.fillStyle = `hsl(${(i * 37) % 360} 70% 50%)`; g.fillRect((i * 97) % w, (i * 61) % h, w / 8, h / 8); }
        const out = await (await dir.getFileHandle(name, { create: true })).createWritable();
        await out.write(await c.convertToBlob({ type, quality: 0.95 }));
        await out.close();
    };
    await make('1.jpg', 'image/jpeg', 3200, 2400);
    await make('2.jpg', 'image/jpeg', 800, 600);
    await make('3.png', 'image/png', 600, 600);
    await make('4.webp', 'image/webp', 400, 300);
    await saveModel({ id: 'photo-test', title: 'Photo Test', game: '', features: [], tags: [], params: {}, stats: {}, sections: {}, published: {},
        files: { folder: 'Photo Test', photosDir: 'photos', stlDir: '', threeMf: [], extraSets: [], photoOrder: ['2.jpg', '1.jpg', '3.png', '4.webp'], photoExcluded: [] } });
}"""

STATE = """async () => {
    const st = (await import('/app/state.js')).state;
    const dir = await (await st.modelsRoot.getDirectoryHandle('Photo Test')).getDirectoryHandle('photos');
    const list = async (d) => { const o = {}; for await (const [n, h] of d.entries()) if (h.kind === 'file') { const b = await createImageBitmap(await h.getFile()); o[n] = [b.width, b.height, (await h.getFile()).size]; } return o; };
    const copies = await dir.getDirectoryHandle('graal-edited').catch(() => null);
    const m = await st.store.model('photo-test');
    return { photos: await list(dir), copies: copies ? await list(copies) : null, files: m.files, touched: m.updatedLocal };
}"""


def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    page, out, base = T.page, T.out, T.base

    def setting(mode, what="models", tab="publish"):
        page.goto(base + f"#/settings/{tab}")
        page.locator(f"g-settings-photos label[data-mode={mode}] input[name=photos-{what}]").click()
        page.wait_for_timeout(1000)

    def converted():
        """Waits until the conversion started by the last click is over (wait_for_function doesn't await a promise)."""
        for _ in range(300):
            page.wait_for_timeout(200)
            if not page.evaluate("async () => (await import('/features/models/photo-convert.js')).conv.running"):
                return
        raise AssertionError("still converting after a minute")

    def open_files():
        page.goto(base + "#/")
        page.wait_for_timeout(300)
        page.goto(base + "#/model/photo-test")
        page.locator("g-model-rail .vtabs button", has_text="Files").first.click(timeout=8000)
        page.locator("g-model-photos .photo").nth(3).wait_for(timeout=8000)
        page.wait_for_timeout(1200)

    page.goto(base + "#/")
    page.wait_for_timeout(500)
    page.evaluate(SETUP)
    start = page.evaluate(STATE)

    # ---- the editor: the original's format, a copy ----
    open_files()
    assert page.locator("button.convert").count() == 0, "no Convert to WebP while the original's format is kept"
    page.locator("g-model-photos .photo").nth(1).locator("button.edit").click()
    ed = page.locator("g-photo-editor")
    ed.locator("canvas").wait_for()
    page.wait_for_timeout(500)
    assert ed.locator("button.save").is_disabled(), "nothing edited: nothing to save"
    ed.locator("button[data-ratio='1:1']").click()
    page.wait_for_timeout(900)
    page.screenshot(path=str(out / "60-photo-editor.png"))
    box = ed.locator(".crop .se").bounding_box()
    page.mouse.move(box["x"] + 9, box["y"] + 9)
    page.mouse.down()
    page.mouse.move(box["x"] - 91, box["y"] - 91, steps=5)
    page.mouse.up()
    ed.locator("button.right").click()
    ed.locator("input[data-of=brightness]").fill("20")
    page.wait_for_timeout(900)
    page.screenshot(path=str(out / "60b-photo-editor-turned.png"))
    ed.locator("button.save").click()
    ed.wait_for(state="detached")
    page.wait_for_timeout(1500)
    got = page.evaluate(STATE)
    assert got["photos"] == start["photos"], "the originals stay as they were"
    w, h, size = got["copies"]["1.jpg"]
    assert w == h and w <= 2400 and size < start["photos"]["1.jpg"][2], got["copies"]
    assert got["files"]["photoEdits"]["1.jpg"]["edit"]["turn"] == 90, got["files"]
    assert page.locator("g-model-photos .photo .done", has_text="edited").count() == 1
    page.screenshot(path=str(out / "60c-photos.png"))

    # ---- copies as WebP: the button counts what isn't WebP yet, an edit is kept ----
    setting("webp")
    page.screenshot(path=str(out / "60d-settings-photos.png"), full_page=True)
    open_files()
    convert = page.locator("g-model-photos button.convert")
    assert "(3)" in convert.inner_text(), convert.inner_text()
    touched = page.evaluate(STATE)["touched"]
    convert.click()
    converted()
    page.wait_for_timeout(1500)
    got = page.evaluate(STATE)
    assert sorted(got["photos"]) == ["1.jpg", "2.jpg", "3.png", "4.webp"], got["photos"]
    assert sorted(got["copies"]) == ["1.webp", "2.webp", "3.webp"], got["copies"]
    assert got["copies"]["1.webp"][0] == got["copies"]["1.webp"][1] and got["copies"]["2.webp"][:2] == [800, 600], got["copies"]
    assert got["touched"] == touched, "converting doesn't move last modified"
    assert convert.count() == 0, "all WebP: no button"

    # ---- back to the original ----
    page.locator("g-model-photos .photo").nth(0).locator("button.edit").click()
    ed.locator("button.original").click()
    ed.wait_for(state="detached")
    page.wait_for_timeout(1500)
    assert sorted(page.evaluate(STATE)["copies"]) == ["1.webp", "3.webp"]
    assert "(1)" in convert.inner_text()

    # ---- WebP only, from the Models page: asks first, then the originals are replaced ----
    setting("replace")
    page.goto(base + "#/")
    page.evaluate("""async () => {
        const { state } = await import('/app/state.js');
        window.keep = state.models;
        state.models = state.models.filter(m => m.id === 'photo-test'); // (the others' folder is the user's own copy: left alone)
        (await import('/app/reactive-state.js')).bumpData();
    }""")
    everywhere = page.locator("g-models-page button.convert")
    everywhere.wait_for()
    assert "(1)" in everywhere.inner_text(), everywhere.inner_text()
    page.screenshot(path=str(out / "60e-models-convert.png"))
    everywhere.click()
    page.locator("g-confirm-dialog button", has_text="Replace the originals").click()
    converted()
    page.wait_for_timeout(800)
    got = page.evaluate(STATE)
    assert sorted(got["photos"]) == ["1.jpg", "2.webp", "3.png", "4.webp"], got["photos"]
    assert got["files"]["photoOrder"][0] == "2.webp", got["files"]
    assert everywhere.count() == 0

    # ---- a sale offer's photos: a setting of its own ----
    setting("webp", "sell", "portals")
    page.evaluate("""async () => {
        const { state, saveSell } = await import('/app/state.js');
        const { newOffer } = await import('/features/sell/offers.js');
        const o = newOffer(state.bgg, { name: 'Photo Game' }, { id: 'photo-offer' });
        o.photos = { folder: 'Photo Test/photos', order: [], excluded: [] };
        state.sell.offers['photo-offer'] = o;
        await saveSell();
    }""")
    page.goto(base + "#/sell/photo-offer")
    page.locator("g-sell-offer-rail .vtabs button", has_text="Photos").first.click(timeout=8000)
    page.locator("g-sell-offer-photos .photo").first.locator("button.edit").click(timeout=8000)
    ed.locator("canvas").wait_for()
    page.wait_for_timeout(400)
    ed.locator("button.left").click()
    page.wait_for_timeout(600)
    ed.locator("button.save").click()
    ed.wait_for(state="detached")
    page.wait_for_timeout(1500)
    sale = page.evaluate("""async () => {
        const { state } = await import('/app/state.js');
        const { photoFilesOf } = await import('/features/sell/sell-data.js');
        const o = state.sell.offers['photo-offer'];
        const files = await photoFilesOf(o);
        const b = await createImageBitmap(files[0]);
        return { edits: o.photos.edits, first: [files[0].name, files[0].type, b.width, b.height] };
    }""")
    assert sale["edits"]["1.jpg"]["edit"]["turn"] == 270 and sale["first"][1:] == ["image/webp", 1800, 2400], sale
    page.screenshot(path=str(out / "60f-offer-photos.png"))

    # Convert to WebP: on the offer copies; from the Sell page, WebP only – but these photos are a model's, whose
    # setting keeps the originals: copies again, and nothing to confirm
    def offer_state():
        return page.evaluate("""async () => {
            const { state } = await import('/app/state.js');
            const { photoFilesOf } = await import('/features/sell/sell-data.js');
            const o = (await state.store.file('sell.json').read()).offers['photo-offer'];
            return { edits: Object.keys(o.photos.edits || {}).sort(), updated: o.updatedAt, types: (await photoFilesOf(state.sell.offers['photo-offer'])).map(f => f.type) };
        }""")
    page.evaluate("""async () => {
        const { state } = await import('/app/state.js');
        window.others = { ...state.sell.offers };
        const { rs } = await import('/app/reactive-state.js');
        for (const id of Object.keys(window.others)) if (id !== 'photo-offer') delete rs.sell.offers[id];
    }""")
    convert_offer = page.locator("g-sell-offer-photos button.convert")
    assert "(1)" in convert_offer.inner_text(), convert_offer.inner_text()
    was = offer_state()
    convert_offer.click()
    convert_offer.wait_for(state="detached")
    converted()
    page.wait_for_timeout(500)
    now = offer_state()
    assert now["edits"] == ["1.jpg", "3.png"] and set(now["types"]) == {"image/webp"}, now
    assert now["updated"] == was["updated"], "converting doesn't change the offer's date"
    assert convert_offer.count() == 0

    page.evaluate("""async () => {
        const { state, saveSell } = await import('/app/state.js');
        const { rs } = await import('/app/reactive-state.js');
        rs.settings.photoEdits.models = 'copy';
        rs.settings.photoEdits.sell = 'replace';
        rs.sell.offers['photo-offer'].photos.edits = {};
        await saveSell();
    }""")
    page.evaluate("location.hash = '#/sell'")
    all_offers = page.locator("g-sell-page button.convert")
    all_offers.wait_for()
    assert "(2)" in all_offers.inner_text(), all_offers.inner_text()
    page.screenshot(path=str(out / "60g-sell-convert.png"))
    all_offers.click()
    all_offers.wait_for(state="detached")
    converted()
    assert page.locator("g-confirm-dialog").count() == 0
    assert sorted(page.evaluate(STATE)["photos"]) == ["1.jpg", "2.webp", "3.png", "4.webp"], "a model's originals stay"
    # on photos of its own the originals go, after a question
    page.evaluate("""async () => {
        const { state } = await import('/app/state.js');
        const from = await (await state.modelsRoot.getDirectoryHandle('Photo Test')).getDirectoryHandle('photos');
        const to = await (await state.modelsRoot.getDirectoryHandle('Photo Test')).getDirectoryHandle('sale', { create: true });
        const w = await (await to.getFileHandle('1.jpg', { create: true })).createWritable();
        await w.write(await (await from.getFileHandle('1.jpg')).getFile());
        await w.close();
        const { rs } = await import('/app/reactive-state.js');
        rs.sell.offers['photo-offer'].photos = { folder: 'Photo Test/sale', order: ['1.jpg'], excluded: [], edits: {} };
    }""")
    page.evaluate("location.hash = '#/sell/photo-offer'")
    convert_offer.wait_for()
    convert_offer.click()
    page.locator("g-confirm-dialog button", has_text="Replace the originals").click()
    page.wait_for_timeout(300)
    converted()
    page.wait_for_timeout(500)
    sale_files = page.evaluate("""async () => {
        const { state } = await import('/app/state.js');
        const d = await (await state.modelsRoot.getDirectoryHandle('Photo Test')).getDirectoryHandle('sale');
        const names = [];
        for await (const [n] of d.entries()) names.push(n);
        return [names, [...state.sell.offers['photo-offer'].photos.order]];
    }""")
    assert sale_files == [["1.webp"], ["1.webp"]], sale_files

    # ---- leave things as the next stages expect them ----
    page.evaluate("""async () => {
        const { state, saveSell } = await import('/app/state.js');
        Object.assign(state.sell.offers, window.others);
        delete state.sell.offers['photo-offer'];
        await saveSell();
        await state.store.trashModel('photo-test');
        state.models = window.keep.filter(m => m.id !== 'photo-test');
        await state.modelsRoot.removeEntry('Photo Test', { recursive: true });
    }""")
    setting("copy")
    setting("copy", "sell", "portals")
    v["photos"] = {"copies": sorted(got["copies"] or [])}
