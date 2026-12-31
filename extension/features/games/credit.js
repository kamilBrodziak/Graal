// @ts-check
// The line naming BoardGameGeek as the source, under a sell offer with its data (one game's): BGG's API terms ask for it
// by name. In the text's language, not the app's; a language without its own words gets English.

/** @type {Record<string, string>} */
const CREDIT = {
  en: "Game data: BoardGameGeek",
  pl: "Dane o grze: BoardGameGeek",
  de: "Spieldaten: BoardGameGeek",
  fr: "Données du jeu : BoardGameGeek",
  es: "Datos del juego: BoardGameGeek",
  it: "Dati del gioco: BoardGameGeek",
};

/** @param {string} [lang] */
export const bggCredit = (lang = "en") => CREDIT[lang] || CREDIT.en;
