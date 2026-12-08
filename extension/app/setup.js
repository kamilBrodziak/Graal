// First start (choose the config and models folders) and reconnecting after a restart. The screen is
// <g-setup-screen>; this module picks the folders, asks for access and keeps what the screen shows (`setup`).
import { load } from "../core/ui/component/component.js";
import { reactive } from "../core/vendor/reactivity.js";
import { toast } from "../core/ui/dom.js";
import { permissionOf } from "../core/data/store.js";
import { state, reconnect, pickConfigFolder, pickModelsRoot } from "./state.js";
import { $view, markReady, route } from "./app.js";
import { busy } from "../core/async.js";

await load(new URL("./components/setupScreen/setupScreen.js", import.meta.url));

const setup = reactive({
  mode: "setup", // setup (first start, or "Choose folders again") · reconnect
  config: { name: "", ok: false },
  models: { name: "", ok: false },
  busy: false,
  chooseConfig,
  chooseModels,
  skipModels,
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

/** What each remembered folder is called and whether Chrome still lets MyGrail in. */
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
