"""What the browser test's stages share: the stub pages, reading text through shadow roots, the made-up collection."""
import json
import shutil
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
EXT = ROOT / "extension"


# Stub upload form, shaped like Printables: the category is a native <select> wrapped in its label (so
# the label's text includes every option), with Board games in a sub-category <select> that appears after
# "Toys & Games"; a "Categories" header link that must not be picked; Model origin checkboxes; an image
# input that adds a preview per file after a delay (records upload order); tags that turn into chips.
STUB_SITE = """<html><body>
<header><nav><a href="#">Categories</a></nav></header>
<main><form onsubmit="return false">
<h1>stub</h1><label>Name <input placeholder='Name'></label>
<div contenteditable='true' style='height:200px;border:1px solid #ccc'></div>
<input id=models type=file accept='.stl,.3mf' multiple>
<div><input id=photos type=file accept='image/*' multiple><div id=previews></div></div>
<div><div id=chips></div><input placeholder='Add tag' id=tag></div>
<div class="form-group"><label for="f-category-22">Main category <span>(required)</span></label><div><div class="select custom-field"><button id="f-category-22" type="button" class=f><span class=placeholder>Select the best fitting</span></button></div></div></div>
<div id=subbox></div>
<div class="form-group"><label for="f-license">License</label><div><button id="f-license" type="button" class=f>Select license</button></div></div>
<fieldset><legend>Model origin - this is a...</legend>
<label><input type=checkbox id=orig> Original model - I made it</label>
<label><input type=checkbox id=remix> Remix - based on another model</label></fieldset>
</form></main>
<script>
window.uploaded = [];
document.getElementById('photos').addEventListener('change', (e) => {
  for (const f of e.target.files) {
    window.uploaded.push(f.name);
    // the site shows a preview a bit later; a slower upload would land out of order if sent together
    setTimeout(() => { const i = document.createElement('img'); i.alt = ''; i.width = 20; i.height = 20; document.getElementById('previews').append(i); }, 300);
  }
});
document.getElementById('tag').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || !e.target.value) return;
  const c = document.createElement('span'); c.textContent = e.target.value; document.getElementById('chips').append(c); e.target.value = '';
});
// custom select: a list appended to <body> while open; picking closes it
function dropdown(btn, options, onPick) {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.dd').forEach((d) => d.remove());
    const ul = document.createElement('ul'); ul.className = 'dd';
    for (const o of options) { const li = document.createElement('li'); li.textContent = o; li.onclick = () => { btn.textContent = o; ul.remove(); onPick(o); }; ul.append(li); }
    document.body.append(ul);
  });
}
dropdown(document.getElementById('f-category-22'), ['Household', 'Hobby & Makers', 'Toys & Games'], (o) => {
  const box = document.getElementById('subbox'); box.innerHTML = '';
  if (o !== 'Toys & Games') return;
  box.innerHTML = '<div class="form-group"><label for="f-sub">Subcategory <span>(required)</span></label><div><button id="f-sub" type="button" class=f>Select</button></div></div>';
  dropdown(document.getElementById('f-sub'), ['Puzzles & Brain-Teasers', 'Board Games', 'Outdoor Toys'], () => {});
});
dropdown(document.getElementById('f-license'), ['Creative Commons — Public Domain', 'Creative Commons — Attribution — Noncommercial — Share Alike', 'Standard Digital File License'], () => {});
</script></body></html>"""


# Stub MakerWorld upload, both steps on one page: the 3MF field comes before the STL field and also
# accepts models; three picture fields (two single covers + the photo list); a quick-search category
# (type, then pick from results that only appear for the typed text).
STUB_MW = """<html><body><main>
<section><p>Publish 3MF / print profile?</p><label><input type=radio name=p3 value=y>Yes</label><label><input type=radio name=p3 value=n>No</label><div id=tmfbox></div></section>
<section><h3>Model files (STL, STEP, OBJ)</h3><input id=stl type=file accept='.stl,.step,.obj,.3mf' multiple></section>
<section><div><span>Web/App cover 4:3</span><input id=c43 type=file accept='image/*'></div>
<div><span>App cover 3:4</span><input id=c34 type=file accept='image/*'></div>
<div><span>Real life photos ( 0 / 16 )</span><input id=real type=file accept='image/*' multiple><div id=previews></div></div></section>
<div class=tags><span class=chip>board games</span><span class=chip>insert</span><input placeholder='Add tag' id=mwtag></div>
<div class=modelCategory><div><div class=require>Category</div></div><div class=MuiStack-root><div class=MuiAutocomplete-root><div class=MuiFormControl-root><label for=":r2g:" id=":r2g:-label">Quick search by entering category keywords</label><div class=MuiInputBase-root><input id=":r2g:" type=text role=combobox aria-autocomplete=list value=""><div><button tabindex=-1 type=button aria-label=Open title=Open></button></div></div></div></div></div></div>
<div id=chosen></div>
</main><script>
window.realOrder = []; window.events = [];
// 10 tags at most: a full listing refuses the next one
document.getElementById('mwtag').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || !e.target.value) return;
  if (document.querySelectorAll('.tags .chip').length < 10) { const c = document.createElement('span'); c.className = 'chip'; c.textContent = e.target.value; e.target.before(c); }
  e.target.value = '';
});
const ev = (x) => window.events.push(x);
document.querySelectorAll('input[name=p3]').forEach((r) => r.addEventListener('change', () => {
  setTimeout(() => { if (r.value === 'y' && !document.getElementById('tmf')) document.getElementById('tmfbox').innerHTML = "<h3>Upload 3MF</h3><input id=tmf type=file accept='.3mf'>"; }, 400);
}));
for (const id of ['c43', 'c34']) document.getElementById(id).addEventListener('change', () => {
  ev(id + ' popup');
  const d = document.createElement('div'); d.setAttribute('role', 'dialog'); d.innerHTML = '<p>Crop the cover</p><button>Confirm</button>';
  document.body.append(d);
  setTimeout(() => { d.remove(); ev(id + ' confirmed'); }, 3000);
});
document.getElementById('real').addEventListener('change', (e) => {
  for (const f of e.target.files) { window.realOrder.push(f.name); setTimeout(() => { const i = document.createElement('img'); i.width = 10; i.height = 10; document.getElementById('previews').append(i); }, 300); }
});
// results load a bit after typing and render in a listbox at the end of <body> (MUI popper)
const q = document.getElementById(':r2g:');
q.addEventListener('input', () => {
  setTimeout(() => {
    document.querySelectorAll('[role=listbox]').forEach((x) => x.remove());
    if (q.value.length < 3) return;
    const ul = document.createElement('ul'); ul.setAttribute('role', 'listbox');
    for (const t of ['Board Games', 'Board Game Accessories']) {
      if (!t.toLowerCase().includes(q.value.toLowerCase().slice(0, 5))) continue;
      const li = document.createElement('li'); li.setAttribute('role', 'option'); li.innerHTML = '<span>' + t + '</span>';
      li.onclick = () => { ev('category'); document.getElementById('chosen').textContent = t; q.value = t; ul.remove(); };
      ul.append(li);
    }
    document.body.append(ul);
  }, 500);
});
</script></body></html>"""


# Stub forum reply form (gry-planszowe.pl, phpBB), from the user's HTML.
STUB_FORUM = """<html><body><form id=postform><dl style="clear: left;"><dt><label for="subject">Tytuł:</label></dt>
<dd><input type="text" name="subject" id="subject" size="45" maxlength="124" tabindex="2" value="Re: Inserty zrobione na drukarce 3d" class="inputbox autowidth"></dd></dl>
<div id="message-box" class="message-box"><textarea name="message" id="message" rows="15" cols="76" tabindex="4" class="inputbox"></textarea></div>
<input type=submit name=post value="Wyślij" onclick="window.submitted = true; return false;"></form></body></html>"""


# A phpBB posting page (prosilver, like gry-planszowe.pl's): the editor's buttons, sizes, smilies, the @mention lookup
# address, the form's hidden fields, Preview and Send (Send is never pressed by the editor: the stage checks it).
GIF = "data:image/gif;base64,R0lGODlhAQABAAAAACw="
STUB_PHPBB = """<!DOCTYPE html><html lang="pl"><head><meta charset="utf-8"><title>Forum - Nowy temat</title><link rel="stylesheet" href="./styles/theme/stylesheet.css"></head>
<body id="phpbb" class="section-posting"><a href="./viewforum.php?f=1">Forum</a>
<form id="postform" method="post" action="./posting.php?mode=post&amp;f=1">
<div id="postingbox" class="panel"><dl><dt><label for="subject">Tytuł:</label></dt><dd><input type="text" name="subject" id="subject" value=""></dd></dl>
<script>var form_name = 'postform'; var text_name = 'message'; var load_draft = false; var upload = false;
var bbcode = new Array(); var bbtags = new Array('[b]','[/b]','[i]','[/i]','[u]','[/u]','[quote]','[/quote]','[code]','[/code]','[list]','[/list]','[list=]','[/list]','[img]','[/img]','[url]','[/url]','[flash=]','[/flash]','[size=]','[/size]','[s]','[/s]','[spoiler]','[/spoiler]','[user]','[/user]');
var imageTag = false;</script>
<script>var U_AJAX_MENTION_URL = '\\/app.php\\/mentionloc'; var MIN_MENTION_LENGTH = '1';</script>
<div id="colour_palette" style="display: none;"></div>
<div id="format-buttons" class="format-buttons">
<button type="button" class="button bbcode-b" name="addbbcode0" onclick="bbstyle(0)">B</button>
<button type="button" class="button bbcode-i" name="addbbcode2" onclick="bbstyle(2)">i</button>
<button type="button" class="button bbcode-img" name="addbbcode14" onclick="bbstyle(14)">Img</button>
<button type="button" class="button bbcode-url" name="addbbcode16" onclick="bbstyle(16)">URL</button>
<button type="button" class="button bbcode-color" name="bbpalette" onclick="change_palette();">Kolor</button>
<select name="addbbcode20" class="bbcode-size"><option value="50">Malutka</option><option value="85">Mała</option><option value="100" selected>Normalna</option></select>
<button type="button" class="button bbcode-media" name="addmedia" onclick="bbfontstyle('[media]', '[/media]');">Media</button>
<button type="button" class="button bbcode-s" name="addbbcode22" onclick="bbstyle(22)">s</button>
<button type="button" class="button bbcode-spoiler" name="addbbcode24" onclick="bbstyle(24)">spoiler</button>
<button type="button" class="button bbcode-user" name="addbbcode26" onclick="bbstyle(26)">user</button>
</div>
<div id="smiley-box" class="smiley-box"><a href="#" onclick="insert_text(':D', true); return false;"><img src="./images/smilies/icon_biggrin.gif" alt=":D" title="Very Happy"></a>
<a href="#" onclick="insert_text(':)', true); return false;"><img src=\"""" + GIF + """\" alt=":)" title="Smile"></a>
<div class="bbcode-status"><hr>BBCode <em>włączony</em></div></div>
<div id="message-box" class="message-box"><textarea name="message" id="message" rows="15" class="inputbox">Hello [b]forum[/b] and [foo]a custom tag[/foo]</textarea></div>
</div>
<input type="hidden" name="creation_time" value="1700000000"><input type="hidden" name="form_token" value="testtoken">
<input type="submit" name="preview" value="Podgląd" class="button1"><input type="submit" name="post" value="Wyślij" class="button1 default-submit-action" onclick="window.__sent = true; return false;">
</form></body></html>"""


def stub_phpbb_preview(message):
    """The forum's preview of a message: [b] and [foo] drawn, other tags left as text (as phpBB does)."""
    import html as _html
    import re as _re
    out = _html.escape(message)
    out = _re.sub(r"\[b\](.*?)\[/b\]", r'<strong class="text-strong">\1</strong>', out, flags=_re.S)
    out = _re.sub(r"\[foo\](.*?)\[/foo\]", r'<a href="memberlist.php?mode=viewprofile&amp;un=\1" class="foo">\1</a>', out, flags=_re.S)
    body = out.replace("\n", "<br>")
    return f"""<html><body id="phpbb"><div id="preview" class="post bg2"><div class="inner"><div class="postbody"><h3>Podgląd</h3>
<div class="content">{body}</div></div></div></div><form id="postform"></form></body></html>"""


# Stub shop order page (like the user's Polish shop screenshots; no address data)
STUB_SHOP = """<html><body><main>
<div class=info><p><b>Numer zamówienia:</b> 12345</p><p><b>Status:</b> Zamówienie wysłane</p><p><b>Zapłacono:</b> 175.88 zł</p><p><b>Data złożenia:</b> 21 sierpień 2025</p></div>
<h2>Zamówione produkty</h2>
<div class=products>
<div class=prod><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw="><div><h3>Puerto Rico: Expansion I – New Buildings (dodatek)</h3><p>Czas wysyłki: 1 dzień</p><p>1 x szt.</p></div><div class=pr><b>49,95 zł</b> w tym 23% VAT</div></div>
<div class=prod><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw="><div><h3>Puerto Rico - metalowe monety</h3><p>Czas wysyłki: 30 dni</p><p>1 x szt.</p></div><div class=pr><b>89,95 zł</b> w tym 23% VAT</div></div>
<div class=prod><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw="><div><h3>Koszulki 63.5x88 (100 szt.)</h3><p>Czas wysyłki: 1 dzień</p><p>1 x szt.</p></div><div class=pr><b>18,99 zł</b> w tym 23% VAT</div></div>
</div>
<h2>Podsumowanie</h2>
<div class=sum><div class=r><span>Produkty:</span><span>158,89 zł</span></div><div class=r><span>Dostawa:</span><span>16,99 zł</span></div></div>
<p>Suma: <b>175,88 zł</b> z VAT</p>
</main></body></html>"""


# A Gamefound-like pledge: a bundle whose products are cards without a price
STUB_BUNDLE = """<html><body><main>
<h2>Original order</h2>
<div class=orders><div class=ord><div class=head><b>All-In Bundle</b><div>$400.00</div><div>+$92.00 (tax)</div><div>Quantity: 1</div></div>
<div class=toggle><a href="#" onclick="document.querySelector('.prods').innerHTML = window.CARDS; this.firstChild.textContent = '^hide '; return false">^show <span>products</span> (<span>3</span>)</a></div>
<div class=prods></div></div></div>
<script>window.CARDS = '<div class=card><b>Puerto Rico - Base Game</b><div>Quantity: <span>1</span></div><div>English</div></div><div class=card><b>Puerto Rico: Expansion I – New Buildings</b><div>Quantity: <span>1</span></div></div><div class=card><b>Puerto Rico: Premium Coins</b><div>Quantity: <span>1</span></div></div>';</script>
<div class=group><div class=gh>ITEMS ADDED ON 09/10/2024 00:17</div><div class=it><b>Ricochet Robots: Storage Box</b><div>$55.00</div><div>+$12.65 (tax)</div><div>Quantity: 1</div></div></div>
<div class=group><div class=gh>ITEMS ADDED ON 10/10/2024 10:00</div><div class=it><b>Puerto Rico: Sleeve Pack</b><div>$5.00</div><div>+$1.15 (tax)</div><div>Quantity: 1</div></div></div>
<h2>Summary</h2>
<div class=sum><div class=r><span>Shipping</span><span>$20.00</span></div><div class=r><span>Total</span><span>$590.40</span></div></div>
</main></body></html>"""


# An Allegro-like page for teaching a site profile: the seller's link is its own element, prices are "qty × unit"
STUB_PROFILE = """<html><body><main>
<div class=order><div class=seller>Od <a href="#">Planszomaniak</a></div>
<div class=items>
<div class=item><span class=t>Puerto Rico: Expansion I – New Buildings</span> <span class=p>1 × 49,95 zł</span></div>
<div class=item><span class=t>Ricochet</span> <span class=p>2 × 30,00 zł</span></div>
</div>
<div class=d><span>Dostawa z</span> <s>14,99 zł</s> <span class=ship>0,00 zł</span></div>
<div class=tot><span>Razem</span> <span class=total>109,95 zł</span></div></div>
<section class=more><h3>Dobierz do tego</h3><div class=cards>
<div class=card><div>Azul Mini</div><b>120,00 zł</b></div>
<div class=card><div>Wingspan Asia</div><b>130,00 zł</b></div>
</div></section>
</main></body></html>"""


# A group buy's form: what was ordered and the total are in fields (made up).
STUB_FORM = """<html><head><title>Group buy</title></head><body><main><h1>Group buy</h1>
<div class=form-group><div><label for=who>Name</label><input type=text id=who value="Jan Kowalski"></div></div>
<div class=form-group><div><label for=a>Boss Pledge (369 USD)</label><input type=number id=a value=1 disabled></div></div>
<div class=form-group><div><label for=b>Premium dice set (37.5 USD)</label><input type=number id=b value=2 disabled></div></div>
<div class=form-group><div><label for=c>Playmat (20 USD)</label><input type=number id=c value=0 disabled></div></div>
<div class=form-group><div><label for=t>Total to pay (USD)</label><input type=text id=t value="444 USD"></div></div>
</main></body></html>"""

# BackerKit's review page: the same address for every order, the order's id in the page's data (made up).
STUB_BACKERKIT = """<html><head><title>final-review</title></head><body><main><h1>Review your order</h1>
<div class=item><span>Playmat</span> <b>€18.00</b></div></main>
<script>window.preorder = {"order": {"id": 777, "backer_id": 12345678, "state": "paid"}};</script></body></html>"""


# A small BGG collection, as the Refresh / CSV import would leave it in bgg.json.
def bgg_db(game):
    return {
        "lastApi": None, "lastCsv": "2026-11-26T10:00:00Z",
        "items": {
            "1": {"id": "1", "name": game, "type": "game", "year": 2002, "status": {"own": True, "fortrade": True, "wanttoplay": True}, "inCollection": True, "sources": ["csv"],
                  "designers": ["Andreas Seyfarth"], "publishers": ["alea"], "detailsAt": "2026-11-26T10:00:00Z", "detailsVersion": 2,
                  "minPlayers": 3, "maxPlayers": 5, "minPlayTime": 90, "maxPlayTime": 150, "minAge": 12, "categories": ["Economic"],
                  "polls": {"best": ["4"], "recommended": ["3", "4", "5"], "age": 12, "language": 1, "votes": 10},
                  "rating": 8, "ratings": {"average": 7.95, "bayes": 7.8, "rank": 40, "usersRated": 70000, "weight": 3.27, "weightVotes": 5000},
                  "copies": [{"collid": "101", "status": {"own": True, "fortrade": True, "wanttoplay": True},
                              "edition": {"id": "555", "name": "Example edition", "year": 2014, "langs": ["Polish"], "publishers": ["alea"], "box": {"w": 296, "l": 296, "d": 72, "kg": 1.9}},
                              "from": "Example Shop", "rating": 8}],
                  "numplays": 2, "lastPlayed": "2026-11-20",
                  "expansionLinks": [{"id": "2", "name": f"{game}: Expansion I – New Buildings"}, {"id": "3", "name": f"{game}: Expansion II – The Nobles"}]},
            "2": {"id": "2", "name": f"{game}: Expansion I – New Buildings", "type": "expansion", "status": {"own": True}, "inCollection": True, "baseIds": ["1"], "sources": ["csv"]},
            "4": {"id": "4", "name": "Ricochet Robots", "type": "game", "status": {"prevowned": True}, "inCollection": True, "sources": ["csv"]},
            "5": {"id": "5", "name": "Wished Game", "type": "game", "status": {"wishlist": True}, "inCollection": True, "sources": ["csv"]},
            # a standalone game for putting under Ricochet Robots (Games: ⋯ Put under another game…)
            "7": {"id": "7", "name": "Zebra Isle", "type": "game", "year": 2019, "status": {"prevowned": True}, "inCollection": True, "sources": ["csv"], "paid": {"price": 40, "currency": "PLN", "date": "2025-02-01"}},
            "8": {"id": "8", "name": "Zebra Isle: Tides", "type": "expansion", "status": {"prevowned": True}, "inCollection": True, "baseIds": ["7"], "sources": ["csv"]},
            "6": {"id": "6", "name": f"{game}: Expansion II – The Nobles", "type": "expansion", "status": {"preordered": True}, "inCollection": True, "baseIds": ["1"], "sources": ["csv"], "paid": {"price": 50, "currency": "PLN", "date": "2026-11-01"}},
        },
        "plays": {"total": 2, "at": "2026-11-26T10:00:00Z", "items": {
            "p1": {"id": "p1", "date": "2026-11-20", "gameId": "1", "name": game, "quantity": 1, "length": 120, "location": "", "players": 4, "won": True, "incomplete": False,
                   "noWinStats": False, "comment": "A close one", "who": [
                       {"name": "Jan", "username": "tester", "win": True, "new": False, "score": "52", "color": "Red"},
                       {"name": "Anna", "username": "", "win": False, "new": False, "score": "49", "color": "Blue"},
                       {"name": "Piotr", "username": "", "win": False, "new": True, "score": "31"},
                       {"name": "Ewa", "username": "", "win": False, "new": False, "score": "40"}]},
            "p2": {"id": "p2", "date": "2025-06-01", "gameId": "1", "name": game, "quantity": 1, "length": None, "location": "", "players": 3, "won": False, "incomplete": False,
                   "noWinStats": False, "comment": "", "who": [
                       {"name": "Jan", "username": "tester", "win": False, "new": False, "score": "38"},
                       {"name": "Anna", "username": "", "win": True, "new": False, "score": "61"},
                       {"name": "Piotr", "username": "", "win": False, "new": False, "score": "35"}]},
        }},
    }


ERRORS = []

# the text of an element as shown, inside components too (the Games page is built from components with shadow
# roots: Playwright's locators reach into them, but innerText stops at them)
DEEP_TEXT = r"""el => {
    const out = [];
    const walk = (n) => {
        if (n.nodeType === 3) return out.push(n.data);
        if (n.nodeType !== 1 || n.hidden || ['STYLE', 'SCRIPT'].includes(n.tagName)) return;
        const d = getComputedStyle(n).display;
        if (d === 'none') return;
        const block = !d.startsWith('inline') && d !== 'contents';
        if (block) out.push('\n');
        if (n.tagName === 'TD' || n.tagName === 'TH') out.push('\t');
        for (const k of (n.shadowRoot || n).childNodes) walk(k);
        if (block) out.push('\n');
    };
    walk(el);
    return out.join('').replace(/[ \t]*\n\s*/g, '\n').replace(/[ ]+/g, ' ').trim();
}"""


# the element with the focus, through shadow roots: "TAG:its text"
FOCUSED = """() => { let a = document.activeElement; while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement;
    return a ? a.tagName + ":" + (a.textContent || "").trim() : ""; }"""


# a sale portal's "new offer" form on two screens (one page: "Dalej" shows the second), for teaching a portal
STUB_SALE = """<html><body style="font-family:sans-serif;max-width:560px;padding:20px">
<div id="resume">Masz niedokończone ogłoszenie. <button id="cont" type="button">Tak, chcę kontynuować</button>
<button id="fresh" type="button" onclick="window.__fresh=true">Nie, zaczynam od nowa</button></div>
<section id="s1"><h2>Nowe ogłoszenie</h2>
<label>Tytuł ogłoszenia <input id="title" name="title" maxlength="70" style="width:400px"></label><br><br>
<label>Kategoria <select id="cat"><option></option><option>Gry planszowe</option><option>Puzzle</option></select></label><br><br>
<button id="next" type="button" onclick="document.getElementById('s1').hidden=true;document.getElementById('s2').hidden=false">Dalej</button></section>
<section id="s2" hidden><h2>Szczegóły</h2>
<div id="drop" style="border:2px dashed #999;padding:30px">Dodaj zdjęcia
<input type="file" id="photos" multiple accept="image/*" style="display:none"
 onchange="document.getElementById('photocount').textContent=this.files.length"></div>
<p>Zdjęcia: <span id="photocount">0</span></p>
<label>Opis <textarea id="desc" name="description" maxlength="9000" rows="4" cols="50"></textarea></label><br><br>
<label>Cena <input id="price" name="price"></label><br><br>
<label>Rozmiar paczki <select id="size"><option>S</option><option>M</option><option>L</option></select></label><br><br>
<p>Stan</p><div id="state"><button type="button" id="used" aria-pressed="false" onclick="this.setAttribute('aria-pressed','true')">Używane</button><button
 type="button" id="new" aria-pressed="false" onclick="this.setAttribute('aria-pressed','true')">Nowe</button></div><br>
<p>Liczba graczy</p><div id="players"><input id="playersIn" placeholder="Wybierz" readonly
 onclick="document.getElementById('plist').hidden=false"><ul role="listbox" id="plist" hidden>
<li role="option">1 gracz (solo)</li><li role="option">2 graczy</li><li role="option">2-4 graczy</li><li role="option">Inna</li></ul></div><br>
<script>document.getElementById('plist').onclick=(e)=>{document.getElementById('playersIn').value=e.target.textContent;document.getElementById('plist').hidden=true}</script>
<button id="publish" type="button" onclick="window.__submitted=true">Dodaj ogłoszenie</button></section>
</body></html>"""


def deep_text(locator):
    return locator.evaluate(DEEP_TEXT)


def deep_texts(locator):
    return [deep_text(x) for x in locator.all()]


def first_line(text):
    """A row's first line of text, past the drag grip (⠿)."""
    return next((l for l in text.splitlines() if l.strip() and l.strip() != "⠿"), "")
