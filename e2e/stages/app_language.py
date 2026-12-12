"""Settings › App language: the Games page in Polish, then back to English."""
import json

from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = []


def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    ctx, page, sw, out, base, folder, import_id = T.ctx, T.page, T.sw, T.out, T.base, T.folder, T.import_id
    capture = v.setdefault("capture", {})
    # Settings › App language: the Games page in Polish (components' labels), then back to English
    page.goto(base + "#/settings/languages")
    page.wait_for_timeout(500)
    page.locator("g-settings-languages select.applang").select_option("pl")
    page.wait_for_timeout(300)
    capture["polishSettings"] = deep_text(page.locator("g-settings-page .vtabs"))
    page.wait_for_timeout(300)
    page.goto(base + "#/games")
    page.wait_for_timeout(800)
    capture["polish"] = {"title": deep_text(page.locator("g-games-page h1").first), "tabs": deep_text(page.locator(".ftabs")), "head": deep_text(page.locator(".ghead"))}
    page.goto(base + "#/settings")
    page.wait_for_timeout(500)
    page.locator("g-settings-languages select.applang").select_option("en")
    page.wait_for_timeout(300)
