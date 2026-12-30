// The rich editor on a phpBB forum's pages: put in by background.js on the forums you recognised (Settings ›
// Features; registered for each forum's pages, and right after you recognise one). Every BBCode box the page has –
// a new topic, a reply, an edit, a private message, a signature, a quick reply that opens later – gets the editor
// (../editor/editor.html, an iframe) in place of the forum's buttons; the forum's box stays, hidden, and always holds
// your text as BBCode, so the forum's own Preview, drafts, sending and Graal's publish panel work as before.
// It reads what the page offers (its tags, sizes, smilies, whether [img] and links are on, its @mention lookup) and
// answers the editor's requests: the form's fields, the forum's preview (never an action that posts, sends or saves
// a draft: refused here too) and name lookups – on the forum's own address only. It never clicks anything.
(() => {
  if (window.__mgForumEditor) {
    try {
      window.__mgForumEditor.dispose();
    } catch {}
  }
  const MARK = "mgForum";
  // raise it with any change here, and editor/editor-data.js PAGE_SCRIPT with it: an editor newer than the copy
  // running on the page (Chrome keeps a page's script until Graal is reloaded) says so
  const VERSION = 7;
  const EDITOR_PAGE = "features/forum-editor/editor/editor.html";
  const EXT_ORIGIN = new URL(chrome.runtime.getURL("")).origin;
  // features/forum-editor/requests.js FORBIDDEN: a request holding one of these is refused
  const FORBIDDEN = ["post", "submit", "save", "load", "cancel", "delete", "draft_loaded", "add_file", "delete_file"];
  const boxes = new Map(); // textarea -> { frame, wrap, hidden: [[el, display]], last, id }
  let seq = 0;
  let observer = null;
  let poll = null;
  let rescan = null;
  let lang = "en"; // the app's language, for the one button this script draws
  let quoteSpoilerOver = 0; // Settings › Features: a quoted post longer than this goes into a spoiler
  let resources = null; // the forum's smilies and stylesheets, loaded here once (a promise)

  /* ---------- what the page offers (its inline scripts and the forum's buttons) ---------- */
  const inline = () =>
    Array.from(document.querySelectorAll("script:not([src])"))
      .map((s) => s.textContent || "")
      .join("\n");
  // a page variable's value, its JavaScript escapes undone (phpBB writes '\/app.php\/mentionloc')
  const scriptVar = (src, name) => {
    const m = new RegExp(`var\\s+${name}\\s*=\\s*(?:'((?:[^'\\\\]|\\\\.)*)'|"((?:[^"\\\\]|\\\\.)*)"|(\\d+))`).exec(src);
    return m ? (m[1] ?? m[2] ?? m[3]).replace(/\\(.)/g, "$1") : null;
  };
  function pageInfo(src) {
    const tags = [];
    const arr = /bbtags\s*=\s*new\s+Array\(([^)]*)\)|bbtags\s*=\s*\[([^\]]*)\]/.exec(src);
    for (const m of (arr?.[1] ?? arr?.[2] ?? "").matchAll(/'\[([a-z][a-z0-9_]*)=?\]'|"\[([a-z][a-z0-9_]*)=?\]"/gi)) {
      const t = (m[1] || m[2]).toLowerCase();
      if (!tags.includes(t)) tags.push(t);
    }
    const buttons = Array.from(document.querySelectorAll(".format-buttons button, .format-buttons input[type=button]"));
    // buttons a forum adds outside phpBB's list (gry-planszowe.pl's [media]): bbfontstyle('[media]', '[/media]')
    for (const btn of buttons) {
      const t = /bbfontstyle\(\s*'\[([a-z][a-z0-9_]*)/i.exec(btn.getAttribute("onclick") || "")?.[1]?.toLowerCase();
      if (t && !tags.includes(t)) tags.push(t);
    }
    // no buttons (a quick reply without them): nothing is known to be off
    const named = (re) =>
      buttons.length
        ? buttons.some((b) => re.test(`${b.className} ${b.name} ${b.getAttribute("onclick") || ""}`))
        : null;
    const sizeSel = document.querySelector(".format-buttons select[name=addbbcode20], select.bbcode-size");
    const smilies = [];
    for (const a of document.querySelectorAll(
      "#smiley-box a[onclick*='insert_text'], .smiley-box a[onclick*='insert_text']",
    )) {
      const code = /insert_text\('((?:[^'\\]|\\.)*)'/
        .exec(a.getAttribute("onclick") || "")?.[1]
        ?.replace(/\\(.)/g, "$1");
      const img = a.querySelector("img");
      if (code && img && !smilies.some((s) => s.code === code))
        smilies.push({ code, src: img.src, url: img.src, title: img.title || img.alt || code });
    }
    const mentionUrl = scriptVar(src, "U_AJAX_MENTION_URL");
    return {
      tags,
      // phpBB draws these buttons only when the page allows them
      img: named(/bbcode-img|addbbcode14\b/),
      url: named(/bbcode-url|addbbcode16\b/),
      flash: named(/bbcode-flash|addbbcode18\b/),
      color: named(/bbcode-color|bbpalette/),
      sizes: sizeSel
        ? Array.from(sizeSel.options).map((o) => ({ value: o.value, text: o.text.trim(), on: o.selected }))
        : [],
      smilies,
      lang: document.documentElement.lang || "",
      mention: mentionUrl
        ? { url: new URL(mentionUrl, location.href).href, min: Number(scriptVar(src, "MIN_MENTION_LENGTH")) || 1 }
        : null,
      sheets: Array.from(document.querySelectorAll("link[rel=stylesheet]"))
        .map((l) => l.href)
        .filter((h) => sameSite(h)),
    };
  }

  /*
   * The forum's own files, for the editor's frame: a forum behind Cloudflare refuses them to another site's frame
   * (its bot check's cookie doesn't go there), so they're read here, on the forum's page – the smilies as data
   * addresses, the stylesheets as one text (their @imports put in, their addresses made absolute).
   */
  async function loadResources(info) {
    const started = Date.now();
    const seen = new Set();
    const failed = [];
    const [smilies, sheets] = await Promise.all([
      Promise.all(info.smilies.map(async (s) => ({ ...s, src: await smileyCopy(s.url, failed) }))),
      Promise.all(info.sheets.map((h) => sheetText(h, 0, seen, failed))),
    ]);
    const css = await ownFonts(sheets.join("\n"), failed);
    const res = { smilies, css: css.length > 2500000 ? "" : css };
    // what was loaded, on the editor's box (a look in the page's elements says it when something's missing)
    const copied = smilies.filter((s) => s.src.startsWith("data:")).length;
    const note = `smilies ${copied}/${smilies.length}, styles ${seen.size} files (${res.css.length} characters), ${Date.now() - started} ms${failed.length ? `; failed: ${failed.slice(0, 5).join(", ")}` : ""}`;
    for (const b of boxes.values()) {
      b.wrap.setAttribute("data-mg-loaded", note);
      b.frame.contentWindow?.postMessage({ [MARK]: true, push: "resources", ...res }, EXT_ORIGIN);
    }
    return res;
  }
  /** A smiley as a data address: fetched, or else drawn from the picture the page already shows (its first frame). */
  async function smileyCopy(u, failed) {
    const got = await dataUrl(u, failed);
    if (got.startsWith("data:")) return got;
    const img = [...document.querySelectorAll("img")].find((i) => i.src === u && i.complete && i.naturalWidth);
    if (!img) return got;
    try {
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext("2d").drawImage(img, 0, 0);
      return c.toDataURL("image/png");
    } catch (e) {
      failed.push(`${u.split("/").pop()} (${e?.name || "canvas"})`);
      return got;
    }
  }
  // the editor starts without them if the forum is slow (its pictures then as the page has them)
  const atMost = (promise, ms, fallback) =>
    Promise.race([promise, new Promise((done) => setTimeout(() => done(fallback), ms))]);
  /** A file of the forum's, given up after 8 s (one slow file doesn't hold up the rest). */
  async function fetchSoon(u) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 8000);
    try {
      return await fetch(u, { credentials: "same-origin", signal: ctl.signal });
    } finally {
      clearTimeout(timer);
    }
  }
  async function dataUrl(u, failed = []) {
    if (!sameSite(u)) return u;
    try {
      const r = await fetchSoon(u);
      if (!r.ok) {
        failed.push(`${u.split("/").pop()} ${r.status}`);
        return u;
      }
      const blob = await r.blob();
      return await new Promise((done) => {
        const fr = new FileReader();
        fr.onload = () => done(String(fr.result));
        fr.onerror = () => done(u);
        fr.readAsDataURL(blob);
      });
    } catch (e) {
      failed.push(`${u.split("/").pop()} (${e?.message || e})`);
      return u;
    }
  }
  /*
   * The forum's fonts (its icons: the quote mark, the arrow up to a quoted post) as data addresses: the frame may not
   * load a font from the forum's site. One format per font (woff2 first), each file read once.
   */
  async function ownFonts(css, failed) {
    const FACE = /@font-face\s*\{[^}]*\}/g;
    const faces = [...css.matchAll(FACE)].map((m) => m[0]);
    const pick = (face) => {
      const urls = [...face.matchAll(/url\("([^"]+)"\)\s*(?:format\(\s*["']?([\w-]+)["']?\s*\))?/g)];
      const rank = (m) =>
        ["woff2", "woff", "truetype", "opentype"].indexOf(
          m[2] || (/\.woff2(\?|#|$)/.test(m[1]) ? "woff2" : /\.woff(\?|#|$)/.test(m[1]) ? "woff" : "truetype"),
        );
      const ok = urls.filter((m) => sameSite(m[1]) && rank(m) >= 0).sort((x, y) => rank(x) - rank(y));
      return ok[0] || null;
    };
    const files = new Map();
    for (const f of faces) {
      const m = pick(f);
      if (m && !files.has(m[1]) && files.size < 12) files.set(m[1], null);
    }
    await Promise.all([...files.keys()].map(async (u) => files.set(u, await dataUrl(u, failed))));
    return css.replace(FACE, (face) => {
      const m = pick(face);
      const data = m && files.get(m[1]);
      if (!data || !data.startsWith("data:")) return face;
      const format = m[2] ? ` format("${m[2]}")` : "";
      return face.replace(/src\s*:[^;}]*(;|(?=\}))/g, "").replace(/\}$/, `;src:url("${data}")${format}}`);
    });
  }

  async function sheetText(href, depth, seen, failed = []) {
    if (seen.has(href) || depth > 3 || !sameSite(href)) return "";
    seen.add(href);
    let css;
    try {
      const r = await fetchSoon(href);
      if (!r.ok) {
        failed.push(`${href.split("/").pop().split("?")[0]} ${r.status}`);
        return "";
      }
      css = await r.text();
    } catch (e) {
      failed.push(`${href.split("/").pop().split("?")[0]} (${e?.message || e})`);
      return "";
    }
    const abs = (u) => {
      try {
        return new URL(u, href).href;
      } catch {
        return u;
      }
    };
    css = css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (m, q, u) => (/^data:/i.test(u) ? m : `url("${abs(u)}")`));
    // @import url("…"); or @import "…"; – put in where it stood
    const IMPORT = /@import\s+(?:url\(\s*)?["']?([^"')\s;]+)["']?\s*\)?[^;]*;/g;
    const found = [...css.matchAll(IMPORT)];
    const inner = await Promise.all(found.map((m) => sheetText(abs(m[1]), depth + 1, seen, failed)));
    let out = "";
    let pos = 0;
    found.forEach((m, i) => {
      out += css.slice(pos, m.index) + inner[i];
      pos = m.index + m[0].length;
    });
    return out + css.slice(pos);
  }

  /* ---------- the BBCode boxes ---------- */
  function candidates(src) {
    const textName = scriptVar(src, "text_name") || "message";
    const formName = scriptVar(src, "form_name");
    const out = [];
    for (const ta of document.querySelectorAll("textarea")) {
      if (boxes.has(ta) || !ta.form) continue;
      if (![textName, "message", "signature"].includes(ta.name)) continue;
      // a box with the forum's BBCode buttons (or its form named as the editor's)
      const hasButtons =
        !!ta.form.querySelector(".format-buttons") ||
        ta.form.id === "qr_postform" ||
        (formName && (ta.form.id === formName || ta.form.name === formName));
      if (hasButtons) out.push(ta);
    }
    return out;
  }
  function attach(ta, info) {
    const id = `b${++seq}`;
    const hidden = [];
    const hide = (el) => {
      if (!el || hidden.some(([x]) => x === el)) return;
      hidden.push([el, el.style.display]);
      el.style.display = "none";
    };
    const scope = ta.form;
    hide(scope.querySelector(".format-buttons"));
    hide(scope.querySelector("#colour_palette"));
    hide(scope.querySelector("#smiley-box, .smiley-box"));
    hide(ta);
    const box = ta.closest(".message-box") || ta.parentElement;
    const boxWidth = box.style.width;
    box.style.width = "100%";
    const wrap = document.createElement("div");
    wrap.setAttribute("data-mg-forum-editor", id);
    Object.assign(wrap.style, {
      width: "100%",
      height: "560px",
      minHeight: "320px",
      resize: "vertical",
      overflow: "hidden",
      borderRadius: "8px",
      margin: "4px 0",
    });
    const frame = document.createElement("iframe");
    frame.src = chrome.runtime.getURL(`${EDITOR_PAGE}#${id}`);
    Object.assign(frame.style, { width: "100%", height: "100%", border: "0", display: "block", colorScheme: "normal" });
    wrap.appendChild(frame);
    ta.insertAdjacentElement("beforebegin", wrap);
    // the title as wide as the editor below it
    const subject = scope.querySelector("input[name=subject]");
    const subjectWidth = subject?.style.width ?? "";
    if (subject) subject.style.width = "100%";
    const b = { id, frame, wrap, hidden, box, boxWidth, subject, subjectWidth, last: ta.value, ta, info };
    boxes.set(ta, b);
    // a change made outside the editor (the forum's own scripts, Graal's publish panel typing in)
    ta.addEventListener("input", (b.onInput = () => outside(b)));
  }

  /*
   * The forum's own box and buttons (to edit the BBCode as the forum has it, or when something in Graal's editor
   * doesn't work: the forum's @mentions, its smilies), with a button of Graal's above them going back. The editor
   * keeps following the box meanwhile. The button is Graal's own: nothing of the forum's is clicked.
   */
  function native(b) {
    b.wrap.style.display = "none";
    for (const [el, display] of b.hidden) el.style.display = display;
    // the forum's own layout back (its smilies beside the box)
    b.box.style.width = b.boxWidth;
    if (!b.back) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.setAttribute("data-mg-forum-back", b.id);
      btn.textContent = lang === "pl" ? "← Edytor Graala" : "← Graal's editor";
      Object.assign(btn.style, {
        margin: "4px 0",
        padding: "4px 12px",
        borderRadius: "6px",
        border: "1px solid #1f6f5c",
        background: "#1f6f5c",
        color: "#fff",
        cursor: "pointer",
        font: "13px system-ui, sans-serif",
      });
      btn.addEventListener("click", () => graal(b));
      b.back = btn;
    }
    // above the forum's buttons (the first thing hidden), else above the box
    const top = b.hidden[0]?.[0] && b.hidden[0][0] !== b.ta ? b.hidden[0][0] : b.wrap;
    top.insertAdjacentElement("beforebegin", b.back);
    b.back.style.display = "";
    b.ta.focus();
  }
  function graal(b) {
    for (const [el] of b.hidden) el.style.display = "none";
    b.box.style.width = "100%";
    b.back.style.display = "none";
    b.returning = true;
    b.wrap.style.display = "";
    outside(b);
    b.returning = false;
  }

  /** byPage: changed while Graal's editor shows, so not typed by you in the forum's box. */
  function outside(b) {
    if (b.ta.value === b.last) return;
    b.last = b.ta.value;
    const byPage = b.wrap.style.display !== "none" && !b.returning;
    b.frame.contentWindow?.postMessage({ [MARK]: true, push: "source", text: b.ta.value, byPage }, EXT_ORIGIN);
  }

  /* ---------- the forum's Postimages button ("Add image to post") ---------- */
  const POSTIMAGES = "https://postimages.org";
  /**
   * Graal's Picture button does what it does, putting the picture at the caret: the forum's own row goes while the
   * editor shows (it comes some time after the page). Its script marks the box it serves.
   */
  function findUploader(b) {
    if (b.uploader || !b.ta.dataset.postimg) return;
    b.uploader = true;
    const row = [...b.ta.parentNode.children].find((el) => el.querySelector(':scope > img + a[role="button"]'));
    if (row) {
      b.hidden.push([row, row.style.display]);
      if (b.wrap.style.display !== "none") row.style.display = "none";
    }
    b.frame.contentWindow?.postMessage({ [MARK]: true, push: "uploader" }, EXT_ORIGIN);
  }

  /**
   * Postimages' upload window, opened as its script does: you choose the files there (its terms allow no uploads by a
   * program). Their BBCode comes back in one of two ways: a message to this page (uploaded), or the window comes back to
   * the forum, where Postimages' script adds it to the box with this id and closes the window (outside() sees it).
   */
  function openUpload(b) {
    const src = [...document.scripts].map((s) => s.src).find((u) => /postim/i.test(u)) || "";
    const options = (src.split("/").pop() || "").replace(/\.js.*$/, "").split("-");
    const params = new URLSearchParams({
      mode: options[0] || "phpbb3",
      areaid: b.ta.dataset.postimg,
      hash: "1",
      pm: "1",
      lang: lang === "pl" ? "polish" : "english",
      code: options.includes("hotlink") ? "hotlink" : "thumb",
      // (encoded twice, as its script sends it)
      forumurl: encodeURIComponent(location.href),
    });
    b.upload?.close();
    b.upload = window.open(
      `${POSTIMAGES}/upload?${params}`,
      b.ta.dataset.postimg,
      "scrollbars=1,resizable=1,width=690,height=620",
    );
    return !!b.upload;
  }

  /** What Postimages' window sends back: only from the window opened here. */
  function uploaded(e) {
    const b = [...boxes.values()].find((x) => x.upload && x.upload === e.source);
    if (!b || e.data?.id !== b.ta.dataset.postimg || typeof e.data.message !== "string") return;
    let text = e.data.message;
    try {
      text = decodeURIComponent(text);
    } catch {
      // (a stray % in it: as it is)
    }
    b.frame.contentWindow?.postMessage({ [MARK]: true, push: "uploaded", text }, EXT_ORIGIN);
  }

  function scan() {
    const src = inline();
    const found = candidates(src);
    if (!found.length) return;
    const info = pageInfo(src);
    resources ||= loadResources(info);
    for (const ta of found) attach(ta, info);
  }

  /* ---------- the editor's requests ---------- */
  const boxOfFrame = (win) => [...boxes.values()].find((b) => b.frame.contentWindow === win);
  const sameSite = (u) => {
    try {
      return new URL(u, location.href).origin === location.origin;
    } catch {
      return false;
    }
  };
  async function command(b, cmd, a) {
    if (cmd === "init")
      return {
        ...b.info,
        v: VERSION,
        // replying with a quote, as the forum opened it (not the page its Preview gives back, with your edits)
        quoting: /[?&]mode=quote\b/.test(location.search) && !document.querySelector("#preview"),
        quoteSpoilerOver,
        // the editor starts without them after a moment; they follow when they come (push "resources")
        ...(await atMost(resources, 2500, {})),
        text: b.ta.value,
        uploader: !!b.uploader,
        textName: b.ta.name,
        host: location.host,
        origin: location.origin,
        href: location.href,
      };
    if (cmd === "change") {
      b.last = String(a.text ?? "");
      b.ta.value = b.last;
      // the forum's scripts that follow the box (a character count) see it
      b.ta.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    }
    if (cmd === "upload") return openUpload(b);
    if (cmd === "native") {
      native(b);
      return true;
    }
    if (cmd === "fields") {
      const out = [];
      for (const [k, v] of new FormData(b.ta.form)) if (typeof v === "string") out.push([k, v]);
      return out;
    }
    if (cmd === "post") {
      const body = a.body || [];
      if (body.some(([k]) => FORBIDDEN.includes(k))) return { __error: "refused: a request that would post" };
      const url = new URL(b.ta.form.getAttribute("action") || location.href, location.href).href;
      if (!sameSite(url)) return { __error: "refused: another site" };
      return send(url, { method: "POST", body: new URLSearchParams(body) });
    }
    if (cmd === "get") {
      if (!sameSite(a.url)) return { __error: "refused: another site" };
      return send(new URL(a.url, location.href).href, {
        method: "GET",
        headers: { "X-Requested-With": "XMLHttpRequest" },
      });
    }
    return { __error: `unknown command ${cmd}` };
  }
  async function send(url, init) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 20000);
    try {
      const r = await fetch(url, { ...init, credentials: "same-origin", redirect: "follow", signal: ctl.signal });
      return { status: r.status, text: await r.text() };
    } catch (e) {
      return { status: 0, text: String(e?.message || e) };
    } finally {
      clearTimeout(timer);
    }
  }
  async function onMessage(e) {
    if (e.origin === POSTIMAGES) return uploaded(e);
    if (e.origin !== EXT_ORIGIN || !e.data?.[MARK] || !e.data.cmd) return;
    const b = boxOfFrame(e.source);
    if (!b) return;
    let result;
    try {
      result = await command(b, e.data.cmd, e.data.args || {});
    } catch (err) {
      result = { __error: err?.message || String(err) };
    }
    e.source.postMessage({ [MARK]: true, id: e.data.id, result }, EXT_ORIGIN);
  }

  function dispose() {
    removeEventListener("message", onMessage);
    observer?.disconnect();
    clearInterval(poll);
    clearTimeout(rescan);
    chrome.storage.onChanged.removeListener(onStorage);
    for (const b of boxes.values()) {
      b.wrap.remove();
      b.back?.remove();
      b.ta.removeEventListener("input", b.onInput);
      b.box.style.width = b.boxWidth;
      if (b.subject) b.subject.style.width = b.subjectWidth;
      for (const [el, display] of b.hidden) el.style.display = display;
    }
    boxes.clear();
    delete window.__mgForumEditor;
  }

  async function start() {
    const { appFeatures, forumProfiles } = await chrome.storage.local.get(["appFeatures", "forumProfiles"]);
    lang = appFeatures?.lang === "pl" ? "pl" : "en";
    quoteSpoilerOver = Number(appFeatures?.quoteSpoilerOver) || 0;
    const p = forumProfiles?.[location.host];
    if (!appFeatures?.forumEditor || !p || p.removed) return;
    addEventListener("message", onMessage);
    scan();
    // boxes that appear later (a quick reply opened, an edit loaded in place)
    observer = new MutationObserver(() => {
      clearTimeout(rescan);
      rescan = setTimeout(scan, 300);
    });
    observer.observe(document.body, { childList: true, subtree: true });
    // a change made by a script that doesn't send "input" (setting .value)
    poll = setInterval(
      () =>
        boxes.forEach((b) => {
          outside(b);
          findUploader(b);
        }),
      700,
    );
  }

  window.__mgForumEditor = { dispose };
  // the editor turned off (Settings › Features) or this forum taken off: back to the forum's own editor
  function onStorage(ch, area) {
    if (area !== "local" || (!ch.appFeatures && !ch.forumProfiles)) return;
    const on = ch.appFeatures ? ch.appFeatures.newValue?.forumEditor : undefined;
    const p = ch.forumProfiles?.newValue?.[location.host];
    if (on === false || (ch.forumProfiles && (!p || p.removed))) dispose();
  }
  chrome.storage.onChanged.addListener(onStorage);
  start();
})();
