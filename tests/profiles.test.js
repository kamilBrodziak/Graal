// Graal's profiles (core/data/profiles.js): a folder each in the Graal folder's profiles/, named as the profile.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  nameProblem,
  sameName,
  listProfiles,
  createProfile,
  renameProfile,
  trashProfile,
  profileDir,
} from "../extension/core/data/profiles.js";
import { memFolder } from "./helpers/mem-folder.js";

test("a profile's name: unique whatever the case, and one a Windows folder can have", () => {
  assert.equal(nameProblem("Jan", ["Anna"]), "");
  assert.equal(nameProblem("  ", []), "empty");
  assert.equal(nameProblem("jan", ["Jan"]), "taken");
  assert.equal(nameProblem("JAN", ["Anna", "jan"]), "taken");
  for (const bad of ["a/b", "a\\b", "a:b", "a?", "a*", 'a"b', "a<b", "a|b", "end.", "tab\there"])
    assert.equal(nameProblem(bad, []), "chars", bad);
  assert.equal(nameProblem("con", []), "reserved");
  assert.equal(nameProblem("LPT1.txt", []), "reserved");
  assert.equal(nameProblem("x".repeat(41), []), "long");
  assert.equal(nameProblem("Żółć 2", []), "");
  // renaming: its own name in another case is fine, another profile's isn't
  assert.equal(nameProblem("JAN", ["Jan", "Anna"], "Jan"), "");
  assert.equal(nameProblem("anna", ["Jan", "Anna"], "Jan"), "taken");
  assert.ok(sameName("Kasia", "KASIA"));
  assert.ok(!sameName("Kasia", "Kásia"));
});

test("profiles are made, listed and renamed as folders; their files go with them", async () => {
  const root = memFolder();
  assert.deepEqual(await listProfiles(root), []);
  assert.equal(await createProfile(root, " Jan "), "Jan");
  await createProfile(root, "anna");
  await assert.rejects(createProfile(root, "JAN"), (e) => e.name === "ProfileName" && e.problem === "taken");
  assert.deepEqual(await listProfiles(root), ["anna", "Jan"]);

  const jan = await profileDir(root, "Jan");
  const w = await (
    await (await jan.getDirectoryHandle("models", { create: true })).getFileHandle("m.json", { create: true })
  ).createWritable();
  await w.write('{"id":"m"}');
  await w.close();

  assert.equal(await renameProfile(root, "Jan", "Janek"), "Janek");
  assert.deepEqual(await listProfiles(root), ["anna", "Janek"]);
  const moved = await (await (await profileDir(root, "Janek")).getDirectoryHandle("models")).getFileHandle("m.json");
  assert.equal(await (await moved.getFile()).text(), '{"id":"m"}');
  assert.equal(await profileDir(root, "Jan"), null);

  // a change of case only
  await renameProfile(root, "anna", "Anna");
  assert.deepEqual(await listProfiles(root), ["Anna", "Janek"]);
  await assert.rejects(renameProfile(root, "Anna", "janek"), (e) => e.problem === "taken");

  // deleted: to trash/, with its files; the name is free again
  const kept = await trashProfile(root, "Janek");
  assert.match(kept, /^Janek-\d{4}-\d{2}-\d{2}-/);
  assert.deepEqual(await listProfiles(root), ["Anna"]);
  const trashed = await (
    await (await root.getDirectoryHandle("trash")).getDirectoryHandle(kept)
  ).getDirectoryHandle("models");
  assert.equal(await (await (await trashed.getFileHandle("m.json")).getFile()).text(), '{"id":"m"}');
  assert.equal(await createProfile(root, "Janek"), "Janek");
});
