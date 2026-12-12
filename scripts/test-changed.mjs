// The tests for what changed since main (commits on this branch, staged, unstaged and new files): npm run verify
// always (seconds), then the browser test's stages that cover the changed code (e2e/areas.json; a change to
// shared code runs them all). For the commit skill (.claude/skills/commit); publishing runs everything.
//   npm run test:changed                 run them
//   npm run test:changed -- --dry        only say what would run
//   npm run test:changed -- --base <ref> compare with another branch or commit than main
import { readFileSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const args = process.argv.slice(2);
const dry = args.includes("--dry");
const base = args.includes("--base") ? args[args.indexOf("--base") + 1] : "main";

const git = (...a) => execFileSync("git", a, { cwd: ROOT, encoding: "utf8" });
const lines = (s) => s.split(/\r?\n/).filter(Boolean);

/** Every file changed since `base` (its merge base with HEAD), committed or not, new ones too. */
function changedFiles() {
  let from = "HEAD";
  try {
    from = git("merge-base", "HEAD", base).trim();
  } catch {
    console.warn(`No ${base} to compare with: only what isn't committed`);
  }
  return [
    ...new Set([
      ...lines(git("diff", "--name-only", from)),
      ...lines(git("diff", "--name-only", "--cached", from)),
      ...lines(git("ls-files", "--others", "--exclude-standard")),
    ]),
  ];
}

/** The stages that cover `files`: "all", or a list (maybe empty). */
export function stagesFor(files, map) {
  const out = new Set();
  for (const f of files) {
    if (map.everything.some((p) => f === p || f.startsWith(p))) return "all";
    const stage = f.match(/^e2e\/stages\/(\w+)\.py$/);
    if (stage) {
      out.add(stage[1]);
      continue;
    }
    const areas = Object.entries(map.areas).filter(([p]) => f === p || f.startsWith(p));
    if (!areas.length && f.startsWith("extension/")) return "all";
    for (const [, stages] of areas) stages.forEach((s) => out.add(s));
  }
  return [...out];
}

const run = (cmd, a) => {
  console.log(`\n> ${[cmd, ...a].join(" ")}`);
  const r = spawnSync(cmd, a, { cwd: ROOT, stdio: "inherit", shell: process.platform === "win32" });
  if (r.status !== 0) process.exit(r.status || 1);
};

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const files = changedFiles();
  const map = JSON.parse(readFileSync(`${ROOT}e2e/areas.json`, "utf8"));
  const stages = stagesFor(files, map);
  console.log(`Changed since ${base}: ${files.length} file(s)`);
  console.log(
    stages === "all"
      ? "Browser test: every stage (shared code changed)"
      : stages.length
        ? `Browser test stages: ${stages.join(", ")}`
        : "Browser test: nothing it covers changed",
  );
  if (dry) process.exit(0);
  run("npm", ["run", "verify"]);
  if (stages === "all") run("npm", ["run", "test:e2e"]);
  else if (stages.length) run("npm", ["run", "test:e2e", "--", "--only", stages.join(",")]);
}
