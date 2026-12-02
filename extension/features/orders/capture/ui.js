// Small building blocks of the capture panel's site profile editor (profile-editor.js); the review is components.

/** el("div", { className: "x" }, child, [children], null…) */
export function el(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k);
  return e;
}

export const r2 = (x) => Math.round(Number(x || 0) * 100) / 100;
export const fmt = (n, c) =>
  `${r2(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${c || ""}`.trim();
