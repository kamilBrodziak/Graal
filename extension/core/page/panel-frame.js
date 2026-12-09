// A MyGrail panel inside a site's page: an iframe of one of the extension's pages, moved by its header, resized from
// its bottom corners, kept at the size and place you left it at (every site: the extension's storage, not the page's),
// and the messages between the panel and the page script that opened it. A classic script (no imports), injected
// before that page script, which calls globalThis.__mgPanelFrame(…). Used by the order capture panel
// (features/orders/page/shop.js) and the sale portal teaching panel (features/sell/page/teach.js).
(() => {
  const MIN_W = 440;
  const MIN_H = 420;

  /**
   * Opens a panel. opts: { src (the extension page's path and query), mark (the messages' marker key), name (the
   * frame's data-mg-<name> attribute and its grips' owner), rectKey (chrome.storage key of its size and place),
   * onCommand(cmd, args) -> the answer (may be a promise), onClose() }.
   * The frame's own commands (close, dragStart / dragMove / dragEnd, resizeStart, resetRect) are handled here.
   * -> { frame(): the iframe or null, ours(el): el is the panel, close() }
   */
  globalThis.__mgPanelFrame = function open(opts) {
    const { src, mark, name, rectKey } = opts;
    // an older copy of this panel left in the page (the extension was reloaded since): replaced
    document
      .querySelectorAll(`iframe[data-mg-${name}], div[data-mg-grip][data-mg-owner="${name}"]`)
      .forEach((e) => e.remove());
    let frame = document.createElement("iframe");
    frame.setAttribute(`data-mg-${name}`, "1");
    frame.src = chrome.runtime.getURL(src);
    Object.assign(frame.style, {
      position: "fixed",
      border: "1px solid #3b3641",
      borderRadius: "14px",
      boxShadow: "0 10px 40px rgba(0,0,0,.45)",
      zIndex: "2147483646",
      background: "#17151a",
      colorScheme: "normal",
    });
    const ours = (el) => !!frame && (el === frame || frame.contains(el));

    function placeDefault() {
      Object.assign(frame.style, {
        left: "auto",
        top: "auto",
        // in the window's bottom-right corner, no gap
        right: "0",
        bottom: "0",
        width: "min(520px, calc(100vw - 2px))",
        height: "min(920px, calc(100vh - 2px))",
        maxHeight: "none",
      });
      moveGrips();
    }

    /* resize grips in the page, over the panel's bottom corners (left and right) */
    const grips = [];
    function addGrips() {
      for (const side of ["left", "right"]) {
        const g = document.createElement("div");
        g.dataset.mgGrip = side;
        g.dataset.mgOwner = name;
        g.title = "Drag to resize (remembered)";
        const line = "rgba(173,165,181,.85)";
        Object.assign(g.style, {
          position: "fixed",
          width: "18px",
          height: "18px",
          zIndex: "2147483647",
          cursor: side === "left" ? "nesw-resize" : "nwse-resize",
          background: `linear-gradient(${side === "left" ? "225deg" : "135deg"}, transparent 50%, ${line} 50%, ${line} 56%, transparent 56%, transparent 68%, ${line} 68%, ${line} 74%, transparent 74%)`,
        });
        g.addEventListener("mousedown", (e) => {
          e.preventDefault();
          startResize({ x: e.clientX, y: e.clientY, side });
        });
        document.documentElement.appendChild(g);
        grips.push(g);
      }
      moveGrips();
    }
    function moveGrips() {
      if (!frame || !grips.length) return;
      const r = frame.getBoundingClientRect();
      const [l, rt] = grips;
      Object.assign(l.style, { left: `${r.left + 4}px`, top: `${r.bottom - 22}px` });
      Object.assign(rt.style, { left: `${r.right - 22}px`, top: `${r.bottom - 22}px` });
    }
    const removeGrips = () => grips.splice(0).forEach((g) => g.remove());

    /**
     * Your size and place: its distance from the window's bottom-right corner (as the default), so a window that
     * changes – the dev tools opened, zoomed in or out – keeps it in its corner and on screen. null: the default.
     */
    let saved = null;
    const onResize = () => {
      if (frame && saved) place(saved);
      else moveGrips();
    };
    addEventListener("resize", onResize);
    /** A saved rectangle ({ right, bottom, width, height }; an older { left, top, … } too), kept on screen. */
    function place(r) {
      const width = Math.max(MIN_W, Math.min(Number(r.width) || 0, innerWidth - 16));
      const height = Math.max(MIN_H, Math.min(Number(r.height) || 0, innerHeight - 16));
      const right = r.right != null ? Number(r.right) : innerWidth - (Number(r.left) || 0) - width;
      const bottom = r.bottom != null ? Number(r.bottom) : innerHeight - (Number(r.top) || 0) - height;
      saved = { right, bottom, width: Number(r.width) || width, height: Number(r.height) || height };
      Object.assign(frame.style, {
        left: "auto",
        top: "auto",
        // kept on screen with its border
        right: `${Math.min(Math.max(0, right || 0), Math.max(0, innerWidth - width - 2 * frame.clientLeft))}px`,
        bottom: `${Math.min(Math.max(0, bottom || 0), Math.max(0, innerHeight - height - 2 * frame.clientLeft))}px`,
        width: `${width}px`,
        height: `${height}px`,
      });
      moveGrips();
    }
    /** After a drag or a resize: remembered (every site), and anchored to the corner again. */
    function saveRect() {
      if (!frame) return;
      const r = frame.getBoundingClientRect();
      // its size without the border (the frame's width and height don't count it)
      const border = 2 * frame.clientLeft;
      const rect = {
        right: Math.round(innerWidth - r.right),
        bottom: Math.round(innerHeight - r.bottom),
        width: Math.round(r.width - border),
        height: Math.round(r.height - border),
      };
      place(rect);
      chrome.storage.local.set({ [rectKey]: rect }).catch(() => {});
    }
    function resetRect() {
      saved = null;
      chrome.storage.local.remove(rectKey).catch(() => {});
      placeDefault();
    }
    /** Resize from a bottom corner (side: left | right): a cover over the page follows the mouse until it's released. */
    /** x, y: where the press was, in the page's pixels (screen pixels differ when the page is zoomed) */
    function startResize({ x = null, y = null, side = "right" }) {
      const r = frame.getBoundingClientRect();
      Object.assign(frame.style, { left: `${r.left}px`, top: `${r.top}px`, right: "auto", bottom: "auto" });
      const cover = document.createElement("div");
      Object.assign(cover.style, { position: "fixed", inset: "0", zIndex: "2147483647", cursor: "nwse-resize" });
      document.documentElement.appendChild(cover);
      cover.style.cursor = side === "left" ? "nesw-resize" : "nwse-resize";
      cover.addEventListener("mousemove", (ev) => {
        if (x === null) [x, y] = [ev.clientX, ev.clientY];
        const dx = ev.clientX - x;
        const height = Math.max(MIN_H, Math.min(r.height + ev.clientY - y, innerHeight - r.top - 4));
        if (side === "left") {
          // the right edge stays: the left edge follows the mouse
          const width = Math.max(MIN_W, Math.min(r.width - dx, r.right - 4));
          Object.assign(frame.style, { left: `${r.right - width}px`, width: `${width}px`, height: `${height}px` });
        } else {
          const width = Math.max(MIN_W, Math.min(r.width + dx, innerWidth - r.left - 4));
          Object.assign(frame.style, { width: `${width}px`, height: `${height}px` });
        }
        moveGrips();
      });
      cover.addEventListener("mouseup", () => (cover.remove(), saveRect()));
    }

    /**
     * Dragging the header: the press and the moves come from the panel's frame (it keeps the mouse while the button
     * is down) as points inside it; a cover over the page takes the moves that reach the page. Either way the panel's
     * corner follows the pointer at the spot you pressed – in the page's pixels, so zoom doesn't matter.
     */
    let drag = null;
    function startDrag({ cx = 0, cy = 0 } = {}) {
      const r = frame.getBoundingClientRect();
      Object.assign(frame.style, { left: `${r.left}px`, top: `${r.top}px`, right: "auto", bottom: "auto" });
      const cover = document.createElement("div");
      Object.assign(cover.style, { position: "fixed", inset: "0", zIndex: "2147483647", cursor: "move" });
      document.documentElement.appendChild(cover);
      const border = frame.clientLeft;
      drag = { cx, cy, cover };
      cover.addEventListener("mousemove", (ev) => dragTo(ev.clientX - border - cx, ev.clientY - border - cy));
      cover.addEventListener("mouseup", endDrag);
    }
    /** a move inside the panel's frame: the pointer is at (cx, cy) in it, so its corner moves by what that differs */
    function dragMove({ cx, cy }) {
      if (!drag) return;
      const r = frame.getBoundingClientRect();
      dragTo(r.left + cx - drag.cx, r.top + cy - drag.cy);
    }
    function dragTo(left, top) {
      Object.assign(frame.style, {
        left: `${Math.min(Math.max(0, left), innerWidth - 60)}px`,
        top: `${Math.min(Math.max(0, top), innerHeight - 40)}px`,
      });
      moveGrips();
    }
    function endDrag() {
      if (!drag) return;
      drag.cover.remove();
      drag = null;
      saveRect();
    }

    function close() {
      removeEventListener("message", onMessage);
      removeEventListener("resize", onResize);
      frame?.remove();
      frame = null;
      removeGrips();
      opts.onClose?.();
    }

    async function onMessage(e) {
      if (!frame || e.source !== frame.contentWindow || !e.data?.[mark]) return;
      const { id, cmd } = e.data;
      const a = e.data.args || {};
      if (cmd === "close") return close();
      if (cmd === "dragStart") return startDrag(a);
      if (cmd === "dragMove") return dragMove(a);
      if (cmd === "dragEnd") return endDrag();
      if (cmd === "resizeStart") return startResize(a);
      if (cmd === "resetRect") return resetRect();
      // a failure goes back to the panel (it shows it) instead of leaving it waiting
      let result;
      try {
        result = await opts.onCommand(cmd, a);
      } catch (err) {
        result = { __error: err?.message || String(err) };
      }
      frame?.contentWindow?.postMessage({ [mark]: true, id, result }, new URL(chrome.runtime.getURL("")).origin);
    }
    addEventListener("message", onMessage);

    placeDefault();
    document.documentElement.appendChild(frame);
    addGrips();
    chrome.storage.local
      .get(rectKey)
      .then((x) => x[rectKey] && frame && place(x[rectKey]))
      .catch(() => {});
    return { frame: () => frame, ours, close };
  };
})();
