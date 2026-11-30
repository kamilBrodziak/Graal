// Practice pages: each order saved in the capture panel leaves one in the config folder's training/<host>/ (no
// personal details; features/orders/capture/teach.js practicePage), with what you saved – your corrections.
//   node tests/orders/training.mjs report <config folder>          where the reader still disagrees with you
//   node tests/orders/training.mjs import <config folder> <file>…  make test pages of them (pages/ + expected/)
// The report is the to-do list for the reader: each difference is a phrase or fixup to add (rules/README.md).
import fs from "node:fs";
import path from "node:path";
import { readOrder } from "../../extension/features/orders/reader/index.js";
import { personalIn } from "../../extension/core/privacy.js";
import { DIR, digest } from "./golden.mjs";

const [cmd, config, ...files] = process.argv.slice(2);
const walk = (d) =>
  fs.existsSync(d)
    ? fs
        .readdirSync(d, { withFileTypes: true })
        .flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]))
    : [];
const practice = () => walk(path.join(config || "", "training")).filter((f) => f.endsWith(".json"));
const near = (a, b) => Math.abs((Number(a) || 0) - (Number(b) || 0)) <= 0.02;

/** What the reader reads now vs what you saved. -> [difference text] */
export function differences(p) {
  const o = readOrder({ rows: p.rows, lines: p.lines, url: p.url });
  const out = [];
  const kept = p.saved.lines.filter((l) => l.keep);
  const read = o.items.map((i) => i.name);
  for (const l of kept) if (!read.includes(l.name)) out.push(`product you kept isn't read: "${l.name}"`);
  for (const l of p.saved.lines.filter((x) => !x.keep))
    if (read.includes(l.name))
      out.push(`read as a product, you skipped it: "${l.name}"${l.section ? ` (under "${l.section}")` : ""}`);
  for (const l of kept) {
    const it = o.items.find((i) => i.name === l.name);
    if (it && !near(it.price, l.price)) out.push(`"${l.name}": price ${it.price}, you saved ${l.price}`);
  }
  if (p.saved.total != null && !near(o.summary.total?.amount, p.saved.total))
    out.push(`total ${o.summary.total?.amount ?? "not found"}, you saved ${p.saved.total}`);
  if (p.saved.shipping != null && !near(o.summary.shipping?.amount ?? 0, p.saved.shipping))
    out.push(`shipping ${o.summary.shipping?.amount ?? "not found"}, you saved ${p.saved.shipping}`);
  if (p.saved.discount && !near(o.summary.discount?.amount, p.saved.discount))
    out.push(`discount ${o.summary.discount?.amount ?? "not found"}, you saved ${p.saved.discount}`);
  if (p.saved.date && o.date !== p.saved.date) out.push(`date ${o.date ?? "not found"}, you saved ${p.saved.date}`);
  return out;
}

if (cmd === "report") {
  let n = 0;
  for (const f of practice()) {
    const d = differences(JSON.parse(fs.readFileSync(f, "utf8")));
    if (!d.length) continue;
    n++;
    console.log(`\n${path.relative(config, f)}\n  ${d.join("\n  ")}`);
  }
  console.log(
    n ? `\n${n} page(s) read differently from what you saved.` : "Every practice page reads as you saved it.",
  );
}

if (cmd === "import") {
  for (const f of files.length ? files.map((x) => path.resolve(config, x)) : practice()) {
    const p = JSON.parse(fs.readFileSync(f, "utf8"));
    const personal = [...p.lines, ...p.rows.flatMap((r) => r.lines)].flatMap((l) =>
      personalIn(l).map((w) => `${w}: ${l}`),
    );
    if (personal.length) {
      console.log(`skipped ${f}: looks personal – ${personal.slice(0, 3).join(" | ")}`);
      continue;
    }
    const name = `${p.host.replace(/^www\./, "")}-${path.basename(f, ".json")}`.replace(/[^\w.-]+/g, "-");
    fs.writeFileSync(
      path.join(DIR, "pages", `${name}.json`),
      JSON.stringify({ url: p.url, rows: p.rows, lines: p.lines }, null, 1) + "\n",
    );
    fs.writeFileSync(
      path.join(DIR, "expected", `${name}.json`),
      JSON.stringify(digest(readOrder({ rows: p.rows, lines: p.lines, url: p.url })), null, 2) + "\n",
    );
    const d = differences(p);
    console.log(
      `imported ${name}${d.length ? ` – still reads differently from what you saved:\n  ${d.join("\n  ")}` : ""}`,
    );
  }
}
