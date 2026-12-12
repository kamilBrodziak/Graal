// First start and the screens around the folders and profiles. The screen is <g-setup-screen>; this module picks the
// folders, opens and creates profiles (app/profiles.js), asks for access, turns the parts on or off (Settings ›
// Features: settings.json) and keeps what the screen shows (`setup`). Its steps:
//   folder  – the Graal folder (one for every profile)
//   profile – one of the profiles there, or a new one (also from the sidebar's New profile: #/profiles)
//   parts   – a new profile: the parts of Graal you'll use and its models folder
// and reconnecting after a restart (mode "reconnect").
import { load } from "../core/ui/component/component.js";
import { reactive } from "../core/vendor/reactivity.js";
import { toast } from "../core/ui/dom.js";
import { permissionOf } from "../core/data/store.js";
import { nameProblem, listProfiles } from "../core/data/profiles.js";
import { state, reconnect, pickConfigFolder, pickModelsRoot, saveSettings } from "./state.js";
import { openProfile, newProfile, problemText } from "./profiles.js";
import { featuresOf } from "./features.js";
import { $view, markReady, route } from "./app.js";
import { busy } from "../core/async.js";

await load(new URL("./components/setupScreen/setupScreen.js", import.meta.url));

const setup = reactive({
  mode: "setup", // setup · reconnect
  step: "folder", // folder · profile · parts
  config: { name: "", ok: false }, // the Graal folder
  models: { name: "", ok: false }, // the profile's models folder
  profiles: [], // the profiles in the Graal folder
  current: "", // the profile open (the sidebar's New profile: the one to go back to)
  newName: "",
  problem: "", // why the name typed can't be a profile's, in words
  // the parts of Graal turned on (app/features.js), for a new profile
  features: featuresOf(null),
  busy: false,
  chooseConfig,
  pickProfile,
  createProfile,
  chooseModels,
  skipModels,
  setFeature,
  allow,
  back,
  chooseAgain: renderSetup,
});

function show(mode, step) {
  setup.mode = mode;
  setup.step = step;
  if (!$view.querySelector("g-setup-screen"))
    $view.replaceChildren(Object.assign(document.createElement("g-setup-screen"), { setup }));
}

/** First start (or "Choose folders again"): the Graal folder first. */
export function renderSetup() {
  setup.config = { name: "", ok: false };
  setup.models = { name: "", ok: false };
  show("setup", "folder");
}

export async function renderReconnect() {
  await readAccess();
  show("reconnect", "folder");
}

/** Choose a profile or create one: no profile open yet (or it's gone), or the sidebar's New profile. */
export async function renderProfiles() {
  setup.config = { name: state.rootHandle?.name || "", ok: true };
  setup.current = state.configHandle ? state.profile : "";
  setup.profiles = await listProfiles(state.rootHandle);
  setup.newName = "";
  setup.problem = "";
  show("setup", "profile");
}

/** A profile just created (app/profiles.js NEW_PROFILE): the parts you'll use and its models folder. */
export async function renderNewProfile() {
  await readAccess();
  setup.current = state.profile;
  setup.features = featuresOf(state.settings);
  show("setup", "parts");
}

/** What each remembered folder is called and whether Chrome still lets Graal in. */
async function readAccess() {
  const of = async (handle) => ({ name: handle?.name || "", ok: (await permissionOf(handle)) === "granted" });
  setup.config = await of(state.rootHandle);
  setup.models = state.modelsRoot ? await of(state.modelsRoot) : { name: "", ok: false };
}

/** Runs a click's work; the buttons wait meanwhile. A closed folder picker isn't an error. */
async function busyWith(work) {
  try {
    await busy(setup, "busy", work);
  } catch (e) {
    if (e.name !== "AbortError") toast(e.message, "error");
  }
}

function chooseConfig() {
  return busyWith(async () => {
    await pickConfigFolder();
    await renderProfiles();
  });
}

/** An existing profile: Graal opens on it. */
function pickProfile(name) {
  return busyWith(() => openProfile(name));
}

function createProfile() {
  const problem = nameProblem(setup.newName, setup.profiles);
  setup.problem = problemText(problem);
  if (problem) return;
  return busyWith(async () => {
    try {
      await newProfile(setup.newName);
    } catch (e) {
      if (e.name !== "ProfileName") throw e;
      setup.problem = problemText(e.problem);
    }
  });
}

function chooseModels() {
  return busyWith(async () => {
    await pickModelsRoot();
    finish();
  });
}

function skipModels() {
  finish();
}

/** A part of Graal turned on or off; My models follows Models (Settings › Features does the same). */
function setFeature(id, on) {
  const change = id === "models" ? { models: on, myModels: on } : { [id]: on };
  state.settings.features = { ...state.settings.features, ...change };
  setup.features = featuresOf(state.settings);
  return busyWith(saveSettings);
}

/** Access given: the page opens again on it. */
function allow() {
  return busyWith(async () => {
    await reconnect();
    location.reload();
  });
}

/** The sidebar's New profile: back to the profile open. */
function back() {
  location.hash = "#/";
  route();
}

function finish() {
  markReady();
  location.hash = "#/";
  route();
}
