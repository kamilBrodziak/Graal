"""The sidebar: Games first, a page a part has two of (Models, Market) as one item with a switch on it, Plans opened from
Models, the Log in Settings, narrow / wide (kept after a reload), Privacy's look right after opening Graal."""
from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = []


def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    page, out, base = T.page, T.out, T.base

    def items():
        return page.locator(".appnav [data-nav]").evaluate_all("els => els.map(e => e.dataset.nav)")

    def width():
        return page.locator(".appnav").evaluate("e => e.getBoundingClientRect().width")

    # opened without a page (the toolbar icon): the first one, Games; "#/" stays the Models page
    page.goto("about:blank")
    page.goto(base)
    page.wait_for_selector("g-games-page", timeout=10000)
    assert page.url.endswith("#/games"), page.url
    page.goto(base + "#/")
    page.wait_for_selector("g-models-page", timeout=10000)
    page.goto(base + "#/games")
    page.reload()
    page.wait_for_selector("g-games-page", timeout=10000)
    page.wait_for_timeout(500)
    assert items() == ["games", "library", "stats", "orders", "market", "templates", "settings"], items()
    page.screenshot(path=str(out / "menu-wide.png"))

    # ---- Powered by BGG: BGG's logo linked to it, in the bottom right corner, on the pages with its data only ----
    credit = page.locator(".page > g-bgg-credit a")
    assert credit.get_attribute("href") == "https://boardgamegeek.com"
    assert credit.locator("img").evaluate("i => i.complete && i.naturalWidth > 0 && i.alt") == "Powered by BGG"
    box = credit.bounding_box()
    assert box["y"] > 900 and box["x"] + box["width"] > 1440, box
    assert credit.locator("img").get_attribute("src").endswith("powered-by-bgg.svg")
    page.evaluate("document.documentElement.dataset.theme = 'dark'")
    page.wait_for_timeout(200)
    assert credit.locator("img").get_attribute("src").endswith("powered-by-bgg-reversed.svg")
    page.screenshot(path=str(out / "menu-bgg-dark.png"))
    page.evaluate("delete document.documentElement.dataset.theme")
    page.goto(base + "#/templates")
    page.wait_for_selector("g-templates-page", timeout=10000)
    assert not credit.count(), "Powered by BGG on a page without BGG's data"
    page.goto(base + "#/settings/accounts")
    page.wait_for_selector("g-settings-accounts g-bgg-credit a", timeout=10000)
    page.screenshot(path=str(out / "menu-bgg-accounts.png"), full_page=True)
    page.goto(base + "#/games")
    page.wait_for_selector("g-games-page", timeout=10000)

    # ---- narrow: icons with the name on hover, still so after a reload; wide again ----
    wide = width()
    page.locator("g-menu-flip button").click()
    page.wait_for_timeout(200)
    assert width() <= wide / 2, f"narrow: {width()} of {wide}"
    assert not page.locator(".appnav [data-nav=games] .txt").is_visible()
    # the arrow on the logo's line; the pages' icons as wide as both
    boxes = [page.locator(s).bounding_box() for s in (".brand img", "g-menu-flip button", ".appnav [data-nav=games] g-icon")]
    logo, arrow, icon = boxes
    assert arrow["x"] >= logo["x"] + logo["width"] and arrow["y"] < logo["y"] + logo["height"], boxes
    assert abs(icon["width"] - (arrow["x"] + arrow["width"] - logo["x"])) <= 1, boxes
    assert page.locator(".appnav [data-nav=games]").get_attribute("title") == "Games"
    page.reload()
    page.wait_for_selector("g-games-page", timeout=10000)
    page.wait_for_timeout(500)
    assert width() <= wide / 2, "the narrow menu was forgotten on a reload"
    page.screenshot(path=str(out / "menu-narrow.png"))
    page.locator("g-profile-switch button[slot=trigger]").click()
    page.wait_for_timeout(200)
    assert page.locator("g-profile-switch .menu button", has_text="New profile").is_visible()
    page.keyboard.press("Escape")
    page.locator("g-menu-flip button").click()
    page.wait_for_timeout(200)
    assert width() == wide

    # ---- a small window: narrow by itself ----
    page.evaluate("localStorage.removeItem('menu')")
    page.reload()
    page.set_viewport_size({"width": 1000, "height": 620})
    page.wait_for_timeout(500)
    assert width() <= wide / 2, "still wide in a small window"
    page.screenshot(path=str(out / "menu-small.png"))
    page.set_viewport_size({"width": 1500, "height": 1000})
    page.wait_for_timeout(300)
    assert width() == wide

    # ---- Privacy: the button shows it's on, the first time after opening Graal too ----
    eye = page.locator("g-privacy-toggle button")
    assert eye.get_attribute("aria-pressed") == "false"
    eye.click()
    page.wait_for_timeout(500)
    assert eye.get_attribute("aria-pressed") == "true" and "on" in eye.get_attribute("class").split(), "Privacy looks the same when on"
    eye.click()
    page.wait_for_timeout(500)
    assert eye.get_attribute("aria-pressed") == "false"

    # ---- Models: My models, Other people's, Statistics; the item opens the one you were on; Plans ----
    page.locator(".appnav [data-nav=library]").click()
    page.wait_for_selector("g-models-page", timeout=10000)
    page.locator("g-models-head .sides button", has_text="Other people").click()
    page.wait_for_selector("g-inserts-page", timeout=10000)
    assert "active" in page.locator(".appnav [data-nav=library]").get_attribute("class")
    page.locator(".appnav [data-nav=games]").click()
    page.wait_for_selector("g-games-page", timeout=10000)
    page.locator(".appnav [data-nav=library]").click()
    page.wait_for_selector("g-inserts-page", timeout=10000)
    page.screenshot(path=str(out / "menu-models-others.png"))
    page.locator("g-models-head .sides button", has_text="Statistics").click()
    page.wait_for_selector("g-models-stats", timeout=10000)
    page.locator("g-models-head .sides button", has_text="My models").click()
    page.wait_for_timeout(300)
    page.screenshot(path=str(out / "menu-models.png"))
    page.locator("g-models-page button.plans").click()
    page.wait_for_selector("g-plans-page", timeout=10000)
    page.screenshot(path=str(out / "menu-plans.png"))

    # ---- the Log: a button at the bottom of Settings' tabs, at the window's bottom ----
    page.locator(".appnav [data-nav=settings]").click()
    page.wait_for_selector("g-settings-page button.log", timeout=10000)
    page.wait_for_timeout(300)
    bottom = page.locator("g-settings-page button.log").evaluate("e => innerHeight - e.getBoundingClientRect().bottom")
    assert 0 <= bottom <= 40, f"Log is {bottom}px over the window's bottom"
    page.locator("g-settings-page button.log").click()
    page.wait_for_selector("g-settings-page g-log-page", timeout=10000)
    page.wait_for_timeout(500)
    assert page.evaluate("location.hash") == "#/settings/log"
    page.screenshot(path=str(out / "menu-log.png"))
    page.locator("g-settings-page .vtabs button", has_text="Folders").click()
    page.wait_for_timeout(300)
    assert not page.locator("g-log-page").count() and page.locator("g-settings-folders").is_visible()
    page.screenshot(path=str(out / "menu-settings.png"))
