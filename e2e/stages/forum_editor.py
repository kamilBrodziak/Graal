"""the rich editor on a phpBB forum: Settings › Features, recognising (the window), the editor on a stub posting page – typing, the BBCode in the forum's box, Teach these, the forum's preview (never Send), @mentions, a change from outside."""
import base64
import json
import urllib.parse

from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = []

# a stub forum served at an address the extension may reach without Chrome's prompt (the browser test can't click
# it): never the real site, every request is answered here
FORUM = "https://www.printables.com"
HOST = "www.printables.com"


# a quoted post long enough for a spoiler (the setting is 120 characters in this test)
LONG_QUOTE = "A long post about a game that someone wrote, " * 4

def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    ctx, page, sw, out, base = T.ctx, T.page, T.sw, T.out, T.base
    fe = {}

    # ---- Settings › Features: the switch, copied for background.js and the pages ----
    page.goto(base + "#/settings/features")
    page.wait_for_timeout(600)
    page.locator("g-settings-features g-switch-toggle.sw-forum label.switch").click()
    page.wait_for_timeout(1500)
    fe["appFeatures"] = sw.evaluate("async () => (await chrome.storage.local.get('appFeatures')).appFeatures")
    assert fe["appFeatures"] and fe["appFeatures"]["forumEditor"] is True, f"appFeatures: {fe['appFeatures']}"
    fe["settingsSaved"] = page.evaluate("""async () => {
        const root = await navigator.storage.getDirectory();
        const f = await (await (await (await root.getDirectoryHandle('graal')).getDirectoryHandle('profiles')).getDirectoryHandle('Tester')).getFileHandle('settings.json');
        return JSON.parse(await (await f.getFile()).text()).features;
    }""")
    assert fe["settingsSaved"]["forumEditor"] is True and fe["settingsSaved"]["quoteSpoilerOver"] == 1500, fe["settingsSaved"]
    # under the switch: how long a quoted post may be before a reply puts it in a spoiler (100 at least)
    over = page.locator("g-settings-features .sub input.quote-over")
    assert over.input_value() == "1500", over.input_value()
    over.fill("50")
    over.dispatch_event("change")
    page.wait_for_timeout(300)
    assert over.input_value() == "100", over.input_value()
    over.fill("120")
    over.dispatch_event("change")
    for _ in range(20):
        page.wait_for_timeout(300)
        fe["quoteOver"] = sw.evaluate("async () => (await chrome.storage.local.get('appFeatures')).appFeatures.quoteSpoilerOver")
        if fe["quoteOver"] == 120:
            break
    assert fe["quoteOver"] == 120, fe["quoteOver"]

    # ---- the recognise window: a page that isn't phpBB ----
    sw.evaluate("async () => chrome.storage.local.set({ forumRecognise: { tabId: 0, origin: 'https://shop.example', host: 'shop.example', name: 'Shop', phpbb: false } })")
    win = ctx.new_page()
    win.goto(base.replace("app/app.html", "features/forum-editor/recognise/recognise.html"))
    win.wait_for_timeout(800)
    fe["notPhpbb"] = deep_text(win.locator("g-forum-recognise"))
    assert "Only phpBB forums are supported for now" in fe["notPhpbb"], fe["notPhpbb"]
    win.close()

    # ---- a stub phpBB posting page: its preview and @mention lookup answered here, every request noted ----
    sent = []

    def forum(r):
        req = r.request
        url = req.url
        if req.method == "POST":
            body = urllib.parse.parse_qs(req.post_data or "", keep_blank_values=True)
            sent.append(sorted(body.keys()))
            return r.fulfill(status=200, body=stub_phpbb_preview(body.get("message", [""])[0]), content_type="text/html; charset=utf-8")
        if "/app.php/mentionloc" in url:
            sent.append(["lookup", urllib.parse.parse_qs(urllib.parse.urlparse(url).query).get("q", [""])[0]])
            return r.fulfill(status=200, body=json.dumps([{"type": "user", "value": "seller123", "user_id": 12}]), content_type="application/json")
        # the forum's stylesheet: one file importing another (the editor's previews get both, through the page)
        # a smiley the forum serves (the editor gets the page's copy: a forum may refuse it to the editor's frame)
        if url.endswith("/images/smilies/icon_biggrin.gif"):
            return r.fulfill(status=200, body=base64.b64decode("R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw=="), content_type="image/gif")
        if url.endswith("/styles/theme/stylesheet.css"):
            return r.fulfill(status=200, body='@import url("content.css");\n.postbody { color: rgb(1, 2, 3); }', content_type="text/css")
        if url.endswith("/styles/theme/content.css"):
            return r.fulfill(status=200, body=".content { font-family: StubForumFont; } .bg2 { background: url(./bg.png); }", content_type="text/css")
        if "/posting.php" in url and "mode=quote" in url:
            quoted = '[quote="seller123" post_id=5 time=1700000000 user_id=7]\n' + LONG_QUOTE + '\n[/quote]\n'
            return r.fulfill(status=200, body=STUB_PHPBB.replace('Hello [b]forum[/b] and [foo]a custom tag[/foo]</textarea>', f'{quoted}</textarea>'), content_type="text/html; charset=utf-8")
        if "/posting.php" in url:
            return r.fulfill(status=200, body=STUB_PHPBB, content_type="text/html; charset=utf-8")
        return r.fulfill(status=404, body="")

    fp = ctx.new_page()
    fp.on("pageerror", lambda e: ERRORS.append(f"[forum pageerror] {e}"))
    fp.route(f"{FORUM}/**", forum)
    fp.goto(f"{FORUM}/forum/posting.php?mode=post&f=1")
    fp.wait_for_timeout(800)
    # what recognising does once you allow it (the menu and Chrome's permission prompt can't be automated): the
    # forum saved, the page script registered for its pages and put in this one
    fe["registered"] = sw.evaluate("""async (origin) => {
        const host = new URL(origin).host;
        const { forumProfiles } = await chrome.storage.local.get('forumProfiles');
        await chrome.storage.local.set({ forumProfiles: { ...(forumProfiles || {}), [host]: { host, origin, name: 'Forum', at: new Date().toISOString(), taught: {} } } });
        await new Promise(r => setTimeout(r, 800));
        const [t] = await chrome.tabs.query({ url: origin + '/forum/posting.php*' });
        await chrome.scripting.executeScript({ target: { tabId: t.id }, files: ['features/forum-editor/page/editor.js'] });
        return (await chrome.scripting.getRegisteredContentScripts()).map(s => s.matches).flat();
    }""", FORUM)
    assert f"{FORUM}/*" in fe["registered"], f"registered: {fe['registered']}"
    fp.wait_for_timeout(1500)
    frame = next((f for f in fp.frames if "forum-editor/editor/editor.html" in f.url), None)
    assert frame, "the editor didn't open on the forum's page"
    ed = frame.locator("g-forum-editor")
    ed.locator(".surface").wait_for(timeout=10000)
    fe["forumBoxHidden"] = fp.evaluate("getComputedStyle(document.querySelector('#message')).display === 'none' && getComputedStyle(document.querySelector('#format-buttons')).display === 'none'")
    assert fe["forumBoxHidden"], "the forum's box and buttons are still shown"
    # the box's text drawn: bold, and [foo] (unknown) as a locked piece with the banner
    fe["drawn"] = ed.locator(".surface").inner_html()
    assert '<b data-bb="b"' in fe["drawn"] and "pill locked" in fe["drawn"], fe["drawn"]
    fe["banner"] = deep_text(ed.locator(".banner"))
    assert "[foo]" in fe["banner"], fe["banner"]
    fe["buttons"] = ed.locator("g-forum-editor-toolbar .tbtn").count()
    fe["customTag"] = ed.locator("g-forum-editor-toolbar .b-tag").all_inner_texts()
    assert "[user]" in fe["customTag"], fe["customTag"]
    # a button the forum adds outside phpBB's list of tags ([media])
    assert ed.locator("g-forum-editor-toolbar .b-media").count() == 1, "no Media button"

    # typing: the forum's box holds the BBCode at once
    surface = ed.locator(".surface")
    surface.click()
    fp.keyboard.press("Control+End")
    fp.keyboard.type(" more ")
    ed.locator("g-forum-editor-toolbar .b-b").click()
    fp.keyboard.type("bold")
    fp.wait_for_timeout(300)
    fe["boxText"] = fp.evaluate("document.querySelector('#message').value")
    assert fe["boxText"].startswith("Hello [b]forum[/b] and [foo]a custom tag[/foo] more [b]bold"), fe["boxText"]
    fp.wait_for_timeout(500)
    fe["localPreview"] = (ed.locator("g-forum-editor-preview iframe.frame").get_attribute("srcdoc") or "")[-300:]
    assert '<strong class="text-strong">bold' in fe["localPreview"], fe["localPreview"]
    doc = ed.locator("g-forum-editor-preview iframe.frame").get_attribute("srcdoc") or ""
    fe["forumCss"] = "StubForumFont" in doc and "rgb(1, 2, 3)" in doc and f'url("{FORUM}/forum/styles/theme/bg.png")' in doc
    assert fe["forumCss"], "the forum's stylesheet (with its @import) isn't in the preview"
    fp.screenshot(path=str(out / "12a-forum-editor-typing.png"))

    # a list: Tab makes the item a level deeper ([list] in [list]), Shift+Tab takes it back
    fp.keyboard.press("Control+End")
    fp.keyboard.press("Enter")
    ed.locator("g-forum-editor-toolbar .b-list").click()
    fp.keyboard.type("one")
    fp.keyboard.press("Enter")
    fp.keyboard.type("two")
    fp.keyboard.press("Tab")
    fp.wait_for_timeout(300)
    box = lambda: fp.evaluate("document.querySelector('#message').value")
    fe["nested"] = box()
    assert fe["nested"].count("[list]") == 2 and fe["nested"].index("one") < fe["nested"].rindex("[list]") < fe["nested"].index("two"), fe["nested"]
    fp.keyboard.press("Shift+Tab")
    fp.wait_for_timeout(300)
    fe["unnested"] = box()
    assert fe["unnested"].count("[list]") == 1 and "two" in fe["unnested"], fe["unnested"]

    # Ctrl+B with the caret inside a word: just that word changes (a word processor's way) – here it was bold
    # (carried from the text before), so it's bold no more
    fp.keyboard.press("Control+End")
    fp.keyboard.press("Enter")
    fp.keyboard.press("Enter")
    fp.keyboard.type("plain word")
    fp.keyboard.press("ArrowLeft")
    fp.keyboard.press("ArrowLeft")
    fp.keyboard.press("Control+b")
    fp.wait_for_timeout(300)
    fe["wordBold"] = box()
    assert fe["wordBold"].endswith("[b]plain [/b]word"), fe["wordBold"]

    # a smiley's code typed and then a space: the forum's picture, still :D in the BBCode
    fp.keyboard.press("Control+End")
    fp.keyboard.type(" :D ")
    fp.wait_for_timeout(300)
    assert ed.locator('.surface img.smiley[data-smiley=":D"]').count() == 1, ed.locator(".surface").inner_html()[-300:]
    fe["smileySrc"] = (ed.locator('.surface img.smiley[data-smiley=":D"]').get_attribute("src") or "")[:40]
    assert fe["smileySrc"].startswith("data:image/gif"), fe["smileySrc"]
    fe["smileyBox"] = box()
    assert fe["smileyBox"].endswith("word :D "), fe["smileyBox"]

    # "1. " at a line's start makes a numbered list, "- " a bulleted one (the marks go)
    fp.keyboard.press("Enter")
    fp.keyboard.type("1. first")
    fp.wait_for_timeout(300)
    fe["typedList"] = box()
    assert fe["typedList"].endswith("[list=1]\n[*]first\n[/list]"), fe["typedList"]
    # Backspace right after: the text "1. " again (as word processors do); typing it once more makes the list again
    fp.keyboard.press("Enter")
    fp.keyboard.press("Enter")
    fp.keyboard.type("1. ")
    fp.keyboard.press("Backspace")
    fp.wait_for_timeout(300)
    fe["unlisted"] = box()
    assert fe["unlisted"].endswith("[/list]\n1. ") and fe["unlisted"].count("[list=1]") == 1, repr(fe["unlisted"][-60:])
    fp.keyboard.press("Enter")
    fp.keyboard.press("Enter")
    fp.keyboard.type("- dash")
    fp.wait_for_timeout(300)
    fe["typedDash"] = box()
    assert fe["typedDash"].endswith("[list]\n[*]dash\n[/list]"), fe["typedDash"]
    fp.keyboard.press("Enter")
    fp.keyboard.press("Enter")

    # Backspace in an empty quote takes the quote away (not the line before it)
    ed.locator("g-forum-editor-toolbar .b-quote").click()
    fp.wait_for_timeout(200)
    assert box().rstrip().endswith("[quote][/quote]"), repr(box()[-40:])
    before = box()
    fp.keyboard.press("Backspace")
    fp.wait_for_timeout(300)
    fe["quoteGone"] = box()
    assert "[quote]" not in fe["quoteGone"][-40:] and fe["quoteGone"].rstrip() == before.replace("[quote][/quote]", "").rstrip(), repr(fe["quoteGone"][-60:])
    # Ctrl+Z brings the quote back, Ctrl+Y takes it away again (the editor's own undo: the browser's misses it)
    fp.keyboard.press("Control+z")
    fp.wait_for_timeout(300)
    assert box().rstrip().endswith("[quote][/quote]"), f"after Ctrl+Z: {box()[-40:]!r}"
    fp.keyboard.press("Control+y")
    fp.wait_for_timeout(300)
    assert box().rstrip() == fe["quoteGone"].rstrip(), f"after Ctrl+Y: {box()[-40:]!r}"
    # a spoiler, words typed in it: undone a word at a time, then the spoiler
    ed.locator("g-forum-editor-toolbar .b-spoiler").click()
    fp.keyboard.type("first second")
    fp.wait_for_timeout(300)
    assert "[spoiler]first second[/spoiler]" in box(), repr(box()[-60:])
    fp.keyboard.press("Control+z")
    fp.wait_for_timeout(300)
    fe["undoWord"] = box()[-40:]
    assert "[spoiler]first [/spoiler]" in box() or "[spoiler]first[/spoiler]" in box(), f"after one Ctrl+Z: {fe['undoWord']!r}"
    fp.keyboard.press("Control+z")
    fp.keyboard.press("Control+z")
    fp.wait_for_timeout(300)
    assert "[spoiler]" not in box(), f"after three Ctrl+Z: {box()[-40:]!r}"
    fp.keyboard.press("Control+y")
    fp.keyboard.press("Control+y")
    fp.keyboard.press("Control+y")
    fp.wait_for_timeout(300)
    assert "[spoiler]first second[/spoiler]" in box(), f"after Ctrl+Y: {box()[-40:]!r}"
    fp.keyboard.press("Control+z")
    fp.keyboard.press("Control+z")
    fp.keyboard.press("Control+z")
    fp.wait_for_timeout(300)

    # the smiley menu opens under its own button (not at the toolbar's left edge)
    sb = ed.locator("g-forum-editor-toolbar .b-smiley")
    sb.click()
    menu = ed.locator("g-forum-editor-toolbar .menu.smilies")
    menu.wait_for(timeout=3000)
    bb, mb = sb.bounding_box(), menu.bounding_box()
    fe["smileyMenu"] = {"button": bb, "menu": mb}
    assert abs(mb["x"] - bb["x"]) < 4 and mb["y"] >= bb["y"] + bb["height"], fe["smileyMenu"]
    fp.keyboard.press("Escape")

    # pasting formatted text (a page's styles, Google Docs' <b style="font-weight:normal">): what BBCode can say stays
    surf = ".querySelector('g-forum-editor').shadowRoot.querySelector('.surface')"
    frame.evaluate("""html => { const dt = new DataTransfer(); dt.setData('text/html', html); dt.setData('text/plain', 'x');
        document""" + surf + """.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }""",
        '<b style="font-weight:normal" id="docs-internal-guid-1"><p><span style="font-weight:700;color:#222">Pasted</span> and <span style="font-style:italic">styled</span><style>p{}</style></p></b>')
    fp.wait_for_timeout(300)
    fe["pasted"] = box()
    assert fe["pasted"].rstrip().endswith("[b]Pasted[/b] and [i]styled[/i]"), fe["pasted"]
    # into an empty editor, the clipboard's HTML as Chrome puts it there (line breaks in its source): no empty line first
    kept = box()
    set_box = """(v) => { const t = document.querySelector('#message'); t.value = v; t.dispatchEvent(new Event('input', { bubbles: true })); }"""
    fp.evaluate(set_box, "")
    fp.wait_for_timeout(400)
    surface.click()
    frame.evaluate("""html => { const dt = new DataTransfer(); dt.setData('text/html', html); dt.setData('text/plain', 'x');
        document""" + surf + """.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }""",
        "<html>\r\n<body>\r\n<!--StartFragment--><p>\r\n  <b>Hi</b>\r\n  there</p>\r\n<p>next</p><!--EndFragment-->\r\n</body>\r\n</html>")
    fp.wait_for_timeout(300)
    fe["pastedEmpty"] = box()
    assert fe["pastedEmpty"] == "[b]Hi[/b] there\nnext", repr(fe["pastedEmpty"])
    fp.evaluate(set_box, kept)
    fp.wait_for_timeout(400)

    # copying: the formatting for other editors, the BBCode for plain boxes (the forum's own box in another tab)
    fe["copied"] = frame.evaluate("""() => { const s = document""" + surf + """; const r = document.createRange();
        r.selectNodeContents(s); const sel = s.getRootNode().getSelection(); sel.removeAllRanges(); sel.addRange(r);
        const dt = new DataTransfer(); s.dispatchEvent(new ClipboardEvent('copy', { clipboardData: dt, bubbles: true, cancelable: true }));
        return { text: dt.getData('text/plain'), html: dt.getData('text/html') }; }""")
    assert fe["copied"]["text"].rstrip() == box().rstrip(), fe["copied"]
    assert "<b" in fe["copied"]["html"], fe["copied"]["html"][:200]

    # Graal's publish panel fills the forum's box (its value and an input event): the editor shows it
    fp.evaluate("""() => { const ta = document.querySelector('#message');
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(ta, 'From the [b]publish[/b] panel');
        ta.dispatchEvent(new Event('input', { bubbles: true })); }""")
    fp.wait_for_timeout(500)
    fe["published"] = ed.locator(".surface").inner_html()
    assert 'publish</b>' in fe["published"] and "From the" in fe["published"], fe["published"][:300]
    # a long post: the preview follows the editor's scrolling
    fp.evaluate("""() => { const ta = document.querySelector('#message');
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(ta, Array.from({ length: 120 }, (_, i) => 'Line ' + i).join('\\n'));
        ta.dispatchEvent(new Event('input', { bubbles: true })); }""")
    fp.wait_for_timeout(1200)
    fe["followed"] = frame.evaluate("""async () => { const host = document.querySelector('g-forum-editor').shadowRoot;
        const s = host.querySelector('.surface'); s.scrollTop = s.scrollHeight; s.dispatchEvent(new Event('scroll'));
        await new Promise(r => setTimeout(r, 300));
        const doc = host.querySelector('g-forum-editor-preview').shadowRoot.querySelector('iframe.frame').contentDocument.scrollingElement;
        return { editor: s.scrollTop, preview: doc.scrollTop, room: doc.scrollHeight - doc.clientHeight }; }""")
    assert fe["followed"]["preview"] > 0 and fe["followed"]["preview"] >= fe["followed"]["room"] - 2, fe["followed"]

    # a spoiler in the preview: closed, as on the forum, and it opens with a click (no script runs there)
    fp.evaluate("""() => { const ta = document.querySelector('#message');
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(ta, 'Before [spoiler]hidden part[/spoiler] after');
        ta.dispatchEvent(new Event('input', { bubbles: true })); }""")
    fp.wait_for_timeout(1200)
    fe["spoiler"] = frame.evaluate("""() => { const pv = document.querySelector('g-forum-editor').shadowRoot.querySelector('g-forum-editor-preview').shadowRoot.querySelector('iframe.frame').contentDocument;
        const d = pv.querySelector('details.mg-spoiler'); if (!d) return null; const closed = !d.open;
        const shows = (sel) => getComputedStyle(d.querySelector(sel)).display !== 'none';
        const before = shows('.mg-show'); d.querySelector('summary').click(); const content = d.querySelector('.quotecontent');
        return { closed, opened: d.open, shown: getComputedStyle(content).display !== 'none', button: before && shows('.mg-hide') && !shows('.mg-show') }; }""")
    assert fe["spoiler"] and fe["spoiler"]["closed"] and fe["spoiler"]["opened"] and fe["spoiler"]["shown"] and fe["spoiler"]["button"], fe["spoiler"]
    # a click on a block's heading selects all of it: copied with its tag, deleted, cut and pasted, typed over
    def set_text(text):
        fp.evaluate("""(v) => { const ta = document.querySelector('#message');
            Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(ta, v);
            ta.dispatchEvent(new Event('input', { bubbles: true })); }""", text)
        fp.wait_for_timeout(500)

    def head_click(sel, button="left"):
        b = ed.locator(".surface " + sel).first.bounding_box()
        fp.mouse.click(b["x"] + 24, b["y"] + 12, button=button)
        fp.wait_for_timeout(150)

    def copied_text():
        return frame.evaluate("""() => { const s = document""" + surf + """; const dt = new DataTransfer();
            s.dispatchEvent(new ClipboardEvent('copy', { clipboardData: dt, bubbles: true, cancelable: true }));
            return [dt.getData('text/plain'), dt.getData('text/html')]; }""")

    QUOTE = '[quote="seller123"]quoted [b]words[/b]\nsecond line[/quote]'
    set_text(f"one\n{QUOTE}\ntwo\n[spoiler]hidden[/spoiler]\nthree\n[code]x = 1[/code]\nfour\n[quote]nobody's[/quote]\nfive")
    start = box()
    for sel, bb in (("blockquote[data-who]", QUOTE), ("[data-bb=spoiler]", "[spoiler]hidden[/spoiler]"), ("pre", "[code]x = 1[/code]"), ("blockquote:not([data-who])", "[quote]nobody's[/quote]")):
        head_click(sel)
        text, html = copied_text()
        assert text == bb and "picked" not in html, (sel, text, html)
        assert ed.locator(".surface .picked").count() == 1, sel
    head_click("blockquote[data-who]")
    fp.screenshot(path=str(out / "66-forum-quote-selected.png"))
    fp.keyboard.press("Delete")
    fp.wait_for_timeout(300)
    assert box().startswith("one\ntwo\n[spoiler]"), repr(box())
    fp.keyboard.press("Control+z")
    fp.wait_for_timeout(300)
    assert box() == start, repr(box())
    # cut (the real clipboard), then pasted at the end
    head_click("[data-bb=spoiler]")
    fp.keyboard.press("Control+x")
    fp.wait_for_timeout(300)
    assert "spoiler" not in box() and "two\nthree" in box(), repr(box())
    fp.keyboard.press("Control+End")
    fp.keyboard.press("Control+v")
    fp.wait_for_timeout(300)
    assert box().rstrip().endswith("five\n[spoiler]hidden[/spoiler]"), repr(box())
    # typed over; the right button selects it too; a click in the text still only puts the caret there
    head_click("pre")
    fp.keyboard.type("typed")
    fp.wait_for_timeout(300)
    assert "[code]" not in box() and "three\ntyped" in box(), repr(box())
    # a quote put in a spoiler whole
    head_click("blockquote[data-who]")
    ed.locator("g-forum-editor-toolbar .b-spoiler").click()
    fp.wait_for_timeout(300)
    assert f"[spoiler]{QUOTE}[/spoiler]" in box(), repr(box())
    inner = ed.locator(".surface blockquote[data-who] b").first.bounding_box()
    fp.mouse.click(inner["x"] + 5, inner["y"] + 5)
    fp.wait_for_timeout(150)
    assert ed.locator(".surface .picked").count() == 0
    head_click("blockquote[data-who]", button="right")
    assert copied_text()[0] == QUOTE, copied_text()
    fp.keyboard.press("Escape")

    # the last thing in the box is a block: → at its end (or ↓ on its last line) leaves it for a line after it
    def caret_in(sel, at="End"):
        b = ed.locator(".surface " + sel).last.bounding_box()
        fp.mouse.click(b["x"] + 30, b["y"] + b["height"] - 12)
        fp.keyboard.press(at)

    for name in ("quote", "spoiler", "code"):
        for key in ("ArrowRight", "ArrowDown"):
            sel = {"quote": "blockquote", "spoiler": "[data-bb=spoiler]", "code": "pre"}[name]
            text = f"start\n[{name}]first\nlast line[/{name}]"
            set_text(text)
            caret_in(sel, "End" if key == "ArrowRight" else "Home")
            fp.keyboard.press(key)
            assert box() == text, f"{name} {key}: an empty line isn't text yet: {box()!r}"
            fp.keyboard.type("after")
            fp.wait_for_timeout(200)
            assert box() == text + "\nafter", f"{name} {key}: {box()!r}"
    # and the first thing: ← at its start (or ↑ on its first line) for a line before it
    for name in ("quote", "spoiler", "code"):
        for key in ("ArrowLeft", "ArrowUp"):
            sel = {"quote": "blockquote", "spoiler": "[data-bb=spoiler]", "code": "pre"}[name]
            text = f"[{name}]first line\nlast[/{name}]\nend"
            set_text(text)
            b = ed.locator(".surface " + sel).last.bounding_box()
            fp.mouse.click(b["x"] + 30, b["y"] + 32)
            fp.keyboard.press("Home" if key == "ArrowLeft" else "End")
            fp.keyboard.press(key)
            assert box() == text, f"{name} {key}: an empty line isn't text yet: {box()!r}"
            fp.keyboard.type("before")
            fp.wait_for_timeout(200)
            assert box() == "before\n" + text, f"{name} {key}: {box()!r}"
    # beside a block (nothing added): Enter puts empty lines above it, Backspace takes them away one by one
    gaps = lambda: [ed.locator(".surface .gap-before").count(), ed.locator(".surface .gap-after").count()]

    def press(*keys):
        for k in keys:
            fp.keyboard.press(k)
            fp.wait_for_timeout(120)

    Q = "[quote]ab[/quote]"
    height = lambda: ed.locator(".surface blockquote").first.bounding_box()["y"]
    set_text(Q)
    top = height()
    caret_in("blockquote", "Home")
    press("ArrowUp")
    assert gaps() == [1, 0] and height() == top and box() == Q, (gaps(), box())
    fp.screenshot(path=str(out / "67-forum-caret-beside.png"))
    press("Enter", "Enter")
    assert box() == "\n\n" + Q and gaps() == [1, 0] and height() > top + 20, repr(box())
    press("Backspace", "Backspace", "Backspace")
    assert box() == Q and gaps() == [1, 0] and height() == top, repr(box())
    # an empty line reached with the arrows goes too, with either key
    for key in ("Delete", "Backspace"):
        press("Enter", "ArrowUp")
        assert gaps() == [0, 0], "the caret isn't on the empty line"
        press(key)
        assert box() == Q and gaps() == [1, 0] and height() == top, (key, box())
    # towards the block: selected, then gone; taken back
    press("Delete")
    assert box() == Q and ed.locator(".surface .picked").count() == 1, repr(box())
    press("Delete")
    assert box() == "", repr(box())
    press("Control+z")
    assert box() == Q, repr(box())
    # after it: Enter opens an empty line, Backspace takes it away, another selects the block
    caret_in("blockquote")
    press("ArrowDown")
    assert gaps() == [0, 1] and box() == Q, (gaps(), box())
    press("Enter")
    assert gaps() == [0, 0]
    fp.keyboard.type("x")
    press("Backspace", "Backspace")
    assert box() == Q and gaps() == [0, 1], (repr(box()), gaps())
    press("Backspace")
    assert ed.locator(".surface .picked").count() == 1
    # back in with the arrow, and typing goes in the block
    press("ArrowRight", "ArrowLeft")
    fp.keyboard.type("c")
    fp.wait_for_timeout(200)
    assert box() == "[quote]abc[/quote]", repr(box())
    # between two blocks; an empty line between text and a block
    set_text(Q + "\n[spoiler]s[/spoiler]")
    caret_in("blockquote")
    press("ArrowRight")
    assert gaps() == [0, 1]
    fp.keyboard.type("mid")
    fp.wait_for_timeout(200)
    assert box() == Q + "\nmid\n[spoiler]s[/spoiler]", repr(box())
    set_text("one\n\n" + Q)
    surface.click(position={"x": 30, "y": 20})
    press("End", "ArrowDown", "Delete")
    assert box() == "one\n" + Q and gaps() == [1, 0], (repr(box()), gaps())
    fp.keyboard.type("two")
    fp.wait_for_timeout(200)
    assert box() == "one\ntwo\n" + Q, repr(box())
    # a click in the empty space under the last block; the toolbar puts its block there; pasted there
    set_text(Q)
    b = surface.bounding_box()
    fp.mouse.click(b["x"] + 60, b["y"] + b["height"] - 30)
    fp.wait_for_timeout(150)
    assert gaps() == [0, 1], gaps()
    ed.locator("g-forum-editor-toolbar .b-spoiler").click()
    fp.keyboard.type("in")
    fp.wait_for_timeout(200)
    assert box() == Q + "\n[spoiler]in[/spoiler]", repr(box())
    # everything selected (Ctrl+A) and replaced: typed over, pasted over, deleted – no quote's frame left behind
    REPLY = '[quote="seller123"]old\nwords[/quote]\nmine'
    paste_text = """v => { const dt = new DataTransfer(); dt.setData('text/plain', v);
        document""" + surf + """.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }"""
    for start in (REPLY, Q, Q + "\n[spoiler]s[/spoiler]", "one\n" + Q, Q + "\n[list][*]a\n[/list]", REPLY + "\n"):
        for how, want in (("type", "new"), ("paste", "pasted"), ("quote", REPLY), ("Delete", ""), ("Backspace", ""), ("Control+x", "")):
            set_text(start)
            surface.click(position={"x": 40, "y": 40})
            press("Control+a")
            if how == "type":
                fp.keyboard.type("new")
            elif how in ("paste", "quote"):
                frame.evaluate(paste_text, want)
            else:
                press(how)
            fp.wait_for_timeout(200)
            assert box() == want, (start, how, box())
            assert how == "quote" or ed.locator(".surface").locator("blockquote, ul, .bbtag").count() == 0, (start, how)
    # part of the text, from a quote's start to the middle of the line after it: the line before stays a line
    set_text("one\n" + Q + "\ntwo")
    frame.evaluate("""() => { const s = document.querySelector('g-forum-editor').shadowRoot.querySelector('.surface');
        const r = document.createRange(); r.setStart(s.querySelector('blockquote').firstChild, 0); r.setEnd(s.lastChild, 2); s.focus();
        const sel = s.getRootNode().getSelection(); sel.removeAllRanges(); sel.addRange(r); }""")
    press("Delete")
    assert box() == "one\no", repr(box())
    # on a later line ↑ stays in the block
    set_text("[quote]ab\ncd[/quote]")
    caret_in("blockquote", "Home")
    fp.keyboard.press("ArrowUp")
    fp.keyboard.type("X")
    fp.wait_for_timeout(200)
    assert box() == "[quote]Xab\ncd[/quote]", repr(box())
    # not at the end: the arrow only moves the caret
    set_text("[quote]ab[/quote]")
    caret_in("blockquote", "Home")
    fp.keyboard.press("ArrowRight")
    fp.keyboard.type("X")
    fp.wait_for_timeout(200)
    assert box() == "[quote]aXb[/quote]", repr(box())
    # a spoiler in a quote: out of the spoiler, then out of the quote; an empty new spoiler too
    set_text("[quote]q [spoiler]s[/spoiler][/quote]")
    caret_in("[data-bb=spoiler]")
    fp.keyboard.press("ArrowRight")
    fp.keyboard.press("ArrowRight")
    fp.keyboard.type("out")
    fp.wait_for_timeout(200)
    assert box().replace("\n", "") == "[quote]q [spoiler]s[/spoiler][/quote]out", repr(box())
    set_text("")
    surface.click()
    ed.locator("g-forum-editor-toolbar .b-spoiler").click()
    fp.keyboard.press("ArrowRight")
    fp.keyboard.type("free")
    fp.wait_for_timeout(200)
    assert box() == "[spoiler][/spoiler]\nfree", repr(box())
    # selected by its heading: → goes after it as well
    set_text("[quote]ab[/quote]")
    head_click("blockquote")
    fp.keyboard.press("ArrowRight")
    fp.keyboard.type("next")
    fp.wait_for_timeout(200)
    assert box() == "[quote]ab[/quote]\nnext", repr(box())

    assert ed.locator(".banner", has_text="older part of Graal").count() == 0, "the page script's version doesn't match the editor's"
    fp.evaluate("""() => { const ta = document.querySelector('#message');
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(ta, 'Hello [b]forum[/b] and [foo]a custom tag[/foo] more [b]bold[/b]');
        ta.dispatchEvent(new Event('input', { bubbles: true })); }""")
    fp.wait_for_timeout(500)

    # Teach these: one preview with [foo] tried; the forum drew it, so it's editable now
    ed.locator(".banner button").click()
    ed.locator(".taught").wait_for(timeout=15000)
    fe["taught"] = deep_text(ed.locator(".taught"))
    assert "[foo]" in fe["taught"] and ed.locator(".banner").count() == 0, fe["taught"]
    fe["profile"] = sw.evaluate("async () => (await chrome.storage.local.get('forumProfiles')).forumProfiles['" + HOST + "'].taught")
    assert fe["profile"] == {"foo": True}, fe["profile"]
    assert 'data-bb="foo"' in ed.locator(".surface").inner_html(), "[foo] isn't editable after teaching"
    # and As you type draws it as the forum does (what teaching saw: here a link to a member)
    for _ in range(20):
        if 'class="foo"' in (ed.locator("g-forum-editor-preview iframe.frame").get_attribute("srcdoc") or ""):
            break
        fp.wait_for_timeout(300)
    fe["fooLook"] = ed.locator("g-forum-editor-preview iframe.frame").get_attribute("srcdoc") or ""
    assert '<a href="memberlist.php?mode=viewprofile&amp;un=a custom tag" class="foo">a custom tag</a>' in fe["fooLook"], fe["fooLook"][-600:]

    # the forum's own preview: its tab, past the limit's wait; nothing that posts is ever sent
    ed.locator("g-forum-editor-toolbar .pvtabs button", has_text="As on the forum").click()
    pv = ed.locator("g-forum-editor-preview iframe.frame")
    for _ in range(40):
        if "text-strong" in (pv.get_attribute("srcdoc") or ""):
            break
        fp.wait_for_timeout(500)
    fe["forumPreview"] = (pv.get_attribute("srcdoc") or "")[-400:]
    assert '<strong class="text-strong">bold' in fe["forumPreview"], fe["forumPreview"]
    posted = [k for k in sent if k and k[0] != "lookup"]
    fe["sentKeys"] = posted
    assert posted and all("post" not in k and "submit" not in k and "save" not in k and "preview" in k for k in posted), posted
    assert not fp.evaluate("window.__sent === true"), "the forum's Send was pressed"

    # @mentions: the forum's own lookup, the name put in as its mention tag
    # at the end of a long post: "Loading…" at once, then the names, all of it inside the editor's frame
    kept = box()
    set_text("\n".join(f"Line {i}" for i in range(60)))
    surface.click()
    fp.keyboard.press("Control+End")
    fp.keyboard.type(" @bar")
    wait = ed.locator(".names li.wait")
    wait.wait_for(timeout=1000)
    fe["loading"] = wait.inner_text()
    names_in = """() => { const r = document.querySelector('g-forum-editor').shadowRoot.querySelector('.names').getBoundingClientRect();
        const line = document.querySelector('g-forum-editor').shadowRoot.querySelector('.surface').getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, height: r.height, room: innerHeight, line: line.bottom }; }"""
    fe["loadingAt"] = frame.evaluate(names_in)
    fp.screenshot(path=str(out / "68-forum-names-loading.png"))
    ed.locator(".names li:not(.wait)").first.wait_for(timeout=10000)
    fe["namesAt"] = frame.evaluate(names_in)
    for at in (fe["loadingAt"], fe["namesAt"]):
        assert at["top"] >= 0 and at["bottom"] <= at["room"] and at["height"] > 20, at
    assert wait.count() == 0, "still says Loading"
    fp.screenshot(path=str(out / "69-forum-names-end.png"))
    # the caret elsewhere (a click on another line, an arrow to the line above): the list closes – offered or still loading
    line = surface.bounding_box()
    fp.mouse.click(line["x"] + 30, line["y"] + 60)
    fp.wait_for_timeout(200)
    assert ed.locator(".names").count() == 0, "the names stay after a click on another line"
    fp.keyboard.press("Control+End")
    fp.keyboard.type("a")
    ed.locator(".names").wait_for(timeout=1000)
    fp.keyboard.press("ArrowLeft")
    fp.wait_for_timeout(150)
    assert ed.locator(".names").count() == 1, "an arrow within the name closes the list"
    fp.keyboard.press("Home")
    fp.wait_for_timeout(1500)
    assert ed.locator(".names").count() == 0, "the names came after the caret left"
    # it follows its line as the text scrolls, and hides while the line is out of sight
    scroll = """async (by) => { const s = document.querySelector('g-forum-editor').shadowRoot.querySelector('.surface');
        s.scrollTop += by; await new Promise(r => setTimeout(r, 250));
        const n = document.querySelector('g-forum-editor').shadowRoot.querySelector('.names'); return n && n.getBoundingClientRect().bottom; }"""
    fp.keyboard.press("Escape")
    set_text("\n".join(f"Line {i}" for i in range(30)) + "\n@bar\n" + "\n".join(f"Line {i}" for i in range(60)))
    frame.evaluate("""() => { const s = document.querySelector('g-forum-editor').shadowRoot.querySelector('.surface');
        const t = [...s.childNodes].find(n => n.nodeValue === '@bar'); s.focus(); const r = document.createRange(); r.setStart(t, 4); r.collapse(true);
        const sel = s.getRootNode().getSelection(); sel.removeAllRanges(); sel.addRange(r); s.scrollTop = 500; }""")
    fp.keyboard.type("b")
    ed.locator(".names li:not(.wait)").first.wait_for(timeout=10000)
    at = frame.evaluate(scroll, 0)
    moved = frame.evaluate(scroll, 40)
    assert abs((at - moved) - 40) < 2, ("the names don't follow", at, moved)
    assert frame.evaluate(scroll, 900) is None, "the names show with their line out of sight"
    assert abs(frame.evaluate(scroll, -940) - at) < 2, "the names don't come back"
    fp.keyboard.press("Escape")
    fp.wait_for_timeout(150)
    assert ed.locator(".names").count() == 0, "Escape leaves the names open"
    set_text(kept)

    surface.click()
    fp.keyboard.press("Control+End")
    fp.keyboard.type(" @sel")
    ed.locator(".names li:not(.wait)").first.wait_for(timeout=10000)
    fe["names"] = ed.locator(".names li").all_inner_texts()
    fp.keyboard.press("Enter")
    fp.wait_for_timeout(300)
    fe["mention"] = fp.evaluate("document.querySelector('#message').value")
    assert "[smention u=12]seller123[/smention]" in fe["mention"], fe["mention"]

    # a tag naming a member ([foo] links to a member's profile on this forum): typing in it offers names too
    kept = fe["mention"]
    fp.evaluate("""(v) => { const t = document.querySelector('#message'); t.value = v; t.dispatchEvent(new Event('input', { bubbles: true })); }""", "Hi [foo]se[/foo]")
    fp.wait_for_timeout(400)
    frame.evaluate("""() => { const s = document.querySelector('g-forum-editor').shadowRoot.querySelector('.surface');
        const t = s.querySelector('[data-bb="foo"]').firstChild; s.focus(); const r = document.createRange(); r.setStart(t, t.length); r.collapse(true);
        const sel = s.getRootNode().getSelection(); sel.removeAllRanges(); sel.addRange(r); }""")
    fp.keyboard.type("l")
    ed.locator(".names li:not(.wait)").first.wait_for(timeout=10000)
    fp.keyboard.press("Enter")
    fp.wait_for_timeout(300)
    fe["memberTag"] = box()
    assert fe["memberTag"] == "Hi [foo]seller123[/foo]", repr(fe["memberTag"])

    # Media / Picture / Link: the address box opens at the caret, the tag goes where the caret was (not at the start)
    fp.evaluate("""(v) => { const t = document.querySelector('#message'); t.value = v; t.dispatchEvent(new Event('input', { bubbles: true })); }""", "Hi there")
    fp.wait_for_timeout(400)
    frame.evaluate("""() => { const s = document.querySelector('g-forum-editor').shadowRoot.querySelector('.surface');
        const t = s.firstChild; s.focus(); const r = document.createRange(); r.setStart(t, 3); r.collapse(true);
        const sel = s.getRootNode().getSelection(); sel.removeAllRanges(); sel.addRange(r); }""")
    ed.locator("g-forum-editor-toolbar .b-media").click()
    ask = ed.locator("g-forum-editor-toolbar .ask")
    ask.wait_for(timeout=3000)
    sb, ab = surface.bounding_box(), ask.bounding_box()
    fe["askAt"] = {"surface": sb, "ask": ab}
    # right under the caret's line (the first line here: the area's padding and one line down)
    assert 20 < ab["y"] - sb["y"] < 50, fe["askAt"]
    fp.keyboard.type("https://example.com/v")
    fp.keyboard.press("Enter")
    fp.wait_for_timeout(300)
    fe["mediaAt"] = box()
    assert fe["mediaAt"] == "Hi [media]https://example.com/v[/media]there", repr(fe["mediaAt"])
    fp.evaluate("""(v) => { const t = document.querySelector('#message'); t.value = v; t.dispatchEvent(new Event('input', { bubbles: true })); }""", kept)
    fp.wait_for_timeout(400)

    # a change made outside the editor (Graal's publish panel typing into the box): the editor shows it
    fp.evaluate("""() => { const t = document.querySelector('#message'); t.value = 'From outside [i]italic[/i]';
        t.dispatchEvent(new Event('input', { bubbles: true })); }""")
    fp.wait_for_timeout(400)
    fe["outside"] = ed.locator(".surface").inner_html()
    assert '<i data-bb="i"' in fe["outside"] and "From outside" in fe["outside"], fe["outside"]

    # the title field as wide as the editor (put back when the editor goes)
    fe["subjectWide"] = fp.evaluate("""() => { const s = document.querySelector('#subject'); return s ? s.style.width : null; }""")
    assert fe["subjectWide"] == "100%", fe["subjectWide"]
    fp.screenshot(path=str(out / "12-forum-editor.png"), full_page=True)

    # Forum editor: the forum's own box and buttons, Graal's button above them; what you type there comes back
    ed.locator("g-forum-editor-toolbar .b-native").click()
    back = fp.locator("[data-mg-forum-back]")
    back.wait_for(timeout=5000)
    assert fp.locator("#message").is_visible() and fp.locator("#format-buttons").is_visible(), "the forum's box isn't back"
    assert not fp.locator("[data-mg-forum-editor]").is_visible(), "Graal's editor still shows"
    fp.locator("#message").fill("Typed in the [u]forum's[/u] box")
    back.click()
    fp.wait_for_timeout(500)
    assert fp.locator("[data-mg-forum-editor]").is_visible() and not fp.locator("#message").is_visible()
    fe["fromForumBox"] = ed.locator(".surface").inner_html()
    assert "forum's</u>" in fe["fromForumBox"], fe["fromForumBox"]
    # As on the forum (still the tab shown) follows what was typed in the forum's box
    # (the forum's limits: a few previews a minute – the steps above asked for some)
    for _ in range(140):
        if "Typed in the" in (pv.get_attribute("srcdoc") or ""):
            break
        fp.wait_for_timeout(500)
    assert "Typed in the" in (pv.get_attribute("srcdoc") or ""), "As on the forum didn't refresh"

    # replying with a quote: a quoted post longer than the setting (120 characters here) goes into a spoiler in its quote
    qp = ctx.new_page()
    qp.route(f"{FORUM}/**", forum)
    qp.goto(f"{FORUM}/forum/posting.php?mode=quote&p=5")
    for _ in range(30):
        if "[spoiler]" in qp.evaluate("document.querySelector('#message').value"):
            break
        qp.wait_for_timeout(300)
    fe["quoteReply"] = qp.evaluate("document.querySelector('#message').value")
    assert fe["quoteReply"].startswith('[quote="seller123" post_id=5 time=1700000000 user_id=7][spoiler]' + LONG_QUOTE + "[/spoiler][/quote]"), repr(fe["quoteReply"])
    qp.close()

    # Settings lists the forum; turned off, the forum's own editor comes back
    page.goto(base + "#/settings/features")
    page.wait_for_timeout(800)
    fe["settingsForums"] = deep_text(page.locator("g-settings-features .forums"))
    assert HOST in fe["settingsForums"], fe["settingsForums"]
    fe["forumsJson"] = page.evaluate("""async () => {
        const root = await navigator.storage.getDirectory();
        const f = await (await (await (await root.getDirectoryHandle('graal')).getDirectoryHandle('profiles')).getDirectoryHandle('Tester')).getFileHandle('forums.json');
        return JSON.parse(await (await f.getFile()).text())['""" + HOST + """']?.taught;
    }""")
    assert fe["forumsJson"] == {"foo": True}, fe["forumsJson"]
    page.locator("g-settings-features g-switch-toggle.sw-forum label.switch").click()
    fp.wait_for_timeout(1500)
    fe["offRestored"] = fp.evaluate("getComputedStyle(document.querySelector('#message')).display !== 'none' && !document.querySelector('[data-mg-forum-editor]')")
    assert fe["offRestored"], "the forum's own editor didn't come back"
    fe["offUnregistered"] = sw.evaluate("async () => (await chrome.scripting.getRegisteredContentScripts()).length")
    fp.close()

    v["forum_editor"] = fe
