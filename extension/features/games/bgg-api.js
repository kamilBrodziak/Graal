// @ts-check
// BoardGameGeek's XML API (needs a token from https://boardgamegeek.com/using_the_xml_api): your collection, game
// details and your plays. Read-only: the API can't change your collection. BGG queues collection requests (202) and
// asks to slow down (429, 500 or 503: too busy): every request waits and tries again, and starts at least 5 seconds
// after the last one ended, as BGG suggests. The fetch function is an argument, so tests give a fake one.
import { fetchTimeout } from "../../core/net.js";
import { moduleLabels, format } from "../../core/ui/component/labels.js";
import { parseCollectionXml, parseThingXml, parsePlaysXml, xmlError } from "./bgg-xml.js";

const labels = await moduleLabels(import.meta.url);

export const XML_API = "https://boardgamegeek.com/xmlapi2";
/** Game details per /thing request (BGG's limit is 20). */
const DETAILS_BATCH = 20;
/** Plays per /plays page (BGG's). */
const PLAYS_PAGE = 100;

/** The least time between two requests, whatever they read (ms). */
const GAP = 5000;
/** BGG's ways to say it's too busy. */
const BUSY = [429, 500, 503];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** when the last request ended */
let lastAt = 0;

/** A request, once GAP has passed since the last one. @param {string} url @param {RequestInit} init @param {typeof fetch} fetchFn */
async function paced(url, init, fetchFn) {
  const wait = lastAt + GAP - Date.now();
  if (wait > 0) await sleep(wait);
  try {
    return await fetchFn(url, init);
  } finally {
    lastAt = Date.now();
  }
}

async function getXml(url, token, report, fetchFn) {
  for (let attempt = 0; attempt < 10; attempt++) {
    const res = await paced(url, { headers: { Authorization: `Bearer ${token}` } }, fetchFn);
    if (res.status === 202) {
      // BGG queues collection requests and asks to come back later
      report(labels.preparing);
      await sleep(Math.min(3000 + attempt * 2000, 15000));
      continue;
    }
    if (BUSY.includes(res.status)) {
      report(labels.slowDown);
      await sleep(10000 + attempt * 5000);
      continue;
    }
    if (res.status === 401 || res.status === 403) throw new Error(labels.badToken);
    if (!res.ok) throw new Error(format(labels.http, { status: res.status }));
    const text = await res.text();
    const err = xmlError(text);
    if (err && !/<(item|play)\b/.test(text)) {
      if (/try again later|accepted and will be processed/i.test(err)) continue;
      throw new Error(`BGG: ${err}`);
    }
    return text;
  }
  throw new Error(labels.noAnswer);
}

/** "2026-12-01": BGG's modifiedsince / mindate take a day. */
const day = (iso) => new Date(iso).toISOString().slice(0, 10);

/**
 * Your collection, one row per entry (a copy): base games and expansions (two requests, so expansions are labelled
 * right), with your edition, private info and ratings. opts.since (an ISO time): only the entries whose status changed
 * since then (a day earlier, to be safe) – entries you deleted on BGG aren't in such an answer.
 * @param {string} username @param {string} token @param {(text: string) => void} [report] @param {typeof fetch} [fetchFn]
 * @param {{ since?: string | null }} [opts]
 */
export async function fetchCollection(username, token, report = () => {}, fetchFn = fetchTimeout, opts = {}) {
  const u = encodeURIComponent(username);
  // version=1: your edition (its language, box); showprivate=1: price paid, when BGG allows it; stats=1: ratings
  let extra = "&version=1&showprivate=1&stats=1";
  if (opts.since) extra += `&modifiedsince=${day(Date.parse(opts.since) - 864e5)}`;
  report(labels.fetchingGames);
  const games = parseCollectionXml(
    await getXml(
      `${XML_API}/collection?username=${u}&subtype=boardgame&excludesubtype=boardgameexpansion${extra}`,
      token,
      report,
      fetchFn,
    ),
    "game",
  );
  report(labels.fetchingExpansions);
  const exps = parseCollectionXml(
    await getXml(`${XML_API}/collection?username=${u}&subtype=boardgameexpansion${extra}`, token, report, fetchFn),
    "expansion",
  );
  return [...games, ...exps];
}

/**
 * Game details (with BGG's statistics and every edition) for ids, 20 per request. onBatch(details) after each.
 * @param {string[]} ids @param {string} token @param {(text: string) => void} [report]
 * @param {(items: any[]) => void} [onBatch] @param {typeof fetch} [fetchFn]
 */
export async function fetchDetails(ids, token, report = () => {}, onBatch = () => {}, fetchFn = fetchTimeout) {
  for (let i = 0; i < ids.length; i += DETAILS_BATCH) {
    const batch = ids.slice(i, i + DETAILS_BATCH);
    report(format(labels.readingDetails, { n: Math.min(i + DETAILS_BATCH, ids.length), total: ids.length }));
    const xml = await getXml(`${XML_API}/thing?id=${batch.join(",")}&stats=1&versions=1`, token, report, fetchFn);
    await onBatch(parseThingXml(xml));
  }
}

/**
 * Your plays, newest first. With `known` (the ids already kept) it stops at the first page holding only known plays –
 * unless the count still doesn't add up to BGG's total (a play logged with an old date, one deleted): then it reads
 * on to the end. -> { plays, total, complete } (complete: every play was read, so what isn't among them was deleted).
 * @param {string} username @param {string} token @param {(text: string) => void} [report]
 * @param {{ known?: Set<string> | null }} [opts] @param {typeof fetch} [fetchFn]
 */
export async function fetchPlays(username, token, report = () => {}, opts = {}, fetchFn = fetchTimeout) {
  const u = encodeURIComponent(username);
  const known = opts.known || null;
  /** @type {any[]} */
  const plays = [];
  let total = 0;
  for (let page = 1; ; page++) {
    report(format(labels.readingPlays, { n: plays.length, total: total || "…" }));
    const r = parsePlaysXml(
      await getXml(`${XML_API}/plays?username=${u}&type=thing&page=${page}`, token, report, fetchFn),
      username,
    );
    total = r.total;
    plays.push(...r.plays);
    if (r.plays.length < PLAYS_PAGE || plays.length >= total) return { plays, total, complete: true };
    if (known && r.plays.every((p) => known.has(p.id))) {
      const fresh = plays.filter((p) => !known.has(p.id)).length;
      if (known.size + fresh === total) return { plays, total, complete: false };
    }
  }
}
