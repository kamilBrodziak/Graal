// First start (choose the config folder, the parts of Graal you'll use, the models folder) and reconnecting after a
// restart. The screen is <g-setup-screen>; this module picks the folders, asks for access, turns the parts on or off
// (Settings › Features: settings.json) and keeps what the screen shows (`setup`).
import { load } from "../core/ui/component/component.js";
import { reactive } from "../core/vendor/reactivity.js";
import { toast } from "../core/ui/dom.js";
import { permissionOf } from "../core/data/store.js";
import { state, reconnect, pickConfigFolder, pickModelsRoot, saveSettings } from "./state.js";
import { featuresOf } from "./features.js";
import { $view, markReady, route } from "./app.js";
import { busy } from "../core/async.js";

await load(new URL("./components/setupScreen/setupScreen.js", import.meta.url));

const setup = reactive({
  mode: "setup", // setup (first start, or "Choose folders again") · reconnect
  config: { name: "", ok: false },
  models: { name: "", ok: false },
  // the parts of Graal turned on (app/features.js), once the config folder is chosen
  features: featuresOf(null),
  busy: false,
  chooseConfig,
  chooseModels,
  skipModels,
  setFeature,
  allow,
  chooseAgain: renderSetup,
});

function show(mode) {
  setup.mode = mode;
  if (!$view.querySelector("g-setup-screen"))
    $view.replaceChildren(Object.assign(document.createElement("g-setup-screen"), { setup }));
}

export function renderSetup() {
  setup.config = { name: "", ok: false };
  setup.models = { name: "", ok: false };
  show("setup");
}

export async function renderReconnect() {
  await readAccess();
  show("reconnect");
}

/** What each remembered folder is called and whether Chrome still lets Graal in. */
async function readAccess() {
  const of = async (handle) => ({ name: handle?.name || "", ok: (await permissionOf(handle)) === "granted" });
  setup.config = await of(state.configHandle);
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
    setup.config = { name: state.configHandle.name, ok: true };
    setup.features = featuresOf(state.settings);
    // a config folder used before already knows its models folder
    if (state.modelsRoot) finish();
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

function allow() {
  return busyWith(async () => {
    try {
      await reconnect();
    } finally {
      await readAccess();
    }
    markReady();
    route();
  });
}

function finish() {
  markReady();
  location.hash = "#/";
  route();
}
