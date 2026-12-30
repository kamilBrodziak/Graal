// Supports read from a 3MF, and the description's lines about them (extension/features/models/supports.js).
import test from "node:test";
import assert from "node:assert/strict";
import {
  readSupports,
  mergeSupports,
  followSupports,
  putRight,
  wrongLines,
  supportsText,
} from "../extension/features/models/supports.js";

const zipOf = (files) => ({ names: () => Object.keys(files), text: async (n) => files[n] ?? null });
const object = (id, name, more = "") => `<object id="${id}"><metadata key="name" value="${name}"/>${more}</object>`;
const plate = (...ids) =>
  `<plate><metadata key="plater_id" value="1"/>${ids.map((id) => `<model_instance><metadata key="object_id" value="${id}"/><metadata key="instance_id" value="0"/></model_instance>`).join("")}</plate>`;
const ON = '<metadata key="enable_support" value="1"/>';
const OFF = '<metadata key="enable_support" value="0"/>';
const read = (model, settings, more = {}) =>
  readSupports(zipOf({ "Metadata/model_settings.config": `<config>${model}</config>`, ...more }), settings);

test("supports: the project's setting, an object's or part's own, only what's on a plate", async () => {
  const two = object(1, "Box.stl") + object(2, "Lid.stl") + plate(1, 2);
  assert.equal(await read(two, null), null);
  assert.equal((await read(two, { enable_support: "0" })).on, false);
  assert.deepEqual(await read(two, { enable_support: "1" }), { on: true, all: true, names: ["Box.stl", "Lid.stl"] });
  const own = object(1, "Box.stl") + object(2, "Lid.stl", ON) + plate(1, 2);
  assert.deepEqual(await read(own, { enable_support: "0" }), { on: true, all: false, names: ["Lid.stl"] });
  const part = object(1, "Box.stl", `<part id="5" subtype="normal_part">${ON}</part>`) + plate(1);
  assert.equal((await read(part, { enable_support: "0" })).on, true);
  assert.equal((await read(object(1, "Box.stl", OFF) + plate(1), { enable_support: "1" })).on, false);
  assert.equal(
    (await read(object(1, "Box.stl") + object(2, "Lid.stl", ON) + plate(1), { enable_support: "0" })).on,
    false,
  );
});

test("supports: manual ones only when painted; a sliced project says itself", async () => {
  const one = object(1, "Box.stl") + plate(1);
  const manual = { enable_support: "1", support_type: "tree(manual)" };
  assert.equal((await read(one, manual)).on, false);
  assert.equal(
    (await read(one, manual, { "3D/3dmodel.model": '<triangle v1="0" v2="1" v3="2" paint_supports="4"/>' })).on,
    true,
  );
  assert.equal(
    (await read(one, manual, { "3D/3dmodel.model": '<triangle v1="0" v2="1" v3="2" paint_supports="8"/>' })).on,
    false,
  );
  const said = (v) => ({ "Metadata/slice_info.config": `<plate><metadata key="support_used" value="${v}"/></plate>` });
  assert.equal((await read(one, { enable_support: "1" }, said("false"))).on, false);
  assert.equal((await read(one, { enable_support: "1" }, said("true"))).on, true);
});

const template = {
  inputs: [
    { id: "supportsNeeded", kind: "text", default: "not needed", i18n: { pl: { default: "niepotrzebny" } } },
    { id: "instructions_noSupports", kind: "yesno", default: true },
  ],
};
const lid = { on: true, all: false, names: ["Setup--Lid.stl"] };
const model = (more = {}) => ({ inputs: {}, files: { analysis: { supports: lid } }, ...more });

test("supports: a model not published follows its 3MF, and back; what you set stays", () => {
  const m = model();
  followSupports(m, template);
  assert.deepEqual(m.inputs, { supportsNeeded: "needed only for Setup Lid", instructions_noSupports: false });
  assert.equal(m.i18n.pl.inputs.supportsNeeded, "potrzebny tylko do: Setup Lid");
  m.files.analysis.supports = { on: false, all: false, names: [] };
  followSupports(m, template);
  assert.deepEqual([m.inputs, m.files.supportsSet, m.i18n?.pl?.inputs?.supportsNeeded], [{}, undefined, undefined]);
  const own = model({ inputs: { supportsNeeded: "a few", instructions_noSupports: false } });
  followSupports(own, template);
  assert.deepEqual(own.inputs, { supportsNeeded: "a few", instructions_noSupports: false });
  assert.deepEqual(wrongLines(own, template), []);
});

test("supports: a published model's text changes only when you say so", () => {
  const m = model({
    inputs: { instructions_noSupports: true },
    published: { printables: { url: "https://example.com/1" } },
  });
  followSupports(m, template);
  assert.deepEqual(m.inputs, { instructions_noSupports: true });
  assert.deepEqual(wrongLines(m, template), ["supportsNeeded", "instructions_noSupports"]);
  putRight(m, template);
  assert.deepEqual([wrongLines(m, template), m.inputs.instructions_noSupports], [[], false]);
});

test("supports: several 3MFs together, the words", () => {
  const none = { on: false, all: false, names: [] };
  const all = { on: true, all: true, names: ["A"] };
  assert.equal(mergeSupports([null, null]), null);
  assert.deepEqual(mergeSupports([none, all]), { on: true, all: false, names: ["A"] });
  assert.equal(supportsText(all, "en"), "needed");
  assert.equal(supportsText({ on: true, all: false, names: ["A", "B", "C", "D"] }, "en"), "needed for some parts");
});
