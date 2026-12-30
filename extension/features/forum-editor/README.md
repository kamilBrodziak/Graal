# Forum editor

A rich text editor in place of a phpBB forum's BBCode buttons (Settings › Features). phpBB only for now: recognising
another page says so. Graal never clicks anything on the forum and never sends an action that posts: its requests are
the forum's preview and its @mention lookup.

## How it goes

1. **On**: Settings › Features (`settings.features.forumEditor`), copied to chrome.storage `appFeatures` with the app's
   language (forum-sync.js `writeAppFeatures`, after every settings save and at load). background.js shows the
   right-click items (page and toolbar icon) while it's on.
2. **Recognising a forum**: the right-click item reads the page for phpBB's signs (background.js `phpbbSigns`,
   profiles.js `looksPhpbb`, through activeTab), notes it in `forumRecognise` and opens recognise/recognise.html (a
   small window: `<g-forum-recognise>`). Its button asks Chrome for access to the forum's pages (a right-click menu
   can't, a click in an extension page can), saves the forum in `forumProfiles` and tells background.js
   (`forumEditorOn`), which registers page/editor.js for the forums' pages (`chrome.scripting.registerContentScripts`,
   only for origins with access) and puts it in the tab now. Turned off, or a forum taken off, it's unregistered and
   the open pages put the forum's editor back (the page script watches the storage).
3. **On a forum's page** (page/editor.js, a classic script): every textarea that is the page's BBCode box (`text_name`
   from the page's inline script, `message` or `signature`, in a form with `.format-buttons`, or the quick reply's
   form) gets the editor – boxes that appear later too (a MutationObserver). It reads what the page offers: the tags
   (`bbtags` in the inline script, plus buttons a forum adds outside it: `bbfontstyle('[media]'…)`), whether [img] /
   [url] are on (phpBB draws their buttons only then), the sizes, the smilies, the @mention address
   (`U_AJAX_MENTION_URL`, its `\/` escapes undone; paul999/mention), its stylesheets. The smilies and stylesheets
   are read here, on the forum's page, once (smilies as data addresses, the stylesheets as one text with their
   @imports put in): a forum behind Cloudflare refuses its files to the editor's frame. It hides the forum's buttons, smilies and box (kept: the
   box always holds the BBCode, so the forum's Preview, drafts, sending and Graal's publish panel work as before) and
   puts editor/editor.html in an iframe. Changes to the box made outside the editor (`input`, or a value set by a
   script: a poll) go to the editor.
4. **The editor** (editor/, an extension page: `<g-forum-editor>` with its toolbar and previews): editor-data.js holds
   the state – your text (`fe.text`, written to the box on every change: `change`), the tree, the unknown tags, the
   previews; surface.js works on the contenteditable (core/ui/rich-surface.js, shared with the template editor in
   features/templates: the selection kept while the toolbar is used; the browser's
   commands for bold and lists, render.js's elements for the rest; with only a caret, bold / italic / underline /
   strikethrough, a colour and a size take the word it's in). The keys (forumEditor.js `SHORTCUTS`): Ctrl+B / I / U,
   Ctrl+Shift+X, Ctrl+K (the link field: `fe.asking`), Ctrl+Shift+7 / 8; Tab / Shift+Tab in a list nest it
   (`indent` / `outdent`: a list straight in a list, read as the item before's), elsewhere Tab leaves the editor.
   Typing: `1. ` / `- ` / `* ` at a line's start makes a list (surface.js `listMarkBeforeCaret`); a smiley's code
   followed by a space or punctuation (phpBB's rule) becomes its picture (`smileyBeforeCaret`). editor/clipboard.js:
   copying gives HTML and the BBCode as plain text; pasting reads the HTML (DOMParser, never shown: page styles
   turned into b / i / u / s, the rest dropped) into BBCode. The preview follows the editor's scrolling (`fe.scroll`;
   editor/preview-scroll.js: by the same pieces of text in both, as a spoiler open in the editor is closed there –
   its content is at its title; its frame is `allow-same-origin` without scripts so the editor can scroll it). A click on a block's heading
   (a quote's author or [quote], [spoiler], [code]) selects all of it (core/ui/rich-blocks.js): copying,
   Delete and typing over it take the tag too. Backspace right
   after "1. " made a list undoes it (the browser's undo, twice). In both previews a spoiler (the forum's title with
   a button needing its script) becomes a `<details>`, closed as on the forum. The page script loads the forum's
   smilies and stylesheets in parallel (8 s a file; a smiley it can't fetch is drawn from the page's own picture),
   sends them when they come (push `resources`), and notes what it got on the editor's box (`data-mg-loaded`). **Forum editor** (`native`): the forum's own box and
   buttons shown again, Graal's editor hidden (it keeps following the box), and a button of Graal's above them
   going back. background.js registers the page script again whenever Graal starts (`onInstalled` too: a reload or
   an update), so the forums get the new code.

A link the caret is in has a box under it (`<g-link-bubble>`, extension/components: the template editor has it too):
open, change, remove, and name it after its page. The last one is the only request to another site: that page, once, on
your click, without cookies (core/link-name.js; Chrome asks for access to the site). Its og:title or `<title>` without the
site's name (core/page-title.js); a site with a bot check (BGG, Gamefound, Kickstarter) or a refused access gives a name
made from the address, and the box says so.

What a script of the forum's page adds to its hidden box while the editor shows (a picture just uploaded) goes where your
caret was: such scripts put it at the end.

Postimages' button ("Add image to post", a script some forums add) is Graal's Picture › Upload files…: its row is hidden
while the editor shows, and page/editor.js opens the same upload window. You choose the files there – Postimages' terms
allow no uploads by a program, so Graal never sends one itself – and the BBCode comes back as a message to the forum's
page (only a message from that window, of postimages.org, counts), or the window returns to the
forum, where Postimages' own script adds it to the hidden box and closes the window (so it's given that box's own id).

A picture you click gets the same box (open, change its address and the link it's in, remove), and so does an `[img]` whose address isn't one
yet (a placeholder, shown as a locked pill).

## The BBCode

- tree.js: BBCode -> a tree and back to the same text. Tags the forum knows (`knownTags`: phpBB's own, less what the
  page turns off, the page's tags, what was taught) are editable nodes; a closed tag it doesn't know is a locked
  piece (`raw`), written back as it was; a tag never closed is text, as phpBB shows it. Pills that are the forum's
  but not text you edit (`ATOMIC_TAGS`: smention, attachment, flash) are raw too.
- render.js: the tree as the editor's HTML (every element carries `data-bb` / `data-arg`, a pill `data-raw`, a smiley
  `data-smiley`) and as phpBB's prosilver markup (the "As you type" preview, drawn with the forum's stylesheets).
  The preview follows what the forum gives (checked against gry-planszowe.pl's Podgląd): the line break before a
  list, quote, code or spoiler and up to two after it (one after a spoiler) left out; a quoted post's author, ↑
  link and date (`[quote=name post_id= time= user_id=]`); `blockquote.uncited`; the code box's select-all link;
  links without a scheme kept (never `javascript:`); the spoiler's own markup (made openable by the preview).
  The forum's words in it (pisze:, Kod:, Pokaż…) are forum-words.json's, by the page's language; the forum's fonts
  (its icons, its text font) come inlined as data addresses (the frame may not load them from the forum's site); the
  cite's date shows although the narrow frame meets the forum's responsive rule hiding it.
- A tag the forum knows beyond phpBB's own (`[user]`): Teach these keeps what the forum made of it
  (requests.js `tagLooks`: its HTML, `{content}` where the text went) in the profile's `looks`; tags taught before
  that are asked once when the editor opens (`learnLooks`, one preview request). The preview draws them so.
- quote-reply.js: replying with a quote (the page opened with `mode=quote`, not one its Preview gave back), each
  top-level quote longer than Settings › Features' limit (`appFeatures.quoteSpoilerOver`, 100 at least) gets its
  content in a spoiler, written to the forum's box at once.
  Only http(s) addresses reach `href` / `src`.
- from-dom.js: the editor's DOM back to the tree – what render.js drew by its data, what the browser made while you
  typed by its element (`<div>` lines, `<b>`, `<font color>`).
- The line after a block (a quote, a list) isn't drawn in the editor; from-dom.js writes it back. tests/forum-editor.test.js
  checks that BBCode -> the editor's HTML -> BBCode gives the same text.

## Asking the forum

- requests.js `previewBody`: the posting form's fields (`fields`, its token and times) with your text and the preview
  action. `FORBIDDEN` (post, submit, save, load, delete…) are never part of it; page/editor.js refuses a body holding
  one, and any address that isn't the forum's own. A topic without a subject gets one (phpBB shows no preview
  without it). `previewOf` takes the rendered post from the answer (not a reply's topic review) and the form's errors.
- **Limits** (limits.json): one request at a time per forum (a Web Lock the editors on a forum share, in every tab),
  a gap between two, a cap per minute (counted in `forumRequests:<host>`), and a growing wait after a refusal
  (`answerKind`: 429, 503, a Cloudflare check, phpBB's flood message). The text the forum already previewed isn't
  sent again. A lookup that would wait long isn't made.
- **Teach these**: every unknown tag in one preview, each between its own markers with its opening tag as you wrote
  it (`tagTestMessage`); drawn -> the forum knows it (`tagTestResult`). Saved in the forum's profile (`taught`):
  known ones become editable, the others stay locked without the banner.
- **"/"** (editor/commands.js, slash.js): the toolbar's commands in a list at the caret, opened only by typing a "/" at a
  line's start or after a space; letters narrow it, a space, Escape or the caret elsewhere closes it, and nothing is
  chosen until a letter or an arrow, so Enter after a lone "/" is a new line.
- **@mentions**: the forum's own lookup (`get`, its address from the page) a moment after you type `@name`
  (`lookupDelayMs`), cached per name; the list says Loading… until they come, and opens over the line when
  there's no room under it, follows its line as you scroll and closes when the caret leaves the name; a name picked becomes `[smention u=<id>]name[/smention]` (what the forum's own
  editor puts in), shown as a pill.

## Data

- forums.json (config folder) = chrome.storage `forumProfiles`: `{ <host>: { host, origin, name, at, taught,
removed? } }`. The recognise window, Teach these and Settings › Features write the storage; the app merges it with
  the file at load and on every change (forum-sync.js `syncForums`; per forum the copy changed last wins, a forum
  taken off stays as `removed` so the other copy doesn't bring it back).

## Files

| File                         | What                                                                        |
| ---------------------------- | --------------------------------------------------------------------------- |
| `tree.js`                    | BBCode <-> tree, unknown tags, known tags                                   |
| `render.js`, `from-dom.js`   | the tree as the editor's / the preview's HTML; the editor's DOM back        |
| `requests.js`, `limits.json` | the preview request, the limits, Teach these, @mention answers              |
| `profiles.js`                | the forums' profiles, phpBB's signs                                         |
| `forum-sync.js`              | the app: forums.json <-> storage, `appFeatures`                             |
| `page/editor.js`             | on the forum: the boxes, what the page offers, the editor's requests        |
| `editor/`                    | the iframe: `editor-data.js` (state, work), `surface.js`, `forum.js`        |
| `recognise/`                 | the window turning the editor on for a forum                                |
| `components/`                | `forumEditor`, `forumEditorToolbar`, `forumEditorPreview`, `forumRecognise` |

Tests: tests/forum-editor.test.js (unit), e2e/stages/forum_editor.py (a stub phpBB page: typing, Teach these, the
forum's preview never posting, @mentions, a change from outside, turning it off).
