// Runs on printables.com / makerworld.com / gry-planszowe.pl (forum), after dom.js, fill.js, attach.js and
// choose.js (the manifest loads them in that order; they share globalThis.__mgPublish). When a publish job is
// waiting, it shows the Graal panel (../panel.html, an iframe) and carries out its commands on the page's
// form (core/messages.js PUBLISH_PANEL). It only fills fields and attaches files: it never presses the site's
// final Publish / Submit button – it only watches it to record what you published.
(() => {
  if (window.__modelMakerLoaded) return;
  window.__modelMakerLoaded = true;
  const MG = (globalThis.__mgPublish ||= {});
  const { addTags, attach, choose, chooseChain, fillField, fillRich, fillText, pickPath } = MG;

  const SITE = location.hostname.includes("printables")
    ? "printables"
    : location.hostname.includes("gry-planszowe")
      ? "forum"
      : "makerworld";
  let frame = null;

  /* ---------- panel: open for a publish you started in Graal, a small launcher everywhere else ---------- */
  // pageInfo (lib/published.js) says what page this is: new, edit (of which model), a model page or other.
  let lib = null;
  const libReady = import(chrome.runtime.getURL("features/models/published.js")).then((m) => (lib = m));
  let launcher = null;
  let openedFor = ""; // the page the panel was opened for
  let collapsedHere = ""; // closed by the user on this page: stays a launcher until the page changes
  const JOB_FRESH_MS = 24 * 3600000; // a publish started in Graal opens the panel for a day

  const PANEL_STYLE = {
    position: "fixed",
    right: "16px",
    bottom: "16px",
    width: "340px",
    height: "560px",
    maxHeight: "calc(100vh - 32px)",
    border: "1px solid rgba(0,0,0,.2)",
    borderRadius: "12px",
    boxShadow: "0 8px 30px rgba(0,0,0,.25)",
    zIndex: "2147483646",
    background: "#fff",
    colorScheme: "normal",
  };

  function showPanel() {
    launcher?.remove();
    launcher = null;
    if (frame && document.documentElement.contains(frame) && openedFor === location.href) return;
    frame?.remove();
    frame = document.createElement("iframe");
    frame.src = chrome.runtime.getURL(
      `features/publish/panel.html?site=${SITE}&href=${encodeURIComponent(location.href)}`,
    );
    frame.allow = "clipboard-write";
    Object.assign(frame.style, PANEL_STYLE);
    document.documentElement.appendChild(frame);
    openedFor = location.href;
  }

  function showLauncher() {
    frame?.remove();
    frame = null;
    openedFor = "";
    if (launcher && document.documentElement.contains(launcher)) return;
    launcher = document.createElement("button");
    launcher.textContent = "MG";
    launcher.title = "Graal";
    Object.assign(launcher.style, {
      position: "fixed",
      right: "16px",
      bottom: "16px",
      width: "40px",
      height: "40px",
      borderRadius: "20px",
      border: "0",
      background: "#1f6f5c",
      color: "#fff",
      font: "600 13px system-ui, sans-serif",
      cursor: "pointer",
      zIndex: "2147483646",
      boxShadow: "0 4px 14px rgba(0,0,0,.25)",
      opacity: ".85",
    });
    launcher.onclick = () => ((collapsedHere = ""), showPanel());
    document.documentElement.appendChild(launcher);
  }

  async function evaluate() {
    await libReady;
    const info = lib.pageInfo(SITE, location.href);
    const job = (await chrome.storage.local.get(`job:${SITE}`))[`job:${SITE}`];
    // a new / edit page opens the panel only for a publish or update you started in Graal (Publish to…, Update), not
    // while you just browse the site; a job left from long ago doesn't count. Everything else gets the launcher.
    const started = !!job && Date.now() - (Date.parse(job.at || job.createdAt || "") || 0) < JOB_FRESH_MS;
    const wanted = started && (info.kind === "new" || info.kind === "edit");
    if (collapsedHere === location.href) return showLauncher();
    if (wanted) return showPanel();
    if (frame && openedFor === location.href) return; // opened from the launcher on this page
    showLauncher();
  }

  // SPA navigation: re-check when the address changes – told by Chrome's Navigation API (pushState included);
  // without it, a check every 700 ms
  let lastHref = location.href;
  const onAddress = () => {
    if (location.href === lastHref) return;
    lastHref = location.href;
    collapsedHere = "";
    pageChanged();
    evaluate();
  };
  if (globalThis.navigation?.addEventListener) {
    navigation.addEventListener("currententrychange", onAddress);
    navigation.addEventListener("navigatesuccess", onAddress);
  } else setInterval(onAddress, 700);
  evaluate();
  chrome.storage.onChanged.addListener((ch, area) => area === "local" && ch[`job:${SITE}`] && evaluate());

  /* ---------- recording a publish / update (you click the site's own button; Graal never does) ---------- */
  // The click is only noted (`submit:<site>`): a site that refuses the form (a missing field, a draft save that
  // stays) keeps you on it, and nothing is recorded. It becomes the result (`result:<site>:<model>`, which the app
  // writes to the model) once the site takes you off the form – or when you confirm it in the panel.
  const PENDING = `submit:${SITE}`;
  const PENDING_MS = 10 * 60000;

  document.addEventListener(
    "click",
    async (e) => {
      // one of the site's final buttons (dom.js finalButton: the same list Graal refuses to press)
      const b = MG.finalButton(e.target);
      if (!b || b === launcher || (frame && frame.contains(b))) return;
      const job = (await chrome.storage.local.get(`job:${SITE}`))[`job:${SITE}`];
      await libReady;
      const info = lib.pageInfo(SITE, location.href);
      if (!job?.modelId || (info.kind !== "new" && info.kind !== "edit")) return;
      const r = {
        modelId: job.modelId,
        site: SITE,
        mode: job.mode === "update" ? "update" : "new",
        at: new Date().toISOString(),
      };
      if (info.kind === "edit" && info.id) r.id = info.id;
      await chrome.storage.local.set({ [PENDING]: { ...r, from: location.href, clickedAt: Date.now() } });
      // the panel adds the files the site got (it has the job) and offers to confirm by hand
      frame?.contentWindow?.postMessage(
        { modelMaker: true, cmd: "submitted", key: PENDING },
        new URL(chrome.runtime.getURL("")).origin,
      );
    },
    true,
  );

  /**
   * A noted click becomes the result when the site has left the form (checked on each page load and address
   * change), or `byHand` (the panel's "It's saved"). The page the site lands on tells the new model's address.
   */
  async function confirmSubmit({ byHand = false } = {}) {
    const p = (await chrome.storage.local.get(PENDING))[PENDING];
    if (!p) return { ok: false, detail: "No click on the site's button to record." };
    if (Date.now() - p.clickedAt > PENDING_MS) {
      await chrome.storage.local.remove(PENDING);
      return { ok: false, detail: "The click was too long ago." };
    }
    await libReady;
    // the decision and the landing page's link: features/models/published.js submitResult (unit tested)
    const r = lib.submitResult(SITE, p, location.href, byHand);
    if (!r) return { ok: false, detail: "Still on the form." };
    await chrome.storage.local.set({ [`result:${SITE}:${r.modelId}`]: r });
    await chrome.storage.local.remove([PENDING, `job:${SITE}`]); // the job is done
    return { ok: true, detail: "Recorded." };
  }
  const pageChanged = () => confirmSubmit().catch((e) => console.warn("Graal: recording the publish", e));
  pageChanged();

  /* ---------- forum: your posts on this page ("Find my posts" in the panel) ---------- */
  function scanPosts() {
    const posts = [...document.querySelectorAll('div.post[id^="p"]')].map((p) => {
      const id = p.id.replace(/^p/, "");
      const author =
        (p.querySelector(".author .username, .author .username-coloured, .author a[href*='memberlist']") || {})
          .textContent || "";
      const time = p.querySelector(".author time, time")?.getAttribute("datetime") || "";
      const links = [...p.querySelectorAll(".content a[href]")].map((a) => a.href);
      return { id, url: `${location.origin}/viewtopic.php?p=${id}#p${id}`, author: author.trim(), time, links };
    });
    return { ok: true, posts, detail: `${posts.length} posts on this page` };
  }

  const COMMANDS = {
    fillText,
    fillRich,
    fillField,
    attach,
    addTags,
    choose,
    chooseChain,
    pickPath,
    scanPosts,
    confirmSubmit,
  };

  window.addEventListener("message", async (e) => {
    if (!frame || e.source !== frame.contentWindow || !e.data?.modelMaker) return;
    const { id, cmd, args } = e.data;
    if (cmd === "close") {
      // collapse to the launcher; the job stays for when you come back to its page
      collapsedHere = location.href;
      showLauncher();
      return;
    }
    if (cmd === "endJob") {
      await chrome.storage.local.remove(`job:${SITE}`);
      collapsedHere = location.href;
      showLauncher();
      return;
    }
    if (cmd === "navigate") {
      if (/^https:\/\//.test(args.url)) location.href = args.url;
      return;
    }
    if (cmd === "resize") {
      frame.style.height = args.minimized ? "48px" : "560px";
      return;
    }
    let result;
    try {
      result = COMMANDS[cmd] ? await COMMANDS[cmd](args) : { ok: false, detail: `Unknown command ${cmd}` };
    } catch (err) {
      result = { ok: false, detail: String(err?.message || err) };
    }
    frame.contentWindow.postMessage({ modelMaker: true, id, result }, new URL(chrome.runtime.getURL("")).origin);
  });
  // insidePanel (dom.js) asks for the panel's frame
  MG.panelFrame = () => frame;
})();
