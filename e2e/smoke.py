"""Smoke test: load the extension in Chromium, point it at an OPFS sandbox with one real model
folder copied in, and click through library, editor, template and import screens.

Usage (the project's .venv with Playwright: README.md › Development):
    .venv\\Scripts\\python e2e\\smoke.py <out dir> "<model folder>" [--import <printables user id>]

The real folder is only read. Screenshots and a console log go to <out dir>.
"""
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
<div class=tags><span class=chip>board games</span><span class=chip>insert</span></div>
<div class=modelCategory><div><div class=require>Category</div></div><div class=MuiStack-root><div class=MuiAutocomplete-root><div class=MuiFormControl-root><label for=":r2g:" id=":r2g:-label">Quick search by entering category keywords</label><div class=MuiInputBase-root><input id=":r2g:" type=text role=combobox aria-autocomplete=list value=""><div><button tabindex=-1 type=button aria-label=Open title=Open></button></div></div></div></div></div></div>
<div id=chosen></div>
</main><script>
window.realOrder = []; window.events = [];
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
</main></body></html>"""


# A small BGG collection, as the Refresh / CSV import would leave it in bgg.json.
def bgg_db(game):
    return {
        "lastApi": None, "lastCsv": "2026-11-26T10:00:00Z",
        "items": {
            "1": {"id": "1", "name": game, "type": "game", "year": 2002, "status": {"own": True, "fortrade": True}, "inCollection": True, "sources": ["csv"],
                  "designers": ["Andreas Seyfarth"], "publishers": ["alea"], "detailsAt": "2026-11-26T10:00:00Z",
                  "expansionLinks": [{"id": "2", "name": f"{game}: Expansion I – New Buildings"}, {"id": "3", "name": f"{game}: Expansion II – The Nobles"}]},
            "2": {"id": "2", "name": f"{game}: Expansion I – New Buildings", "type": "expansion", "status": {"own": True}, "inCollection": True, "baseIds": ["1"], "sources": ["csv"]},
            "4": {"id": "4", "name": "Ricochet Robots", "type": "game", "status": {"prevowned": True}, "inCollection": True, "sources": ["csv"]},
            "5": {"id": "5", "name": "Wished Game", "type": "game", "status": {"wishlist": True}, "inCollection": True, "sources": ["csv"]},
            "6": {"id": "6", "name": f"{game}: Expansion II – The Nobles", "type": "expansion", "status": {"preordered": True}, "inCollection": True, "baseIds": ["1"], "sources": ["csv"], "paid": {"price": 50, "currency": "PLN", "date": "2026-11-01"}},
        },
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


def main():
    out = Path(sys.argv[1]).resolve()
    folder = Path(sys.argv[2])
    import_id = sys.argv[sys.argv.index("--import") + 1] if "--import" in sys.argv else None
    out.mkdir(parents=True, exist_ok=True)

    files = []  # (relative path inside the model folder, absolute path)
    for p in folder.rglob("*"):
        rel = p.relative_to(folder)
        if p.is_file() and len(rel.parts) <= 2 and p.suffix.lower() in {".jpg", ".jpeg", ".png", ".stl", ".3mf"} and "sell" not in str(rel).lower():
            files.append((str(rel).replace("\\", "/"), str(p)))

    errors = ERRORS  # printed if the run fails (page errors usually say why)
    with sync_playwright() as p:
        # a fresh browser profile each run: a kept one can keep running an older background.js (Chrome caches the
        # extension's service worker), so a change there wouldn't be tested
        shutil.rmtree(out / "profile", ignore_errors=True)
        ctx = p.chromium.launch_persistent_context(
            str(out / "profile"), channel="chromium", headless=True,
            args=[f"--disable-extensions-except={EXT}", f"--load-extension={EXT}"],
            viewport={"width": 1500, "height": 1000},
        )
        sw = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event("serviceworker", timeout=15000)
        ext_id = sw.url.split("/")[2]
        # the background's warnings (a panel it couldn't put in…) are printed with the page errors
        sw.on("console", lambda m: m.type in ("error", "warning") and errors.append(f"[background {m.type}] {m.text}"))
        page = ctx.new_page()
        page.on("console", lambda m: m.type in ("error", "warning") and errors.append(f"[{m.type}] {m.text}"))
        page.on("pageerror", lambda e: errors.append(f"[pageerror] {e}"))
        # a fake NBP for the whole run (never the real one): table A for 2 May 2024 (1-3 May are holidays,
        # 4 May a Saturday); any other window gets nothing
        nbp_calls = []
        def nbp(r):
            nbp_calls.append(r.request.url)
            day = "2024-05-02" if "2024-05-04" in r.request.url else r.request.url.split("/tables/a/")[1].split("/")[1]
            r.fulfill(status=200, content_type="application/json", body=json.dumps([{"table": "A", "effectiveDate": day, "rates": [{"code": "EUR", "mid": 4.3323}, {"code": "USD", "mid": 4.0474}]}]))
        page.route("https://api.nbp.pl/**", nbp)
        base = f"chrome-extension://{ext_id}/app/app.html"
        page.goto(base)
        page.wait_for_timeout(500)
        page.screenshot(path=str(out / "01-setup.png"))

        # sandbox folders in OPFS
        page.evaluate("""async ([name, bgg]) => {
            const root = await navigator.storage.getDirectory();
            await root.removeEntry('config', { recursive: true }).catch(() => {});
            const cfg = await root.getDirectoryHandle('config', { create: true });
            const tpl = (await import('../features/models/template.js')).defaultTemplate();
            tpl.sections = tpl.sections.filter((s) => !['forumIntro', 'links', 'plansUpdates', 'plansNew', 'forumOutro'].includes(s.id));
            delete tpl.forumTitlePattern; delete tpl.i18n;
            for (const s of tpl.sections) delete s.sites;
            const td = await cfg.getDirectoryHandle('templates', { create: true });
            const tw = await (await td.getFileHandle('v1.json', { create: true })).createWritable();
            await tw.write(JSON.stringify(tpl)); await tw.close();
            const models = await root.getDirectoryHandle('models', { create: true });
            await models.getDirectoryHandle(name, { create: true });
            const s = await import('../core/data/store.js');
            await s.kvSet('configDir', cfg);
            await s.kvSet('modelsRoot', models);
            // never let the extension open the real sites from a test
            const fh = await cfg.getFileHandle('settings.json', { create: true });
            const w = await fh.createWritable();
            await w.write(JSON.stringify({ publishUrls: { printables: 'about:blank', makerworld: 'about:blank', forum: 'about:blank' } }));
            await w.close();
            const ph = await cfg.getFileHandle('plans.json', { create: true });
            const pw = await ph.createWritable();
            await pw.write(JSON.stringify({ items: [
                { id: 'p1', kind: 'update', game: 'Nemesis', text: 'big update: both comics', i18n: { pl: { text: 'duża aktualizacja: oba komiksy' } } },
                { id: 'p2', kind: 'new', game: name, text: 'the posted game' },
            ] }));
            await pw.close();
            // fresh shared expansion lists each run (the profile is reused)
            const gh = await cfg.getFileHandle('games.json', { create: true });
            const gw = await gh.createWritable(); await gw.write('{}'); await gw.close();
            const bh = await cfg.getFileHandle('bgg.json', { create: true });
            const bw = await bh.createWritable(); await bw.write(JSON.stringify(bgg)); await bw.close();
            const inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true; inp.id = 'smoke-files';
            document.body.append(inp);
        }""", [folder.name, bgg_db(folder.name)])
        page.set_input_files("#smoke-files", [f[1] for f in files])
        page.evaluate("""async ([name, rels]) => {
            const root = await navigator.storage.getDirectory();
            let dir = await (await root.getDirectoryHandle('models')).getDirectoryHandle(name);
            const inp = document.getElementById('smoke-files');
            for (let i = 0; i < inp.files.length; i++) {
                const parts = rels[i].split('/');
                let d = dir;
                for (const seg of parts.slice(0, -1)) d = await d.getDirectoryHandle(seg, { create: true });
                const fh = await d.getFileHandle(parts[parts.length - 1], { create: true });
                const w = await fh.createWritable(); await w.write(inp.files[i]); await w.close();
            }
        }""", [folder.name, [f[0] for f in files]])

        page.goto(base + "#/")
        page.reload()
        page.wait_for_timeout(800)
        page.screenshot(path=str(out / "02-library-empty.png"))

        # new model
        page.goto(base + "#/model/new")
        page.wait_for_timeout(500)
        # game first: typing a later word suggests the BGG game, Enter picks it, the title is generated
        game = page.locator("g-model-basics .gamebox input").first
        game.fill(folder.name.split()[-1])
        page.wait_for_timeout(300)
        suggestions = page.locator(".suggest .sg").all_inner_texts()
        # pick with the mouse, moving over the rows first (hover used to rebuild the list and lose the click)
        page.locator(".suggest .sg").first.hover()
        page.mouse.move(5, 5)
        page.locator(".suggest .sg").first.hover()
        page.locator(".suggest .sg").first.click()
        page.wait_for_timeout(500)
        game_after_pick = page.locator("g-model-basics .gamebox input").first.input_value()
        auto_title = page.locator("g-model-basics input.gen").input_value()
        def tab(name):
            page.locator("g-model-rail .vtabs button", has_text=name).first.click()
            page.wait_for_timeout(250)

        def publish_to(site):
            """The model page's Publish menu: the site's entry (Publish to / Update on)."""
            page.locator("g-model-page .publish button.primary").click()
            page.locator("g-model-page .publish .menu button", has_text=site).first.click()

        # expansions (Basics): "+ Add" searches the picked game's expansions; picking one ticks it, then a description
        exps = page.locator("g-model-basics g-model-expansions").first
        exps.locator(".addm button.add").click()
        exps.locator(".menu input[type=text]").fill("exp")
        page.wait_for_timeout(300)
        exp_suggestions = exps.locator(".menu .it:not(.all)").all_inner_texts()
        exps.locator(".menu .it:not(.all)").first.click()
        page.wait_for_timeout(400)
        exps.locator(".ex g-tr-field input").last.fill("holders for the new buildings")
        page.wait_for_timeout(400)
        auto_title_exp = page.locator("g-model-basics input.gen").input_value()
        page.locator("label.switch", has_text="Custom title").click()
        page.wait_for_timeout(300)
        page.locator("g-model-basics input[placeholder^='e.g. Puerto Rico Special Edition Insert']").fill(f"{folder.name} Special Edition Insert / Organizer With A Rather Long Title")
        page.wait_for_timeout(400)
        # the folder matching the game is picked automatically (the sandbox models folder has it)
        tab("Files")
        page.wait_for_timeout(6000)  # scan + analysis
        auto_folder = page.locator("g-model-files select").first.input_value()
        if auto_folder != folder.name:
            page.locator("g-model-files select").first.select_option(folder.name)
            page.wait_for_timeout(6000)
        tab("Numbers")
        page.fill("input[placeholder='e.g. 663']", "663")
        page.wait_for_timeout(1500)
        # the sidebar's status line (<g-save-status>, core/data/autosave.js): the edit saved by itself
        save_line = deep_text(page.locator("g-save-status"))
        assert save_line.startswith("Saved "), f"status line after an edit: {save_line!r}"
        page.screenshot(path=str(out / "03-editor.png"), full_page=True)
        preview = page.inner_text(".pv")
        stats = page.locator("g-model-numbers input").evaluate_all("els => els.map(e => e.value)")
        (out / "preview.txt").write_text(preview, encoding="utf-8")

        # features + update + tags interactions
        # setting search: finds an item on another tab, switches there and highlights it
        find = page.locator(".find input")
        find.fill("sleeves")
        page.wait_for_timeout(300)
        find_results = page.locator(".suggest .sg").all_inner_texts()
        find.press("Enter")
        page.wait_for_timeout(150)
        find_tab = page.locator("g-model-rail .vtabs button.on").inner_text()
        find_flash = page.locator(".flash").count()
        tab("Description")
        page.click("text=Minor update (1.1)")
        page.wait_for_timeout(300)
        page.locator("g-model-preview .itabs button", has_text="MakerWorld").click()
        page.wait_for_timeout(400)
        page.screenshot(path=str(out / "04-preview-mw.png"))
        page.wait_for_timeout(1500)  # autosave
        saved = page.evaluate("""async () => {
            const root = await navigator.storage.getDirectory();
            const d = await (await root.getDirectoryHandle('config')).getDirectoryHandle('models');
            const out = [];
            for await (const [n, h] of d.entries()) out.push(JSON.parse(await (await h.getFile()).text()));
            return out;
        }""")
        (out / "saved-model.json").write_text(json.dumps(saved, indent=2), encoding="utf-8")

        # publish job: the extension opens about:blank (see settings above); the "site" is a stub page
        # served by Playwright in a tab the test opens itself (tabs opened by the extension aren't routed)
        with ctx.expect_page() as newp:
            publish_to("Printables")
        newp.value.close()
        site = ctx.new_page()
        site.route("**/*", lambda r: r.fulfill(status=200, body=STUB_SITE, content_type="text/html; charset=utf-8") if r.request.url.startswith("https://www.printables.com/") else (r.abort() if r.request.url.startswith("http") else r.continue_()))
        site.goto("https://www.printables.com/model/create")
        site.wait_for_timeout(3000)
        site.screenshot(path=str(out / "05-site-panel.png"))
        frame = next((f for f in site.frames if f.url.startswith("chrome-extension://")), None)
        panel_text = deep_text(frame.locator("body")) if frame else "NO PANEL FRAME"
        results = []
        again = []
        mw_results, mw_filled = [], {}
        if frame:
            for label in ["Name, summary, description", "Model files", "Photos (", "Tags (", "Category", "Model origin", "License"]:
                frame.locator(".step", has_text=label).locator("button").click()
                site.wait_for_timeout(2500 if label != "Photos (" else 9000)
            results = frame.locator(".res").all_inner_texts()
            # Fill all again: nothing may be added twice, nothing un-ticked
            frame.locator("button", has_text="Fill all").first.click()
            site.wait_for_timeout(9000)
            again = frame.locator(".res").all_inner_texts()
            site.screenshot(path=str(out / "06-site-filled.png"))
        filled = site.evaluate("() => ({ name: document.querySelector('input[placeholder=Name]').value, desc: document.querySelector('[contenteditable]').innerHTML.slice(0, 300), files: document.getElementById('models').files.length, chips: [...document.querySelectorAll('#chips span')].map(c => c.textContent), category: [document.getElementById('f-category-22').textContent, document.getElementById('f-sub')?.textContent], license: document.getElementById('f-license').textContent, openLists: document.querySelectorAll('.dd').length, original: document.getElementById('orig').checked, remix: document.getElementById('remix').checked, uploaded: window.uploaded })")
        site.close()

        # MakerWorld: STL to the STL field, covers + photos to their own fields, quick-search category
        with ctx.expect_page() as newp:
            publish_to("MakerWorld")
        newp.value.close()
        mw = ctx.new_page()
        mw.route("**/*", lambda r: r.fulfill(status=200, body=STUB_MW, content_type="text/html; charset=utf-8") if r.request.url.startswith("https://makerworld.com/") else (r.abort() if r.request.url.startswith("http") else r.continue_()))
        mw.goto("https://makerworld.com/en/my/models/publish")
        mw.wait_for_timeout(3000)
        mframe = next((f for f in mw.frames if f.url.startswith("chrome-extension://")), None)
        mw_results = []
        if mframe:
            # Fill all on both screens at once (they're on one stub page)
            for b in mframe.locator("button", has_text="Fill all").all():
                b.click()
            mw.wait_for_timeout(20000)
            mw_results = mframe.locator(".res").all_inner_texts()
            mw.screenshot(path=str(out / "06b-makerworld.png"))
        mw_filled = mw.evaluate("""() => ({
            tmf: [...(document.getElementById('tmf')?.files || [])].map(f => f.name),
            events: window.events,
            stl: document.getElementById('stl').files.length,
            stlNames: [...document.getElementById('stl').files].slice(0, 2).map(f => f.name),
            c43: [...document.getElementById('c43').files].map(f => f.name),
            c34: [...document.getElementById('c34').files].map(f => f.name),
            real: window.realOrder,
            category: document.getElementById('chosen').textContent,
        })""")
        mw.close()

        # ---- forum: add the forum sections to the old template (a new version), upgrade the model ----
        model_url = page.url
        page.goto(base + "#/templates/model")
        page.wait_for_timeout(600)
        page.locator("g-template-page .addsec button.primary").click()
        page.locator("g-template-page .addsec .menu button", has_text="Forum sections").click()
        page.wait_for_timeout(300)
        page.wait_for_timeout(2500)  # autosave
        tpl_saved = page.locator("#toast").inner_text()
        page.goto(model_url)
        page.wait_for_timeout(1500)
        page.locator("g-model-page .upg").click()
        page.wait_for_timeout(800)

        # ---- forum: links in Basics, validation in Polish, a template text translated inline ----
        tab("Basics")
        page.fill("input[placeholder^='Printables model URL']", "https://www.printables.com/model/1898654-puerto-rico")
        page.fill("input[placeholder^='MakerWorld model URL']", "https://makerworld.com/en/models/3530508-puerto-rico")
        page.keyboard.press("Tab")
        page.wait_for_timeout(300)
        pages_before = len(ctx.pages)
        publish_to("Forum")
        page.wait_for_timeout(800)
        forum_check = {
            "opened": len(ctx.pages) > pages_before,
            "lang": page.locator("g-model-page .langs .seg button.on").inner_text(),
            "langbar": page.locator(".langbar").count(),
            "issues": page.locator(".warnbox.error li").all_inner_texts()[:8],
            "issueCount": page.locator(".warnbox.error li").count(),
            "invalid": page.locator(".invalid").count(),
            "tab": page.locator("g-model-rail .vtabs button.on").inner_text(),
            "toast": page.locator("#toast").inner_text(),
        }
        page.screenshot(path=str(out / "06c-forum-check.png"), full_page=True)
        # translate the Supports heading for the template, right from the model
        tab("Description")
        forum_check["previewTab"] = page.locator("g-model-preview .itabs button.on").inner_text()
        page.locator(".ttr input[data-fkey='heading:supports']").fill("Wspiera:")
        page.wait_for_timeout(1500)
        forum_check["templateHeadingPl"] = page.evaluate("""async () => {
            const root = await navigator.storage.getDirectory();
            const d = await (await (await root.getDirectoryHandle('config')).getDirectoryHandle('templates')).getDirectoryHandle('model');
            const out = [];
            for await (const [n, h] of d.entries()) out.push(JSON.parse(await (await h.getFile()).text()));
            return out.map(t => t.sections.find(s => s.id === 'supports')?.i18n?.pl?.heading);
        }""")
        forum_check["previewHasPl"] = "Wspiera:" in page.inner_text(".pv")
        forum_check["templateSaved"] = tpl_saved
        forum_check["issuesAfter"] = page.locator(".warnbox.error li").count()
        model_url = page.url

        # plans page: a new insert with a game from the collection, ALL IN; its line as the forum lists it; the
        # update plan of a game with no model can't Update model
        page.goto(base + "#/plans")
        page.wait_for_timeout(500)
        page.locator("g-plans-page .ftabs button", has_text="New inserts").click()
        page.locator("g-plans-page .toolbar button", has_text="+ Plan").click()
        page.wait_for_timeout(300)
        prow = page.locator("g-plan-row").last
        prow.locator("g-suggest-field input").fill("Ricochet")
        page.wait_for_timeout(300)
        page.locator(".suggest .sg").first.click()
        page.wait_for_timeout(300)
        prow.locator("g-tr-field textarea").fill("maybe one day")
        prow.locator("g-model-expansions").first.locator(".lab > .r > g-switch-toggle label.switch").click()  # ALL IN (the closed menu has a switch too)
        page.wait_for_timeout(1200)
        plans_ui = {"newRows": page.locator("g-plan-row").count(), "forumLine": deep_text(prow.locator(".fp li.me")), "badges": deep_text(prow.locator(".pmeta"))}
        page.screenshot(path=str(out / "06d-plans.png"), full_page=True)
        page.locator("g-plans-page .ftabs button", has_text="Updates").click()
        page.wait_for_timeout(300)
        page.locator("g-plan-row[data-id='p1'] .phead").click()
        page.wait_for_timeout(300)
        plans_ui["updateDisabled"] = page.locator("g-plan-row[data-id='p1'] .pfoot button.primary").is_disabled()
        plans_ui["noModel"] = deep_text(page.locator("g-plan-row[data-id='p1'] .pfoot"))
        plans_saved = page.evaluate("""async () => {
            const root = await navigator.storage.getDirectory();
            const f = await (await root.getDirectoryHandle('config')).getFileHandle('plans.json');
            return JSON.parse(await (await f.getFile()).text()).items.map(p => [p.kind, p.game, p.text, p.i18n?.pl?.text, !!p.allIn]);
        }""")

        # forum in English (Settings), so this model is complete: publish fills the stub reply form
        page.goto(base + "#/settings/languages")
        page.wait_for_timeout(400)
        page.locator("g-settings-languages label.fld[data-site='forum'] select").select_option("en")
        page.wait_for_timeout(500)
        page.goto(model_url)
        page.wait_for_timeout(1500)
        with ctx.expect_page() as newp:
            publish_to("Forum")
        newp.value.close()
        fo = ctx.new_page()
        fo.route("**/*", lambda r: r.fulfill(status=200, body=STUB_FORUM, content_type="text/html; charset=utf-8") if r.request.url.startswith("https://www.gry-planszowe.pl/") else (r.abort() if r.request.url.startswith("http") else r.continue_()))
        fo.goto("https://www.gry-planszowe.pl/posting.php?mode=reply&t=78713")
        fo.wait_for_timeout(3000)
        fframe = next((f for f in fo.frames if f.url.startswith("chrome-extension://")), None)
        forum_results = []
        if fframe:
            fframe.locator("button", has_text="Fill all").first.click()
            fo.wait_for_timeout(2500)
            fframe.locator("button", has_text="Fill all").first.click()
            fo.wait_for_timeout(2500)
            forum_results = fframe.locator(".res").all_inner_texts()
            fo.screenshot(path=str(out / "06e-forum.png"))
        forum_filled = fo.evaluate("() => ({ subject: document.getElementById('subject').value, message: document.getElementById('message').value, submitted: !!window.submitted })")
        fo.close()
        (out / "forum-post.txt").write_text(forum_filled["message"], encoding="utf-8")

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
        on_model_page = {"launcher": pr2.locator("button[title=MyGrail]").count(), "panel": len([f for f in pr2.frames if f.url.startswith("chrome-extension://")])}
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
        pr2.close()

        # ---- Sync without a BGG token: the CSV question, skip, the report ----
        page.goto(base + "#/")
        page.wait_for_timeout(800)
        page.click("#sync")
        page.wait_for_timeout(800)
        sync_ask = page.locator(".modal").last.inner_text()
        page.locator(".modal").last.locator("button", has_text="Skip games").click()
        page.wait_for_timeout(2500)
        sync_report = page.locator(".modal").inner_text()
        page.screenshot(path=str(out / "06g-sync.png"))
        page.locator(".modal button", has_text="Close").click()
        page.wait_for_timeout(500)

        # ---- Games: prices come from orders: "+ add to an order…" opens the order editor (the capture panel in the app) ----
        page.goto(base + "#/games")
        page.wait_for_timeout(800)

        def open_game(i=0):
            """Open the i-th game's row (the table's rows open to inner tabs) unless a game is open already."""
            if page.locator(".gopen").count() == 0:
                page.locator(".gtable .grow-row:not(.ghead)").nth(i).locator(".tog").click()
                page.wait_for_timeout(400)

        def inner(tab):
            """Switch the open game to one of its inner tabs (Bought, Materials, Insert, Names, Total)."""
            page.locator(".gopen .itabs button", has_text=tab).first.click()
            page.wait_for_timeout(300)

        def bought_rows():
            open_game()
            inner("Bought")
            return page.locator(".gopen .ptable tr:has(td)")

        def order_for(row_index, price, currency=None, date="", url="", discount=None):
            """A new order with this Bought tab row's item, typed in place on the Orders page; back on the Games page after saving."""
            bought_rows().nth(row_index).locator("a", has_text="add to an order").click()
            ed = page.locator(".newcard")
            ed.locator(".nums").first.wait_for(timeout=10000)
            if currency:
                ed.locator(".rh-r select").first.select_option(currency)
                page.wait_for_timeout(300)
            if date:
                ed.locator(".rh-r input[type=date]").fill(date)
            if url:
                ed.locator(".rh-wide input[type=url]").fill(url)
            if discount is not None:
                ed.locator(".rl", has_text="Order discount").locator("input").fill(str(discount))
            ed.locator(".nums label.f", has_text="Unit price").locator("input").fill(str(price))
            page.wait_for_timeout(300)
            shot = out / f"09a-order-editor-{row_index}.png"
            page.screenshot(path=str(shot))
            ed.locator(".savebar button.save").click()
            page.wait_for_selector("g-order-new", state="detached", timeout=10000)
            page.wait_for_timeout(600)
            page.goto(base + "#/games")
            page.wait_for_timeout(800)

        # a fake NBP (never the real one): table A for 2 May 2024 (1-3 May holidays, 4 May a Saturday)
        order_for(0, 199)
        # 10 EUR with a 1 EUR discount = 9 EUR (shipping is the order's, on the Orders page)
        order_for(1, 10, currency="EUR", date="2024-05-04", url="https://shop.example/order/123", discount=1)
        page.wait_for_timeout(1500)
        converted_line = deep_text(bought_rows().nth(1).locator(".conv"))
        # sleeves for the game: 120 Standard CCG (8,95 zł / 100) = 10,74 zł; the insert from the model
        open_game()
        inner("Materials")
        first = page.locator(".gopen")
        first.locator(".materials button", has_text="+ sleeves").first.click()
        page.wait_for_timeout(300)
        first.locator(".materials select").first.select_option("sloyca-63.5x88")
        page.wait_for_timeout(300)
        first.locator(".materials input.cnt").first.fill("120")
        first.locator(".materials input.cnt").first.press("Tab")
        page.wait_for_timeout(600)
        # the Bought column's filter (the old Missing one): no purchase date -> Puerto Rico (199 zł, no date)
        page.locator(".ghead .th", has_text="Bought").locator("button.fn").click()
        page.locator(".colmenu label", has_text="Without date").click()
        page.wait_for_timeout(400)
        missing_rows = [deep_text(r.locator(".gname")) for r in page.locator(".gtable .grow-row:not(.ghead)").all()]
        missing_badges = page.locator(".gtable .badge.warn").all_inner_texts()
        page.locator(".fchip").first.click()
        page.wait_for_timeout(400)
        row_total = lambda: page.locator(".gtable .grow-row:not(.ghead) .gtotal").first.inner_text()
        materials_line = deep_text(page.locator(".gopen .materials"))
        materials_total = row_total()
        page.locator(".viewbtn").click()
        page.locator(".viewmenu label.switch", has_text="Sleeves").click()
        page.wait_for_timeout(500)
        materials_off = {"total": row_total(), "sleeveRows": page.locator(".materials .slrow select").count()}
        page.locator(".viewmenu label.switch", has_text="Sleeves").click()
        page.wait_for_timeout(500)
        page.locator("h1", has_text="Games").click()
        # <g-popup>: a click outside closed the View menu; Escape closes a column's menu
        page.wait_for_timeout(200)
        assert not page.locator(".viewmenu").is_visible(), "View menu still open after a click outside"
        page.locator(".ghead .th", has_text="Bought").locator("button.fn").click()
        page.wait_for_timeout(200)
        assert page.locator(".colmenu").count() == 1, "column menu didn't open"
        page.keyboard.press("Escape")
        page.wait_for_timeout(200)
        assert page.locator(".colmenu").count() == 0, "Escape didn't close the column menu"
        # the game's Polish name: edit it in the Names tab (saved to games.json)
        inner("Names")
        page.locator(".gnames button", has_text="✎").first.click()
        page.locator(".gnames input").fill("Puerto Rico (edycja PL)")
        page.locator(".gnames input").press("Enter")
        page.wait_for_timeout(800)
        game_names = deep_text(page.locator(".gnames").first)
        # an upgrade with its Polish name
        inner("Bought")
        page.locator(".addextra input[placeholder^='Name, e.g.']").first.fill("Metal coins")
        page.locator(".addextra input.lname").first.fill("Metalowe monety")
        page.locator(".addextra button", has_text="Add").first.click()
        page.wait_for_timeout(1000)
        extra_row = deep_text(page.locator(".gopen .ptable tr", has_text="Metal coins").first)
        extras_saved = page.evaluate("""async () => {
            const root = await navigator.storage.getDirectory();
            const f = await (await root.getDirectoryHandle('config')).getFileHandle('bgg.json');
            return Object.values(JSON.parse(await (await f.getFile()).text()).extras || {}).map(x => [x.name, x.kind, x.names]);
        }""")
        games_json_names = page.evaluate("""async () => {
            const root = await navigator.storage.getDirectory();
            const f = await (await root.getDirectoryHandle('config')).getFileHandle('games.json');
            return Object.fromEntries(Object.entries(JSON.parse(await (await f.getFile()).text())).filter(([, g]) => g.names).map(([k, g]) => [k, g.names]));
        }""")
        game_total = row_total()
        games_tiles = page.locator(".stat-tiles").inner_text()
        games_tabs = page.locator(".ftabs").inner_text()
        page.locator(".ftabs button", has_text="Preordered").click()
        page.wait_for_timeout(400)
        # link the loose expansion to a game by hand (search): open its row, its Bought tab has the link
        page.locator(".gtable .grow-row[data-key^='l:'] .tog").first.click()
        page.wait_for_timeout(400)
        page.locator(".linkline button", has_text="game").first.click()
        page.locator(".linkline .suggest-wrap input").type("Puerto")
        page.wait_for_timeout(400)
        page.locator(".linkline .suggest").screenshot(path=str(out / "09b-link-suggest.png"))
        page.locator(".linkline .suggest .sg").first.click()
        page.wait_for_timeout(800)
        linked = page.evaluate("""async () => {
            const root = await navigator.storage.getDirectory();
            const f = await (await root.getDirectoryHandle('config')).getFileHandle('bgg.json');
            return JSON.parse(await (await f.getFile()).text()).items['6'].myBaseId;
        }""")
        preordered_tab = {"tiles": " | ".join(page.locator(".stat-tiles").inner_text().splitlines()), "list": deep_text(page.locator(".glist"))[:240]}
        page.locator(".ftabs button", has_text="Wishlist").click()
        page.wait_for_timeout(400)
        wishlist_tab = {"rows": deep_text(page.locator(".glist"))[:200], "priceInputs": page.locator(".glist .price input").count(), "tilesShown": page.locator(".stat-tiles").is_visible()}
        page.locator(".ftabs button", has_text="Want to sell").click()
        page.wait_for_timeout(400)
        sell_tab = {"rows": deep_text(page.locator(".glist"))[:300], "priceInputs": page.locator(".glist .price input").count(), "tiles": page.locator(".stat-tiles").inner_text()}
        page.locator(".ftabs button", has_text="Owned").first.click()
        page.wait_for_timeout(400)
        page.screenshot(path=str(out / "09-games.png"), full_page=True)

        # ---- order capture on a shop page: the panel reads the order, the app applies the purchases ----
        shop = ctx.new_page()
        shop.route("**/*", lambda r: r.fulfill(status=200, body=STUB_SHOP, content_type="text/html; charset=utf-8") if r.request.url.startswith("https://www.printables.com/") else (r.abort() if r.request.url.startswith("http") else r.continue_()))
        shop.goto("https://www.printables.com/shop-order-test")
        shop.wait_for_timeout(1500)
        # what the right-click menu / shortcut does (automation can't click Chrome's menu)
        sw.evaluate("""async () => {
            const [t] = await chrome.tabs.query({ url: 'https://www.printables.com/shop-order-test' });
            await chrome.scripting.executeScript({ target: { tabId: t.id }, files: ['core/page/panel-frame.js', 'core/page/picker.js', 'features/orders/page/snapshot.js', 'features/orders/page/shop.js'] });
        }""")
        shop.wait_for_timeout(2500)
        sframe = next((f for f in shop.frames if "capture.html" in f.url), None)
        capture = {"panel": bool(sframe)}
        if sframe:
            # the order as a receipt: a row per line; clicking one opens it under the row
            lines = sframe.locator(".rows .row")
            capture["lines"] = lines.count()
            capture["choices"], capture["names"] = [], []
            for i in range(lines.count()):
                sframe.locator(".rows .row").nth(i).click()
                shop.wait_for_timeout(150)
                le = sframe.locator(".rows .lopen").nth(i)
                capture["choices"].append(deep_text(le.locator("g-item-picker .field")))
                # the name field only while it's nothing of yours; else the page's words under the head
                capture["names"].append((le.locator(".lname").input_value() if le.locator(".lname").count() else deep_text(le.locator(".onpage"))))
            capture["date"] = sframe.locator(".rh-r input[type=date]").input_value()
            capture["total"] = deep_text(sframe.locator("g-receipt-totals .rl", has_text="Total paid").locator(".v"))
            print("CAPTURE", json.dumps(capture), ascii(deep_text(sframe.locator("g-capture-panel"))[:600]), flush=True)
            # the sleeves: a universal upgrade, named in the line's own name field
            le = sframe.locator(".rows .lopen").nth(2)
            # "Saves as": one search – nothing until you type, then at most three games and "＋ New universal upgrade"
            le.locator("g-item-picker .field").click()
            shop.wait_for_timeout(150)
            capture["pickerEmpty"] = le.locator("g-item-picker .grp").count()
            le.locator("g-item-picker input").type("p")
            shop.wait_for_timeout(200)
            capture["pickerGroups"] = le.locator("g-item-picker .grp").count()
            assert capture["pickerEmpty"] == 0 and 1 <= capture["pickerGroups"] <= 3, f"Saves as search: {capture['pickerEmpty']} groups before typing, {capture['pickerGroups']} after"
            le.locator("g-item-picker button", has_text="New universal upgrade").click()
            shop.wait_for_timeout(200)
            le.locator(".lname").fill("Sleeves 63.5x88")
            # an extra line: its name in Polish (the kind + text line)
            le.locator(".head .ib", has_text="⑂").click()
            shop.wait_for_timeout(150)
            capture["extraKinds"] = le.locator(".xline select").first.evaluate("s => [...s.options].map(o => o.text)")
            le.locator(".xline select").first.select_option("name:pl")
            shop.wait_for_timeout(150)
            le.locator(".xline input[type=text]").first.fill("Koszulki 63.5x88")
            shop.wait_for_timeout(300)
            capture["calc"] = deep_texts(sframe.locator(".rl.total"))
            capture["sum"] = deep_text(sframe.locator("g-receipt-totals"))
            shop.screenshot(path=str(out / "06h-capture.png"))
            # resize from the corner grip: remembered in the extension's storage; ↺ resets it
            fr = shop.locator("iframe").last.bounding_box()
            capture["defaultSize"] = [round(fr["width"]), round(fr["height"])]
            shop.mouse.move(fr["x"] + fr["width"] - 5, fr["y"] + fr["height"] - 5)
            shop.mouse.down()
            shop.mouse.move(fr["x"] + fr["width"] - 305, fr["y"] + fr["height"] - 105, steps=5)
            shop.mouse.up()
            shop.wait_for_timeout(400)
            fr2 = shop.locator("iframe").last.bounding_box()
            capture["resized"] = [round(fr2["width"]), round(fr2["height"])]
            capture["savedRect"] = sw.evaluate("async () => (await chrome.storage.local.get('shopPanelRect')).shopPanelRect")
            capture["receiptWidth"] = sframe.locator(".rcpt").evaluate("e => Math.round(e.getBoundingClientRect().width)")
            # the bottom-left grip: the right edge stays, the left edge follows
            shop.mouse.move(fr2["x"] + 10, fr2["y"] + fr2["height"] - 10)
            shop.mouse.down()
            shop.mouse.move(fr2["x"] - 90, fr2["y"] + fr2["height"] - 10, steps=5)
            shop.mouse.up()
            shop.wait_for_timeout(400)
            fr4 = shop.locator("iframe").last.bounding_box()
            capture["leftResized"] = [round(fr4["width"] - fr2["width"]), round(fr4["x"] + fr4["width"] - fr2["x"] - fr2["width"])]
            # captured again: the same script reopens it at the remembered size
            capture["grips"] = shop.locator("div[data-mg-grip]").count()
            shop.screenshot(path=str(out / "06h2-capture-resized.png"))
            # ↺ Reset is in the header's ⋯ menu
            sframe.locator("g-capture-tools .mb button[slot=trigger]").click()
            sframe.locator("g-capture-tools .menu button", has_text="Reset").click()
            shop.wait_for_timeout(400)
            fr3 = shop.locator("iframe").last.bounding_box()
            capture["afterReset"] = [round(fr3["width"]), round(fr3["height"]), sw.evaluate("async () => !!(await chrome.storage.local.get('shopPanelRect')).shopPanelRect")]
            # the app tab on the Games page, its page element marked: the order the panel saves shows in place
            page.goto(base + "#/games")
            page.wait_for_timeout(800)
            page.evaluate("document.querySelector('#view > g-games-page').__kept = true")
            sframe.locator(".savebar button.save").click()
            shop.wait_for_timeout(2000)
            capture["status"] = deep_text(sframe.locator(".savebar .status"))
            page.wait_for_timeout(800)
            kept = page.evaluate("!!document.querySelector('#view > g-games-page')?.__kept")
            assert kept, "the Games page was drawn anew after the panel's save (should refresh in place)"
            # the save left a practice page (teaching) in the config folder's training/<host>/, without personal details
            shop.wait_for_timeout(800)
            capture["practice"] = page.evaluate("""async () => {
                const root = await navigator.storage.getDirectory();
                const cfg = await root.getDirectoryHandle('config');
                const out = [];
                try {
                    const tr = await cfg.getDirectoryHandle('training');
                    for await (const [host, d] of tr.entries())
                        for await (const [name, f] of d.entries()) {
                            const p = JSON.parse(await (await f.getFile()).text());
                            out.push({ host, name, kept: p.saved.lines.filter((l) => l.keep).length, lines: p.lines.length });
                        }
                } catch (e) { out.push(String(e)); }
                return out;
            }""")
        shop.close()
        page.wait_for_timeout(1500)
        capture["applied"] = page.evaluate("""async () => {
            const root = await navigator.storage.getDirectory();
            const cfg = await root.getDirectoryHandle('config');
            const read = async (name) => JSON.parse(await (await (await cfg.getFileHandle(name)).getFile()).text());
            const db = await read('bgg.json');
            // orders live in orders.json (bgg.json keeps none)
            const orders = await read('orders.json');
            return { exp: db.items['2'].paid, extras: Object.values(db.extras).map(x => [x.name, x.kind, x.baseId, x.paid && x.paid.price, x.names]), orders: Object.values(orders).map(o => [o.shop, o.shipping, o.items.length, o.total]), ordersInBgg: !!db.orders };
        }""")

        # ---- the same order captured again: recognised, its saved items preselected ----
        shop = ctx.new_page()
        shop.route("**/*", lambda r: r.fulfill(status=200, body=STUB_SHOP, content_type="text/html; charset=utf-8") if r.request.url.startswith("https://www.printables.com/") else (r.abort() if r.request.url.startswith("http") else r.continue_()))
        shop.goto("https://www.printables.com/shop-order-test")
        shop.wait_for_timeout(1500)
        sw.evaluate("""async () => {
            const [t] = await chrome.tabs.query({ url: 'https://www.printables.com/shop-order-test' });
            await chrome.scripting.executeScript({ target: { tabId: t.id }, files: ['core/page/panel-frame.js', 'core/page/picker.js', 'features/orders/page/snapshot.js', 'features/orders/page/shop.js'] });
        }""")
        shop.wait_for_timeout(2500)
        kframe = next((f for f in shop.frames if "capture.html" in f.url), None)
        if kframe:
            capture["again"] = {"known": deep_text(kframe.locator(".rh-note")) if kframe.locator(".rh-note").count() else None, "list": [x.replace(chr(10), " / ") for x in deep_texts(kframe.locator(".rows .row"))]}
            # "Why?" (the panel's header): the reader's trace, grouped by stage
            kframe.locator("g-capture-tools .mb button[slot=trigger]").click()
            kframe.locator("g-capture-tools .menu button", has_text="Why?").click()
            kframe.wait_for_timeout(200)
            capture["why"] = deep_text(kframe.locator(".why"))[:600] if kframe.locator(".why").count() else None
        shop.close()

        # ---- a bundle: its products become its contents (matched, or new upgrades) ----
        shop = ctx.new_page()
        shop.route("**/*", lambda r: r.fulfill(status=200, body=STUB_BUNDLE, content_type="text/html; charset=utf-8") if r.request.url.startswith("https://www.printables.com/") else (r.abort() if r.request.url.startswith("http") else r.continue_()))
        shop.goto("https://www.printables.com/shop-bundle-test")
        shop.wait_for_timeout(1500)
        sw.evaluate("""async () => {
            const [t] = await chrome.tabs.query({ url: 'https://www.printables.com/shop-bundle-test' });
            await chrome.scripting.executeScript({ target: { tabId: t.id }, files: ['core/page/panel-frame.js', 'core/page/picker.js', 'features/orders/page/snapshot.js', 'features/orders/page/shop.js'] });
        }""")
        shop.wait_for_timeout(2500)
        bframe = next((f for f in shop.frames if "capture.html" in f.url), None)
        bundle = {"panel": bool(bframe)}
        if bframe:
            bl = bframe.locator(".rows .row")
            bundle["lines"] = bl.count()
            bl.first.click()
            shop.wait_for_timeout(200)
            le = bframe.locator(".rows .lopen").first
            # a bundle line: its name (no "Saves as", no game: its items say it), its items as a tree under its price
            bundle["choice"] = le.locator(".lname").input_value()
            bundle["contents"] = [deep_text(r.locator(".trow .tn")) for r in bframe.locator(".titem").all()]
            bundle["variants"] = [r.locator(".xline input[type=text]").first.input_value() if r.locator(".xline").count() else "" for r in bframe.locator(".titem").all()]
            n_items = len(bundle["contents"])
            # a line dragged onto the bundle's drop zone becomes one of its items; ↥ takes it out, its price back
            n_rows = bframe.locator(".rows .row").count()
            bframe.locator(".rows .row", has_text="Sleeve Pack").drag_to(le.locator(".drop"))
            shop.wait_for_timeout(300)
            bundle["dragged"] = [bframe.locator(".titem").count() - n_items, n_rows - bframe.locator(".rows .row").count()]
            bframe.locator(".titem").last.locator(".acts button", has_text="↥").click()
            shop.wait_for_timeout(300)
            out_le = bframe.locator(".rows .lopen").nth(1)
            bundle["takenOut"] = [bframe.locator(".titem").count() - n_items, out_le.locator(".nums input[type=number]").nth(1).input_value()]
            assert bundle["dragged"] == [1, 1] and bundle["takenOut"] == [0, "5"], f"drag into a bundle / take out: {bundle['dragged']} {bundle['takenOut']}"
            # ⋯ Mixed currencies: a currency select per line, for the discount and the shipping; off again
            bframe.locator("g-capture-tools .mb button[slot=trigger]").click()
            bframe.locator("g-capture-tools .menu button", has_text="Mixed currencies").click()
            shop.wait_for_timeout(200)
            bundle["mixed"] = bframe.locator("select.cur").count()
            assert bundle["mixed"] >= 3, f"mixed currencies: {bundle['mixed']} currency selects"
            bframe.locator("g-capture-tools .mb button[slot=trigger]").click()
            bframe.locator("g-capture-tools .menu button", has_text="Mixed currencies").click()
            shop.wait_for_timeout(200)
            shop.screenshot(path=str(out / "06i-bundle.png"))
            shop.emulate_media(color_scheme="dark")
            shop.wait_for_timeout(300)
            shop.screenshot(path=str(out / "06j-bundle-dark.png"))
            shop.emulate_media(color_scheme="light")
            bframe.locator(".savebar button.save").click()
            shop.wait_for_timeout(2000)
        shop.close()
        page.wait_for_timeout(1500)
        bundle["applied"] = page.evaluate("""async () => {
            const root = await navigator.storage.getDirectory();
            const f = await (await root.getDirectoryHandle('config')).getFileHandle('bgg.json');
            const db = JSON.parse(await (await f.getFile()).text());
            return Object.values(db.bundles || {}).map(b => ({ name: b.name, baseId: b.baseId, paid: b.paid && [b.paid.price, b.paid.currency, b.paid.shipping], items: b.items.map(m => m.kind === 'bgg' ? db.items[m.id].name : db.extras[m.id].name + ' (' + db.extras[m.id].kind + ')') }));
        }""")
        capture["bundle"] = bundle
        page.goto(base + "#/games")
        page.wait_for_timeout(1000)
        bought_rows()
        box = page.locator(".gopen .ptable")
        bundle["block"] = {
            "bundle": [first_line(t) for t in deep_texts(box.locator("tr.bundle"))],
            "rows": [first_line(t) for t in deep_texts(box.locator("tr.inb"))],
            "table": deep_text(box)[:400],
        }
        page.locator(".gopen").screenshot(path=str(out / "09c-bundle-block.png"))
        page.goto(base + "#/orders")
        page.wait_for_timeout(800)
        page.locator(".order .ohead").first.click()
        page.wait_for_timeout(300)
        capture["ordersPage"] = deep_text(page.locator(".olist"))[:600]
        capture["ordersTiles"] = deep_text(page.locator("g-orders-page g-stat-tiles"))[:300]
        page.screenshot(path=str(out / "09d-orders.png"), full_page=True)
        # the order read (its receipt), then ✎: the same receipt editable in place; left without saving
        page.locator(".order .oacts button", has_text="✎").first.click()
        page.locator(".order.editing .rows .row").first.wait_for(timeout=10000)
        capture["orderEdit"] = {
            "lines": deep_text(page.locator(".order.editing .rows"))[:300],
            "link": page.locator(".order.editing .rh-wide input[type=url]").input_value(),
            "title": deep_text(page.locator(".order.editing .editbar")),
        }
        page.screenshot(path=str(out / "09e-order-edit.png"))
        page.locator(".order.editing .savebar button", has_text="Cancel").click()
        page.wait_for_selector(".order.editing", state="detached", timeout=5000)
        # + New order with text pasted from a PDF invoice: the reader fills the lines; left without saving
        page.locator(".toolbar button", has_text="New order").click()
        page.locator(".newcard .nhead button", has_text="Paste text").click()
        page.locator(".pastebox textarea").fill(
            "Faktura VAT nr FV/1/2026\nData sprzedaży: 11.03.2026\n1 Puerto Rico 1 szt. 122,99 zł 122,99 zł\nDostawa 14,99 zł\nRazem do zapłaty: 137,98 zł"
        )
        page.screenshot(path=str(out / "09f0-paste-dialog.png"))
        page.locator(".pastebox button", has_text="Read").click()
        page.locator(".newcard .rows .row").first.wait_for(timeout=10000)
        capture["orderPasted"] = {
            "lines": deep_text(page.locator(".newcard .rows"))[:300],
            "date": page.locator(".newcard .rh-r input[type=date]").input_value(),
            "sum": deep_text(page.locator(".newcard g-receipt-totals"))[:200],
        }
        page.screenshot(path=str(out / "09f-order-pasted.png"))
        page.locator(".newcard .savebar button", has_text="Cancel").click()
        page.wait_for_selector("g-order-new", state="detached", timeout=5000)

        # ---- a site profile: pick where the site shows each value, then the order is read with it ----
        shop = ctx.new_page()
        shop.route("**/*", lambda r: r.fulfill(status=200, body=STUB_PROFILE, content_type="text/html; charset=utf-8") if r.request.url.startswith("https://www.printables.com/") else (r.abort() if r.request.url.startswith("http") else r.continue_()))
        shop.goto("https://www.printables.com/shop-profile-test")
        shop.wait_for_timeout(1500)
        # a remembered size and place (the panel opens there): narrower, so the page's values can be clicked
        sw.evaluate("async () => chrome.storage.local.set({ shopPanelRect: { left: 560, top: 20, width: 900, height: 860 } })")
        sw.evaluate("""async () => {
            const [t] = await chrome.tabs.query({ url: 'https://www.printables.com/shop-profile-test' });
            await chrome.scripting.executeScript({ target: { tabId: t.id }, files: ['core/page/panel-frame.js', 'core/page/picker.js', 'features/orders/page/snapshot.js', 'features/orders/page/shop.js'] });
        }""")
        shop.wait_for_timeout(2500)
        pframe = next((f for f in shop.frames if "capture.html" in f.url), None)
        prof = {"panel": bool(pframe)}
        if pframe:
            prof["before"] = deep_text(pframe.locator("g-capture-tools"))
            pframe.locator("g-capture-tools .mb button[slot=trigger]").click()
            pframe.locator("g-capture-tools .menu button").nth(2).click()  # the site profile
            shop.wait_for_timeout(300)

            def teach(row, target):
                pframe.locator(".prow", has_text=row).first.locator(".pk").click()
                shop.wait_for_timeout(200)
                shop.locator(target).first.click()
                shop.wait_for_timeout(300)

            teach("Product name", ".item .t")
            teach("Unit price", ".item .p")
            teach("Another product", ".item:nth-of-type(2) .t")
            teach("Total paid", ".total")
            teach("Shipping", ".ship")
            prof["rows"] = [t.replace("\n", " ") for t in pframe.locator(".prow").all_inner_texts()]
            # the layout is tested again after every pick
            shop.wait_for_timeout(500)
            prof["test"] = pframe.locator(".ptest").inner_text()
            shop.screenshot(path=str(out / "06k-profile-editor.png"))
            pframe.locator(".foot button", has_text="Save profile").click()
            shop.wait_for_timeout(1200)
            pl = pframe.locator(".rows .row")
            prof["after"] = deep_text(pframe.locator("g-capture-tools"))
            prof["lines"] = []
            for i in range(pl.count()):
                pframe.locator(".rows .row").nth(i).click()
                shop.wait_for_timeout(150)
                le = pframe.locator(".rows .lopen").nth(i)
                nums = le.locator(".nums input[type=number]")
                prof["lines"].append([(le.locator(".lname").input_value() if le.locator(".lname").count() else deep_text(le.locator(".onpage"))), nums.nth(0).input_value(), nums.nth(1).input_value()])
            prof["shipping"] = pframe.locator("g-receipt-totals .rl", has_text="Shipping").locator("input[type=number]").input_value()
            prof["total"] = deep_text(pframe.locator("g-receipt-totals .rl", has_text="Total paid").locator(".v"))
            prof["check"] = deep_text(pframe.locator("g-receipt-totals"))
            # a variant: ⑂ adds the field, × removes it
            le = pframe.locator(".rows .lopen").first
            le.locator(".head .ib", has_text="⑂").click()
            shop.wait_for_timeout(200)
            prof["variantField"] = le.locator(".xline input[type=text]").count()
            le.locator(".xline .x").click()
            shop.wait_for_timeout(200)
            prof["variantGone"] = le.locator(".xline").count() == 0
            shop.screenshot(path=str(out / "06l-profile-read.png"))
        shop.close()
        page.wait_for_timeout(1500)
        prof["file"] = page.evaluate("""async () => {
            const root = await navigator.storage.getDirectory();
            try {
              const f = await (await root.getDirectoryHandle('config')).getFileHandle('shops.json');
              const p = JSON.parse(await (await f.getFile()).text());
              return Object.fromEntries(Object.entries(p).map(([h, x]) => [h, { layouts: x.layouts.length, item: Object.keys(x.layouts[0].item).filter(k => !k.endsWith('Sample')), fields: Object.keys(x.layouts[0].fields) }]));
            } catch (e) { return String(e); }
        }""")
        capture["profile"] = prof
        print("PROFILE", json.dumps(prof), flush=True)

        page.goto(base + "#/")
        page.wait_for_timeout(1200)
        page.locator("select").nth(0).select_option("published")
        page.wait_for_timeout(300)
        library = deep_text(page.locator(".mgrid"))[:500]
        page.screenshot(path=str(out / "07-library.png"))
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

        # ---- Templates: the landing page's two tiles; the sell template, its preview per portal; Settings › Portals ----
        page.goto(base + "#/templates")
        page.wait_for_selector("g-templates-page .tile", timeout=10000)
        assert page.locator("g-templates-page .tile").count() == 3, "the Templates page should have three tiles"
        # the model templates seeded as templates/v1.json were moved to templates/model/
        tpl_files = page.evaluate("""async () => {
            const t = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('config')).getDirectoryHandle('templates');
            const out = [];
            for await (const [n, h] of t.entries()) out.push(h.kind === 'directory' ? n + '/' : n);
            return out.sort();
        }""")
        assert tpl_files == ["list/", "model/", "sell/"], f"templates folder: {tpl_files}"
        page.locator("g-templates-page .tile[data-tile='sell']").click()
        page.wait_for_selector("g-sell-template-preview g-preview-box", timeout=10000)
        page.wait_for_timeout(500)
        sell = {"portals": deep_texts(page.locator("g-sell-template-preview .itabs button"))}
        assert len(sell["portals"]) >= 5, f"sell preview portal tabs: {sell['portals']}"
        page.locator("g-sell-template-preview .itabs button", has_text="OLX").click()
        page.wait_for_timeout(400)
        sell["olx"] = deep_text(page.locator("g-sell-template-preview .pv"))[:500]
        assert "W ZESTAWIE" in sell["olx"] and "CENA" not in sell["olx"], f"OLX preview: {sell['olx']!r}"
        page.screenshot(path=str(out / "08e-sell-template.png"), full_page=True)
        # a section picked in the outline: edited, outlined in the preview, saved to templates/sell/
        page.locator("g-sell-template-page .langs .seg button", has_text="EN").click()
        page.wait_for_timeout(200)
        page.locator("g-sell-template-rail .oi", has_text="Sleeves").first.click()
        page.wait_for_timeout(300)
        page.locator("g-sell-template-section g-tr-field input").first.fill("Sleeves included")
        page.wait_for_timeout(1600)
        sell["saved"] = page.evaluate("""async () => {
            const d = await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle('config')).getDirectoryHandle('templates')).getDirectoryHandle('sell');
            const t = JSON.parse(await (await (await d.getFileHandle('v1.json')).getFile()).text());
            return t.sections.find(s => s.id === 'sleeves').heading;
        }""")
        assert sell["saved"] == "Sleeves included", f"sell template heading saved: {sell['saved']!r}"
        for name in ["Titles", "Variables", "Portals", "Translations", "Versions"]:
            page.locator("g-sell-template-rail .vtabs button", has_text=name).first.click()
            page.wait_for_timeout(250)
        page.locator("g-sell-template-versions .newver").click()
        page.wait_for_timeout(800)
        sell["versions"] = page.locator("g-sell-template-versions .ver").count()
        assert sell["versions"] == 2, f"sell template versions after New version: {sell['versions']}"
        # Settings › Portals: switching OLX off takes it out of the sell preview; saved to portals.json
        page.goto(base + "#/settings/portals")
        page.wait_for_selector("g-settings-portals .portal", timeout=10000)
        page.locator("g-settings-portals .portal[data-portal='olx'] .ph label.switch").first.click()
        page.wait_for_timeout(900)
        sell["portalsJson"] = page.evaluate("""async () => {
            const c = await (await navigator.storage.getDirectory()).getDirectoryHandle('config');
            return JSON.parse(await (await (await c.getFileHandle('portals.json')).getFile()).text());
        }""")
        assert sell["portalsJson"]["portals"]["olx"]["on"] is False, f"portals.json: {sell['portalsJson']}"
        page.locator("g-settings-portals .portal[data-portal='olx'] .ph .nm").click()
        page.wait_for_timeout(300)
        assert page.locator("g-settings-portals .portal[data-portal='olx'] .pb").count() == 1, "the portal didn't open"
        page.screenshot(path=str(out / "08f-settings-portals.png"), full_page=True)
        page.goto(base + "#/templates/sell")
        page.wait_for_selector("g-sell-template-rail", timeout=10000)
        # the page keeps the tab you were on (Versions: no preview)
        page.locator("g-sell-template-rail .vtabs button", has_text="Sections").first.click()
        page.wait_for_selector("g-sell-template-preview g-preview-box", timeout=10000)
        assert "OLX" not in deep_texts(page.locator("g-sell-template-preview .itabs button")), "OLX still in the sell preview"
        print("SELL", json.dumps(sell)[:600], flush=True)
        # the list post template: the same page for several offers in one post; the forum's preview has a line per
        # offer with links to its other listings, the sold one marked; "+ Section" offers the list's kinds
        page.goto(base + "#/templates")
        page.wait_for_selector("g-templates-page .tile", timeout=10000)
        page.locator("g-templates-page .tile[data-tile='list']").click()
        page.wait_for_selector("g-sell-template-preview g-preview-box", timeout=10000)
        page.wait_for_timeout(500)
        page.locator("g-sell-template-preview .itabs button", has_text="gry-planszowe").click()
        page.wait_for_timeout(400)
        listing = {"heading": deep_text(page.locator("g-sell-template-page h1")), "forum": deep_text(page.locator("g-sell-template-preview .pv"))[:700]}
        assert "Wystawione na:" in listing["forum"] and "Vinted" in listing["forum"] and "Neoprene playmat" not in listing["forum"], f"list post preview (groups; sold left out): {listing['forum']!r}"
        assert "A game" not in deep_text(page.locator("g-sell-template-preview .bar")), "a list post has one sample: no sample tabs"
        page.locator("g-sell-template-page .addsec button").first.click()
        page.wait_for_timeout(300)
        listing["kinds"] = " | ".join(page.locator("g-sell-template-page .addsec .menu button").all_inner_texts())
        assert "Contents" not in listing["kinds"] and "Offers" in listing["kinds"], f"+ Section on a list: {listing['kinds']!r}"
        page.keyboard.press("Escape")
        page.wait_for_timeout(200)
        # every label found (a field another kind has too, in this kind's words): the intro, then the offers section
        listing["intro"] = deep_text(page.locator("g-sell-template-section"))
        page.locator("g-sell-template-rail .oi", has_text="Na sprzedaż").first.click()
        page.wait_for_timeout(300)
        listing["offers"] = deep_text(page.locator("g-sell-template-section"))
        for part in ("intro", "offers"):
            assert "[field_" not in listing[part] and "[fieldHint_" not in listing[part], f"a missing label: {listing[part]!r}"
        assert "Każdy portal" in listing["offers"] or "Each portal" in listing["offers"], f"the offers section's fields: {listing['offers']!r}"
        page.screenshot(path=str(out / "08h-list-template.png"), full_page=True)
        print("LIST", json.dumps(listing)[:900], flush=True)
        # ---- the Sell page: a new offer from the collection, its price and a listing, the list post, sold ----
        page.goto(base + "#/sell")
        page.wait_for_selector("g-sell-page .newoffer", timeout=10000)
        page.locator("g-sell-page g-suggest-field input").type("o")
        page.wait_for_timeout(300)
        first_game = deep_text(page.locator("g-sell-page .suggest .sg").first)
        assert "Puerto" in first_game, f"Want to sell games first: {first_game!r}"
        page.locator("g-sell-page g-suggest-field input").fill("")
        page.locator("g-sell-page g-suggest-field input").type("Puerto")
        page.locator("g-sell-page .suggest .sg").first.click()
        page.wait_for_timeout(200)
        page.locator("g-sell-page .newoffer button.primary").click()
        page.wait_for_selector("g-sell-offer-page g-sell-preview g-preview-box", timeout=10000)
        offer = {"items": [i.input_value() for i in page.locator("g-sell-offer-contents .irow input[name=name]").all()]}
        assert any("New Buildings" in x for x in offer["items"]), f"the offer's items from the collection: {offer['items']!r}"
        rail = page.locator("g-sell-offer-rail g-tab-bar button")
        offer["tabs"] = rail.all_inner_texts()
        rail.nth(1).click()
        page.locator("g-sell-offer-price input.total").fill("250")
        offer["currency"] = page.locator("g-sell-offer-price select.currency").input_value()
        assert offer["currency"] == "PLN", f"a new offer's currency: {offer['currency']!r}"
        rail.nth(4).click()
        page.locator("g-sell-offer-listings input.listing").first.fill("https://example.com/listing/1")
        page.locator("g-sell-offer-listings input.listing").first.press("Tab")
        page.wait_for_timeout(600)
        offer["preview"] = deep_text(page.locator("g-sell-preview .pv")).replace(" ", " ")
        assert "250 zł" in offer["preview"] and "New Buildings" in offer["preview"] and "Nobles" not in offer["preview"], f"the offer's preview (a preordered expansion left out): {offer['preview'][:900]!r}"
        page.screenshot(path=str(out / "08i-sell-offer.png"), full_page=True)
        page.goto(base + "#/sell")
        page.wait_for_selector("g-sell-page .offer", timeout=10000)
        offer["row"] = deep_text(page.locator("g-sell-page .offer").first)
        assert "250" in offer["row"], f"the offers list: {offer['row']!r}"
        page.locator("g-sell-page g-tab-bar button").nth(2).click()
        page.wait_for_selector("g-sell-page g-sell-preview g-preview-box", timeout=10000)
        offer["list"] = deep_text(page.locator("g-sell-page g-sell-preview .pv")).replace(" ", " ")[:900]
        assert "250 zł" in offer["list"], f"the list post: {offer['list']!r}"
        page.screenshot(path=str(out / "08j-sell-list.png"), full_page=True)
        page.locator("g-sell-page g-tab-bar button").nth(0).click()
        page.locator("g-sell-page .offer").first.click()
        page.wait_for_selector("g-sell-offer-rail", timeout=10000)
        page.locator("g-sell-offer-rail g-tab-bar button").nth(4).click()
        page.wait_for_selector("g-sell-offer-listings .soldsw", timeout=10000)
        page.locator("g-sell-offer-listings .soldsw .track").click()
        page.wait_for_timeout(600)
        page.goto(base + "#/sell")
        page.wait_for_selector("g-sell-page g-tab-bar", timeout=10000)
        page.locator("g-sell-page g-tab-bar button").nth(2).click()
        page.wait_for_timeout(400)
        assert page.locator("g-sell-page g-sell-preview").count() == 0, "a sold offer is still in the list post"
        page.locator("g-sell-page g-tab-bar button").nth(1).click()
        page.wait_for_selector("g-sell-page .offer", timeout=10000)
        offer["preview"] = offer["preview"][:400]
        print("OFFER", json.dumps(offer)[:900], flush=True)
        # ---- teaching a sale portal: the panel on a stub two-screen form; fields, buttons, tries, saved to portals.json ----
        sale = ctx.new_page()
        sale.route("**/*", lambda r: r.fulfill(status=200, body=STUB_SALE, content_type="text/html; charset=utf-8") if r.request.url.startswith("https://www.printables.com/") else (r.abort() if r.request.url.startswith("http") else r.continue_()))
        sale.goto("https://www.printables.com/sale-form-test")
        sale.wait_for_timeout(1000)
        # what Settings › Portals › Teach… does (the permission prompt and the new tab can't be automated): the
        # teaching noted for this tab, the panel put in
        sw.evaluate("""async () => {
            const [t] = await chrome.tabs.query({ url: 'https://www.printables.com/sale-form-test' });
            await chrome.storage.local.set({ portalTeach: { portal: { id: 'olx', name: 'OLX', url: 'https://www.printables.com/sale-form-test', fields: { price: true, condition: true } },
                draft: { screens: [{ id: 's1', url: '', fields: [], next: null }], final: null, url: '', own: [] }, lang: 'en', tabId: t.id } });
            await chrome.scripting.executeScript({ target: { tabId: t.id }, files: ['core/page/panel-frame.js', 'core/page/picker.js', 'features/sell/page/teach.js'] });
        }""")
        sale.wait_for_timeout(2000)
        tframe = next((f for f in sale.frames if "teach.html" in f.url), None)
        assert tframe, "the teaching panel didn't open"
        tp = tframe.locator("g-sell-teach-panel")
        tp.locator(".tp", has_text="Title").first.wait_for(timeout=10000)
        teach = {}

        def pick_on_page(row, sel):
            tp.locator(".tp", has_text=row).first.locator("button.pickb").click()
            sale.wait_for_timeout(200)
            sale.locator(sel).click()
            sale.wait_for_timeout(500)

        # an unfinished offer offered first (OLX): its "start over" button, recorded – never pressed while teaching
        tp.locator(".brow").nth(2).locator("button.pickb").click()
        sale.wait_for_timeout(200)
        sale.locator("#fresh").click()
        sale.wait_for_timeout(400)
        teach["startOver"] = deep_text(tp.locator(".brow").nth(2).locator("p.hint"))
        assert "zaczynam od nowa" in teach["startOver"], f"start over: {teach['startOver']!r}"
        assert not sale.evaluate("window.__fresh === true"), "picking the start-over button pressed it"
        # screen 1: the category (answered), the title (tried: typed into the page)
        pick_on_page("Category", "#cat")
        tp.locator(".fld", has_text="Category").locator("input.answer").fill("Gry planszowe")
        tp.locator(".fld", has_text="Category").locator("input.answer").press("Tab")
        pick_on_page("Title", "#title")
        tp.locator(".fld", has_text="Title").locator("button", has_text="Try").click()
        sale.wait_for_timeout(400)
        teach["titleTried"] = sale.locator("#title").input_value()
        assert "MyGrail test" in teach["titleTried"], f"Try didn't type the title: {teach['titleTried']!r}"
        # its "next" button: picked (the click doesn't reach the page), screen 2 added
        tp.locator(".brow").first.locator("button.pickb").click()
        sale.wait_for_timeout(200)
        sale.locator("#next").click()
        sale.wait_for_timeout(500)
        teach["screens"] = tp.locator(".screens button:not(.link)").count()
        assert teach["screens"] == 2, f"screens after picking Next: {teach['screens']}"
        assert sale.locator("#s2").is_hidden(), "picking the Next button pressed it"
        # you press it yourself, then go on in the panel
        sale.locator("#next").click()
        tp.locator(".screens button", has_text="Screen 2").click()
        sale.wait_for_timeout(300)
        # screen 2: the photos (a hidden file field in the drop area; Try hands it a made-up picture), the description, the price
        pick_on_page("Photos", "#drop")
        tp.locator(".fld", has_text="Photos").locator("button", has_text="Try").click()
        sale.wait_for_timeout(800)
        teach["photos"] = sale.locator("#photocount").inner_text()
        assert teach["photos"] == "1", f"the test picture didn't reach the file field: {teach['photos']}"
        pick_on_page("Description", "#desc")
        pick_on_page("Price", "#price")
        # your own field: a parcel size, chosen from a list
        tp.locator(".own input").fill("Parcel size")
        tp.locator(".own select").select_option("choice")
        tp.locator(".own button").click()
        pick_on_page("Parcel size", "#size")
        tp.locator(".fld", has_text="Parcel size").locator("input.answer").fill("M")
        tp.locator(".fld", has_text="Parcel size").locator("input.answer").press("Tab")
        # the page's name for it: its label, without the list's options
        teach["sizeName"] = deep_text(tp.locator(".fld", has_text="Parcel size").locator("p.hint"))
        assert teach["sizeName"].startswith('The page calls it "Rozmiar paczki"'), f"the field's name: {teach['sizeName']!r}"
        # the condition: a row of buttons (OLX: Używane / Nowe), its buttons the options
        pick_on_page("Condition", "#used")
        teach["condition"] = deep_text(tp.locator(".fld", has_text="Condition").locator(".badge"))
        # a game fact: the site's own list, its options read once you open it; what a made-up game would get
        pick_on_page("Number of players", "#playersIn")
        sale.locator("#playersIn").click()
        sale.wait_for_timeout(300)
        tp.locator(".fld", has_text="Number of players").locator(".opts button").click()
        sale.wait_for_timeout(500)
        teach["players"] = deep_text(tp.locator(".fld", has_text="Number of players").locator(".opts .hint"))
        assert teach["players"].endswith("2-4 graczy"), f"the game fact's choice: {teach['players']!r}"
        # Try chooses: the made-up game's option in the site's own list (opened, then clicked), a row's button
        tp.locator(".fld", has_text="Number of players").locator("button", has_text="Try").click()
        sale.wait_for_timeout(1500)
        teach["playersTried"] = sale.locator("#playersIn").input_value()
        assert teach["playersTried"] == "2-4 graczy", f"Try on the players: {teach['playersTried']!r}"
        tp.locator(".fld", has_text="Condition").locator("button", has_text="Try").click()
        sale.wait_for_timeout(800)
        assert sale.locator("#used").get_attribute("aria-pressed") == "true", "Try didn't choose the condition"
        assert not sale.evaluate("window.__submitted === true"), "a try pressed the publish button"
        # the publish button refused as "next", then recorded as the final one – never pressed
        tp.locator(".brow").first.locator("button.pickb").click()
        sale.wait_for_timeout(200)
        sale.locator("#publish").click()
        sale.wait_for_timeout(400)
        teach["refused"] = deep_text(tp.locator("footer .note"))
        assert "publishes" in teach["refused"], f"the publish button was taken as Next: {teach['refused']!r}"
        tp.locator(".brow").nth(1).locator("button.pickb").click()
        sale.wait_for_timeout(200)
        sale.locator("#publish").click()
        sale.wait_for_timeout(400)
        assert not sale.evaluate("window.__submitted === true"), "picking the publish button pressed it"
        teach["missing"] = tp.locator("footer .miss li").count()
        sale.screenshot(path=str(out / "08g-teach-portal.png"))
        tp.locator("footer button.primary").click()
        sale.wait_for_timeout(1500)
        taught = page.evaluate("""async () => {
            const c = await (await navigator.storage.getDirectory()).getDirectoryHandle('config');
            return JSON.parse(await (await (await c.getFileHandle('portals.json')).getFile()).text()).portals.olx;
        }""")
        teach["saved"] = [[f["id"] for f in s["fields"]] for s in (taught.get("taught") or {}).get("screens", [])]
        teach["titleMax"] = taught.get("titleMax")
        assert teach["saved"][0] == ["category", "title"] and teach["saved"][1][:3] == ["photos", "description", "price"] and teach["saved"][1][-2:] == ["condition", "players"], f"taught: {teach['saved']}"
        t2 = taught["taught"]["screens"][1]["fields"]
        assert t2[-2]["options"] == ["Używane", "Nowe"] and t2[-1]["options"][-1] == "Inna", f"options: {t2[-2:]}"
        assert taught["taught"]["startOver"]["text"] == "Nie, zaczynam od nowa", f"start over: {taught['taught'].get('startOver')}"
        assert taught["taught"]["screens"][0]["next"]["text"] == "Dalej" and taught["taught"]["final"]["text"] == "Dodaj ogłoszenie", f"buttons: {taught['taught']}"
        assert teach["titleMax"] == 70, f"the title's limit from the form: {teach['titleMax']}"
        # a page load in the teaching tab: the panel comes back with what's picked (background.js)
        sale.reload()
        tframe = None
        for _ in range(20):
            sale.wait_for_timeout(500)
            tframe = next((f for f in sale.frames if "teach.html" in f.url), None)
            if tframe:
                break
        if tframe:
            tframe.locator("g-sell-teach-panel .screens").wait_for(timeout=8000)
        teach["afterReload"] = tframe.locator("g-sell-teach-panel .screens button:not(.link)").count() if tframe else None
        assert teach["afterReload"] == 2, f"the panel after a page load: {teach['afterReload']}"
        sw.evaluate("() => chrome.storage.local.set({ portalTeach: null })")
        print("TEACH", json.dumps(teach), flush=True)
        # ---- putting an offer up on the taught portal: the fill panel fills the form screen by screen, starts over,
        # hands the offer's photos, never presses "Dodaj ogłoszenie"; reaching the listing page records it ----
        fill = {}
        offer_id = page.evaluate("""async () => {
            const c = await (await navigator.storage.getDirectory()).getDirectoryHandle('config');
            const s = JSON.parse(await (await (await c.getFileHandle('sell.json')).getFile()).text());
            return Object.keys(s.offers)[0];
        }""")
        # what the offer page's Put up on… does (startFill: the permission prompt can't be automated): the photos in
        # IndexedDB, the job from the taught form
        page.evaluate("""async ([taught, offerId]) => {
            const { kvSet } = await import('/core/data/store.js');
            const png = await (await fetch('/icons/icon-128.png')).blob();
            await kvSet('fillfile:0', new File([png], 'a.png', { type: 'image/png' }));
            await kvSet('fillfile:1', new File([png], 'b.png', { type: 'image/png' }));
            await kvSet('fillfiles', 2);
            const { fillJob } = await import('/features/sell/fill.js');
            const job = fillJob({ id: 'olx', name: 'OLX', url: 'https://www.printables.com/sale-form-test', listingUrl: 'sale-listing-test', taught },
                { title: 'Puerto Rico + New Buildings', text: 'Gra w bardzo dobrym stanie.', format: 'text', price: 250, isNew: false,
                  facts: { players: [2, 4], playtime: [90, 150], age: 12, publishers: [], categories: [] } },
                { offerId, photos: 2, lang: 'en' });
            window.__fillJob = JSON.parse(JSON.stringify(job));
        }""", [taught["taught"], offer_id])
        sale.goto("https://www.printables.com/sale-form-test")
        sale.wait_for_timeout(800)
        sw.evaluate("""async (job) => {
            const [t] = await chrome.tabs.query({ url: 'https://www.printables.com/sale-form-test' });
            await chrome.storage.local.set({ portalFill: { ...job, tabId: t.id } });
            await chrome.scripting.executeScript({ target: { tabId: t.id }, files: ['core/page/panel-frame.js', 'core/page/picker.js', 'features/sell/page/fill-mode.js', 'features/sell/page/teach.js'] });
        }""", page.evaluate("window.__fillJob"))
        fframe = None
        for _ in range(20):
            sale.wait_for_timeout(300)
            fframe = next((f for f in sale.frames if "fill.html" in f.url), None)
            if fframe:
                break
        assert fframe, "the fill panel didn't open"
        fpanel = fframe.locator("g-sell-fill-panel")
        fpanel.locator("button.fillit").wait_for(timeout=10000)
        fpanel.locator("button.fillit").click()
        sale.wait_for_timeout(3500)
        fill["title"] = sale.locator("#title").input_value()
        fill["category"] = sale.locator("#cat").input_value()
        fill["startedOver"] = sale.evaluate("!!window.__fresh")
        assert fill["title"] == "Puerto Rico + New Buildings" and fill["category"] == "Gry planszowe" and fill["startedOver"], f"the first screen: {fill}"
        fpanel.locator("button.nextit").click()
        sale.wait_for_timeout(1800)
        fill["screen2"] = sale.locator("#s2").is_visible()
        fpanel.locator("button.fillit").click()
        sale.wait_for_timeout(8000)
        fill["photos"] = sale.locator("#photocount").inner_text()
        fill["desc"] = sale.locator("#desc").input_value()
        fill["price"] = sale.locator("#price").input_value()
        fill["used"] = sale.locator("#used").get_attribute("aria-pressed")
        fill["players"] = sale.locator("#playersIn").input_value()
        fill["submitted"] = sale.evaluate("!!window.__submitted")
        fill["rows"] = deep_texts(fpanel.locator(".fr"))
        sale.screenshot(path=str(out / "08h-fill-portal.png"))
        assert fill["screen2"] and fill["photos"] == "2" and fill["price"] == "250" and "dobrym stanie" in fill["desc"], f"the second screen: {fill}"
        assert fill["used"] == "true" and fill["players"] == "2-4 graczy", f"choices: {fill}"
        assert not fill["submitted"], "the fill pressed the form's final button"
        # published (by you): the tab reaches the listing's page -> noted, the app records it on the offer
        sale.goto("https://www.printables.com/sale-listing-test/123")
        listed = None
        for _ in range(20):
            page.wait_for_timeout(500)
            listed = page.evaluate("""async (id) => {
                const c = await (await navigator.storage.getDirectory()).getDirectoryHandle('config');
                const s = JSON.parse(await (await (await c.getFileHandle('sell.json')).getFile()).text());
                return s.offers[id]?.listings?.olx?.url || null;
            }""", offer_id)
            if listed:
                break
        fill["listed"] = listed
        assert listed == "https://www.printables.com/sale-listing-test/123", f"the listing wasn't recorded: {listed!r}"
        print("FILL", json.dumps(fill)[:900], flush=True)
        sale.close()
        page.goto(base + "#/settings/portals")
        page.wait_for_selector("g-settings-portals .portal", timeout=10000)
        teach["badge"] = deep_text(page.locator("g-settings-portals .portal[data-portal='olx'] .ph .badge"))
        assert teach["badge"].startswith("Taught"), f"Settings › Portals: {teach['badge']!r}"
        page.goto(base + "#/games")
        page.wait_for_timeout(800)
        games_text = deep_text(page.locator(".glist"))
        page.locator(".ftabs button", has_text="Universal").click()
        page.wait_for_timeout(600)
        universal_tab = deep_text(page.locator(".glist"))[:300]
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
        if import_id:
            page.goto(base + "#/import")
            page.wait_for_timeout(500)
            page.fill("input[placeholder^='Printables user id']", import_id)
            page.fill("input[placeholder='MakerWorld handle']", "")
            page.click("text=Fetch my models")
            page.wait_for_selector("g-import-page .irow:not(.ihead)", timeout=180000)
            page.screenshot(path=str(out / "10-import.png"), full_page=True)
        # the activity log (#/log): the captured orders and the migrations are there
        page.goto(base + "#/log")
        page.wait_for_selector("g-log-entry", timeout=10000)
        capture["log"] = deep_texts(page.locator("g-log-entry .lh .t"))[:8]
        page.locator("g-log-entry .lh").first.click()
        page.wait_for_timeout(300)
        capture["logDetails"] = deep_text(page.locator("g-log-entry .lb").first)[:300]
        page.screenshot(path=str(out / "11-log.png"), full_page=True)
        # Orders: problems flagged; Games: the "No insert yet" filter
        page.goto(base + "#/orders")
        page.wait_for_timeout(600)
        capture["orderProblems"] = page.locator(".order .badge.warn").count()
        page.goto(base + "#/games")
        page.wait_for_timeout(600)
        page.locator(".ghead .th", has_text="Insert").locator("button.fn").click()
        page.locator(".colmenu label", has_text="No insert yet").click()
        page.wait_for_timeout(400)
        capture["noInsert"] = page.locator(".gtable .grow-row:not(.ghead)").count()
        page.locator(".fchip").first.click()
        # "#/games?show=bgg:4" (the Orders page's "Saves as" links): that row open on its tab, scrolled into view
        page.goto(base + "#/games?show=bgg:4")
        page.wait_for_timeout(600)
        shown_row = page.locator(".gopen", has_text="Ricochet Robots")
        assert shown_row.count() == 1, "?show= didn't open the row"
        in_view = shown_row.first.evaluate("el => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }")
        assert in_view, "?show= didn't scroll the row into view"
        # the bundle's "+" (a shared menu button) lists what can join it; × asks in the app's own dialog (Cancel keeps it)
        page.goto(base + "#/games")
        page.wait_for_timeout(800)
        page.locator(".ftabs button", has_text="Owned").first.click()
        page.wait_for_timeout(400)
        bought_rows()
        native_dialogs = []
        page.on("dialog", lambda d: (native_dialogs.append(d.message), d.dismiss()))
        box = page.locator(".gopen .ptable")
        page.locator(".gopen tr.bundle g-menu-button.addto button.add").click()
        page.wait_for_timeout(300)
        bundle_menu = page.locator(".gopen tr.bundle .menu button").all_inner_texts()
        page.keyboard.press("Escape")
        page.wait_for_timeout(300)
        box.locator("tr:not(.bundle):has-text('Metal coins') g-menu-button.more button.add").click()
        page.wait_for_timeout(300)
        row_menu = box.locator("tr:not(.bundle):has-text('Metal coins') .menu button").all_inner_texts()
        box.locator("tr:not(.bundle):has-text('Metal coins') .menu button", has_text="Delete").click()
        page.wait_for_timeout(300)
        modal_text = page.locator(".modal").inner_text()
        # g:focus: the dialog's OK has the focus (Enter answers yes)
        assert page.evaluate(FOCUSED) == "BUTTON:Delete", f"dialog focus: {page.evaluate(FOCUSED)!r}"
        page.locator(".modal button", has_text="Cancel").click()
        page.wait_for_timeout(300)
        # the variant, typed in the row (⋯ › Set the variant…): shown after the name, saved on the item
        box.locator("tr:not(.bundle):has-text('Metal coins') g-menu-button.more button.add").click()
        box.locator("tr:not(.bundle):has-text('Metal coins') .menu button", has_text="variant").click()
        page.wait_for_timeout(300)
        # g:select: the variant field appears focused
        assert page.evaluate(FOCUSED).startswith("INPUT"), f"variant focus: {page.evaluate(FOCUSED)!r}"
        box.locator("input.variant").fill("Polish")
        box.locator("input.variant").press("Enter")
        page.wait_for_timeout(900)
        capture["variant"] = {"menu": row_menu, "row": first_line(deep_text(box.locator("tr:not(.bundle):has-text('Metal coins')").first)), "saved": page.evaluate("""async () => {
            const root = await navigator.storage.getDirectory();
            const f = await (await root.getDirectoryHandle('config')).getFileHandle('bgg.json');
            return Object.values(JSON.parse(await (await f.getFile()).text()).extras || {}).filter(x => x.name === 'Metal coins').map(x => x.paid && x.paid.variant);
        }""")}
        # drag and drop: Metal coins' grip onto the bundle puts it in; dragged onto the table's header it's out again
        box = page.locator(".gopen .ptable")
        box.locator("tr:not(.bundle):has-text('Metal coins') .grip").drag_to(box.locator("tr.bundle"))
        page.wait_for_timeout(700)
        dragged_in = [first_line(t) for t in deep_texts(box.locator("tr.inb"))]
        box.locator("tr.inb:has-text('Metal coins') .grip").drag_to(box.locator("tr:has(th)"))
        page.wait_for_timeout(700)
        capture["dragDrop"] = {"in": dragged_in, "out": [first_line(t) for t in deep_texts(box.locator("tr.inb"))]}
        capture["bundleMenu"] = {"options": bundle_menu, "closedByEsc": page.locator(".gopen tr.bundle .menu").count() == 0}
        capture["confirmModal"] = {"text": modal_text, "nativeDialogs": native_dialogs, "closed": page.locator(".modal").count() == 0, "rowsKept": box.locator("tr:not(.bundle):has-text('Metal coins')").count()}
        # Settings › App language: the Games page in Polish (components' labels), then back to English
        page.goto(base + "#/settings/languages")
        page.wait_for_timeout(500)
        page.locator("g-settings-languages select.applang").select_option("pl")
        page.wait_for_timeout(300)
        capture["polishSettings"] = deep_text(page.locator("g-settings-page .vtabs"))
        page.wait_for_timeout(300)
        page.goto(base + "#/games")
        page.wait_for_timeout(800)
        capture["polish"] = {"title": deep_text(page.locator("g-games-page h1").first), "tabs": deep_text(page.locator(".ftabs")), "head": deep_text(page.locator(".ghead"))}
        page.goto(base + "#/settings")
        page.wait_for_timeout(500)
        page.locator("g-settings-languages select.applang").select_option("en")
        page.wait_for_timeout(300)
        ctx.close()

    report = {"bgg": {"suggestions": suggestions, "autoTitle": auto_title, "expSuggestions": exp_suggestions, "autoTitleWithExpansion": auto_title_exp, "autoFolder": auto_folder, "find": {"results": find_results[:4], "tab": find_tab, "flashed": find_flash}, "gameAfterPick": game_after_pick, "games": games_text[:500]}, "stats": stats, "panel": panel_text[:600], "panelResults": results, "panelAgain": again, "makerworld": {"results": mw_results, "filled": mw_filled}, "panelPages": {"modelPage": on_model_page, "editPanel": edit_panel, "afterUntick": unticked}, "sync": {"ask": sync_ask[:300], "report": sync_report[:900]}, "languages": {"switch": lang_switch, "gameNames": game_names, "gamesJson": games_json_names, "extraRow": extra_row, "extrasSaved": extras_saved}, "capture": capture, "missing": {"rows": missing_rows, "badges": missing_badges}, "materials": {"line": materials_line, "total": materials_total, "off": materials_off}, "games2": {"tiles": games_tiles, "tabs": games_tabs, "preordered": preordered_tab, "linked": linked, "universal": universal_tab, "wishlist": wishlist_tab, "sell": sell_tab, "converted": converted_line, "total": game_total, "nbpCalls": nbp_calls}, "library": library, "settings": settings_report, "forum": {"check": forum_check, "results": forum_results, "filled": {**forum_filled, "message": forum_filled["message"][:700]}, "plans": plans_saved, "plansUi": plans_ui, "template": tpl_forum}, "filled": filled, "errors": errors, "savedIds": [m["id"] for m in saved]}
    (out / "report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    try:
        main()
    except Exception:
        print("PAGE ERRORS:", json.dumps(ERRORS, ensure_ascii=False, indent=1))
        raise
