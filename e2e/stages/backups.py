"""Backups: the older kind (a folder of copies per file) turned into ZIPs when Graal opens; Settings › Backups lists them,
Back up now adds one, Restore asks, puts the data back as it was (what was added since goes) and opens Graal again on
it, and the backup made before it undoes it. A cover saved as WebP, one saved as JPG before still shown."""
from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = []

# the open profile's folder in the sandbox (e2e/smoke.py)
CFG = """const cfg = await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle('graal')).getDirectoryHandle('profiles')).getDirectoryHandle('Tester');
    const put = async (path, text) => {
        const parts = path.split('/');
        const name = parts.pop();
        let d = cfg;
        for (const p of parts) d = await d.getDirectoryHandle(p, { create: true });
        const w = await (await d.getFileHandle(name, { create: true })).createWritable();
        await w.write(text);
        await w.close();
    };
    const names = async path => {
        const d = await cfg.getDirectoryHandle(path, { create: true });
        const out = [];
        for await (const [n] of d.entries()) out.push(n);
        return out.sort();
    };"""


def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    page, out, base = T.page, T.out, T.base
    rep = v.setdefault("backups_report", {})
    page.goto(base + "#/settings/sync")
    page.wait_for_selector("g-settings-page", timeout=10000)

    # ---- the older kind of backups, turned into ZIPs when Graal opens ----
    page.evaluate("""async () => {
        """ + CFG + """
        const plans = text => JSON.stringify({ items: [{ id: 'old', kind: 'new', game: 'Old Game', text }] });
        await put('backups/plans.json/2025-03-01T10-00-00.json', plans('first'));
        await put('backups/plans.json/2025-03-04T10-00-00.json', plans('second'));
        await put('backups/models__long-gone.json/2025-03-04T10-00-03.json', JSON.stringify({ id: 'long-gone', title: 'Long gone' }));
    }""")
    page.reload()
    page.wait_for_selector("g-settings-page", timeout=20000)
    page.wait_for_timeout(500)
    rep["converted"] = page.evaluate("async () => {" + CFG + " return names('backups'); }")
    assert {"2025-03-01T10-00-00-converted.zip", "2025-03-04T10-00-00-converted.zip"} <= set(rep["converted"]), rep["converted"]
    assert not [n for n in rep["converted"] if n.endswith(".json")], rep["converted"]

    # ---- Settings › Backups: the list, Back up now ----
    page.locator("g-settings-page .vtabs button", has_text="Backups").click()
    panel = page.locator("g-settings-backups")
    panel.locator("li.backup").first.wait_for(timeout=5000)
    rows = panel.locator("li.backup").count()
    assert "converted" in deep_text(panel.locator("li.backup").last), deep_text(panel)
    panel.locator("button.backup-now").click()
    panel.locator("li.backup .badge", has_text="yours").first.wait_for(timeout=5000)
    assert panel.locator("li.backup").count() == rows + 1, "Back up now didn't add one to the list"
    now = page.evaluate("async () => { const { state } = await import('/app/state.js'); return { plans: JSON.stringify(state.plans), models: state.models.map(m => m.id).sort() }; }")

    # ---- a model added after the backup, then the oldest one put back ----
    page.evaluate("async () => {" + CFG + " await put('models/added-later.json', JSON.stringify({ id: 'added-later', title: 'Added later' })); }")
    oldest = panel.locator("li.backup").last
    oldest.locator("button.restore").click()
    rep["asked"] = deep_text(oldest.locator("g-confirm-bar"))
    assert "backed up first" in rep["asked"], rep["asked"]
    page.screenshot(path=str(out / "11-backups.png"))
    with page.expect_navigation():
        oldest.locator("g-confirm-bar button.primary").click()
    page.wait_for_selector("g-settings-backups li.backup", timeout=20000)
    held = page.evaluate("async () => { const { state } = await import('/app/state.js'); return { plans: state.plans.items, models: state.models.map(m => m.id).sort() }; }")
    assert [p["text"] for p in held["plans"]] == ["first"], held
    assert "long-gone" in held["models"] and "added-later" not in held["models"], held
    before = page.locator("g-settings-backups li.backup", has=page.locator(".badge", has_text="before restoring")).first
    assert before.count() == 1, deep_text(page.locator("g-settings-backups"))

    # ---- and undone: the backup made before it ----
    before.locator("button.restore").click()
    with page.expect_navigation():
        before.locator("g-confirm-bar button.primary").click()
    page.wait_for_selector("g-settings-backups li.backup", timeout=20000)
    back = page.evaluate("async () => { const { state } = await import('/app/state.js'); return { plans: JSON.stringify(state.plans), models: state.models.map(m => m.id).sort() }; }")
    assert back["plans"] == now["plans"], back
    assert back["models"] == sorted(now["models"] + ["added-later"]), back

    # ---- covers: WebP now, the JPG from before is replaced by the next one saved ----
    rep["thumb"] = page.evaluate("""async () => {
        """ + CFG + """
        const { state } = await import('/app/state.js');
        const { thumbnailOf } = await import('/features/models/files.js');
        const c = new OffscreenCanvas(1000, 500);
        c.getContext('2d').fillRect(0, 0, 500, 500);
        const picture = await c.convertToBlob({ type: 'image/png' });
        await put('thumbs/cover-test.jpg', 'jpg');
        const old = await (await state.store.thumb('cover-test')).text();
        await state.store.saveThumb('cover-test', await thumbnailOf(picture));
        const bmp = await createImageBitmap(await state.store.thumb('cover-test'));
        const files = (await names('thumbs')).filter(n => n.startsWith('cover-test'));
        await (await cfg.getDirectoryHandle('thumbs')).removeEntry('cover-test.webp');
        await (await cfg.getDirectoryHandle('models')).removeEntry('added-later.json');
        // a fetched photo: at most 1600 px, WebP; one that's small enough already stays the file it was
        const { smallerPhoto } = await import('/core/image.js');
        const big = new OffscreenCanvas(3200, 1600);
        const g = big.getContext('2d');
        for (let i = 0; i < 400; i++) { g.fillStyle = `hsl(${i * 37} 60% 50%)`; g.fillRect((i * 97) % 3200, (i * 53) % 1600, 200, 120); }
        const jpg = await big.convertToBlob({ type: 'image/jpeg', quality: 0.95 });
        const small = await smallerPhoto(jpg);
        const s = await createImageBitmap(small);
        const again = await smallerPhoto(small);
        const text = new Blob(['not a picture'], { type: 'image/png' });
        return { old, files, size: [bmp.width, bmp.height], photo: [small.type, s.width, s.height, small.size < jpg.size], kept: again === small, unreadable: (await smallerPhoto(text)) === text };
    }""")
    assert rep["thumb"] == {"old": "jpg", "files": ["cover-test.webp"], "size": [480, 240], "photo": ["image/webp", 1600, 800, True], "kept": True, "unreadable": True}, rep["thumb"]
