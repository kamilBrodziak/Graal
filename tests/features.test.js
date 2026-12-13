// Settings › Features (extension/app/features.js): which parts of Graal are on, which pages they have, privacy.
import { test } from "node:test";
import assert from "node:assert/strict";
import { featuresOf, masked, routeOn, routeFeature, MASK, FEATURE_DEFAULTS } from "../extension/app/features.js";
import { withDefaults } from "../extension/app/settings.js";
import { ROUTES } from "../extension/app/routes.js";

test("settings saved before the switches have every part on, privacy and Buying off", () => {
  assert.deepEqual(featuresOf({ features: { forumEditor: true } }), {
    orders: true,
    sell: true,
    buy: false,
    models: true,
    myModels: true,
    privacy: false,
  });
  assert.deepEqual(featuresOf(null), featuresOf({}));
  const s = withDefaults({ features: { forumEditor: true } });
  assert.equal(s.features.forumEditor, true);
  for (const [k, v] of Object.entries(FEATURE_DEFAULTS)) assert.equal(s.features[k], v);
});

test("My models needs Models; a part turned off stays off", () => {
  assert.equal(featuresOf({ features: { models: false, myModels: true } }).myModels, false);
  assert.equal(featuresOf({ features: { myModels: false } }).myModels, false);
  assert.equal(featuresOf({ features: { orders: false } }).orders, false);
  assert.equal(featuresOf({ features: { sell: false } }).sell, false);
  assert.equal(featuresOf({ features: { buy: true } }).buy, true);
});

test("privacy hides a text, never an empty one", () => {
  const on = { features: { privacy: true } };
  assert.equal(masked(on, "120 PLN"), MASK);
  assert.equal(masked(on, ""), "");
  assert.equal(masked({}, "120 PLN"), "120 PLN");
});

test("a page of a part turned off isn't shown; every route is known", () => {
  const off = (f) => ({ features: { [f]: false } });
  assert.equal(routeOn({}, "sell/:id"), true);
  assert.equal(routeOn(off("sell"), "sell/:id"), false);
  assert.equal(routeOn(off("sell"), "templates/list"), false);
  assert.equal(routeOn(off("sell"), "templates"), true);
  assert.equal(routeOn({ features: { sell: false, models: false } }, "templates"), false);
  assert.equal(routeOn(off("orders"), "orders"), false);
  assert.equal(routeOn(off("models"), ""), false);
  assert.equal(routeOn(off("models"), "games"), true);
  assert.equal(routeOn(off("models"), "settings/:tab?"), true);
  assert.equal(routeFeature("sell/:id"), "sell");
  assert.equal(routeFeature("orders"), "orders");
  assert.equal(routeOn({}, "buy"), false);
  assert.equal(routeOn({ features: { buy: true } }, "buy"), true);
  assert.equal(routeFeature("buy"), "buy");
  assert.equal(routeFeature("plans"), "models");
  // every page of the app is either always there or belongs to a part
  for (const pattern of Object.keys(ROUTES)) assert.equal(typeof routeOn({}, pattern), "boolean");
});
