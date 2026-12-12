// @ts-check
// Versions and release notes (extension/releases.json, written by the publish skill): comparing versions, the next
// one, the notes a jump from one version to another brings (What's new, the Update button), the actions it asks of
// you, and the same notes as Markdown (CHANGELOG.md and a GitHub release's text: scripts/release.mjs).

/**
 * A release's notes: each a text, or the text per language ({ en, pl }). `action`: what you do after updating
 * (`link`: where in the app).
 * @typedef {string | Record<string, string>} Note
 * @typedef {{ date?: string, new?: Note[], fixed?: Note[], changed?: Note[], action?: (Note | { text: Note, link?: string })[] }} Release
 * @typedef {Record<string, Release>} Releases
 */

/** The kinds of notes, in the order they're shown, with their headings in CHANGELOG.md. */
export const KINDS = [
  ["action", "⚠ Action needed"],
  ["new", "New"],
  ["changed", "Changed"],
  ["fixed", "Fixed"],
];

/** "0.12" -> [0, 12] */
const parts = (/** @type {string} */ v) =>
  String(v || "0")
    .split(".")
    .map((n) => parseInt(n, 10) || 0);

/** Below 0, 0 or above 0, as `a` is older, the same or newer than `b` ("0.10" is newer than "0.9"). */
export function compareVersions(/** @type {string} */ a, /** @type {string} */ b) {
  const x = parts(a);
  const y = parts(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d) return d;
  }
  return 0;
}

/** The version after `v`: "minor" 0.4 -> 0.5, "major" 0.4 -> 1.0. */
export function nextVersion(/** @type {string} */ v, kind = "minor") {
  const [major, minor] = parts(v);
  return kind === "major" ? `${major + 1}.0` : `${major}.${(minor || 0) + 1}`;
}

/** The releases after `from` up to and including `to`, newest first: [{ version, ...release }] */
export function releasesBetween(/** @type {Releases} */ all, /** @type {string} */ from, /** @type {string} */ to) {
  return Object.entries(all || {})
    .filter(([v]) => compareVersions(v, from) > 0 && compareVersions(v, to) <= 0)
    .sort(([a], [b]) => compareVersions(b, a))
    .map(([version, r]) => ({ version, ...r }));
}

/** A note in a language (English when it has none in it). */
export function noteText(/** @type {Note} */ note, lang = "en") {
  if (typeof note === "string") return note;
  return note?.[lang] || note?.en || "";
}

/** What a release asks you to do after updating: [{ version, text, link }] (`from` excluded, `to` included). */
export function actionsBetween(
  /** @type {Releases} */ all,
  /** @type {string} */ from,
  /** @type {string} */ to,
  lang = "en",
) {
  return releasesBetween(all, from, to).flatMap((r) =>
    (r.action || []).map((a) => {
      const withLink = typeof a === "object" && "text" in a;
      return {
        version: r.version,
        text: noteText(withLink ? a.text : /** @type {Note} */ (a), lang),
        link: withLink ? a.link || "" : "",
      };
    }),
  );
}

/**
 * Releases as <g-release-notes> shows them: [{ version, date, sections: [{ kind, items: [{ key, text, link }] }] }],
 * the sections in KINDS' order, empty ones left out. @param {(Release & { version: string })[]} releases
 */
export function notesView(releases, lang = "en") {
  return releases.map((r) => ({
    version: r.version,
    date: r.date || "",
    sections: KINDS.filter(([kind]) => r[kind]?.length).map(([kind]) => ({
      kind,
      items: r[kind].map((n, i) => {
        const withLink = typeof n === "object" && "text" in n;
        return {
          key: `${r.version}-${kind}-${i}`,
          text: noteText(withLink ? n.text : n, lang),
          link: withLink ? n.link || "" : "",
        };
      }),
    })),
  }));
}

/** One release's notes as Markdown (English): its sections, a bullet each; "" when it has none. */
export function releaseMarkdown(/** @type {Release} */ r) {
  const out = [];
  for (const [kind, heading] of KINDS) {
    const notes = r[kind] || [];
    if (!notes.length) continue;
    out.push(`### ${heading}`, "");
    for (const n of notes) out.push(`- ${noteText(typeof n === "object" && "text" in n ? n.text : n)}`);
    out.push("");
  }
  return out.join("\n").trim();
}

/** CHANGELOG.md: every release, newest first. */
export function changelogMarkdown(/** @type {Releases} */ all) {
  const out = [
    "# Changelog",
    "",
    "What changed in each version of MyGrail. Written from extension/releases.json (`npm run changelog`): edit that, not this.",
    "",
  ];
  for (const r of releasesBetween(all, "0", "999999")) {
    out.push(`## ${r.version}${r.date ? ` – ${r.date}` : ""}`, "", releaseMarkdown(r) || "Small changes.", "");
  }
  return out.join("\n").trimEnd() + "\n";
}
