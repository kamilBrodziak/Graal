"""Settings: tabs, Find a setting, a new language in the language switches."""
import json

from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = []


def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    ctx, page, sw, out, base, folder, import_id = T.ctx, T.page, T.sw, T.out, T.base, T.folder, T.import_id
    page.goto(base + "#/settings")
    page.wait_for_timeout(500)
    # Settings: a tab each (the address follows), Find a setting reaches a field on another tab
    settings_tabs = deep_text(page.locator("g-settings-page .vtabs"))
    settings_find = page.locator("g-settings-page .find input")
    settings_find.fill("filament")
    page.wait_for_timeout(300)
    settings_found = page.locator(".suggest .sg").all_inner_texts()
    settings_find.press("Enter")
    page.wait_for_timeout(300)
    settings_report = {"tabs": settings_tabs, "found": settings_found[:3], "tab": page.locator("g-settings-page .vtabs button.on").inner_text(), "hash": page.evaluate("location.hash"), "sleeveRows": page.locator("g-settings-materials table.sleeves tr").count()}
    page.locator("g-settings-page .vtabs button", has_text="Languages").click()
    page.wait_for_timeout(300)
    # a new language from the list: it shows up in the language switches
    page.locator("g-settings-languages select.addlang").select_option("de")
    page.wait_for_timeout(500)
    settings_report["languages"] = deep_texts(page.locator("g-settings-languages .lrow .badge"))
    settings_report["hashAfter"] = page.evaluate("location.hash")
    page.screenshot(path=str(out / "09-settings.png"), full_page=True)
    page.goto(base + "#/templates/model")
    page.wait_for_timeout(700)
    lang_switch = page.locator("g-template-page .langs .seg").inner_text()

    here = locals()
    v.update({k: here[k] for k in ['settings_report', 'lang_switch']})
