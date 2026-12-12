"""Updates: What's new once after an update; Settings' version box, a newer release (a stub GitHub) offered with its notes."""
import json

from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = []


def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    ctx, page, sw, out, base, folder, import_id = T.ctx, T.page, T.sw, T.out, T.base, T.folder, T.import_id
    running = json.loads((EXT / "manifest.json").read_text(encoding="utf-8"))["version"]
    # What's new: once after an update (the app opening on a newer version than the one it last saw)
    page.evaluate("""async () => {
        const s = await import('/app/state.js');
        s.state.settings.seenVersion = '0.0';
        await s.saveSettings();
    }""")
    page.goto(base + "#/settings")
    page.reload()
    page.wait_for_selector("g-whats-new .modal", timeout=10000)
    update = {"whatsNew": deep_text(page.locator("g-whats-new .modal"))[:400]}
    assert update["whatsNew"].startswith(f"What's new in MyGrail {running}"), f"What's new: {update['whatsNew']!r}"
    page.screenshot(path=str(out / "09w-whats-new.png"))
    page.locator("g-whats-new button.primary").click()
    page.wait_for_timeout(300)
    assert page.locator("g-whats-new").count() == 0, "What's new didn't close"
    # Settings' version box: the version running; a newer release on GitHub (a stub) offered with its notes – never
    # installed here (that writes into the extension's folder)
    page.wait_for_selector("g-settings-version .badge", timeout=10000)
    update["badge"] = deep_text(page.locator("g-settings-version .badge"))
    assert update["badge"] == f"MyGrail {running}", f"the version box: {update['badge']!r}"
    newer = "99.0"
    latest = {"tag_name": f"v{newer}", "html_url": "https://github.com/example/example/releases/tag/v99.0",
              "assets": [{"name": f"MyGrail-{newer}.zip", "browser_download_url": "https://github.com/example/example/MyGrail-99.0.zip"}]}
    notes = {newer: {"new": ["A made-up feature"], "action": [{"text": "Do a made-up thing", "link": "#/settings/folders"}]}}
    page.route("https://api.github.com/repos/**/releases/latest", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps(latest)))
    page.route("https://raw.githubusercontent.com/**/releases.json", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps(notes)))
    page.locator("g-settings-version button.check").click()
    page.locator("g-settings-version button.updbtn").wait_for(timeout=10000)
    update["button"] = deep_text(page.locator("g-settings-version button.updbtn"))
    page.locator("g-settings-version button.updbtn").click()
    page.wait_for_timeout(300)
    update["notes"] = deep_text(page.locator("g-settings-version .upd"))
    assert update["button"] == f"Update to {newer}", f"the update button: {update['button']!r}"
    assert "A made-up feature" in update["notes"] and "Do a made-up thing" in update["notes"], f"the update's notes: {update['notes']!r}"
    page.screenshot(path=str(out / "09u-update.png"))
    page.keyboard.press("Escape")
    here = locals()
    v.update({k: here[k] for k in ['update']})
