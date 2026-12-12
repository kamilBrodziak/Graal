// Versions and release notes, for the publish skill (.claude/skills/publish) and the release workflow
// (.github/workflows/release.yml):
//   node scripts/release.mjs version          the version in extension/manifest.json
//   node scripts/release.mjs bump minor|major  the next version into manifest.json (0.4 -> 0.5, or -> 1.0)
//   node scripts/release.mjs changelog        CHANGELOG.md written again from extension/releases.json
//   node scripts/release.mjs notes [version]  a release's notes as Markdown (the GitHub release's text)
//   node scripts/release.mjs check            manifest.json's version has its notes in releases.json
//   node scripts/release.mjs install-info     extension/install.json: the release's version and files (the updater
//                                             removes files a later release no longer has; the release workflow
//                                             writes it into the ZIP – the repository's own says { from: "git" })
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { nextVersion, changelogMarkdown, releaseMarkdown } from "../extension/features/update/releases.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const MANIFEST = `${ROOT}extension/manifest.json`;
const RELEASES = `${ROOT}extension/releases.json`;
const VERSION = /("version":\s*")([\d.]+)(")/;

const manifestText = () => readFileSync(MANIFEST, "utf8");
const version = () => manifestText().match(VERSION)[2];
const releases = () => JSON.parse(readFileSync(RELEASES, "utf8"));

const [cmd, arg] = process.argv.slice(2);
switch (cmd) {
  case "version":
    console.log(version());
    break;
  case "bump": {
    if (!["minor", "major"].includes(arg)) throw new Error("bump minor | bump major");
    const next = nextVersion(version(), arg);
    // the text changed in place: the file keeps its formatting
    writeFileSync(MANIFEST, manifestText().replace(VERSION, `$1${next}$3`));
    console.log(next);
    break;
  }
  case "changelog":
    writeFileSync(`${ROOT}CHANGELOG.md`, changelogMarkdown(releases()));
    break;
  case "notes": {
    const v = arg || version();
    const r = releases()[v];
    if (!r) throw new Error(`extension/releases.json has no notes for ${v}`);
    console.log(releaseMarkdown(r) || "Small changes.");
    break;
  }
  case "check": {
    const v = version();
    if (!releases()[v]) {
      console.error(`extension/releases.json has no notes for ${v} (manifest.json's version)`);
      process.exit(1);
    }
    console.log(`${v}: notes found`);
    break;
  }
  case "install-info": {
    const files = execFileSync("git", ["ls-files", "extension"], { cwd: ROOT, encoding: "utf8" })
      .split(/\r?\n/)
      .filter(Boolean)
      .map((f) => f.slice("extension/".length));
    const info = { version: version(), files: [...files, "install.json"] };
    writeFileSync(`${ROOT}extension/install.json`, `${JSON.stringify(info, null, 2)}\n`);
    console.log(`install.json: ${info.files.length} files`);
    break;
  }
  default:
    console.error(
      "node scripts/release.mjs version | bump minor|major | changelog | notes [version] | check | install-info",
    );
    process.exit(1);
}
