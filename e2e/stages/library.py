"""the Models page's published filter."""
import json

from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = ['publish', 'forum']


def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    ctx, page, sw, out, base, folder, import_id = T.ctx, T.page, T.sw, T.out, T.base, T.folder, T.import_id
    page.goto(base + "#/")
    page.wait_for_timeout(1200)
    page.locator("select").nth(0).select_option("published")
    page.wait_for_timeout(300)
    library = deep_text(page.locator(".mgrid"))[:500]
    page.screenshot(path=str(out / "07-library.png"))
    here = locals()
    v.update({k: here[k] for k in ['library']})
