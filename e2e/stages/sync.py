"""Sync without a BGG token: the CSV question, skipped, the report; with one, the kind of sync."""
import json

from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = []


def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    ctx, page, sw, out, base, folder, import_id = T.ctx, T.page, T.sw, T.out, T.base, T.folder, T.import_id
    # ---- Sync without a BGG token: the CSV question, skip, the report ----
    page.goto(base + "#/")
    page.wait_for_timeout(800)
    # nothing to choose without a username and token: BGG can't be read, so it goes straight to the CSV question
    page.click("#sync")
    page.wait_for_timeout(1000)
    sync_ask = page.locator(".modal").last.inner_text()
    page.locator(".modal").last.locator("button", has_text="Skip games").click()
    page.wait_for_timeout(2500)
    sync_report = page.locator(".modal").inner_text()
    page.screenshot(path=str(out / "06g-sync.png"))
    # a click on a step lists what it synced: rows as the BGG step makes them (no token here, so put in by hand)
    page.evaluate("""async () => {
        const { report } = await import('/features/sync/sync.js');
        const game = (id, name) => ({ id, name, type: 'game' });
        const st = report.steps.find((s) => s.id === 'games');
        Object.assign(st, { ok: true, text: 'BGG: 1 new, 2 updated', rows: [
            { key: 'g1', kind: 'ok', type: 'gameAdded', game: game('1', 'Test Game One'), to: ['own'] },
            { key: 'g2', kind: 'ok', type: 'gameChanged', game: game('2', 'Test Game Two'), from: ['wishlist'], to: ['own'], fields: ['rating'] },
            { key: 'p2', kind: 'ok', type: 'plays', game: game('2', 'Test Game Two'), added: ['2026-12-03', '2026-12-01'], changed: [], removed: [] },
            { key: 'same', kind: 'none', type: 'gamesSame', names: ['Test Game Three'] },
        ] });
    }""")
    page.wait_for_timeout(300)
    step = page.locator(".modal g-fold-card", has_text="BoardGameGeek collection")
    assert step.locator(".rows li").count() == 0, "a step without problems stays folded"
    step.locator(".sh").click()
    page.wait_for_timeout(300)
    sync_rows = step.locator(".rows li").all_inner_texts()
    page.screenshot(path=str(out / "06h-sync-details.png"))
    for want in ["Test Game One: new in your collection (Owned)", "Test Game Two: Wishlist → Owned, your rating",
                 "Test Game Two: new plays: 2 (2026-12-03, 2026-12-01)", "Read, nothing changed (1): Test Game Three"]:
        assert any(want in r for r in sync_rows), (want, sync_rows)
    step.locator(".sh").click()
    page.wait_for_timeout(300)
    assert step.locator(".rows li").count() == 0
    page.locator(".modal button", has_text="Close").click()
    page.wait_for_timeout(500)
    # with them (made up; nothing is fetched) the dialog asks which kind of sync first, and Cancel runs none
    set_account = """async ([user, token]) => {
        const { state, setBggToken } = await import('/app/state.js');
        const before = state.settings.bggUsername || '';
        state.settings.bggUsername = user;
        await setBggToken(token);
        return before;
    }"""
    # what's built on BGG's API is hidden or explained by the same switch (app/bgg-sync.js)
    can_sync = "async () => (await import('/app/bgg-sync.js')).bggSync()"
    page.evaluate(can_sync)
    page.wait_for_timeout(200)
    assert page.evaluate(can_sync) is False
    user = page.evaluate(set_account, ["test-user", "test-token"])
    page.wait_for_timeout(200)
    assert page.evaluate(can_sync) is True
    page.click("#sync")
    page.wait_for_timeout(800)
    sync_modes = page.locator(".modal").last.inner_text()
    page.screenshot(path=str(out / "06f-sync-modes.png"))
    assert "Normal sync" in sync_modes and "Complete sync" in sync_modes, sync_modes
    page.locator(".modal").last.locator("button", has_text="Cancel").click()
    page.wait_for_timeout(500)
    assert page.locator(".modal").count() == 0 or not page.locator(".modal").last.is_visible()
    page.evaluate(set_account, [user, ""])
    page.wait_for_timeout(200)
    assert page.evaluate(can_sync) is False
    here = locals()
    v.update({k: here[k] for k in ['sync_ask', 'sync_report']})
