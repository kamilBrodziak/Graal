// @ts-check
// Posts · the few words Graal puts in a post's variables itself (the parts in a title, the want list's groups), in the
// post's language – not the app's. A language without its own words gets English.

/** @type {Record<string, Record<string, string>>} */
const WORDS = {
  en: {
    bought: "bought",
    sold: "sold",
    played: "played",
    waiting: "waiting for",
    insert: "insert",
    accessories: "accessories",
    want1: "Must have",
    want2: "Love to have",
    want3: "Like to have",
    want4: "Thinking about it",
    wantBuy: "Want to buy",
    wantOther: "Wishlist",
  },
  pl: {
    bought: "kupione",
    sold: "sprzedane",
    played: "zagrane",
    waiting: "czekam na",
    insert: "insert",
    accessories: "akcesoria",
    want1: "Muszę mieć",
    want2: "Bardzo chcę mieć",
    want3: "Chcę mieć",
    want4: "Zastanawiam się",
    wantBuy: "Chcę kupić",
    wantOther: "Lista życzeń",
  },
};

/** A word in a post's language. @param {string} key @param {string} lang */
export const word = (key, lang) => WORDS[lang]?.[key] ?? WORDS.en[key] ?? key;
