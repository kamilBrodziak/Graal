// @ts-check
// Your collection as the capture panel sees it (chrome.storage `gamesIndex`, written by the app), and what a page
// line is in it: a match, a new upgrade / expansion / bundle, or one you saved from this order before. Pure (no DOM).
import { matchLine, cleanName, variantName, languageInName } from "../reader/index.js";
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

/** A name's words that count for overlapScore (3+ letters, accents off). */
const wordSet = (x) =>
  new Set(
    String(x)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\u0142/g, "l") // not a combining accent: "K\u0142\u0105twa" keeps its word
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length > 2),
  );
const words = (x) => wordSet(x).size;

/** How many words two names share, 0..1 of the shorter one ("TMB: 40 waves" vs "Too Many Bones: 40 Waves in Daelore"). */
export function overlapScore(a, b) {
  const A = wordSet(a);
  const B = wordSet(b);
  if (!A.size || !B.size) return 0;
  let n = 0;
  for (const t of A) if (B.has(t)) n++;
  return n / Math.min(A.size, B.size);
}

/** What a line costs in all. */
const grossOf = (l) => r2((Number(l.price) + Number(l.tax || 0)) * (Number(l.qty) || 1));
const r2 = (x) => Math.round(Number(x || 0) * 100) / 100;
const firstLocal = (it) => Object.values(it.myNames || {})[0] || Object.values(it.names || {})[0] || "";
export const splitChoice = (c) => [c.slice(0, c.indexOf(":")), c.slice(c.indexOf(":") + 1)];
/** A bundle line: a new one, or one of yours (one price for several items, its rows in `contents`). */
export const isBundle = (l) => l.choice === "new:bundle" || l.choice.startsWith("bundle:");

/** A new item of a game is an expansion when its name says so, else an upgrade (a bundle's tray, mat, dice). */
const EXPANSION_WORDS = /expansion|rozszerzenie|dodatek|content|scenario|campaign|kampania/i;

/** A game's short names: the initials of its name and of its subtitle ("Betrayal of the Second Era" -> "botse"). */
const initialsOf = (name) =>
  [
    name,
    String(name || "")
      .split(/:\s*/)
      .slice(1)
      .join(" "),
  ]
    .map((n) =>
      String(n || "")
        .split(/[^\p{L}\d]+/u)
        .filter(Boolean)
        .map((w) => w[0])
        .join("")
        .toLowerCase(),
    )
    .filter((x) => x.length >= 3);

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
   * `game`: the order's game when the page names it (gameOfProject), else the one most lines name.
   */
  inOrder(lines, game = "") {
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
    const orderGame = game || Object.entries(votes).sort((a, b) => b[1] - a[1])[0]?.[0] || "";
    for (const l of lines) {
      if (!/^extra:/.test(l.choice) || l.match?.baseGuess) continue;
      const own = this.extrasById.get(splitChoice(l.choice)[1]);
      if (!own || own.baseId === null || own.baseId === orderGame) continue; // universal, or already the order's game
      const name = cleanName(l.name);
      if (orderGame) {
        const close = this.ownOf(orderGame, l.name);
        Object.assign(
          l,
          close
            ? { choice: `${close.kind}:${close.id}` }
            : { choice: "new:upgrade", baseId: orderGame, newName: this.newItem(l.name, orderGame).name },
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

  /**
   * The item "＋ add an item" in a bundle starts as: the game when you have it in no order yet, else its first
   * expansion you have in no order, else a new upgrade. Never one this order already saves (a line, a bundle's row).
   */
  nextBundleItem(l, lines) {
    const game = this.bundleGame(l);
    const taken = new Set(lines.flatMap((x) => [x.keep ? x.choice : "", ...(x.contents || []).map((r) => r.choice)]));
    const expansions = this.items.filter((it) => it.type === "expansion" && (it.baseIds || []).includes(game));
    const next = [this.byId.get(game), ...expansions].find(
      (it) => it?.inCollection && !it.ordered && !taken.has(`bgg:${it.id}`),
    );
    // nothing left to offer: its search opens (choose from your collection, or a new one)
    return next ? `bgg:${next.id}` : "search";
  }

  /** The game an order's project is ("Too Little Time", from a pledge page's title): one of yours, surely; else "". */
  gameOfProject(name) {
    if (!name) return "";
    const m = this.match(name);
    const best = m.matches[0];
    if (!best || best.kind !== "bgg" || best.score < M.sure.score) return m.baseGuess?.id || "";
    return best.type === "expansion" ? (this.byId.get(best.id)?.baseIds || [])[0] || "" : best.id;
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

  /** A line with a game's name somewhere in it: what it's most like, else the game (an edition of it) or its upgrade. */
  insideChoice(m) {
    const best = m.matches[0];
    if (best) return `${best.kind}:${best.id}`;
    return m.edition ? `bgg:${m.baseGuess.id}` : "new:upgrade";
  }

  /**
   * A page line -> a review line: what it most likely is (a sure match, else a new upgrade / expansion of the
   * guessed game, a bundle you have, a close expansion of that game…), its new name, its extra lines.
   * `game`: the order's game when the page names it (a pledge's project): a bundle's game, a new item's.
   */
  lineFrom(it, { game = "" } = {}) {
    const m = this.match(it.name);
    const best = m.matches[0];
    const sure = isSure(m, best);
    const choice = sure
      ? `${best.kind}:${best.id}`
      : m.upgrade && !/(dodatek|rozszerzenie|expansion)/i.test(it.name)
        ? "new:upgrade"
        : m.baseGuess && m.inside
          ? this.insideChoice(m)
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
          .trim() || m.rest
      : "";
    // a bundle line stays a bundle even when its name matches one game surely ("Kings of Ruin Excalibur Pledge"),
    // as long as the page lists what's in it: the game is then the bundle's game and one of its contents
    const listsProducts = (it.members || []).length >= 2;
    const sureGame = sure && best.kind === "bgg" && best.type !== "expansion" ? best.id : "";
    let picked = it.bundle && (!choice.startsWith("bgg:") || listsProducts) ? "new:bundle" : choice;
    const scanned = it.members || [];
    // the bundle's game: the order's project, else the one its listed products belong to. A bundle you have of
    // another game isn't this one, however alike its name ("All-in Bundle" of Too Little Time vs your "All-In!")
    const productsGame = it.bundle ? game || this.gameOfProducts(scanned) : "";
    // (nor when the line names another game: "Brass: Pittsburgh Collector's Edition" vs your "Collector's Edition")
    const lineGame = productsGame || game || (m.inside ? m.baseGuess?.id : "") || "";
    // a bundle you already have (a pledge captured before): save to it, not a new one
    const sameBundle = this.bundles
      .filter((b) => !lineGame || !b.baseId || b.baseId === lineGame)
      .map((b) => ({
        b,
        s: Math.max(
          // spelled alike, or the same words reworded ("… Kickstarter Englisch NEU Bundle mit Epic Hunt")
          ...[b.name, ...Object.values(b.names || {})]
            .filter(Boolean)
            // (reworded needs two words each: one shared word, "All-In!", is no rewording)
            .map((n) =>
              Math.max(
                similar(cleanName(it.name), n),
                words(it.name) > 1 && words(n) > 1 ? overlapScore(it.name, n) : 0,
              ),
            ),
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
    // an order for one game (its page names it): a line for no other game is a new item of it, an expansion only
    // when its name says so ("BoTSE Premium Health": an upgrade), named without the game
    const forGame = game && !it.bundle && (!m.baseGuess || m.baseGuess.id === game);
    let gameName = "";
    if (forGame && (picked === "skip" || (picked.startsWith("new:") && picked !== "new:universal"))) {
      const fresh = this.newItem(it.name, game);
      [picked, gameName] = [fresh.choice, fresh.name];
    }
    // one name for a language, however the shop writes it ("ENG", "edycja angielska")
    const variant = variantName(it.variant) || (picked === "skip" ? "" : languageInName(it.name));
    return {
      ...it,
      members: undefined,
      variants: (it.variants || []).map(variantName),
      scanned,
      keep: picked !== "skip",
      choice: picked,
      match: m,
      baseId:
        m.baseGuess?.id ||
        (it.bundle ? (picked === "new:bundle" && (game || sureGame)) || productsGame : "") ||
        (picked.startsWith("new:") && picked !== "new:universal" ? game : "") ||
        "",
      newName: it.bundle && it.bundleName ? cleanName(it.bundleName) : gameName || rest || m.clean,
      extras: [
        ...(variant ? [{ kind: "variant", text: variant }] : []),
        ...(it.local && this.langs[0] ? [{ kind: `name:${this.langs[0].id}`, text: cleanName(it.local) }] : []),
      ],
      replace: false,
    };
  }

  /**
   * What a line may be, for you to pick (never picked by itself): a game's short name ("TMB: 40 waves") or a misspelt
   * one ("Nucluem"). -> up to three of your items: [{ value, name, type }]
   */
  hintsOf(l) {
    if (/^(bgg|extra|bundle):/.test(l.choice) || !l.name) return [];
    const clean = cleanName(l.name);
    const first = clean.split(/[\s:+–-]+/)[0].toLowerCase();
    const rest = clean.slice(first.length);
    const near = this.games.filter(
      (g) =>
        initialsOf(g.name).includes(first) ||
        [g.name, firstLocal(g)].some((n) => first.length > 4 && similar(first, n) >= M.hint.similar),
    );
    return near
      .flatMap((g) => {
        const own = this.familyOf(g.id)
          .map((f) => ({ f, s: Math.max(...[f.name, f.local].filter(Boolean).map((n) => overlapScore(rest, n))) }))
          .filter((x) => x.s >= M.fuzzy.score)
          .sort((a, b) => b.s - a.s);
        return [
          ...own.map(({ f }) => ({ value: `${f.kind}:${f.id}`, name: f.name, type: f.type })),
          ...(initialsOf(g.name).includes(first) ? [] : [{ value: `bgg:${g.id}`, name: g.name, type: "game" }]),
        ];
      })
      .slice(0, 3);
  }

  /**
   * "Too Many Bones - Undertow + Unbreakable": two or more things you have sold as one -> their names, or null when a
   * part matches nothing of yours surely. Only offered (session.js splitLine).
   */
  partsOf(l) {
    if (isBundle(l)) return null;
    const parts = cleanName(l.name).split(/\s+\+\s+/);
    if (parts.length < 2) return null;
    const game = l.match?.baseGuess?.name || "";
    const found = parts.map((p) => {
      for (const name of [p, game && `${game}: ${p}`].filter(Boolean)) {
        const best = this.match(name).matches[0];
        if (best && best.score >= M.sure.score) return { name, choice: `${best.kind}:${best.id}` };
      }
      return null;
    });
    if (found.some((x) => !x)) return null;
    const names = /** @type {{ name: string, choice: string }[]} */ (found);
    return new Set(names.map((x) => x.choice)).size === names.length ? names.map((x) => x.name) : null;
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
    const take = (l, b) => {
      Object.assign(l, { choice: key(b), keep: true, known: true });
      used.add(key(b));
    };
    const free = () => saved.filter((b) => !used.has(key(b)));
    const left = () => lines.filter((l) => !l.known);
    for (const l of left()) {
      const byName = free()
        .map((b) => ({
          b,
          s: Math.max(
            ...[b.name, ...Object.values(b.names || {})]
              .filter(Boolean)
              .map((n) => Math.max(similar(cleanName(l.name), n), overlapScore(l.name, n))),
          ),
        }))
        .sort((x, y) => y.s - x.s)[0];
      if (byName && byName.s >= M.knownOrder.score) take(l, byName.b);
    }
    // then by price, once every name that says something is taken: two things at 50,00 aren't told apart by it
    for (const l of left()) {
      const gross = grossOf(l);
      const same = free().filter((b) => Math.abs(Number(b.price) - gross) <= M.knownOrder.priceTolerance);
      const alike = left().filter((x) => Math.abs(grossOf(x) - gross) <= M.knownOrder.priceTolerance);
      if (same.length === 1 && alike.length === 1) take(l, same[0]);
    }
    return saved;
  }

  /**
   * A page's name as a new item of a game: "new:expansion" when the name says so, else "new:upgrade"; its name
   * without the game and its short name ("The Elder Scrolls: BoTSE Premium Health" -> "Premium Health").
   */
  newItem(text, gameId = "") {
    const clean = cleanName(text) || String(text || "");
    let name =
      clean
        .split(/:\s*|\s+[-–—]\s+/)
        .slice(1)
        .join(" - ")
        .trim() || clean;
    const short = initialsOf(this.byId.get(gameId)?.name);
    const [first, ...more] = name.split(/\s+/);
    if (more.length && short.includes(first.toLowerCase())) name = more.join(" ");
    return { choice: EXPANSION_WORDS.test(text) ? "new:expansion" : "new:upgrade", name };
  }

  /**
   * Your item of `gameId` named like `text` (an expansion or your own entry, `orderGame` alike), or null. A bundle /
   * an order is for one game: a generic name ("Premium Health") is that game's, not another's of the same name.
   */
  ownOf(gameId, text) {
    const name = this.newItem(text, gameId).name;
    const close = this.familyOf(gameId)
      .map((f) => ({ f, s: Math.max(...[f.name, f.local].filter(Boolean).map((n) => similar(name, n))) }))
      .sort((a, b) => b.s - a.s)[0];
    return close && close.s >= M.orderGame.score ? close.f : null;
  }

  /** A bundle's product that is the game itself by its edition: "Tinctura - Standard Edition" (nothing else in its name). */
  isPlainEdition(text, baseId) {
    const g = this.byId.get(baseId);
    if (!g) return false;
    const plain = (s) =>
      String(s || "")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim();
    const t = plain(text);
    const own = [g.name, ...Object.values(g.names || {})].map(plain).find((n) => n && t.startsWith(`${n} `));
    return !!own && M.plainEdition.words.includes(t.slice(own.length).trim());
  }

  /**
   * A product of a bundle: what you have (matched), else a new upgrade / expansion of the bundle's game. A bundle is
   * for one game: a match that's another game's expansion / entry gives way to the bundle game's own, or a new one.
   */
  contentRow(text, baseId) {
    const m = this.match(text);
    const best = m.matches[0];
    const isGame = /\bbase game\b|\bgra podstawowa\b/i.test(text) || this.isPlainEdition(text, baseId);
    let sure = !!best && best.score >= M.sure.score && !(m.upgrade && best.type !== "upgrade");
    if (sure && baseId && best.kind !== "bundle") {
      const g = best.kind === "bgg" && best.type !== "expansion" ? best.id : this.gameOf(best.kind, best.id);
      const universal = best.kind === "extra" && this.extrasById.get(best.id)?.baseId === null;
      if (g !== baseId && !universal) sure = false;
    }
    const own = !sure && baseId && !isGame ? this.ownOf(baseId, text) : null;
    const fresh = this.newItem(text, baseId);
    const choice =
      isGame && baseId
        ? `bgg:${baseId}`
        : sure
          ? `${best.kind}:${best.id}`
          : own
            ? `${own.kind}:${own.id}`
            : fresh.choice;
    return { text, choice, name: fresh.name, match: m, game: this.byId.get(baseId)?.name || "", variant: "" };
  }

  /**
   * A bundle line's contents (made once, then edited in place): one of yours, what it holds; a captured one, its
   * scanned products and the game itself. A row: { text (the page's), choice, name (a new item's), baseId (a new
   * item's game), qty, match, extras }.
   */
  contentsOf(l) {
    return (l.contents ??= (() => {
      if (l.choice.startsWith("bundle:"))
        return /** @type {any} */ (this.itemOf(l.choice)?.it?.items || []).map((m) => ({
          text: "",
          choice: `${m.kind}:${m.id}`,
          name: "",
          baseId: "",
          qty: Number(m.qty) || 1,
          match: { matches: [] },
          extras: [],
        }));
      const rows = (l.scanned || []).map((n, k) => ({
        ...this.contentRow(n, l.baseId),
        extras: l.variants?.[k] ? [{ kind: "variant", text: l.variants[k] }] : [],
      }));
      if (l.baseId && !rows.some((r) => r.choice === `bgg:${l.baseId}`))
        rows.unshift({ text: "", choice: `bgg:${l.baseId}`, name: "", match: { matches: [] } });
      return rows;
    })());
  }

  /** The game of a row (a bundle's item): the item's own, a new one's chosen game. */
  gameOfRow(r) {
    if (r.choice.startsWith("new:")) return r.choice === "new:universal" ? "" : r.baseId || "";
    return /^(bgg|extra|bundle):/.test(r.choice) ? this.gameOf(...splitChoice(r.choice)) : "";
  }

  /** A bundle's game: the one most of its items belong to (the line's own, captured, when they say none). */
  bundleGame(l) {
    const votes = {};
    for (const r of l.contents || []) {
      const g = this.gameOfRow(r);
      if (g) votes[g] = (votes[g] || 0) + 1;
    }
    return Object.keys(votes).sort((a, b) => votes[b] - votes[a])[0] || l.baseId || "";
  }

  /** What keeps a bundle from being saved, in words (null: nothing). */
  bundleProblem(l) {
    const rows = this.contentsOf(l);
    if (l.choice === "new:bundle" && !String(l.newName || "").trim()) return "give the bundle a name";
    if (!rows.length) return "add its items";
    if (rows.some((r) => r.choice === "search")) return "choose what each of its items is";
    if (rows.some((r) => r.choice.startsWith("new:") && !String(r.name || "").trim())) return "name its new items";
    if (!this.bundleGame(l)) return "its items belong to no game";
    return null;
  }

  /** The bundle's items for saving: existing ones, and new upgrades / expansions to create (each for its game). */
  bundleItems(l) {
    const seen = new Set();
    const out = [];
    for (const r of this.contentsOf(l)) {
      if (r.choice === "skip" || r.choice === "search") continue;
      const qty = Number(r.qty) > 1 ? { qty: Number(r.qty) } : {};
      if (r.choice.startsWith("new:")) {
        if (String(r.name || "").trim())
          out.push({
            kind: "new",
            type: r.choice === "new:expansion" ? "expansion" : "upgrade",
            name: r.name.trim(),
            baseId: r.choice === "new:universal" ? null : r.baseId || this.bundleGame(l) || null,
            ...qty,
            ...(variantOf(r) ? { variant: variantOf(r) } : {}),
            ...(Object.keys(namesOf(r)).length ? { names: namesOf(r) } : {}),
          });
        continue;
      }
      if (seen.has(r.choice)) continue;
      seen.add(r.choice);
      const [kind, id] = splitChoice(r.choice);
      out.push({ kind, id, ...qty, ...(variantOf(r) ? { variant: variantOf(r) } : {}) });
    }
    return out;
  }

  /** What a line saves to (`purchase.lines[].target`), or null. */
  targetOf(l) {
    if (/^(bgg|extra|bundle):/.test(l.choice)) {
      const [kind, id] = splitChoice(l.choice);
      // one of your bundles: its rows (edited or not) are what it holds
      if (kind === "bundle") return { kind, id, items: this.bundleItems(l) };
      return { kind, id };
    }
    if (!l.choice.startsWith("new:")) return null;
    const type = l.choice.slice(4); // upgrade | expansion | universal | bundle
    return {
      kind: "new",
      type: type === "universal" ? "upgrade" : type,
      baseId: type === "universal" ? null : (type === "bundle" ? this.bundleGame(l) : l.baseId) || null,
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
  if (l.choice === "search") out.push("choose what it is");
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
