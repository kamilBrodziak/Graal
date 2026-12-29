"""Settings: tabs, Find a setting, light / dark, a new language in the language switches."""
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
    page.goto(base + "#/model/new")
    page.wait_for_timeout(700)
    lang_switch = page.locator("g-model-page .langs .seg").inner_text()

    # Settings › Look: dark on a light system, at once, in another page of Graal's too, and before the page is drawn again
    ink = "() => getComputedStyle(document.body).backgroundColor"
    LIGHT, DARK = "rgb(246, 247, 249)", "rgb(17, 20, 24)"
    ext = base.split("/app/")[0]
    other = ctx.new_page()
    other.goto(ext + "/features/sell/teach/teach.html")
    assert other.evaluate(ink) == LIGHT, other.evaluate(ink)
    page.goto(base + "#/settings/look")
    look = page.locator("g-settings-look")
    assert look.locator("[data-theme-choice=system] input").is_checked()
    look.locator("[data-theme-choice=dark]").click()
    page.wait_for_timeout(900)
    assert page.evaluate(ink) == DARK and other.evaluate(ink) == DARK, (page.evaluate(ink), other.evaluate(ink))
    # (a component's own styles, in its shadow root, follow too)
    panel = "() => { const p = document.querySelector('.appnav'); return getComputedStyle(p).backgroundColor; }"
    assert page.evaluate(panel) == "rgb(26, 30, 35)", page.evaluate(panel)
    page.screenshot(path=str(out / "09b-settings-dark.png"))
    page.reload(wait_until="commit")
    page.wait_for_function("() => document.body")
    assert page.evaluate("document.documentElement.dataset.theme") == "dark", "drawn light first"
    page.wait_for_timeout(1500)
    assert page.evaluate("document.documentElement.dataset.theme") == "dark" and look.locator("[data-theme-choice=dark] input").is_checked(), "not saved in settings.json"
    page.goto(base + "#/templates/model")
    page.wait_for_timeout(1200)
    page.screenshot(path=str(out / "09c-template-dark.png"))
    page.goto(base + "#/settings/look")
    page.wait_for_timeout(500)
    # light on a dark system, then as the system again
    page.emulate_media(color_scheme="dark")
    look.locator("[data-theme-choice=light]").click()
    page.wait_for_timeout(300)
    assert page.evaluate(ink) == LIGHT, page.evaluate(ink)
    look.locator("[data-theme-choice=system]").click()
    page.wait_for_timeout(300)
    assert page.evaluate(ink) == DARK, page.evaluate(ink)
    page.emulate_media(color_scheme="light")
    page.wait_for_timeout(700)
    assert page.evaluate(ink) == LIGHT
    other.close()

    here = locals()
    v.update({k: here[k] for k in ['settings_report', 'lang_switch']})
