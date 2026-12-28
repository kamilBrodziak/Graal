// @ts-check
// Posts · the templates they start with (section templates: features/templates), in English with a Polish version:
// a month's summary, a year's, and the want to buy post. A template is saved to templates/sections/<kind>.json with
// your first change to it.

/** The kinds of post, by their template. */
export const POST_KINDS = ["month", "year", "want"];

const ITEM = "[url={{item.url}}]{{item.name}}[/url]";
/** A list with a line for each. @param {string} list @param {string} line */
const each = (list, line) => `[each=${list} as=item][list][*]${line}[/list][/each]`;
/** A list under its own bold line, there only with something in it. @param {string} list @param {string} head @param {string} line */
const group = (list, head, line) => `[if=${list}]\n[b]${head}[/b]\n${each(list, line)}[/if]`;

/** What was bought (or is on its way): the games, then the expansions and accessories. @param {string} head @param {string} list @param {string[]} words expansions, accessories @param {string} after */
const things = (head, list, words, after) =>
  `[h]${head}[/h]${each(`${list}Games`, ITEM + after)}` +
  group(`${list}Expansions`, words[0], ITEM + after) +
  group(`${list}Upgrades`, words[1], ITEM + after);

const PRICE = "[if=item.price] – {{item.price}}[/if]";
const bought = {
  en: things("🛒 Bought", "bought", ["Expansions", "Accessories"], `[if=item.preorder] (preorder)[/if]${PRICE}`),
  pl: things("🛒 Kupione", "bought", ["Dodatki", "Akcesoria"], `[if=item.preorder] (przedsprzedaż)[/if]${PRICE}`),
};
const waiting = {
  en: things("📦 Waiting for", "waiting", ["Expansions", "Accessories"], ""),
  pl: things("📦 Czekam na", "waiting", ["Dodatki", "Akcesoria"], ""),
};
const SOLD = `{{item.name}}[if=item.copies] × {{item.copies}}[/if]${PRICE}`;
const sold = { en: `[h]🏷️ Sold[/h]${each("sold", SOLD)}`, pl: `[h]🏷️ Sprzedane[/h]${each("sold", SOLD)}` };
const playedLine = (/** @type {string} */ fresh) => `${ITEM} × {{item.plays}}[if=item.isNew] (${fresh})[/if]`;

const numbers = {
  en:
    "[h]📊 In numbers[/h][list][*]Bought: {{boughtCount}}[if=boughtTotal] ({{boughtTotal}})[/if]" +
    "[*]Sold: {{soldCount}}[if=soldTotal] ({{soldTotal}})[/if]" +
    "[*]Plays: {{playsCount}}[if=playsBefore] ({{periodBefore}}: {{playsBefore}})[/if]" +
    "[*]Different games: {{playedCount}}[*]New to me: {{newCount}}[*]Hours at the table: {{playedHours}}",
  pl:
    "[h]📊 W liczbach[/h][list][*]Kupione: {{boughtCount}}[if=boughtTotal] ({{boughtTotal}})[/if]" +
    "[*]Sprzedane: {{soldCount}}[if=soldTotal] ({{soldTotal}})[/if]" +
    "[*]Rozgrywki: {{playsCount}}[if=playsBefore] ({{periodBefore}}: {{playsBefore}})[/if]" +
    "[*]Różne gry: {{playedCount}}[*]Nowe dla mnie: {{newCount}}[*]Godziny przy stole: {{playedHours}}",
};

/** @param {string} id @param {string} name @param {{ en: string, pl: string }} text */
const section = (id, name, text) => ({ id, name, text: text.en, langs: { pl: text.pl } });

/** @type {Record<string, () => any>} */
const TEMPLATES = {
  month: () => ({
    title: "{{period}} in board games: {{periodParts}}",
    i18n: { pl: { title: "Planszówkowy miesiąc – {{period}}: {{periodParts}}" } },
    sections: [
      section("numbers", "In numbers", { en: `${numbers.en}[/list]`, pl: `${numbers.pl}[/list]` }),
      section("bought", "Bought", bought),
      section("sold", "Sold", sold),
      section("played", "Played", {
        en: `[h]🎲 Played[/h]${each("played", playedLine("new"))}`,
        pl: `[h]🎲 Zagrane[/h]${each("played", playedLine("nowość"))}`,
      }),
    ],
  }),
  year: () => ({
    title: "{{period}} in board games: {{periodParts}}",
    i18n: { pl: { title: "Planszówkowy rok {{period}}: {{periodParts}}" } },
    sections: [
      section("numbers", "In numbers", {
        en: `${numbers.en}[*]Busiest month: {{busiestMonth}}[*]Best new game: {{bestNew}}[*]H-index: {{hIndex}}[/list]`,
        pl: `${numbers.pl}[*]Najwięcej grania: {{busiestMonth}}[*]Najlepsza nowość: {{bestNew}}[*]H-index: {{hIndex}}[/list]`,
      }),
      section("top", "Most played", {
        en: `[h]🎲 Most played[/h]${each("topGames", playedLine("new"))}`,
        pl: `[h]🎲 Najczęściej na stole[/h]${each("topGames", playedLine("nowość"))}`,
      }),
      section("bought", "Bought", bought),
      section("sold", "Sold", sold),
      section("waiting", "Waiting for", waiting),
    ],
  }),
  want: () => {
    const list = (/** @type {string} */ exp) =>
      `[each=wantGroups as=group][b]{{group.name}}[/b]\n` +
      `[each=group.wants as=item][list][*]${ITEM}[if=item.expansion] (${exp})[/if][if=item.note] – {{item.note}}[/if][/list][/each][/each]`;
    return {
      title: "Want to buy: board games",
      i18n: { pl: { title: "Kupię gry planszowe" } },
      sections: [
        section("intro", "Intro", {
          en: "Hi! I'm looking for the games below. If you have one to sell, send me a message with its condition and price.",
          pl: "Cześć! Szukam poniższych gier. Jeśli masz którąś na sprzedaż, napisz do mnie: podaj stan i cenę.",
        }),
        section("wants", "Games", {
          en: `[h]🔎 Looking for[/h]${list("expansion")}`,
          pl: `[h]🔎 Szukam[/h]${list("dodatek")}`,
        }),
      ],
    };
  },
};

/** The template a kind of post starts with. @param {string} kind */
export const defaultPostTemplate = (kind) => ({ kind, lang: "en", inputs: [], ...TEMPLATES[kind]() });
