// @ts-check
// Tiny markdown subset used everywhere in templates and models:
//   **bold**, *italic*, [text](https://url), lines starting with "- " become a nested list.
// Paragraph text: blank line = new paragraph, single newline = <br>.

export function escapeHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function safeUrl(url) {
  const u = url.trim();
  return /^(https?:\/\/|mailto:)/i.test(u) ? u : null;
}

/** Inline markdown -> HTML (input is raw text, output is escaped HTML). */
export function inline(text) {
  let s = escapeHtml(text);
  // links first so their text can still contain bold
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, label, url) => {
    const u = safeUrl(url.replace(/&amp;/g, "&"));
    if (!u) return m;
    return `<a href="${escapeHtml(u)}" target="_blank" rel="noopener noreferrer nofollow">${label}</a>`;
  });
  s = s.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/(^|[^*\w])\*(?!\s)(.+?)(?<!\s)\*(?!\w)/g, "$1<em>$2</em>");
  return s;
}

/**
 * A list item's text as a tree: its first lines are its text, "- " lines items under it, and a "- " line indented
 * by two spaces more goes under the one before it ("Expansions:" then "  - Example Expansion").
 * @param {string} text -> { text, sub: [{ text, sub }] }
 * @returns {{ text: string, sub: any[] }}
 */
export function itemTree(text) {
  const root = { text: "", sub: [] };
  const main = [];
  /** the last item at each depth (0: the item itself) */
  const at = [root];
  for (const line of String(text ?? "").split(/\r?\n/)) {
    const m = line.match(/^(\s*)[-•]\s+(.*)$/);
    if (m && main.length) {
      // no deeper than one below the item before it
      const depth = Math.min(Math.floor(m[1].replace(/\t/g, "  ").length / 2) + 1, at.length);
      const node = { text: m[2], sub: [] };
      at[depth - 1].sub.push(node);
      at.length = depth;
      at.push(node);
    } else if (line.trim()) main.push(line.trim());
  }
  root.text = main.join(" ");
  return root;
}

/** One list item: first lines are the item text, "- " lines become a nested list (indented ones nested deeper). */
export function listItem(text) {
  const li = (/** @type {{ text: string, sub: any[] }} */ n) =>
    `<li><p>${inline(n.text)}</p>${n.sub.length ? `<ul>${n.sub.map(li).join("")}</ul>` : ""}</li>`;
  return li(itemTree(text));
}

export function list(items) {
  const xs = items.filter((x) => String(x ?? "").trim());
  return xs.length ? `<ul>${xs.map(listItem).join("")}</ul>` : "";
}

export function paragraphs(text) {
  return String(text ?? "")
    .split(/\r?\n\s*\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${p.split(/\r?\n/).map(inline).join("<br>")}</p>`)
    .join("");
}

/**
 * Replace {{var}} placeholders. Returns null if a required var is empty (the item should be skipped).
 * {{var?}} is optional: an empty value renders as nothing.
 */
export function fillVars(text, vars) {
  let missing = false;
  const out = String(text ?? "").replace(/\{\{\s*(\w+)(\?)?\s*\}\}/g, (m, k, opt) => {
    const v = vars[k];
    if (v === undefined || v === null || String(v).trim() === "") {
      if (!opt) missing = true;
      return "";
    }
    return String(v);
  });
  return missing ? null : out;
}

export function varsUsed(text) {
  return [...String(text ?? "").matchAll(/\{\{\s*(\w+)\??\s*\}\}/g)].map((m) => m[1]);
}

/** Plain text (for previews in lists, titles etc.). */
export function stripMd(text) {
  return String(text ?? "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/\*(.+?)\*/g, "$1");
}
