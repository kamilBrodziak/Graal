"""Settings › App language: the Games page in Polish, then back to English; the sidebar's Tip button."""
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
    assert deep_text(page.locator("g-tip-jar button.tip")) == "Napiwek", "the Tip button isn't in Polish"
    page.goto(base + "#/settings")
    page.wait_for_timeout(500)
    page.locator("g-settings-languages select.applang").select_option("en")
    page.wait_for_timeout(300)
    # the sidebar's Tip button: in English again, its list opens upwards with the three tip pages
    tip = page.locator("g-tip-jar button.tip")
    assert deep_text(tip) == "Tip", f"the Tip button: {deep_text(tip)!r}"
    tip.click()
    page.wait_for_timeout(200)
    links = page.locator("g-tip-jar .menu a")
    hosts = [links.nth(i).get_attribute("href").split("/")[2] for i in range(links.count())]
    assert hosts == ["buycoffee.to", "revolut.me", "www.paypal.com"], f"the tip links: {hosts!r}"
    assert all(links.nth(i).get_attribute("target") == "_blank" for i in range(links.count())), "a tip link doesn't open a new tab"
    page.keyboard.press("Escape")
    page.wait_for_timeout(200)
    assert not page.locator("g-tip-jar .menu").is_visible(), "the tip list didn't close on Escape"
