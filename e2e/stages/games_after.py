"""Games after the orders: the list, the Universal tab."""
import json

from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = ['orders']


def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    ctx, page, sw, out, base, folder, import_id = T.ctx, T.page, T.sw, T.out, T.base, T.folder, T.import_id
    page.goto(base + "#/games")
    page.wait_for_timeout(800)
    games_text = deep_text(page.locator(".glist"))
    page.locator(".ftabs button", has_text="Universal").click()
    page.wait_for_timeout(600)
    universal_tab = deep_text(page.locator(".glist"))[:300]
    here = locals()
    v.update({k: here[k] for k in ['games_text', 'universal_tab']})
