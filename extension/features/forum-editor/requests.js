// @ts-check
// What the rich editor asks a forum, and how often (limits.json). The forum's own preview: the posting form's
// fields with your text and the preview action – never the action that posts, sends, or saves a draft
// (previewBody refuses them; the page script checks it again). Testing tags you used that the editor doesn't know
// ("Teach these"): all of them in one preview, each between its own markers. Pure: the editor page (editor/) does
// the waiting and the asking.
import LIMITS from "./limits.json" with { type: "json" };

export { LIMITS };

/** Form fields that would post, send, save or throw away: never part of a request. */
export const FORBIDDEN = [
  "post",
  "submit",
  "save",
  "load",
  "cancel",
  "delete",
  "draft_loaded",
  "add_file",
  "delete_file",
];

/**
 * The fields of a preview request: the form's own (its token and times), your text instead of the box's, and the
 * preview action. A topic without a subject gets one (phpBB shows no preview without it).
 * @param {[string, string][]} fields the form's fields as the page has them
 * @param {{ text: string, textName?: string, subject?: string }} what
 * @returns {[string, string][]}
 */
export function previewBody(fields, { text, textName = "message", subject = "Preview" }) {
  /** @type {[string, string][]} */
  const out = [];
  let hasText = false;
  for (const [k, v] of fields || []) {
    if (FORBIDDEN.includes(k) || k === "preview") continue;
    if (k === textName) {
      if (!hasText) out.push([k, text]);
      hasText = true;
      continue;
    }
    out.push([k, k === "subject" && !String(v).trim() ? subject : String(v)]);
  }
  if (!hasText) out.push([textName, text]);
  out.push(["preview", "1"]);
  return out;
}

/** True when a request's fields hold an action that posts or saves (the page script's own check). @param {[string, string][]} body */
export const postsSomething = (body) => (body || []).some(([k]) => FORBIDDEN.includes(k));

/* ---------- how often ---------- */

/**
 * The forum's request log, kept per forum (chrome.storage `forumRequests:<host>`): when requests were made, and
 * until when to wait after a refusal.
 * @typedef {{ times: number[], backoffUntil: number, strikes: number }} RequestLog
 */

/** @returns {RequestLog} */
export const emptyLog = () => ({ times: [], backoffUntil: 0, strikes: 0 });

/**
 * How long to wait before the next request of this kind (0: now), and why.
 * @param {RequestLog | null | undefined} log @param {"preview" | "lookup"} kind @param {number} now
 * @returns {{ wait: number, why: "" | "gap" | "minute" | "backoff" }}
 */
export function waitFor(log, kind, now, limits = LIMITS) {
  const l = log || emptyLog();
  if (l.backoffUntil > now) return { wait: l.backoffUntil - now, why: "backoff" };
  const { gapMs, perMinute } = limits[kind];
  const recent = (l.times || []).filter((t) => now - t < 60000);
  const last = Math.max(0, ...recent);
  // the gap since the last request of either kind (a preview right after a lookup waits the preview's gap)
  if (last && now - last < gapMs) return { wait: gapMs - (now - last), why: "gap" };
  if (recent.length >= perMinute) return { wait: Math.min(...recent) + 60000 - now, why: "minute" };
  return { wait: 0, why: "" };
}

/**
 * The log after a request: noted, and a refusal sets the wait (it grows with refusals in a row).
 * @param {RequestLog | null | undefined} log @param {number} now @param {"ok" | "refused" | "failed"} outcome
 * @returns {RequestLog}
 */
export function noteRequest(log, now, outcome, limits = LIMITS) {
  const l = log || emptyLog();
  const times = [...(l.times || []).filter((t) => now - t < 60000), now];
  if (outcome === "ok") return { times, backoffUntil: 0, strikes: 0 };
  const strikes = (l.strikes || 0) + 1;
  const steps = limits.backoffMs;
  return { times, backoffUntil: now + steps[Math.min(strikes, steps.length) - 1], strikes };
}

/**
 * What a forum's answer means: "ok", "refused" (too many requests, a bot check, a flood message: wait) or "failed".
 * @param {number} status @param {string} text the answer's body
 * @returns {"ok" | "refused" | "failed"}
 */
export function answerKind(status, text) {
  const t = String(text || "").slice(0, 20000);
  if (status === 429 || status === 503) return "refused";
  if (/cf-chl|challenge-platform|<title>\s*Just a moment/i.test(t)) return "refused";
  if (status >= 400 || !status) return "failed";
  // phpBB's flood control ("You cannot make another post so soon"; Polish: "Nie możesz … tak szybko")
  if (/class="error"[^>]*>[^<]*(?:so soon|flood|tak szybko|odczekaj)/i.test(t)) return "refused";
  return "ok";
}

/* ---------- Teach these: tags tried on the forum ---------- */

const mark = (/** @type {number} */ i, /** @type {string} */ side) => `GRAAL${i}${side}X`;

/**
 * One message trying every tag: each between its markers, with a sample text inside.
 * @param {{ name: string, open: string }[]} tags open: the opening tag as you wrote it ("[color=red]")
 */
export function tagTestMessage(tags) {
  return tags.map((t, i) => `${mark(i, "A")} ${t.open}test${i}[/${t.name}] ${mark(i, "B")}`).join("\n");
}

/**
 * The forum's preview of tagTestMessage -> which tags it drew (true) and which it left as text (false). A tag whose
 * markers aren't in the preview isn't decided (left out).
 * @param {{ name: string, open: string }[]} tags @param {string} previewHtml @returns {Record<string, boolean>}
 */
export function tagTestResult(tags, previewHtml) {
  const html = String(previewHtml || "");
  /** @type {Record<string, boolean>} */
  const out = {};
  tags.forEach((t, i) => {
    const a = html.indexOf(mark(i, "A"));
    const b = html.indexOf(mark(i, "B"), a + 1);
    if (a < 0 || b < 0) return;
    const shown = html
      .slice(a, b)
      .replace(/<[^>]*>/g, "")
      .toLowerCase();
    out[t.name] = !shown.includes(`[${t.name.toLowerCase()}`) && !shown.includes(`[/${t.name.toLowerCase()}]`);
  });
  return out;
}

/**
 * The forum's preview of tagTestMessage -> what it made of each tag it drew: its HTML with "{content}" where the text
 * went (a tag whose text isn't in it gets ""). Scripts and event attributes are left out (the preview runs none).
 * @param {{ name: string, open: string }[]} tags @param {string} previewHtml @returns {Record<string, string>}
 */
export function tagLooks(tags, previewHtml) {
  const html = String(previewHtml || "");
  const drawn = tagTestResult(tags, html);
  /** @type {Record<string, string>} */
  const out = {};
  tags.forEach((t, i) => {
    if (!drawn[t.name]) return;
    const a = html.indexOf(mark(i, "A"));
    const b = html.indexOf(mark(i, "B"), a + 1);
    const part = html
      .slice(a + mark(i, "A").length, b)
      .trim()
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
    const text = new RegExp(`test${i}(?!\\d)`, "g");
    out[t.name] = text.test(part) ? part.replace(text, "{content}") : "";
  });
  return out;
}

/**
 * The preview's part of a posting page the forum answered: the rendered post, the form's errors ("message too
 * short"). Works on the page's HTML with the selectors' order (a reply's topic review below holds other posts).
 * @param {{ querySelector: (s: string) => any, querySelectorAll: (s: string) => any }} doc a parsed page
 * @returns {{ html: string | null, errors: string[] }}
 */
export function previewOf(doc) {
  const errors = Array.from(doc.querySelectorAll("p.error"))
    .map((/** @type {any} */ e) => String(e.textContent || "").trim())
    .filter((t, i, a) => t && a.indexOf(t) === i)
    .slice(0, 5);
  for (const sel of ["#preview .content", ".post-preview .content", ".postbody .signature", ".signature.standalone"]) {
    const el = doc.querySelector(sel);
    if (el) return { html: el.innerHTML, errors };
  }
  for (const el of Array.from(doc.querySelectorAll(".postbody .content"))) {
    const inReview = /** @type {any} */ (el).closest?.("#topicreview, #post_review, #review");
    if (!inReview) return { html: /** @type {any} */ (el).innerHTML, errors };
  }
  return { html: null, errors };
}

/* ---------- @mentions ---------- */

/**
 * The forum's answer to a name lookup (paul999/mention: [{ type: user | group, value, user_id | group_id, cnt }], up
 * to 50) -> what the list offers and the BBCode each one puts in: names starting with what you typed first, then
 * those containing it (as the forum's own list narrows them), then the rest.
 * @param {any} data @param {string} [typed] @returns {{ key: string, name: string, group: boolean, count: number, bb: string }[]}
 */
export function mentionChoices(data, typed = "") {
  if (!Array.isArray(data)) return [];
  const q = typed.toLowerCase();
  const rank = (/** @type {any} */ x) => {
    const v = x.value.toLowerCase();
    return !q || v.startsWith(q) ? 0 : v.includes(q) ? 1 : 2;
  };
  return data
    .filter((x) => x && typeof x.value === "string" && (x.user_id != null || x.group_id != null))
    .map((x, i) => ({ x, i, r: rank(x) }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((e) => e.x)
    .slice(0, 12)
    .map((x) => {
      const group = x.type === "group";
      const id = String(group ? x.group_id : x.user_id).replace(/\D/g, "");
      const name = x.value.replace(/[[\]]/g, "");
      return {
        key: `${group ? "g" : "u"}${id}`,
        name,
        group,
        count: Number(x.cnt) || 0,
        bb: `[smention ${group ? "g" : "u"}=${id}]${name}[/smention]`,
      };
    });
}
