// Your rules (the config folder's rules/orders.json, taught in the capture panel) into the built-in ones
// (extension/features/orders/rules/*.json), so every install reads that way:
//   node tests/orders/promote.mjs <config folder>/rules/orders.json
// Phrases for all shops go into their file; a shop's own (`sites.<host>`) into sites.json under that host.
// Run `npm test` after it and review the diff (tests/orders: pages that now read differently). Your rules file is
// left as it is – remove what was promoted from it by hand when you're happy.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mergeRules } from "../../extension/features/orders/reader/rules.js";

const RULES = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "extension",
  "features",
  "orders",
  "rules",
);
const mine = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const { sites = {}, ...global } = mine;
const write = (file, value) => fs.writeFileSync(path.join(RULES, file), JSON.stringify(value, null, 2) + "\n");
const read = (file) => JSON.parse(fs.readFileSync(path.join(RULES, file), "utf8"));

for (const [key, add] of Object.entries(global)) {
  const file = `${key}.json`;
  if (!fs.existsSync(path.join(RULES, file))) {
    console.log(`skipped "${key}": no rules/${file}`);
    continue;
  }
  write(file, mergeRules(read(file), add));
  console.log(`rules/${file}: added your ${key} phrases`);
}
if (Object.keys(sites).length) {
  const s = read("sites.json");
  for (const [id, site] of Object.entries(sites)) {
    const known =
      s.sites[id] || Object.values(s.sites).find((x) => (x.hosts || []).some((h) => (site.hosts || []).includes(h)));
    const target =
      known ||
      (s.sites[id] = { hosts: site.hosts || [id], notes: "taught in the capture panel", add: {}, fixups: { off: [] } });
    target.add = mergeRules(target.add || {}, site.add || {});
    target.fixups = { off: [...new Set([...(target.fixups?.off || []), ...(site.fixups?.off || [])])] };
    console.log(`rules/sites.json: ${known ? "added to" : "new site"} ${id}`);
  }
  write("sites.json", s);
}
console.log("Now: npm test (and npm run orders:accept for pages that read better), then npm run format.");
