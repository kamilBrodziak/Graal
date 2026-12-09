// A game's BGG facts matched to a sale portal's own options (OLX's Gry planszowe lists).
import { test } from "node:test";
import assert from "node:assert/strict";
import { chooseOption, gameFacts, optionRange, otherOption } from "../extension/features/sell/facts.js";

const PLAYERS = [
  "1 gracz (solo)",
  "2 graczy",
  "2-4 graczy",
  "3-4 graczy",
  "4 i więcej",
  "Dla dużej grupy / imprezowa",
  "Inna",
];
const TIME = ["Do 30 minut", "30-60 minut", "60-90 minut", "Powyżej 90 minut", "Inny"];
const AGE = ["3+", "5+", "7+", "8+", "10+", "12+", "14+", "16+", "18+", "Inny"];
const PUBLISHERS = ["Asmodee", "Hasbro", "Piatnik", "Portal Games", "Rebel", "Trefl", "Inny"];
const TYPES = [
  "Akcesoria do gier",
  "Gry karciane",
  "Gry strategiczne i ekonomiczne",
  "Gry rodzinne",
  "Gry logiczne",
  "Inne",
];

const game = (o) => gameFacts({ publishers: [], categories: [], ...o });

test("options read as ranges", () => {
  assert.deepEqual(optionRange("2-4 graczy"), [2, 4]);
  assert.deepEqual(optionRange("12+"), [12, Infinity]);
  assert.deepEqual(optionRange("4 i więcej"), [4, Infinity]);
  assert.deepEqual(optionRange("Do 30 minut"), [0, 30]);
  assert.deepEqual(optionRange("Powyżej 90 minut"), [90, Infinity]);
  assert.deepEqual(optionRange("1 gracz (solo)"), [1, 1]);
  assert.equal(optionRange("Inna"), null);
  assert.equal(otherOption(PLAYERS), "Inna");
});

test("players and play time: the same range, else the one sharing most", () => {
  assert.equal(chooseOption("players", game({ minPlayers: 2, maxPlayers: 4 }), PLAYERS), "2-4 graczy");
  assert.equal(chooseOption("players", game({ minPlayers: 1, maxPlayers: 1 }), PLAYERS), "1 gracz (solo)");
  assert.equal(chooseOption("players", game({ minPlayers: 1, maxPlayers: 4 }), PLAYERS), "2-4 graczy");
  assert.equal(chooseOption("players", game({ minPlayers: 3, maxPlayers: 5 }), PLAYERS), "3-4 graczy");
  assert.equal(chooseOption("playtime", game({ minPlayTime: 60, maxPlayTime: 90 }), TIME), "60-90 minut");
  assert.equal(chooseOption("playtime", game({ minPlayTime: 120, maxPlayTime: 180 }), TIME), "Powyżej 90 minut");
  assert.equal(chooseOption("playtime", game({ minPlayTime: 20, maxPlayTime: 20 }), TIME), "Do 30 minut");
  // no facts: nothing chosen (the field's own answer)
  assert.equal(chooseOption("players", game({}), PLAYERS), null);
});

test("age: the highest N+ the game reaches", () => {
  assert.equal(chooseOption("age", game({ minAge: 12 }), AGE), "12+");
  assert.equal(chooseOption("age", game({ minAge: 13 }), AGE), "12+");
  assert.equal(chooseOption("age", game({ minAge: 2 }), AGE), "Inny");
});

test("publisher: a Polish one first, Other when none is listed", () => {
  const pubs = ["Fantasy Flight Games", "Galakta", "Rebel Sp. z o.o.", "Asmodee"];
  assert.equal(chooseOption("publisher", game({ publishers: pubs }), PUBLISHERS), "Rebel");
  assert.equal(chooseOption("publisher", game({ publishers: ["Asmodee North America"] }), PUBLISHERS), "Asmodee");
  assert.equal(chooseOption("publisher", game({ publishers: ["Lookout Games"] }), PUBLISHERS), "Inny");
  // a word inside another's isn't a match ("Trefl" in "Treflik")
  assert.equal(chooseOption("publisher", game({ publishers: ["Treflik"] }), PUBLISHERS), "Inny");
});

test("game type from BGG's categories", () => {
  assert.equal(
    chooseOption("gameType", game({ categories: ["City Building", "Economic"] }), TYPES),
    "Gry strategiczne i ekonomiczne",
  );
  assert.equal(chooseOption("gameType", game({ categories: ["Card Game", "Economic"] }), TYPES), "Gry karciane");
  assert.equal(chooseOption("gameType", game({ categories: ["Medieval"] }), TYPES), null);
});
