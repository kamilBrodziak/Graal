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

    # what's used less is in the More menu
    def more(name):
        ed.locator("g-forum-editor-toolbar .b-more").click()
        ed.locator(f"g-forum-editor-toolbar .item.b-{name}").click()

    # phpBB's sizes in the app's language, not the forum's
    fe["sizes"] = ed.locator("g-forum-editor-toolbar .size option").all_inner_texts()
    assert fe["sizes"] == ["Size", "Tiny", "Small", "Normal"], fe["sizes"]
    ed.locator("g-forum-editor-toolbar .b-more").click()
    ed.locator("g-forum-editor-toolbar .item.b-img").wait_for(timeout=3000)
    fp.screenshot(path=str(out / "20i-toolbar.png"))
    fp.keyboard.press("Escape")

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
    more("list")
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
    # with long spoilers (open in the editor, closed in the preview) the same section is beside the editor's
    fp.evaluate("""() => { const ta = document.querySelector('#message');
        const part = (_, i) => `[b]Section ${i}[/b]\\nMore:\\n[spoiler][list]\\n${Array.from({ length: 25 }, (_, k) => `[*]detail ${k}`).join('\\n')}\\n[/list][/spoiler]\\n${'Some text. '.repeat(60)}\\n`;
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(ta, Array.from({ length: 9 }, part).join('\\n'));
        ta.dispatchEvent(new Event('input', { bubbles: true })); }""")
    fp.wait_for_timeout(1200)
    fe["beside"] = frame.evaluate("""async () => { const host = document.querySelector('g-forum-editor').shadowRoot;
        const s = host.querySelector('.surface'); const out = [];
        const doc = host.querySelector('g-forum-editor-preview').shadowRoot.querySelector('iframe.frame').contentDocument; const pv = doc.scrollingElement;
        const heads = [...s.querySelectorAll('b')], there = [...doc.querySelectorAll('.content strong')];
        for (const i of [1, 4, 7]) {
            const y = heads[i].getBoundingClientRect().top - s.getBoundingClientRect().top + s.scrollTop;
            s.scrollTop = y / (1 + s.clientHeight / (s.scrollHeight - s.clientHeight));
            await new Promise(r => setTimeout(r, 200));
            out.push([(heads[i].getBoundingClientRect().top - s.getBoundingClientRect().top) / s.clientHeight, there[i].getBoundingClientRect().top / pv.clientHeight]);
        }
        return out; }""")
    assert len(fe["beside"]) == 3 and all(abs(a - b) < 0.06 for a, b in fe["beside"]), fe["beside"]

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
    ed.locator(".banner button.small").click()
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
    more("media")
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
    # an [img] without an address yet is a known tag: no banner about it, also after typing; a real one closes
    put0 = """(v) => { const t = document.querySelector('#message'); t.value = v; t.dispatchEvent(new Event('input', { bubbles: true })); }"""
    fp.evaluate(put0, "[img]LINK-01[/img] text")
    fp.wait_for_timeout(400)
    surface.click()
    fp.keyboard.press("Control+End")
    fp.keyboard.type("!")
    fp.wait_for_timeout(300)
    assert box().endswith("text!") and ed.locator(".banner").count() == 0, deep_text(ed)
    fp.evaluate(put0, "[nosuch]x[/nosuch] text")
    ed.locator(".banner .close").wait_for(timeout=3000)
    ed.locator(".banner .close").click()
    fp.keyboard.type("?")
    fp.wait_for_timeout(300)
    assert ed.locator(".banner").count() == 0

    # "/": the toolbar's commands at the caret; a "/" in the text stays text
    cmds = ed.locator(".commands li")
    fp.evaluate(put0, "")
    fp.wait_for_timeout(300)
    surface.click()
    fp.keyboard.type("one/two one / two 1/2 https://example.com/a")
    fp.wait_for_timeout(200)
    assert cmds.count() == 0 and box() == "one/two one / two 1/2 https://example.com/a", box()
    fp.keyboard.type(" /")
    cmds.first.wait_for(timeout=3000)
    fp.screenshot(path=str(out / "20h-slash.png"))
    assert ed.locator(".commands li.on").count() == 0 and cmds.first.inner_text() == "Spoiler", cmds.all_inner_texts()
    # Enter after a lone "/": a new line; there "/sp" and Enter a spoiler, the caret in it
    fp.keyboard.press("Enter")
    fp.wait_for_timeout(200)
    assert cmds.count() == 0 and box().rstrip("\n").endswith("/a /"), repr(box())
    fp.keyboard.type("/sp")
    fp.wait_for_timeout(200)
    assert cmds.all_inner_texts() == ["Spoiler"], cmds.all_inner_texts()
    fp.keyboard.press("Enter")
    fp.keyboard.type("in")
    fp.wait_for_timeout(300)
    assert "/a /\n[spoiler]in[/spoiler]" in box(), repr(box())
    # the address field of a picture, by a click; Escape keeps the text typed
    fp.evaluate(put0, "")
    fp.wait_for_timeout(300)
    surface.click()
    fp.keyboard.type("See /pic")
    cmds.first.click()
    ed.locator("g-forum-editor-toolbar .ask input").wait_for(timeout=3000)
    fp.keyboard.type("example.com/p.png")
    fp.keyboard.press("Enter")
    fp.wait_for_timeout(300)
    assert box() == "See [img]https://example.com/p.png[/img]", box()
    fp.keyboard.type(" /li")
    cmds.first.wait_for(timeout=3000)
    fp.keyboard.press("Escape")
    fp.wait_for_timeout(200)
    assert cmds.count() == 0 and box().endswith(" /li"), box()

    # a link: the box under it while the caret is in it – named after its page, changed, undone, removed
    page_url = f"{FORUM}/pages/test-page"
    shut_url = f"{FORUM}/pages/123477-lake-game-insert"
    asked = []

    def named(r):
        asked.append(r.request.headers.get("cookie", ""))
        if r.request.url == shut_url:
            return r.fulfill(status=403, content_type="text/html", body="<title>Just a moment...</title>")
        r.fulfill(status=200, content_type="text/html; charset=utf-8", body="<html><head><title>Zażółć Game | Printables</title></head></html>")

    for where in (ctx, fp):
        where.route(f"{FORUM}/pages/**", named)
    put = """(v) => { const t = document.querySelector('#message'); t.value = v; t.dispatchEvent(new Event('input', { bubbles: true })); }"""
    caret_in_link = """() => { const s = document.querySelector('g-forum-editor').shadowRoot.querySelector('.surface');
        s.focus(); const r = document.createRange(); r.setStart(s.querySelector('a').firstChild, 2); r.collapse(true);
        const sel = s.getRootNode().getSelection(); sel.removeAllRanges(); sel.addRange(r); }"""
    fp.evaluate(put, f"See [url]{page_url}[/url] now")
    fp.wait_for_timeout(400)
    bubble = ed.locator("g-link-bubble .bubble")
    assert bubble.count() == 0
    frame.evaluate(caret_in_link)
    bubble.wait_for(timeout=3000)
    assert bubble.locator("a.go").get_attribute("href") == page_url
    fp.screenshot(path=str(out / "20-link-bubble.png"))
    bubble.locator("button.name").click()
    fp.wait_for_timeout(800)
    assert bubble.locator("input.text").input_value() == "Zażółć Game", bubble.locator("input.text").input_value()
    assert len(asked) == 1 and not asked[0], f"the page is read once, without cookies: {asked}"
    assert box() == f"See [url]{page_url}[/url] now", "nothing changes before Save"
    fp.screenshot(path=str(out / "20b-link-bubble-edit.png"))
    bubble.locator("button.ok").click()
    fp.wait_for_timeout(400)
    assert box() == f"See [url={page_url}]Zażółć Game[/url] now", box()
    # another address (one that isn't: said, not saved), its page shut: the name from the address
    frame.evaluate(caret_in_link)
    bubble.locator("button.edit").click()
    bubble.locator("input.url").fill("nowhere")
    fp.keyboard.press("Enter")
    fp.wait_for_timeout(200)
    assert "https://" in bubble.locator(".hint").inner_text() and "test-page" in box()
    bubble.locator("input.url").fill(shut_url)
    bubble.locator("button.name").click()
    fp.wait_for_timeout(800)
    assert bubble.locator("input.text").input_value() == "Lake Game Insert", bubble.locator("input.text").input_value()
    assert "couldn't be read" in bubble.locator(".hint").inner_text()
    bubble.locator("input.text").fill("the insert")
    fp.keyboard.press("Enter")
    fp.wait_for_timeout(400)
    assert box() == f"See [url={shut_url}]the insert[/url] now", box()
    fp.keyboard.press("Control+z")
    fp.wait_for_timeout(300)
    assert box() == f"See [url={page_url}]Zażółć Game[/url] now", box()
    # Escape closes it, the text stays; the bin takes the link away
    frame.evaluate(caret_in_link)
    bubble.wait_for(timeout=3000)
    fp.keyboard.press("Escape")
    fp.wait_for_timeout(200)
    assert bubble.count() == 0
    fp.keyboard.press("Home")
    fp.wait_for_timeout(200)
    frame.evaluate(caret_in_link)
    bubble.locator("button.unlink").click()
    fp.wait_for_timeout(400)
    assert box() == "See Zażółć Game now", box()
    # the box under a link scrolls with it
    fp.evaluate(put, "See [url=https://example.com]here[/url]\n" + "\n".join(f"line {i}" for i in range(60)))
    fp.wait_for_timeout(400)
    frame.evaluate(caret_in_link)
    bubble.wait_for(timeout=3000)
    fp.wait_for_timeout(200)
    b1 = bubble.bounding_box()
    frame.evaluate("document.querySelector('g-forum-editor').shadowRoot.querySelector('.surface').scrollTop = 10")
    fp.wait_for_timeout(200)
    assert abs(b1["y"] - bubble.bounding_box()["y"] - 10) <= 1, "the link's box didn't scroll with it"
    # the toolbar's Link: what isn't an address is said under the field, which keeps its width; https:// is added
    fp.evaluate(put, "")
    fp.wait_for_timeout(400)
    surface.click()
    ed.locator("g-forum-editor-toolbar .b-url").click()
    ask.wait_for(timeout=3000)
    fp.keyboard.type("nowhere")
    wide = ask.locator("input").bounding_box()["width"]
    fp.keyboard.press("Enter")
    ask.locator(".hint").wait_for(timeout=3000)
    fp.screenshot(path=str(out / "20c-link-bad.png"))
    assert ask.locator("input").bounding_box()["width"] == wide > 150, wide
    ask.locator("input").fill("test.com")
    fp.keyboard.press("Enter")
    fp.wait_for_timeout(400)
    assert box() == "[url=https://test.com]test.com[/url]", box()
    assert bubble.locator("a.go").get_attribute("href") == "https://test.com"
    # a picture clicked: another address, also for one that had only a placeholder; then removed
    pic = "https://example.com/a.png"
    fp.evaluate(put, f"One [img]{pic}[/img] two [img]LINK-01[/img] three")
    fp.wait_for_timeout(400)
    surface.locator("img").first.click()
    bubble.wait_for(timeout=3000)
    assert bubble.locator("a.go").get_attribute("href") == pic and bubble.locator("button.name").count() == 0
    bubble.locator("button.edit").click()
    fp.screenshot(path=str(out / "20d-picture-bubble.png"))
    bubble.locator("input.url").fill("example.com/b.png")
    fp.keyboard.press("Enter")
    fp.wait_for_timeout(400)
    assert box() == "One [img]https://example.com/b.png[/img] two [img]LINK-01[/img] three", box()
    surface.locator(".pill.locked").click()
    bubble.locator("button.edit").click()
    assert bubble.locator("input.url").input_value() == "LINK-01"
    bubble.locator("input.url").fill(pic)
    fp.keyboard.press("Enter")
    fp.wait_for_timeout(400)
    assert box() == f"One [img]https://example.com/b.png[/img] two [img]{pic}[/img] three", box()
    # added by the forum's own script (to its hidden box, at the end): it goes where the caret was; a picture in a link
    page_link, thumb = "https://example.com/view/1", "https://example.com/t.png"
    linked = f"[url={page_link}][img]{thumb}[/img][/url]"
    fp.evaluate(put, "One two\n[spoiler]in[/spoiler]")
    fp.wait_for_timeout(400)
    caret_at = """([sel, at]) => { const s = document.querySelector('g-forum-editor').shadowRoot.querySelector('.surface');
        const w = document.createTreeWalker(sel ? s.querySelector(sel) : s, NodeFilter.SHOW_TEXT); let t = w.nextNode();
        while (t && t.parentElement.closest('[data-ui]')) t = w.nextNode();
        s.focus(); const r = document.createRange(); r.setStart(t, at); r.collapse(true);
        const q = s.getRootNode().getSelection(); q.removeAllRanges(); q.addRange(r); }"""
    frame.evaluate(caret_at, ["", 4])
    fp.locator("#subject").focus()
    fp.evaluate("""(v) => { const t = document.querySelector('#message'); t.value += v; t.dispatchEvent(new Event('input', { bubbles: true })); }""", linked)
    fp.wait_for_timeout(500)
    assert box() == f"One {linked}two\n[spoiler]in[/spoiler]", box()
    # clicked, cut and pasted into the spoiler: whole, and still editable there
    surface.locator("img").first.click()
    bubble.wait_for(timeout=3000)
    assert bubble.locator("a.go").get_attribute("href") == page_link
    fp.keyboard.press("Control+x")
    fp.wait_for_timeout(300)
    assert box() == "One two\n[spoiler]in[/spoiler]", box()
    frame.evaluate(caret_at, ['[data-bb="spoiler"]', 1])
    fp.keyboard.press("Control+v")
    fp.wait_for_timeout(400)
    assert box() == f"One two\n[spoiler]i{linked}n[/spoiler]", box()
    surface.locator("img").first.click()
    bubble.locator("button.edit").click()
    fp.screenshot(path=str(out / "20e-linked-picture.png"))
    assert bubble.locator("input.url").input_value() == thumb
    bubble.locator("input.to").fill("example.com/other")
    fp.keyboard.press("Enter")
    fp.wait_for_timeout(400)
    assert box() == f"One two\n[spoiler]i[url=https://example.com/other][img]{thumb}[/img][/url]n[/spoiler]", box()
    surface.locator("img").first.click()
    bubble.locator("button.edit").click()
    bubble.locator("input.to").fill("")
    fp.keyboard.press("Enter")
    fp.wait_for_timeout(400)
    assert box() == f"One two\n[spoiler]i[img]{thumb}[/img]n[/spoiler]", box()
    # the picture's address field at the bottom of what's seen: whole, above its line; it scrolls with the line
    fp.evaluate(put, "\n".join(f"line {i}" for i in range(60)))
    fp.wait_for_timeout(400)
    frame.evaluate("""() => { const s = document.querySelector('g-forum-editor').shadowRoot.querySelector('.surface'); s.scrollTop = 0;
        const low = s.getBoundingClientRect().bottom - 40; const w = document.createTreeWalker(s, NodeFilter.SHOW_TEXT); let t, r = document.createRange();
        while ((t = w.nextNode())) { r.selectNodeContents(t); if (r.getBoundingClientRect().bottom > low) break; }
        r.setStart(t, 2); r.collapse(true); s.focus({ preventScroll: true }); const q = s.getRootNode().getSelection(); q.removeAllRanges(); q.addRange(r); }""")
    more("img")
    ask.wait_for(timeout=3000)
    fp.wait_for_timeout(200)
    fp.screenshot(path=str(out / "20g-picture-at-bottom.png"))
    fb, a1 = fp.locator("[data-mg-forum-editor] iframe").bounding_box(), ask.bounding_box()
    assert a1["y"] + a1["height"] <= fb["y"] + fb["height"], f"the field is cut off: {a1} in {fb}"
    fp.keyboard.type("https://exam")
    frame.evaluate("document.querySelector('g-forum-editor').shadowRoot.querySelector('.surface').scrollTop = 150")
    fp.wait_for_timeout(200)
    a2 = ask.bounding_box()
    # (above its line before, under it now that there's room: with the line either way)
    assert a2["y"] != a1["y"], f"the field didn't follow its line: {a1} -> {a2}"
    frame.evaluate("document.querySelector('g-forum-editor').shadowRoot.querySelector('.surface').scrollTop = 190")
    fp.wait_for_timeout(200)
    assert abs(a2["y"] - ask.bounding_box()["y"] - 40) <= 1, "the field didn't scroll with its line"
    fp.keyboard.type("ple.com/z.png")
    assert ask.locator("input").input_value() == "https://example.com/z.png", "typing went on after scrolling"
    fp.keyboard.press("Escape")
    fp.evaluate(put, f"One two\n[spoiler]i[img]{thumb}[/img]n[/spoiler]")
    fp.wait_for_timeout(400)
    # the forum's Postimages button: its row hidden, Picture opens the same window (a stub here), what comes back
    # goes where the caret was
    ctx.route("https://postimages.org/**", lambda r: r.fulfill(status=200, content_type="text/html", body="<title>Upload</title>Postimages (stub)"))
    fp.evaluate("""() => { const t = document.querySelector('#message'); t.dataset.postimg = 'pi_1'; const d = document.createElement('div');
        d.id = 'pi-row'; d.innerHTML = '<img alt=""><a href="#" role="button">Add image to post</a>'; t.parentNode.append(d); }""")
    fp.wait_for_timeout(900)
    assert not fp.locator("#pi-row").is_visible(), "Postimages' own row still shows"
    frame.evaluate(caret_at, ["", 4])
    more("img")
    ask.locator(".upload").wait_for(timeout=3000)
    fp.screenshot(path=str(out / "20f-picture-upload.png"))
    with fp.expect_popup() as pop:
        ask.locator(".upload").click()
    up = pop.value
    up.wait_for_load_state()
    q = urllib.parse.parse_qs(urllib.parse.urlparse(up.url).query)
    assert q["pm"] == ["1"] and urllib.parse.unquote(q["forumurl"][0]).startswith(FORUM), q
    up.evaluate("""([id, text]) => opener.postMessage({ id, message: encodeURIComponent(text) }, '*')""", [q["areaid"][0], linked + "\n"])
    fp.wait_for_timeout(500)
    up.close()
    assert box() == f"One {linked}two\n[spoiler]i[img]{thumb}[/img]n[/spoiler]", box()
    # the other way back: the window returns to the forum, whose Postimages script adds it to the box and closes it
    frame.evaluate(caret_at, ["", 2])
    more("img")
    with fp.expect_popup() as pop:
        ask.locator(".upload").click()
    up = pop.value
    up.wait_for_load_state()
    area = urllib.parse.parse_qs(urllib.parse.urlparse(up.url).query)["areaid"][0]
    up.route(f"{FORUM}/**", lambda r: r.fulfill(status=200, content_type="text/html", body="<title>Forum</title>"))
    # (the page goes there itself: a goto, like an address typed in, would lose the window's opener)
    back_at = f"{FORUM}/forum/posting.php?mode=post&f=1#postimage_id={area}"
    up.evaluate("(u) => { setTimeout(() => (location.href = u), 0); }", back_at)
    up.wait_for_url(back_at)
    with up.expect_event("close"):
        up.evaluate("""([id, text]) => { const w = opener; w.document.querySelector(`[data-postimg="${id}"]`).value += text;
            setTimeout(() => window.close(), 50); }""", [area, "[img]https://example.com/c.png[/img]"])
    fp.wait_for_timeout(1200)
    # a picture replaced by another file: in its place, its old link gone with it
    placed = box()
    surface.locator("a img").first.click()
    with fp.expect_popup() as pop:
        bubble.locator("button.swap").click()
    up = pop.value
    up.wait_for_load_state()
    newer = "[url=https://example.com/view/2][img]https://example.com/new.png[/img][/url]"
    up.evaluate("""([id, text]) => opener.postMessage({ id, message: encodeURIComponent(text) }, '*')""", [area, newer])
    fp.wait_for_timeout(500)
    up.close()
    assert box() == placed.replace(linked, newer), box()
    fp.evaluate(put, placed)
    fp.wait_for_timeout(300)
    assert box() == f"On[img]https://example.com/c.png[/img]e {linked}two\n[spoiler]i[img]{thumb}[/img]n[/spoiler]", box()
    fp.evaluate(put, f"One [img]https://example.com/b.png[/img] two [img]{pic}[/img] three")
    fp.wait_for_timeout(400)
    surface.locator("img").first.click()
    bubble.locator("button.unlink").click()
    fp.wait_for_timeout(400)
    assert box() == f"One  two [img]{pic}[/img] three", box()
    fp.keyboard.press("Control+z")
    fp.wait_for_timeout(300)
    assert box() == f"One [img]https://example.com/b.png[/img] two [img]{pic}[/img] three", box()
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
