"""Printables: the launcher on a model page, the edit page preparing the update (only for a job started in Graal)."""
import json

from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = ['forum']


def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    ctx, page, sw, out, base, folder, import_id = T.ctx, T.page, T.sw, T.out, T.base, T.folder, T.import_id
    # ---- Printables: a normal page gets only the launcher; the model's edit page prepares the update itself ----
    pr2 = ctx.new_page()
    # the site's file list (shaped like the real GraphQL answer): one file older than the folder's,
    # one with a future upload date (so unchanged), one only on the site; never the real API
    def pr_files_answer(r):
        stls = [
            {"name": "Resources_Holder.stl", "fileSize": 1, "created": "2000-01-01T00:00:00+00:00", "folder": ""},
            {"name": "Setup_Holder.stl", "fileSize": None, "created": "2099-01-01T00:00:00+00:00", "folder": ""},
            {"name": "Old_Part.stl", "fileSize": 5, "created": "2025-01-01T00:00:00+00:00", "folder": ""},
        ]
        r.fulfill(status=200, content_type="application/json", body=json.dumps({"data": {"print": {"stls": stls, "images": []}}}))
    pr2.route("**/*", lambda r: pr_files_answer(r) if r.request.url.startswith("https://api.printables.com/") else r.fulfill(status=200, body=STUB_SITE, content_type="text/html; charset=utf-8") if r.request.url.startswith("https://www.printables.com/") else (r.abort() if r.request.url.startswith("http") else r.continue_()))
    pr2.goto("https://www.printables.com/model/1898654-puerto-rico")
    pr2.wait_for_timeout(2500)
    on_model_page = {"launcher": pr2.locator("button[title=Graal]").count(), "panel": len([f for f in pr2.frames if f.url.startswith("chrome-extension://")])}
    pr2.goto("https://www.printables.com/model/1898654-puerto-rico/edit")
    pr2.wait_for_timeout(9000)
    eframe = next((f for f in pr2.frames if f.url.startswith("chrome-extension://")), None)
    edit_panel = deep_text(eframe.locator("body"))[:1400] if eframe else "NO PANEL"
    # untick the changed file: it leaves the uploads
    unticked = ""
    if eframe and eframe.locator("label.chg input").count():
        eframe.locator("label.chg input").first.uncheck()
        pr2.wait_for_timeout(600)
        unticked = eframe.locator(".step", has_text="Model files").inner_text() if eframe.locator(".step", has_text="Model files").count() else "(no model files step)"
    pr2.screenshot(path=str(out / "06f-edit-panel.png"))
    # no publish started in Graal (just browsing the site): its edit page gets only the corner button
    kept_job = sw.evaluate("async () => (await chrome.storage.local.get('job:printables'))['job:printables'] || null")
    sw.evaluate("async () => chrome.storage.local.remove('job:printables')")
    pr2.goto("https://www.printables.com/model/1898654-puerto-rico/edit")
    pr2.wait_for_timeout(2500)
    no_job = {"launcher": pr2.locator("button[title=Graal]").count(), "panel": len([f for f in pr2.frames if f.url.startswith("chrome-extension://")])}
    assert no_job == {"launcher": 1, "panel": 0}, f"without a job: {no_job}"
    if kept_job:
        sw.evaluate("async (j) => chrome.storage.local.set({ 'job:printables': j })", kept_job)
    pr2.close()
    here = locals()
    v.update({k: here[k] for k in ['on_model_page', 'edit_panel', 'unticked', 'no_job']})
