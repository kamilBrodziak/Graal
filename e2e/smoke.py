"""The browser test: load the extension in Chromium, point it at an OPFS sandbox with one real model folder copied in,
and click through the app – in stages (e2e/stages/, one per area: models, publish, games, orders, sell…).

Usage (the project's .venv with Playwright: README.md › Development):
    .venv\\Scripts\\python e2e\\smoke.py <out dir> "<model folder>" [--only <stage>,<stage>…] [--import <printables user id>]
    .venv\\Scripts\\python e2e\\smoke.py --list

--only runs those stages and the ones they need first (a stage's NEEDS), in the full run's order; without it, all
of them (npm run test:changed picks them from what you changed: e2e/areas.json). The real folder is only read.
Screenshots, a console log and report.json go to <out dir>.
"""
import importlib
import json
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from playwright.sync_api import sync_playwright  # noqa: E402

from common import ERRORS, EXT, bgg_db  # noqa: E402
from stages import ORDER  # noqa: E402

STAGES = {name: importlib.import_module(f"stages.{name}") for name in ORDER}


def chosen(only):
    """The stages to run for --only (and what they need), in ORDER; all of them without it."""
    if not only:
        return [s for s in ORDER if s != "import_models"]
    want = set()

    def add(name):
        if name not in STAGES:
            raise SystemExit(f"No stage {name!r}: {', '.join(ORDER)}")
        if name in want:
            return
        want.add(name)
        for n in STAGES[name].NEEDS:
            add(n)

    for name in only:
        add(name)
    return [s for s in ORDER if s in want]


class Run:
    """What every stage gets: the browser, the app's page, the background, where things go."""

    def __init__(self, **kw):
        self.__dict__.update(kw)


def main():
    if "--list" in sys.argv:
        for name in ORDER:
            m = STAGES[name]
            print(f"{name:16} {m.__doc__.strip()}  (needs: {', '.join(m.NEEDS) or '-'})")
        return
    out = Path(sys.argv[1]).resolve()
    folder = Path(sys.argv[2])
    import_id = sys.argv[sys.argv.index("--import") + 1] if "--import" in sys.argv else None
    only = [s for s in sys.argv[sys.argv.index("--only") + 1].split(",") if s] if "--only" in sys.argv else []
    run = chosen(only) + (["import_models"] if import_id and "import_models" not in only else [])
    run = [s for s in ORDER if s in run]
    print("STAGES", ", ".join(run), flush=True)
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
        # never GitHub (the update check, Settings' version box): the newest release is the one running, unless a
        # stage says otherwise (updates)
        running = json.loads((EXT / "manifest.json").read_text(encoding="utf-8"))["version"]
        same = json.dumps({"tag_name": f"v{running}", "html_url": "", "assets": []})
        page.route("https://api.github.com/**", lambda r: r.fulfill(status=200, content_type="application/json", body=same))
        page.route("https://raw.githubusercontent.com/**", lambda r: r.fulfill(status=200, content_type="application/json", body="{}"))
        base = f"chrome-extension://{ext_id}/app/app.html"
        # the profile open (set before the page: a change of it opens the app again)
        sw.evaluate("chrome.storage.local.set({ profile: 'Tester' })")
        page.goto(base)
        page.wait_for_timeout(500)
        page.screenshot(path=str(out / "01-setup.png"))

        # sandbox folders in OPFS
        page.evaluate("""async ([name, bgg]) => {
            const root = await navigator.storage.getDirectory();
            // the Graal folder with one profile, Tester (its folder: the config folder the stages read)
            await root.removeEntry('graal', { recursive: true }).catch(() => {});
            const graal = await root.getDirectoryHandle('graal', { create: true });
            const cfg = await (await graal.getDirectoryHandle('profiles', { create: true })).getDirectoryHandle('Tester', { create: true });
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
            await s.kvSet('configDir', graal);
            await s.kvSet('modelsRoot:Tester', models);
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

        T = Run(ctx=ctx, page=page, sw=sw, out=out, base=base, folder=folder, import_id=import_id)
        v = {"nbp_calls": nbp_calls}
        for name in run:
            print("STAGE", name, flush=True)
            STAGES[name].run(T, v)
        ctx.close()

    g = v.get
    report = {
        "stages": run,
        "bgg": {"suggestions": g("suggestions"), "autoTitle": g("auto_title"), "expSuggestions": g("exp_suggestions"), "autoTitleWithExpansion": g("auto_title_exp"), "autoFolder": g("auto_folder"),
                "find": {"results": (g("find_results") or [])[:4], "tab": g("find_tab"), "flashed": g("find_flash")}, "gameAfterPick": g("game_after_pick"), "games": (g("games_text") or "")[:500]},
        "stats": g("stats"), "panel": (g("panel_text") or "")[:600], "panelResults": g("results"), "panelAgain": g("again"),
        "makerworld": {"results": g("mw_results"), "filled": g("mw_filled")},
        "panelPages": {"modelPage": g("on_model_page"), "editPanel": g("edit_panel"), "afterUntick": g("unticked")},
        "sync": {"ask": (g("sync_ask") or "")[:300], "report": (g("sync_report") or "")[:900]},
        "languages": {"switch": g("lang_switch"), "gameNames": g("game_names"), "gamesJson": g("games_json_names"), "extraRow": g("extra_row"), "extrasSaved": g("extras_saved")},
        "capture": g("capture"),
        "missing": {"rows": g("missing_rows"), "badges": g("missing_badges")},
        "materials": {"line": g("materials_line"), "total": g("materials_total"), "off": g("materials_off")},
        "games2": {"tiles": g("games_tiles"), "tabs": g("games_tabs"), "preordered": g("preordered_tab"), "linked": g("linked"), "universal": g("universal_tab"), "wishlist": g("wishlist_tab"),
                   "sell": g("sell_tab"), "converted": g("converted_line"), "total": g("game_total"), "nbpCalls": g("nbp_calls")},
        "library": g("library"), "settings": g("settings_report"), "features": g("features_report"), "buy": g("buy_report"), "cards": g("cards_report"), "posts": g("posts_report"), "forumEditor": g("forum_editor"), "update": g("update"), "profiles": g("profiles"), "backups": g("backups_report"),
        "forum": {"check": g("forum_check"), "results": g("forum_results"),
                  "filled": {**g("forum_filled"), "message": g("forum_filled")["message"][:700]} if g("forum_filled") else None,
                  "plans": g("plans_saved"), "plansUi": g("plans_ui"), "template": g("tpl_forum")},
        "filled": g("filled"), "inserts": g("inserts_report"), "errors": ERRORS, "savedIds": [m["id"] for m in g("saved") or []],
    }
    (out / "report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    try:
        main()
    except Exception:
        print("PAGE ERRORS:", json.dumps(ERRORS, ensure_ascii=False, indent=1))
        raise
