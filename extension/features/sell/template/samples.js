// @ts-check
// Sell offer templates · made-up offers the template page previews: a game with expansions, an upgrade, sleeves and
// an insert; upgrades and accessories only; an insert only. The Sell page will make real ones in the same shape:
//   { type, game, items: [{ kind: game|expansion|upgrade|accessory, name, lang?, note?, price? }], allIn, setOnly,
//     sleeves: [{ count, brand, size, microns }], inserts: [{ name, material, url }], about: { blurb, players, playtime, age,
//     bggUrl… }, price: { total, sum?, negotiable? }, exchange: no|yes|topUp|wishlist, wanted?, vars: {},
//     sections: { <id>: { off?, text?, items?: { <item id>: on }, custom?: [lines], prices?: { <method id>: price } } } }

export const SAMPLE_IDS = ["game", "accessories", "insert"];

const ABOUT = {
  blurb: "An engine-building game about building a city, one district at a time.",
  players: "1–4",
  playtime: "60–90",
  age: "12",
  year: "2021",
  bggUrl: "https://boardgamegeek.com/boardgame/1/example-game",
};

/** A made-up offer of this type. @param {string} type game | accessories | insert */
export function sampleOffer(type = "game") {
  if (type === "accessories")
    return {
      type,
      game: "Example Game",
      items: [
        { kind: "upgrade", name: "Metal coins", price: "60 zł" },
        { kind: "accessory", name: "Neoprene playmat", price: "90 zł" },
      ],
      setOnly: false,
      about: ABOUT,
      price: { total: "140 zł", sum: "150 zł", negotiable: true },
      exchange: "no",
      sections: { condition: { items: { played: false, shrink: true, sleeved: false, complete: false } } },
    };
  if (type === "insert")
    return {
      type,
      game: "Example Game",
      items: [],
      inserts: [
        {
          name: "Example Game Insert / Organizer",
          material: "black PLA",
          url: "https://www.printables.com/model/1-example",
        },
      ],
      about: ABOUT,
      price: { total: "60 zł" },
      exchange: "no",
      sections: { condition: { off: true }, sleeves: { off: true } },
    };
  return {
    type: "game",
    game: "Example Game",
    items: [
      { kind: "game", name: "Example Game", lang: "PL" },
      { kind: "expansion", name: "Example Expansion" },
      { kind: "expansion", name: "Second Expansion", note: "unpunched" },
      { kind: "upgrade", name: "Metal coins" },
    ],
    allIn: false,
    setOnly: true,
    sleeves: [{ count: "220", brand: "Sloyca", size: "63.5 × 88 mm", microns: "70" }],
    inserts: [
      {
        name: "Example Game Insert / Organizer",
        material: "black PLA",
        url: "https://www.printables.com/model/1-example",
      },
    ],
    about: ABOUT,
    price: { total: "250 zł", sum: "290 zł", negotiable: true },
    exchange: "wishlist",
    wanted: "Brass: Birmingham, Ark Nova",
    sections: { delivery: { prices: { inpost: "15 zł" } } },
  };
}

/** Made-up listings: where a sample offer is up (portal id -> its address). */
const listed = (...ids) =>
  Object.fromEntries(ids.map((id, i) => [id, { url: `https://example.com/${id}/offer-${i + 1}`, at: "2026-12-01" }]));

/**
 * A made-up list post (the list template's preview): a game with expansions listed on three portals, a second game
 * on one, upgrades already sold (left out of the post), an insert not listed anywhere yet.
 */
export function sampleList() {
  const game = sampleOffer("game");
  const second = {
    ...sampleOffer("game"),
    game: "Second Game",
    items: [{ kind: "game", name: "Second Game" }],
    sleeves: [],
    inserts: [],
    price: { total: "120 zł" },
  };
  return {
    offers: [
      { ...game, listings: listed("olx", "vinted", "allegroLokalnie") },
      { ...second, listings: listed("olx") },
      { ...sampleOffer("accessories"), listings: listed("olx", "vinted"), sold: { at: "2026-12-05", price: "140 zł" } },
      { ...sampleOffer("insert"), listings: {} },
    ],
    exchange: "yes",
    sections: {},
  };
}

/** Values for your variables while they're empty in the template (the preview shows what they'd look like). */
export const SAMPLE_VARS = { city: "Kraków", wishlistUrl: "https://boardgamegeek.com/wishlist/you", nick: "you" };
