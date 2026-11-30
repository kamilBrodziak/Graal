// @ts-check
// Your collection as the capture panel sees it (chrome.storage `gamesIndex`, written by the app), and what a page
// line is in it: a match, a new upgrade / expansion / bundle, or one you saved from this order before. Pure (no DOM).
import { matchLine, cleanName } from "../reader/index.js";
import { orderKey } from "../data.js";
import M from "../rules/matching.json" with { type: "json" };

/** A match the panel picks for a line (rules/matching.json `sure`). */
const isSure = (m, best) =>
  !!best && ((best.score >= M.sure.score && !(m.upgrade && best.type !== "upgrade")) || best.score >= M.sure.exact);

/** 0..1 how alike two names are (edit distance; tolerates typos like "kortrakty" / "kontrakty"). */
export function similar(a, b) {
  const x = String(a || "")
    .toLowerCase()
    .trim();
  const y = String(b || "")
    .toLowerCase()
    .trim();
  if (!x || !y) return 0;
  const d = Array.from({ length: x.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= y.length; j++) d[0][j] = j;
  for (let i = 1; i <= x.length; i++)
    for (let j = 1; j <= y.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
  return 1 - d[x.length][y.length] / Math.max(x.length, y.length);
}

/** How many words two names share, 0..1 of the shorter one ("TMB: 40 waves" vs "Too Many Bones: 40 Waves in Daelore"). */
export function overlapScore(a, b) {
  const w = (x) =>
    new Set(
      String(x)
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/\u0142/g, "l") // not a combining accent: "K\u0142\u0105twa" keeps its word
        .split(/[^a-z0-9]+/)
        .filter((t) => t.length > 2),
    );
  const A = w(a);
  const B = w(b);
  if (!A.size || !B.size) return 0;
  let n = 0;
  for (const t of A) if (B.has(t)) n++;
  return n / Math.min(A.size, B.size);
}

const r2 = (x) => Math.round(Number(x || 0) * 100) / 100;
const firstLocal = (it) => Object.values(it.myNames || {})[0] || Object.values(it.names || {})[0] || "";
const splitChoice = (c) => [c.slice(0, c.indexOf(":")), c.slice(c.indexOf(":") + 1)];

export const NEW_TITLES = {
  "new:bundle": "New bundle",
  "new:upgrade": "New upgrade",
  "new:expansion": "New expansion",
  "new:universal": "New universal upgrade",
};

/** A line's extra lines (⑂): its variant, its names in your languages. */
export const variantOf = (x) =>
  (x.extras || []).find((e) => e.kind === "variant" && String(e.text).trim())?.text.trim() || "";
export const namesOf = (x) =>
  Object.fromEntries(
    (x.extras || [])
      .filter((e) => e.kind.startsWith("name:") && String(e.text).trim())
      .map((e) => [e.kind.slice(5), cleanName(e.text.trim())]),
  );

export class Catalog {
  /** @param {any} index chrome.storage `gamesIndex` (features/orders/purchases.js) */
  constructor(index) {
    this.index = index;
    this.langs = index.langs || [];
    this.items = index.items || [];
    this.extras = index.extras || [];
    this.bundles = index.bundles || [];
    this.byId = new Map(this.items.map((it) => [it.id, it]));
    this.extrasById = new Map(this.extras.map((x) => [x.id, x]));
    this.bundlesById = new Map(this.bundles.map((b) => [b.id, b]));
    /** your games (not expansions), A–Z */
    this.games = this.items
      .filter((it) => it.type !== "expansion" && it.inCollection)
      .sort((a, b) => a.name.localeCompare(b.name));
    /** what a line can match: what you own, and every expansion */
    this.pool = this.items.filter((x) => x.inCollection || x.type === "expansion");
  }

  match(name) {
    return matchLine(name, this.pool, this.extras);
  }

  /** The game an item belongs to: a game itself, an expansion's base, your entry's or bundle's game ("" if none). */
  gameOf(kind, id) {
    if (kind === "extra") return this.extrasById.get(id)?.baseId || "";
    if (kind === "bundle") return this.bundlesById.get(id)?.baseId || "";
    const it = this.byId.get(id);
    if (!it) return "";
    return it.type === "expansion" ? it.myBaseId || (it.baseIds || [])[0] || "" : it.id;
  }

  /** "your upgrade · Cloudspire" / "expansion": what a match is, with the game of your own entries (alike names). */
  kindLabel(m) {
    if (m.kind !== "extra") return m.type;
    const g = this.byId.get(this.gameOf("extra", m.id));
    return `your ${m.type}${g ? ` · ${g.name}` : this.extrasById.get(m.id)?.baseId === null ? " · any game" : ""}`;
  }

  /**
   * The lines of one order together: a generic line ("Playmat") matched to another game's upgrade, without naming a
   * game, is for the order's game (the one its other lines name): that game's own upgrade with a close name, else
   * a new upgrade of it. With no order game, a name several games' upgrades share is left for you to choose.
   */
  inOrder(lines) {
    const named = (l) => !!l.match?.baseGuess || /^bgg:/.test(l.choice);
    // the games whose own upgrades are named like this line ("Playmat": several; "Upgraded Tokens": one)
    const alikeGames = (l) =>
      new Set(
        (l.match?.matches || [])
          .filter((x) => x.kind === "extra" && similar(cleanName(l.name), x.name) >= M.orderGame.score)
          .map((x) => this.gameOf("extra", x.id)),
      );
    // a line naming a game counts 2, one matching an upgrade only one game has counts 1
    const votes = {};
    for (const l of lines) {
      if (!l.keep) continue;
      let g = "";
      let w = 0;
      if (named(l)) {
        g = l.choice.startsWith("new:") ? l.baseId : this.gameOf(...splitChoice(l.choice));
        w = 2;
      } else if (/^extra:/.test(l.choice)) {
        const games = alikeGames(l);
        if (games.size === 1) [g, w] = [[...games][0], 1];
      }
      if (g) votes[g] = (votes[g] || 0) + w;
    }
    const orderGame = Object.entries(votes).sort((a, b) => b[1] - a[1])[0]?.[0] || "";
    for (const l of lines) {
      if (!/^extra:/.test(l.choice) || l.match?.baseGuess) continue;
      const own = this.extrasById.get(splitChoice(l.choice)[1]);
      if (!own || own.baseId === null || own.baseId === orderGame) continue; // universal, or already the order's game
      const name = cleanName(l.name);
      if (orderGame) {
        const close = this.familyOf(orderGame)
          .filter((f) => f.kind === "extra")
          .map((f) => ({ f, s: Math.max(...[f.name, f.local].filter(Boolean).map((n) => similar(name, n))) }))
          .sort((a, b) => b.s - a.s)[0];
        Object.assign(
          l,
          close && close.s >= M.orderGame.score
            ? { choice: `extra:${close.f.id}` }
            : { choice: "new:upgrade", baseId: orderGame, newName: name },
        );
        continue;
      }
      // no order game: several games have an upgrade named like this -> don't guess which
      if (alikeGames(l).size > 1) Object.assign(l, { choice: "new:upgrade", baseId: "", newName: name });
    }
    return lines;
  }

  /** A game's expansions (from BGG) and your own expansions / upgrades for it. */
  familyOf(gameId) {
    return [
      ...this.items
        .filter((it) => it.type === "expansion" && (it.baseIds || []).includes(gameId))
        .map((e) => ({ kind: "bgg", id: e.id, name: e.name, local: firstLocal(e), type: "expansion" })),
      ...this.extras
        .filter((x) => x.baseId === gameId)
        .map((x) => ({
          kind: "extra",
          id: x.id,
          name: x.name,
          local: Object.values(x.names || {})[0] || "",
          type: x.kind,
        })),
    ];
  }

  /** What a bundle of a game can contain: the game, its expansions, your expansions / upgrades for it. */
  bundleCandidates(gameId) {
    const g = this.byId.get(gameId);
    return [
      ...(g ? [{ kind: "bgg", id: g.id, name: g.name, local: Object.values(g.names || {})[0] || "" }] : []),
      ...this.familyOf(gameId),
    ];
  }

  /** The game most of a bundle's products belong to. */
  gameOfProducts(names) {
    const votes = {};
    for (const n of names) {
      const m = this.match(n);
      const best = m.matches[0];
      const id =
        m.baseGuess?.id ||
        (best && best.score >= M.sure.score
          ? best.type === "expansion"
            ? (this.byId.get(best.id)?.baseIds || [])[0]
            : best.kind === "bgg"
              ? best.id
              : this.extrasById.get(best.id)?.baseId
          : null);
      if (id) votes[id] = (votes[id] || 0) + 1;
    }
    return Object.entries(votes).sort((a, b) => b[1] - a[1])[0]?.[0] || "";
  }

  /** "kind:id" -> the item, its kind ("bgg" | "extra" | "bundle"). */
  itemOf(choice) {
    const [k, id] = splitChoice(choice);
    const it =
      k === "bgg"
        ? this.byId.get(id)
        : k === "extra"
          ? this.extrasById.get(id)
          : k === "bundle"
            ? this.bundlesById.get(id)
            : null;
    return it ? { kind: k, it } : null;
  }

  /** The price already saved on a target, or null. */
  existingPaid(t) {
    if (!t || t.kind === "new") return null;
    return this.itemOf(`${t.kind}:${t.id}`)?.it.paid || null;
  }

  /** What a line saves as, in words: "Puerto Rico (expansion)", "New upgrade · Puerto Rico", "skipped". */
  targetText(l) {
    if (!l.keep || l.choice === "skip") return "skipped";
    if (l.choice.startsWith("new:")) {
      const g = this.byId.get(l.baseId);
      return `${NEW_TITLES[l.choice] || "New"}${l.choice === "new:universal" ? "" : g ? ` · ${g.name}` : " · no game yet"}`;
    }
    const found = this.itemOf(l.choice);
    if (!found) return "?";
    const { kind, it } = found;
    if (kind === "bundle") return `${it.name} (your bundle)`;
    return `${it.name}${kind === "extra" ? ` (${this.kindLabel({ kind, id: it.id, type: it.kind })})` : it.type === "expansion" ? " (expansion)" : ""}`;
  }

  /**
   * A page line -> a review line: what it most likely is (a sure match, else a new upgrade / expansion of the
   * guessed game, a bundle you have, a close expansion of that game…), its new name, its extra lines.
   */
  lineFrom(it) {
    const m = this.match(it.name);
    const best = m.matches[0];
    const sure = isSure(m, best);
    const choice = sure
      ? `${best.kind}:${best.id}`
      : m.upgrade && !/(dodatek|rozszerzenie|expansion)/i.test(it.name)
        ? "new:upgrade"
        : m.baseGuess
          ? "new:expansion"
          : best
            ? `${best.kind}:${best.id}`
            : "skip";
    // a new item of a recognised game: its name without the game ("Puerto Rico - metalowe monety" -> "metalowe monety")
    const rest = m.baseGuess
      ? m.clean
          .split(/\s+[-–—]\s+|:\s*/)
          .slice(1)
          .join(" - ")
          .trim()
      : "";
    // a bundle line stays a bundle even when its name matches one game surely ("Kings of Ruin Excalibur Pledge"),
    // as long as the page lists what's in it: the game is then the bundle's game and one of its contents
    const listsProducts = (it.members || []).length >= 2;
    const sureGame = sure && best.kind === "bgg" && best.type !== "expansion" ? best.id : "";
    let picked = it.bundle && (!choice.startsWith("bgg:") || listsProducts) ? "new:bundle" : choice;
    // a bundle you already have (a pledge captured before): save to it, not a new one
    const sameBundle = this.bundles
      .map((b) => ({
        b,
        s: Math.max(
          // spelled alike, or the same words reworded ("… Kickstarter Englisch NEU Bundle mit Epic Hunt")
          ...[b.name, ...Object.values(b.names || {})]
            .filter(Boolean)
            .map((n) => Math.max(similar(cleanName(it.name), n), overlapScore(it.name, n))),
        ),
      }))
      .sort((a, b) => b.s - a.s)[0];
    if (sameBundle && sameBundle.s >= M.sameBundle.score && (it.bundle || !sure)) picked = `bundle:${sameBundle.b.id}`;
    // a misspelt / untranslated expansion ("Nowe kortrakty"): the game's expansion with a clearly close name
    if (choice.startsWith("new:") && m.baseGuess && rest) {
      const close = this.familyOf(m.baseGuess.id)
        .map((f) => ({
          f,
          s: Math.max(
            ...[f.name, f.local].filter(Boolean).map((n) => similar(rest, n.split(/:\s*|\s+[-–—]\s+/).pop())),
          ),
        }))
        .sort((a, b) => b.s - a.s)[0];
      if (close && close.s >= M.closeExpansion.score) picked = `${close.f.kind}:${close.f.id}`;
    }
    const scanned = it.members || [];
    return {
      ...it,
      members: undefined,
      variants: it.variants || [],
      scanned,
      keep: picked !== "skip",
      choice: picked,
      match: m,
      baseId:
        m.baseGuess?.id ||
        (it.bundle ? (picked === "new:bundle" && sureGame) || this.gameOfProducts(scanned) : "") ||
        "",
      newName: it.bundle && it.bundleName ? cleanName(it.bundleName) : rest || m.clean,
      extras: [
        ...(it.variant ? [{ kind: "variant", text: it.variant }] : []),
        ...(it.local && this.langs[0] ? [{ kind: `name:${this.langs[0].id}`, text: cleanName(it.local) }] : []),
      ],
      replace: false,
    };
  }

  /**
   * This page's order was captured before: the items saved with its link. Each line that isn't one of them yet
   * gets the closest by name (any language), else the one with the same price; those lines are marked `known`
   * (they keep their price unless "replace"). -> the saved items
   */
  knownOrder(lines, href) {
    const saved = (this.index.bought || []).filter((b) => orderKey(b.url) === orderKey(href));
    if (!saved.length) return [];
    const key = (b) => `${b.kind}:${b.id}`;
    const used = new Set(lines.map((l) => l.choice).filter((c) => saved.some((b) => key(b) === c)));
    lines.forEach((l) => saved.some((b) => key(b) === l.choice) && (l.known = true));
    for (const l of lines) {
      if (l.known) continue;
      const free = saved.filter((b) => !used.has(key(b)));
      if (!free.length) break;
      const gross = r2((Number(l.price) + Number(l.tax || 0)) * (Number(l.qty) || 1));
      const byName = free
        .map((b) => ({
          b,
          s: Math.max(
            ...[b.name, ...Object.values(b.names || {})]
              .filter(Boolean)
              .map((n) => Math.max(similar(cleanName(l.name), n), overlapScore(l.name, n))),
          ),
        }))
        .sort((a, b) => b.s - a.s)[0];
      const byPrice = free.filter((b) => Math.abs(Number(b.price) - gross) <= M.knownOrder.priceTolerance);
      const b = byName && byName.s >= M.knownOrder.score ? byName.b : byPrice.length === 1 ? byPrice[0] : null;
      if (!b) continue;
      Object.assign(l, { choice: key(b), keep: true, known: true });
      used.add(key(b));
    }
    return saved;
  }

  /** A product of a bundle: what you have (matched), else a new upgrade / expansion of the bundle's game. */
  contentRow(text, baseId) {
    const m = this.match(text);
    const best = m.matches[0];
    const isGame = /\bbase game\b|\bgra podstawowa\b/i.test(text);
    const sure = !!best && best.score >= M.sure.score && !(m.upgrade && best.type !== "upgrade");
    // its name without the game: "The Elder Scrolls: BoTSE Premium Health" -> "BoTSE Premium Health"
    const rest =
      (m.clean || text)
        .split(/:\s*|\s+[-–—]\s+/)
        .slice(1)
        .join(" - ")
        .trim() ||
      m.clean ||
      text;
    const choice =
      isGame && baseId
        ? `bgg:${baseId}`
        : sure
          ? `${best.kind}:${best.id}`
          : /expansion|rozszerzenie|content|scenario|campaign|kampania/i.test(text)
            ? "new:expansion"
            : "new:upgrade";
    return { text, choice, name: rest, match: m, game: this.byId.get(baseId)?.name || "", variant: "" };
  }

  /** A bundle line's contents (made once, then edited in place): its scanned products, and the game itself. */
  contentsOf(l) {
    return (l.contents ??= (() => {
      const rows = (l.scanned || []).map((n, k) => ({
        ...this.contentRow(n, l.baseId),
        extras: l.variants?.[k] ? [{ kind: "variant", text: l.variants[k] }] : [],
      }));
      if (l.baseId && !rows.some((r) => r.choice === `bgg:${l.baseId}`))
        rows.unshift({ text: "", choice: `bgg:${l.baseId}`, name: "", match: { matches: [] } });
      return rows;
    })());
  }

  /** The bundle's items for saving: existing ones, and new upgrades / expansions to create. */
  bundleItems(l) {
    const seen = new Set();
    const out = [];
    for (const r of this.contentsOf(l)) {
      if (r.choice === "skip") continue;
      if (r.choice.startsWith("new:")) {
        if (r.name.trim())
          out.push({
            kind: "new",
            type: r.choice.slice(4),
            name: r.name.trim(),
            ...(variantOf(r) ? { variant: variantOf(r) } : {}),
            ...(Object.keys(namesOf(r)).length ? { names: namesOf(r) } : {}),
          });
        continue;
      }
      if (seen.has(r.choice)) continue;
      seen.add(r.choice);
      const [kind, id] = splitChoice(r.choice);
      out.push({ kind, id, ...(variantOf(r) ? { variant: variantOf(r) } : {}) });
    }
    return out;
  }

  /** What a line saves to (`purchase.lines[].target`), or null. */
  targetOf(l) {
    if (/^(bgg|extra|bundle):/.test(l.choice)) {
      const [kind, id] = splitChoice(l.choice);
      return { kind, id };
    }
    if (!l.choice.startsWith("new:")) return null;
    const type = l.choice.slice(4); // upgrade | expansion | universal | bundle
    return {
      kind: "new",
      type: type === "universal" ? "upgrade" : type,
      baseId: type === "universal" ? null : l.baseId || null,
      name: (l.newName || "").trim(),
      names: namesOf(l),
      ...(type === "bundle" ? { items: this.bundleItems(l) } : {}),
    };
  }
}

/** What's wrong with a line before it can be saved. */
export function issuesOf(l, lines) {
  if (!l.keep) return [];
  const out = [];
  if (l.choice.startsWith("new:")) {
    if (l.choice !== "new:universal" && !l.baseId) out.push("choose its game");
    if (!String(l.newName || "").trim()) out.push("give it a name");
  }
  const twin = /^(bgg|extra|bundle):/.test(l.choice)
    ? lines.findIndex((x) => x !== l && x.keep && x.choice === l.choice)
    : -1;
  if (twin >= 0) out.push(`same item as line ${twin + 1}`);
  return out;
}

export const statusOf = (l, lines) =>
  !l.keep ? "skip" : issuesOf(l, lines).length ? "attention" : l.choice.startsWith("new:") ? "new" : "matched";
export const STATUS = { skip: "Skipped", attention: "To fix", new: "New", matched: "Matched" };
