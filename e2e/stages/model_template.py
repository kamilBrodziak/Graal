"""the model template page: the forum preview, a section, translations, versions."""
import json

from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = ['forum']


def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    ctx, page, sw, out, base, folder, import_id = T.ctx, T.page, T.sw, T.out, T.base, T.folder, T.import_id
    page.goto(base + "#/templates/model")
    page.wait_for_timeout(800)
    page.screenshot(path=str(out / "08-template.png"), full_page=True)
    page.locator("g-template-preview .itabs button", has_text="Forum").click()
    page.wait_for_timeout(600)
    tpl_lang = lambda: page.locator("g-template-page .langs .seg button.on").inner_text()
    tpl_forum = {"lang": tpl_lang(), "preview": page.inner_text(".pv")[:400]}
    page.screenshot(path=str(out / "08b-template-forum.png"), full_page=True)

    def tpl_tab(name):
        page.locator("g-template-rail .vtabs button", has_text=name).first.click()
        page.wait_for_timeout(300)

    # the template page: a section picked in the outline is edited and outlined in the preview
    page.locator("g-template-preview .itabs button", has_text="Printables").click()
    tpl_tab("Sections")
    page.locator("g-template-rail .oi", has_text="Requirements").click()
    page.wait_for_timeout(400)
    tpl_forum["section"] = {
        "picked": page.locator("g-template-rail .oi.on").inner_text(),
        "editor": deep_text(page.locator("g-template-section h3")),
        "outlined": page.locator(".pv .blk.cur").count(),
        "dimmed": page.locator(".pv .blk.dim").count(),
        "items": page.locator("g-template-items .it").count(),
    }
    page.locator("g-template-items button.add", has_text="+ Item").click()
    page.wait_for_timeout(300)
    tpl_forum["section"]["itemAdded"] = page.locator("g-template-items .it").count()
    tpl_forum["section"]["optionsOpen"] = page.locator("g-template-items .opts").count()
    page.screenshot(path=str(out / "08c-template-section.png"), full_page=True)
    # Translations: English switches to the first other language, and back when you leave
    page.locator("g-template-page .langs .seg button", has_text="EN").click()
    page.wait_for_timeout(200)
    tpl_tab("Translations")
    rows = page.locator("g-template-translations .tr")
    tr_check = {"langOn": tpl_lang(), "langs": page.locator("g-template-page .langs .seg").inner_text(), "rows": rows.count()}
    first = rows.first.locator("input, textarea").first
    first.fill("Test")
    page.wait_for_timeout(300)
    tr_check["rowStays"] = rows.count() == tr_check["rows"]
    first.fill("")
    page.screenshot(path=str(out / "08d-template-translations.png"), full_page=True)
    tpl_tab("Titles")
    tr_check["langAfter"] = tpl_lang()
    tpl_tab("Versions")
    tr_check["versions"] = page.locator("g-template-versions .ver").count()
    tpl_forum["translations"] = tr_check
    here = locals()
    v.update({k: here[k] for k in ['tpl_forum']})
