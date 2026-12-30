// @ts-check
// Where a small box goes beside a line of a scrolled text (a link's box, a toolbar's address field).

/** Room kept to the window's edges, and between the box and its line (px). */
const EDGE = 8;
const GAP = 6;

/**
 * Under the line, above it when there's no room, always inside the window; not seen while the line is scrolled out of
 * its area (see-through, not hidden: a field in it keeps the focus and what you typed).
 * @param {{ left: number, top: number, bottom: number }} line
 * @param {{ width: number, height: number }} box
 * @param {{ top: number, bottom: number }} area
 * @param {{ width: number, height: number }} win
 * @returns {string} the box's style (position: fixed)
 */
export function besideStyle(line, box, area, win) {
  const left = Math.max(EDGE, Math.min(line.left, win.width - box.width - EDGE));
  const under = line.bottom + GAP;
  const above = line.top - GAP - box.height;
  const lowest = win.height - EDGE - box.height;
  const top = under <= lowest ? under : above >= EDGE ? above : Math.max(EDGE, lowest);
  const away = line.bottom < area.top || line.top > area.bottom;
  return `left:${Math.round(left)}px;top:${Math.round(top)}px${away ? ";opacity:0;pointer-events:none" : ""}`;
}

/**
 * Anything `el` is in scrolled, itself too, or the window resized. A scroll inside a component isn't heard outside its
 * shadow root, so each root on the way up is listened to. @param {Element} el @param {() => void} fn
 * @returns {() => void} stops it
 */
export function whenMoved(el, fn) {
  /** @type {(Node | Window)[]} */
  const on = [];
  for (let root = el.getRootNode(); root; root = root instanceof ShadowRoot ? root.host.getRootNode() : null)
    on.push(root);
  for (const x of on) x.addEventListener("scroll", fn, true);
  window.addEventListener("resize", fn);
  return () => {
    for (const x of on) x.removeEventListener("scroll", fn, true);
    window.removeEventListener("resize", fn);
  };
}
