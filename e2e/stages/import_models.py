"""importing your models from Printables (only with --import <user id>: the real site)."""
import json

from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = []


def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    ctx, page, sw, out, base, folder, import_id = T.ctx, T.page, T.sw, T.out, T.base, T.folder, T.import_id
    if import_id:
        page.goto(base + "#/import")
        page.wait_for_timeout(500)
        page.fill("input[placeholder^='Printables user id']", import_id)
        page.fill("input[placeholder='MakerWorld handle']", "")
        page.click("text=Fetch my models")
        page.wait_for_selector("g-import-page .irow:not(.ihead)", timeout=180000)
        page.screenshot(path=str(out / "10-import.png"), full_page=True)
