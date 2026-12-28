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
    # the Filters panel: where the models are published
    cards = page.locator("g-model-card")
    all_cards = cards.count()
    models_panel = page.locator("g-models-page g-filter-panel")
    models_panel.locator("button.fbtn").click()
    site = lambda name: models_panel.locator("[data-filter=site] button", has_text=name).click()
    site("Not published")
    page.wait_for_timeout(300)
    page.screenshot(path=str(out / "07b-library-filters.png"))
    drafts = cards.count()
    models_panel.locator("[data-filter=site] button", has_text="On Printables").first.click()
    page.wait_for_timeout(300)
    assert 0 < cards.count() <= all_cards - drafts, (cards.count(), drafts, all_cards)
    assert "On Printables" in deep_text(models_panel.locator("g-filter-chips"))
    models_panel.locator(".ffoot button", has_text="Clear all").click()
    page.keyboard.press("Escape")
    page.wait_for_timeout(300)
    assert cards.count() == all_cards
    here = locals()
    v.update({k: here[k] for k in ['library']})
