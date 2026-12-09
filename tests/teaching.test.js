// Teaching a sale portal (features/sell/teaching.js): the draft the panel edits, what's saved, how taught a portal is.
import test from "node:test";
import assert from "node:assert/strict";
import {
  newDraft,
  setField,
  findField,
  moveField,
  dropField,
  ownField,
  addScreen,
  removeScreen,
  taughtFrom,
  teachStatus,
  teachFields,
  limitsFrom,
  looksFinal,
} from "../extension/features/sell/teaching.js";

const olx = { id: "olx", name: "OLX", url: "https://www.olx.pl/adding/", fields: { price: true, condition: true } };
const rule = (sel, extra = {}) => ({ sel, control: "input", label: "", sample: "", ...extra });

test("the fields to teach follow what the portal's form asks for", () => {
  assert.deepEqual(
    teachFields(olx).map((f) => f.id),
    [
      "category",
      "title",
      "description",
      "photos",
      "price",
      "condition",
      "players",
      "playtime",
      "age",
      "publisher",
      "gameType",
    ],
  );
  assert.ok(!teachFields({ fields: {} }).some((f) => f.id === "price"));
});

test("a field is on one screen, in the order picked; picked again on its screen it keeps its place", () => {
  const d = newDraft(olx);
  setField(d, 0, { id: "title", ...rule("#title") });
  setField(d, 0, { id: "category", ...rule("#cat"), answer: "Hobby › Gry planszowe" });
  addScreen(d);
  setField(d, 1, { id: "description", ...rule("textarea") });
  setField(d, 1, { id: "condition", ...rule("#state", { control: "select" }) });
  assert.deepEqual(
    d.screens[0].fields.map((f) => f.id),
    ["title", "category"],
  );
  // picked again: same place, the answer kept
  setField(d, 0, { id: "category", ...rule("#cat2") });
  assert.equal(d.screens[0].fields[1].answer, "Hobby › Gry planszowe");
  assert.equal(d.screens[0].fields[1].sel, "#cat2");
  // the category's own fields come after it: moved up
  moveField(d, "category", -1);
  assert.deepEqual(
    d.screens[0].fields.map((f) => f.id),
    ["category", "title"],
  );
  // picked on another screen: it moves there
  setField(d, 1, { id: "title", ...rule("#t2") });
  assert.deepEqual(findField(d, "title"), { screen: 1, at: 2 });
  dropField(d, "title");
  assert.equal(findField(d, "title"), null);
});

test("how taught a portal is: missing fields, answers, next buttons; then taught", () => {
  assert.equal(teachStatus(olx).state, "none");
  const d = newDraft(olx);
  setField(d, 0, { id: "title", ...rule("#title", { max: 70 }) });
  setField(d, 0, { id: "category", ...rule("#cat") });
  addScreen(d);
  setField(d, 1, { id: "description", ...rule("textarea") });
  const own = ownField("Parcel size", "choice");
  setField(d, 1, { ...own, ...rule("#size", { control: "choice" }) });
  let st = teachStatus({ ...olx, taught: taughtFrom(d, "2026-12-09T10:00:00Z") });
  assert.equal(st.state, "partly");
  assert.deepEqual(st.missing, ["photos", "price"]);
  assert.deepEqual(st.noNext, [0]);
  assert.equal(st.noAnswer.length, 2); // the category and the parcel size
  d.screens[0].next = { sel: "button.next", text: "Dalej" };
  d.screens[0].fields[1].answer = "Gry planszowe";
  d.screens[1].fields[1].answer = "M";
  setField(d, 1, { id: "photos", sel: "input[type=file]", control: "file", label: "", sample: "" });
  setField(d, 1, { id: "price", ...rule("#price") });
  // a game fact needs no answer (the game's facts choose); "start over" is kept
  setField(d, 1, { id: "players", ...rule("#players", { control: "choice", options: ["2-4 graczy", "Inna"] }) });
  d.startOver = { sel: "button.fresh", text: "Nie, zaczynam od nowa" };
  // an empty screen at the end isn't kept; the last one has no "next"
  addScreen(d);
  const taught = taughtFrom(d, "2026-12-09T10:00:00Z");
  assert.equal(taught.screens.length, 2);
  assert.equal(taught.screens[1].next, null);
  st = teachStatus({ ...olx, taught });
  assert.equal(st.state, "taught");
  assert.equal(st.screens, 2);
  assert.equal(taught.startOver.text, "Nie, zaczynam od nowa");
  assert.equal(newDraft({ ...olx, taught }).startOver.sel, "button.fresh");
  // a portal taught before: the panel starts from it
  assert.equal(newDraft({ ...olx, taught }).screens[0].fields[0].id, "title");
  // its limits come from the form, unless you set them
  assert.deepEqual(limitsFrom(olx, taught), { titleMax: 70 });
  assert.deepEqual(limitsFrom({ ...olx, titleMax: 60 }, taught), {});
  removeScreen(d, 1);
  assert.equal(d.screens.length, 2);
});

test("a final button isn't taken as 'next'", () => {
  for (const t of ["Dodaj ogłoszenie", "Publish", "Wystaw ofertę", "Post"]) assert.ok(looksFinal(t), t);
  for (const t of ["Dalej", "Next", "Continue", "Przejdź dalej"]) assert.ok(!looksFinal(t), t);
});

test("Teach… again on a taught portal: it starts from what's taught (the page's portal is a reactive proxy)", async () => {
  const { reactive } = await import("../extension/core/vendor/reactivity.js");
  const { startTeaching } = await import("../extension/features/sell/teach-sync.js");
  const d = newDraft(olx);
  setField(d, 0, { id: "title", ...rule("#title") });
  const portal = reactive({ ...olx, url: "https://www.olx.pl/adding/", taught: taughtFrom(d, "2026-12-09T10:00:00Z") });
  let sent = null;
  globalThis.chrome = {
    permissions: { request: async () => true },
    runtime: { sendMessage: async (m) => (sent = m) },
  };
  try {
    assert.equal(await startTeaching(portal, "pl"), "opened");
  } finally {
    delete globalThis.chrome;
  }
  assert.equal(sent.type, "teachPortal");
  assert.equal(sent.teach.draft.screens[0].fields[0].id, "title");
});
