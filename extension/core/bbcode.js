// @ts-check
// phpBB BBCode for the forum (gry-planszowe.pl). The forum's buttons offer: b, i, u, s, quote, code,
// list, list=, *, img, url, color, size, media, spoiler, user. [hr] does NOT work there.
import { escapeHtml } from "./md.js";

/** Inline markdown (**bold**, *italic*, [text](url)) -> BBCode. */
export function inlineBB(text) {
  let s = String(text ?? "");
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, "[url=$2]$1[/url]");
  s = s.replace(/\*\*(.+?)\*\*/g, "[b]$1[/b]");
  s = s.replace(/(^|[^*\w])\*(?!\s)(.+?)(?<!\s)\*(?!\w)/g, "$1[i]$2[/i]");
  return s;
}

/** One list item: first lines are the text, "- " lines become a nested list. */
function itemBB(text) {
  const main = [];
  const sub = [];
  for (const line of String(text ?? "").split(/\r?\n/)) {
    const m = line.match(/^\s*[-•]\s+(.*)$/);
    if (m && main.length) sub.push(m[1]);
    else if (line.trim()) main.push(line.trim());
  }
  let s = `[*]${inlineBB(main.join(" "))}`;
  if (sub.length) s += `\n[list]\n${sub.map((x) => `[*]${inlineBB(x)}`).join("\n")}\n[/list]`;
  return s;
}

export function listBB(items) {
  const xs = items.filter((x) => String(x ?? "").trim());
  return xs.length ? `[list]\n${xs.map(itemBB).join("\n")}\n[/list]` : "";
}

export function paragraphsBB(text) {
  return String(text ?? "")
    .split(/\r?\n\s*\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => p.split(/\r?\n/).map(inlineBB).join("\n"))
    .join("\n\n");
}

/* ---------- preview: BBCode -> HTML, only the tags we write plus the forum's common ones ---------- */

export function bbcodeToHtml(bb) {
  let s = escapeHtml(bb);
  const safe = (u) => (/^https?:\/\//i.test(u) ? u : "#");
  s = s.replace(
    /\[url=([^\]]+)\]([\s\S]*?)\[\/url\]/g,
    (m, u, t) => `<a href="${safe(u)}" target="_blank" rel="noopener noreferrer">${t}</a>`,
  );
  s = s.replace(
    /\[url\]([\s\S]*?)\[\/url\]/g,
    (m, u) => `<a href="${safe(u)}" target="_blank" rel="noopener noreferrer">${u}</a>`,
  );
  s = s.replace(/\[img\]([\s\S]*?)\[\/img\]/g, (m, u) => `<img src="${safe(u)}" alt="">`);
  for (const [tag, html] of [
    ["b", "strong"],
    ["i", "em"],
    ["u", "u"],
    ["s", "s"],
  ])
    s = s.replace(new RegExp(`\\[${tag}\\]([\\s\\S]*?)\\[\\/${tag}\\]`, "g"), `<${html}>$1</${html}>`);
  s = s.replace(
    /\[size=(\d+)\]([\s\S]*?)\[\/size\]/g,
    (m, n, t) => `<span style="font-size:${Math.min(Number(n), 200)}%">${t}</span>`,
  );
  s = s.replace(/\[color=(#[0-9a-f]{3,6}|[a-z]+)\]([\s\S]*?)\[\/color\]/gi, '<span style="color:$1">$2</span>');
  s = s.replace(/\[quote\]([\s\S]*?)\[\/quote\]/g, "<blockquote>$1</blockquote>");
  // newlines right inside lists / spoilers are layout, not line breaks
  s = s.replace(/\[list\]\n?/g, "<ul>").replace(/\n?\[\/list\]\n?/g, "</ul>");
  s = s.replace(/\[\*\]([\s\S]*?)(?=\n?\[\*\]|<\/ul>|<ul>)/g, "<li>$1</li>");
  s = s
    .replace(/\[spoiler\]\n?/g, '<details class="spoiler"><summary>Spoiler</summary>')
    .replace(/\n?\[\/spoiler\]\n?/g, "</details>");
  s = s.replace(/<\/li>\n/g, "</li>").replace(/\n/g, "<br>");
  return s;
}
