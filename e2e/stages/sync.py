"""Sync without a BGG token: the CSV question, skipped, the report."""
import json

from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = []


def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    ctx, page, sw, out, base, folder, import_id = T.ctx, T.page, T.sw, T.out, T.base, T.folder, T.import_id
    # ---- Sync without a BGG token: the CSV question, skip, the report ----
    page.goto(base + "#/")
    page.wait_for_timeout(800)
    page.click("#sync")
    page.wait_for_timeout(800)
    sync_ask = page.locator(".modal").last.inner_text()
    page.locator(".modal").last.locator("button", has_text="Skip games").click()
    page.wait_for_timeout(2500)
    sync_report = page.locator(".modal").inner_text()
    page.screenshot(path=str(out / "06g-sync.png"))
    page.locator(".modal button", has_text="Close").click()
    page.wait_for_timeout(500)
    here = locals()
    v.update({k: here[k] for k in ['sync_ask', 'sync_report']})
