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

/** One list item: first lines are the item text, "- " lines become a nested list. */
export function listItem(text) {
  const lines = String(text ?? "").split(/\r?\n/);
  const main = [];
  const sub = [];
  for (const line of lines) {
    const m = line.match(/^\s*[-•]\s+(.*)$/);
    if (m && main.length) sub.push(m[1]);
    else if (line.trim()) main.push(line.trim());
  }
  let html = `<li><p>${inline(main.join(" "))}</p>`;
  if (sub.length) html += `<ul>${sub.map((x) => `<li><p>${inline(x)}</p></li>`).join("")}</ul>`;
  return html + "</li>";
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
