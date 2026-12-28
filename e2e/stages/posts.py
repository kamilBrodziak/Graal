"""Posts: Stats › Posts writes a month or a year (bought, sold, played, waiting for) as a post for the forum, Facebook
and BGG from the data; what's ticked, prices and the language are kept in settings.json; its template's edit shows in it."""
from datetime import date

from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = ['orders']


def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    page, out, base = T.page, T.out, T.base
    rep = {}
    view = page.locator("g-posts-page g-post-view")

    def read(path):
        return page.evaluate("""async (path) => {
            const root = await navigator.storage.getDirectory();
            let d = await (await (await root.getDirectoryHandle('graal')).getDirectoryHandle('profiles')).getDirectoryHandle('Tester');
            const parts = path.split('/');
            for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p);
            return JSON.parse(await (await (await d.getFileHandle(parts.at(-1))).getFile()).text());
        }""", path)

    def flip(cls):
        page.locator(f"g-posts-page g-switch-toggle.{cls} label.switch").click()
        page.wait_for_timeout(400)

    # ---- Stats' switch: Statistics | Posts; a month at first, no Waiting for ----
    page.locator(".appnav [data-nav=stats]").click()
    page.wait_for_timeout(600)
    page.locator("g-stats-head .sides button", has_text="Posts").click()
    page.wait_for_timeout(800)
    assert page.locator(".appnav [data-nav=stats].active").count() == 1
    assert not page.locator("g-posts-page g-switch-toggle.sw-waiting").count()
    page.locator("g-posts-page select.period").select_option("2026-11")
    page.wait_for_timeout(400)
    # the forum stage leaves the forum in English: the post starts in Polish whatever ran before
    page.locator("g-post-view .langs button", has_text="PL").click()
    page.wait_for_timeout(400)
    rep["month"] = deep_text(view)
    assert "listopad 2026" in rep["month"] and "Zagrane" in rep["month"], rep["month"]
    page.screenshot(path=str(out / "posts-month.png"), full_page=True)

    # ---- the language of a place, kept; the code ----
    page.locator("g-post-view .langs button", has_text="EN").click()
    page.locator("g-post-view .views button", has_text="BBCode").click()
    page.wait_for_timeout(600)
    rep["code"] = deep_text(view)
    assert "[b]" in rep["code"] and "November 2026" in rep["code"], rep["code"]
    assert read("settings.json")["postLangs"] == {"forum": "en"}

    # ---- Facebook: plain text, no code to switch to ----
    page.locator("g-post-view .places button", has_text="Facebook").click()
    page.wait_for_timeout(300)
    assert not page.locator("g-post-view .views").count()
    assert "https://" not in deep_text(view)
    page.locator("g-post-view .places button", has_text="Forum").click()
    page.locator("g-post-view .views button", has_text="Preview").click()

    # ---- a year: Waiting for this year and the next (then alone), not before ----
    page.locator("g-posts-page .kinds button", has_text="Year").click()
    page.wait_for_timeout(300)
    this_year = date.today().year
    period = page.locator("g-posts-page select.period")
    period.select_option(str(this_year - 1))
    page.wait_for_timeout(300)
    assert not page.locator("g-posts-page g-switch-toggle.sw-waiting").count()
    period.select_option(str(this_year))
    page.wait_for_timeout(300)
    before = deep_text(view)
    flip("sw-waiting")
    rep["year"] = deep_text(view)
    assert "Waiting for" not in before and "Waiting for" in rep["year"], rep["year"]
    flip("sw-prices")
    page.wait_for_timeout(600)
    saved = read("settings.json")
    assert saved["postParts"]["waiting"] is True and saved["postPrices"] is True, saved
    page.screenshot(path=str(out / "posts-year.png"), full_page=True)
    flip("sw-prices")
    period.select_option(str(this_year + 1))
    page.wait_for_timeout(300)
    rep["next"] = deep_text(view)
    assert "Waiting for" in rep["next"] and "Bought" not in rep["next"], rep["next"]
    assert page.locator("g-posts-page g-switch-toggle.sw-waiting input").is_disabled()

    # ---- its template: a title for each language, no inputs; an edit is saved and shows in the post ----
    page.locator("g-post-view a", has_text="Edit the template").click()
    page.wait_for_selector("g-section-template-page .rail", timeout=10000)
    rep["rail"] = deep_text(page.locator("g-section-template-page .rail"))
    assert "Title" in rep["rail"] and "Inputs" not in rep["rail"] and "Portals" not in rep["rail"], rep["rail"]
    page.wait_for_timeout(500)
    rep["pills"] = deep_text(page.locator("g-section-template-page g-template-editor"))
    assert "Bought: how many" in rep["pills"], rep["pills"]
    page.screenshot(path=str(out / "posts-template.png"), full_page=True)
    page.locator("g-section-template-page .rail button", has_text="Title").click()
    page.wait_for_timeout(300)
    title = page.locator("g-section-template-page .posttitle g-tr-field").locator("input, textarea").first
    title.fill("My {{period}}")
    title.dispatch_event("change")
    page.wait_for_timeout(1500)
    assert read("templates/sections/year.json")["title"] == "My {{period}}"
    page.goto(base + "#/stats/posts")
    page.wait_for_timeout(800)
    assert f"My {this_year + 1}" in deep_text(view), deep_text(view)
    v["posts_report"] = rep
