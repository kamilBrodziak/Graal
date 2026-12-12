"""Profiles: the sidebar's switch, a new profile from the setup screen (a name taken in another case refused), its
parts step, an empty collection of its own, renamed in Settings › Folders (its folder too), opened again after a
reload (the last one used), back to the first profile with its models, and the second one deleted (to trash/)."""
from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = ['models']

# the profiles' folders in the sandbox (e2e/smoke.py: the Graal folder `graal`, the first profile Tester)
FOLDERS = """async () => {
    const root = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('graal')).getDirectoryHandle('profiles');
    const out = {};
    for await (const [name, h] of root.entries()) {
        const files = [];
        for await (const [f] of h.entries()) files.push(f);
        out[name] = files.sort();
    }
    return out;
}"""


def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    ctx, page, sw, out, base, folder, import_id = T.ctx, T.page, T.sw, T.out, T.base, T.folder, T.import_id
    report = v.setdefault("profiles", {})
    page.goto(base + "#/")
    page.reload()
    page.wait_for_selector("g-profile-switch button", timeout=10000)
    switch = page.locator("g-profile-switch button[slot=trigger]")
    assert "Tester" in deep_text(switch), f"the sidebar's profile: {deep_text(switch)!r}"

    # New profile…: the setup screen's profile step, the open profile listed, a way back
    switch.click()
    page.locator("g-profile-switch .menu button", has_text="New profile").click()
    page.wait_for_selector("g-setup-screen .plist", timeout=10000)
    report["list"] = deep_text(page.locator("g-setup-screen .plist"))
    assert "Tester" in report["list"], f"the profiles listed: {report['list']!r}"
    assert page.locator("g-setup-screen button.back").count() == 1, "no way back to the open profile"
    page.screenshot(path=str(out / "10p-profiles.png"))
    # a name taken whatever the case is refused, said under the field
    page.locator("g-setup-screen input.pname").fill("tester")
    page.locator("g-setup-screen button.create").click()
    page.wait_for_timeout(200)
    report["taken"] = deep_text(page.locator("g-setup-screen .problem"))
    assert "already" in report["taken"], f"a taken name: {report['taken']!r}"
    page.locator("g-setup-screen input.pname").fill("Second")
    with page.expect_navigation():
        page.locator("g-setup-screen button.create").click()
    # the new profile: what you'll use, its models folder (skipped)
    page.wait_for_selector("g-setup-screen .sw-orders", timeout=10000)
    assert "Second" in deep_text(page.locator("g-setup-screen .folders")), "the new profile isn't named on its setup"
    page.locator("g-setup-screen .fr button.link").click()
    page.wait_for_timeout(800)
    assert "Second" in deep_text(page.locator("g-profile-switch button[slot=trigger]")), "the sidebar doesn't show the new profile"
    page.goto(base + "#/games")
    page.wait_for_timeout(800)
    report["emptyGames"] = deep_text(page.locator("g-games-page"))[:200]
    folders = page.evaluate(FOLDERS)
    assert "templates" in folders.get("Second", []), f"the new profile's folder: {folders!r}"
    held = page.evaluate("async () => { const { state } = await import('/app/state.js'); return { games: Object.keys(state.bgg.items || {}).length, models: state.models.length }; }")
    assert held == {"games": 0, "models": 0}, f"the new profile isn't empty: {held!r}"

    # renamed in Settings › Folders: its folder too; Graal opens again on it
    page.goto(base + "#/settings/folders")
    page.wait_for_selector("g-settings-folders input.pname", timeout=10000)
    page.locator("g-settings-folders input.pname").fill("tESTER")
    page.locator("g-settings-folders button.rename").click()
    page.wait_for_timeout(300)
    assert "already" in deep_text(page.locator("g-settings-folders .problem")), "renaming to a taken name wasn't refused"
    page.locator("g-settings-folders input.pname").fill("Zweite")
    with page.expect_navigation():
        page.locator("g-settings-folders button.rename").click()
    page.wait_for_selector("g-profile-switch button[slot=trigger]", timeout=10000)
    assert "Zweite" in deep_text(page.locator("g-profile-switch button[slot=trigger]")), "the renamed profile isn't open"
    folders = page.evaluate(FOLDERS)
    assert "Zweite" in folders and "Second" not in folders, f"the folder wasn't renamed: {sorted(folders)!r}"

    # opening Graal again: the profile used last
    page.goto(base + "#/")
    page.reload()
    page.wait_for_selector("g-profile-switch button[slot=trigger]", timeout=10000)
    assert "Zweite" in deep_text(page.locator("g-profile-switch button[slot=trigger]")), "Graal didn't open on the last profile"

    # back to Tester from the sidebar: its models again
    page.locator("g-profile-switch button[slot=trigger]").click()
    with page.expect_navigation():
        page.locator("g-profile-switch .menu button", has_text="Tester").click()
    page.wait_for_selector("g-profile-switch button[slot=trigger]", timeout=10000)
    page.wait_for_timeout(800)
    assert "Tester" in deep_text(page.locator("g-profile-switch button[slot=trigger]")), "didn't go back to Tester"
    report["models"] = page.evaluate("async () => (await import('/app/state.js')).state.models.length")
    assert report["models"] > 0, "Tester's models aren't there after switching back"

    # the second profile deleted (Settings › Folders, asked first): its folder in trash/, the list of profiles to open one
    page.locator("g-profile-switch button[slot=trigger]").click()
    with page.expect_navigation():
        page.locator("g-profile-switch .menu button", has_text="Zweite").click()
    page.goto(base + "#/settings/folders")
    page.wait_for_selector("g-settings-folders button.delete-profile", timeout=10000)
    page.locator("g-settings-folders button.delete-profile").click()
    assert "Zweite" in deep_text(page.locator("g-settings-folders g-confirm-bar")), "deleting didn't ask first"
    with page.expect_navigation():
        page.locator("g-settings-folders g-confirm-bar button.danger").click()
    page.wait_for_selector("g-setup-screen .plist", timeout=10000)
    report["afterDelete"] = deep_text(page.locator("g-setup-screen .plist"))
    assert "Zweite" not in report["afterDelete"] and "Tester" in report["afterDelete"], f"the profiles after deleting: {report['afterDelete']!r}"
    trash = page.evaluate("""async () => {
        const t = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('graal')).getDirectoryHandle('trash');
        const out = [];
        for await (const [name] of t.entries()) out.push(name);
        return out;
    }""")
    assert any(n.startswith("Zweite-") for n in trash), f"the deleted profile isn't in trash/: {trash!r}"
    with page.expect_navigation():
        page.locator("g-setup-screen .plist button", has_text="Tester").click()
    page.wait_for_selector("g-profile-switch button[slot=trigger]", timeout=10000)
    assert "Tester" in deep_text(page.locator("g-profile-switch button[slot=trigger]")), "Tester didn't open from the list"
