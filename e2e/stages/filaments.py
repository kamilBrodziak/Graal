"""Filaments: found in SpoolmanDB (a stub) and typed in on Settings › Materials, by brand, material and colour, each with a
price; the closest of yours for each filament a model's 3MF prints with (the preferred brand's first), looked up, used,
taken off, their price and density counted; the template's variable."""
import json

from common import *  # noqa: F401,F403 (the stubs and helpers)

NEEDS = ['models']

DB = [
    {"manufacturer": "Sunlu", "material": "PETG", "name": n, "density": d, "color_hex": c, "diameter": w}
    for n, d, c in [("Black", 1.27, "000000"), ("2.0 Black", 1.22, "000000"), ("White", 1.27, "FFFFFF"), ("Red", 1.27, "BC2726")]
    for w in (1.75, 2.85)
] + [{"manufacturer": "Devil Design", "material": "PLA", "name": "Galaxy Black", "density": 1.24, "color_hex": "333333"}]


def run(T, v):
    """T: the run (its browser, app page, folders); v: what earlier stages left for later ones."""
    page, out, base = T.page, T.out, T.base
    asked = []

    def db(route):
        asked.append(route.request.url)
        if len(asked) == 1:
            return route.fulfill(status=503, body="")
        return route.fulfill(status=200, content_type="application/json", body=json.dumps(DB))

    page.route("https://donkie.github.io/**", db)
    page.goto(base + "#/settings/materials")
    flist = page.locator("g-filament-list")
    flist.wait_for(timeout=10000)
    assert not asked, "downloaded before it was asked for"

    # ---- found in SpoolmanDB (the first try fails), ticked, a price each ----
    flist.locator(".addfilaments").click()
    flist.get_by_text("Try again").click()
    flist.locator("input.q").fill("sunlu petg")
    flist.locator(".results label").first.wait_for(timeout=10000)
    names = flist.locator(".results label").all_inner_texts()
    assert [n.strip() for n in names] == ["Sunlu PETG Red", "Sunlu PETG Black", "Sunlu PETG White", "Sunlu PETG 2.0 Black"], names
    flist.locator(".results label", has_text="Sunlu PETG Black").click()
    row = flist.locator(".color")
    # added: the search is empty for the next one, the caret in it
    page.wait_for_timeout(200)
    search = flist.locator("input.q")
    assert search.input_value() == "" and not flist.locator(".results").count(), "the search stayed"
    assert search.evaluate("e => e.getRootNode().activeElement === e"), "the caret left the search"
    row.first.locator("input").fill("60")
    row.first.locator("input").press("Tab")
    # the next colour of it starts at the same price
    flist.locator("input.q").fill("petg white")
    flist.locator(".results label", has_text="Sunlu PETG White").click()
    page.wait_for_timeout(200)
    assert row.count() == 2 and row.nth(1).locator("input").input_value() == "60"
    row.nth(1).locator("input").fill("70")
    row.nth(1).locator("input").press("Tab")
    page.wait_for_timeout(200)
    flist.get_by_text("Same price for all").click()
    page.wait_for_timeout(200)
    assert row.nth(1).locator("input").input_value() == "60" and not flist.get_by_text("Same price for all").count()
    flist.locator("input.q").fill("no such thing")
    flist.get_by_text("No filament like this").wait_for()

    # ---- one that isn't there, typed in; removed again ----
    flist.locator(".typeown").click()
    for k, t in {"brand": "Test Maker", "material": "PLA", "name": "Moss"}.items():
        flist.locator(f".own input[name={k}]").fill(t)
    flist.locator(".own button").click()
    page.wait_for_timeout(200)
    assert flist.locator(".maker h4").all_inner_texts() == ["Sunlu", "Test Maker"]
    flist.locator("input.q").fill("black")
    page.wait_for_timeout(1500)
    page.screenshot(path=str(out / "filaments-settings.png"), full_page=True)
    flist.locator(".color", has_text="Moss").locator("button").click()
    page.locator("g-confirm-dialog button", has_text="Remove").click()
    page.wait_for_timeout(300)
    assert flist.locator(".maker h4").all_inner_texts() == ["Sunlu"]
    flist.locator(".fbar button").click()

    # ---- the model: a row for each filament its 3MF prints with (one made up here), the closest of yours suggested ----
    model = page.evaluate("async () => (await import('/app/state.js')).state.models.find(m => m.files?.threeMf?.length)?.id")
    assert model, "no model with a 3MF"
    page.evaluate(
        """async () => {
          const { rs } = await import('/app/reactive-state.js');
          const { persist } = await import('/features/settings/settings-data.js');
          rs.settings.filaments.push(
            { id: 'fy', brand: 'Devil Design', material: 'PETG', name: 'Bright Yellow', colors: ['#faca30'], density: 1.23, price: 90 },
            { id: 'fg', brand: 'Devil Design', material: 'PETG', name: 'Galaxy Black', colors: ['#333333'], density: 1.23, price: 100 });
          persist();
        }"""
    )
    brand = page.locator("g-settings-materials select.brandpick")
    assert [t.strip() for t in brand.locator("option").all_inner_texts()] == ["None", "Devil Design", "Sunlu"]
    page.goto(base + f"#/model/{model}")
    page.locator("g-model-rail .vtabs button", has_text="Numbers").click()
    field = page.locator("g-filament-field")
    rows = field.locator(".used")
    rows.first.wait_for(timeout=15000)
    read = deep_text(field)
    assert "From the 3MF" in read and "PETG" in read, read
    page.screenshot(path=str(out / "filaments-read.png"))
    show = """(used) => {
      const find = (root) => { for (const e of root.querySelectorAll('*')) { if (e.localName === 'g-filament-field') return e; const r = e.shadowRoot && find(e.shadowRoot); if (r) return r; } return null; };
      find(document).used = used;
    }"""
    slot = lambda color, **x: {"brand": "SUNLU", "material": "PETG", "color": color, "density": 1.23, "profile": "SUNLU PETG Final", **x}
    four = [slot("#000000", grams=950.4), slot("#FFFF00", grams=50, painted=True), slot("#0000FF", grams=0.2, painted=True)]
    page.evaluate(show, four)
    page.wait_for_timeout(300)
    # without a preferred brand: the 3MF's; the blue has none of yours
    look = rows.locator("g-suggest-field input")
    offered = lambda: [look.nth(i).get_attribute("placeholder") for i in range(look.count())]
    assert offered() == ["Sunlu PETG Black?", "Devil Design PETG Bright Yellow?", "Your filament…"], offered()
    assert field.locator("button.use").count() == 2
    assert rows.nth(2).locator(".findone").count() == 1
    assert [t.strip() for t in field.locator(".grams").all_inner_texts()] == ["950 g", "50 g", "<1 g"], field.locator(".grams").all_inner_texts()
    page.goto(base + "#/settings/materials")
    brand.select_option("Devil Design")
    page.wait_for_timeout(300)
    assert flist.locator(".maker h4").all_inner_texts() == ["Devil Design", "Sunlu"], "the preferred brand isn't first"
    page.screenshot(path=str(out / "filaments-brand.png"))
    page.goto(base + f"#/model/{model}")
    page.locator("g-model-rail .vtabs button", has_text="Numbers").click()
    rows.first.wait_for(timeout=15000)
    page.wait_for_timeout(800)
    page.evaluate(show, four)
    page.wait_for_timeout(300)
    assert offered()[0] == "Devil Design PETG Galaxy Black?", offered()
    page.screenshot(path=str(out / "filaments-suggested.png"))
    field.locator(".useall").click()
    page.wait_for_timeout(300)
    assert [look.nth(i).input_value() for i in range(3)] == ["Devil Design PETG Galaxy Black", "Devil Design PETG Bright Yellow", ""]
    page.wait_for_timeout(1500)  # saved
    # by the grams of each: 950.4 at 100, 50 at 90
    per_kg = """async (id) => {
      const { state } = await import('/app/state.js');
      const { perKgOf } = await import('/features/filaments/filaments.js');
      return perKgOf(state.settings, state.models.find((x) => x.id === id));
    }"""
    assert page.evaluate(per_kg, model) == 99.5, page.evaluate(per_kg, model)
    # another one looked up for the black: all of yours, the likeliest first
    look.first.click()
    found = rows.first.locator(".sg")
    found.first.wait_for()
    names = [t.strip() for t in found.all_inner_texts()]
    assert names[:2] == ["Devil Design PETG Galaxy Black", "Sunlu PETG Black"] and len(names) == 4, names
    look.first.fill("sunlu bl")
    page.wait_for_timeout(200)
    page.screenshot(path=str(out / "filaments-lookup.png"))
    found.first.click()
    page.wait_for_timeout(300)
    assert look.first.input_value() == "Sunlu PETG Black"
    # something typed without a pick is dropped; × takes it off, and it's suggested again
    look.first.fill("nonsense")
    look.first.press("Tab")
    page.wait_for_timeout(200)
    assert look.first.input_value() == "Sunlu PETG Black", look.first.input_value()
    rows.nth(1).locator(".takeoff").click()
    page.wait_for_timeout(300)
    assert look.nth(1).input_value() == "" and rows.nth(1).locator("button.use").count() == 1
    # one the 3MF doesn't have, added and taken off
    field.locator("select.pick").select_option(label="White")
    page.wait_for_timeout(300)
    assert field.locator(".chip").count() == 1
    page.screenshot(path=str(out / "filaments-model.png"))
    field.locator(".chip .x").click()
    page.wait_for_timeout(1500)

    # ---- its price counts, an estimate follows the density, the template has its name ----
    got = page.evaluate(
        """async (id) => {
          const { state } = await import('/app/state.js');
          const { perKgOf, densityOf } = await import('/features/filaments/filaments.js');
          const { modelScope } = await import('/features/models/sections/scope.js');
          const { ctxFor } = await import('/app/state.js');
          const m = state.models.find((x) => x.id === id);
          return { perKg: perKgOf(state.settings, m), density: densityOf(state.settings.filaments, m),
                   text: modelScope(m, {}, ctxFor(m, 'en'), { site: 'printables', lang: 'en' }).filamentNames };
        }""",
        model,
    )
    assert got["perKg"] == 60 and got["density"] == 1.27 and got["text"].startswith("Sunlu PETG "), got
    # an estimated weight follows another filament's density; a typed one stays
    after = page.evaluate(
        """async () => {
          const { mp } = await import('/features/models/model-data.js');
          const m = mp.model;
          const was = JSON.parse(JSON.stringify([m.stats, m.files.analysis]));
          const field = document.querySelector('g-model-page');
          const find = (root) => { for (const e of root.querySelectorAll('*')) { if (e.localName === 'g-model-numbers') return e; const r = e.shadowRoot && find(e.shadowRoot); if (r) return r; } return null; };
          const numbers = find(document);
          m.stats.filament = '1270'; m.stats.filamentEstimated = true; m.files.analysis.density = 1;
          numbers.filamentsChanged();
          const scaled = m.stats.filament;
          delete m.stats.filamentEstimated; m.files.analysis.density = 1;
          numbers.filamentsChanged();
          const typed = m.stats.filament;
          Object.assign(m.stats, was[0]); m.files.analysis = was[1];
          return [scaled, typed];
        }"""
    )
    assert after == ["1613", "1613"], after
    # put back as it was: later stages' texts and costs don't expect a filament
    rows.first.locator(".takeoff").click()
    page.wait_for_timeout(1500)  # saved: leaving before asks
    assert not page.evaluate("async (id) => (await import('/app/state.js')).state.models.find((x) => x.id === id).filaments || null", model)
    page.goto(base + "#/settings/materials")
    brand.select_option("")
    for _ in range(flist.locator(".color").count()):
        flist.locator(".color button").first.click()
        page.locator("g-confirm-dialog button", has_text="Remove").click()
        page.wait_for_timeout(300)
    page.wait_for_timeout(1200)
    page.unroute("https://donkie.github.io/**")
