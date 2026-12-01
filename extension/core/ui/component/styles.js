// Components' styles (constructable stylesheets, shared, never copied per element): every shadow root adopts
// [the page's sheet, the base sheet, its component's sheet]. The page's sheet is the page's own stylesheets (the app's
// app.css) read once, so buttons, badges, tabs and cards look the same inside a component as outside it.

let page = null;

/** The page's stylesheets as one constructable sheet (read on first use: the page has loaded them by then). */
export function pageSheet() {
    if (page) return page;
    page = new CSSStyleSheet();
    const rules = [];
    for (const s of document.styleSheets)
        try {
            for (const r of s.cssRules) if (!(r instanceof CSSImportRule)) rules.push(r.cssText);
        } catch {
            // a sheet from another origin: its rules can't be read
        }
    page.replaceSync(rules.join('\n'));
    return page;
}

/** What every component starts with: a block, unless its .css says otherwise. */
export const baseSheet = sheetOf(':host { display: block; }');

/** A component's .css as a sheet; url: where relative url(…) in it resolve from. */
export function sheetOf(css, url) {
    const s = new CSSStyleSheet(url ? { baseURL: String(url) } : undefined);
    s.replaceSync(css);
    return s;
}
